'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { MAIL_KEY } from '@/hooks/use-settings';
import { ORGANIZATION_KEY } from '@/hooks/use-setup';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { mailConfigSchema, type MailConfigForm } from '@/lib/schema';
import type { MailConfig } from '@/lib/types';

export function ConnectEmailDialog({
  organizationName,
  current,
  onDone,
}: {
  organizationName: string;
  /** What's connected now, to start from. Its key is never shown, so it's typed again. */
  current?: MailConfig | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<MailConfigForm>({
    resolver: zodResolver(mailConfigSchema),
    defaultValues: {
      provider: current?.provider ?? 'resend',
      apiKey: '',
      fromName: current?.fromName ?? organizationName,
      fromEmail: current?.fromEmail ?? '',
      replyTo: current?.replyTo ?? '',
    },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ replyTo, ...values }) => {
    try {
      await api.emails.connect({
        ...values,
        ...(replyTo && { replyTo }),
      });
      await Promise.all(
        [ORGANIZATION_KEY, MAIL_KEY].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      toast.success('Email connected', {
        description: 'We sent you a test email.',
      });
      onDone();
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Connect email</DialogTitle>
        <DialogDescription>
          Tickets go out from your own address. We’ll send you a test email to
          check that it works.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Field label="Provider">
          <NativeSelect {...form.register('provider')}>
            <option value="resend">Resend</option>
            <option value="brevo">Brevo</option>
          </NativeSelect>
        </Field>
        <Field
          label="API key"
          hint="Nimbus encrypts it and never shows it again."
          error={errors.apiKey?.message}
        >
          <Input
            type="password"
            autoComplete="off"
            {...form.register('apiKey')}
          />
        </Field>
        <Field label="Sender name" error={errors.fromName?.message}>
          <Input {...form.register('fromName')} />
        </Field>
        <Field
          label="Sender email"
          hint="Use a domain you’ve verified with your provider."
          error={errors.fromEmail?.message}
        >
          <Input
            type="email"
            autoComplete="off"
            {...form.register('fromEmail')}
          />
        </Field>
        <Field
          label="Replies go to (optional)"
          hint="Otherwise they go to the sender."
          error={errors.replyTo?.message}
        >
          <Input
            type="email"
            autoComplete="off"
            {...form.register('replyTo')}
          />
        </Field>
        <FormError message={errors.root?.message} />
        <LoadingButton type="submit" loading={isSubmitting}>
          Connect email
        </LoadingButton>
      </form>
    </DialogContent>
  );
}
