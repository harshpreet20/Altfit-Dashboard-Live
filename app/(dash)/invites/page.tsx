'use client';

import { useMemo, useState } from 'react';
import { useDashboard } from '@/components/DashboardProvider';
import { Funnel, HBarList } from '@/components/charts';
import { DataTable, type Column } from '@/components/DataTable';
import { Card, Empty, PeopleLocked, Stats, StatusPill } from '@/components/ui';
import { fmt, fmtAgo, fmtDateTime, humanize } from '@/lib/format';
import type { ClubTracker, ClubTrackerBatch, ClubTrackerContact, WaCredits, WaQueueBatch } from '@/lib/types';

const sum = (rows: ClubTracker[], f: (t: ClubTracker) => number | undefined | null) => rows.reduce((a, t) => a + (Number(f(t)) || 0), 0);

function pausedNow(t: ClubTracker): string | null {
  if (t.limits?.paused_until && new Date(t.limits.paused_until).getTime() > Date.now()) return t.limits.pause_reason || 'Paused';
  if (t.platform?.marketing_paused_until) return t.platform.pause_reason || 'Marketing paused platform-wide';
  return null;
}

export default function InvitesPage() {
  const { data, snap } = useDashboard();
  const clubs = useMemo(() => data?.club_wa_tracker ?? [], [data]);
  const [pick, setPick] = useState<string | null>(null);
  if (!data) return null;
  const inv = snap?.inventory;

  const queue = data.wa_ops?.invite_queue ?? null;
  const credits = data.wa_credits ?? null;
  const trackerMissing = (
      <Card title="Club WhatsApp invites" sub="Invite batches, delivery, replies, sign-ups and bookings per club">
        <Empty title="The Dashboard API is not sending the invite tracker yet">
          AltFit&apos;s database has a club invite tracker (<code>dashboard_wa_tracker</code>: per-club sending limits, queue, 7-day delivery health and the last 15 invite batches), but the live
          API response does not include it{inv ? ` (it returned ${inv.data.length} fields; see Integrations, API feeds)` : ''}. Once AltFit adds it to <code>/api/dashboard/v1</code>, this page fills in
          automatically: it is recognised by its shape, whatever the field is called.
        </Empty>
      </Card>
  );
  if (clubs.length === 0 && !queue && !credits) return trackerMissing;

  const selected = clubs.find((c) => (c.community ?? c.community_id) === pick) ?? null;
  const health = {
    sent: sum(clubs, (t) => t.health_7d?.sent),
    delivered: sum(clubs, (t) => t.health_7d?.delivered),
    read: sum(clubs, (t) => t.health_7d?.read),
    failed: sum(clubs, (t) => t.health_7d?.failed),
    meta: sum(clubs, (t) => t.health_7d?.meta_limited),
    optedOut: sum(clubs, (t) => t.health_7d?.opted_out),
    spend: sum(clubs, (t) => t.health_7d?.spend),
  };
  const batches = clubs.flatMap((c) => (c.batches ?? []).map((b) => ({ ...b, club: c.community ?? '–' })));
  const funnel = (rows: ClubTrackerBatch[]) => [
    { id: 'total', label: 'Invited', value: rows.reduce((a, b) => a + (b.total || 0), 0) },
    { id: 'sent', label: 'WhatsApp sent', value: rows.reduce((a, b) => a + (b.whatsapp_sent || 0), 0) },
    { id: 'delivered', label: 'Delivered', value: rows.reduce((a, b) => a + (b.delivered || 0), 0) },
    { id: 'read', label: 'Read', value: rows.reduce((a, b) => a + (b.read || 0), 0) },
    { id: 'replied', label: 'Replied', value: rows.reduce((a, b) => a + (b.replied || 0), 0) },
    { id: 'signed_up', label: 'Signed up', value: rows.reduce((a, b) => a + (b.signed_up || 0), 0) },
    { id: 'booked', label: 'Booked', value: rows.reduce((a, b) => a + (b.booked || 0), 0) },
  ];

  const clubCols: Column<ClubTracker>[] = [
    { key: 'club', header: 'Club', value: (t) => t.community ?? '–', render: (t) => <b>{t.community ?? '–'}</b> },
    {
      key: 'status', header: 'Status', value: (t) => pausedNow(t) ?? t.limits?.whatsapp ?? 'none',
      render: (t) => {
        const p = pausedNow(t);
        return p ? <StatusPill status="warning" label={`Paused: ${p}`} /> : t.limits?.whatsapp === 'approved' ? <StatusPill status="good" label="Sending" /> : <StatusPill status="unknown" label={humanize(t.limits?.whatsapp ?? 'none')} />;
      },
    },
    { key: 'sent_today', header: 'Invites today', numeric: true, value: (t) => t.today?.invites_sent ?? null, render: (t) => `${fmt(t.today?.invites_sent)} / ${fmt(t.limits?.daily_invites)}` },
    { key: 'queued', header: 'Queued', numeric: true, value: (t) => t.today?.queued ?? null },
    { key: 'eta', header: 'Queue clears in', numeric: true, value: (t) => t.eta_days ?? null, render: (t) => (t.eta_days == null ? '–' : `${t.eta_days} day${t.eta_days === 1 ? '' : 's'}`) },
    { key: 'spend', header: 'Spend today', numeric: true, value: (t) => t.today?.spend_rupees ?? null, render: (t) => `${fmt(t.today?.spend_rupees, 'inr2')} / ${fmt(t.limits?.daily_budget_rupees, 'inr')}` },
    { key: 'sent7', header: 'Sent 7d', numeric: true, value: (t) => t.health_7d?.sent ?? null },
    { key: 'deliv', header: 'Delivered', numeric: true, value: (t) => (t.health_7d?.sent ? t.health_7d.delivered / t.health_7d.sent : null), render: (t) => fmt(t.health_7d?.sent ? t.health_7d.delivered / t.health_7d.sent : null, 'pct') },
    { key: 'failed', header: 'Failed 7d', numeric: true, value: (t) => t.health_7d?.failed ?? null },
    { key: 'meta', header: 'Meta-limited', numeric: true, value: (t) => t.health_7d?.meta_limited ?? null },
  ];

  const batchCols: Column<ClubTrackerBatch & { club: string }>[] = [
    { key: 'created', header: 'Created', value: (b) => b.created_at, render: (b) => fmtDateTime(b.created_at) },
    { key: 'club', header: 'Club', value: (b) => b.club, facet: true },
    { key: 'source', header: 'Source', value: (b) => b.file_name || humanize(b.source ?? '–') },
    { key: 'game', header: 'For game', value: (b) => b.game ?? '–' },
    { key: 'approval', header: 'Approval', value: (b) => humanize(b.approval ?? '–'), facet: true },
    { key: 'total', header: 'Invited', numeric: true, value: (b) => b.total },
    { key: 'waiting', header: 'Waiting', numeric: true, value: (b) => b.waiting },
    { key: 'sent', header: 'Sent', numeric: true, value: (b) => b.whatsapp_sent },
    { key: 'push', header: 'App push', numeric: true, value: (b) => b.app_push },
    { key: 'read', header: 'Read', numeric: true, value: (b) => b.read },
    { key: 'failed', header: 'Failed', numeric: true, value: (b) => b.failed },
    { key: 'replied', header: 'Replied', numeric: true, value: (b) => b.replied },
    { key: 'signed', header: 'Signed up', numeric: true, value: (b) => b.signed_up },
    { key: 'booked', header: 'Booked', numeric: true, value: (b) => b.booked },
  ];

  const contacts = selected?.contacts ?? null;
  const contactCols: Column<ClubTrackerContact>[] = [
    { key: 'ord', header: '#', numeric: true, value: (c) => c.ord },
    { key: 'name', header: 'Name', value: (c) => c.name },
    { key: 'phone', header: 'Number', value: (c) => c.phone },
    { key: 'kind', header: 'Type', value: (c) => humanize(c.kind), facet: true },
    { key: 'status', header: 'Queue', value: (c) => humanize(c.queue_status), facet: true },
    { key: 'sent', header: 'Sent', value: (c) => c.sent_at, render: (c) => (c.sent_at ? fmtDateTime(c.sent_at) : '–') },
    { key: 'delivery', header: 'Delivery', value: (c) => humanize((c.delivery_status ?? '–').toLowerCase()), facet: true },
    { key: 'outcome', header: 'Outcome', value: (c) => (c.booked ? 'Booked' : c.signed_up ? 'Signed up' : c.replied ? 'Replied' : '–'), facet: true },
    { key: 'problem', header: 'Problem', value: (c) => c.problem ?? '' },
  ];

  return (
    <>
      {clubs.length === 0 && (<>{credits && <CreditsSection rows={credits} />}{queue && <QueueSection rows={queue} />}</>)}
      {clubs.length === 0 ? trackerMissing : (<>
      <Stats
        items={[
          { label: 'Clubs on WhatsApp', value: clubs.length, note: `${clubs.filter((c) => pausedNow(c)).length} paused` },
          { label: 'Invites sent today', value: sum(clubs, (t) => t.today?.invites_sent) },
          { label: 'Waiting in queue', value: sum(clubs, (t) => t.today?.queued), note: `${fmt(sum(clubs, (t) => t.today?.sending))} sending now` },
          { label: 'Spend today', value: sum(clubs, (t) => t.today?.spend_rupees), unit: 'inr2' },
          { label: 'Delivered, 7 days', value: health.sent ? health.delivered / health.sent : null, unit: 'pct', note: `${fmt(health.delivered)} of ${fmt(health.sent)} sent` },
          { label: 'Failed, 7 days', value: health.failed, note: `${fmt(health.meta)} hit Meta's marketing limit`, info: "Meta blocks marketing messages to people who recently received many ('healthy ecosystem' error). Those are retried later, not lost." },
          { label: 'Opted out, 7 days', value: health.optedOut },
          { label: 'Spend, 7 days', value: health.spend, unit: 'inr2' },
        ]}
      />

      <div className="grid grid-21">
        <DataTable title="Clubs" rows={clubs} columns={clubCols} pageSize={12} initialSort={{ key: 'queued', dir: 'desc' }} onRowClick={(t) => setPick(t.community ?? t.community_id ?? null)} rowLabel={(t) => `Open ${t.community ?? 'club'} invite detail`} />
        <Card title="Invite funnel" sub="Last 15 batches per club, all clubs" info="Signed up: an invited contact who was not a member created an AltFit account with the same phone number afterwards.">
          <Funnel steps={funnel(batches)} ariaLabel="Invite funnel across clubs" />
        </Card>
      </div>

      {credits && <CreditsSection rows={credits} />}
      {queue && <QueueSection rows={queue} />}

      <div className="grid grid-2">
        <Card title="Why invites failed" sub="Rolling 7 days, all clubs">
          <HBarList
            ariaLabel="Failure reasons"
            items={[
              { label: "Meta's marketing limit", value: health.meta },
              { label: 'Other failures', value: Math.max(0, health.failed - health.meta) },
              { label: 'Held back (limits or budget)', value: sum(clubs, (t) => t.health_7d?.held_back) },
              { label: 'Opted out after invite', value: health.optedOut },
            ]}
          />
        </Card>
        <Card title="Sending rules" sub="Per club, from AltFit settings">
          <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
            Invites go out {clubs[0]?.limits?.hours ?? '10 AM to 8 PM IST'}, at most {fmt(clubs[0]?.limits?.per_hour)} per hour per club
            {clubs[0]?.platform?.send_mode ? `; platform send mode: ${humanize(clubs[0].platform.send_mode)}` : ''}. Daily invite caps and budgets differ per club and are shown in the table.
          </p>
        </Card>
      </div>

      <DataTable title="Invite batches" rows={batches} columns={batchCols} pageSize={10} initialSort={{ key: 'created', dir: 'desc' }} emptyTitle="No invite batches in the last 60 days" />

      {selected && (
        <Card title={`${selected.community ?? 'Club'}: latest batch contacts`} sub={selected.generated_at ? `Tracker generated ${fmtAgo(selected.generated_at)}` : undefined} actions={<button type="button" className="btn btn-ghost btn-sm" onClick={() => setPick(null)}>Close</button>}>
          {contacts === null || contacts === undefined ? (
            snap?.peopleVisible ? (
              <Empty title="Per-contact rows are not in this feed">The all-clubs tracker omits contacts; AltFit returns them only when one club is requested.</Empty>
            ) : (
              <PeopleLocked what="The contact list" />
            )
          ) : (
            <Funnel steps={funnel(selected.batches ?? [])} ariaLabel="Club invite funnel" />
          )}
          {contacts && contacts.length > 0 && <DataTable title="Contacts" rows={contacts} columns={contactCols} pageSize={15} />}
        </Card>
      )}
      </>)}
    </>
  );
}

/** Live invite queue across clubs (dashboard_wa_conversations.invite_queue): what is sending now and what is held for later. */
function QueueSection({ rows }: { rows: WaQueueBatch[] }) {
  const cols: Column<WaQueueBatch>[] = [
    { key: 'priority', header: 'Priority', numeric: true, value: (b) => b.priority },
    { key: 'club', header: 'Club', value: (b) => b.club, facet: true },
    { key: 'source', header: 'Source', value: (b) => b.file_name || humanize(b.source ?? '–') },
    { key: 'approval', header: 'Approval', value: (b) => humanize(b.approval ?? '–'), facet: true },
    { key: 'created', header: 'Created', value: (b) => b.created_at, render: (b) => fmtDateTime(b.created_at) },
    { key: 'total', header: 'Total', numeric: true, value: (b) => b.total },
    { key: 'now', header: 'Waiting now', numeric: true, value: (b) => b.waiting_now, render: (b) => <b>{fmt(b.waiting_now)}</b> },
    { key: 'later', header: 'Held for later', numeric: true, value: (b) => b.held_for_later, render: (b) => (b.held_for_later ? <span title={b.next_send_after ? `Next at ${fmtDateTime(b.next_send_after)}` : undefined}>{fmt(b.held_for_later)}{b.next_send_after ? ` · ${fmtDateTime(b.next_send_after)}` : ''}</span> : '0') },
    { key: 'today', header: 'Sent today', numeric: true, value: (b) => b.sent_today },
    { key: 'sent', header: 'WhatsApp sent', numeric: true, value: (b) => b.whatsapp_sent },
    { key: 'push', header: 'App push', numeric: true, value: (b) => b.app_push },
    { key: 'declined', header: 'Declined', numeric: true, value: (b) => b.declined },
    { key: 'booked', header: 'Booked', numeric: true, value: (b) => b.booked },
  ];
  const waiting = rows.reduce((a, b) => a + (b.waiting_now || 0), 0);
  const later = rows.reduce((a, b) => a + (b.held_for_later || 0), 0);
  return (
    <>
      <div className="section-head"><h2>Invite queue</h2><p>{fmt(waiting)} ready to send · {fmt(later)} held for later · batches with queued invites or created in 14 days, highest priority first</p></div>
      <DataTable title="Invite queue" rows={rows} columns={cols} pageSize={10} initialSort={{ key: 'priority', dir: 'desc' }} emptyTitle="Nothing queued" emptyText="No batch has queued invites or was created in the last 14 days." />
    </>
  );
}

/** Per-club WhatsApp credits (club_wa_credits_view): balance, spend and top-up requests. */
function CreditsSection({ rows }: { rows: WaCredits[] }) {
  const cols: Column<WaCredits>[] = [
    { key: 'club', header: 'Club', value: (c) => c.community ?? '–', render: (c) => <b>{c.community ?? '–'}</b> },
    {
      key: 'state', header: 'Credits', value: (c) => (!c.credits_on ? 'off' : c.low ? 'low' : 'ok'), facet: true,
      render: (c) => (!c.credits_on ? <StatusPill status="unknown" label="Not on credits" /> : c.low ? <StatusPill status="critical" label="Low balance" /> : <StatusPill status="good" label="OK" />),
    },
    { key: 'balance', header: 'Balance', numeric: true, value: (c) => c.balance, render: (c) => <b>{fmt(c.balance, 'inr2')}</b> },
    { key: 'low_at', header: 'Low alert at', numeric: true, value: (c) => c.low_credit_at, render: (c) => fmt(c.low_credit_at, 'inr') },
    { key: 'today', header: 'Spent today', numeric: true, value: (c) => c.spent_today, render: (c) => `${fmt(c.spent_today, 'inr2')} / ${fmt(c.limits?.day_budget, 'inr')}` },
    { key: '7d', header: 'Spent 7d', numeric: true, value: (c) => c.spent_7d, render: (c) => fmt(c.spent_7d, 'inr2') },
    { key: 'granted', header: 'Granted', numeric: true, value: (c) => c.granted, render: (c) => fmt(c.granted, 'inr') },
    { key: 'held', header: 'Held back 7d', numeric: true, value: (c) => c.held_back_7d ?? null },
    { key: 'pending', header: 'Top-ups pending', numeric: true, value: (c) => (c.requests ?? []).filter((r) => r.status === 'pending').length },
    { key: 'paused', header: 'Paused', value: (c) => (c.limits?.owner_paused ? 'By owner' : c.limits?.paused_until && new Date(c.limits.paused_until).getTime() > Date.now() ? c.limits.pause_reason || 'Yes' : '–') },
  ];
  const low = rows.filter((c) => c.credits_on && c.low);
  return (
    <>
      <div className="section-head"><h2>WhatsApp credits</h2><p>Per-club prepaid balance for invites{low.length ? `. ${low.length} club${low.length === 1 ? '' : 's'} below the low-balance alert` : ''}</p></div>
      <DataTable title="Club credits" rows={rows} columns={cols} pageSize={10} initialSort={{ key: 'balance', dir: 'asc' }} />
    </>
  );
}
