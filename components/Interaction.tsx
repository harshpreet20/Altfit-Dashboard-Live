'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

// UI-only state shared across charts and pages, kept apart from the data context
// so pointer movement re-renders only the charts, never the whole dashboard.

interface Toast {
  id: number;
  text: string;
  tone: 'default' | 'error';
}

interface InteractionCtx {
  /** Day key (YYYY-MM-DD) under the pointer on any synced chart. */
  hoverDay: string | null;
  setHoverDay: (d: string | null) => void;
  /** Day pinned for the day-detail panel. */
  pinnedDay: string | null;
  setPinnedDay: (d: string | null) => void;
  /** Overlay the previous period on trend charts. */
  compare: boolean;
  setCompare: (v: boolean) => void;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (v: boolean) => void;
}

const Ctx = createContext<InteractionCtx | null>(null);

function usePersisted(key: string, initial: boolean): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(initial);
  useEffect(() => {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) setV(raw === '1');
  }, [key]);
  const set = useCallback(
    (next: boolean) => {
      setV(next);
      window.localStorage.setItem(key, next ? '1' : '0');
    },
    [key],
  );
  return [v, set];
}

export function InteractionProvider({ children }: { children: ReactNode }) {
  const [hoverDay, setHoverDay] = useState<string | null>(null);
  const [pinnedDay, setPinnedDay] = useState<string | null>(null);
  const [compare, setCompare] = usePersisted('altfit.compare', false);
  const [collapsed, setCollapsed] = usePersisted('altfit.sidebar.collapsed', false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'default') => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  // Let non-React helpers (export utilities) raise toasts.
  useEffect(() => {
    const onEvt = (e: Event) => {
      const d = (e as CustomEvent<{ text: string; tone?: Toast['tone'] }>).detail;
      if (d?.text) toast(d.text, d.tone);
    };
    window.addEventListener('altfit:toast', onEvt);
    return () => window.removeEventListener('altfit:toast', onEvt);
  }, [toast]);

  const value = useMemo(
    () => ({ hoverDay, setHoverDay, pinnedDay, setPinnedDay, compare, setCompare, collapsed, setCollapsed, toast, shortcutsOpen, setShortcutsOpen }),
    [hoverDay, pinnedDay, compare, setCompare, collapsed, setCollapsed, toast, shortcutsOpen],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone === 'error' ? 'toast-error' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useInteraction(): InteractionCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useInteraction must be used inside InteractionProvider');
  return c;
}

/** Optional variant for components that may render outside the provider. */
export function useInteractionOptional(): InteractionCtx | null {
  return useContext(Ctx);
}

export function emitToast(text: string, tone: Toast['tone'] = 'default') {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('altfit:toast', { detail: { text, tone } }));
}
