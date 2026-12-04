import { expect, test } from '../../fixtures/test-fixtures';
import { appConfig } from '../../utils/config';
import {
  browserStorageText,
  findSecrets,
  recordApiCalls,
  responseExposures,
  urlExposures,
} from '../../utils/secret-exposure';
import { readForgotPasswordAccount, readUserCredentials } from '../../utils/test-data';

// Where the password and OTP travel during login and reset, and where they must not end up.
// Nothing here changes the password: the reset check submits one the server refuses.
const [user] = readUserCredentials();
const secrets = { password: user.password, otp: user.otp };

test.use({ useAuthenticatedSession: false });

test.beforeEach(async ({ page }) => {
  await page.goto(appConfig.appUrl, { waitUntil: 'domcontentloaded' });
});

test.describe('Two-factor gate', () => {
  test.skip(!user.otp, 'Add one_time_password to the first userdata.json row to run these tests.');

  test('gives no session and keeps the dashboard closed until the OTP is entered', async ({ page, loginPage }) => {
    const calls = recordApiCalls(page);

    await loginPage.openTwoFactorScreen(user.username, user.password);

    const login = calls.find((call) => call.method === 'POST' && call.path.endsWith('/auth/login'));
    expect(login, 'the password step should POST auth/login').toBeDefined();
    expect(login!.responseBody, 'auth/login must not hand out a token before the OTP').not.toMatch(/"(access_)?token"\s*:/i);
    expect((await page.context().cookies()).map((cookie) => cookie.name)).not.toContain('access-token');

    await page.goto(new URL('/dashboard/home', appConfig.appUrl).toString(), { waitUntil: 'domcontentloaded' });
    await loginPage.expectLoggedOut();
  });
});

test.describe('Credential exposure', () => {
  test('no response during login returns the password, the OTP or a password hash', async ({ page, loginPage }) => {
    const calls = recordApiCalls(page);

    await loginPage.userLogin(user.username, user.password, user.otp);
    await page.waitForLoadState('networkidle');

    expect(calls.length).toBeGreaterThan(0);
    expect(responseExposures(calls, secrets)).toEqual([]);
  });

  test('login sends the password and OTP only in request bodies, never in a URL', async ({ page, loginPage }) => {
    const calls = recordApiCalls(page);

    await loginPage.userLogin(user.username, user.password, user.otp);

    expect(calls.find((call) => call.path.endsWith('/auth/login'))?.requestBody).toContain(user.password);
    expect(urlExposures(calls, secrets)).toEqual([]);
  });

  test('browser storage and cookies hold no password or OTP after login', async ({ page, loginPage }) => {
    await loginPage.userLogin(user.username, user.password, user.otp);

    expect(findSecrets(await browserStorageText(page), secrets)).toEqual([]);
  });

  test('the reset request carries the new password only in its body', async ({ page, loginPage, forgotPasswordPage }) => {
    const account = readForgotPasswordAccount();
    test.skip(!account, 'Add mobile_last_four_digits and one_time_password to a userdata.json row to run this test.');
    // The username: the browser can't check it and submits it, and the server refuses it, so nothing changes.
    const refusedPassword = `Hq7#${account!.username}9!`;
    const { resetPasswordPage } = forgotPasswordPage;
    const calls = recordApiCalls(page);

    await loginPage.openForgotPassword();
    await forgotPasswordPage.reachResetPasswordScreen(account!);
    await resetPasswordPage.enterPasswords(refusedPassword, refusedPassword);
    await resetPasswordPage.clickReset();
    await resetPasswordPage.expectServerRefusal('Password should not contain your username or email id');

    // The recorder stores a call once its body is read, which can be after the snackbar shows.
    const findReset = () => calls.find((call) => call.method === 'POST' && call.path.endsWith('/auth/reset-password'));
    await expect.poll(findReset, { message: 'Reset should POST auth/reset-password' }).toBeDefined();
    const reset = findReset();
    expect(JSON.parse(reset!.requestBody)).toMatchObject({ new_password: refusedPassword });
    expect(urlExposures(calls, { password: refusedPassword, otp: account!.otp })).toEqual([]);
    expect(responseExposures(calls, { password: refusedPassword, otp: account!.otp })).toEqual([]);
  });
});
