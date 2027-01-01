# Nimbus API

The API behind the dashboard and every cinema's website. Built with NestJS, Postgres (through Drizzle), Redis and BullMQ.

- [Run it locally](#run-it-locally)
- [Fill it with a sample cinema](#fill-it-with-a-sample-cinema)
- [Run the platform](#run-the-platform)
- [Plans and prices](#plans-and-prices)
- [How it fits together](#how-it-fits-together)
- [The tricky parts](#the-tricky-parts)
- [Deploy it](#deploy-it)
- [Tests](#tests)
- [API docs](#api-docs)

## Run it locally

Use Node 24 and Docker.

```bash
cp .env.example .env
```

Fill in these values in `.env`:

| Setting | Value |
| --- | --- |
| `NODE_ENV` | `development` |
| `PORT` | `3000` |
| `API_URL` | `http://localhost:3000` |
| `DASHBOARD_URL` | `http://localhost:3001` |
| `RATE_LIMITING_PER_SECOND`, `RATE_LIMITING_PER_MINUTE` | `20` and `300` |
| `NIMBUS_SUPER_ADMIN_EMAIL` | Your email, to sign in at `/platform` |
| `PLATFORM_MAIL_DRIVER` | `log`, which prints emails instead of sending them |
| Database and Redis passwords | Anything, but the same in each setting and URL that uses them |
| `JWT_SECRET`, `ENCRYPTION_KEY`, `TICKET_SIGNING_SECRET` | A long random value for each |

The rest can keep their placeholders until you need logo uploads, movie import or paid plans. Until the Paystack billing key is real, the API warns at startup that it couldn't sync the plans.

```bash
docker compose up -d
npm install
npm run db:migrate
npm run dev
```

The API answers on http://localhost:3000.

## Fill it with a sample cinema

```bash
npm run db:seed
```

This adds Lagoon Pictures, the cinema from the demos, in under a minute:

- Two locations and four screens, with their seat layouts
- An owner, a manager and a staff member, who all sign in with the password `lagoon-pictures`:

  | Role | Email |
  | --- | --- |
  | Owner | `ada@lagoon.example` |
  | Manager | `tunde@lagoon.example` |
  | Staff | `efua@lagoon.example` |

- Six made-up films, and a week of showtimes. The last day is still in draft.
- Counter sales, refunds and checked-in tickets
- A pair of test API keys for the storefront, shown once

Use Test mode for the box office, the scanner and the storefront. Live mode also has ten days of past sales, because reports only count live ones.

**Payments are left out.** Customers can browse the storefront, but can't book until the owner connects a Paystack test key in Settings. Nimbus then adds its webhook to that Paystack account and checks that Paystack can reach it, so on your own machine you need a tunnel, with its address as `API_URL`.

Running it again replaces the sample cinema, along with anything you added to it, and prints new keys. Other cinemas are left alone. It won't run when `NODE_ENV` is `production`.

## Run the platform

The people who run Nimbus itself sign in at `/platform` on the dashboard. That page isn't linked from anywhere, and it has nothing to do with cinema accounts: signing in to one never opens the other.

- **Super admin.** The person in `NIMBUS_SUPER_ADMIN_EMAIL`, and the only one who can invite, remove or unblock admins. To hand the role over, change the setting and restart the API. The previous super admin loses access.
- **Admins** are invited by email. An invitation lasts 24 hours, and signing in accepts it.
- **Signing in** takes a six-digit code sent by email, which lasts 10 minutes. There are no passwords, and people sign in again after six hours.
- **Three wrong codes block the email** until the super admin unblocks it. The count starts over after a sign-in, or a week after the last wrong code. Anyone can type someone else's email, so a block doesn't end a session that is already open. If the super admin gets blocked, restarting the API lifts it.

Every change is listed on the page with who made it. With `PLATFORM_MAIL_DRIVER=log`, the code is printed in the API's output.

### Manage cinemas

The Cinemas page lists everyone who has signed up, starting with those who owe a payment. Each has its plan, its status and how much of its limits it uses. Admins never see a cinema's bookings, customers or keys. These two changes are restricted to the super admin:

- **Custom limits** replace the plan's for one cinema, with a reason. They stay in place when the cinema changes plans. A limit below what the cinema already has removes nothing, but it can't add more.
- **More time to pay** is for a cinema that missed a payment. Choose a new date, up to 30 days away. If live sales had stopped, they open again, and stop on the new date if the cinema still hasn't paid. The cinema gets an email.

### Payments that need attention

Nimbus applies subscription payments by itself from the messages Paystack sends. The Payments page lists the ones it couldn't, and the tab shows how many are waiting. Only the super admin can deal with them:

- **No cinema found.** Match it to a cinema. Everything else waiting from the same customer goes with it, and so do their renewals.
- **Didn't go through.** Nimbus knows the cinema but still failed after eight tries, over about ten minutes. The page gives the reason, such as a plan that was never added. Fix that, then try again.
- **Ignore** the ones that aren't for Nimbus, or that you've dealt with in Paystack. Nobody is refunded.

Payments with no plan, from something else that uses the same Paystack account, aren't listed.

## Plans and prices

Cinemas pay for Nimbus through its own Paystack account. Prices live on the plans there, and the API copies them each time it starts, once a day, and when an admin presses "Refresh prices".

Everything else about a plan is set at `/platform`, by the super admin. Other admins can see the plans and refresh prices.

- **Paystack codes.** The database starts with four plans: Basic and Pro, monthly and annual. They can't be bought until each has its code from Paystack. Test and live mode have different codes.
- **New plans.** Create the plan in Paystack, then paste its code. Nimbus fetches the name, price and interval, and you set the limits. It stays hidden until you put it on sale.
- **Limits** can change until a cinema is on the plan. After that, the limits and the code are locked. Add a new plan, retire the old one and put the new one on sale.
- **On sale, hidden or retired.** Only plans on sale can be bought, one for each tier and interval. For Enterprise, that's one for each cinema and interval.
- **Hidden plans** keep renewing for the cinemas on them. **Retired plans** don't. A job runs every 15 minutes and, at least 15 minutes after a plan is retired, starts emailing its cinemas a link to switch. It reminds them 3 days before renewal and cancels in Paystack a day before. The plan works until its renewal date, then live sales stop. Switching starts the new plan on that date, with the same card.
- **Enterprise plans** are each for one cinema. Pick Enterprise and choose the cinema when you add the plan. Once it's on sale, it shows on that cinema's billing page and nobody else's.
- **A new price for a cinema on Enterprise.** Add a plan with the new price, hide the old one and put the new one on sale. The cinema can then switch from Billing, and the new price starts at its next renewal. To end the old price, retire the old plan instead of hiding it.
- **Annual discounts** show on the plan's card as "Save 15% when you pay yearly", taken from twelve monthly payments.

**The discount doesn't change what people pay.** Work out the new annual price, monthly price × 12 × (1 − discount), and change it on the annual plan in the Paystack dashboard. Then refresh prices and save the discount. The page says so when the two don't match. With a monthly price of ₦75,000 and 15% off, the annual price is ₦765,000.

## How it fits together

```mermaid
flowchart TB
  site["Cinema's website"] -- "/v1, API key" --> guards
  dashboard["Dashboard"] -- "/dashboard, access token" --> guards
  paystack["Paystack"] -- "/webhooks, signed" --> events

  subgraph api["Nimbus API"]
    guards["Who is this, which cinema, which mode?"]
    guards --> setup["Setup<br/>locations, screens, movies"]
    guards --> booking["Booking<br/>showtimes, seats, reservations, tickets"]
    guards --> money["Money<br/>payments, billing, reports"]
    events["Payment events<br/>stored, then queued"]
    workers["Background jobs<br/>hold expiry, payments, refunds, emails, webhooks"]
  end

  setup --> pg[("Postgres<br/>row-level security")]
  booking --> pg
  money --> pg
  money -- "payments, refunds" --> paystack
  events --> pg
  booking --> redis[("Redis<br/>queues and cache")]
  events --> redis
  redis --> workers
  workers --> pg
  workers -- "automatic refunds" --> paystack
  workers -- "email" --> mail["Cinema's own<br/>Resend or Brevo"]
  workers -- "signed webhooks" --> site
```

Each folder in `src/` is one part of the product, with its own controllers, service and DTOs. Parts that react to each other, such as a payment confirming a reservation, do it through in-process events. Anything slow or worth retrying goes on a queue.

### One booking, start to finish

```mermaid
sequenceDiagram
  participant S as Storefront
  participant N as Nimbus
  participant P as Paystack
  S->>N: Reserve seats
  N-->>S: Held for 10 minutes
  S->>N: Start checkout
  N->>P: New payment, with the cinema's key
  N-->>S: Link to pay
  Note over S,P: The customer pays on Paystack
  P->>N: Signed webhook, payment succeeded
  N->>N: Seats sold, tickets issued
  N->>S: Signed webhook, reservation confirmed
```

## The tricky parts

The bits that look simple until two people want seat F7.

### Two people, one seat

Holding a seat is a single conditional `UPDATE`: take these seats only if they are free, or their hold has run out. Postgres locks the rows, so the second request waits, looks again and finds them gone. If any seat is taken, none are claimed. There is no separate lock to leak or expire.

A test fires 50 holds at one seat and expects exactly one to win. See [`seat-inventory.service.ts`](src/showtimes/seat-inventory.service.ts).

### The money arrives after the hold runs out

A customer can finish paying after their seats were released. If the seats are still free and the showtime isn't over, the booking is confirmed anyway. If not, the payment is refunded automatically. A second payment for the same booking is refunded too. See `settlePayment` in [`reservations.service.ts`](src/reservations/reservations.service.ts).

### The last hot dog

Snacks can be added to a booking, and a cinema can keep a stock count for the ones it counts. Each sale lowers the count with a conditional update in the same transaction that holds the seats, so the last one is never sold twice and a booking gets everything or nothing. Cancelled, lapsed and refunded bookings put back what wasn't collected. Someone correcting the count sends the number they started from, and is told if a sale changed it meanwhile. See [`concession-orders.service.ts`](src/concessions/concession-orders.service.ts).

### The same message, twice

Payment providers resend webhooks, and websites retry requests that timed out. Each Paystack event is stored under a unique key before anything acts on it, so a repeat changes nothing. Storefronts can send an `Idempotency-Key`, and a retry within 24 hours gets the first answer back instead of a second reservation. See [`payment-webhooks.service.ts`](src/payments/payment-webhooks.service.ts) and [`idempotency.interceptor.ts`](src/common/interceptors/idempotency.interceptor.ts).

### A payment that can't be handled yet

Nimbus tells Paystack a message arrived as soon as it's stored, so Paystack won't send it again. If handling it fails, it's tried eight times over about ten minutes. After that, a job picks it up every 15 minutes for three days, which covers a long outage or a refund that Paystack refuses. Then Nimbus tries one last time and logs an error with the payment's reference. See `retryUnfinished` in [`payment-webhooks.service.ts`](src/payments/payment-webhooks.service.ts).

### Many cinemas, one database

A forgotten `WHERE` shouldn't show one cinema another's sales, so Postgres does the checking. Row-level security compares every tenant row with the cinema set for the current transaction, and the API connects as a role that can't bypass it. If the cinema was never set, queries on those tables return nothing. See [`db.service.ts`](src/db/db.service.ts) and [`rls-isolation.e2e-spec.ts`](test/rls-isolation.e2e-spec.ts).

### Practice that can't touch the real thing

The API key or the dashboard's switch decides between Test mode and Live mode, and the same row-level security keeps the two apart. The building is shared: locations, screens and layouts are set up once. Movies, showtimes, sales and tickets belong to one mode, so practice showtimes never take a real slot.

### Two films, one screen

A database constraint rejects showtimes that overlap on a screen, counting ads and cleaning time. It holds even when two managers save at the same moment. See [`0008_mode_scoped_catalog_rls.sql`](drizzle/0008_mode_scoped_catalog_rls.sql).

### Changing the seats after tickets are sold

Saving a layout adds a new version instead of editing the old one. Showtimes keep the version they were scheduled with, so a sold seat never moves or disappears.

### A Paystack key that stops working

Each cinema uses its own Paystack account, and its key can be changed there at any time. When Paystack refuses it, Nimbus stops taking online bookings, so nobody holds seats they can't pay for. The box office carries on. Once the key is replaced, Nimbus asks Paystack about the payments it may have missed. See [`payment-gateway.service.ts`](src/payments/payment-gateway.service.ts).

### Tickets nobody can forge

A QR code carries the ticket's id and mode with a signature, so an edited one is turned away without a database lookup. Checking in is also a conditional update, so one ticket scanned at two doors gets one person in. See [`tickets.service.ts`](src/tickets/tickets.service.ts).

## Deploy it

The [`Dockerfile`](Dockerfile) builds the API for production. On every start it creates the `nimbus_app` database user if needed, applies any new migrations, and then runs the API as that user.

It needs the settings in [`.env.example`](.env.example), except for the database ones. Give it these two instead:

| Setting | Value |
| --- | --- |
| `MIGRATION_DATABASE_URL` | The database owner's URL |
| `NIMBUS_APP_DB_PASSWORD` | A long random password for `nimbus_app` |

`API_URL` is the API's public address, and `DASHBOARD_URL` the dashboard's. Both need HTTPS and the same parent domain, or people can't stay signed in.

### On Orbit

[Orbit](https://github.com/xerdin442/orbit) builds the image and runs the databases next to it:

1. Create a project from this repository, with `backend` as the build directory and no start command.
2. Set the health check to port `3000` and path `/`.
3. Add the settings, with `NODE_ENV` as `production`. Orbit fills in `MIGRATION_DATABASE_URL` and `REDIS_URL` in the next step.
4. Attach Postgres and rename its `DATABASE_URL` variable to `MIGRATION_DATABASE_URL`. Attach Redis and keep `REDIS_URL`. Then deploy.
5. Add the API's domain.

## Tests

```bash
npm test
```

```bash
npm run test:e2e
```

The first runs the unit tests, with nothing else running. The second drives the real app over HTTP against the `nimbus_test` database that `docker compose` creates, with Paystack and the email providers faked. **It empties that database first**, so keep `TEST_DATABASE_URL` pointed at it.

## API docs

The public API is documented at [nimbus.kevwe.dev/docs](https://nimbus.kevwe.dev/docs). The docs come from the controllers and DTOs. After changing one, run `npm run docs:write` and commit the updated `dashboard/public/openapi.json`. A test fails if you forget.
