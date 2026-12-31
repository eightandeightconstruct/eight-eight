import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  HardHat,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { CAREER_OPENINGS } from '@/config/company';

export const metadata: Metadata = {
  title: 'Careers',
  description:
    'Join Eight&Eight across civil engineering, site supervision, quantity surveying, MEP, and project operations.',
};

const WORKPLACE_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Safety-First Standards',
    text: 'Every site operates around clear safety discipline, proper preparation, and mutual respect across trades.',
  },
  {
    icon: HardHat,
    title: 'Real Field Responsibility',
    text: 'Work closely with drawings, site diaries, material controls, and tangible engineering execution.',
  },
  {
    icon: Briefcase,
    title: 'Multi-Disciplinary Growth',
    text: 'Gain exposure across building construction, civil works, MEP coordination, finishing, and maintenance.',
  },
] as const;

export default function CareersPage() {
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
            Careers
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
            Build work you can put your name behind.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
            We value disciplined engineers, dependable site supervisors, quantity
            surveyors, and coordinators who care about clean workmanship and accountability.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-5 md:grid-cols-3">
          {WORKPLACE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-border bg-white p-6"
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-brand-navy text-brand-gold">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-lg font-bold text-brand-navy">{item.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {item.text}
                </p>
              </div>
            );
          })}
        </div>

        {CAREER_OPENINGS.length > 0 ? (
          <section className="space-y-6">
            <h2 className="text-2xl font-bold text-brand-navy">Open Positions</h2>
            <div className="grid gap-5 md:grid-cols-2">
              {CAREER_OPENINGS.map((role) => (
                <article
                  key={role.id}
                  className="flex flex-col rounded-2xl border border-border bg-white p-6 transition-shadow hover:shadow-md"
                >
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-gold">
                    {role.department} &middot; {role.employmentType}
                  </p>
                  <h3 className="mt-1.5 text-xl font-bold text-brand-navy">{role.title}</h3>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    {role.location}
                  </p>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">
                    {role.summary}
                  </p>
                  <div className="mt-5 border-t border-border pt-4">
                    <Link
                      href="/contact"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-navy hover:text-brand-gold"
                    >
                      Apply / Inquire
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <section className="rounded-2xl border border-border bg-secondary/40 p-6 sm:p-10">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="space-y-3 lg:col-span-8">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-gold">
                  Expressions of Interest
                </p>
                <h2 className="text-2xl font-bold text-brand-navy sm:text-3xl">
                  Always glad to meet skilled builders &amp; engineers.
                </h2>
                <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                  There are no publicly listed vacancies today, but we keep a strong
                  network of experienced professionals for upcoming project mobilizations.
                  Send a brief introduction highlighting your discipline and location.
                </p>
                <ul className="grid gap-2 pt-1 text-xs text-brand-charcoal sm:grid-cols-2 sm:text-sm">
                  {[
                    'Civil & Structural Engineers',
                    'Site Supervisors & Foremen',
                    'Quantity Surveyors & Estimators',
                    'MEP & Finishing Specialists',
                  ].map((discipline) => (
                    <li key={discipline} className="flex items-center gap-2">
                      <CheckCircle2
                        className="size-4 shrink-0 text-brand-gold"
                        aria-hidden="true"
                      />
                      <span>{discipline}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-4 lg:text-right">
                <Link
                  href="/contact"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand-navy px-6 text-sm font-bold text-white hover:bg-brand-navy-light lg:w-auto"
                >
                  Send Your Profile
                  <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}