'use client';

import { useEffect, useMemo, useState } from 'react';
import { IconX } from '@/components/icons';
import { useDashboard } from '@/components/DashboardProvider';
import { ChartCard, Funnel, HBarList, TimeSeriesChart } from '@/components/charts';
import { DataTable, type Column } from '@/components/DataTable';
import { useQueryParam } from '@/components/hooks';
import { Card, Empty, PeopleLocked, Stats } from '@/components/ui';
import { countBy, depthFunnel, hourLabel, hourly, istHour } from '@/lib/metrics';
import { fmt, fmtAgo, fmtTime, humanize } from '@/lib/format';
import type { FeedRow, MessagedRow, PushedRow } from '@/lib/types';

const DEPTH_STYLE: Record<string, { bg: string; ink: string }> = {
  sent: { bg: '#f0f0f2', ink: 'var(--ink-2)' },
  delivered: { bg: '#e6f0fc', ink: '#1b64be' },
  read: { bg: '#d6e7fb', ink: '#1757ac' },
  replied: { bg: '#e2f7f1', ink: '#00785f' },
  clicked: { bg: '#eee9fd', ink: '#4d32b8' },
  booked: { bg: '#e3f5e5', ink: 'var(--good-ink)' },
  declined: { bg: '#f0f0f2', ink: 'var(--ink-2)' },
  failed: { bg: '#fdecec', ink: 'var(--critical-ink)' },
};

function DepthChip({ depth }: { depth: string }) {
  const st = DEPTH_STYLE[depth] ?? DEPTH_STYLE.sent;
  return (
    <span className="chip" style={{ background: st.bg, color: st.ink, borderColor: 'transparent' }}>
      {depth === 'failed' ? '× ' : depth === 'booked' ? '✓ ' : ''}
      {humanize(depth)}
    </span>
  );
}

export default function MessagesPage() {
  const { data, snap } = useDashboard();
  const [q] = useQueryParam('q');
  const [depth, setDepth] = useState<string | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [open, setOpen] = useState<MessagedRow | null>(null);

  const rows = useMemo(() => data?.messaged_today ?? [], [data]);
  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!depth || (depth === 'failed' ? r.depth === 'failed' : reached(r.depth, depth))) &&
          (!kind || (r.kind ?? 'other') === kind) &&
          (hour === null || istHour(r.at) === hour),
      ),
    [rows, depth, kind, hour],
  );

  if (!data) return null;
  if (!snap?.peopleVisible) {
    return (
      <>
        <MessageCounts />
        <Card title="Who was messaged today"><PeopleLocked what="The message log" /></Card>
      </>
    );
  }

  const funnel = depthFunnel(rows);
  const hours = hourly(rows, (r) => r.at);
  const kinds = countBy(rows, (r) => r.kind ?? 'other');
  const replied = rows.filter((r) => r.replied).length;

  const columns: Column<MessagedRow>[] = [
    { key: 'at', header: 'Time (IST)', value: (r) => r.at, render: (r) => <span className="tabular">{fmtTime(r.at)}</span> },
    { key: 'who', header: 'Member', value: (r) => r.who ?? 'Unknown' },
    { key: 'number', header: 'Number', value: (r) => r.number, render: (r) => <span className="tabular subtle">{r.number ?? '–'}</span> },
    { key: 'channel', header: 'Channel', value: (r) => humanize(r.channel ?? 'unknown'), facet: true },
    { key: 'kind', header: 'Message', value: (r) => humanize(r.kind ?? 'other'), facet: true },
    { key: 'depth', header: 'Reached', value: (r) => r.depth, render: (r) => <DepthChip depth={r.depth} />, facet: true },
    { key: 'replied_at', header: 'Replied', value: (r) => r.replied_at, render: (r) => (r.replied_at ? <span className="tabular">{fmtTime(r.replied_at)}</span> : <span className="subtle">–</span>) },
    { key: 'delivery', header: 'Provider status', value: (r) => r.delivery, render: (r) => <span className="subtle">{humanize(r.delivery ?? '')}</span> },
  ];

  const ext = [
    ...(depth ? [{ label: `Reached: ${humanize(depth)}`, onClear: () => setDepth(null) }] : []),
    ...(kind ? [{ label: `Message: ${humanize(kind)}`, onClear: () => setKind(null) }] : []),
    ...(hour !== null ? [{ label: `Hour: ${hourLabel(String(hour).padStart(2, '0'))}`, onClear: () => setHour(null) }] : []),
  ];

  return (
    <>
      <div className="banner info">
        <div>
          <div className="banner-title">Today only</div>
          <div className="muted">
            The Dashboard API lists individual messages for the current IST day (service replies excluded, newest 300) and the latest 40 messages each way in the conversation feed. Earlier days appear as totals on the Engagement and Integrations pages.
          </div>
        </div>
      </div>

      <Stats
        items={[
          { label: 'Messaged today', value: rows.length, note: `${fmt(new Set(rows.map((r) => r.number ?? r.who)).size)} people` },
          { label: 'Delivered', value: funnel.stages[1].value },
          { label: 'Read', value: funnel.stages[2].value },
          { label: 'Replied', value: replied, info: 'An inbound button tap or typed message from the same number after this message was sent.' },
          { label: 'Clicked', value: funnel.stages[4].value },
          { label: 'Booked', value: funnel.stages[5].value, info: 'Outreach contact within 10 minutes of the message that later led to a booking.' },
          { label: 'Failed', value: funnel.failed },
        ]}
      />

      <div className="grid grid-21">
        <ChartCard
          title="When messages went out"
          sub="Per IST hour, today. Click an hour to filter the log."
          table={{ headers: ['Hour (IST)', 'Messages'], rows: hours.keys.map((k, i) => [hourLabel(k), hours.values[i]]), numeric: [false, true] }}
        >
          <TimeSeriesChart
            days={hours.keys}
            xFormat={hourLabel}
            series={[{ name: 'Messages', values: hours.values }]}
            kind="bar"
            height={220}
            selectedIndex={hour}
            onSelect={(i) => setHour((h) => (h === i ? null : i))}
            ariaLabel="Messages sent per hour today"
          />
        </ChartCard>
        <Card title="How far messages got" sub="Cumulative: a read message also counts as delivered. Click a stage to filter." info="Depth is the furthest step reached: sent, delivered, read, replied, clicked, booked.">
          <Funnel steps={funnel.stages} onSelect={setDepth} selected={depth} ariaLabel="Message depth funnel today" />
          <button type="button" className="hbar-row clickable" style={{ marginTop: 6 }} aria-pressed={depth === 'failed'} onClick={() => setDepth(depth === 'failed' ? null : 'failed')}>
            <span className="hbar-label">Failed</span>
            <span />
            <span className="hbar-val" style={{ color: funnel.failed ? 'var(--critical-ink)' : undefined }}>{fmt(funnel.failed)}</span>
          </button>
        </Card>
      </div>

      <div className="grid grid-21">
        <Card title="Message log" sub="Every non-service message sent today" bodyClass="">
          <DataTable
            title="Message log"
            rows={filtered}
            columns={columns}
            pageSize={12}
            initialSort={{ key: 'at', dir: 'desc' }}
            initialQuery={q}
            externalFilters={ext}
            onClearExternal={() => { setDepth(null); setKind(null); setHour(null); }}
            emptyTitle="No messages sent yet today"
            emptyText="Rows appear as soon as AltFit sends its first non-service message of the IST day."
            onRowClick={setOpen}
            rowLabel={(r) => `${r.who ?? 'Unknown'}, ${humanize(r.kind ?? 'message')} at ${fmtTime(r.at)}, ${r.depth}`}
          />
        </Card>
        <div className="grid" style={{ alignContent: 'start' }}>
          <Card title="By message type" sub="Click to filter">
            {kinds.length ? (
              <HBarList items={kinds} format={humanize} onSelect={setKind} selected={kind} ariaLabel="Messages by type" />
            ) : (
              <Empty title="Nothing sent yet today" />
            )}
          </Card>
          <PushesCard rows={data.pushed_today ?? []} />
        </div>
      </div>

      <ConversationFeed rows={data.conversation_feed ?? []} />
      {open && <MessageDetail row={open} all={rows} feed={data.conversation_feed ?? []} onClose={() => setOpen(null)} onPick={setOpen} />}
    </>
  );
}

function reached(actual: string, stage: string) {
  const order = ['sent', 'delivered', 'read', 'replied', 'clicked', 'booked'];
  const a = order.indexOf(actual);
  return a >= 0 && a >= order.indexOf(stage);
}

function MessageCounts() {
  const { data } = useDashboard();
  if (!data) return null;
  const d = data.messages?.delivery_today;
  return (
    <Stats
      items={[
        { label: 'WhatsApp sent today', value: d?.sent },
        { label: 'Delivered', value: d?.delivered },
        { label: 'Read', value: d?.read },
        { label: 'Failed', value: d?.failed },
        { label: 'Replies today', value: data.messages?.inbound_today?.messages, note: `${fmt(data.messages?.inbound_today?.people)} people` },
      ]}
    />
  );
}

function PushesCard({ rows }: { rows: PushedRow[] }) {
  const byDepth = countBy(rows, (r) => humanize(r.depth));
  return (
    <Card title="App pushes from outreach" sub={`${rows.length} today`}>
      {rows.length === 0 ? (
        <Empty title="No pushes today" />
      ) : (
        <>
          <HBarList items={byDepth} color="var(--s3)" ariaLabel="Pushes by outcome" />
          <div style={{ marginTop: 10, display: 'grid', gap: 4, maxHeight: 220, overflowY: 'auto' }}>
            {rows.slice(0, 50).map((r, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
                <span className="tabular subtle" style={{ width: 44 }}>{fmtTime(r.at)}</span>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.who ?? 'Unknown'}</span>
                <span className="subtle">{humanize(r.flow ?? '')}</span>
                <DepthChip depth={r.depth} />
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

function ConversationFeed({ rows }: { rows: FeedRow[] }) {
  const [dir, setDir] = useState<'all' | 'in' | 'out'>('all');
  const shown = rows.filter((r) => dir === 'all' || r.direction === dir).sort((a, b) => (a.at < b.at ? 1 : -1));
  return (
    <Card
      title="Conversation feed"
      sub="Latest 40 messages each way, all days. Typed replies show their first 140 characters."
      actions={
        <div className="segmented" role="group" aria-label="Direction">
          {(['all', 'in', 'out'] as const).map((d) => (
            <button key={d} type="button" aria-pressed={dir === d} onClick={() => setDir(d)}>{d === 'all' ? 'All' : d === 'in' ? 'Inbound' : 'Outbound'}</button>
          ))}
        </div>
      }
    >
      {shown.length === 0 ? (
        <Empty title="No conversations yet" />
      ) : (
        <div style={{ display: 'grid', gap: 6, maxHeight: 460, overflowY: 'auto' }}>
          {shown.map((r, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: r.direction === 'in' ? 'flex-start' : 'flex-end' }}>
              <div
                style={{
                  maxWidth: '72%',
                  padding: '7px 11px',
                  borderRadius: 10,
                  background: r.direction === 'in' ? 'var(--surface-2)' : 'var(--accent-soft)',
                  border: '1px solid var(--line)',
                  fontSize: 12.5,
                }}
              >
                <div style={{ display: 'flex', gap: 8, fontSize: 11.5, color: 'var(--ink-2)', marginBottom: 2 }}>
                  <b style={{ color: 'var(--ink)', fontWeight: 600 }}>{r.direction === 'in' ? r.who ?? 'Unknown' : `To ${r.who ?? 'Unknown'}`}</b>
                  <span className="tabular">{r.number ?? ''}</span>
                  <span>{humanize(r.channel)}</span>
                  <span title={new Date(r.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}>{fmtAgo(r.at)}</span>
                </div>
                <div>
                  {r.direction === 'in'
                    ? r.text ?? <span className="subtle">{humanize(r.kind ?? 'message')}</span>
                    : <span>{humanize(r.kind ?? 'message')} <span className="subtle">· {humanize(r.status ?? '')}</span></span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

const STEPS = ['sent', 'delivered', 'read', 'replied', 'clicked', 'booked'] as const;

/** Slide-over: one message's journey plus everything else sent to the same person today. */
function MessageDetail({ row, all, feed, onClose, onPick }: { row: MessagedRow; all: MessagedRow[]; feed: FeedRow[]; onClose: () => void; onPick: (r: MessagedRow) => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  const failed = row.depth === 'failed';
  const reachedIdx = failed ? 0 : STEPS.indexOf(row.depth as (typeof STEPS)[number]);
  const same = all.filter((r) => r !== row && ((row.number && r.number === row.number) || (!row.number && r.who === row.who))).sort((a, b) => (a.at < b.at ? 1 : -1));
  const replies = feed.filter((f) => f.direction === 'in' && row.number && f.number === row.number && f.at > row.at).sort((a, b) => (a.at < b.at ? -1 : 1));
  const timeFor = (step: string) => (step === 'sent' ? fmtTime(row.at) : step === 'replied' && row.replied_at ? fmtTime(row.replied_at) : null);

  return (
    <>
      <div className="scrim scrim-light" onClick={onClose} />
      <aside className="drawer drawer-narrow" role="dialog" aria-modal="true" aria-labelledby="msg-title">
        <div className="drawer-head">
          <div>
            <div className="subtle" style={{ fontSize: 12 }}>{humanize(row.channel)} · {humanize(row.kind ?? 'message')}</div>
            <h2 id="msg-title" className="drawer-title">{row.who ?? 'Unknown member'} <span className="subtle tabular" style={{ fontSize: 14, fontWeight: 500 }}>{row.number ?? ''}</span></h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" style={{ marginLeft: 'auto' }} aria-label="Close" onClick={onClose} autoFocus><IconX /></button>
        </div>
        <div className="drawer-body">
          <section>
            <div className="card-title" style={{ marginBottom: 10 }}>Journey</div>
            <ol className="journey">
              {STEPS.map((step, i) => {
                const done = !failed && i <= reachedIdx;
                const t = timeFor(step);
                return (
                  <li key={step} className={done ? 'done' : ''}>
                    <span className="journey-dot" aria-hidden="true">{done ? '✓' : ''}</span>
                    <span className="journey-label">{humanize(step)}</span>
                    <span className="journey-time tabular">{done ? t ?? 'time not reported' : '–'}</span>
                  </li>
                );
              })}
              {failed && (
                <li className="failed">
                  <span className="journey-dot" aria-hidden="true">×</span>
                  <span className="journey-label">Failed</span>
                  <span className="journey-time">Provider status: {humanize(row.delivery ?? 'failed')}</span>
                </li>
              )}
            </ol>
            <p className="subtle" style={{ fontSize: 12, margin: '8px 0 0' }}>
              Sent at {fmtTime(row.at)} IST. The API reports send and reply times; delivered, read, clicked and booked are reported as reached without a timestamp.
            </p>
          </section>
          {replies.length > 0 && (
            <section>
              <div className="card-title" style={{ marginBottom: 8 }}>Their replies</div>
              {replies.map((r, i) => (
                <div key={i} className="reply-bubble">
                  <span className="subtle tabular" style={{ fontSize: 11.5 }}>{fmtTime(r.at)}</span>
                  <div>{r.text ?? humanize(r.kind ?? 'message')}</div>
                </div>
              ))}
            </section>
          )}
          <section>
            <div className="card-title" style={{ marginBottom: 8 }}>Other messages to {row.who ?? 'this person'} today</div>
            {same.length === 0 ? (
              <div className="subtle" style={{ fontSize: 12.5 }}>None. This was the only message today.</div>
            ) : (
              <div className="mini-list">
                {same.map((r, i) => (
                  <button key={i} type="button" className="mini-row" onClick={() => onPick(r)}>
                    <span className="tabular subtle">{fmtTime(r.at)}</span>
                    <span>{humanize(r.kind ?? 'message')}</span>
                    <DepthChip depth={r.depth} />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </>
  );
}
