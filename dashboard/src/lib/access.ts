import type { Membership } from './types';

/** Changing screens and layouts. The API enforces the same rules. */
export const canManage = ({ role }: Pick<Membership, 'role'>) =>
  role !== 'staff';

/** Adding and archiving whole locations: not for managers of only some of them. */
export const canManageAllLocations = ({
  role,
  locationIds,
}: Pick<Membership, 'role' | 'locationIds'>) =>
  role !== 'staff' && locationIds.length === 0;
