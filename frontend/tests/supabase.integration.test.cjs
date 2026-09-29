// Opt-in: use a disposable Supabase project with the migration applied and anonymous Auth enabled.
// Admin key is test-process-only, used to verify email and delete test users. Never NEXT_PUBLIC_*.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createClient } = require('@supabase/supabase-js');
const { randomUUID } = require('node:crypto');
const { completion } = require('./fixtures.cjs');
const url = process.env.SUPABASE_TEST_URL;
const key = process.env.SUPABASE_TEST_PUBLISHABLE_KEY;
const adminKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const enabled = !!(url && key && adminKey);
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

test('live Supabase: atomicity, repeat attempts, RLS, anonymous upgrade, and another-device login', { skip: !enabled }, async (t) => {
  const admin = createClient(url, adminKey, options);
  const a = createClient(url, key, options); const b = createClient(url, key, options);
  const ids = [];
  async function save(client, owner, value) {
    return client.rpc('complete_session', {
      p_user_id: owner,
      p_session: { id: value.session.session_id, session_type: value.mock ? 'mock' : 'practice', completed_at: value.session.completed_at, session_config: value.session.config, mock_metadata: value.mock },
      p_answers: value.session.answers,
    });
  }
  try {
    for (const client of [a, b]) {
      const result = await client.auth.signInAnonymously(); assert.ifError(result.error);
      assert.equal(result.data.user.is_anonymous, true); ids.push(result.data.user.id);
    }
    const [owner, other] = ids;
    const value = completion(randomUUID());
    await t.test('five occurrences, repeat run, concurrent retry, conflicting ID, atomic rollback', async () => {
      assert.ifError((await save(a, owner, value)).error);
      const retries = await Promise.all([save(a, owner, value), save(a, owner, value)]);
      retries.forEach((r) => assert.ifError(r.error));
      assert.ifError((await save(a, owner, completion(randomUUID()))).error);
      const attempts = await a.from('attempts').select('*'); assert.ifError(attempts.error); assert.equal(attempts.data.length, 10);
      const sessions = await a.from('sessions').select('*'); assert.equal(sessions.data.length, 2);
      const conflict = structuredClone(value); conflict.session.answers[0].chapter = 'Changed';
      assert.ok((await save(a, owner, conflict)).error);
      const invalid = completion(randomUUID()); invalid.session.answers[4].correct_option = 'Z';
      assert.ok((await save(a, owner, invalid)).error);
      assert.deepEqual((await a.from('sessions').select('*').eq('id', invalid.session.session_id)).data, []);
    });
    await t.test('40-question mock persists unanswered questions as incorrect', async () => {
      const mock = completion(randomUUID(), 40, true); assert.ifError((await save(a, owner, mock)).error);
      const result = await a.from('attempts').select('*').eq('session_id', mock.session.session_id);
      assert.equal(result.data.length, 40); assert.equal(result.data.filter((r) => r.selected_option === null && !r.is_correct).length, 20);
    });
    await t.test('RLS isolates profiles, sessions and attempts; clients cannot edit history', async () => {
      assert.ifError((await a.from('profiles').upsert({ id: owner, display_name: 'Test' })).error);
      for (const table of ['profiles', 'sessions', 'attempts']) {
        const result = await b.from(table).select('*'); assert.ifError(result.error); assert.deepEqual(result.data, []);
      }
      assert.ok((await b.from('profiles').insert({ id: owner })).error);
      const profileChange = await b.from('profiles').update({ display_name: 'tampered' }).eq('id', owner).select();
      assert.ok(profileChange.error || profileChange.data.length === 0);
      assert.equal((await a.from('profiles').select('display_name').eq('id', owner).single()).data.display_name, 'Test');
      assert.ok((await save(b, owner, completion(randomUUID()))).error);
      assert.ok((await save(b, other, value)).error);
      assert.ok((await b.from('sessions').insert({ id: randomUUID(), user_id: owner, session_type: 'practice', completed_at: value.session.completed_at })).error);
      assert.ok((await b.from('attempts').insert({ session_id: value.session.session_id, user_id: owner, question_index: 0, ...value.session.answers[0] })).error);
      assert.ok((await a.from('attempts').update({ chapter: 'tampered' }).eq('session_id', value.session.session_id)).error);
      assert.ok((await a.from('sessions').update({ user_id: other }).eq('id', value.session.session_id)).error);
    });
    await t.test('verified email/password upgrade retains identity and history on a fresh client', async () => {
      const email = `stage-b-${randomUUID()}@example.com`; const password = `Test-${randomUUID()}!`;
      // Email delivery itself is a manual acceptance check. Admin confirmation keeps this test deterministic.
      assert.ifError((await admin.auth.admin.updateUserById(owner, { email, email_confirm: true })).error);
      assert.ifError((await a.auth.refreshSession()).error);
      assert.ifError((await a.auth.updateUser({ password })).error);
      assert.equal((await a.auth.getUser()).data.user.id, owner);
      const device = createClient(url, key, options);
      const login = await device.auth.signInWithPassword({ email, password }); assert.ifError(login.error); assert.equal(login.data.user.id, owner);
      const history = await device.from('sessions').select('*'); assert.ifError(history.error); assert.equal(history.data.length, 3);
      assert.ifError((await device.auth.signOut()).error);
      const afterLogout = await device.from('sessions').select('*'); assert.ok(afterLogout.error || afterLogout.data.length === 0);
    });
  } finally {
    for (const id of ids) { const result = await admin.auth.admin.deleteUser(id); assert.ifError(result.error); }
  }
});
