'use client';

import { FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

/** A button that asks first. The caller closes it by unmounting or through `open`. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  action,
  dismiss = 'Cancel',
  error,
  pending,
  open,
  onOpenChange,
  onConfirm,
  children,
}: {
  trigger: React.ReactElement;
  title: string;
  description: string;
  action: string;
  /** The button that changes nothing. */
  dismiss?: string;
  error?: string;
  pending: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  /** Anything to fill in first. */
  children?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <FormError message={error} />
        <div className="flex flex-wrap justify-end gap-3">
          <DialogClose render={<Button variant="outline" />}>
            {dismiss}
          </DialogClose>
          <LoadingButton loading={pending} onClick={onConfirm}>
            {action}
          </LoadingButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
