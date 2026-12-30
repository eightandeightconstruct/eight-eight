import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/shared/page-header';
import { WHY_CHOOSE_ITEMS } from '@/config/company';
import { ROLE_LABELS, USER_ROLES } from '@/types/roles';

export const metadata: Metadata = {
  title: 'About',
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        title="About Eight&Eight"
        description="Construction & Engineering Management — unified operational visibility from planning to handover."
      />

      <section className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <h2 className="text-2xl font-bold">Company Overview</h2>
          <p className="leading-relaxed text-muted-foreground">
            Verified Eight&amp;Eight founding history, registration details, mission, and
            project track record will be published here once supplied. This site deliberately
            omits fabricated claims or placeholder achievements.
          </p>
          <p className="leading-relaxed text-muted-foreground">
            Operationally, Eight&amp;Eight connects corporate presentation, executive
            oversight, daily administration, procurement, financial controls, and mobile
            field reporting inside a single disciplined platform.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-secondary/40 p-6 lg:col-span-5">
          <h3 className="text-lg font-bold">Three-Tier Operational Structure</h3>
          <div className="mt-4 space-y-3 text-sm">
            {USER_ROLES.map((role) => (
              <div
                key={role}
                className="flex items-center justify-between rounded-md border border-border bg-white px-4 py-3"
              >
                <span className="font-mono text-xs font-semibold text-brand-navy">
                  {role}
                </span>
                <span className="text-muted-foreground">{ROLE_LABELS[role]}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Site Supervisor reports always route through Admin review before executive
            sign-off by the CEO.
          </p>
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="text-2xl font-bold">Operating Principles</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {WHY_CHOOSE_ITEMS.map((item) => (
            <div key={item.title} className="rounded-lg border border-border p-6">
              <h3 className="text-lg font-semibold text-brand-navy">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-3 border-t border-border pt-8">
        <Link
          href="/services"
          className="inline-flex h-10 items-center rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light"
        >
          Explore our services
        </Link>
        <Link
          href="/contact"
          className="inline-flex h-10 items-center rounded-md border border-border px-5 text-sm font-semibold text-brand-navy hover:bg-secondary"
        >
          Contact us
        </Link>
      </div>
    </div>
  );
}