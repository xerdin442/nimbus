import { CopyValue } from '@/components/shared/copy-value';
import { Link } from '@/components/shared/link';
import { TextLink } from '@/components/shared/text-link';
import { Wordmark } from '@/components/shared/wordmark';
import { API_GROUPS, operation } from '@/lib/docs';
import { DOCS_API_URL, requestSnippet, toJson } from '@/lib/docs-code';
import { CodeBlock, RequestCode } from './code';
import { type ContentsGroup, ContentsList, ContentsMenu } from './contents';
import { GUIDES, Guides } from './guides';
import { Block } from './parts';
import { Reference } from './reference';

const STOREFRONT_URL = 'https://lagoon-pictures-demo.vercel.app';
const STOREFRONT_CODE_URL =
  'https://github.com/xerdin442/nimbus/tree/main/demo';

const CONTENTS: ContentsGroup[] = [
  { label: 'Guides', items: GUIDES },
  ...API_GROUPS.map(({ name, operations }) => ({
    label: name,
    items: operations.map(({ id, title, method }) => ({
      id,
      label: title,
      method,
    })),
  })),
];

export function Docs() {
  const first = operation('listLocations');
  return (
    <>
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-x-5 px-4 sm:px-8">
          <Link
            href="/docs"
            aria-label="Nimbus API docs"
            className="flex items-baseline gap-2.5 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Wordmark />
            <span className="font-semibold max-sm:hidden">API docs</span>
          </Link>
          <div className="ml-auto flex items-center gap-5">
            <ContentsMenu groups={CONTENTS} />
            <TextLink href="/" className="text-sm max-md:hidden">
              Dashboard
            </TextLink>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-[90rem] grid-cols-[minmax(0,1fr)] gap-x-12 px-4 sm:px-8 xl:grid-cols-[14rem_minmax(0,1fr)]">
        <ContentsList groups={CONTENTS} />
        <main className="min-w-0">
          <section
            id="start"
            data-doc
            className="scroll-mt-20 py-12 sm:py-16"
            aria-labelledby="start-title"
          >
            <Block
              code={
                <>
                  <RequestCode
                    title="Your first request"
                    snippet={requestSnippet(first.request)}
                  />
                  <CodeBlock
                    title={`Answer, ${first.success.status}`}
                    code={toJson(first.success.example)}
                  />
                </>
              }
            >
              <h1
                id="start-title"
                className="unsqueeze type-heading pb-2 text-4xl sm:text-6xl"
              >
                Your website is the box office
              </h1>
              <p className="text-lg">
                Nimbus keeps your showtimes, seats and prices. Your website asks
                this API what’s on, holds the seats your customer picks, and
                sends them to Paystack to pay.
              </p>
              <p>
                To see it working, open the{' '}
                <TextLink href={STOREFRONT_URL}>sample storefront</TextLink> or{' '}
                <TextLink href={STOREFRONT_CODE_URL}>read its code</TextLink>.
                For your own tools, there’s an{' '}
                <TextLink href="/openapi.json" prefetch={false}>
                  OpenAPI file
                </TextLink>
                .
              </p>
              <div className="grid gap-1.5 pt-2">
                <p className="font-semibold">Every address starts with</p>
                <CopyValue value={DOCS_API_URL} label="the API’s address" />
              </div>
            </Block>
          </section>
          <Guides />
          <Reference />
        </main>
      </div>
    </>
  );
}
