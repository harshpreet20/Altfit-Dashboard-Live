# AltFit Community Intelligence

A live analytics dashboard for AltFit, built on the AltFit Dashboard API (`GET https://www.altfit.org/api/dashboard/v1`). Next.js 16 (App Router), React 19, TypeScript, hand-built SVG charts. It has no database of its own and no client-side secrets.

## Views

| Route | What it shows |
|---|---|
| `/` Overview | 8 customizable KPI cards with sparklines, period deltas and drill-down drawers; registrations, revenue and message trends; today's counters; integration health |
| `/membership` | Account growth, sign-ups, roles, active vs inactive today, WhatsApp opt-in funnel |
| `/revenue` | Gross revenue (daily, 7d vs previous 7d, rolling 30d), transactions, average ticket, revenue per registration |
| `/events` | Games, capacity, fill, registrations, check-ins, cancellations; today's per-game and per-club drill-down with a filterable table |
| `/messages` | **Who was messaged, when, and how far each message got** (sent, delivered, read, replied, clicked, booked, failed), per-hour timing, app pushes, two-way conversation feed |
| `/engagement` | Actives, conversations, reply rate, 14-day activity heatmap, outreach funnel |
| `/communities` | Per-club comparison (from today's registrations; full module needs the API additions in docs/API-GAPS.md) |
| `/vendors` | Vendor account count and the exact data sources still required |
| `/automation` | Outreach engine: decisions, holdouts, reach, bookings, cost per booking, flow performance |
| `/integrations` | WhatsApp (AiSensy) delivery funnels, spend vs budget, webhook health, Telegram, API latency |
| `/wall` | **Ultrawide single-screen wall** (tuned for 3440×1440 and 5120×1440): KPI band on top, member rails left, trend charts centre, health and messaging right, live activity along the bottom. No scrolling, auto-refreshing. Falls back to a scrolling layout below 1600px. |

Shared features: global search (`⌘K` or `/`) across sections, metrics and today's people records; a date filter that applies to every view; click-to-filter charts; sortable, filterable, paginated tables with CSV export; PNG/SVG/CSV export for every chart; PDF export through a print stylesheet; live refresh every 30s (paused when the tab is hidden); skeleton, empty, stale and error states with recovery steps.

## Data integrity rules

- **No fabricated values.** If the API cannot answer a metric for the selected range, the card says so and explains why. Sections with missing sources list the exact AltFit tables needed (see `docs/API-GAPS.md`).
- **Date ranges match what the API can compute.** Today, 7 and 14 days come from `series_14d` (IST calendar days, with a comparison against the previous period where one fits). 30 days uses the snapshot's rolling 30-day totals (no comparison). Longer, month-to-date, year-to-date and custom ranges are shown disabled until a history endpoint exists.
- Every KPI definition, source field and basis is in `lib/metrics.ts`, shown in its tooltip and drawer, and unit-tested.

## Security model

- The API key lives only on the server (`ALTFIT_DASHBOARD_KEY`). The browser calls `/api/snapshot`, never AltFit directly.
- One upstream request per 15s per server instance, whatever the number of viewers (cache plus in-flight dedupe), against a limit of 120/min per key. On a 429 the server backs off for `Retry-After`. If a refresh fails, it serves the last good snapshot marked stale.
- Access is gated by HTTP Basic auth (`DASHBOARD_USERS`), checked in `proxy.ts` and again in the API route.
  - `admin` sees people-level data (message log, registration lists, conversation feed), and only if the key has the `people` scope.
  - `viewer` gets counts only. People fields are stripped **server-side**, never just hidden in the UI.
  - If `DASHBOARD_USERS` is unset, the dashboard is open and everyone is a viewer. Set it for any deployment reachable from the internet.
- People data arrives already masked by AltFit (first name plus initial, last 4 digits of numbers). CSV exports neutralise spreadsheet formulas.

## Setup

```bash
cp .env.example .env.local   # fill in ALTFIT_DASHBOARD_KEY and DASHBOARD_USERS
npm install
npm run dev                  # http://localhost:3000
```

Keys are created in AltFit **Admin > Channels > Dashboard API** (platform admin with 2FA). Use a `people`-scope key to enable the message log.

```bash
npm test          # unit tests: metric math, auth, permission stripping, upstream client
npm run typecheck
npm run build
```

Deploy anywhere that runs Next.js (Vercel works with no extra config). Set the env vars in the host, not in the repo.

## Layout

```
app/(dash)/*       section pages (shared shell: sidebar, filters, search, drawer)
app/wall           ultrawide wall view
app/api/snapshot   server proxy to the AltFit API
proxy.ts           Basic-auth gate
lib/metrics.ts     every metric definition and derivation (tested)
lib/upstream.ts    cached, deduped, rate-limit-aware API client
lib/auth.ts        user/role resolution, constant-time compare
components/        charts, KPI cards, tables, drawer, command palette
docs/API-GAPS.md   missing metrics, with proposed SQL for dashboard_snapshot
```

## Polling and rate limits

- The browser polls `/api/snapshot` at `refresh_seconds + 5s`, clamped to the documented 15-30s window (20s at the default 15s), only while the tab is visible.
- The server proxy caches each upstream response for `refresh_seconds` and dedupes concurrent requests, so upstream load is at most about 4 requests/minute per server instance, regardless of how many screens are open (limit: 120/min).
- 429: the proxy honours `Retry-After`, makes no upstream calls until it expires, forwards the header, and the browser delays its next poll to match. 401 surfaces a re-key message. 503 and network errors keep serving the last good snapshot, marked stale.

## People access

- People access is detected on **every** upstream response: `access.people === true` or `scope === "people"`. Nothing about scope is remembered between fetches.
- The server cache, the in-flight request and any `Retry-After` window are tied to a fingerprint of the key and URL, so changing `ALTFIT_DASHBOARD_KEY` never serves a response, or a rate-limit window, from the previous key.
- People fields read: `data.messaged_today` (the message log), `data.registrations_today`, `data.pushed_today`, `data.conversation_feed`. An empty array means nothing happened yet today; it is shown as an empty state, not as missing access.
- People rows are shown only to **admins** (`DASHBOARD_USERS` role `admin`) when the key has people access. If sign-in is off, everyone is a viewer and names are withheld, so a people key on an open URL does not expose members. Locked panels and the sidebar state which of the three causes applies (summary key, viewer role, sign-in off).

## New AltFit feeds

- **API feeds** (Integrations) lists every field in the live response, names, types and sizes only, and flags any the dashboard does not map yet. A new AltFit feed shows up there on the next refresh.
- Unrecognised fields reach **admins with a people key only**. Viewers receive known summary fields, because a new feed may list individual members (`lib/schema.ts`).
- **WhatsApp desk** (`/desk`) renders `public.dashboard_wa_conversations`: clubs with people needing a reply, call-back requests (counts for everyone, masked rows for admins), the 7-day first-contact funnel for new WhatsApp numbers, and weekend games with spots left.
- **Club invites** also shows the live invite queue (priority, ready now, held for later) and per-club WhatsApp credits (`private.club_wa_credits_view`: balance, low-balance alert, spend, pending top-ups). Ledger and top-up names are stripped for viewers.
- **Club invites** (`/invites`) renders AltFit's club WhatsApp invite tracker (`public.dashboard_wa_tracker`): per-club limits, pauses, queue and ETA, 7-day delivery health including Meta marketing-limit failures, the last 15 invite batches and their funnel (invited, sent, delivered, read, replied, signed up, booked). It is detected by shape under whatever key the API uses. Per-contact rows are stripped for viewers.
