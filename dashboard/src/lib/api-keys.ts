import type { ApiKeyType } from './types';

export const KEY_KINDS: { type: ApiKeyType; label: string; hint: string }[] = [
  {
    type: 'publishable',
    label: 'Publishable key',
    hint: 'Safe in your website’s pages. Reads movies, showtimes and seats.',
  },
  {
    type: 'secret',
    label: 'Secret key',
    hint: 'Keep it on your server. Anyone who has it can make reservations.',
  },
];

export const keyLabel = (type: ApiKeyType) =>
  KEY_KINDS.find((kind) => kind.type === type)!.label;
