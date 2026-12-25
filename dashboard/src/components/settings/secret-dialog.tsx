'use client';

import { useState } from 'react';
import { CopyValue } from '@/components/shared/copy-value';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Secret {
  value: string;
  /** "secret key" */
  label: string;
}

/** Shows something that can't be shown again. It only closes by the button that says it's saved. */
export function SecretDialog({
  secret,
  hint,
  onDone,
}: {
  secret: Secret | null;
  hint?: string;
  onDone: () => void;
}) {
  // Kept so the dialog still has its content while it closes.
  const [shown, setShown] = useState(secret);
  if (secret && secret.value !== shown?.value) setShown(secret);

  return (
    <Dialog open={secret !== null} disablePointerDismissal>
      {shown && (
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Copy your {shown.label} now</DialogTitle>
            <DialogDescription>
              You won’t see it again. If you lose it, you’ll need to replace it.
              {hint && ` ${hint}`}
            </DialogDescription>
          </DialogHeader>
          <CopyValue value={shown.value} label={shown.label} />
          <Button onClick={onDone}>I’ve saved it</Button>
        </DialogContent>
      )}
    </Dialog>
  );
}
