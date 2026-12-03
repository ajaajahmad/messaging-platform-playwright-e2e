import { expect, test } from '../../../fixtures/admin-fixtures';
import { getAdminList } from '../../../utils/admin-api';
import { appConfig } from '../../../utils/config';
import { blockWrites } from '../../../utils/write-guard';
import { browserBlockedCases, serverRefusedCases, withRestrictedCharacter, wordListCases } from '../../password-samples';
import { ensureAdminTestRole, newAdminGroupUser } from './test-users';

// Writes, opt-in only (npm run test:admin-write). Create Admin User sets the new admin's password,
// so the INF-14705 policy should apply there as it does in the user panel. The server check tries
// to create a qa_auto_ admin user with a password the policy forbids; if the server wrongly takes
// it, that user stays on staging, Inactive and with a no-permission role, like the ones
// admin-users.spec.ts makes.

test.describe('Create Admin User, password policy', () => {
  test.skip(!appConfig.officialEmailDomain, 'Set official_email_domain in config/qa.properties; admin users need an official email.');

  test.beforeEach(async ({ adminUsersPage, adminUserFormPage }) => {
    await adminUsersPage.open();
    await adminUsersPage.openCreate();
    await adminUserFormPage.expectCreateForm();
  });

  // Found 2026-12-03 and not raised in Jira yet. Pinned: passes while the defect exists and fails
  // once it's fixed; then remove test.fail. Nothing is saved: every write is aborted.
  test('lists the rules a password breaks as it is typed', async ({ page, adminUserFormPage }) => {
    test.fail(true, 'Create Admin User shows no rule list or strength under Password.');
    await blockWrites(page);

    await adminUserFormPage.enter({ password: 'abc' });

    await adminUserFormPage.passwordStrength.expectBrokenRules(['minLength', 'upperCase', 'digit', 'specialCharacter']);
  });

  // One rule of each kind: one the user panel's browser blocks, a restricted character, and two it
  // only lists. The server words them as it does on the reset API.
  const cases: [string, string, RegExp][] = [
    ['under 12 characters', browserBlockedCases[0][1], /minimum 12/i],
    ['a restricted character', withRestrictedCharacter(';'), /restricted characters/i],
    ['four ascending digits', serverRefusedCases[0][1], /sequential/i],
    ['a common word', wordListCases.find(([, , rule]) => rule === 'common')![1], /common/i],
  ];

  for (const [label, password, reason] of cases) {
    test(`refuses to create a user with a password with ${label}`, async ({ adminApi, adminUserFormPage }) => {
      const user = { ...newAdminGroupUser(), password };
      await ensureAdminTestRole(adminApi);
      await adminUserFormPage.enter(user);

      const answer = await adminUserFormPage.save();

      // The create answers "Something went wrong." even when it saves, so the list is the evidence.
      const matches = (await getAdminList<{ username: string }>(adminApi, 'auth/users', { queryterm: user.username })).data.items;
      expect(matches.filter((row) => row.username === user.username), `the server created ${user.username}`).toEqual([]);
      expect(answer).toMatchObject({ success: false });
      expect(answer.message).toMatch(reason);
    });
  }
});
