'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import { menuKey } from '@/hooks/use-concessions';
import { api } from '@/lib/api';
import { CATEGORY_NAMES, parseStock } from '@/lib/concessions';
import { errorMessage } from '@/lib/errors';
import { IMAGE_TYPES, sizeProblem } from '@/lib/images';
import { parsePrice } from '@/lib/money';
import { menuItemSchema, type MenuItemForm } from '@/lib/schema';
import { useModeStore } from '@/lib/store';
import {
  CONCESSION_CATEGORIES,
  type ConcessionCategory,
  type ConcessionItem,
  type Currency,
  type Location,
} from '@/lib/types';
import { SnackPicture } from './snack-picture';

const MAX_MEGABYTES = 5;

/** A picked picture, `null` to take the old one away, or undefined to leave it. */
type Picture = { file: File; preview: string } | null | undefined;

function PictureField({
  category,
  url,
  onChange,
}: {
  category: ConcessionCategory;
  url: string | null;
  onChange: (picture: Picture) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-4">
        <SnackPicture
          key={url}
          category={category}
          url={url}
          className="pop size-24"
        />
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            A square picture works best, up to {MAX_MEGABYTES} MB.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept={IMAGE_TYPES}
              aria-label="Picture"
              className="hidden"
              onChange={({ target }) => {
                const file = target.files?.[0];
                // Cleared so the same file can be picked again after a problem.
                target.value = '';
                if (!file) return;
                const tooBig = sizeProblem(file, MAX_MEGABYTES);
                setProblem(tooBig);
                if (!tooBig) {
                  onChange({ file, preview: URL.createObjectURL(file) });
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => input.current?.click()}
            >
              {url ? 'Replace picture' : 'Add a picture'}
            </Button>
            {url && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange(null)}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      <FormError message={problem ?? undefined} />
    </div>
  );
}

function RemoveItem({
  item,
  onRemoved,
}: {
  item: ConcessionItem;
  onRemoved: () => void;
}) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.concessions.remove(mode, item.id),
    onSuccess: () => {
      queryClient.setQueryData<ConcessionItem[]>(
        menuKey(mode, item.locationId),
        (menu) => menu?.filter(({ id }) => id !== item.id),
      );
      toast.success(`${item.name} removed`);
      onRemoved();
    },
  });

  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="destructive">
          Remove from the menu
        </Button>
      }
      title={`Remove ${item.name}?`}
      description="It can’t be sold any more. Past sales and reports keep it."
      action="Remove it"
      dismiss="Keep it"
      error={remove.error ? errorMessage(remove.error) : undefined}
      pending={remove.isPending}
      open={open}
      onOpenChange={(isOpen) => {
        remove.reset();
        setOpen(isOpen);
      }}
      onConfirm={() => remove.mutate()}
    />
  );
}

function ItemForm({
  item,
  location,
  currency,
  onDone,
}: {
  item?: ConcessionItem;
  location: Location;
  currency: Currency;
  onDone: () => void;
}) {
  const mode = useModeStore((state) => state.mode);
  const queryClient = useQueryClient();
  const [picture, setPicture] = useState<Picture>();
  const form = useForm<MenuItemForm>({
    resolver: zodResolver(menuItemSchema),
    defaultValues: {
      name: item?.name ?? '',
      description: item?.description ?? '',
      category: item?.category ?? 'popcorn',
      price: item ? String(item.price / 100) : '',
      stockCount: '',
    },
  });
  const { errors, isSubmitting } = form.formState;
  const category = useWatch({ control: form.control, name: 'category' });

  const preview = picture?.preview;
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const savePicture = async (id: string) => {
    if (picture) await api.concessions.uploadImage(mode, id, picture.file);
    else if (picture === null && item?.imageUrl) {
      await api.concessions.removeImage(mode, id);
    }
  };

  const submit = form.handleSubmit(
    async ({ name, description, category, price, stockCount }) => {
      const input = {
        name,
        description: description || null,
        category,
        price: parsePrice(price)!,
      };
      try {
        const saved = item
          ? await api.concessions.update(mode, item.id, input)
          : await api.concessions.create(mode, {
              ...input,
              locationId: location.id,
              stockCount: parseStock(stockCount),
            });
        // The item is saved by now, so a picture that fails doesn't undo it.
        try {
          await savePicture(saved.id);
          toast.success(item ? `${name} saved` : `${name} added`);
        } catch (error) {
          toast.error(`${name} is saved, but its picture isn’t`, {
            description: errorMessage(error),
          });
        }
        await queryClient.invalidateQueries({
          queryKey: menuKey(mode, location.id),
        });
        onDone();
      } catch (error) {
        form.setError('root', { message: errorMessage(error) });
      }
    },
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <PictureField
        category={category}
        url={
          picture === undefined ? (item?.imageUrl ?? null) : (preview ?? null)
        }
        onChange={setPicture}
      />
      <Field label="Name" error={errors.name?.message}>
        <Input autoComplete="off" {...form.register('name')} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category" error={errors.category?.message}>
          <NativeSelect {...form.register('category')}>
            {CONCESSION_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {CATEGORY_NAMES[value]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={`Price, in ${currency}`} error={errors.price?.message}>
          <Input
            inputMode="decimal"
            autoComplete="off"
            {...form.register('price')}
          />
        </Field>
      </div>
      <Field
        label="Description (optional)"
        hint="Customers see this on your site."
        error={errors.description?.message}
      >
        <Textarea rows={2} {...form.register('description')} />
      </Field>
      {!item && (
        <Field
          label="In stock (optional)"
          hint="Leave it empty for things you don’t count, like popcorn."
          error={errors.stockCount?.message}
        >
          <Input
            inputMode="numeric"
            autoComplete="off"
            {...form.register('stockCount')}
          />
        </Field>
      )}
      <FormError message={errors.root?.message} />
      <div className="flex flex-wrap-reverse items-center justify-between gap-3">
        {item && <RemoveItem item={item} onRemoved={onDone} />}
        <LoadingButton
          type="submit"
          loading={isSubmitting}
          className="ml-auto max-sm:w-full"
        >
          {item ? 'Save item' : 'Add to the menu'}
        </LoadingButton>
      </div>
    </form>
  );
}

/** Adds something to a location's menu, or changes it. */
export function ItemDialog({
  trigger,
  ...props
}: {
  trigger: React.ReactElement;
  item?: ConcessionItem;
  location: Location;
  currency: Currency;
}) {
  const [open, setOpen] = useState(false);
  const { item, location } = props;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item ? item.name : 'Add to the menu'}</DialogTitle>
          <DialogDescription>
            {item
              ? `On the menu at ${location.name}.`
              : `It goes on sale at ${location.name} right away.`}
          </DialogDescription>
        </DialogHeader>
        <ItemForm {...props} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
