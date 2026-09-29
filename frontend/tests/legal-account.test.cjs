require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { deleteCurrentAccount, AccountDeletionError } = require('../lib/account-deletion-core.ts');
const frontend = path.resolve(__dirname, '..');
const repo = path.resolve(frontend, '..');
const read = (relative) => fs.readFileSync(path.join(frontend, relative), 'utf8');

test('footer exposes privacy, terms and contact links', () => {
  const footer = read('components/site-footer.tsx');
  for (const route of ['/privacy', '/terms', '/contact']) assert.match(footer, new RegExp(`href: "${route}"`));
  assert.match(footer, /© 2026 SPMCoach/);
  assert.match(read('components/page-shell.tsx'), /<SiteFooter \/>/);
});

test('privacy, terms and contact routes contain the required public information', () => {
  assert.match(read('app/privacy/page.tsx'), /Privacy Policy/);
  assert.match(read('app/privacy/page.tsx'), /29 September 2026/);
  assert.match(read('app/privacy/page.tsx'), /privacy@spmcoach\.com/);
  assert.match(read('app/terms/page.tsx'), /Terms of Use/);
  assert.match(read('app/terms/page.tsx'), /not affiliated with or endorsed/);
  assert.match(read('app/contact/page.tsx'), /mailto:support@spmcoach\.com/);
  assert.match(read('app/contact/page.tsx'), /mailto:privacy@spmcoach\.com/);
});

test('unauthenticated and anonymous users cannot delete an account', async () => {
  const dependencies = { currentUser: async () => null, deleteAuthUser: async () => assert.fail(), clearSession: async () => assert.fail() };
  await assert.rejects(deleteCurrentAccount(dependencies), (error) => error instanceof AccountDeletionError && error.status === 401);
  dependencies.currentUser = async () => ({ id: 'guest', is_anonymous: true });
  await assert.rejects(deleteCurrentAccount(dependencies), (error) => error instanceof AccountDeletionError && error.status === 403);
});

test('deletion targets only the authenticated permanent user and clears their session', async () => {
  let deleted = null; let cleared = false;
  const id = await deleteCurrentAccount({ currentUser: async () => ({ id: 'current-user', is_anonymous: false }), deleteAuthUser: async (userId) => { deleted = userId; }, clearSession: async () => { cleared = true; } });
  assert.equal(id, 'current-user');
  assert.equal(deleted, 'current-user');
  assert.equal(cleared, true);
  assert.equal(deleteCurrentAccount.length, 1); // There is no caller-supplied user-id argument.
});

test('owned tables cascade from auth.users and admin credentials stay server-only', () => {
  const migrations = fs.readdirSync(path.join(repo, 'supabase/migrations')).map((name) => fs.readFileSync(path.join(repo, 'supabase/migrations', name), 'utf8')).join('\n');
  for (const table of ['profiles', 'sessions', 'attempts', 'question_reports']) {
    const pattern = new RegExp('create table public\\.' + table + '[\\s\\S]*?references auth\\.users\\(id\\) on delete cascade');
    assert.match(migrations, pattern);
  }
  const admin = read('lib/supabase/admin.ts');
  assert.match(admin, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(admin, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(read('components/account-settings.tsx'), /SERVICE_ROLE|service-role/);
});
