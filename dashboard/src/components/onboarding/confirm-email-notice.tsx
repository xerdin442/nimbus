'use client';

import { useMutation } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { LoadingButton } from '@/components/shared/loading-button';
import { api } from '@/lib/api';

export function ConfirmEmailNotice({ email }: { email: string }) {
  const resend = useMutation({
    mutationFn: api.auth.resendVerification,
    onSuccess: () =>
      toast.success('Link sent', {
        description: 'If it doesn’t arrive, wait a minute and send it again.',
      }),
    onError: (error) => toast.error(error.message),
  });

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-card px-4 py-3 text-sm">
      <MailCheck aria-hidden className="size-5 shrink-0" />
      <p className="min-w-52 flex-1">
        Confirm your email with the link we sent to{' '}
        <strong className="break-words">{email}</strong>.
      </p>
      <LoadingButton
        variant="outline"
        size="sm"
        loading={resend.isPending}
        onClick={() => resend.mutate()}
      >
        Send again
      </LoadingButton>
    </div>
  );
}
