'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { LogOut, Menu, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DialogOverlay } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLogout } from '@/hooks/use-session';
import { roleLabel } from '@/lib/nav';
import type { Membership, User } from '@/lib/types';
import { ModeSwitch } from './mode-switch';
import { SidebarContent } from './sidebar';

function MobileNav({ organization }: { organization: Membership }) {
  const [open, setOpen] = useState(false);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Open menu"
            className="lg:hidden"
          />
        }
      >
        <Menu />
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogOverlay />
        <DialogPrimitive.Popup className="fixed inset-y-0 left-0 z-50 w-72 bg-card duration-200 outline-none data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left">
          <DialogPrimitive.Title className="sr-only">
            Menu
          </DialogPrimitive.Title>
          <SidebarContent
            organization={organization}
            onNavigate={() => setOpen(false)}
          />
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function UserMenu({
  user,
  organization,
}: {
  user: User;
  organization: Membership;
}) {
  const router = useRouter();
  const logout = useLogout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" className="max-w-56 min-w-0" />}
      >
        <UserRound aria-hidden />
        <span className="truncate max-sm:sr-only">{user.name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="px-2.5 py-2 text-sm">
          <p className="truncate font-semibold">{user.name}</p>
          <p className="truncate text-muted-foreground">{user.email}</p>
          <p className="text-muted-foreground">
            {roleLabel(organization.role, organization.locationIds)}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push('/account')}>
          <UserRound />
          Your account
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TopBar({
  user,
  organization,
}: {
  user: User;
  organization: Membership;
}) {
  return (
    <header className="flex h-16 items-center gap-2 px-4 sm:px-8">
      <MobileNav organization={organization} />
      <div className="ml-auto flex min-w-0 items-center gap-2">
        <ModeSwitch />
        <UserMenu user={user} organization={organization} />
      </div>
    </header>
  );
}
