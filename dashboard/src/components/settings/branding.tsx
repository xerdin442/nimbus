'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { TextLink } from '@/components/shared/text-link';
import { Input } from '@/components/ui/input';
import { useLeaveGuard } from '@/hooks/use-leave-guard';
import { ORGANIZATION_SETTINGS_KEY } from '@/hooks/use-showtimes';
import { api } from '@/lib/api';
import { SOCIAL_NAMES } from '@/lib/emails';
import { errorMessage } from '@/lib/errors';
import { socialsSchema } from '@/lib/schema';
import {
  type BrandImage,
  type OrganizationSettings,
  type Social,
  type SocialLinks,
  SOCIALS,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Section } from './section';

const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/heic,image/heif';
const IMAGES: Record<
  BrandImage,
  { label: string; hint: string; maxMegabytes: number }
> = {
  logo: {
    label: 'Logo',
    hint: 'Takes the place of your name at the top.',
    maxMegabytes: 5,
  },
  image: {
    label: 'Header picture',
    hint: 'Runs across the top of every email.',
    maxMegabytes: 10,
  },
};

function ImageControl({ kind, url }: { kind: BrandImage; url: string | null }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const { label, hint, maxMegabytes } = IMAGES[kind];
  const change = useMutation({
    mutationFn: async (file: File | null) => {
      if (!file) return api.organization.removeImage(kind);
      if (file.size > maxMegabytes * 1024 * 1024) {
        throw new Error(`Use an image under ${maxMegabytes} MB.`);
      }
      return api.organization.uploadImage(kind, file);
    },
    onSuccess: (saved, file) => {
      queryClient.setQueryData(ORGANIZATION_SETTINGS_KEY, saved);
      toast.success(file ? `${label} saved` : `${label} removed`);
    },
  });
  const isRemoving = change.isPending && change.variables === null;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{label}</p>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        <div className="flex gap-2">
          <input
            ref={input}
            type="file"
            accept={IMAGE_TYPES}
            aria-label={label}
            className="hidden"
            onChange={({ target }) => {
              const file = target.files?.[0];
              // Cleared so the same file can be picked again after a problem.
              target.value = '';
              if (file) change.mutate(file);
            }}
          />
          <LoadingButton
            variant="outline"
            size="sm"
            loading={change.isPending && !isRemoving}
            disabled={change.isPending}
            onClick={() => input.current?.click()}
            aria-label={`${url ? 'Replace' : 'Upload'} ${label.toLowerCase()}`}
          >
            {url ? 'Replace' : 'Upload'}
          </LoadingButton>
          {url && (
            <LoadingButton
              variant="ghost"
              size="sm"
              loading={isRemoving}
              disabled={change.isPending}
              onClick={() => change.mutate(null)}
              aria-label={`Remove ${label.toLowerCase()}`}
            >
              Remove
            </LoadingButton>
          )}
        </div>
      </div>
      <FormError
        message={change.error ? errorMessage(change.error) : undefined}
      />
    </div>
  );
}

/** The top and bottom of an email, on paper whatever the lighting. */
function EmailPaper({
  organizationName,
  logo,
  picture,
  socials,
}: {
  organizationName: string;
  logo: string | null;
  picture: string | null;
  socials: Social[];
}) {
  const line = 'h-2 rounded-full bg-[#e1e6e4]';
  return (
    <div
      role="img"
      aria-label="How your emails look"
      className="mx-auto grid w-full max-w-sm gap-4 rounded-lg bg-white p-5 text-sm text-[#111] shadow-lg"
    >
      {picture && (
        // Uploaded pictures live on another site, which next/image doesn't allow.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={picture}
          src={picture}
          alt=""
          className="pop max-h-40 w-full rounded-md object-cover"
        />
      )}
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={logo}
          src={logo}
          alt=""
          className="pop max-h-12 max-w-40 object-contain object-left"
        />
      ) : (
        <p className="text-base font-semibold">{organizationName}</p>
      )}
      <p>Your booking is confirmed. Your tickets are attached as QR codes.</p>
      <div className="grid gap-2.5">
        {['w-3/5', 'w-2/5', 'w-4/5'].map((width) => (
          <span key={width} className={cn(line, width)} />
        ))}
      </div>
      {socials.length > 0 && (
        <p className="flex flex-wrap gap-x-3 border-t border-[#e1e6e4] pt-3 text-xs">
          {socials.map((social) => (
            <span key={social} className="pop underline underline-offset-2">
              {SOCIAL_NAMES[social]}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function Editor({
  settings,
  organizationName,
}: {
  settings: OrganizationSettings;
  organizationName: string;
}) {
  const queryClient = useQueryClient();
  const form = useForm({
    resolver: zodResolver(socialsSchema),
    defaultValues: {
      instagram: settings.instagram ?? '',
      facebook: settings.facebook ?? '',
      tiktok: settings.tiktok ?? '',
      twitter: settings.twitter ?? '',
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  useLeaveGuard(isDirty);
  const typed = useWatch({ control: form.control });

  const submit = form.handleSubmit(async (values) => {
    try {
      const links = Object.fromEntries(
        SOCIALS.map((social) => [social, values[social] || null]),
      ) as SocialLinks;
      const saved = await api.organization.setSocials(links);
      queryClient.setQueryData(ORGANIZATION_SETTINGS_KEY, saved);
      form.reset(values);
      toast.success('Links saved');
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <div className="grid items-start gap-10 lg:grid-cols-2">
      <div className="grid gap-6">
        <ImageControl kind="image" url={settings.emailHeaderImage} />
        <ImageControl kind="logo" url={settings.companyLogo} />
        <form onSubmit={submit} noValidate className="grid gap-4">
          {SOCIALS.map((social) => (
            <Field
              key={social}
              label={SOCIAL_NAMES[social]}
              error={errors[social]?.message}
            >
              <Input
                type="url"
                autoComplete="off"
                placeholder="https://"
                {...form.register(social)}
              />
            </Field>
          ))}
          <FormError message={errors.root?.message} />
          <LoadingButton
            type="submit"
            loading={isSubmitting}
            disabled={!isDirty}
            className="justify-self-start"
          >
            Save links
          </LoadingButton>
        </form>
      </div>
      <div className="max-sm:order-first lg:sticky lg:top-6">
        <EmailPaper
          organizationName={organizationName}
          logo={settings.companyLogo}
          picture={settings.emailHeaderImage}
          socials={SOCIALS.filter((social) => typed[social])}
        />
      </div>
    </div>
  );
}

export function Branding({
  settings,
  organizationName,
  isIncluded,
}: {
  settings: OrganizationSettings;
  organizationName: string;
  isIncluded: boolean;
}) {
  return (
    <Section title="How emails look">
      {isIncluded ? (
        <Editor settings={settings} organizationName={organizationName} />
      ) : (
        <p className="max-w-[56ch] text-muted-foreground">
          Your emails carry your cinema’s name. The Pro plan adds your logo, a
          header picture and links to your social pages.{' '}
          <TextLink href="/billing">See plans</TextLink>
        </p>
      )}
    </Section>
  );
}
