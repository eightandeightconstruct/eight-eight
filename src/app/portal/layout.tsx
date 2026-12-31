import { PortalThemeMount } from '@/components/portal/portal-theme-mount';

export default function PortalLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-dvh">
      <PortalThemeMount />
      {children}
    </div>
  );
}
