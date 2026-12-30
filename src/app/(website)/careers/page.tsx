import type { Metadata } from 'next';
import Link from 'next/link';
import { Briefcase } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CAREER_OPENINGS } from '@/config/company';

export const metadata: Metadata = {
  title: 'Careers',
};

export default function CareersPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        title="Careers at Eight&Eight"
        description="Build with structured engineering standards, clear accountability, and field-first operations."
      />

      {CAREER_OPENINGS.length > 0 ? (
        <div className="grid gap-5 md:grid-cols-2">
          {CAREER_OPENINGS.map((role) => (
            <Card key={role.id} className="border-border">
              <CardHeader>
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">
                  {role.department} &middot; {role.employmentType}
                </p>
                <CardTitle>{role.title}</CardTitle>
                <p className="text-sm text-muted-foreground">{role.location}</p>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {role.summary}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Briefcase className="size-5" aria-hidden="true" />}
          title="No published openings right now"
          description="When verified positions open in engineering, site supervision, or administration, they will be listed here."
          action={
            <Link
              href="/contact"
              className="inline-flex h-10 items-center rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light"
            >
              Send a general inquiry
            </Link>
          }
        />
      )}
    </div>
  );
}