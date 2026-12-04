import { expect, type Locator, type Page } from '@playwright/test';
import type { PasswordRule } from './password-strength.component';

// The rules the reset screen's checklist names, as of the evening of 2026-12-04. It has no entry
// for company words; the fields stop input at 64 characters instead of listing a maximum, and the
// restricted characters, ~ among them, are a note under the special character.
export const checklistRules = {
  minLength: 'Minimum 12 characters',
  upperCase: 'One upper case',
  lowerCase: 'One lower case',
  digit: 'One number',
  specialCharacter: 'One special character',
  keyboardPattern: 'Avoid predictable keyboard patterns',
  common: 'Avoid commonly used passwords',
  sequential: 'Avoid sequential characters (e.g., 1234 or abcd).',
  repeated: 'Avoid repeated characters (e.g., aaaa or 1111).',
} as const;

export type ChecklistRule = keyof typeof checklistRules;

// The checklist entry for a policy rule, if it has one.
export function checklistRuleFor(rule: PasswordRule): ChecklistRule | undefined {
  return rule in checklistRules ? (rule as ChecklistRule) : undefined;
}

// "Password must have": every rule of the policy at once, shown while New Password has focus. A
// met rule is struck through with a green tick; an unmet one keeps a red dot.
export class PasswordChecklistComponent {
  private readonly root: Locator;
  private readonly excludedCharactersNote: Locator;

  constructor(page: Page) {
    this.root = page.locator('.password-hints');
    this.excludedCharactersNote = this.root.getByText(/^\(excluding ;\s+\/\s+\?\s+:\s+&\s+=\s+\+\s+\$\s+,\s+~\)$/);
  }

  async expectShown(): Promise<void> {
    await expect(this.root.getByText('Password must have', { exact: true })).toBeVisible();
    for (const text of Object.values(checklistRules)) await expect(this.entry(text)).toBeVisible();
    await expect(this.excludedCharactersNote).toBeVisible();
  }

  // Exactly these rules unmet, every other one met.
  async expectUnmet(rules: ChecklistRule[]): Promise<void> {
    for (const [rule, text] of Object.entries(checklistRules) as [ChecklistRule, string][]) {
      const entry = this.entry(text);
      if (rules.includes(rule)) {
        await expect(entry.locator('.password-icon.red'), `"${text}" should be unmet`).toBeVisible();
      } else {
        await expect(entry.locator('.password-icon.green'), `"${text}" should be met`).toBeVisible();
      }
    }
  }

  async expectAllMet(): Promise<void> {
    await this.expectUnmet([]);
  }

  // At least one rule unmet, for passwords the browser refuses: otherwise nothing tells the user why.
  async expectSomeRuleUnmet(): Promise<void> {
    await expect(this.root.locator('.password-icon.red').first()).toBeVisible();
  }

  // Screen readers announce a change only inside a live region, so the checklist must be in one.
  async expectAnnouncedOnChange(): Promise<void> {
    await expect(this.root).toBeVisible();
    const live = '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]';
    const inLiveRegion = await this.root.evaluate(
      (checklist, selector) => checklist.closest(selector) !== null || checklist.querySelector(selector) !== null,
      live,
    );

    expect(inLiveRegion, 'the checklist should sit in a live region').toBe(true);
  }

  // Nothing runs off the side of the screen: every entry fits the viewport and shows its whole text.
  async expectFitsWidth(viewportWidth: number): Promise<void> {
    for (const item of await this.root.getByRole('listitem').all()) {
      const text = (await item.textContent())?.trim();
      const box = await item.boundingBox();
      expect(box, `"${text}" should have a box`).not.toBeNull();
      expect(box!.x, `left edge of "${text}"`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `right edge of "${text}"`).toBeLessThanOrEqual(viewportWidth);
      const clipped = await item.evaluate((element) => element.scrollWidth > element.clientWidth);
      expect(clipped, `"${text}" should not be cut off`).toBe(false);
    }
  }

  private entry(text: string): Locator {
    return this.root.getByRole('listitem').filter({ hasText: text });
  }
}
