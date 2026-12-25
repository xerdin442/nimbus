import { expect, it } from 'vitest';
import { canManageMember, rolesToGive } from './access';
import type { Access } from './types';

const owner: Access = { role: 'owner', locationIds: [] };
const general: Access = { role: 'manager', locationIds: [] };
const manager: Access = { role: 'manager', locationIds: ['a', 'b'] };
const staff = (...locationIds: string[]): Access => ({
  role: 'staff',
  locationIds,
});

it('lets owners change anyone', () => {
  expect(canManageMember(owner, owner)).toBe(true);
  expect(rolesToGive(owner, true)).not.toContain('owner');
  expect(rolesToGive(owner, false)).toContain('owner');
});

it('keeps managers of every location below owners and each other', () => {
  expect(canManageMember(general, owner)).toBe(false);
  expect(canManageMember(general, general)).toBe(false);
  expect(canManageMember(general, manager)).toBe(true);
  expect(canManageMember(general, staff())).toBe(true);
});

it('keeps other managers to staff at their own locations', () => {
  expect(canManageMember(manager, manager)).toBe(false);
  expect(canManageMember(manager, staff('a'))).toBe(true);
  expect(canManageMember(manager, staff('a', 'c'))).toBe(false);
  expect(canManageMember(manager, staff())).toBe(false);
  expect(canManageMember(staff('a'), staff('a'))).toBe(false);
});
