import { expect, test } from '@playwright/test';
import { passwordRules } from '../../pages/components/password-strength.component';
import { appConfig } from '../../utils/config';
import { ChangePasswordApi, changeVerdictText, type ChangePasswordVerdict } from '../../utils/change-password-api';
import { generatePolicyPassword } from '../../utils/password';
import { PasswordResetApi } from '../../utils/password-reset-api';
import { readUserCredentials, updateUserPassword, type UserCredentials } from '../../utils/test-data';
import { browserBlockedCases, restrictedCharacters, withRestrictedCharacter } from '../password-samples';

// Calls Settings > Password's change-password on the API with passwords the policy must refuse,
// to check the server enforces each rule without the browser. A password the server wrongly
// accepts really becomes the account's password and revokes every token, so this runs only on
// demand (npm run test:password-policy), one test at a time. An accepted password is written into
// userdata.json before the test fails, so later runs can still log in.

function currentUser(): UserCredentials {
  return readUserCredentials()[0];
}

// Sends the account's current password unless told otherwise; null leaves it out.
async function expectRefused(
  api: ChangePasswordApi,
  newPassword: string,
  currentPassword: string | null = currentUser().password,
): Promise<ChangePasswordVerdict> {
  const user = currentUser();
  const verdict = await api.changePassword(currentPassword, newPassword);

  if (verdict.httpStatus === 401) {
    throw new Error('The saved session was refused: an earlier change the server accepted has revoked it. Run auth-setup again.');
  }
  if (verdict.success) {
    updateUserPassword(user.username, newPassword);
    throw new Error(`The server accepted a password it should refuse; userdata.json now holds it. ${changeVerdictText(verdict)}`);
  }

  test.info().annotations.push({ type: 'server message', description: `HTTP ${verdict.httpStatus}: ${changeVerdictText(verdict)}` });
  return verdict;
}

const ruleMessages = Object.values(passwordRules) as string[];

// The server words some of these differently from the browser, so each is matched on its key words.
const browserRuleReasons: Record<string, RegExp> = {
  minLength: /minimum 12/i,
  maxLength: /maximum 64/i,
  upperCase: /upper case/i,
  lowerCase: /lower case/i,
  digit: /digit/i,
  specialCharacter: /special character/i,
};

test.describe('Password policy on the change-password API', () => {
  let api: ChangePasswordApi;
  // Read first: a change the server wrongly accepts revokes the session this lookup needs.
  let accountEmail = '';

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext();
    accountEmail = await new PasswordResetApi(request).accountEmail();
    await request.dispose();
  });

  test.beforeEach(({ request }) => {
    api = new ChangePasswordApi(request);
  });

  test.describe('the server refuses what the browser blocks', () => {
    for (const [label, password, rule] of browserBlockedCases) {
      test(`refuses a password with ${label}`, async () => {
        const verdict = await expectRefused(api, password);

        expect(changeVerdictText(verdict)).toMatch(browserRuleReasons[rule]);
      });
    }

    for (const character of restrictedCharacters) {
      test(`refuses a password with the restricted character ${character}`, async () => {
        const verdict = await expectRefused(api, withRestrictedCharacter(character));

        expect(changeVerdictText(verdict)).toMatch(/restricted characters/i);
      });
    }

    test('refuses an empty password', async () => {
      await expectRefused(api, '');
    });
  });

  // The browser lists these but still sends them, so the server is the only real check.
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
        const verdict = await expectRefused(api, password);

        expect(changeVerdictText(verdict)).toContain(message);
      });
    }
  });

  // A valid new password, so only the current password decides.
  test.describe('the current password', () => {
    test('is required', async () => {
      const user = currentUser();

      await expectRefused(api, generatePolicyPassword(user.username, user.password), null);
    });

    test('must be right', async () => {
      const user = currentUser();

      await expectRefused(api, generatePolicyPassword(user.username, user.password), `${user.password}x`);
    });
  });

  // The browser doesn't check these; only the server can. A refusal for one of the browser's own
  // rules would mean the test password is wrong, not that the rule works.
  test.describe('rules only the server can check', () => {
    test('refuses the current password again', async () => {
      const verdict = await expectRefused(api, currentUser().password);

      expect(changeVerdictText(verdict)).toMatch(/last 3 passwords/i);
    });

    test('refuses a password containing the username', async () => {
      const verdict = await expectRefused(api, `Hq7#${currentUser().username}9!`);

      expect(ruleMessages).not.toContain(changeVerdictText(verdict));
    });

    test('refuses a password containing the username in capitals', async () => {
      const verdict = await expectRefused(api, `hq7#${currentUser().username.toUpperCase()}9!`);

      expect(ruleMessages).not.toContain(changeVerdictText(verdict));
    });

    test('refuses a password containing the email ID', async () => {
      test.skip(!accountEmail, 'The account has no primary email.');

      const verdict = await expectRefused(api, `Hq7#${accountEmail}9!`);

      expect(ruleMessages).not.toContain(changeVerdictText(verdict));
    });

    // Last: the reset API accepted all three on 2026-12-03 (INF-14781). If this one does too, the
    // first accepted change revokes the session and the rest fail with that reason.
    for (const [label, vary] of [
      ['its last character changed', (current: string) => current.slice(0, -1) + (/\d$/.test(current) ? 'Q' : '7')],
      ['its first letter in the other case', (current: string) => current.replace(/[A-Za-z]/, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))],
      ['a digit added at the end', (current: string) => `${current}7`],
    ] as [string, (current: string) => string][]) {
      test(`refuses the current password with ${label}`, async () => {
        const verdict = await expectRefused(api, vary(currentUser().password));

        expect(ruleMessages).not.toContain(changeVerdictText(verdict));
      });
    }
  });
});
