'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { LOCATIONS_KEY, locationKey } from '@/hooks/use-locations';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { locationSchema, type LocationForm as Values } from '@/lib/schema';
import { browserTimeZone, timeZones } from '@/lib/time-zones';
import type { Location } from '@/lib/types';

function LocationForm({
  location,
  onSaved,
}: {
  location?: Location;
  onSaved: (location: Location) => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(locationSchema),
    defaultValues: {
      name: location?.name ?? '',
      address: location?.address ?? '',
      city: location?.city ?? '',
      timezone: location?.timezone ?? browserTimeZone(),
      phone: location?.phone ?? '',
    },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ phone, ...values }) => {
    try {
      const saved = location
        ? await api.locations.update(location.id, { ...values, phone })
        : await api.locations.create({ ...values, phone: phone || undefined });
      queryClient.setQueryData(locationKey(saved.id), saved);
      await queryClient.invalidateQueries({ queryKey: LOCATIONS_KEY });
      toast.success(location ? 'Location saved' : `${saved.name} added`);
      onSaved(saved);
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <Field label="Name" error={errors.name?.message}>
        <Input {...form.register('name')} />
      </Field>
      <Field label="Street address" error={errors.address?.message}>
        <Input {...form.register('address')} />
      </Field>
      <Field label="City" error={errors.city?.message}>
        <Input {...form.register('city')} />
      </Field>
      <Field
        label="Time zone"
        hint="Showtimes here use this clock."
        error={errors.timezone?.message}
      >
        <NativeSelect {...form.register('timezone')}>
          {timeZones(location?.timezone ?? browserTimeZone()).map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Phone (optional)" error={errors.phone?.message}>
        <Input type="tel" {...form.register('phone')} />
      </Field>
      <FormError message={errors.root?.message} />
      <LoadingButton type="submit" loading={isSubmitting}>
        {location ? 'Save location' : 'Add location'}
      </LoadingButton>
    </form>
  );
}

/** Adds a location, or edits the one it is given. */
export function LocationDialog({
  trigger,
  location,
  onSaved,
}: {
  trigger: React.ReactElement;
  location?: Location;
  onSaved?: (location: Location) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {location ? 'Edit location' : 'Add a location'}
          </DialogTitle>
          <DialogDescription>
            Customers see these details when they choose where to watch.
          </DialogDescription>
        </DialogHeader>
        <LocationForm
          location={location}
          onSaved={(saved) => {
            setOpen(false);
            onSaved?.(saved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
