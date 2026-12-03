import { expect, test } from '@playwright/test';
import { passwordRules } from '../../pages/components/password-strength.component';
import { appConfig } from '../../utils/config';
import { generatePolicyPassword } from '../../utils/password';
import { PasswordResetApi, verdictMessage, type ApiVerdict } from '../../utils/password-reset-api';
import { readForgotPasswordAccount, updateUserPassword, type ForgotPasswordAccount } from '../../utils/test-data';

// Calls reset-password on the API with passwords the policy must refuse, to check the server
// enforces each rule without the browser. A password the server wrongly accepts really becomes the
// account's password and revokes every token, so this runs only on demand
// (npm run test:password-policy), never alongside other tests. An accepted password is written
// into userdata.json before the test fails, so later runs can still log in.

function currentAccount(): ForgotPasswordAccount {
  const account = readForgotPasswordAccount();
  if (!account) throw new Error('Add mobile_last_four_digits and one_time_password to a userdata.json row.');
  return account;
}

async function expectRefused(
  api: PasswordResetApi,
  account: ForgotPasswordAccount,
  password: string,
  confirmPassword = password,
): Promise<ApiVerdict> {
  const token = await api.resetToken(account);
  const verdict = await api.resetPassword(token, password, confirmPassword);

  if (verdict.success) {
    updateUserPassword(account.username, password);
    throw new Error(`The server accepted a password it should refuse; userdata.json now holds it. ${verdictMessage(verdict)}`);
  }

  test.info().annotations.push({ type: 'server message', description: verdictMessage(verdict) });
  return verdict;
}

const ruleMessages = Object.values(passwordRules) as string[];

test.describe('Password policy on the reset API', () => {
  let api: PasswordResetApi;
  // Read first: a reset the server wrongly accepts revokes the session this lookup needs.
  let accountEmail = '';

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext();
    accountEmail = await new PasswordResetApi(request).accountEmail();
    await request.dispose();
  });

  test.beforeEach(({ request }) => {
    api = new PasswordResetApi(request);
  });

  test.describe('the server refuses what the browser blocks', () => {
    const valid64 = 'Hq7#Lm3%Pz9!Wk4@'.repeat(4);
    // The server words these differently from the browser (e.g. "Password should have 1 Lower case
    // character"), so each is matched on its key words.
    const cases: [string, string, RegExp][] = [
      ['11 characters', 'Hq7#Lm3%Pz9', /minimum 12/i],
      ['65 characters', `${valid64}X`, /maximum 64/i],
      ['no uppercase letter', 'hq7#lm3%pz9!', /upper case/i],
      ['no lowercase letter', 'HQ7#LM3%PZ9!', /lower case/i],
      ['no digit', 'Hq#Lm%Pz!Wk@', /digit/i],
      ['no special character', 'Hq7Lm3Pz9Wk4', /special character/i],
      ...[...';/?:&=+$,'].map(
        (character): [string, string, RegExp] => [`the restricted character ${character}`, `Hq7${character}Lm3Pz9Wk`, /restricted characters/i],
      ),
    ];

    for (const [label, password, reason] of cases) {
      test(`refuses a password with ${label}`, async () => {
        const verdict = await expectRefused(api, currentAccount(), password);

        expect(verdictMessage(verdict)).toMatch(reason);
      });
    }

    test('refuses an empty password', async () => {
      await expectRefused(api, currentAccount(), '');
    });

    // Fixme: the server ignored confirmPassword and stored new_password on 2026-12-03 (INF-14705), so
    // every run would change the real password. Run it again once dev confirms the server checks it.
    test.fixme('refuses a confirm password that does not match', async () => {
      const account = currentAccount();
      const password = generatePolicyPassword(account.username, account.password);

      await expectRefused(api, account, password, generatePolicyPassword(account.username, password));
    });
  });

  // The browser lists these but still submits them, so the server is the only real check.
  test.describe('the server refuses what the browser only lists', () => {
    const cases: [string, string, string][] = [
      ['four ascending digits', 'Hq7#Lm1234z!', passwordRules.sequential],
      ['four descending letters', 'Hq7#dcbaPz9!', passwordRules.sequential],
      ['four repeated letters', 'Hq7#Lm3%aaaa', passwordRules.repeated],
      ['the keyboard run asdfgh', 'Hq7#asdfgh9!', passwordRules.keyboardPattern],
      ['the common word Password', 'Password#7Rt9Wk2Mz', passwordRules.common],
      ...appConfig.passwordCompanyWords.map(
        (word, index): [string, string, string] => [`company word ${index + 1}`, `Hq7#${word}9!`, passwordRules.companyWord],
      ),
    ];

    for (const [label, password, message] of cases) {
      test(`refuses a password with ${label}`, async () => {
        const verdict = await expectRefused(api, currentAccount(), password);

        expect(verdictMessage(verdict)).toContain(message);
      });
    }
  });

  test.describe('the reset token', () => {
    test('is required', async () => {
      const verdict = await api.resetPassword(undefined, 'Hq7#Lm3%Pz9!Wk4@');

      expect(verdict.success).toBe(false);
    });

    test('must be one the server issued', async () => {
      const verdict = await api.resetPassword('0'.repeat(64), 'Hq7#Lm3%Pz9!Wk4@');

      expect(verdict.success).toBe(false);
    });
  });

  // The browser doesn't check these; only the server can. A refusal for one of the browser's own
  // rules would mean the test password is wrong, not that the rule works.
  test.describe('rules only the server can check', () => {
    test('refuses a password containing the username', async () => {
      const account = currentAccount();

      const verdict = await expectRefused(api, account, `Hq7#${account.username}9!`);

      expect(ruleMessages).not.toContain(verdictMessage(verdict));
    });

    test('refuses a password containing the username in capitals', async () => {
      const account = currentAccount();

      const verdict = await expectRefused(api, account, `hq7#${account.username.toUpperCase()}9!`);

      expect(ruleMessages).not.toContain(verdictMessage(verdict));
    });

    test('refuses a password containing the email ID', async () => {
      test.skip(!accountEmail, 'The account has no primary email.');

      const verdict = await expectRefused(api, currentAccount(), `Hq7#${accountEmail}9!`);

      expect(ruleMessages).not.toContain(verdictMessage(verdict));
    });

    for (const [label, vary] of [
      ['its last character changed', (current: string) => current.slice(0, -1) + (/\d$/.test(current) ? 'Q' : '7')],
      ['its first letter in the other case', (current: string) => current.replace(/[A-Za-z]/, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))],
      ['a digit added at the end', (current: string) => `${current}7`],
    ] as [string, (current: string) => string][]) {
      // Fixme: the server accepted all three on 2026-12-03 (INF-14705), and every run would change the
      // real password three times. Run it again once dev confirms the variation check is in.
      test.fixme(`refuses the current password with ${label}`, async () => {
        const account = currentAccount();
        const variation = vary(account.password);

        const verdict = await expectRefused(api, account, variation);

        expect(ruleMessages).not.toContain(verdictMessage(verdict));
      });
    }
  });
});
