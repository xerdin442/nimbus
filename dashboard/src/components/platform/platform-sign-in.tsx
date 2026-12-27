'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Screen, useAudience } from '@/components/auth/screen';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useEnterPlatform } from '@/hooks/use-platform';
import { ApiError } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { platformApi } from '@/lib/platform-api';
import {
  filledShare,
  platformCodeSchema,
  platformEmailSchema,
} from '@/lib/schema';
import { CODE_LENGTH, CodeInput } from './code-input';

const RESEND_AFTER_SECONDS = 60;

// The condition is spelled out so a normal build leaves the demo out entirely.
const DemoAdmins =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() => import('./demo-platform').then((demo) => demo.DemoAdmins))
    : null;
const DemoCode =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() => import('./demo-platform').then((demo) => demo.DemoCode))
    : null;
const DemoNote =
  process.env.NEXT_PUBLIC_MOCK_API === 'true'
    ? dynamic(() => import('./demo-platform').then((demo) => demo.DemoNote))
    : null;

const isBlockedError = (error: unknown) =>
  error instanceof ApiError && error.code === 'platform_email_blocked';

const codeError = (error: unknown): string => {
  if (error instanceof ApiError && error.code === 'platform_code_wrong') {
    const { triesLeft } = error.details as { triesLeft: number };
    return `That’s not the code. You have ${triesLeft} ${triesLeft === 1 ? 'try' : 'tries'} left.`;
  }
  return errorMessage(error);
};

interface Step {
  name: 'email' | 'code' | 'blocked';
  email: string;
}

function EmailStep({
  initial,
  onSent,
  onBlocked,
}: {
  initial: string;
  onSent: (email: string) => void;
  onBlocked: (email: string) => void;
}) {
  const form = useForm({
    resolver: zodResolver(platformEmailSchema),
    defaultValues: { email: initial },
  });
  const { errors, isSubmitting } = form.formState;
  const values = useWatch({ control: form.control });
  useAudience(filledShare(platformEmailSchema, values) * 0.3 + 0.1);

  const send = async (email: string) => {
    try {
      await platformApi.requestCode(email);
      onSent(email);
    } catch (error) {
      if (isBlockedError(error)) onBlocked(email);
      else form.setError('root', { message: errorMessage(error) });
    }
  };

  return (
    <Screen
      title="The projection booth."
      description="For the people who run Nimbus. We’ll email you a code to sign in."
      footer={
        <>
          Run a cinema? <TextLink href="/login">Sign in here</TextLink>
        </>
      }
    >
      {DemoAdmins && <DemoAdmins onPick={send} />}
      <form
        onSubmit={form.handleSubmit(({ email }) => send(email))}
        noValidate
        className="grid gap-5"
      >
        <Field label="Email" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            {...form.register('email')}
          />
        </Field>
        <FormError message={errors.root?.message} />
        <LoadingButton type="submit" size="lg" loading={isSubmitting}>
          Email me a code
        </LoadingButton>
      </form>
    </Screen>
  );
}

/** Seconds until another code can be sent. */
const useCountdown = (from: number) => {
  const [endsAt, setEndsAt] = useState(() => Date.now() + from * 1000);
  const [left, setLeft] = useState(from);

  useEffect(() => {
    const tick = () =>
      setLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [endsAt]);

  return { left, restart: () => setEndsAt(Date.now() + from * 1000) };
};

function CodeStep({
  email,
  onBack,
  onBlocked,
}: {
  email: string;
  onBack: () => void;
  onBlocked: () => void;
}) {
  const enter = useEnterPlatform();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<'sign-in' | 'resend' | null>(null);
  const [codesSent, setCodesSent] = useState(1);
  const { left, restart } = useCountdown(RESEND_AFTER_SECONDS);
  // A row more of the house sits down with every digit.
  useAudience(0.4 + (code.length / CODE_LENGTH) * 0.6);

  const run = async (name: 'sign-in' | 'resend', task: () => Promise<void>) => {
    setPending(name);
    setError(undefined);
    try {
      await task();
    } catch (failure) {
      if (isBlockedError(failure)) return onBlocked();
      setCode('');
      setError(codeError(failure));
    } finally {
      setPending(null);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const { error: invalid } = platformCodeSchema.safeParse({ code });
    if (invalid) {
      setError(invalid.issues[0].message);
      return;
    }
    void run('sign-in', async () => {
      await platformApi.signIn(email, code);
      await enter();
    });
  };

  return (
    <Screen
      title="Check your email."
      description={
        <>
          If <strong className="wrap-anywhere text-foreground">{email}</strong>{' '}
          has access, a code is on its way. It works once, for 10 minutes.
        </>
      }
      footer={
        <button
          type="button"
          onClick={onBack}
          className="rounded-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Use a different email
        </button>
      }
    >
      {DemoCode && <DemoCode email={email} codesSent={codesSent} />}
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Field
          label="Six-digit code"
          error={error}
          hint="Three wrong codes block your email."
        >
          <CodeInput
            autoFocus
            value={code}
            onChange={(value) => {
              setError(undefined);
              setCode(value);
            }}
          />
        </Field>
        <div className="grid gap-2">
          <LoadingButton
            type="submit"
            size="lg"
            loading={pending === 'sign-in'}
          >
            Sign in
          </LoadingButton>
          <Button
            variant="ghost"
            disabled={left > 0 || pending !== null}
            className="tabular-nums"
            onClick={() =>
              run('resend', async () => {
                await platformApi.requestCode(email);
                setCode('');
                setCodesSent((sent) => sent + 1);
                restart();
              })
            }
          >
            {left > 0 ? `Send a new code in ${left}s` : 'Send a new code'}
          </Button>
        </div>
      </form>
    </Screen>
  );
}

function BlockedStep({ email, onBack }: { email: string; onBack: () => void }) {
  useAudience(0);

  return (
    <Screen title="This email is blocked.">
      <p role="alert">
        Someone entered three wrong codes for{' '}
        <strong className="wrap-anywhere">{email}</strong>, so it can’t sign in.
        Ask the super admin to unblock it.
      </p>
      <Button variant="outline" size="lg" onClick={onBack}>
        Use a different email
      </Button>
      {DemoNote && <DemoNote />}
    </Screen>
  );
}

export function PlatformSignIn() {
  const [step, setStep] = useState<Step>({ name: 'email', email: '' });
  const { email } = step;
  const go = (name: Step['name'], to = email) => setStep({ name, email: to });

  switch (step.name) {
    case 'email':
      return (
        <EmailStep
          initial={email}
          onSent={(to) => go('code', to)}
          onBlocked={(to) => go('blocked', to)}
        />
      );
    case 'code':
      return (
        <CodeStep
          email={email}
          onBack={() => go('email')}
          onBlocked={() => go('blocked')}
        />
      );
    case 'blocked':
      return <BlockedStep email={email} onBack={() => go('email', '')} />;
  }
}
