import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateAssistantAction } from '../src/server/superAdminAssistant.js';
import { foundNoticeParameters, queueFoundNotice } from '../src/server/foundNotice.js';
import type { SchoolState } from '../src/server/storage.js';
import type { UserReport } from '../src/types/index.js';

const report: UserReport = { id:'lost-1', userId:'user-1', userEmail:'student@example.org', userName:'Example Student',
  type:'lost', title:'Blue backpack', category:'Bags', location:'Courtyard', description:'Blue', date:'2026-12-26',
  contact:'student@example.org', status:'reviewed', createdAt:'2026-12-26T00:00:00.000Z' };

function state() {
  return { reports:[{...report}], lostFoundItems:[], users:[{id:'user-1',email:report.userEmail}], foundNotices:[], schoolInfo:{name:'Collège Anwal Khénifra'} } as unknown as SchoolState;
}

test('found notices go only to the lost-report owner and queue once', () => {
  const db = state();
  const first = queueFoundNotice(db, db.reports[0]);
  assert.equal(first.recipient, report.userEmail);
  assert.equal(queueFoundNotice(db, db.reports[0]), first);
  assert.equal(db.foundNotices?.length, 1);
  const params = foundNoticeParameters(db, db.reports[0]);
  assert.equal(params.to_email, report.userEmail);
  assert.match(params.found_message, /administration/);
  assert.doesNotMatch(params.found_message, /absen[ct]/i);
  assert.throws(() => queueFoundNotice(db, {...report,type:'found',id:'found-1'}), /lost item/);
  db.users[0].email = 'updated@example.org';
  assert.equal(foundNoticeParameters(db,db.reports[0]).to_email,'updated@example.org');
});

test('AI proposes only validated existing record actions', () => {
  const db = state();
  const cmsIds = new Set(['news-1']);
  assert.equal(validateAssistantAction({kind:'report',id:'imaginary',status:'found'},db,cmsIds),null);
  assert.equal(validateAssistantAction({kind:'report',id:'lost-1',status:'found',publish:true},db,cmsIds),null);
  assert.deepEqual(validateAssistantAction({kind:'report',id:'lost-1',status:'found'},db,cmsIds),
    {kind:'report',id:'lost-1',status:'found',publish:false,adminNotes:''});
  assert.equal(validateAssistantAction({kind:'news_update',id:'unknown',title:'T',summary:'',body:'B',status:'draft',contentKind:'news'},db,cmsIds),null);
  assert.equal(validateAssistantAction({kind:'account',id:'unknown',role:'admin'},db,cmsIds),null);
});
