'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Input } from '@/components/ui/input';
import { useRouter } from '@/hooks/use-navigation';
import { useStartSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-client';
import { filledShare, newMemberSchema } from '@/lib/schema';
import { Screen, useAudience } from './screen';

/** The API's answer when the invited email has no account yet. */
const needsAccount = (error: Error | null) =>
  error instanceof ApiError && error.status === 400;

export function AcceptInvitation() {
  const token = useSearchParams().get('token') ?? '';
  const router = useRouter();
  const startSession = useStartSession();
  const form = useForm({
    resolver: zodResolver(newMemberSchema),
    defaultValues: { name: '', password: '' },
  });
  const { errors } = form.formState;

  const join = async (account?: { name: string; password: string }) => {
    await api.auth.acceptInvitation({ token, ...account });
    await startSession();
    router.replace('/');
  };
  const accept = useMutation({ mutationFn: () => join() });
  const createAndAccept = useMutation({ mutationFn: join });

  const showForm = needsAccount(accept.error);
  const share = filledShare(
    newMemberSchema,
    useWatch({ control: form.control }),
  );
  useAudience(showForm ? 0.4 + share * 0.6 : 0.4);

  if (!token) {
    return (
      <Screen title="This link is incomplete">
        <p>Open the invitation link from your email again.</p>
      </Screen>
    );
  }

  if (showForm) {
    return (
      <Screen
        title="Take your seat"
        description="Create your account to join the team."
      >
        <form
          noValidate
          className="grid gap-5"
          onSubmit={form.handleSubmit((values) =>
            createAndAccept.mutate(values),
          )}
        >
          <Field label="Your name" error={errors.name?.message}>
            <Input autoFocus autoComplete="name" {...form.register('name')} />
          </Field>
          <Field
            label="Password"
            hint="At least 10 characters"
            error={errors.password?.message}
          >
            <Input
              type="password"
              autoComplete="new-password"
              {...form.register('password')}
            />
          </Field>
          <FormError message={createAndAccept.error?.message} />
          <LoadingButton
            type="submit"
            size="lg"
            loading={createAndAccept.isPending}
          >
            Join the team
          </LoadingButton>
        </form>
      </Screen>
    );
  }

  return (
    <Screen
      title="You’re on the list"
      description="A cinema team has invited you to work with them on Nimbus."
      footer={
        <>
          Not joining? You can close this page.{' '}
          <TextLink href="/login">Sign in</TextLink> to another account.
        </>
      }
    >
      <FormError message={accept.error?.message} />
      <LoadingButton
        size="lg"
        loading={accept.isPending}
        onClick={() => accept.mutate()}
      >
        Accept invitation
      </LoadingButton>
    </Screen>
  );
}
