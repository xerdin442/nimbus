import type { Field } from '@/lib/docs';
import { cn } from '@/lib/utils';

export function InlineCode({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded-sm bg-secondary px-1.5 py-0.5 text-[0.875em] wrap-anywhere">
      {children}
    </code>
  );
}

/** Text from the OpenAPI document, where backticks mark code. */
export function Marked({ children }: { children: string }) {
  return children
    .split('`')
    .map((part, index) =>
      index % 2 ? <InlineCode key={index}>{part}</InlineCode> : part,
    );
}

/** Words on the left and the code they're about on the right, where there's room. */
export function Block({
  code,
  children,
}: {
  code?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 gap-y-6',
        code && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]',
      )}
    >
      <div className="grid max-w-[68ch] grid-cols-[minmax(0,1fr)] gap-4">
        {children}
      </div>
      {code && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:sticky lg:top-24">
          {code}
        </div>
      )}
    </div>
  );
}

export function DocSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      data-doc
      aria-labelledby={`${id}-title`}
      className="grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-8 border-t py-14 sm:py-20"
    >
      <h2 id={`${id}-title`} className="type-heading text-3xl sm:text-4xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Subheading({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xl font-semibold">{children}</h3>;
}

export function Method({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <code
      className={cn(
        'font-semibold',
        children === 'GET' ? 'text-(--seat-wheelchair)' : 'text-tungsten',
        className,
      )}
    >
      {children}
    </code>
  );
}

/** What goes in or comes out, one to a line, with nested parts set in. */
export function Fields({
  fields,
  showOptional,
}: {
  fields: Field[];
  /** For things people send. */
  showOptional?: boolean;
}) {
  return (
    <ul className="divide-y">
      {fields.map(
        ({ name, type, description, isRequired, options, fields }) => (
          <li key={name} className="grid grid-cols-[minmax(0,1fr)] gap-1 py-3">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <code className="text-[0.9375rem] font-semibold">{name}</code>
              <span className="text-sm text-muted-foreground">
                {type}
                {showOptional && !isRequired && ', optional'}
              </span>
            </p>
            {description && (
              <p className="text-[0.9375rem] text-muted-foreground">
                <Marked>{description}</Marked>
              </p>
            )}
            {options && (
              <p className="text-sm text-muted-foreground">
                One of{' '}
                {options.map((option, index) => (
                  <span key={option}>
                    {index > 0 && ', '}
                    <code>{option}</code>
                  </span>
                ))}
              </p>
            )}
            {fields.length > 0 && (
              <div className="border-l border-input pl-4">
                <Fields fields={fields} showOptional={showOptional} />
              </div>
            )}
          </li>
        ),
      )}
    </ul>
  );
}
