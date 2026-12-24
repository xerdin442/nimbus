'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { useRedirectSignedIn } from '@/hooks/use-redirect-signed-in';
import { useStartSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-client';
import {
  CURRENCY_BY_COUNTRY,
  currencyLabel,
  HOME_COUNTRIES,
  OTHER_COUNTRIES,
} from '@/lib/countries';
import { errorMessage } from '@/lib/errors';
import {
  filledShare,
  signupSchema,
  type SignupForm as Values,
} from '@/lib/schema';
import { useModeStore } from '@/lib/store';
import { CURRENCIES } from '@/lib/types';
import { Screen, useAudience } from './screen';

const ACCOUNT_FIELDS = ['name', 'email', 'password'] as const;

export function SignupForm() {
  useRedirectSignedIn();
  const startSession = useStartSession();
  const setMode = useModeStore((state) => state.setMode);
  const [step, setStep] = useState<'account' | 'cinema'>('account');
  const form = useForm<Values>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      orgName: '',
      country: 'NG',
      currency: 'NGN',
    },
  });
  const { errors, isSubmitting } = form.formState;
  useAudience(filledShare(signupSchema, useWatch({ control: form.control })));

  const toCinema = async () => {
    if (await form.trigger(ACCOUNT_FIELDS, { shouldFocus: true })) {
      setStep('cinema');
    }
  };

  const create = form.handleSubmit(
    async ({ orgName, country, currency, ...account }) => {
      try {
        await api.auth.signup({
          ...account,
          organization: { name: orgName, country, currency },
        });
        // Nothing is live yet, so begin where they can try things out.
        setMode('test');
        await startSession();
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.code === 'email_already_exists'
        ) {
          setStep('account');
          form.setError('email', {
            message: 'This email already has an account. Sign in instead.',
          });
          return;
        }
        form.setError('root', { message: errorMessage(error) });
      }
    },
  );

  const onSubmit = (event: React.FormEvent) => {
    if (step === 'account') {
      event.preventDefault();
      void toCinema();
      return;
    }
    void create(event);
  };

  return (
    <Screen
      oneLine={step === 'account'}
      title={step === 'account' ? 'Open your cinema.' : 'Name the house'}
      description={
        step === 'account'
          ? 'Set up your screens, then try the whole ticket sale with test data before you go live.'
          : 'Prices and reports use this currency. You can’t change it later.'
      }
      footer={
        step === 'account' && (
          <>
            Already have an account? <TextLink href="/login">Sign in</TextLink>
          </>
        )
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        {step === 'account' ? (
          <>
            <Field label="Your name" error={errors.name?.message}>
              <Input autoComplete="name" {...form.register('name')} />
            </Field>
            <Field label="Work email" error={errors.email?.message}>
              <Input
                type="email"
                autoComplete="email"
                {...form.register('email')}
              />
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
            <Button type="submit" size="lg">
              Continue
            </Button>
          </>
        ) : (
          <>
            <Field label="Cinema name" error={errors.orgName?.message}>
              <Input
                autoFocus
                autoComplete="organization"
                {...form.register('orgName')}
              />
            </Field>
            <Field label="Country" error={errors.country?.message}>
              <NativeSelect
                {...form.register('country', {
                  onChange: (event: React.ChangeEvent<HTMLSelectElement>) =>
                    form.setValue(
                      'currency',
                      CURRENCY_BY_COUNTRY[event.target.value] ?? 'USD',
                    ),
                })}
              >
                {[HOME_COUNTRIES, OTHER_COUNTRIES].map((countries, index) => (
                  <optgroup
                    key={index}
                    label={index ? 'Other countries' : 'Local currency'}
                  >
                    {countries.map(({ code, name }) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Currency" error={errors.currency?.message}>
              <NativeSelect {...form.register('currency')}>
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currencyLabel(currency)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <FormError message={errors.root?.message} />
            <div className="flex gap-3">
              <Button
                variant="outline"
                size="lg"
                onClick={() => setStep('account')}
              >
                Back
              </Button>
              <LoadingButton
                type="submit"
                size="lg"
                className="flex-1"
                loading={isSubmitting}
              >
                Create account
              </LoadingButton>
            </div>
          </>
        )}
      </form>
    </Screen>
  );
}
