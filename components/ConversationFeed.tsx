'use client';

import { useState } from 'react';
import { Card, Empty } from './ui';
import { fmtAgo, humanize } from '@/lib/format';
import type { FeedRow } from '@/lib/types';

/** Chat-style feed of conversation_feed rows, newest first. `limit` trims for compact placements. */
export function ConversationFeed({ rows, limit, maxHeight = 460, compact = false }: { rows: FeedRow[]; limit?: number; maxHeight?: number; compact?: boolean }) {
  const [dir, setDir] = useState<'all' | 'in' | 'out'>('all');
  const shown = rows.filter((r) => dir === 'all' || r.direction === dir).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, limit ?? rows.length);
  return (
    <Card
      title="Conversation feed"
      sub={compact ? undefined : "Latest 40 messages each way, all days. Typed replies show their first 140 characters."}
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
        <div style={{ display: 'grid', gap: 6, maxHeight, overflowY: 'auto' }}>
          {shown.map((r, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: r.direction === 'in' ? 'flex-start' : 'flex-end' }}>
              <div
                style={{
                  maxWidth: compact ? '86%' : '72%',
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
