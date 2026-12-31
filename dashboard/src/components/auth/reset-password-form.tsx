'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useSearchParams } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Input } from '@/components/ui/input';
import { useRouter } from '@/hooks/use-navigation';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { filledShare, resetPasswordSchema } from '@/lib/schema';
import { Screen, useAudience } from './screen';

export function ResetPasswordForm() {
  const token = useSearchParams().get('token');
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '' },
  });
  const { errors, isSubmitting } = form.formState;
  useAudience(
    filledShare(resetPasswordSchema, useWatch({ control: form.control })) *
      0.7 +
      0.1,
  );
  const footer = (
    <TextLink href="/forgot-password">Send a new reset link</TextLink>
  );

  if (!token) {
    return (
      <Screen title="This link is incomplete" footer={footer}>
        <p>Open the link from your email again, or ask for a new one.</p>
      </Screen>
    );
  }

  const submit = form.handleSubmit(async ({ password }) => {
    try {
      await api.auth.resetPassword({ token, password });
      toast.success('Password changed', {
        description: 'Sign in with your new password.',
      });
      router.replace('/login');
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Screen
      title="Choose a new password"
      description="This signs you out on every device."
      footer={errors.root && footer}
    >
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Field
          label="New password"
          hint="At least 10 characters"
          error={errors.password?.message}
        >
          <Input
            type="password"
            autoComplete="new-password"
            {...form.register('password')}
          />
        </Field>
        <FormError message={errors.root?.message} />
        <LoadingButton type="submit" size="lg" loading={isSubmitting}>
          Change password
        </LoadingButton>
      </form>
    </Screen>
  );
}
