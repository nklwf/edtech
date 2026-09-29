require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const clientModule = require('../lib/supabase/client.ts');

let response = { data: { display_name: '  Nikhil  ' }, error: null };
let requestedUser = null;
clientModule.getSupabase = () => ({
  from: (table) => {
    assert.equal(table, 'profiles');
    return {
      select: (columns) => {
        assert.equal(columns, 'display_name');
        return {
          eq: (column, value) => {
            assert.equal(column, 'id');
            requestedUser = value;
            return { maybeSingle: async () => response };
          },
        };
      },
    };
  },
});

const { getDisplayName } = require('../lib/profile.ts');

test('profile display name is trimmed and scoped to the current user', async () => {
  assert.equal(await getDisplayName('user-1'), 'Nikhil');
  assert.equal(requestedUser, 'user-1');
});

test('missing or blank profile names use the generic greeting', async () => {
  response = { data: { display_name: '   ' }, error: null };
  assert.equal(await getDisplayName('user-1'), null);
  response = { data: null, error: null };
  assert.equal(await getDisplayName('user-1'), null);
});

test('profile lookup errors remain available for the hook to handle quietly', async () => {
  response = { data: null, error: new Error('profile unavailable') };
  await assert.rejects(getDisplayName('user-1'), /profile unavailable/);
});
