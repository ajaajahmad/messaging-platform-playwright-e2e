import type { PasswordRule } from '../pages/components/password-strength.component';

// Sample passwords for the policy, shared by the reset screen and Settings > Password specs. Each
// refused one breaks exactly one rule, so the rule list shows only that message.

export const valid12 = 'Hq7#Lm3%Pz9!';
export const valid64 = 'Hq7#Lm3%Pz9!Wk4@'.repeat(4);

// Length and character classes: the browser refuses these on Save or Reset and sends nothing.
export const browserBlockedCases: [string, string, PasswordRule][] = [
  ['11 characters', 'Hq7#Lm3%Pz9', 'minLength'],
  ['65 characters', `${valid64}X`, 'maxLength'],
  ['no uppercase letter', 'hq7#lm3%pz9!', 'upperCase'],
  ['no lowercase letter', 'HQ7#LM3%PZ9!', 'lowerCase'],
  ['no digit', 'Hq#Lm%Pz!Wk@', 'digit'],
  ['no special character', 'Hq7Lm3Pz9Wk4', 'specialCharacter'],
];

// Sequential and repeated runs. Settings > Password lists them and leaves the verdict to the server;
// the reset screen refuses them in the browser since 2026-12-04.
export const serverRefusedCases: [string, string, PasswordRule][] = [
  ['four ascending digits', 'Hq7#Lm1234z!', 'sequential'],
  ['four descending digits', 'Hq7#Lm4321z!', 'sequential'],
  ['four ascending letters', 'Hq7#abcdPz9!', 'sequential'],
  ['four descending letters', 'Hq7#dcbaPz9!', 'sequential'],
  ['four ascending capitals', 'Hq7#ABCDm9!k', 'sequential'],
  ['four repeated letters', 'Hq7#Lm3%aaaa', 'repeated'],
  ['four repeated digits', 'Hq7#Lm%1111z', 'repeated'],
];

// The same, for rules the browser checks against word lists it fetches from the server.
export const wordListCases: [string, string, PasswordRule][] = [
  ['the keyboard run asdfgh', 'Hq7#asdfgh9!', 'keyboardPattern'],
  ['the reversed keyboard run ytrewq', 'Hq7#ytrewq9!', 'keyboardPattern'],
  ['the bottom-row keyboard run zxcvb', 'Hq7#zxcvb9!K', 'keyboardPattern'],
  ['the common word Password', 'Password#7Rt9Wk2Mz', 'common'],
  ['the common word Welcome', 'Welcome#7Rt9Wk2Mz', 'common'],
  ['the common word Admin', 'Admin#7Rt9Wk2Mzq', 'common'],
];

export const restrictedCharacters = ';/?:&=+$,';

// Each makes a password with only the restricted-character rule broken.
export function withRestrictedCharacter(character: string): string {
  return `Hq7${character}Lm3Pz9Wk`;
}

// Inside the policy, at its edges.
export const acceptedCases: [string, string][] = [
  ['12 characters', valid12],
  ['64 characters', valid64],
  ['three ascending digits', 'Hq7#Lm123%Pz'],
  ['three ascending letters', 'Hq7#abcL9%Pz'],
  ['three repeated characters', 'Hq7#Lmmm9%Pz'],
  ['four keys of a keyboard row', 'Hq7#qwer9%Pz'],
];

// Special characters outside the restricted set, each counted as the special character.
export const allowedSpecialCharacters = '#@%*!_-.^()[]{}<>|\\\'"';

// Typed one after the other, these walk the strength label from weak to good to strong.
export const strengthSteps = {
  weak: { password: 'Hq7#asdfgh2', brokenRules: ['minLength', 'keyboardPattern'] as PasswordRule[] },
  good: valid12,
  strong: valid64,
};
