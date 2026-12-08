'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { downloadCsv, type CsvValue } from '@/lib/export';
import { IconDownload, IconSearch, IconSort } from './icons';
import { Empty } from './ui';

export interface Column<T> {
  key: string;
  header: string;
  /** Sortable / filterable / exportable raw value. */
  value: (row: T) => string | number | null;
  render?: (row: T) => ReactNode;
  numeric?: boolean;
  /** Offer a dropdown filter with the column's distinct values. */
  facet?: boolean;
}

export function DataTable<T>({
  title,
  rows,
  columns,
  pageSize = 10,
  initialSort,
  externalFilters,
  onClearExternal,
  emptyTitle = 'No records',
  emptyText,
  toolbarExtra,
  initialQuery,
  onRowClick,
  rowLabel,
}: {
  title: string;
  rows: T[];
  columns: Column<T>[];
  pageSize?: number;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  /** Filters applied from charts elsewhere on the page, shown as removable chips. */
  externalFilters?: { label: string; onClear: () => void }[];
  onClearExternal?: () => void;
  emptyTitle?: string;
  emptyText?: ReactNode;
  toolbarExtra?: ReactNode;
  /** Pre-fill the text filter, e.g. from global search. */
  initialQuery?: string;
  /** Makes rows clickable (and keyboard-activatable) to open a detail view. */
  onRowClick?: (row: T) => void;
  rowLabel?: (row: T) => string;
}) {
  const [q, setQ] = useState('');
  const [facets, setFacets] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (initialQuery) setQ(initialQuery);
  }, [initialQuery]);

  const facetOptions = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const c of columns) {
      if (!c.facet) continue;
      out[c.key] = [...new Set(rows.map((r) => String(c.value(r) ?? '')))].filter(Boolean).sort();
    }
    return out;
  }, [rows, columns]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => {
      for (const [k, v] of Object.entries(facets)) {
        if (!v) continue;
        const col = columns.find((c) => c.key === k);
        if (col && String(col.value(r) ?? '') !== v) return false;
      }
      if (!needle) return true;
      return columns.some((c) => String(c.value(r) ?? '').toLowerCase().includes(needle));
    });
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col) {
        out = [...out].sort((a, b) => {
          const av = col.value(a);
          const bv = col.value(b);
          if (av === bv) return 0;
          if (av === null) return 1;
          if (bv === null) return -1;
          const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
          return sort.dir === 'asc' ? cmp : -cmp;
        });
      }
    }
    return out;
  }, [rows, columns, q, facets, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const slice = filtered.slice(cur * pageSize, cur * pageSize + pageSize);

  const exportCsv = () =>
    downloadCsv(
      title,
      columns.map((c) => c.header),
      filtered.map((r) => columns.map((c) => c.value(r) as CsvValue)),
    );

  const toggleSort = (key: string) => {
    setSort((s) => (!s || s.key !== key ? { key, dir: 'desc' } : s.dir === 'desc' ? { key, dir: 'asc' } : null));
  };

  const activeFacets = Object.entries(facets).filter(([, v]) => v);

  return (
    <div>
      <div className="table-toolbar">
        <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
          <span style={{ position: 'absolute', left: 9, color: 'var(--ink-3)', display: 'inline-flex' }}><IconSearch size={14} /></span>
          <input className="input" style={{ paddingLeft: 28, width: 200 }} placeholder="Filter rows" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} aria-label={`Filter ${title}`} />
        </label>
        {columns.filter((c) => c.facet).map((c) => (
          <select key={c.key} className="select" value={facets[c.key] ?? ''} aria-label={`Filter by ${c.header}`} onChange={(e) => { setFacets((f) => ({ ...f, [c.key]: e.target.value })); setPage(0); }}>
            <option value="">All {c.header.toLowerCase()}</option>
            {facetOptions[c.key]?.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ))}
        {externalFilters?.map((f) => (
          <span className="chip" key={f.label}>
            {f.label}
            <button type="button" className="chip-x" aria-label={`Remove filter ${f.label}`} onClick={f.onClear}>×</button>
          </span>
        ))}
        {(activeFacets.length > 0 || q || (externalFilters && externalFilters.length > 0)) && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setQ(''); setFacets({}); onClearExternal?.(); setPage(0); }}>
            Clear all
          </button>
        )}
        <span style={{ flex: 1 }} />
        {toolbarExtra}
        <button type="button" className="btn btn-sm" onClick={exportCsv} disabled={filtered.length === 0}>
          <IconDownload size={13} /> CSV
        </button>
      </div>
      {filtered.length === 0 ? (
        <Empty title={rows.length === 0 ? emptyTitle : 'No rows match these filters'}>
          {rows.length === 0 ? emptyText : 'Clear a filter to see more records.'}
        </Empty>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className={c.numeric ? 'num' : ''} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" onClick={() => toggleSort(c.key)}>
                      {c.header}
                      <span style={{ opacity: sort?.key === c.key ? 1 : 0.35 }}>{sort?.key === c.key ? (sort.dir === 'asc' ? '↑' : '↓') : <IconSort />}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slice.map((r, i) => (
                <tr
                  key={i}
                  className={onRowClick ? 'row-click' : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-label={onRowClick && rowLabel ? `${rowLabel(r)}. Open details.` : undefined}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(r); } } : undefined}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={c.numeric ? 'num' : ''}>{c.render ? c.render(r) : (c.value(r) ?? '–')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="table-foot">
        <span className="tabular">
          {filtered.length === 0 ? '0 rows' : `${cur * pageSize + 1}–${Math.min(filtered.length, (cur + 1) * pageSize)} of ${filtered.length}`}
          {filtered.length !== rows.length && ` (filtered from ${rows.length})`}
        </span>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn-sm" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Previous</button>
        <button type="button" className="btn btn-sm" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next</button>
      </div>
    </div>
  );
}
