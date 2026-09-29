require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const clientModule = require('../lib/supabase/client.ts');
let user = null;
let creations = 0;
let updated = [];
let profileFailure = false;
let resetRequest = null;
let updateError = null;
const client = {
  auth: {
    getSession: async () => ({ data: { session: user ? { user } : null }, error: null }),
    signInAnonymously: async () => { creations++; user = { id: 'guest-id', is_anonymous: true }; return { data: { user }, error: null }; },
    getUser: async () => ({ data: { user }, error: null }),
    updateUser: async (fields) => {
      updated.push(fields);
      if (updateError) return { data: { user: null }, error: updateError };
      user = { ...user, ...fields };
      return { data: { user }, error: null };
    },
    resetPasswordForEmail: async (email, options) => { resetRequest = { email, options }; return { data: {}, error: null }; },
  },
  from: () => ({ upsert: () => ({ abortSignal: async () => ({ error: profileFailure ? { message: 'profile unavailable' } : null }) }) }),
};
clientModule.getSupabase = () => client;
const { ensurePracticeUser, beginAccountUpgrade, setAccountPassword, requestPasswordReset, updateRecoveredPassword, validateNewPassword } = require('../lib/auth.ts');
global.window = { location: { origin: 'http://localhost:3000' } };

test('anonymous creation is lazy, deduplicated, and restores existing identity', async () => {
  assert.equal(creations, 0);
  const [a, b] = await Promise.all([ensurePracticeUser(), ensurePracticeUser()]);
  assert.equal(creations, 1); assert.equal(a.id, b.id);
  assert.equal((await ensurePracticeUser()).id, a.id); assert.equal(creations, 1);
});
test('password reset request uses the update-password redirect', async () => {
  const error = await requestPasswordReset('student@example.test', 'https://spmcoach.example');
  assert.equal(error, null);
  assert.deepEqual(resetRequest, {
    email: 'student@example.test',
    options: { redirectTo: 'https://spmcoach.example/update-password' },
  });
});
test('recovery updates the current user password', async () => {
  await updateRecoveredPassword('new-password-for-test');
  assert.deepEqual(updated.at(-1), { password: 'new-password-for-test' });
  updateError = new Error('reset session expired');
  await assert.rejects(updateRecoveredPassword('another-password'), /expired/);
  updateError = null;
});
test('new recovery passwords require length and matching confirmation', () => {
  assert.match(validateNewPassword('short', 'short'), /8 characters/);
  assert.match(validateNewPassword('long-enough', 'different'), /do not match/);
  assert.equal(validateNewPassword('long-enough', 'long-enough'), null);
});
test('upgrade links email then verified password without replacing user or storing passwords', async () => {
  updated = [];
  const original = user.id;
  profileFailure = true;
  const message = await beginAccountUpgrade('student@example.test', 'Student');
  assert.match(message, /display name could not/);
  assert.deepEqual(updated[0], { email: 'student@example.test' });
  await assert.rejects(setAccountPassword('password-for-test'), /Verify/);
  user.email_confirmed_at = '2026-09-26T00:00:00Z';
  await setAccountPassword('password-for-test');
  assert.equal(user.id, original); assert.equal(creations, 1);
  assert.deepEqual(updated[1], { password: 'password-for-test' });
});
