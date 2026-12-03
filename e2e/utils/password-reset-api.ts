import { expect, type APIRequestContext } from '@playwright/test';
import { panelSession, readAccessToken } from './auth-state';
import { appConfig } from './config';
import type { ForgotPasswordAccount } from './test-data';

// The forgot-password flow the reset page drives, called straight on the API so the server's own
// checks can be tested without the browser's. Every call answers HTTP 201; the verdict is in the body.

export type ApiVerdict = { success: boolean; status_code: number; message: string | string[] };

export type PasswordWordLists = {
  companyWords: string[];
  weakWords: string[];
  commonPasswords: string[];
  keyboardRows: string[];
};

const apiBase = `${appConfig.apiUrl}/api/v1`;

export class PasswordResetApi {
  constructor(private readonly request: APIRequestContext) {}

  // Requests the OTP and verifies it, returning the token reset-password takes.
  async resetToken(account: ForgotPasswordAccount): Promise<string> {
    const forgot = await this.post('auth/forgot-password/', {
      username: account.username,
      mobile: account.mobileLast4,
      lang: 'en',
      notRobot: false,
    });
    expect(forgot.success, `forgot-password: ${JSON.stringify(forgot.message)}`).toBe(true);

    const verified = await this.post('auth/otp-verification/forgot-password', {
      user_id: String((forgot as ApiVerdict & { data: { user_id: number } }).data.user_id),
      otp: account.otp,
    });
    expect(verified.success, `otp-verification: ${JSON.stringify(verified.message)}`).toBe(true);

    return (verified as ApiVerdict & { data: { token: string } }).data.token;
  }

  async resetPassword(token: string | undefined, newPassword: string, confirmPassword = newPassword): Promise<ApiVerdict> {
    return this.post('auth/reset-password', {
      ...(token === undefined ? {} : { token }),
      lang: 'en',
      new_password: newPassword,
      confirmPassword,
    });
  }

  async passwordWordLists(): Promise<PasswordWordLists> {
    const response = await this.request.get(`${apiBase}/auth/password-word-lists`);
    expect(response.ok()).toBe(true);
    return ((await response.json()) as { data: PasswordWordLists }).data;
  }

  // The account's primary email, read with the saved session (auth-setup).
  async accountEmail(): Promise<string> {
    const token = readAccessToken(panelSession);
    if (!token) throw new Error('No saved access token. Run the auth-setup project first.');

    const response = await this.request.get(`${apiBase}/user/settings/user-profile`, {
      headers: { Authorization: panelSession.authorization(token) },
    });
    expect(response.ok()).toBe(true);
    const body = (await response.json()) as { data?: { email?: string }; email?: string };
    return body.data?.email ?? body.email ?? '';
  }

  private async post(path: string, data: Record<string, unknown>): Promise<ApiVerdict> {
    const response = await this.request.post(`${apiBase}/${path}`, { data });
    return (await response.json()) as ApiVerdict;
  }
}

export function verdictMessage(verdict: ApiVerdict): string {
  return Array.isArray(verdict.message) ? verdict.message.join(' | ') : verdict.message;
}
