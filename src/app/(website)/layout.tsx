import { Suspense } from 'react';
import { DM_Sans, IBM_Plex_Mono, Space_Grotesk } from 'next/font/google';
import { GlassHeader } from '@/components/website/glass-header';
import { GlassFooter } from '@/components/website/glass-footer';
import { MobileGlassDock } from '@/components/website/mobile-glass-dock';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export default function WebsiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`public-site flex min-h-dvh flex-col ${spaceGrotesk.variable} ${dmSans.variable} ${ibmPlexMono.variable}`}>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="ee-orb absolute -top-24 -left-20 size-72 rounded-full bg-[#C59B27]/12 blur-3xl sm:size-96" />
        <div className="ee-orb absolute top-1/3 -right-24 size-72 rounded-full bg-[#0B1F3A]/8 blur-3xl sm:size-96" />
      </div>
      <Suspense fallback={<div className="h-[4.25rem] px-3 pt-3 sm:h-[4.75rem] sm:px-6" aria-hidden="true"><div className="ee-glass-strong mx-auto h-full max-w-5xl rounded-full" /></div>}><GlassHeader /></Suspense>
      <main className="flex-1">{children}</main>
      <GlassFooter />
      <Suspense fallback={null}><MobileGlassDock /></Suspense>
    </div>
  );
}
