# Dashboard API gap analysis

The dashboard renders only what `GET /api/dashboard/v1` returns. Anything the API does not expose is shown as "Not yet measurable" with its source, never estimated. This file lists those gaps in priority order with the SQL that would close them. All proposals are **additive** keys inside `dashboard_snapshot(p_people)`, so existing consumers keep working, and the dashboard picks each one up once its UI is wired.

Source tables and columns below were checked against the live schema on 2026-12-08.

## Priority 1: cheap, high value (one query each)

| Metric | Proposed key | Source |
|---|---|---|
| WAU, MAU, DAU/MAU | `platform.active_7d`, `platform.active_30d` | `profiles.last_active_at` |
| Revenue split: games vs dues | `revenue.<window>.games`, `revenue.<window>.dues` | already the two halves of the existing UNION |
| Refunds, net revenue | `revenue.<window>.refunds` | `community_event_refunds (amount, status, processed_at)` |
| Payment failures | `revenue.<window>.failed` | `community_event_payments.status <> 'paid'` |
| Revenue by method/provider | `revenue.by_provider_30d` | `community_event_payments.provider` |

```sql
-- inside the 'platform' object
'active_7d',  (select count(*) from profiles where last_active_at > v_now - interval '7 days'),
'active_30d', (select count(*) from profiles where last_active_at > v_now - interval '30 days'),

-- new top-level key
'revenue_detail_30d', (select jsonb_build_object(
  'games',   coalesce((select sum(amount) from community_event_payments  where status = 'paid' and paid_at >= v_now - interval '30 days'), 0),
  'dues',    coalesce((select sum(amount) from community_ledger_payments where status = 'paid' and paid_at >= v_now - interval '30 days'), 0),
  'refunds', coalesce((select sum(amount) from community_event_refunds   where status in ('processed','succeeded') and processed_at >= v_now - interval '30 days'), 0),
  'failed_payments', (select count(*) from community_event_payments where status not in ('paid','created') and created_at >= v_now - interval '30 days'),
  'by_provider', (select coalesce(jsonb_object_agg(coalesce(provider,'unknown'), amt), '{}')
                  from (select provider, sum(amount) amt from community_event_payments
                        where status = 'paid' and paid_at >= v_now - interval '30 days' group by 1) x)
)),
```

Check the refund `status` values in use before shipping. They are not documented in the schema.

## Priority 2: the community leaderboard

Today the API has no per-community figures, so the Communities page groups only today's people-scope registrations. A `by_community_30d` array makes the full comparison module possible (members, active members, games, fill, revenue, growth):

```sql
'by_community_30d', (select coalesce(jsonb_agg(c order by (c->>'revenue')::numeric desc), '[]') from (
  select jsonb_build_object(
    'id', cm.id, 'name', cm.name,
    'members', (select count(*) from community_memberships m where m.community_id = cm.id and m.status = 'active'),
    'active_7d', (select count(*) from community_memberships m join profiles p on p.id = m.member_id
                  where m.community_id = cm.id and m.status = 'active' and p.last_active_at > v_now - interval '7 days'),
    'joined_30d', (select count(*) from community_memberships m where m.community_id = cm.id and m.joined_at >= v_now - interval '30 days'),
    'games_30d', (select count(*) from community_bookings b where b.community_id = cm.id and b.deleted_at is null
                  and b.status <> 'cancelled' and b.scheduled_at >= v_now - interval '30 days' and b.scheduled_at < v_now),
    'capacity_30d', (select coalesce(sum(capacity), 0) from community_bookings b where b.community_id = cm.id and b.deleted_at is null
                  and b.status <> 'cancelled' and b.scheduled_at >= v_now - interval '30 days' and b.scheduled_at < v_now),
    'registrations_30d', (select count(*) from community_booking_attendees a join community_bookings b on b.id = a.booking_id
                  where b.community_id = cm.id and a.status <> 'cancelled' and a.added_at >= v_now - interval '30 days'),
    'revenue', coalesce((select sum(amount) from community_event_payments  where community_id = cm.id and status = 'paid' and paid_at >= v_now - interval '30 days'), 0)
             + coalesce((select sum(amount) from community_ledger_payments where community_id = cm.id and status = 'paid' and paid_at >= v_now - interval '30 days'), 0)
  ) c
  from communities cm where cm.status = 'active') x),
```

With only a handful of clubs this costs little. Past roughly 200 communities, rewrite it as grouped CTEs and add indexes on `(community_id, paid_at)` for both payment tables.

## Priority 3: vendors and rewards

```sql
'vendors', (select jsonb_build_object(
  'total', (select count(*) from vendors),
  'active', (select count(*) from vendors where status = 'active'),
  'purchases_30d', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(amount),0),
                     'commission', coalesce(sum(community_commission_amount),0))
                    from purchases where created_at >= (v_now - interval '30 days') at time zone 'UTC'),
  'redemptions_30d', (select jsonb_build_object('count', count(*), 'points', coalesce(sum(points_used),0),
                       'discount', coalesce(sum(discount_applied),0))
                      from redemptions where created_at >= (v_now - interval '30 days') at time zone 'UTC'),
  'scans_30d', (select coalesce(jsonb_object_agg(outcome, n), '{}') from
                (select coalesce(outcome,'unknown') outcome, count(*) n from member_scan_log
                 where created_at >= v_now - interval '30 days' group by 1) s),
  'top_30d', (select coalesce(jsonb_agg(t), '[]') from (
                select v.shop_name as name, v.category, count(*) purchases, sum(p.amount) amount
                from purchases p join vendors v on v.id = p.vendor_id
                where p.created_at >= (v_now - interval '30 days') at time zone 'UTC'
                group by 1, 2 order by 4 desc limit 10) t)
)),
```

`purchases.created_at` and `redemptions.created_at` are `timestamp without time zone`, which is why the comparisons convert to UTC, matching how `profiles.created_at` is already handled.

## Priority 4: history beyond 14 days

Ranges like 90 days, this month, this year and custom ranges need either:

1. a `series_90d` built the same way as `series_14d` (with an index on each table's date column this stays cheap at AltFit's volume), or
2. a nightly `dashboard_daily` table, written by a scheduled job from the same expressions, that the API reads for any range.

Option 2 also makes retention cohorts, new-vs-returning members and true historical DAU possible, because `profiles.last_active_at` only stores the most recent visit. **Cohort and churn analytics cannot be computed after the fact without a daily activity record**, so the sooner one is written, the sooner that history starts.

## Not measurable without new instrumentation

| Requested | Why |
|---|---|
| Agent executions, run time, failures | AltFit has no agent runtime. The automation is the outreach engine, and its runs are not logged with duration or failure state. `vendor_agents` is vendor staff access. |
| Integration uptime % | Needs an external probe or a stored health-check history. |
| AiSensy wallet balance | AiSensy publishes no balance API that AltFit can call. |
| Member engagement score | Needs an agreed formula. `community_rank_snapshot` already ranks clubs and could be exposed instead. |
| API usage | `api_rate_events` exists but is not exposed. |
