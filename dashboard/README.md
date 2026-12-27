# Nimbus dashboard

Where cinema teams set up and run their organization. Built with Next.js, Tailwind CSS, shadcn/ui and TanStack Query.

## Run it locally

Use Node 24, and start the API in `backend/` first with `DASHBOARD_URL=http://localhost:3001`.

```bash
cp .env.example .env.local
npm install
npm run dev
```

The dashboard opens on http://localhost:3001. To start with a sample cinema instead of an empty one, [seed the API](../backend/README.md#fill-it-with-a-sample-cinema) and sign in as one of its team.

## Run the demo

To try the dashboard without the API, set `NEXT_PUBLIC_MOCK_API=true` before `npm run dev` or `npm run build`. It answers every request from sample data in `src/mocks/`, and changes stay in the visitor's browser. The setting is read when the app is built, and a build without it contains none of the sample data.

When you add an endpoint to `src/lib/api.ts`, add it to `src/mocks/server.ts` too.

## How it works

- **Signing in:** the access token stays in memory. The refresh token is an httpOnly cookie, so in production the dashboard and API must share a parent domain.
- **Test mode and Live mode:** the house lights show the mode. Dark is Live mode and light is Test mode. Calls to routes that keep the two apart pass `mode` explicitly, and their query keys include it.
- **Platform:** `/platform` is for the people who run Nimbus, with its own sign-in, cookie and API client (`src/lib/platform-api.ts`). Cinema pages never link to it. See [Run the platform](../backend/README.md#run-the-platform).
- **API docs:** `/docs` is public and needs no sign-in. It is built from `public/openapi.json`, which `npm run docs:write` in `backend/` generates from the API's own code. Don't edit that file by hand.
