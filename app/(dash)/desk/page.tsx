'use client';

import { useDashboard } from '@/components/DashboardProvider';
import { Funnel, HBarList } from '@/components/charts';
import { DataTable, type Column } from '@/components/DataTable';
import { Card, Empty, PeopleLocked, Stats, StatusPill } from '@/components/ui';
import { fmt, fmtAgo, fmtDateTime, humanize } from '@/lib/format';
import type { WaCallbackRow, WaVenueSlot } from '@/lib/types';

export default function DeskPage() {
  const { data, snap } = useDashboard();
  if (!data) return null;
  const o = data.wa_ops;

  if (!o) {
    return (
      <Card title="WhatsApp desk" sub="Clubs needing replies, call-back requests, first-time WhatsApp numbers and weekend games">
        <Empty title="The Dashboard API is not sending the WhatsApp desk feed yet">
          AltFit&apos;s database has this feed (<code>dashboard_wa_conversations</code>), but the live API response does not include it. Once AltFit adds it to <code>/api/dashboard/v1</code>, this page
          fills in automatically. See Integrations, API feeds, for what the API currently returns.
        </Empty>
      </Card>
    );
  }

  const cb = o.callbacks;
  const b = o.browse_first_7d;
  const att = [...(o.attention_by_club ?? [])].sort((x, y) => y.needs_attention - x.needs_attention || y.people - x.people);
  const slots = o.weekend_venue ?? [];

  const cbCols: Column<WaCallbackRow>[] = [
    { key: 'at', header: 'Asked', value: (r) => r.at, render: (r) => <span title={fmtDateTime(r.at)}>{fmtAgo(r.at)}</span> },
    { key: 'name', header: 'Name', value: (r) => r.name ?? 'Unknown' },
    { key: 'phone', header: 'Number', value: (r) => (r.phone ? `…${r.phone}` : '–') },
    { key: 'status', header: 'Status', value: (r) => r.status, facet: true, render: (r) => <StatusPill status={r.status === 'new' ? 'warning' : r.status === 'called' ? 'good' : 'unknown'} label={r.status === 'new' ? 'Waiting for a call' : humanize(r.status)} /> },
    { key: 'club', header: 'Club', value: (r) => r.club ?? '–', facet: true },
    { key: 'game', header: 'About game', value: (r) => r.game ?? '–', render: (r) => (r.game ? `${r.game}${r.game_at ? ` · ${fmtDateTime(r.game_at)}` : ''}` : '–') },
    { key: 'source', header: 'From', value: (r) => humanize(r.source ?? '–'), facet: true },
    { key: 'member', header: 'On AltFit', value: (r) => (r.on_altfit ? 'Member' : 'Not yet'), facet: true },
  ];

  const slotCols: Column<WaVenueSlot>[] = [
    { key: 'at', header: 'When', value: (s) => s.at, render: (s) => fmtDateTime(s.at) },
    { key: 'title', header: 'Game', value: (s) => s.title ?? '–' },
    { key: 'club', header: 'Club', value: (s) => s.club ?? '–', facet: true },
    { key: 'location', header: 'Venue', value: (s) => s.location ?? '–' },
    { key: 'taken', header: 'Taken', numeric: true, value: (s) => s.taken, render: (s) => `${fmt(s.taken)} / ${fmt(s.capacity)}` },
    { key: 'left', header: 'Spots left', numeric: true, value: (s) => s.spots_left, render: (s) => <b className={s.spots_left === 0 ? 'subtle' : ''}>{s.spots_left === 0 ? 'Full' : fmt(s.spots_left)}</b> },
    { key: 'price', header: 'Price', numeric: true, value: (s) => (s.is_free ? 0 : s.price), render: (s) => (s.is_free ? 'Free' : fmt(s.price, 'inr')) },
  ];

  return (
    <>
      <Stats
        items={[
          { label: 'Need a reply', value: att.reduce((a, c) => a + c.needs_attention, 0), note: `across ${fmt(att.filter((c) => c.needs_attention > 0).length)} clubs`, info: 'People whose WhatsApp conversation with a club in the last 30 days is flagged for attention by AltFit.' },
          { label: 'In conversation, 30 days', value: att.reduce((a, c) => a + c.people, 0), note: 'people across clubs' },
          { label: 'Call-backs waiting', value: cb?.open, note: `${fmt(cb?.last_7d)} asked in 7 days` },
          { label: 'Called', value: cb?.called, note: `${fmt(cb?.closed)} closed` },
          { label: 'New WhatsApp numbers, 7d', value: b?.new_numbers, note: b ? `${fmt(b.signed_up)} signed up` : undefined },
          { label: 'Weekend spots left', value: slots.reduce((a, s) => a + (s.spots_left ?? 0), 0), note: `${fmt(slots.length)} games` },
        ]}
      />

      <div className="grid grid-2">
        <Card title="Clubs needing replies" sub="WhatsApp conversations in the last 30 days, ranked by people needing attention">
          {att.length === 0 ? (
            <Empty title="No club conversations in the last 30 days" />
          ) : (
            <HBarList ariaLabel="People needing attention per club" color="var(--s5)" items={att.map((c) => ({ label: c.club, value: c.needs_attention, note: `of ${fmt(c.people)} in conversation` }))} />
          )}
        </Card>
        <Card title="First contact on WhatsApp" sub="Numbers that messaged AltFit for the first time in 7 days and were not members yet" info="Each step counts numbers that did it at least once. Signed up: an AltFit account with the same phone number was created after the first message.">
          {b ? (
            <Funnel
              ariaLabel="First-contact funnel"
              steps={[
                { id: 'new', label: 'Messaged first time', value: b.new_numbers },
                { id: 'second', label: 'Sent a second message', value: b.sent_second_message },
                { id: 'opened', label: 'Opened a game', value: b.opened_a_game },
                { id: 'tapped', label: 'Tapped book', value: b.tapped_book },
                { id: 'signed', label: 'Signed up', value: b.signed_up },
              ]}
            />
          ) : (
            <Empty title="Not in this feed">AltFit includes this funnel only in the all-clubs view.</Empty>
          )}
          {b && <p className="subtle small-note">{fmt(b.asked_for_call)} asked for a call instead.</p>}
        </Card>
      </div>

      <Card title="Call-back requests" sub="Last 30 days, newest first">
        {cb?.rows ? (
          <DataTable title="Call-back requests" rows={cb.rows} columns={cbCols} pageSize={10} initialSort={{ key: 'at', dir: 'desc' }} emptyTitle="No call-back requests in 30 days" />
        ) : snap?.peopleVisible ? (
          <Empty title="Per-request rows are not in this feed">Counts are shown above.</Empty>
        ) : (
          <PeopleLocked what="The call-back list" />
        )}
      </Card>

      <DataTable title="Weekend games" rows={slots} columns={slotCols} pageSize={10} initialSort={{ key: 'at', dir: 'asc' }} emptyTitle="No weekend games listed" emptyText="AltFit lists up to 10 upcoming public games here." />
    </>
  );
}
