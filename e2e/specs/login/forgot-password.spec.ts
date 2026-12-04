import { test } from '../../fixtures/test-fixtures';
import type { ResetPasswordPage } from '../../pages/login/reset-password.page';
import { checklistRuleFor } from '../../pages/components/password-checklist.component';
import { appConfig } from '../../utils/config';
import { readForgotPasswordAccount, updateUserPassword } from '../../utils/test-data';
import {
  acceptedCases,
  allowedSpecialCharacters,
  browserBlockedCases,
  restrictedCharacters,
  serverRefusedCases,
  strengthSteps,
  wordListCases,
} from '../password-samples';

// This is the same account auth setup logs in with. Every password these tests submit should be
// refused or is the current one, so userdata.json stays valid; expectResetRefused covers the case
// where the app wrongly accepts one.
const account = readForgotPasswordAccount();

// If staging ever accepts one of these passwords, the account's password really changes. Store it
// before failing, so later runs can still log in.
async function expectResetRefused(resetPasswordPage: ResetPasswordPage, submittedPassword: string): Promise<void> {
  if ((await resetPasswordPage.submitReset()) === 'accepted') {
    updateUserPassword(account!.username, submittedPassword);
    throw new Error('Staging accepted a password it should refuse. userdata.json now holds that password.');
  }
}

test.use({ useAuthenticatedSession: false });

test.describe('Forgot password', () => {
  test.skip(!account, 'Add mobile_last_four_digits and one_time_password to a userdata.json row to run these tests.');

  test.beforeEach(async ({ page, loginPage, forgotPasswordPage }) => {
    await page.goto(appConfig.appUrl, { waitUntil: 'domcontentloaded' });
    await loginPage.openForgotPassword();
    await forgotPasswordPage.expectDisplayed();
  });

  test('shows required errors when fields are empty', async ({ forgotPasswordPage }) => {
    await forgotPasswordPage.clickConfirm();

    await forgotPasswordPage.expectRequiredFieldErrors();
  });

  test('requires the username when only the mobile digits are given', async ({ forgotPasswordPage }) => {
    await forgotPasswordPage.enterMobileLast4(account!.mobileLast4);
    await forgotPasswordPage.clickConfirm();

    await forgotPasswordPage.expectUsernameRequiredError();
  });

  test('limits the mobile digits to 4 characters', async ({ forgotPasswordPage }) => {
    await forgotPasswordPage.enterMobileLast4('123456');

    await forgotPasswordPage.expectMobileLast4Value('1234');
  });

  for (const [label, digits] of [
    ['fewer than 4', '12'],
    ['non-numeric', 'ab1c'],
  ]) {
    test(`rejects ${label} mobile digits`, async ({ forgotPasswordPage }) => {
      await forgotPasswordPage.requestOtp(account!.username, digits);

      await forgotPasswordPage.expectInvalidMobileError();
      await forgotPasswordPage.expectDisplayed();
    });
  }

  test('rejects wrong mobile digits', async ({ forgotPasswordPage }) => {
    const wrongDigits = account!.mobileLast4 === '0000' ? '1111' : '0000';

    await forgotPasswordPage.requestOtp(account!.username, wrongDigits);

    await forgotPasswordPage.expectInvalidCombinationError();
  });

  test('rejects an unknown username', async ({ forgotPasswordPage }) => {
    await forgotPasswordPage.requestOtp('no.such.user.qa@example.com', account!.mobileLast4);

    await forgotPasswordPage.expectInvalidCombinationError();
  });

  test('cancel returns to the login page', async ({ loginPage, forgotPasswordPage }) => {
    await forgotPasswordPage.cancel();

    await loginPage.expectLoggedOut();
  });

  test('rejects a wrong OTP', async ({ forgotPasswordPage }) => {
    const wrongOtp = account!.otp === '000000' ? '111111' : '000000';

    await forgotPasswordPage.requestOtp(account!.username, account!.mobileLast4);
    await forgotPasswordPage.verifyOtpPage.expectDisplayed();
    await forgotPasswordPage.verifyOtpPage.submitOtp(wrongOtp);

    await forgotPasswordPage.verifyOtpPage.expectInvalidOtpError();
  });

  test('cancelling OTP verification returns to login after confirmation', async ({ loginPage, forgotPasswordPage }) => {
    await forgotPasswordPage.requestOtp(account!.username, account!.mobileLast4);
    await forgotPasswordPage.verifyOtpPage.expectDisplayed();
    await forgotPasswordPage.verifyOtpPage.cancel();

    await loginPage.expectLoggedOut();
  });

  test.describe('Reset password', () => {
    test.beforeEach(async ({ forgotPasswordPage }) => {
      await forgotPasswordPage.reachResetPasswordScreen(account!);
    });

    test('shows required errors when both fields are empty', async ({ forgotPasswordPage }) => {
      const { resetPasswordPage } = forgotPasswordPage;

      await resetPasswordPage.clickReset();

      await resetPasswordPage.expectRequiredErrors();
      await resetPasswordPage.expectDisplayed();
    });

    // Since 2026-12-04 the screen shows a checklist of every rule while New Password has focus, and
    // refuses a password that breaks one with a banner, without sending it. Only rules the browser
    // can't check, like the username, reach the server, whose refusal shows in the same banner.
    test.describe('Password policy', () => {
      test('shows every rule while New Password has focus', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;

        await resetPasswordPage.typeNewPassword('abc');

        await resetPasswordPage.passwordChecklist.expectShown();
        await resetPasswordPage.passwordChecklist.expectUnmet(['minLength', 'upperCase', 'digit', 'specialCharacter']);
      });

      // Each breaks one rule the checklist names, so the checklist marks only that rule. Since the
      // evening of 2026-12-04, ~ is a restricted character and doesn't count as the special one.
      const checklistCases = [
        ...[...browserBlockedCases, ...serverRefusedCases, ...wordListCases].filter(([, , rule]) => checklistRuleFor(rule)),
        ['~ as its only special character', 'Hq7~Lm3Pz9Wk', 'specialCharacter'] as const,
      ];

      for (const [label, password, rule] of checklistCases) {
        test(`refuses a password with ${label}`, async ({ forgotPasswordPage }) => {
          const { resetPasswordPage } = forgotPasswordPage;
          if (wordListCases.some(([, sample]) => sample === password)) await forgotPasswordPage.expectWordListsLoaded();

          await resetPasswordPage.typeNewPassword(password);
          await resetPasswordPage.passwordChecklist.expectUnmet([checklistRuleFor(rule)!]);
          await resetPasswordPage.enterPasswords(password, password);
          await expectResetRefused(resetPasswordPage, password);

          await resetPasswordPage.expectRequirementsNotMet();
          await resetPasswordPage.expectDisplayed();
        });
      }

      // A restricted character makes the special character count as missing, even beside an allowed one.
      test('refuses each restricted character', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;
        let password = '';

        for (const character of restrictedCharacters) {
          password = `Hq7#${character}Lm3Pz9W`;
          await resetPasswordPage.typeNewPassword(password);
          await resetPasswordPage.passwordChecklist.expectUnmet(['specialCharacter']);
        }
        await resetPasswordPage.enterPasswords(password, password);
        await expectResetRefused(resetPasswordPage, password);

        await resetPasswordPage.expectRequirementsNotMet();
      });

      // Both fields stop at 64 characters, so a longer password is cut to its first 64, which may
      // be valid. Never click Reset here: it would set that password.
      test('stops both fields at 64 characters', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;
        const [, password] = browserBlockedCases.find(([, , rule]) => rule === 'maxLength')!;

        await resetPasswordPage.enterPasswords(password, password);

        await resetPasswordPage.expectPasswordsCappedAt(64);
      });

      // The checklist has no entry for company words, so it shows every rule met, yet Reset refuses
      // them and asks the user to review highlighted rules.
      const uncheckedCases: [string, string][] = appConfig.passwordCompanyWords.flatMap((word, index): [string, string][] => [
        [`company word ${index + 1} in lower case`, `Hq7#${word.toLowerCase()}9!`],
        [`company word ${index + 1} capitalised`, `Hq7#${word[0].toUpperCase()}${word.slice(1).toLowerCase()}9!`],
      ]);

      for (const [label, password] of uncheckedCases) {
        test(`refuses a password with ${label}`, async ({ forgotPasswordPage }) => {
          const { resetPasswordPage } = forgotPasswordPage;
          await forgotPasswordPage.expectWordListsLoaded();

          await resetPasswordPage.enterPasswords(password, password);
          await expectResetRefused(resetPasswordPage, password);

          await resetPasswordPage.expectRequirementsNotMet();
        });

        // INF-14786. Pinned: passes while the defect exists and fails once it's fixed; then remove
        // test.fail.
        test(`marks a broken rule for a password with ${label}`, async ({ forgotPasswordPage }) => {
          test.fail(true, 'The checklist has no entry for this rule and shows every rule met.');
          const { resetPasswordPage } = forgotPasswordPage;
          await forgotPasswordPage.expectWordListsLoaded();

          await resetPasswordPage.typeNewPassword(password);

          await resetPasswordPage.passwordChecklist.expectSomeRuleUnmet();
        });
      }

      // INF-14787. The snackbar says "Please review the highlighted rules", but the checklist
      // closes with New Password's focus, so none are in view.
      test('keeps the broken rules in view after a refused Reset', async ({ forgotPasswordPage }) => {
        test.fail(true, 'The checklist is hidden once New Password loses focus.');
        const { resetPasswordPage } = forgotPasswordPage;
        const [, password] = browserBlockedCases[0];
        await resetPasswordPage.enterPasswords(password, password);
        await expectResetRefused(resetPasswordPage, password);
        await resetPasswordPage.expectRequirementsNotMet();

        await resetPasswordPage.passwordChecklist.expectShown();
      });

      // The browser can't check this rule, so the password reaches the server, which refuses it.
      test('shows the server refusal for a password containing the username', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;
        const password = `Hq7#${account!.username}9!`;

        await resetPasswordPage.typeNewPassword(password);
        await resetPasswordPage.passwordChecklist.expectAllMet();
        await resetPasswordPage.enterPasswords(password, password);
        await expectResetRefused(resetPasswordPage, password);

        await resetPasswordPage.expectServerRefusal('Password should not contain your username or email id');
      });

      // These type a valid password and never click Reset, which would change it.
      for (const [label, password] of acceptedCases) {
        test(`allows a password with ${label}`, async ({ forgotPasswordPage }) => {
          const { resetPasswordPage } = forgotPasswordPage;
          await forgotPasswordPage.expectWordListsLoaded();

          await resetPasswordPage.typeNewPassword(password);

          await resetPasswordPage.passwordChecklist.expectAllMet();
        });
      }

      test('allows each special character outside the restricted set', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;

        for (const character of allowedSpecialCharacters) {
          await resetPasswordPage.typeNewPassword(`Hq7${character}Lm3Pz9Wk`);
          await resetPasswordPage.passwordChecklist.expectAllMet();
        }
      });

      test('shows the strength and the unmet rules while typing', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;
        await forgotPasswordPage.expectWordListsLoaded();

        await resetPasswordPage.typeNewPassword(strengthSteps.weak.password);
        await resetPasswordPage.passwordChecklist.expectUnmet(strengthSteps.weak.brokenRules.map((rule) => checklistRuleFor(rule)!));
        await resetPasswordPage.passwordStrength.expectStrength('weak');

        await resetPasswordPage.typeNewPassword(strengthSteps.good);
        await resetPasswordPage.passwordChecklist.expectAllMet();
        await resetPasswordPage.passwordStrength.expectStrength('good');

        await resetPasswordPage.typeNewPassword(strengthSteps.strong);
        await resetPasswordPage.passwordChecklist.expectAllMet();
        await resetPasswordPage.passwordStrength.expectStrength('strong');
      });
    });

    // New Password is the current one, so even if the app submitted it, nothing would change.
    test('rejects a confirm password that does not match', async ({ forgotPasswordPage }) => {
      const { resetPasswordPage } = forgotPasswordPage;

      await resetPasswordPage.enterPasswords(account!.password, `${account!.password}x`);
      await resetPasswordPage.expectConfirmPasswordFlagged();
      await expectResetRefused(resetPasswordPage, account!.password);

      await resetPasswordPage.expectMismatchError();
      await resetPasswordPage.expectDisplayed();
    });

    // Staging keeps the last 3 passwords, so resetting to the current one is refused and
    // nothing changes. The successful reset is in specs/password-reset (on demand).
    test('rejects reusing a recent password', async ({ forgotPasswordPage }) => {
      const { resetPasswordPage } = forgotPasswordPage;

      await resetPasswordPage.enterPasswords(account!.password, account!.password);
      await expectResetRefused(resetPasswordPage, account!.password);

      await resetPasswordPage.expectPasswordReuseError();
      await resetPasswordPage.expectDisplayed();
    });

    test('masks the new password and toggles its visibility', async ({ forgotPasswordPage }) => {
      const { resetPasswordPage } = forgotPasswordPage;

      await resetPasswordPage.enterPasswords('Abcd#1234', '');
      await resetPasswordPage.expectNewPasswordMasked();

      await resetPasswordPage.toggleNewPasswordVisibility();
      await resetPasswordPage.expectNewPasswordShown();

      await resetPasswordPage.toggleNewPasswordVisibility();
      await resetPasswordPage.expectNewPasswordMasked();
    });

    test('cancel returns to the login page after confirmation', async ({ loginPage, forgotPasswordPage }) => {
      await forgotPasswordPage.resetPasswordPage.cancel();

      await loginPage.expectLoggedOut();
    });
  });
});
