import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { siteConfig } from '@/config/site';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0f2342',
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL?.trim() || 'https://eightandeight.com'
  ),
  applicationName: 'Eight&Eight',
  title: {
    default: 'Eight&Eight — Construction & Engineering',
    template: '%s | Eight&Eight',
  },
  description:
    'Eight&Eight delivers multi-disciplinary building construction, civil engineering, renovation, MEP, and disciplined site project management.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Eight&Eight',
  },
  openGraph: {
    type: 'website',
    siteName: 'Eight&Eight',
    title: 'Eight&Eight — Construction & Engineering',
    description:
      'Precision building construction, civil engineering, and transparent site delivery.',
    images: [
      {
        url: '/images/hero-construction.jpg',
        width: 1920,
        height: 1080,
        alt: 'Eight&Eight Construction & Engineering',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Eight&Eight — Construction & Engineering',
    description:
      'Precision building construction, civil engineering, and transparent site delivery.',
    images: ['/images/hero-construction.jpg'],
  },
  formatDetection: {
    telephone: true,
    address: false,
    email: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakarta.variable}`}>
      <head>
        {process.env.NEXT_PUBLIC_SUPABASE_URL ? (
          <>
            <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="" />
            <link rel="dns-prefetch" href={process.env.NEXT_PUBLIC_SUPABASE_URL} />
          </>
        ) : null}
      </head>
      <body>
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}