# Working on Nimbus

`backend/` is the NestJS API. `dashboard/` is the Next.js dashboard for cinema staff.

## Commits and pull requests

- Never add Claude as a contributor in a commit message or PR. No `Co-Authored-By`, session link or
  "Generated with" line, and never commit under a Claude name or email.
- Write commit messages as `type: lowercase summary`, with no full stop. Types: `feat`, `fix`, `update`,
  `chore`, `refactor`, `test`, `docs`. Backend commits take a scope: `feat(backend): ...`. PR titles use
  the same style.
- Name the branch after the work: `feat/`, `update/`, `fix/` or `chore/`. Never `claude/...`.
- Commit in small chunks before opening the PR.
- Open one PR per slice of work, then stop for review. The owner merges, and the next slice starts when
  they ask for it.
- The owner re-signs commits and force-pushes before merging. Fetch before every push. If the branch was
  rewritten, sync to the remote version first and never overwrite it.

## Code

- Define a shared constant once and import it. Backend durations and helpers belong in
  `backend/src/common/util`.
- Never write "log(s)" style plurals. Use `pluralize()` in the backend.
- Keep comments short, and only where the code doesn't explain itself.

## Dashboard

- Use Tailwind, shadcn/ui and TanStack Query on Next.js. `frontend/` in `xerdin442/orbit` is the reference
  for how the UI is set up.
- Aim for brilliant, intuitive work that stays within the current look. Keep the existing fonts and the
  seat layout as they are.
- Animations play once and never loop. Lists, seats and chart bars appear one at a time in quick
  succession.
- When a change is asked for on web only, leave iPad and mobile as they are.
- Say "Test mode" and "Live mode". Notes about test mode appear only in test mode. Don't reword them for
  live mode.
- Give icon-only buttons a tooltip.
- Every new slice comes with mock data, so it works in the demo (`NEXT_PUBLIC_MOCK_API=true`). The demo
  makes no outside requests and never keeps secrets that people type.

## Decisions

- The refresh token is an httpOnly cookie, so the dashboard and API must share a parent domain.
- Next is the email templates phase: react-email templates in the API, with a receipt-style reservation
  confirmation like the box office print view. Agree the details with the owner before building.
- The sample storefront comes after the emails. The flipping ticket animation belongs there, not in the
  dashboard.
