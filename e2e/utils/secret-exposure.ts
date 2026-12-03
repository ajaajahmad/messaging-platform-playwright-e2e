import type { Page, Request } from '@playwright/test';

// Finds credentials where they must never appear: API responses, URLs, browser storage.

export type RecordedExchange = { method: string; path: string; url: string; requestBody: string; responseBody: string };

// bcrypt ($2a$/$2b$/$2y$), argon2 and PBKDF2-style hashes, and long hex digests under a password or
// salt key (the admin update answer sends a 128-character hex password with its salt).
const passwordHashPattern =
  /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}|\$argon2(id|i|d)\$|pbkdf2_sha\d+\$|"[a-z_]*(password|salt)[a-z_]*"\s*:\s*"[0-9a-f]{32,}"/i;

// Names each secret found in the text: the password itself, the OTP under an OTP-like key, or a
// password hash. The OTP is matched only by key because a static staging OTP such as 123456 also
// appears as a plain value elsewhere, e.g. in the policy's list of common passwords.
export function findSecrets(text: string, secrets: { password?: string; otp?: string }): string[] {
  const found: string[] = [];
  if (secrets.password && text.includes(secrets.password)) found.push('password');
  if (secrets.otp && new RegExp(`"[a-z_]*(otp|code|pin)[a-z_]*"\\s*:\\s*"?${secrets.otp}\\b`, 'i').test(text)) {
    found.push('OTP');
  }
  if (passwordHashPattern.test(text)) found.push('password hash');
  return found;
}

// Records every API call the page makes from now on, with both bodies as text.
export function recordApiCalls(page: Page): RecordedExchange[] {
  const exchanges: RecordedExchange[] = [];

  page.on('response', async (response) => {
    const request: Request = response.request();
    const url = response.url();
    if (!url.includes('/api/v1/')) return;

    const responseBody = await response.text().catch(() => '');
    exchanges.push({
      method: request.method(),
      path: new URL(url).pathname,
      url,
      requestBody: request.postData() ?? '',
      responseBody,
    });
  });

  return exchanges;
}

// Each exposure as "<METHOD> <path>: <secrets>", for an assertion message that names the leak.
export function responseExposures(exchanges: RecordedExchange[], secrets: { password?: string; otp?: string }): string[] {
  return exchanges
    .map((exchange) => ({ exchange, found: findSecrets(exchange.responseBody, secrets) }))
    .filter(({ found }) => found.length > 0)
    .map(({ exchange, found }) => `${exchange.method} ${exchange.path}: ${found.join(', ')}`);
}

export function urlExposures(exchanges: RecordedExchange[], secrets: { password?: string; otp?: string }): string[] {
  return exchanges
    .filter((exchange) => findSecrets(decodeURIComponent(exchange.url), secrets).length > 0)
    .map((exchange) => `${exchange.method} ${exchange.path}`);
}

export async function browserStorageText(page: Page): Promise<string> {
  const storage = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
  const cookies = JSON.stringify(await page.context().cookies());
  return `${storage}\n${cookies}`;
}
