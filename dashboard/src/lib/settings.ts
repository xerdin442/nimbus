import {
  Building2,
  KeyRound,
  type LucideIcon,
  Mail,
  MailCheck,
  Users,
  Wallet,
  Webhook,
} from 'lucide-react';
import type { ConfigStatus, Mode, Role } from './types';

/** Whether something is working. `attention` means it was set up and needs a hand. */
export type Lamp = 'on' | 'attention' | 'off';

export interface SettingsSection {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Everything else is for owners. */
  forManagers?: boolean;
}

export const SECTIONS: SettingsSection[] = [
  { id: 'cinema', label: 'Cinema', icon: Building2 },
  { id: 'team', label: 'Team', icon: Users, forManagers: true },
  { id: 'payments', label: 'Payments', icon: Wallet },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'email-log', label: 'Email log', icon: MailCheck, forManagers: true },
  { id: 'api-keys', label: 'API keys', icon: KeyRound },
  { id: 'webhooks', label: 'Webhooks', icon: Webhook },
];

export const sectionsFor = (role: Role): SettingsSection[] =>
  SECTIONS.filter(
    ({ forManagers }) =>
      role === 'owner' || (role === 'manager' && forManagers),
  );

export const LAMP_LABELS: Record<Lamp, string> = {
  on: 'working',
  attention: 'needs attention',
  off: 'not set up',
};

export const lampFor = (
  config: { status: ConfigStatus; isWebhookVerified?: boolean } | null,
): Lamp =>
  !config
    ? 'off'
    : config.status === 'broken' || config.isWebhookVerified === false
      ? 'attention'
      : 'on';

/** Where Paystack sends word of each payment. Test and live have their own. */
export const paystackWebhookUrl = (
  apiUrl: string,
  organizationId: string,
  mode: Mode,
) => `${apiUrl}/webhooks/paystack/${organizationId}/${mode}`;
