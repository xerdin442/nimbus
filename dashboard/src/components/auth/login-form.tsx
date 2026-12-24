'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import dynamic from 'next/dynamic';
import { useForm, useWatch } from 'react-hook-form';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Input } from '@/components/ui/input';
import { useRedirectSignedIn } from '@/hooks/use-redirect-signed-in';
import { useStartSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { filledShare, loginSchema } from '@/lib/schema';
import { Screen, useAudience } from './screen';

// The condition is spelled out so a normal build leaves the demo out entirely.
const DemoSignIn =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() => import('./demo-sign-in'))
    : null;

export function LoginForm() {
  useRedirectSignedIn();
  const startSession = useStartSession();
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;
  useAudience(
    filledShare(loginSchema, useWatch({ control: form.control })) * 0.9 + 0.1,
  );

  const submit = form.handleSubmit(async (values) => {
    try {
      await api.auth.login(values);
      await startSession();
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Screen
      title="The house is open."
      oneLine
      description="Sign in to schedule showtimes, sell tickets and scan them at the door."
      footer={
        <>
          New to Nimbus? <TextLink href="/signup">Create an account</TextLink>
        </>
      }
    >
      {DemoSignIn && <DemoSignIn />}
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Field label="Email" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            {...form.register('email')}
          />
        </Field>
        <Field
          label="Password"
          error={errors.password?.message}
          aside={
            <TextLink href="/forgot-password" className="text-sm font-normal">
              Forgot password?
            </TextLink>
          }
        >
          <Input
            type="password"
            autoComplete="current-password"
            {...form.register('password')}
          />
        </Field>
        <FormError message={errors.root?.message} />
        <LoadingButton type="submit" size="lg" loading={isSubmitting}>
          Sign in
        </LoadingButton>
      </form>
    </Screen>
  );
}
