import { expect, it } from 'vitest';
import { canRefund, parseSearch } from './reservations';

it.each([
  [' Amara.Okafor@Mail.example ', { email: 'amara.okafor@mail.example' }],
  ['7kq2mxtr', { code: '7KQ2MXTR' }],
  ['23456789', { code: '23456789' }],
  ['08005551234', { phone: '08005551234' }],
  ['+234 800 555 1234', { phone: '+234 800 555 1234' }],
  ['Amara', null],
  ['amara@', null],
  // O, I, L and U are never in a code.
  ['7KQ2MXTO', null],
  ['', null],
])('reads %j as %j', (text, expected) => {
  expect(parseSearch(text)).toEqual(expected);
});

it('refunds confirmed reservations and retries failed refunds', () => {
  const refund = {
    id: 'r',
    reason: 'requested',
    amount: 1,
    currency: 'NGN',
    createdAt: '',
    updatedAt: '',
  } as const;
  expect(canRefund({ status: 'confirmed', refund: null })).toBe(true);
  expect(canRefund({ status: 'pending', refund: null })).toBe(false);
  expect(
    canRefund({ status: 'refunded', refund: { ...refund, status: 'failed' } }),
  ).toBe(true);
  expect(
    canRefund({ status: 'refunded', refund: { ...refund, status: 'pending' } }),
  ).toBe(false);
});
