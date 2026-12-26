# Sample storefront

The site of a made-up cinema, Lagoon Pictures, that sells its tickets through the Nimbus API. Use it to see what customers get, or as a starting point for a real one. Built with Next.js, Tailwind CSS, shadcn/ui and TanStack Query.

## Run it with sample data

Use Node 24. This needs no API and no payment provider.

```bash
npm install
NEXT_PUBLIC_MOCK_API=true npm run dev
```

The storefront opens on http://localhost:3002. Bookings stay in the visitor's browser, and the payment step is skipped. The setting is read when the app is built, and a build without it contains none of the sample data.

## Run it with Nimbus

1. Start the API in `backend/`.
2. In the dashboard, connect Paystack, publish a showtime, and create a publishable and a secret API key in Test mode.
3. Copy `.env.example` to `.env.local` and fill in both keys.
4. Run `npm run dev`.

To skip most of step 2, [seed the API](../backend/README.md#fill-it-with-a-sample-cinema). It adds showtimes and prints both keys, but you still connect Paystack yourself.

## How it works

- **Keys:** the browser only calls the storefront's own `/api`, which checks each request and passes it on to Nimbus. Both keys stay on the server.
- **Booking:** seats are held from the moment the customer presses Pay. They then pay on Paystack and come back to `/bookings/:id`, which waits for Nimbus to confirm the payment before it shows the tickets.
- **Not paid yet:** the same page shows how long the seats are still held, and offers another go at paying.
- **Booking links:** anyone with a booking's link can open its tickets, so treat the link like the ticket.

When you add an endpoint to `src/lib/api-client.ts`, add it to `src/app/api/[...path]/route.ts` and `src/mocks/server.ts` too.

Movie titles, posters and other assets are the property of their respective studios and are used solely for illustration purposes.
