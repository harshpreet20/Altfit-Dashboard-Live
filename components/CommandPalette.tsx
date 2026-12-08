'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDashboard } from './DashboardProvider';
import { ALL_NAV, SECTION_PATH } from '@/lib/nav';
import { KPIS, RANGES } from '@/lib/metrics';
import { fmt, fmtTime } from '@/lib/format';

interface Item {
  group: string;
  label: string;
  hint?: string;
  haystack: string;
  run: () => void;
}

/** Global search across sections, metrics, ranges and (for admins) today's people records. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { data, range, setRange, openDrill } = useDashboard();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    for (const n of ALL_NAV) {
      out.push({ group: 'Sections', label: n.label, hint: n.desc, haystack: [n.label, n.desc, ...n.keywords].join(' '), run: () => router.push(`${SECTION_PATH[n.section]}?range=${range}`) });
    }
    out.push({ group: 'Sections', label: 'Ultrawide wall', hint: 'Single-screen display view', haystack: 'wall ultrawide tv display monitor', run: () => router.push('/wall') });
    if (data) {
      for (const k of KPIS) {
        const r = k.compute(data, range);
        out.push({ group: 'Metrics', label: k.label, hint: r.value === null ? 'n/a' : fmt(r.value, k.unit), haystack: `${k.label} ${k.definition} ${k.source}`, run: () => openDrill(k.id) });
      }
      for (const row of data.messaged_today ?? []) {
        if (!row.who && !row.number) continue;
        out.push({ group: 'Messaged today', label: `${row.who ?? 'Unknown'} ${row.number ?? ''}`.trim(), hint: `${fmtTime(row.at)} · ${row.kind ?? ''} · ${row.depth}`, haystack: `${row.who} ${row.number} ${row.kind} ${row.depth}`, run: () => router.push(`/messages?q=${encodeURIComponent(row.who ?? row.number ?? '')}`) });
      }
      for (const row of data.registrations_today ?? []) {
        out.push({ group: 'Registered today', label: `${row.who ?? 'Unknown'} · ${row.game ?? ''}`, hint: `${row.club ?? ''} · ${fmtTime(row.at)}`, haystack: `${row.who} ${row.game} ${row.club}`, run: () => router.push(`/events?q=${encodeURIComponent(row.who ?? '')}`) });
      }
    }
    for (const r of RANGES) out.push({ group: 'Date range', label: `Show ${r.label.toLowerCase()}`, haystack: `range date ${r.label}`, run: () => setRange(r.key) });
    out.push({ group: 'Actions', label: 'Export this page as PDF', haystack: 'pdf print export report', run: () => setTimeout(() => window.print(), 100) });
    return out;
  }, [data, range, router, setRange, openDrill]);

  const results = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const matched = terms.length === 0 ? items.filter((i) => i.group !== 'Messaged today' && i.group !== 'Registered today') : items.filter((i) => terms.every((t) => i.haystack.toLowerCase().includes(t)));
    return matched.slice(0, 40);
  }, [items, q]);

  useEffect(() => setSel(0), [q]);

  const choose = (i: Item) => {
    onClose();
    i.run();
  };

  let lastGroup = '';
  return (
    <>
      <div className="scrim" style={{ zIndex: 69 }} onClick={onClose} />
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Search analytics">
        <input
          ref={inputRef}
          value={q}
          placeholder="Search sections, metrics, members messaged or registered today…"
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search"
          role="combobox"
          aria-expanded="true"
          aria-controls="cmdk-list"
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
            else if (e.key === 'Enter' && results[sel]) choose(results[sel]);
          }}
        />
        <div className="cmdk-list" id="cmdk-list" role="listbox">
          {results.length === 0 && <div className="empty">No matches for “{q}”.</div>}
          {results.map((r, i) => {
            const head = r.group !== lastGroup ? <div className="cmdk-group">{r.group}</div> : null;
            lastGroup = r.group;
            return (
              <div key={`${r.group}-${r.label}-${i}`}>
                {head}
                <button type="button" role="option" aria-selected={i === sel} className="cmdk-item" onMouseEnter={() => setSel(i)} onClick={() => choose(r)}>
                  {r.label}
                  {r.hint && <span className="hint">{r.hint}</span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
