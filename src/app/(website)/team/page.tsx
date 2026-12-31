import { Suspense } from 'react';
import { TeamMediaShowcase } from '@/components/website/website-media-slots';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Briefcase, ClipboardCheck, HardHat, Ruler } from 'lucide-react';
import { TEAM_MEMBERS } from '@/config/company';

export const metadata: Metadata = {
  title: 'Team',
  description:
    'Meet the leadership, engineering, project controls, and site supervision functions powering Eight&Eight.',
};

const FUNCTIONAL_UNITS = [
  {
    icon: Briefcase,
    title: 'Executive Leadership',
    focus: 'Direction, client alignment & quality sign-off',
    description:
      'Sets project standards, reviews major milestones, and stays accountable for every commitment delivered under the Eight&Eight name.',
  },
  {
    icon: Ruler,
    title: 'Engineering & Design',
    focus: 'Architectural, civil & structural planning',
    description:
      'Coordinates drawings, structural safety, drainage design, and buildability reviews before site crews mobilize.',
  },
  {
    icon: ClipboardCheck,
    title: 'Project Controls & Procurement',
    focus: 'BOQs, material tracking & commercial clarity',
    description:
      'Manages schedules, supplier coordination, cost verification, and transparent progress documentation.',
  },
  {
    icon: HardHat,
    title: 'Field Supervision & QA/QC',
    focus: 'Daily site execution, safety & inspections',
    description:
      'Leads trades on the ground, verifies incoming materials, enforces safety expectations, and signs off phased workmanship checks.',
  },
] as const;

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function TeamPage() {
  return (
    <div>
      <section className="relative overflow-hidden bg-brand-navy text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
            People &amp; Organization
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
            Leadership &amp; Engineering Team
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
            Every build is backed by coordinated leadership, technical engineering review,
            commercial controls, and experienced site supervision.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {TEAM_MEMBERS.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {TEAM_MEMBERS.map((member) => (
              <article
                key={member.id}
                className="flex flex-col rounded-2xl border border-border bg-white p-6 transition-shadow hover:shadow-md"
              >
                <div className="flex items-center gap-4">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-navy font-heading text-sm font-bold text-brand-gold">
                    {initials(member.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-gold">
                      {member.department}
                    </p>
                    <h2 className="truncate text-lg font-bold text-brand-navy">
                      {member.name}
                    </h2>
                    <p className="text-xs text-slate-500">{member.title}</p>
                  </div>
                </div>
                <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-600">
                  {member.bio}
                </p>
              </article>
            ))}
          </div>
        ) : null}

        <section className="space-y-6">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              How Our Team Operates
            </p>
            <h2 className="mt-1 text-2xl font-bold text-brand-navy sm:text-3xl">
              Four coordinated units behind every site
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {FUNCTIONAL_UNITS.map((unit) => {
              const Icon = unit.icon;
              return (
                <article
                  key={unit.title}
                  className="rounded-2xl border border-border bg-white p-6"
                >
                  <span className="flex size-11 items-center justify-center rounded-xl bg-brand-navy text-brand-gold">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-brand-navy">{unit.title}</h3>
                  <p className="mt-0.5 font-mono text-[11px] font-medium text-brand-gold">
                    {unit.focus}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {unit.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <Suspense fallback={null}>
          <TeamMediaShowcase />
        </Suspense>

        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-border bg-secondary/45 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h3 className="text-xl font-bold text-brand-navy">
              Speak directly with our project team
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Have a project brief ready or want to discuss joining Eight&amp;Eight?
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-3 sm:w-auto">
            <Link
              href="/contact"
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light sm:flex-none"
            >
              Contact Team
              <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
            </Link>
            <Link
              href="/careers"
              className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-white px-5 text-sm font-semibold text-brand-navy hover:bg-secondary sm:flex-none"
            >
              View Careers
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}