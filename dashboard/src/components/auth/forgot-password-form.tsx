'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { filledShare, forgotPasswordSchema } from '@/lib/schema';
import { Screen, useAudience } from './screen';

export function ForgotPasswordForm() {
  const form = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const { errors, isSubmitting, isSubmitSuccessful } = form.formState;
  const values = useWatch({ control: form.control });
  useAudience(filledShare(forgotPasswordSchema, values) * 0.6 + 0.1);

  const submit = form.handleSubmit(async ({ email }) => {
    try {
      await api.auth.forgotPassword(email);
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });
  const footer = <TextLink href="/login">Back to sign in</TextLink>;

  if (isSubmitSuccessful) {
    return (
      <Screen title="Check your email" footer={footer}>
        <p role="status">
          If <strong className="break-all">{values.email}</strong> has a Nimbus
          account, a reset link is on its way. It works once and expires in an
          hour.
        </p>
      </Screen>
    );
  }

  return (
    <Screen
      title="Forgot your password?"
      description="Enter your email and we’ll send a link to choose a new password."
      footer={footer}
    >
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Field label="Email" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            {...form.register('email')}
          />
        </Field>
        <FormError message={errors.root?.message} />
        <LoadingButton type="submit" size="lg" loading={isSubmitting}>
          Send reset link
        </LoadingButton>
      </form>
    </Screen>
  );
}
