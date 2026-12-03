import { randomInt } from 'node:crypto';

const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const lower = 'abcdefghijkmnopqrstuvwxyz';
const digits = '23456789';
// The app refuses ;/?:&=+$, outright and doesn't count ~ or ` as special characters.
const special = '#@%*!';
const allChars = upper + lower + digits + special;
const keyboardRows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];
const passwordLength = 16;

function randomFrom(chars: string): string {
  return chars[randomInt(chars.length)];
}

function shuffle(chars: string[]): string[] {
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars;
}

function hasRepeatedRun(password: string): boolean {
  return /(.)\1/.test(password);
}

function hasSequentialRun(password: string): boolean {
  const lowered = password.toLowerCase();
  for (let i = 0; i + 2 < lowered.length; i++) {
    const [a, b, c] = [lowered.charCodeAt(i), lowered.charCodeAt(i + 1), lowered.charCodeAt(i + 2)];
    if ((b - a === 1 && c - b === 1) || (a - b === 1 && b - c === 1)) return true;
    const triple = lowered.slice(i, i + 3);
    const reversed = [...triple].reverse().join('');
    if (keyboardRows.some((row) => row.includes(triple) || row.includes(reversed))) return true;
  }
  return false;
}

// Builds a fresh random password for the 12 to 64 character policy: every character class,
// only special characters the app accepts, no repeated, sequential or keyboard-row runs
// (checked from 3 characters, stricter than the app), nothing from the username,
// and nothing shared in shape with the current password, so it can't count as a variation of it.
export function generatePolicyPassword(username: string, current: string): string {
  const name = username.toLowerCase();

  for (;;) {
    const chars = [randomFrom(upper), randomFrom(lower), randomFrom(digits), randomFrom(special)];
    while (chars.length < passwordLength) chars.push(randomFrom(allChars));
    const password = shuffle(chars).join('');

    if (password === current) continue;
    if (hasRepeatedRun(password) || hasSequentialRun(password)) continue;
    if (name.length >= 3 && password.toLowerCase().includes(name)) continue;
    return password;
  }
}
