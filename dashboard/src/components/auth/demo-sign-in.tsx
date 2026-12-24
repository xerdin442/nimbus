'use client';

import { useMutation } from '@tanstack/react-query';
import { FormError } from '@/components/shared/field';
import { Button } from '@/components/ui/button';
import { useStartSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { useModeStore } from '@/lib/store';
import { DEMO_USERS } from '@/mocks/data';

const ROLES = [
  { role: 'owner', label: 'Owner' },
  { role: 'manager', label: 'Manager' },
  { role: 'staff', label: 'Staff' },
] as const;

/** One-click ways into the sample cinema. Only in the demo. */
export default function DemoSignIn() {
  const startSession = useStartSession();
  const setMode = useModeStore((state) => state.setMode);
  const enter = useMutation({
    mutationFn: async (role: keyof typeof DEMO_USERS) => {
      await api.auth.login({ email: DEMO_USERS[role], password: 'demo' });
      setMode('test');
      await startSession();
    },
  });

  return (
    <div className="grid gap-3 rounded-lg bg-secondary p-4">
      <p className="text-sm">
        <strong>This is a demo.</strong> Look around a sample cinema as:
      </p>
      <div className="flex flex-wrap gap-2">
        {ROLES.map(({ role, label }) => (
          <Button
            key={role}
            variant={role === 'owner' ? 'default' : 'outline'}
            disabled={enter.isPending}
            onClick={() => enter.mutate(role)}
          >
            {label}
          </Button>
        ))}
      </div>
      <FormError message={enter.error?.message} />
    </div>
  );
}
