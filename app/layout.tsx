import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';
import { DashboardProvider } from '@/components/DashboardProvider';
import { InteractionProvider } from '@/components/Interaction';

export const metadata: Metadata = {
  title: 'AltFit Community Intelligence',
  description: 'Live growth, engagement, revenue, games and messaging analytics for AltFit.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f6f6f7' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <DashboardProvider>
          <InteractionProvider>{children}</InteractionProvider>
        </DashboardProvider>
      </body>
    </html>
  );
}
