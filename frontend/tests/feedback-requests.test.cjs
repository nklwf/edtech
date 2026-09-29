require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const clientModule = require('../lib/supabase/client.ts');

let rpcCall = null;
let rpcResponse = { data: 'feedback-1', error: null };
clientModule.getSupabase = () => ({ rpc: async (name, payload) => { rpcCall = { name, payload }; return rpcResponse; } });
const { submitFeedbackRequest, validateFeedbackRequest } = require('../lib/feedback-requests.ts');
const migration = fs.readFileSync(path.join(__dirname, '../../supabase/migrations/202609290002_feedback_requests.sql'), 'utf8');

test('successful feedback submission uses the authenticated RPC without user_id or status', async () => {
  assert.equal(await submitFeedbackRequest({ requestType: 'paper', subject: 'physics', paper: 'paper_2', details: '  Please add this.  ' }), 'feedback-1');
  assert.equal(rpcCall.name, 'submit_feedback_request');
  assert.deepEqual(rpcCall.payload, { p_request_type: 'paper', p_subject: 'physics', p_paper: 'paper_2', p_details: 'Please add this.' });
  assert.equal('user_id' in rpcCall.payload, false);
  assert.equal('status' in rpcCall.payload, false);
});

test('invalid request types and details over 1000 characters are rejected', async () => {
  assert.match(validateFeedbackRequest({ requestType: 'invalid', details: '' }), /request type/i);
  assert.match(validateFeedbackRequest({ requestType: 'general', details: 'x'.repeat(1001) }), /1,000/);
  await assert.rejects(submitFeedbackRequest({ requestType: 'invalid', details: '' }), /request type/i);
});

test('RLS permits only ownership reads and no client updates or deletes', () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /for select to authenticated using \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(migration, /for insert to authenticated with check \(user_id = \(select auth\.uid\(\)\) and status = 'open'\)/i);
  assert.doesNotMatch(migration, /create policy[\s\S]*?for update/i);
  assert.doesNotMatch(migration, /create policy[\s\S]*?for delete/i);
  assert.match(migration, /revoke all on public\.feedback_requests from anon, authenticated/i);
  assert.match(migration, /grant select on public\.feedback_requests to authenticated/i);
});

test('anonymous authenticated users can submit and ownership comes from auth.uid()', () => {
  assert.match(migration, /owner_id uuid := auth\.uid\(\)/i);
  assert.match(migration, /grant execute on function public\.submit_feedback_request[\s\S]*to authenticated/i);
  assert.doesNotMatch(migration, /is_anonymous|email/i);
});

test('clients cannot arbitrarily set status or modify another user feedback', () => {
  assert.match(migration, /status text not null default 'open'/i);
  assert.match(migration, /insert into public\.feedback_requests\(user_id, request_type, subject, paper, details\)/i);
  assert.doesNotMatch(migration, /grant (update|delete|insert)/i);
  assert.doesNotMatch(migration, /p_user_id|p_status/i);
});
