import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 16, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const IconOverview = (p: P) => (<Base {...p}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></Base>);
export const IconUsers = (p: P) => (<Base {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.5.8 2.6 2.6 3 5.2" /></Base>);
export const IconRupee = (p: P) => (<Base {...p}><path d="M6 4h12M6 9h12M14 4c3 0 3 10-3 10H6l8 6" /></Base>);
export const IconCalendar = (p: P) => (<Base {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Base>);
export const IconPulse = (p: P) => (<Base {...p}><path d="M3 12h4l3-8 4 16 3-8h4" /></Base>);
export const IconCommunity = (p: P) => (<Base {...p}><path d="M3 21V9l9-6 9 6v12" /><path d="M9 21v-6h6v6" /></Base>);
export const IconStore = (p: P) => (<Base {...p}><path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" /></Base>);
export const IconBolt = (p: P) => (<Base {...p}><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></Base>);
export const IconPlug = (p: P) => (<Base {...p}><path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5" /></Base>);
export const IconSearch = (p: P) => (<Base {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></Base>);
export const IconInfo = (p: P) => (<Base size={13} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></Base>);
export const IconDownload = (p: P) => (<Base {...p}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></Base>);
export const IconRefresh = (p: P) => (<Base {...p}><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4" /></Base>);
export const IconChevron = (p: P) => (<Base {...p}><path d="M6 9l6 6 6-6" /></Base>);
export const IconArrowUp = (p: P) => (<Base size={12} strokeWidth={2.2} {...p}><path d="M12 19V5M6 11l6-6 6 6" /></Base>);
export const IconArrowDown = (p: P) => (<Base size={12} strokeWidth={2.2} {...p}><path d="M12 5v14M6 13l6 6 6-6" /></Base>);
export const IconX = (p: P) => (<Base {...p}><path d="M6 6l12 12M18 6L6 18" /></Base>);
export const IconMenu = (p: P) => (<Base {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Base>);
export const IconTable = (p: P) => (<Base {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 4v16" /></Base>);
export const IconSliders = (p: P) => (<Base {...p}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></Base>);
export const IconPrinter = (p: P) => (<Base {...p}><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z" /></Base>);
export const IconLock = (p: P) => (<Base {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Base>);
export const IconSort = (p: P) => (<Base size={12} {...p}><path d="M8 9l4-4 4 4M8 15l4 4 4-4" /></Base>);
