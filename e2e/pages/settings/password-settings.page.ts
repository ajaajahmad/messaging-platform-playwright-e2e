import { expect, type Locator, type Page } from '@playwright/test';
import { PasswordStrengthComponent, rulePattern, type PasswordRule } from '../components/password-strength.component';

// Settings > Password: the signed-in user changes their own password. Save sends
// POST user/settings/change-password only when the new password passes the length and
// character-class rules and both new fields match; otherwise it shows "Invalid New Password".
export class PasswordSettingsPage {
  readonly passwordStrength: PasswordStrengthComponent;

  private wordListsStatus: Promise<number | undefined> = Promise.resolve(undefined);

  private readonly heading: Locator;
  private readonly currentPasswordInput: Locator;
  private readonly newPasswordInput: Locator;
  private readonly confirmPasswordInput: Locator;
  private readonly saveButton: Locator;
  private readonly currentPasswordRequired: Locator;
  private readonly newPasswordRequired: Locator;
  private readonly confirmPasswordRequired: Locator;
  private readonly mismatchError: Locator;
  private readonly message: Locator;

  constructor(private readonly page: Page) {
    this.passwordStrength = new PasswordStrengthComponent(page);

    this.heading = page.getByRole('heading', { name: 'Password', exact: true, level: 2 });
    // The labels aren't tied to their inputs, which are all named "Type here...", so these go by
    // form control. Tying them is checked in the spec.
    this.currentPasswordInput = page.locator('input[formcontrolname="old_pass"]');
    this.newPasswordInput = page.locator('input[formcontrolname="new_pass"]');
    this.confirmPasswordInput = page.locator('input[formcontrolname="confirm_pass"]');
    this.saveButton = page.getByRole('button', { name: 'Save', exact: true });
    this.currentPasswordRequired = page.getByText('Current Password is required', { exact: true });
    this.newPasswordRequired = page.getByText('New Password is required', { exact: true });
    this.confirmPasswordRequired = page.getByText('Confirm Password is required', { exact: true });
    this.mismatchError = page.getByText('Passwords do not match!', { exact: true });
    this.message = page.locator('[matsnackbarlabel]');
  }

  // The page fetches the word lists (common passwords, company words, keyboard rows) as it opens;
  // without them it doesn't list the keyboard, common or company rules.
  async open(): Promise<void> {
    this.wordListsStatus = this.page
      .waitForResponse((response) => response.url().includes('/auth/password-word-lists'))
      .then((response) => response.status())
      .catch(() => undefined);
    await this.page.goto('/user/settings/password');
    await expect(this.heading).toBeVisible();
  }

  async expectWordListsLoaded(): Promise<void> {
    expect(await this.wordListsStatus, 'HTTP status of GET auth/password-word-lists on Settings > Password').toBe(200);
  }

  async typeNewPassword(password: string): Promise<void> {
    await this.newPasswordInput.fill(password);
  }

  // Leaves the confirm field afterwards, as a user would before clicking Save.
  async enterPasswords(current: string, newPassword: string, confirmPassword: string): Promise<void> {
    await this.currentPasswordInput.fill(current);
    await this.newPasswordInput.fill(newPassword);
    await this.confirmPasswordInput.fill(confirmPassword);
    await this.confirmPasswordInput.press('Tab');
  }

  // A click on Save without waiting for a message, for when the request is aborted.
  async clickSave(): Promise<void> {
    await this.saveButton.click();
  }

  // Clicks Save and returns the message the page shows, whether the browser refused or the server answered.
  async save(): Promise<string> {
    await this.saveButton.click();
    await expect(this.message).toBeVisible();
    return (await this.message.innerText()).trim();
  }

  async expectRequiredErrors(): Promise<void> {
    await expect(this.currentPasswordRequired).toBeVisible();
    await expect(this.newPasswordRequired).toBeVisible();
    await expect(this.confirmPasswordRequired).toBeVisible();
  }

  async expectMismatchError(): Promise<void> {
    await expect(this.mismatchError).toBeVisible();
  }

  async expectFieldsNamedByTheirLabels(): Promise<void> {
    await expect(this.currentPasswordInput).toHaveAccessibleName('Current Password');
    await expect(this.newPasswordInput).toHaveAccessibleName('New Password');
    await expect(this.confirmPasswordInput).toHaveAccessibleName('Confirm New Password');
  }

  // A screen reader reads an input's description with it, so the broken rules should be part of it.
  async expectNewPasswordDescribedBy(rule: PasswordRule): Promise<void> {
    await expect(this.newPasswordInput).toHaveAccessibleDescription(rulePattern(rule));
  }
}
