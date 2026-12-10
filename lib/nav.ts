import type { Section } from './metrics';

export const SECTION_PATH: Record<Section, string> = {
  overview: '/',
  membership: '/membership',
  revenue: '/revenue',
  events: '/events',
  engagement: '/engagement',
  communities: '/communities',
  vendors: '/vendors',
  automation: '/automation',
  integrations: '/integrations',
  messages: '/messages',
  invites: '/invites',
  desk: '/desk',
};

export interface NavItem {
  section: Section;
  label: string;
  desc: string;
  /** Section has little or no data in the current API. */
  partial?: boolean;
  keywords: string[];
}

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Analytics',
    items: [
      { section: 'overview', label: 'Overview', desc: 'Snapshot of the whole AltFit ecosystem', keywords: ['summary', 'kpi', 'home'] },
      { section: 'membership', label: 'Membership', desc: 'Accounts, sign-ups, roles and opt-ins', keywords: ['members', 'signups', 'growth', 'roles', 'retention', 'churn'] },
      { section: 'revenue', label: 'Revenue', desc: 'Game payments and club dues', keywords: ['money', 'payments', 'transactions', 'finance', 'rupees'] },
      { section: 'events', label: 'Games & events', desc: 'Games, seats, registrations and check-ins', keywords: ['games', 'events', 'attendance', 'registrations', 'capacity', 'fill'] },
      { section: 'messages', label: 'Message log', desc: 'Who was messaged, when, and how far it got', keywords: ['texted', 'whatsapp', 'sms', 'log', 'who', 'conversation', 'replies', 'push'] },
      { section: 'desk', label: 'WhatsApp desk', desc: 'Replies needed, call-backs, first-time numbers, weekend games', keywords: ['callback', 'call', 'attention', 'inbox', 'reply', 'weekend', 'venue', 'first contact', 'whatsapp'] },
      { section: 'engagement', label: 'Engagement', desc: 'Activity, conversations and outreach response', keywords: ['dau', 'active', 'messages', 'funnel', 'heatmap'] },
      { section: 'communities', label: 'Communities', desc: 'Per-club comparison', partial: true, keywords: ['clubs', 'leaderboard', 'compare'] },
    ],
  },
  {
    group: 'Ecosystem',
    items: [
      { section: 'vendors', label: 'Vendors & rewards', desc: 'Vendor ecosystem and redemptions', partial: true, keywords: ['vendors', 'rewards', 'qr', 'redemptions', 'offers'] },
      { section: 'invites', label: 'Club invites', desc: 'WhatsApp invite batches, limits and outcomes per club', keywords: ['invites', 'batches', 'whatsapp', 'queue', 'meta', 'signups', 'tracker'] },
      { section: 'automation', label: 'Automation', desc: 'Fill engine, comebacks and invites', keywords: ['agents', 'outreach', 'engine', 'automation', 'flows'] },
      { section: 'integrations', label: 'Integrations', desc: 'WhatsApp, Telegram, webhooks and API health', keywords: ['whatsapp', 'telegram', 'aisensy', 'webhook', 'delivery', 'health', 'uptime'] },
    ],
  },
];

export const ALL_NAV = NAV.flatMap((g) => g.items);
