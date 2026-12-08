import type { Metadata, Viewport } from 'next';
import './globals.css';
import { DashboardProvider } from '@/components/DashboardProvider';

export const metadata: Metadata = {
  title: 'AltFit Community Intelligence',
  description: 'Live growth, engagement, revenue, games and messaging analytics for AltFit.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f6f6f7' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <DashboardProvider>{children}</DashboardProvider>
      </body>
    </html>
  );
}
