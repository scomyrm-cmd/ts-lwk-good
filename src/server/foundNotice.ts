import { isEmailAddress } from '../utils/studentContact.js';
import { HttpError } from './security.js';
import { mutateState, type SchoolState, type FoundNotice } from './storage.js';
import type { UserReport } from '../types/index.js';

export function foundEmailConfigured() {
  return Boolean(process.env.EMAILJS_SERVICE_ID && (process.env.EMAILJS_FOUND_TEMPLATE_ID || process.env.EMAILJS_FOUND_TEMPLATE_READY === 'true' && process.env.EMAILJS_TEMPLATE_ID) && process.env.EMAILJS_PUBLIC_KEY &&
    (process.env.VERCEL_ENV !== 'preview' || process.env.EMAILJS_ALLOW_PREVIEW === 'true'));
}

export function foundNoticeParameters(db: SchoolState, report: UserReport) {
  const school = db.schoolInfo?.name || 'Collège Anwal Khénifra';
  const name = report.userName.replace(/[\r\n]/g, ' ').trim();
  const item = report.title.replace(/[\r\n]/g, ' ').trim();
  return {
    to_email: db.users.find(u => u.id === report.userId && !u.disabledAt)?.email || '',
    student_name: name,
    item_name: item,
    school_name: school,
    notification_subject: `Objet retrouvé : ${item} — ${school}`,
    found_message: `Bonjour ${name},\n\nL'objet que vous avez signalé comme perdu (« ${item} ») a été retrouvé. Veuillez vous présenter à l'administration de ${school} pour le récupérer. Une vérification pourra être demandée avant la remise.\n\nCordialement,\nL'Administration Scolaire\n${school}`,
  };
}

export function queueFoundNotice(db: SchoolState, report: UserReport): FoundNotice {
  if (report.type !== 'lost') throw new HttpError(400, 'Only a lost item can be marked found');
  const recipient = db.users.find(u => u.id === report.userId && !u.disabledAt)?.email || '';
  if (!isEmailAddress(recipient)) throw new HttpError(400, 'The reporter needs a valid active account email');
  db.foundNotices ||= [];
  const existing = db.foundNotices.find(n => n.reportId === report.id);
  if (existing) return existing;
  const notice: FoundNotice = { reportId: report.id, recipient,
    status: 'pending', updatedAt: new Date().toISOString() };
  db.foundNotices.push(notice);
  return notice;
}

export async function deliverFoundNotice(reportId: string) {
  const claimed = await mutateState(db => {
    const notice = db.foundNotices?.find(n => n.reportId === reportId);
    const report = db.reports.find(r => r.id === reportId);
    if (!notice || !report || report.status !== 'found' || notice.status !== 'pending') return null;
    notice.status = 'sending';
    notice.updatedAt = new Date().toISOString();
    return { parameters: { ...foundNoticeParameters(db, report), to_email: notice.recipient } };
  });
  if (!claimed) return null;
  let status: FoundNotice['status'] = 'uncertain';
  let error = 'Delivery could not be confirmed. Check EmailJS history before trying again.';
  try {
    const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({ service_id: process.env.EMAILJS_SERVICE_ID,
        template_id: process.env.EMAILJS_FOUND_TEMPLATE_ID || process.env.EMAILJS_TEMPLATE_ID, user_id: process.env.EMAILJS_PUBLIC_KEY,
        template_params: claimed.parameters,
        ...(process.env.EMAILJS_PRIVATE_KEY && { accessToken: process.env.EMAILJS_PRIVATE_KEY }),
      }),
    });
    if (response.ok) { status = 'sent'; error = ''; }
    else if (response.status < 500) { status = 'failed'; error = `EmailJS rejected the notice (HTTP ${response.status}). Check the found-item template and recipient.`; }
  } catch { /* A timed-out request might have been delivered; do not automatically duplicate it. */ }
  await mutateState(db => {
    const notice = db.foundNotices?.find(n => n.reportId === reportId);
    if (notice?.status === 'sending') { notice.status = status; notice.error = error || undefined; notice.updatedAt = new Date().toISOString(); }
  });
  return status;
}
