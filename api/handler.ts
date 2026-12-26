import { cmsRoute } from '../src/server/cms.js';
import { randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { UserReport } from '../src/types/index.js';
import {
  authUser, changePassword, emailField, getCurrentUser, hasSession, identityTaken, login, logout, newPassword, passwordHash,
  register, requireUser, revokeUserSessions, safeUser, setUpAdministrator, setupUsername, setUserLanguage, usernameField,
} from '../src/server/auth.js';
import {
  applyUpdates, categories, getAdminState, isoDate, publicCatalog, publishReport, schoolDate, versionOf,
} from '../src/server/records.js';
import { choice, enforceLimit, field, guardRequest, HttpError, object } from '../src/server/security.js';
import { addAuditEvent, mutateState, privatePath, readState, StorageFailure, storeReady, type Account, type SchoolState } from '../src/server/storage.js';
import { moderateReport } from '../src/server/reportModeration.js';
import { answerSuperAdmin } from '../src/server/superAdminAssistant.js';
import { deliverFoundNotice, foundEmailConfigured, queueFoundNotice } from '../src/server/foundNotice.js';

const routes: Record<string, { methods: readonly string[]; bytes?: number }> = {
  health: { methods: ['GET'] },
  'public/site': { methods: ['GET'] },
  'public/media': { methods: ['GET'] },
  'public/assistant': { methods: ['POST'] },
  'cms/assistant': { methods: ['POST'], bytes: 80_000 },
  'cms/state': { methods: ['GET'] },
  'cms/content': { methods: ['POST'], bytes: 500_000 },
  'cms/settings': { methods: ['PUT'], bytes: 50_000 },
  'cms/roles': { methods: ['PUT'] },
  'cms/upload': { methods: ['POST'], bytes: 3_800_000 },
  'auth/me': { methods: ['GET'] },
  'auth/login': { methods: ['POST'] },
  'auth/register': { methods: ['POST'] },
  'auth/logout': { methods: ['POST'] },
  'auth/admin-setup': { methods: ['POST'] },
  'auth/password': { methods: ['POST'] },
  'admin/entry': { methods: ['GET', 'HEAD'] },
  'user/reports': { methods: ['GET', 'POST'], bytes: 480_000 },
  'user/lost-found': { methods: ['GET'] },
  'user/preferences': { methods: ['PATCH'] },
  'admin/users': { methods: ['GET', 'POST'] },
  'admin/users/:id': { methods: ['DELETE', 'PATCH'] },
  'admin/reports': { methods: ['GET', 'PATCH'] },
  'admin/reports/found': { methods: ['POST'] },
  'admin/lost-found': { methods: ['GET', 'POST'], bytes: 4_000_000 },
  'admin/state': { methods: ['GET', 'PUT'], bytes: 4_000_000 },
  'campus-ai': { methods: ['POST'], bytes: 20_000 },
};

const success = (res: VercelResponse, data = {}) => res.status(200).json({ success: true, ...data });

function adminMutation<T>(req: VercelRequest, update: (db: SchoolState, admin: Account) => T) {
  return mutateState((db) => update(db, requireUser(req, db, true)));
}

async function submitReport(req: VercelRequest, res: VercelResponse, account: Account, db: SchoolState) {
  await enforceLimit(res, 'report', account.id, 20, 60 * 60_000);
  const body = object(req.body);
  const details = {
    type: choice(body.type, ['lost', 'found'] as const), title: field(body.title, 150, true),
    category: choice(body.category, categories), location: field(body.location, 200, true),
    description: field(body.description, 2500),
    date: body.date ? isoDate(body.date) : schoolDate(db.settings?.timeZone),
    contact: field(body.contact, 200) || account.email,
  };
  const imageUrl = await moderateReport({
    text: Object.values(details).join(' | '), imageData: body.imageData,
  });

  const report = await mutateState((live) => {
    const user = requireUser(req, live);
    const entry: UserReport = {
      ...details, imageUrl, id: randomUUID(), userId: user.id, userEmail: user.email, userName: user.displayName,
      status: 'pending', createdAt: new Date().toISOString(),
    };
    live.reports.unshift(entry);
    return entry;
  });
  return res.status(201).json({ success: true, report });
}

async function updateReport(req: VercelRequest, res: VercelResponse) {
  const body = object(req.body);
  const id = field(body.id, 120, true);
  const status = choice(body.status, ['pending', 'reviewed', 'resolved'] as const);
  if (body.publish != null && typeof body.publish !== 'boolean') throw new HttpError(400, 'Invalid publish choice');
  if (body.publish && status !== 'reviewed') throw new HttpError(400, 'Published reports must be reviewed');
  const report = await adminMutation(req, (db, admin) => {
    const entry = db.reports.find((candidate) => candidate.id === id);
    if (!entry) throw new HttpError(404, 'Report not found');
    if (entry.status === 'found' && !['resolved'].includes(status)) throw new HttpError(400, 'A found item can only be resolved after collection');
    entry.status = status;
    if (status === 'resolved' && db.foundNotices?.some(n => n.reportId === id)) {
      const item = db.lostFoundItems.find(i => i.id === id);
      if (item) item.status = 'claimed';
    }
    if (body.adminNotes != null) entry.adminNotes = field(body.adminNotes, 1000);
    if (body.publish) {
      publishReport(db, entry);
      addAuditEvent(db, admin.id, 'lost_found_report_published');
    }
    return entry;
  });
  return success(res, { report });
}

async function markReportFound(req: VercelRequest, res: VercelResponse) {
  const id = field(object(req.body).id, 120, true);
  if (!foundEmailConfigured()) throw new HttpError(503, 'The found-item email template is not configured yet');
  const result = await adminMutation(req, (db, admin) => {
    const report = db.reports.find(r => r.id === id);
    if (!report) throw new HttpError(404, 'Report not found');
    if (report.type !== 'lost' || ['resolved', 'claimed'].includes(report.status)) throw new HttpError(400, 'Choose an open lost-item report');
    const notice = queueFoundNotice(db, report);
    if (report.status !== 'found') {
      report.status = 'found';
      const item = db.lostFoundItems.find(i => i.id === id);
      if (item) item.status = 'found';
      addAuditEvent(db, admin.id, 'lost_item_found');
    }
    return { report, status: notice.status };
  });
  if (result.status === 'pending') await deliverFoundNotice(id);
  const updated = await readState();
  const notice = updated.foundNotices?.find(n => n.reportId === id);
  return success(res, { report: updated.reports.find(r => r.id === id), notice });
}

async function createAccount(req: VercelRequest, res: VercelResponse) {
  const body = object(req.body);
  const username = usernameField(body.username);
  const email = emailField(body.email);
  const displayName = field(body.displayName, 120, true);
  const role = choice(body.role, ['user', 'admin'] as const);
  if (body.isSuperAdmin != null && typeof body.isSuperAdmin !== 'boolean') throw new HttpError(400, 'Invalid administrator permission');
  const isSuperAdmin = body.isSuperAdmin === true;
  if (isSuperAdmin && role !== 'admin') throw new HttpError(400, 'Super administrators must be administrators');
  const hash = await passwordHash(newPassword(body.password, role === 'admin'));
  const user = await adminMutation(req, (db, admin) => {
    if ((role === 'admin' || isSuperAdmin) && !admin.isSuperAdmin) throw new HttpError(403, 'Only a super administrator may create administrators');
    if (username === setupUsername() || identityTaken(db, username, email)) throw new HttpError(409, 'Username or email is unavailable');
    const account: Account = {
      id: randomUUID(), username, email, displayName, role, isSuperAdmin, passwordHash: hash,
      createdAt: new Date().toISOString(), sessionVersion: 1,
    };
    db.users.push(account);
    addAuditEvent(db, admin.id, 'account_created');
    return safeUser(account);
  });
  return res.status(201).json({ success: true, user });
}

async function changeAccount(req: VercelRequest, res: VercelResponse, id: string) {
  const body = object(req.body);
  if (Object.keys(body).some((key) => !['role', 'displayName', 'email', 'password', 'isSuperAdmin'].includes(key))) {
    throw new HttpError(400, 'Invalid account field');
  }
  const role = body.role == null ? undefined : choice(body.role, ['admin', 'user'] as const);
  if (body.isSuperAdmin != null && typeof body.isSuperAdmin !== 'boolean') throw new HttpError(400, 'Invalid administrator permission');
  const name = body.displayName == null ? undefined : field(body.displayName, 120, true);
  const email = body.email == null ? undefined : emailField(body.email);
  const hash = body.password == null ? undefined : await passwordHash(newPassword(body.password, true));
  const user = await adminMutation(req, (db, admin) => {
    const target = db.users.find((account) => account.id === id && !account.disabledAt);
    if (!target) throw new HttpError(404, 'User not found');
    if ((target.role === 'admin' || role === 'admin' || body.isSuperAdmin != null) && !admin.isSuperAdmin) throw new HttpError(403, 'Only a super administrator may manage administrators');
    const deleting = req.method === 'DELETE';
    if (target.id === admin.id && (deleting || role || hash)) throw new HttpError(400, 'Use your own account settings');
    if (target.role === 'admin' && (deleting || role === 'user') &&
      db.users.filter((account) => account.role === 'admin' && !account.disabledAt).length <= 1) {
      throw new HttpError(409, 'The last administrator must stay active');
    }
    if (target.isSuperAdmin && (deleting || role === 'user' || body.isSuperAdmin === false) &&
      db.users.filter(user => user.role === 'admin' && user.isSuperAdmin && !user.disabledAt).length <= 1) {
      throw new HttpError(409, 'The last super administrator must stay active');
    }
    if (deleting) {
      target.disabledAt = new Date().toISOString();
      target.passwordHash = '';
      revokeUserSessions(db, target);
      addAuditEvent(db, admin.id, 'account_disabled');
      return safeUser(target);
    }

    if (email && identityTaken(db, target.username, email, target.id)) throw new HttpError(409, 'Email is unavailable');
    if (name) target.displayName = name;
    if (email) target.email = email;
    if (hash) target.passwordHash = hash;
    if (hash || (role && role !== target.role) || (body.isSuperAdmin != null && body.isSuperAdmin !== Boolean(target.isSuperAdmin))) revokeUserSessions(db, target);
    if (role) target.role = role;
    if (body.isSuperAdmin != null) target.isSuperAdmin = body.isSuperAdmin === true;
    if (target.role !== 'admin') target.isSuperAdmin = false;
    addAuditEvent(db, admin.id, 'account_updated');
    return safeUser(target);
  });
  return success(res, { user });
}

async function route(req: VercelRequest, res: VercelResponse) {
  const rawRoute = req.query.route;
  const name = (Array.isArray(rawRoute) ? rawRoute.join('/') : rawRoute || '').replace(/^\/|\/$/g, '');
  const accountId = /^admin\/users\/([\w-]{1,120})$/.exec(name)?.[1];
  const key = accountId ? 'admin/users/:id' : name;
  const spec = Object.hasOwn(routes, key) ? routes[key] : undefined;
  if (!spec) {
    if (/^(?:admin\/(?:students(?:\/.*)?|attendance-emails|ai\/.*|conversations)|cron\/attendance-emails)$/.test(name)) throw new HttpError(410, 'Student and attendance features have been retired');
    throw new HttpError(404, 'Unknown endpoint');
  }
  if (!guardRequest(req, res, spec.methods, spec.bytes ?? 8192)) return;
  const method = req.method || 'GET';

  if (name.startsWith('public/') || name.startsWith('cms/')) return cmsRoute(name, req, res);

  if (name === 'health') return res.status(200).json({
    status: 'ok', storageConfigured: storeReady(), aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    foundEmailConfigured: foundEmailConfigured(),
    studentDataRetired: storeReady() ? Boolean((await readState()).studentDataRetiredAt) : false,
    storageMode: privatePath('state.json').includes('/previews/') ? 'isolated-preview' : 'production',
  });

  if (name === 'admin/entry') {
    const user = await getCurrentUser(req);
    if (user?.role === 'user') throw new HttpError(403, 'Administrator permission required');
    res.setHeader('Location', user ? '/' : '/admin/login');
    return res.status(302).end();
  }

  if (!storeReady()) throw new HttpError(503, 'Private storage is unavailable');
  if (name === 'auth/login') return login(req, res);
  if (name === 'auth/register') return register(req, res);
  if (name === 'auth/logout') return logout(req, res);
  if (name === 'auth/admin-setup') return setUpAdministrator(req, res);
  if (name === 'auth/me') {
    const user = await getCurrentUser(req);
    return res.status(200).json({ authenticated: Boolean(user), user: user ? safeUser(user) : null });
  }

  if (!hasSession(req)) throw new HttpError(401, 'Sign in to continue');
  const db = await readState();
  if (name === 'auth/password') {
    const user = authUser(req, db);
    if (!user) throw new HttpError(401, 'Sign in to continue');
    return changePassword(req, res, user);
  }
  const account = requireUser(req, db, name.startsWith('admin/') || name === 'campus-ai');

  if (name === 'campus-ai') {
    if (!account.isSuperAdmin) throw new HttpError(403, 'Super administrator permission required');
    return answerSuperAdmin(req, res, db, account.id);
  }

  if (name === 'user/lost-found') return success(res, { items: publicCatalog(db) });
  if (name === 'user/reports') {
    return method === 'GET'
      ? success(res, { reports: db.reports.filter((report) => report.userId === account.id) })
      : submitReport(req, res, account, db);
  }
  if (name === 'user/preferences') {
    await enforceLimit(res, 'preferences', account.id, 40, 15 * 60_000);
    return setUserLanguage(req, res);
  }
  if (method !== 'GET') await enforceLimit(res, 'admin-write', account.id, 180, 15 * 60_000);
  if (name === 'admin/users') {
    return method === 'GET'
      ? success(res, { users: db.users.filter((user) => !user.disabledAt).map(safeUser) })
      : createAccount(req, res);
  }
  if (accountId) return changeAccount(req, res, accountId);

  if (name === 'admin/reports') {
    return method === 'GET' ? success(res, { reports: db.reports.map(r => ({...r, foundEmailStatus: db.foundNotices?.find(n => n.reportId === r.id)?.status})) }) : updateReport(req, res);
  }
  if (name === 'admin/reports/found') return markReportFound(req, res);

  if (name === 'admin/lost-found') {
    if (method === 'GET') return success(res, { items: db.lostFoundItems, version: versionOf(db.lostFoundItems) });
    const body = object(req.body);
    const versions = await adminMutation(req, (live) =>
      applyUpdates(live, { lostFoundItems: body.items }, { lostFoundItems: body.version }));
    return success(res, { versions });
  }

  if (name === 'admin/state') {
    if (method === 'GET') return success(res, {
      ...getAdminState(db, account),
    });
    const body = object(req.body);
    const saved = await adminMutation(req, (live, admin) => {
      return { versions: applyUpdates(live, object(body.state), object(body.versions), admin) };
    });
    return success(res, { versions: saved.versions });
  }

  throw new HttpError(404, 'Unknown endpoint');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    return await route(req, res);
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ success: false, error: error.message });
    if (error instanceof StorageFailure) {
      console.error('Campus OS storage request failed', error.operation, error.reason);
    } else {
      console.error('Campus OS server operation failed', error instanceof Error ? error.constructor.name : 'UnknownError');
    }
    return res.status(503).json({ success: false, error: 'Server operation unavailable. Please try again.' });
  }
}
