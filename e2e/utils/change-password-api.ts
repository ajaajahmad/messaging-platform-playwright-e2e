import type { APIRequestContext } from '@playwright/test';
import { panelSession, readAccessToken } from './auth-state';
import { appConfig } from './config';
import type { ApiVerdict } from './password-reset-api';

export type ChangePasswordVerdict = ApiVerdict & { httpStatus: number; data?: { errors?: Record<string, string> | string } };

// Settings > Password's save, called straight on the API with the saved session (auth-setup), so
// the server's own checks can be tested without the browser's. An accepted change revokes every
// token, this one included.
export class ChangePasswordApi {
  constructor(private readonly request: APIRequestContext) {}

  // A null current password is left out of the request.
  async changePassword(currentPassword: string | null, newPassword: string): Promise<ChangePasswordVerdict> {
    const token = readAccessToken(panelSession);
    if (!token) throw new Error('No saved access token. Run the auth-setup project first.');

    const response = await this.request.post(`${appConfig.apiUrl}/api/v1/user/settings/change-password`, {
      headers: { Authorization: panelSession.authorization(token) },
      data: { new_password: newPassword, ...(currentPassword === null ? {} : { current_password: currentPassword }) },
    });

    return { ...((await response.json()) as ChangePasswordVerdict), httpStatus: response.status() };
  }
}

// The verdict's message with any reasons under data.errors: per field on a 422, one string on a 500.
export function changeVerdictText(verdict: ChangePasswordVerdict): string {
  const message = Array.isArray(verdict.message) ? verdict.message.join(' | ') : verdict.message;
  const errors = verdict.data?.errors;
  const reasons = typeof errors === 'string' ? [errors] : Object.values(errors ?? {});
  return [message, ...reasons].join(' | ');
}
