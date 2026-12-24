import { expect, it } from 'vitest';
import { safeNextPath } from './next-path';

it.each([
  ['/account?tab=devices', '/account?tab=devices'],
  [null, '/'],
  ['https://evil.example', '/'],
  ['//evil.example', '/'],
  ['/\\evil.example', '/'],
  ['/\t/evil.example', '/'],
  ['javascript:alert(1)', '/'],
])('%s -> %s', (next, expected) => {
  expect(safeNextPath(next)).toBe(expected);
});
