import { test } from '../../fixtures/test-fixtures';
import { appConfig } from '../../utils/config';
import { readForgotPasswordAccount, updateUserPassword } from '../../utils/test-data';
import { browserBlockedCases } from '../password-samples';

// How the reset screen's password rules reach people who use a screen reader or a phone. Each test
// requests one forgot-password OTP to reach the screen. Nothing here should change the password;
// the one Reset click sends a password the browser blocks, and if it were ever accepted, it is
// saved to userdata.json before the test fails.

const account = readForgotPasswordAccount();

test.use({ useAuthenticatedSession: false });

test.describe('Reset password screen', () => {
  test.skip(!account, 'Add mobile_last_four_digits and one_time_password to a userdata.json row to run these tests.');

  test.beforeEach(async ({ page, loginPage, forgotPasswordPage }) => {
    await page.goto(appConfig.appUrl, { waitUntil: 'domcontentloaded' });
    await loginPage.openForgotPassword();
    await forgotPasswordPage.reachResetPasswordScreen(account!);
  });

  // Found 2026-12-03 and not raised in Jira yet. Pinned: each passes while the defect exists and
  // fails once it's fixed; then remove test.fail.
  test.describe('with a screen reader', () => {
    test('ties the rule list to New Password', async ({ forgotPasswordPage }) => {
      test.fail(true, 'New Password has no aria-describedby, so screen readers do not read the rules with it.');
      const { resetPasswordPage } = forgotPasswordPage;
      await resetPasswordPage.typeNewPassword('abc');

      await resetPasswordPage.expectNewPasswordDescribedBy('minLength');
    });

    test('announces the rules as they change', async ({ forgotPasswordPage }) => {
      test.fail(true, 'The checklist is not in a live region, so changes are not announced.');
      const { resetPasswordPage } = forgotPasswordPage;
      await resetPasswordPage.typeNewPassword('abc');

      await resetPasswordPage.passwordChecklist.expectAnnouncedOnChange();
    });
  });

  // 360 by 740 is the smallest common Android screen.
  test.describe('on a phone', () => {
    test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

    test('fits the screen with the checklist showing', async ({ forgotPasswordPage }) => {
      const { resetPasswordPage } = forgotPasswordPage;

      await resetPasswordPage.typeNewPassword('abc');
      await resetPasswordPage.passwordChecklist.expectUnmet(['minLength', 'upperCase', 'digit', 'specialCharacter']);

      await resetPasswordPage.expectFitsViewportWidth();
    });

    test('blocks a password that breaks a rule', async ({ forgotPasswordPage }) => {
      const { resetPasswordPage } = forgotPasswordPage;
      const [, password] = browserBlockedCases[0];
      await resetPasswordPage.typeNewPassword(password);
      await resetPasswordPage.passwordChecklist.expectUnmet(['minLength']);
      await resetPasswordPage.enterPasswords(password, password);

      if ((await resetPasswordPage.submitReset()) === 'accepted') {
        updateUserPassword(account!.username, password);
        throw new Error('Staging accepted a password it should refuse. userdata.json now holds that password.');
      }

      await resetPasswordPage.expectRequirementsNotMet();
      await resetPasswordPage.expectDisplayed();
    });
  });
});
