'use client';

import { rolesToGive } from '@/lib/access';
import type { Access, Location, Role } from '@/lib/types';
import { Choice } from './choice';

const ROLES: Record<Role, { label: string; hint: string }> = {
  staff: {
    label: 'Staff',
    hint: 'Sells at the counter and checks tickets at the door.',
  },
  manager: {
    label: 'Manager',
    hint: 'Also plans showings, refunds bookings and reads reports.',
  },
  owner: {
    label: 'Owner',
    hint: 'Everything, including payments, keys and billing.',
  },
};

/** The access a form is putting together. `isEverywhere` is kept apart so unticking every location can't mean all of them. */
export interface AccessDraft extends Access {
  isEverywhere: boolean;
}

export const isIncomplete = ({
  role,
  isEverywhere,
  locationIds,
}: AccessDraft) =>
  role !== 'owner' && !isEverywhere && locationIds.length === 0;

export const accessOf = ({
  role,
  isEverywhere,
  locationIds,
}: AccessDraft): Access => ({
  role,
  locationIds: role === 'owner' || isEverywhere ? [] : locationIds,
});

export function AccessFields({
  actor,
  locations,
  isJoining,
  draft,
  onChange,
}: {
  /** Whoever is giving the access. */
  actor: Access;
  locations: Location[];
  isJoining: boolean;
  draft: AccessDraft;
  onChange: (draft: AccessDraft) => void;
}) {
  const { role, isEverywhere, locationIds } = draft;
  const roles = rolesToGive(actor, isJoining);
  // Only an owner can put a manager over every location.
  const canCoverAll =
    actor.locationIds.length === 0 &&
    (actor.role === 'owner' || role === 'staff');

  const pickRole = (next: Role) =>
    onChange({
      ...draft,
      role: next,
      isEverywhere:
        isEverywhere && !(actor.role === 'manager' && next === 'manager'),
    });

  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Role</legend>
        {roles.map((value) => (
          <Choice
            key={value}
            type="radio"
            name="role"
            {...ROLES[value]}
            checked={role === value}
            onChange={() => pickRole(value)}
          />
        ))}
      </fieldset>
      {role !== 'owner' && (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-semibold">
            Where they work
          </legend>
          {canCoverAll && (
            <Choice
              type="checkbox"
              label="Every location"
              hint="Including ones you add later."
              checked={isEverywhere}
              onChange={() =>
                onChange({ ...draft, isEverywhere: !isEverywhere })
              }
            />
          )}
          {!(canCoverAll && isEverywhere) &&
            locations.map(({ id, name }) => (
              <Choice
                key={id}
                type="checkbox"
                label={name}
                checked={locationIds.includes(id)}
                onChange={() =>
                  onChange({
                    ...draft,
                    locationIds: locationIds.includes(id)
                      ? locationIds.filter((item) => item !== id)
                      : [...locationIds, id],
                  })
                }
              />
            ))}
        </fieldset>
      )}
    </>
  );
}
