import { expect, test } from '../../fixtures/test-fixtures';
import { appConfig } from '../../utils/config';
import { blockPasswordChanges, type BlockedRequest } from '../../utils/write-guard';
import {
  acceptedCases,
  allowedSpecialCharacters,
  browserBlockedCases,
  restrictedCharacters,
  serverRefusedCases,
  strengthSteps,
  valid12,
  withRestrictedCharacter,
  wordListCases,
} from '../password-samples';

// Settings > Password applies the INF-14705 policy with the same rule list as the reset screen.
// These run in the shared suite, so they must never change the account's password: every change
// request is aborted (blockPasswordChanges, with service workers blocked so none slips past), and
// Save is only ever sent with a made-up current password. What the server does with a change is
// checked on demand in specs/password-policy/change-password-api.spec.ts.

const notTheCurrentPassword = 'Not-the-current-1';

test.use({ serviceWorkers: 'block' });

let changeRequests: BlockedRequest[];

test.beforeEach(async ({ context, passwordSettingsPage }) => {
  changeRequests = await blockPasswordChanges(context);
  await passwordSettingsPage.open();
});

test.describe('Settings > Password policy', () => {
  test('lists the rule each password breaks as it is typed', async ({ passwordSettingsPage }) => {
    await passwordSettingsPage.expectWordListsLoaded();

    for (const [label, password, rule] of [...browserBlockedCases, ...serverRefusedCases, ...wordListCases]) {
      await test.step(label, async () => {
        await passwordSettingsPage.typeNewPassword(password);
        await passwordSettingsPage.passwordStrength.expectBrokenRules([rule]);
      });
    }
  });

  test('lists each restricted character', async ({ passwordSettingsPage }) => {
    for (const character of restrictedCharacters) {
      await passwordSettingsPage.typeNewPassword(withRestrictedCharacter(character));
      await passwordSettingsPage.passwordStrength.expectBrokenRules(['restrictedCharacter']);
    }
  });

  test('lists company words in any case', async ({ passwordSettingsPage }) => {
    test.skip(appConfig.passwordCompanyWords.length === 0, 'Add password_company_words to config/qa.properties to run this test.');
    await passwordSettingsPage.expectWordListsLoaded();

    for (const word of appConfig.passwordCompanyWords) {
      for (const casing of [word.toLowerCase(), word[0].toUpperCase() + word.slice(1).toLowerCase()]) {
        await passwordSettingsPage.typeNewPassword(`Hq7#${casing}9!`);
        await passwordSettingsPage.passwordStrength.expectRuleBroken('companyWord');
      }
    }
  });

  test('lists no rule for passwords inside the policy', async ({ passwordSettingsPage }) => {
    await passwordSettingsPage.expectWordListsLoaded();

    for (const [label, password] of acceptedCases) {
      await test.step(label, async () => {
        await passwordSettingsPage.typeNewPassword(password);
        await passwordSettingsPage.passwordStrength.expectNoRulesBroken();
      });
    }

    for (const character of allowedSpecialCharacters) {
      await passwordSettingsPage.typeNewPassword(`Hq7${character}Lm3Pz9Wk`);
      await passwordSettingsPage.passwordStrength.expectNoRulesBroken();
    }
  });

  test('shows the strength while typing', async ({ passwordSettingsPage }) => {
    await passwordSettingsPage.expectWordListsLoaded();

    await passwordSettingsPage.typeNewPassword(strengthSteps.weak.password);
    await passwordSettingsPage.passwordStrength.expectBrokenRules(strengthSteps.weak.brokenRules);
    await passwordSettingsPage.passwordStrength.expectStrength('weak');

    await passwordSettingsPage.typeNewPassword(strengthSteps.good);
    await passwordSettingsPage.passwordStrength.expectNoRulesBroken();
    await passwordSettingsPage.passwordStrength.expectStrength('good');

    await passwordSettingsPage.typeNewPassword(strengthSteps.strong);
    await passwordSettingsPage.passwordStrength.expectStrength('strong');
  });
});

test.describe('Settings > Password, Save', () => {
  for (const [label, password, rule] of browserBlockedCases) {
    test(`refuses a password with ${label} without sending it`, async ({ passwordSettingsPage }) => {
      await passwordSettingsPage.enterPasswords(notTheCurrentPassword, password, password);
      await passwordSettingsPage.passwordStrength.expectBrokenRules([rule]);

      expect(await passwordSettingsPage.save()).toBe('Invalid New Password');
      expect(changeRequests).toEqual([]);
    });
  }

  test('refuses a confirm password that does not match without sending it', async ({ passwordSettingsPage }) => {
    await passwordSettingsPage.enterPasswords(notTheCurrentPassword, valid12, `${valid12}x`);
    await passwordSettingsPage.expectMismatchError();

    expect(await passwordSettingsPage.save()).toBe('Invalid New Password');
    expect(changeRequests).toEqual([]);
  });

  test('asks for every field when they are empty', async ({ passwordSettingsPage }) => {
    await passwordSettingsPage.save();

    await passwordSettingsPage.expectRequiredErrors();
    expect(changeRequests).toEqual([]);
  });

  // The browser only lists this rule and leaves the verdict to the server. The request is aborted
  // here; the server's answer is checked in the on-demand change-password API spec.
  test('sends a password the browser only lists to the server', async ({ passwordSettingsPage }) => {
    const [, password, rule] = serverRefusedCases[0];
    await passwordSettingsPage.enterPasswords(notTheCurrentPassword, password, password);
    await passwordSettingsPage.passwordStrength.expectBrokenRules([rule]);

    await passwordSettingsPage.clickSave();

    await expect.poll(() => changeRequests.length).toBe(1);
    expect(changeRequests).toEqual([expect.objectContaining({ method: 'POST', path: '/api/v1/user/settings/change-password' })]);
  });
});

// Found 2026-12-03 and not raised in Jira yet. Pinned: each passes while the defect exists and
// fails once it's fixed; then remove test.fail.
test.describe('Settings > Password, accessibility', () => {
  test('names each password field by its label', async ({ passwordSettingsPage }) => {
    test.fail(true, 'The labels are not tied to their inputs; every field is named "Type here...".');

    await passwordSettingsPage.expectFieldsNamedByTheirLabels();
  });

  test('ties the rule list to New Password', async ({ passwordSettingsPage }) => {
    test.fail(true, 'New Password has no aria-describedby, so screen readers do not read the rules with it.');
    await passwordSettingsPage.typeNewPassword('abc');

    await passwordSettingsPage.expectNewPasswordDescribedBy('minLength');
  });

  test('announces the rules as they change', async ({ passwordSettingsPage }) => {
    test.fail(true, 'The rule list is not in a live region, so changes are not announced.');
    await passwordSettingsPage.typeNewPassword('abc');

    await passwordSettingsPage.passwordStrength.expectAnnouncedOnChange();
  });
});
