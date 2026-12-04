import { expect, type Locator, type Page } from '@playwright/test';

// The rule messages the app lists under a new password as it is typed.
export const passwordRules = {
  minLength: 'Password should have minimum 12 characters',
  maxLength: 'Password should have maximum 64 characters',
  upperCase: 'Password should have an upper case character',
  lowerCase: 'Password should have a lower case character',
  digit: 'Password should have a digit',
  specialCharacter: 'Password should have a special character',
  sequential: 'Password should not have sequential characters like 1234 or abcd',
  repeated: 'Password should not have repeated characters like aaaa or 1111',
  keyboardPattern: 'Password should not have keyboard patterns like qwerty',
  common: 'Password is too common or easy to guess',
  companyWord: 'Password should not contain company related words',
  restrictedCharacter: 'Restricted characters ;/?:&=+$, are not allowed',
} as const;

export type PasswordRule = keyof typeof passwordRules;
export type PasswordStrength = 'weak' | 'fair' | 'good' | 'strong';

// A rule message as a pattern, for matchers that take one: some messages hold ? + and $.
export function rulePattern(rule: PasswordRule): RegExp {
  return new RegExp(passwordRules[rule].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
}

// The strength bar, its label and the list of broken rules the app shows under a new-password field
// as it is typed, on the reset screen and on Settings > Password.
export class PasswordStrengthComponent {
  private readonly root: Locator;
  private readonly brokenRules: Locator;
  private readonly strengthLabel: Locator;

  constructor(page: Page) {
    this.root = page.locator('app-password-strength');
    this.brokenRules = this.root.getByRole('listitem');
    // Settings > Password reads "Password strength: fair"; the reset screen, since the evening of
    // 2026-12-04, just "fair".
    this.strengthLabel = this.root.locator('.strength-label, .strength-level');
  }

  async expectRuleBroken(rule: PasswordRule): Promise<void> {
    await expect(this.brokenRules.getByText(passwordRules[rule], { exact: true })).toBeVisible();
  }

  // Exactly these rules, in any order.
  async expectBrokenRules(rules: PasswordRule[]): Promise<void> {
    await expect(this.brokenRules).toHaveCount(rules.length);
    for (const rule of rules) await this.expectRuleBroken(rule);
  }

  async expectNoRulesBroken(): Promise<void> {
    await expect(this.brokenRules).toHaveCount(0);
  }

  async expectStrength(strength: PasswordStrength): Promise<void> {
    await expect(this.strengthLabel).toHaveText(new RegExp(`^(Password strength: )?${strength}$`, 'i'));
  }

  // Screen readers announce a change only inside a live region, so the list must be in one.
  async expectAnnouncedOnChange(): Promise<void> {
    await expect(this.root).toBeVisible();
    const live = '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]';
    const inLiveRegion = await this.root.evaluate(
      (widget, selector) => widget.closest(selector) !== null || widget.querySelector(selector) !== null,
      live,
    );

    expect(inLiveRegion, 'the strength label and rule list should sit in a live region').toBe(true);
  }

  // Nothing runs off the side of the screen: every rule fits the viewport and shows its whole text.
  async expectFitsWidth(viewportWidth: number): Promise<void> {
    await expect(this.strengthLabel).toBeVisible();

    for (const item of [this.strengthLabel, ...(await this.brokenRules.all())]) {
      const box = await item.boundingBox();
      expect(box, 'a shown rule should have a box').not.toBeNull();
      expect(box!.x, `left edge of "${await item.textContent()}"`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `right edge of "${await item.textContent()}"`).toBeLessThanOrEqual(viewportWidth);
      const clipped = await item.evaluate((element) => element.scrollWidth > element.clientWidth);
      expect(clipped, `"${await item.textContent()}" should not be cut off`).toBe(false);
    }
  }
}
