# Nimbus

Nimbus runs the box-office behind a cinema's website: screens and seat maps, showtimes, bookings, payments, tickets and the box office. The cinema's site talks to the API, and its team works from the dashboard.

**Try it:** [Dashboard](https://nimbus.kevwe.dev/demo) · [Storefront](https://lagoon-pictures-demo.vercel.app) · [API docs](https://nimbus.kevwe.dev/docs)

Both demos run on sample data in your browser, so there is nothing to set up or break.

```mermaid
flowchart LR
  customer([Customer]) --> site["Cinema's website<br/>demo/"]
  staff([Cinema staff]) --> dashboard["Dashboard<br/>dashboard/"]
  site -- "API keys" --> api["Nimbus API<br/>backend/"]
  dashboard -- "sign-in" --> api
  api <--> paystack["Cinema's own<br/>Paystack account"]
  api -- "signed webhooks" --> site
```

## What's in here

| Folder | What it is | Start with |
| --- | --- | --- |
| [`backend/`](backend) | The API, in NestJS with Postgres and Redis | [Run it](backend/README.md#run-it-locally), [how it fits together](backend/README.md#how-it-fits-together), [the tricky parts](backend/README.md#the-tricky-parts) |
| [`dashboard/`](dashboard) | Where a cinema's team works, in Next.js | [Dashboard README](dashboard/README.md) |
| [`demo/`](demo) | A sample storefront built on the API, in Next.js | [Storefront README](demo/README.md) |

To run all three together, start with the backend. `npm run db:seed` there [fills it with a sample cinema](backend/README.md#fill-it-with-a-sample-cinema) and prints what the other two need.
