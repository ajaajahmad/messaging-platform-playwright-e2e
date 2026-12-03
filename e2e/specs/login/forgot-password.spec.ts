import { test } from '../../fixtures/test-fixtures';
import type { PasswordRule } from '../../pages/components/password-strength.component';
import type { ResetPasswordPage } from '../../pages/login/reset-password.page';
import { appConfig } from '../../utils/config';
import { readForgotPasswordAccount, updateUserPassword } from '../../utils/test-data';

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

    // Each password below breaks exactly one rule, so the rule list shows only that message.
    test.describe('Password policy', () => {
      const valid12 = 'Hq7#Lm3%Pz9!';
      const block16 = 'Hq7#Lm3%Pz9!Wk4@';
      const valid64 = block16.repeat(4);

      // The browser blocks these: Reset shows "Password is invalid" and sends nothing.
      const blockedCases: [string, string, PasswordRule][] = [
        ['11 characters', 'Hq7#Lm3%Pz9', 'minLength'],
        ['65 characters', `${valid64}X`, 'maxLength'],
        ['no uppercase letter', 'hq7#lm3%pz9!', 'upperCase'],
        ['no lowercase letter', 'HQ7#LM3%PZ9!', 'lowerCase'],
        ['no digit', 'Hq#Lm%Pz!Wk@', 'digit'],
        ['no special character', 'Hq7Lm3Pz9Wk4', 'specialCharacter'],
      ];

      for (const [label, password, rule] of blockedCases) {
        test(`refuses a password with ${label}`, async ({ forgotPasswordPage }) => {
          const { resetPasswordPage } = forgotPasswordPage;

          await resetPasswordPage.enterPasswords(password, password);
          await resetPasswordPage.passwordStrength.expectBrokenRules([rule]);
          await expectResetRefused(resetPasswordPage, password);

          await resetPasswordPage.expectInvalidPasswordError();
          await resetPasswordPage.expectDisplayed();
        });
      }

      // The browser lists these rules but still submits; the server refuses with the same message.
      const serverRefusedCases: [string, string, PasswordRule][] = [
        ['four ascending digits', 'Hq7#Lm1234z!', 'sequential'],
        ['four descending digits', 'Hq7#Lm4321z!', 'sequential'],
        ['four ascending letters', 'Hq7#abcdPz9!', 'sequential'],
        ['four descending letters', 'Hq7#dcbaPz9!', 'sequential'],
        ['four ascending capitals', 'Hq7#ABCDm9!k', 'sequential'],
        ['four repeated letters', 'Hq7#Lm3%aaaa', 'repeated'],
        ['four repeated digits', 'Hq7#Lm%1111z', 'repeated'],
      ];
      // The same, for rules the browser checks against word lists it fetches after the OTP.
      const wordListCases: [string, string, PasswordRule][] = [
        ['the keyboard run asdfgh', 'Hq7#asdfgh9!', 'keyboardPattern'],
        ['the reversed keyboard run ytrewq', 'Hq7#ytrewq9!', 'keyboardPattern'],
        ['the bottom-row keyboard run zxcvb', 'Hq7#zxcvb9!K', 'keyboardPattern'],
        ['the common word Password', 'Password#7Rt9Wk2Mz', 'common'],
        ['the common word Welcome', 'Welcome#7Rt9Wk2Mz', 'common'],
        ['the common word Admin', 'Admin#7Rt9Wk2Mzq', 'common'],
      ];

      for (const [label, password, rule] of serverRefusedCases) {
        test(`refuses a password with ${label}`, async ({ forgotPasswordPage }) => {
          const { resetPasswordPage } = forgotPasswordPage;

          await resetPasswordPage.enterPasswords(password, password);
          await resetPasswordPage.passwordStrength.expectBrokenRules([rule]);
          await expectResetRefused(resetPasswordPage, password);

          await resetPasswordPage.expectServerRefusal(rule);
          await resetPasswordPage.expectDisplayed();
        });
      }

      for (const [label, password, rule] of wordListCases) {
        test(`refuses a password with ${label}`, async ({ forgotPasswordPage }) => {
          const { resetPasswordPage } = forgotPasswordPage;
          await forgotPasswordPage.expectWordListsLoaded();

          await resetPasswordPage.enterPasswords(password, password);
          await resetPasswordPage.passwordStrength.expectBrokenRules([rule]);
          await expectResetRefused(resetPasswordPage, password);

          await resetPasswordPage.expectServerRefusal(rule);
          await resetPasswordPage.expectDisplayed();
        });
      }

      test('refuses each restricted character', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;
        let password = '';

        for (const character of ';/?:&=+$,') {
          password = `Hq7${character}Lm3Pz9Wk`;
          await resetPasswordPage.enterPasswords(password, password);
          await resetPasswordPage.passwordStrength.expectBrokenRules(['restrictedCharacter']);
        }
        await expectResetRefused(resetPasswordPage, password);

        await resetPasswordPage.expectInvalidPasswordError();
      });

      test('refuses company words in any case', async ({ forgotPasswordPage }) => {
        test.skip(
          appConfig.passwordCompanyWords.length === 0,
          'Add password_company_words to config/qa.properties to run this test.',
        );
        const { resetPasswordPage } = forgotPasswordPage;
        await forgotPasswordPage.expectWordListsLoaded();
        let password = '';

        for (const word of appConfig.passwordCompanyWords) {
          for (const casing of [word.toLowerCase(), word[0].toUpperCase() + word.slice(1).toLowerCase()]) {
            password = `Hq7#${casing}9!`;
            await resetPasswordPage.enterPasswords(password, password);
            await resetPasswordPage.passwordStrength.expectRuleBroken('companyWord');
          }
        }
        await expectResetRefused(resetPasswordPage, password);

        await resetPasswordPage.expectServerRefusal('companyWord');
      });

      // The checks below type a valid password and never click Reset, which would change it.
      const acceptedCases: [string, string][] = [
        ['12 characters', valid12],
        ['64 characters', valid64],
        ['three ascending digits', 'Hq7#Lm123%Pz'],
        ['three ascending letters', 'Hq7#abcL9%Pz'],
        ['three repeated characters', 'Hq7#Lmmm9%Pz'],
        ['four keys of a keyboard row', 'Hq7#qwer9%Pz'],
      ];

      for (const [label, password] of acceptedCases) {
        test(`allows a password with ${label}`, async ({ forgotPasswordPage }) => {
          const { resetPasswordPage } = forgotPasswordPage;

          await resetPasswordPage.enterPasswords(password, password);

          await resetPasswordPage.passwordStrength.expectNoRulesBroken();
        });
      }

      test('allows each special character outside the restricted set', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;

        for (const character of '#@%*!_-.^()[]{}<>|\\\'"') {
          const password = `Hq7${character}Lm3Pz9Wk`;
          await resetPasswordPage.enterPasswords(password, password);
          await resetPasswordPage.passwordStrength.expectNoRulesBroken();
        }
      });

      test('shows the strength and every broken rule while typing', async ({ forgotPasswordPage }) => {
        const { resetPasswordPage } = forgotPasswordPage;
        await forgotPasswordPage.expectWordListsLoaded();

        await resetPasswordPage.enterPasswords('Hq7#asdfgh2', '');
        await resetPasswordPage.passwordStrength.expectBrokenRules(['minLength', 'keyboardPattern']);
        await resetPasswordPage.passwordStrength.expectStrength('weak');

        await resetPasswordPage.enterPasswords(valid12, '');
        await resetPasswordPage.passwordStrength.expectNoRulesBroken();
        await resetPasswordPage.passwordStrength.expectStrength('good');

        await resetPasswordPage.enterPasswords(valid64, '');
        await resetPasswordPage.passwordStrength.expectNoRulesBroken();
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
