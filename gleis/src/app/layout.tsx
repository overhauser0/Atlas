import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#000000',
  width: 'device-width',
  colorScheme: 'dark',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'Gleis WorkOS',
  description: 'Noir Glass Personal Dashboard',
  appleWebApp: {
    capable: true,
    title: 'Gleis',
    statusBarStyle: 'black-translucent',
  },
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body className="antialiased">
        <div className="ios-pwa-blur-fix" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
