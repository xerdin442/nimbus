'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Input } from '@/components/ui/input';
import { useLeaveGuard } from '@/hooks/use-leave-guard';
import { SESSION_KEY } from '@/hooks/use-session';
import { useOrganization } from '@/hooks/use-settings';
import { ORGANIZATION_KEY } from '@/hooks/use-setup';
import {
  ORGANIZATION_SETTINGS_KEY,
  useOrganizationSettings,
} from '@/hooks/use-showtimes';
import { api } from '@/lib/api';
import { countryName } from '@/lib/countries';
import { errorMessage } from '@/lib/errors';
import { cinemaSchema, timingsSchema } from '@/lib/schema';
import type { Organization, OrganizationSettings, Session } from '@/lib/types';
import { Facts, Loaded, Section, SettingsPage } from './section';
import { TurnaroundStrip } from './turnaround-strip';

function DetailsForm({ organization }: { organization: Organization }) {
  const queryClient = useQueryClient();
  const { name, notificationEmail } = organization;
  const form = useForm({
    resolver: zodResolver(cinemaSchema),
    defaultValues: { name, notificationEmail },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  useLeaveGuard(isDirty);

  const submit = form.handleSubmit(async (values) => {
    try {
      await api.organization.update(values);
      form.reset(values);
      queryClient.setQueryData<Session | null>(
        SESSION_KEY,
        (session) =>
          session?.organization && {
            ...session,
            organization: { ...session.organization, name: values.name },
          },
      );
      await queryClient.invalidateQueries({ queryKey: ORGANIZATION_KEY });
      toast.success('Cinema details updated');
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid max-w-md gap-5">
      <Field
        label="Cinema name"
        hint="Customers see it on their tickets and emails."
        error={errors.name?.message}
      >
        <Input autoComplete="organization" {...form.register('name')} />
      </Field>
      <Field
        label="Send warnings to"
        hint="If a refund or an email to a customer fails, we write to this address."
        error={errors.notificationEmail?.message}
      >
        <Input
          type="email"
          autoComplete="email"
          {...form.register('notificationEmail')}
        />
      </Field>
      <FormError message={errors.root?.message} />
      <LoadingButton
        type="submit"
        loading={isSubmitting}
        disabled={!isDirty}
        className="justify-self-start"
      >
        Save cinema
      </LoadingButton>
    </form>
  );
}

const TIMINGS = [
  {
    name: 'adsMinutes',
    label: 'Ads and trailers',
    hint: 'Before the film starts',
  },
  {
    name: 'cleanupMinutes',
    label: 'Cleaning',
    hint: 'Before the next showing',
  },
  {
    name: 'holdMinutes',
    label: 'Time to pay online',
    hint: 'Then the seats go back on sale',
  },
] as const;

function TimingsForm({ settings }: { settings: OrganizationSettings }) {
  const queryClient = useQueryClient();
  const form = useForm({
    resolver: zodResolver(timingsSchema),
    defaultValues: {
      adsMinutes: String(settings.adsMinutes),
      cleanupMinutes: String(settings.cleanupMinutes),
      holdMinutes: String(settings.holdMinutes),
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  useLeaveGuard(isDirty);
  const typed = useWatch({ control: form.control });
  const minutes = (name: 'adsMinutes' | 'cleanupMinutes') => {
    const { success, data } = timingsSchema.shape[name].safeParse(typed[name]);
    return success ? Number(data) : settings[name];
  };

  const submit = form.handleSubmit(async (values) => {
    try {
      const saved = await api.organization.updateSettings({
        adsMinutes: Number(values.adsMinutes),
        cleanupMinutes: Number(values.cleanupMinutes),
        holdMinutes: Number(values.holdMinutes),
      });
      form.reset(values);
      queryClient.setQueryData(ORGANIZATION_SETTINGS_KEY, saved);
      toast.success('Timings saved');
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-7">
      <TurnaroundStrip
        adsMinutes={minutes('adsMinutes')}
        cleanupMinutes={minutes('cleanupMinutes')}
      />
      <div className="grid gap-5 sm:grid-cols-3">
        {TIMINGS.map(({ name, label, hint }) => (
          <Field
            key={name}
            label={label}
            hint={hint}
            error={errors[name]?.message}
          >
            <MinutesInput {...form.register(name)} />
          </Field>
        ))}
      </div>
      <FormError message={errors.root?.message} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <LoadingButton type="submit" loading={isSubmitting} disabled={!isDirty}>
          Save timings
        </LoadingButton>
        <p className="text-sm text-muted-foreground">
          Showings you’ve already planned keep their times.
        </p>
      </div>
    </form>
  );
}

function MinutesInput(props: React.ComponentProps<typeof Input>) {
  return (
    <span className="relative block">
      <Input
        inputMode="numeric"
        autoComplete="off"
        className="pr-20 tabular-nums"
        {...props}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground"
      >
        minutes
      </span>
    </span>
  );
}

export function CinemaSettings() {
  const organization = useOrganization();
  const settings = useOrganizationSettings();

  return (
    <SettingsPage title="Cinema">
      <Section title="Details">
        <Loaded query={organization} what="Your cinema">
          {(data) => (
            <div className="grid items-start gap-10 lg:grid-cols-2">
              <DetailsForm organization={data} />
              <div className="grid gap-3">
                <Facts
                  items={[
                    ['Country', countryName(data.country)],
                    ['Currency', data.currency],
                  ]}
                />
                <p className="max-w-[44ch] text-sm text-muted-foreground">
                  These were set when you signed up and can’t change, since your
                  prices and sales use them.
                </p>
              </div>
            </div>
          )}
        </Loaded>
      </Section>
      <Section title="Between showings">
        <Loaded query={settings} what="Your timings">
          {(data) => <TimingsForm settings={data} />}
        </Loaded>
      </Section>
    </SettingsPage>
  );
}
