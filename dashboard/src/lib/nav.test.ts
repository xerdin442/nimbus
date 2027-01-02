import { expect, it } from 'vitest';
import { navFor, roleLabel } from './nav';

const labels = (role: Parameters<typeof navFor>[0]) =>
  navFor(role).flatMap(({ items }) => items.map(({ label }) => label));

it('hides sections a role cannot use', () => {
  expect(labels('owner')).toContain('Billing');
  expect(labels('manager')).toContain('Reports');
  expect(labels('manager')).not.toContain('Billing');
  expect(labels('staff')).toEqual([
    'Home',
    'Box office',
    'Ticket scanner',
    'Reservations',
    'Menu',
    'Showtimes',
    'Movies',
    'Locations',
  ]);
});

it('names a manager of every location a general manager', () => {
  expect(roleLabel('manager', [])).toBe('General manager');
  expect(roleLabel('manager', ['a'])).toBe('Manager');
});
