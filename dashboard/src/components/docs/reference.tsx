import { ChevronDown } from 'lucide-react';
import { API_GROUPS, type Operation } from '@/lib/docs';
import { requestSnippet, toJson } from '@/lib/docs-code';
import { CodeBlock, RequestCode } from './code';
import { Block, DocSection, Fields, InlineCode, Marked, Method } from './parts';

function Folded({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-4 font-semibold outline-none select-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden
          className="size-4 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="px-4 pb-1">{children}</div>
    </details>
  );
}

function Endpoint({ operation }: { operation: Operation }) {
  const {
    id,
    method,
    path,
    title,
    description,
    request,
    parameters,
    body,
    success,
    errors,
  } = operation;

  return (
    <article
      id={id}
      data-doc
      aria-labelledby={`${id}-title`}
      className="scroll-mt-20 border-t pt-10 first-of-type:border-0 first-of-type:pt-0"
    >
      <Block
        code={
          <>
            <RequestCode title="Request" snippet={requestSnippet(request)} />
            {success.example !== null && (
              <CodeBlock
                title={`Answer, ${success.status}`}
                code={toJson(success.example)}
              />
            )}
          </>
        }
      >
        <h3 id={`${id}-title`} className="text-2xl font-semibold">
          {title}
        </h3>
        <p className="flex flex-wrap gap-x-3 wrap-anywhere">
          <Method>{method}</Method>
          <code>{path}</code>
        </p>
        <p>
          <Marked>{description}</Marked>
        </p>
        <p className="text-muted-foreground">
          {request.keyType === 'secret'
            ? 'Needs a secret key, so call it from your server.'
            : 'Works with either key.'}
        </p>
        {parameters.length > 0 && (
          <div>
            <h4 className="font-semibold">Parameters</h4>
            <Fields fields={parameters} showOptional />
          </div>
        )}
        {body.length > 0 && (
          <div>
            <h4 className="font-semibold">Body</h4>
            <Fields fields={body} showOptional />
          </div>
        )}
        {success.fields.length > 0 && (
          <Folded title="What comes back">
            <Fields fields={success.fields} />
          </Folded>
        )}
        <Folded title="What can go wrong">
          <ul className="divide-y">
            {errors.map(({ code, status, meaning }) => (
              <li key={code} className="grid gap-1 py-3 text-[0.9375rem]">
                <p>
                  {status} <InlineCode>{code}</InlineCode>
                </p>
                <p className="text-muted-foreground">
                  <Marked>{meaning}</Marked>
                </p>
              </li>
            ))}
          </ul>
        </Folded>
      </Block>
    </article>
  );
}

export function Reference() {
  return API_GROUPS.map(({ name, description, operations }) => (
    <DocSection key={name} id={name.toLowerCase()} title={name}>
      <p className="max-w-[68ch] text-lg text-muted-foreground">
        {description}
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-14">
        {operations.map((operation) => (
          <Endpoint key={operation.id} operation={operation} />
        ))}
      </div>
    </DocSection>
  ));
}
