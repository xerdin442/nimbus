import { TextLink } from '@/components/shared/text-link';
import { KEY_KINDS } from '@/lib/api-keys';
import { API_ERRORS, operation, WEBHOOKS } from '@/lib/docs';
import { requestSnippet, toJson, VERIFY_SNIPPET } from '@/lib/docs-code';
import { MAX_SEATS } from '@/lib/seat-picking';
import { CodeBlock, RequestCode } from './code';
import { Block, DocSection, InlineCode, Marked, Subheading } from './parts';
import { PickSeats } from './pick-seats';
import { Statuses } from './statuses';
import { WebhookExample } from './webhook-example';

export const GUIDES = [
  { id: 'start', label: 'Start here' },
  { id: 'keys', label: 'Keys and modes' },
  { id: 'booking', label: 'Take a booking' },
  { id: 'statuses', label: 'Reservation statuses' },
  { id: 'retries', label: 'Retry safely' },
  { id: 'webhooks', label: 'Webhooks' },
  { id: 'errors', label: 'Errors' },
  { id: 'formats', label: 'Formats and limits' },
];

const titleOf = (id: string) => GUIDES.find((guide) => guide.id === id)!.label;

const example = (id: string) => requestSnippet(operation(id).request);

function Keys() {
  return (
    <DocSection id="keys" title={titleOf('keys')}>
      <Block
        code={
          <CodeBlock
            title="Send a key with every request"
            code={'Authorization: Bearer sk_test_…'}
          />
        }
      >
        <p>
          Owners create keys in the dashboard, under{' '}
          <TextLink href="/settings/api-keys">Settings, API keys</TextLink>.
          There are two kinds.
        </p>
        <dl className="grid gap-4">
          {KEY_KINDS.map(({ type, label, hint }) => (
            <div key={type}>
              <dt className="font-semibold">
                {label}{' '}
                <InlineCode>{type === 'secret' ? 'sk_' : 'pk_'}</InlineCode>
              </dt>
              <dd className="text-muted-foreground">{hint}</dd>
            </div>
          ))}
        </dl>
        <p>
          Each kind comes in Test mode, <InlineCode>_test_</InlineCode>, and
          Live mode, <InlineCode>_live_</InlineCode>. The modes never mix: a
          test key only sees test movies, showtimes and reservations, and no
          real money moves. Build with test keys, then swap in the live ones.
        </p>
      </Block>
    </DocSection>
  );
}

function Booking() {
  const reserve = operation('createReservation').request;
  return (
    <DocSection id="booking" title={titleOf('booking')}>
      <p className="max-w-[68ch] text-lg text-muted-foreground">
        Five steps take a customer from what’s on to a ticket. The first two
        work from a web page. The rest need your server.
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-16">
        <Block
          code={
            <RequestCode
              title="A day’s showtimes"
              snippet={example('listShowtimes')}
            />
          }
        >
          <Subheading>1. Show what’s on</Subheading>
          <p>
            <TextLink href="#listLocations">List the locations</TextLink>, then
            the showtimes for the one your customer picks. Each showtime carries
            its movie, prices and how many seats are left.
          </p>
        </Block>
        <Block
          code={
            <RequestCode title="The seat map" snippet={example('getSeatMap')} />
          }
        >
          <Subheading>2. Draw the seats</Subheading>
          <p>
            Place each seat at its <InlineCode>gridRow</InlineCode> and{' '}
            <InlineCode>gridColumn</InlineCode>. Cells without a seat are
            aisles. Others are buying too, so fetch the map again every few
            seconds while it’s open.
          </p>
        </Block>
        <PickSeats request={{ ...reserve, body: reserve.body as object }}>
          <p>
            Reserve up to {MAX_SEATS} seats with the customer’s name and email.
            They’re held until <InlineCode>expiresAt</InlineCode>. If someone
            got there first you get <InlineCode>seats_unavailable</InlineCode>{' '}
            and nothing is held.
          </p>
        </PickSeats>
        <Block
          code={
            <>
              <RequestCode
                title="Start payment"
                snippet={example('startCheckout')}
              />
              <CodeBlock
                title="Answer, 200"
                code={toJson(operation('startCheckout').success.example)}
              />
            </>
          }
        >
          <Subheading>4. Send them to pay</Subheading>
          <p>
            Redirect the customer to <InlineCode>authorizationUrl</InlineCode>.
            They pay the cinema on Paystack, which sends them back to your{' '}
            <InlineCode>callbackUrl</InlineCode>.
          </p>
        </Block>
        <Block
          code={
            <RequestCode
              title="Is it paid?"
              snippet={example('getReservation')}
            />
          }
        >
          <Subheading>5. Show the tickets</Subheading>
          <p>
            Coming back doesn’t prove they paid. Fetch the reservation until
            it’s <InlineCode>confirmed</InlineCode>, usually a few seconds, or
            wait for the{' '}
            <TextLink href="#webhooks">
              <code>reservation.confirmed</code> webhook
            </TextLink>
            .
          </p>
          <p>
            There’s one ticket per seat. Put its{' '}
            <InlineCode>qrToken</InlineCode> in a QR code, or use{' '}
            <TextLink href="#getTicketQr">the image Nimbus makes</TextLink>.
          </p>
        </Block>
      </div>
    </DocSection>
  );
}

function Webhooks() {
  return (
    <DocSection id="webhooks" title={titleOf('webhooks')}>
      <Block
        code={
          <WebhookExample
            examples={WEBHOOKS.map(({ event, example }) => ({
              event,
              json: toJson(example),
            }))}
          />
        }
      >
        <p>
          Nimbus can tell your server when something happens. Add its address in
          the dashboard, under{' '}
          <TextLink href="/settings/webhooks">Settings, Webhooks</TextLink>, and
          choose the events you want.
        </p>
        <ul className="divide-y">
          {WEBHOOKS.map(({ event, when }) => (
            <li key={event} className="py-3">
              <p>
                <code className="font-semibold">{event}</code>
              </p>
              <p className="text-muted-foreground">{when}</p>
            </li>
          ))}
        </ul>
      </Block>
      <Block
        code={<CodeBlock title="Check a signature" code={VERIFY_SNIPPET} />}
      >
        <Subheading>Check it came from Nimbus</Subheading>
        <p>
          Every delivery has a <InlineCode>Nimbus-Signature</InlineCode> header:
          the time it was sent, and a signature made with the secret you got
          when you added the webhook. Check it before you trust the body.
        </p>
        <Subheading>Answer quickly</Subheading>
        <p>
          Answer with any 2xx status within 10 seconds, and do slow work
          afterwards. If you don’t, Nimbus tries up to 8 times over about 20
          minutes, waiting longer each time.
        </p>
        <p>
          The same event can arrive more than once, so make sure handling it
          twice does no harm.
        </p>
      </Block>
    </DocSection>
  );
}

function Errors() {
  return (
    <DocSection id="errors" title={titleOf('errors')}>
      <Block
        code={
          <CodeBlock
            title="Answer, 409"
            code={toJson({
              error: {
                code: 'seats_unavailable',
                message: 'One or more seats are no longer available',
                details: { seatIds: ['c1a7f0de-5b0b-4f0e-9d55-0f6c2d1b7a11'] },
              },
            })}
          />
        }
      >
        <p>
          When something goes wrong the status is 4xx or 5xx and the body has an{' '}
          <InlineCode>error</InlineCode> instead of{' '}
          <InlineCode>data</InlineCode>. Decide what to do from{' '}
          <InlineCode>code</InlineCode>. The message is for you, and its wording
          can change.
        </p>
        <p>
          Try again after a 429 or 5xx, waiting a little longer each time. The
          other errors need a different request.
        </p>
      </Block>
      <ul className="divide-y border-y">
        {API_ERRORS.map(({ code, status, meaning }) => (
          <li
            key={code}
            className="grid gap-x-8 gap-y-1 py-3.5 sm:grid-cols-[3rem_17rem_minmax(0,1fr)]"
          >
            <span className="text-muted-foreground">{status}</span>
            <code className="font-semibold">{code}</code>
            <span className="text-[0.9375rem]">
              <Marked>{meaning}</Marked>
            </span>
          </li>
        ))}
      </ul>
    </DocSection>
  );
}

const FORMATS: [string, React.ReactNode][] = [
  [
    'Money',
    <>
      Whole numbers in the currency’s lowest unit, so{' '}
      <InlineCode>400000</InlineCode> with <InlineCode>NGN</InlineCode> is
      ₦4,000.00.
    </>,
  ],
  [
    'Times',
    <>
      ISO 8601 in UTC. Show them in the location’s{' '}
      <InlineCode>timezone</InlineCode>, not the customer’s.
    </>,
  ],
  [
    'Answers',
    <>
      Everything you ask for is inside <InlineCode>data</InlineCode>. Ignore
      fields you don’t know, because new ones can appear.
    </>,
  ],
  [
    'Long lists',
    <>
      Lists that come in pages take <InlineCode>page</InlineCode> and{' '}
      <InlineCode>limit</InlineCode>, and say in <InlineCode>meta</InlineCode>{' '}
      whether there’s more.
    </>,
  ],
  [
    'Speed',
    <>
      Each live key can send 10 requests a second on Basic and 50 on Pro. Over
      that you get <InlineCode>rate_limit_exceeded</InlineCode>.
    </>,
  ],
];

export function Guides() {
  return (
    <>
      <Keys />
      <Booking />
      <DocSection id="statuses" title={titleOf('statuses')}>
        <Statuses />
        <p className="max-w-[68ch]">
          Sometimes a payment lands just after the hold ran out. If the seats
          are still free the reservation is confirmed anyway. If not, the
          customer is refunded automatically.
        </p>
      </DocSection>
      <DocSection id="retries" title={titleOf('retries')}>
        <Block
          code={
            <CodeBlock
              title="Send the same key when you retry"
              code={'Idempotency-Key: booking-1042-hold'}
            />
          }
        >
          <p>
            If a request times out, you can’t tell whether it worked. Send an{' '}
            <InlineCode>Idempotency-Key</InlineCode> when you reserve seats or
            start payment, and it’s safe to send the same request again: you get
            the first answer back instead of a second reservation.
          </p>
          <p>
            Keys last 24 hours. A request that failed doesn’t use its key up.
          </p>
        </Block>
      </DocSection>
      <Webhooks />
      <Errors />
      <DocSection id="formats" title={titleOf('formats')}>
        <dl className="grid gap-5">
          {FORMATS.map(([label, text]) => (
            <div
              key={label}
              className="grid gap-x-8 gap-y-1 sm:grid-cols-[9rem_minmax(0,60ch)]"
            >
              <dt className="font-semibold">{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </DocSection>
    </>
  );
}
