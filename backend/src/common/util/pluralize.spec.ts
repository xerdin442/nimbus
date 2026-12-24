import { pluralize } from '.';

describe('pluralize', () => {
  it.each([
    [0, 'activity logs'],
    [1, 'activity log'],
    [2, 'activity logs'],
  ])('%i -> %s', (count, expected) => {
    expect(pluralize('activity log', count)).toBe(expected);
  });
});
