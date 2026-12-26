import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { retireStudentData, type SchoolState } from '../src/server/storage.js';
import { applyUpdates } from '../src/server/records.js';
import { moderateReport } from '../src/server/reportModeration.js';

test('retiring the registry erases student data, old mail, and linked IDs while keeping lost and found plus accounts', () => {
  const state = {
    users: [{ id: 'owner', username: 'owner', role: 'admin', createdAt: '2025-01-01' }],
    reports: [{ id: 'report-one', title: 'Lost bag' }],
    students: [{ id: 'student-one' }], studentsLastSaved: 'yesterday', attendance: [{ studentId: 'student-one' }],
    lostFoundItems: [{ id: 'item-one', itemName: 'Bag', claimedStudentId: 'student-one' }],
    attendanceEmails: [{ id: 'mail-one' }], emailDispatch: { owner: 'mail' },
    conversations: [{ id: 'student-conversation' }], aiOperations: [{ id: 'student-operation' }],
    activities: [{ id: 'student-activity' }], notifications: [{ id: 'student-notification' }], auditEvents: [{ type: 'attendance' }],
    schoolInfo: { classGroups: ['2APIC 1'] }, settings: { notifications: { absence: true } },
  } as unknown as SchoolState;
  assert.equal(retireStudentData(state), true);
  assert.equal(retireStudentData(state), false);
  for (const key of ['students', 'attendance', 'attendanceEmails', 'conversations', 'aiOperations', 'activities', 'notifications', 'auditEvents'] as const) assert.deepEqual(state[key], []);
  assert.equal(state.studentsLastSaved, undefined);
  assert.equal(state.emailDispatch, undefined);
  assert.equal(state.lostFoundItems[0].claimedStudentId, undefined);
  assert.equal(state.lostFoundItems[0].itemName, 'Bag');
  assert.equal(state.reports[0].title, 'Lost bag');
  assert.equal(state.users[0].isSuperAdmin, true);
  assert.deepEqual(state.schoolInfo?.classGroups, []);
  assert.equal(state.settings?.notifications.absence, false);
  assert.throws(() => applyUpdates(state, { students: [] }, {}), { status: 410 });
  assert.throws(() => applyUpdates(state, { attendance: [] }, {}), { status: 410 });
});

test('lost and found screening accepts clean reports, rejects unsafe content, and fails closed', async () => {
  const clean = await moderateReport({ text: 'Blue school bag in the library' }, async () => ({ safe: true, reason: '' }));
  assert.equal(clean, undefined);
  await assert.rejects(moderateReport({ text: 'Harassment' }, async () => ({ safe: false, reason: 'Profanity' })), { status: 422 });
  await assert.rejects(moderateReport({ text: 'Bag' }, async () => { throw new Error('Provider down'); }), { status: 503 });
  await assert.rejects(moderateReport({ text: 'Bag', imageData: 'data:image/png;base64,YWJj' }, async () => ({ safe: true, reason: '' })), { status: 400 });
});

test('school item photos are normalized before moderation and stripped of metadata', async () => {
  const source = await sharp({ create: { width: 120, height: 80, channels: 3, background: 'blue' } }).png().toBuffer();
  let photoSent = false;
  const result = await moderateReport({ text: 'Blue bag', imageData: 'data:image/png;base64,' + source.toString('base64') }, async (_, image) => {
    photoSent = image?.mimeType === 'image/webp' && Boolean(image.data);
    return { safe: true, reason: '' };
  });
  assert.equal(photoSent, true);
  assert.match(result || '', /^data:image\/webp;base64,/);
});
