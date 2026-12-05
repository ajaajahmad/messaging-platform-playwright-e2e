import { expect, type Locator, type Page } from '@playwright/test';
import { checklistRules, PasswordChecklistComponent, type ChecklistRule } from '../components/password-checklist.component';
import { PasswordStrengthComponent } from '../components/password-strength.component';
import { CancelConfirmationDialog } from './cancel-confirmation.dialog';

// What the banner says when the browser refuses a password; a server refusal shows the server's
// message under the same title instead.
const requirementsNotMet = 'Your new password does not meet the security requirements. Please review the highlighted rules.';

export class ResetPasswordPage {
  readonly cancelConfirmationDialog: CancelConfirmationDialog;
  // The strength label under New Password.
  readonly passwordStrength: PasswordStrengthComponent;
  // The rule checklist, shown while New Password has focus.
  readonly passwordChecklist: PasswordChecklistComponent;

  private readonly heading: Locator;
  private readonly newPasswordInput: Locator;
  private readonly confirmPasswordInput: Locator;
  private readonly newPasswordVisibilityToggle: Locator;
  private readonly resetButton: Locator;
  private readonly cancelButton: Locator;
  private readonly mismatchError: Locator;
  private readonly newPasswordRequired: Locator;
  private readonly confirmPasswordRequired: Locator;
  private readonly successMessage: Locator;
  private readonly errorBanner: Locator;
  private readonly errorBannerMessage: Locator;

  constructor(private readonly page: Page) {
    this.cancelConfirmationDialog = new CancelConfirmationDialog(page);
    this.passwordStrength = new PasswordStrengthComponent(page);
    this.passwordChecklist = new PasswordChecklistComponent(page);

    this.heading = page.getByRole('heading', { name: 'Reset your password' });
    this.newPasswordInput = page.getByRole('textbox', { name: 'New Password', exact: true });
    this.confirmPasswordInput = page.getByRole('textbox', { name: 'Confirm Password', exact: true });
    // Its accessible name stays 'Hide password' whichever state it is in.
    this.newPasswordVisibilityToggle = page.getByRole('button', { name: 'Hide password' });
    this.resetButton = page.getByRole('button', { name: 'Reset' });
    this.cancelButton = page.getByRole('button', { name: 'Cancel' });
    this.mismatchError = page.getByText('Password must match');
    this.newPasswordRequired = page.getByText('Password is required', { exact: true });
    // The app spells it 'Pasword'; accept either so fixing the typo doesn't fail the test.
    this.confirmPasswordRequired = page.getByText(/^Confirm Pas{1,2}word is required$/);
    this.successMessage = page.getByText('Password changed successfully');
    // An inline banner on 2026-12-04 morning, a self-closing snackbar at the top by noon; both are
    // an alert titled "Unable to reset password" with the reason in a paragraph.
    this.errorBanner = page.getByRole('alert').filter({ hasText: 'Unable to reset password' });
    this.errorBannerMessage = this.errorBanner.getByRole('paragraph');
  }

  async expectDisplayed(): Promise<void> {
    await expect(this.heading).toBeVisible();
  }

  // Clicks into New Password and types, leaving the focus there so the checklist stays open. The
  // checklist opens on a click, not on a focus from script. On a narrow screen the empty field's
  // floating label covers the click point; a tap there lands on the label, which passes the click
  // to its input, so the click is forced rather than refused.
  async typeNewPassword(password: string): Promise<void> {
    await this.newPasswordInput.click({ force: true });
    await this.newPasswordInput.fill(password);
  }

  // Leaves the confirm field afterwards: the app only checks for a mismatch on blur.
  async enterPasswords(newPassword: string, confirmPassword: string): Promise<void> {
    await this.newPasswordInput.fill(newPassword);
    await this.confirmPasswordInput.fill(confirmPassword);
    await this.confirmPasswordInput.press('Tab');
  }

  async clickReset(): Promise<void> {
    await this.resetButton.click();
  }

  // Clicks Reset and waits for the app's verdict. Every refusal shows an error and keeps this
  // screen open; acceptance shows the success message. The checklist is left out: it shows while
  // typing, before any verdict.
  async submitReset(): Promise<'accepted' | 'refused'> {
    await this.resetButton.click();

    const refusal = this.errorBanner.or(this.mismatchError).or(this.newPasswordRequired);
    await expect(refusal.or(this.successMessage).first()).toBeVisible();

    return (await this.successMessage.isVisible()) ? 'accepted' : 'refused';
  }

  async toggleNewPasswordVisibility(): Promise<void> {
    await this.newPasswordVisibilityToggle.click();
  }

  async cancel(): Promise<void> {
    await this.cancelButton.click();
    await this.cancelConfirmationDialog.confirm();
  }

  // The browser's refusal: the banner, pointing at the checklist.
  async expectRequirementsNotMet(): Promise<void> {
    await expect(this.errorBanner).toContainText('Unable to reset password');
    await expect(this.errorBannerMessage).toHaveText(requirementsNotMet);
  }

  // Both fields stop input at the policy's maximum, so a longer password is cut rather than refused.
  async expectPasswordsCappedAt(length: number): Promise<void> {
    for (const input of [this.newPasswordInput, this.confirmPasswordInput]) {
      await expect(input).toHaveAttribute('maxlength', String(length));
      expect((await input.inputValue()).length, 'characters kept in the field').toBe(length);
    }
  }

  // The field is flagged on blur, but the message only shows after Reset.
  async expectConfirmPasswordFlagged(): Promise<void> {
    await expect(this.confirmPasswordInput).toHaveAttribute('aria-invalid', 'true');
  }

  async expectNewPasswordMasked(): Promise<void> {
    await expect(this.newPasswordInput).toHaveAttribute('type', 'password');
  }

  async expectNewPasswordShown(): Promise<void> {
    await expect(this.newPasswordInput).toHaveAttribute('type', 'text');
  }

  async expectRequiredErrors(): Promise<void> {
    await expect(this.newPasswordRequired).toBeVisible();
    await expect(this.confirmPasswordRequired).toBeVisible();
  }

  async expectMismatchError(): Promise<void> {
    await expect(this.mismatchError).toBeVisible();
  }

  // The app leaves this screen only when the reset is accepted; a rejection keeps it open.
  async expectResetAccepted(): Promise<void> {
    await expect(this.heading).toBeHidden();
  }

  // The server's refusal, shown in the banner under the same title.
  async expectServerRefusal(message: string): Promise<void> {
    await expect(this.errorBanner).toContainText('Unable to reset password');
    await expect(this.errorBannerMessage).toHaveText(message);
  }

  // A screen reader reads an input's description with it, so the checklist should be part of it.
  async expectNewPasswordDescribedBy(rule: ChecklistRule): Promise<void> {
    const text = checklistRules[rule].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await expect(this.newPasswordInput).toHaveAccessibleDescription(new RegExp(text));
  }

  // Nothing runs off the side at the current viewport: the page doesn't scroll sideways, and the
  // heading, both fields, both buttons, the strength label and the checklist fit inside its width.
  async expectFitsViewportWidth(): Promise<void> {
    const { pageWidth, viewportWidth } = await this.page.evaluate(() => ({
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    expect(pageWidth, 'the page should not scroll sideways').toBeLessThanOrEqual(viewportWidth);

    for (const [name, element] of [
      ['heading', this.heading],
      ['New Password', this.newPasswordInput],
      ['Confirm Password', this.confirmPasswordInput],
      ['Reset', this.resetButton],
      ['Cancel', this.cancelButton],
    ] as const) {
      const box = await element.boundingBox();
      expect(box, `${name} should be shown`).not.toBeNull();
      expect(box!.x, `left edge of ${name}`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `right edge of ${name}`).toBeLessThanOrEqual(viewportWidth);
    }

    await this.passwordStrength.expectFitsWidth(viewportWidth);
    await this.passwordChecklist.expectFitsWidth(viewportWidth);
  }

  async expectPasswordReuseError(): Promise<void> {
    await this.expectServerRefusal('Your new password cannot be same as last 3 passwords');
  }
}
