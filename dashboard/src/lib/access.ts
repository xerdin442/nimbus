import type { Access, Role } from './types';

/** Changing screens and layouts. The API enforces the same rules. */
export const canManage = ({ role }: Pick<Access, 'role'>) => role !== 'staff';

const coversAll = ({ locationIds }: Access) => locationIds.length === 0;

/** Adding and archiving whole locations: not for managers of only some of them. */
export const canManageAllLocations = (access: Access) =>
  canManage(access) && coversAll(access);

/**
 * Who may change whom. Owners change anyone; a manager of every location changes staff and other
 * managers; the rest only change staff whose locations are all theirs.
 */
export const canManageMember = (actor: Access, member: Access): boolean => {
  if (actor.role !== 'manager') return actor.role === 'owner';
  if (coversAll(actor)) {
    return (
      member.role === 'staff' ||
      (member.role === 'manager' && !coversAll(member))
    );
  }
  return (
    member.role === 'staff' &&
    !coversAll(member) &&
    member.locationIds.every((id) => actor.locationIds.includes(id))
  );
};

/** Roles someone can give out. Owners are made from people already on the team. */
export const rolesToGive = (actor: Access, isJoining: boolean): Role[] => {
  if (actor.role === 'owner') {
    return isJoining ? ['staff', 'manager'] : ['staff', 'manager', 'owner'];
  }
  return coversAll(actor) ? ['staff', 'manager'] : ['staff'];
};
