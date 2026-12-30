import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { ServiceIcon } from '@/components/website/service-icon';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { COMPANY_SERVICES } from '@/config/company';

export const metadata: Metadata = {
  title: 'Services',
};

export default function ServicesPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        title="Construction & Engineering Services"
        description="Fourteen core disciplines managed through structured site supervision and quality inspection workflows."
        actions={
          <Link
            href="/request-quotation"
            className="inline-flex h-10 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light"
          >
            Request Quotation
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {COMPANY_SERVICES.map((service) => (
          <Card
            key={service.slug}
            id={service.slug}
            className="scroll-mt-24 border-border transition-shadow hover:shadow-sm"
          >
            <CardHeader className="pb-2">
              <div className="mb-2 flex size-10 items-center justify-center rounded-md bg-brand-navy text-brand-gold">
                <ServiceIcon name={service.icon} className="size-5" />
              </div>
              <CardTitle className="text-lg">{service.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm leading-relaxed text-muted-foreground">
                {service.summary}
              </p>
              <Link
                href="/request-quotation"
                className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-brand-navy hover:text-brand-gold"
              >
                Inquire about this service
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        Service descriptions will become editable directly inside the Eight&amp;Eight
        management portal when database persistence connects.
      </p>
    </div>
  );
}