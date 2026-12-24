import {
  Armchair,
  CalendarClock,
  ChartNoAxesColumn,
  Clapperboard,
  CreditCard,
  House,
  type LucideIcon,
  MapPin,
  ScanLine,
  Settings,
  Ticket,
} from 'lucide-react';
import type { Role } from './types';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Omitted when every role can open it. */
  roles?: Role[];
  /** Not built yet: listed, but can't be opened. */
  soon?: boolean;
}

const MANAGERS: Role[] = ['owner', 'manager'];

const GROUPS: { label?: string; items: NavItem[] }[] = [
  { items: [{ label: 'Home', href: '/', icon: House }] },
  {
    label: 'Front of house',
    items: [
      { label: 'Box office', href: '/box-office', icon: Ticket, soon: true },
      { label: 'Ticket scanner', href: '/scan', icon: ScanLine, soon: true },
      {
        label: 'Reservations',
        href: '/reservations',
        icon: Armchair,
        soon: true,
      },
    ],
  },
  {
    label: 'What’s on',
    items: [
      {
        label: 'Showtimes',
        href: '/showtimes',
        icon: CalendarClock,
        soon: true,
      },
      { label: 'Movies', href: '/movies', icon: Clapperboard, soon: true },
      { label: 'Locations', href: '/locations', icon: MapPin, soon: true },
    ],
  },
  {
    label: 'Manage',
    items: [
      {
        label: 'Reports',
        href: '/reports',
        icon: ChartNoAxesColumn,
        roles: MANAGERS,
        soon: true,
      },
      {
        label: 'Settings',
        href: '/settings',
        icon: Settings,
        roles: MANAGERS,
        soon: true,
      },
      {
        label: 'Billing',
        href: '/billing',
        icon: CreditCard,
        roles: ['owner'],
        soon: true,
      },
    ],
  },
];

/** The sections a role can use. The API enforces the same rules. */
export const navFor = (role: Role) =>
  GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(({ roles }) => !roles || roles.includes(role)),
  })).filter(({ items }) => items.length > 0);

/** A manager with no locations listed covers all of them, which the dashboard calls "General manager". */
export const roleLabel = (role: Role, locationIds: string[]): string =>
  role === 'owner'
    ? 'Owner'
    : role === 'staff'
      ? 'Staff'
      : locationIds.length
        ? 'Manager'
        : 'General manager';
