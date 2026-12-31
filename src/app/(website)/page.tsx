import { Suspense } from 'react';
import Link from 'next/link';
import {
  HeroMediaBackdrop,
  SiteGallerySection,
} from '@/components/website/website-media-slots';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  HardHat,
  Mail,
  MapPin,
  Phone,
  Quote,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ProjectCard } from '@/components/website/project-card';
import { ServiceIcon } from '@/components/website/service-icon';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  CLIENT_TESTIMONIALS,
  COMPANY_CONTACT,
  COMPANY_SERVICES,
  COMPANY_STATS,
  PUBLIC_PROJECTS,
  WHY_CHOOSE_ITEMS,
} from '@/config/company';
import { siteConfig } from '@/config/site';

export default function HomePage() {
  const featuredProjects = PUBLIC_PROJECTS.filter((p) => p.featured);
  const completedProjects = PUBLIC_PROJECTS.filter((p) => p.status === 'Completed');
  const ongoingProjects = PUBLIC_PROJECTS.filter((p) => p.status === 'Ongoing');

  return (
    <div>
      {/* 1. Premium Hero Section */}
      <section className="relative overflow-hidden bg-brand-navy text-white">
        <Suspense fallback={null}>
          <HeroMediaBackdrop />
        </Suspense>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <p className="inline-flex items-center gap-2 rounded-full border border-brand-gold/40 bg-brand-gold/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-brand-gold">
                <span className="inline-block size-2 rotate-45 bg-brand-gold" aria-hidden="true" />
                {siteConfig.shortTagline}
              </p>
              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Built on discipline. Delivered with complete site visibility.
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Eight&amp;Eight delivers multi-disciplinary construction, civil engineering,
                and infrastructure execution—supported by structured field supervision,
                quality inspections, and clear project administration.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={siteConfig.routes.requestQuotation}
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-brand-gold px-6 text-sm font-bold text-brand-navy transition-colors hover:bg-amber-400"
                >
                  Request a Quotation
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href={siteConfig.routes.projects}
                  className="inline-flex h-11 items-center rounded-md border border-white/30 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  Explore Projects
                </Link>
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="rounded-xl border border-white/15 bg-white/5 p-6 backdrop-blur-sm">
                <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
                  Operational Framework
                </p>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="rounded-lg border border-white/10 bg-brand-navy-light/80 px-4 py-3">
                    <p className="font-semibold text-white">Executive Oversight</p>
                    <p className="text-xs text-slate-300">CEO (Super Admin)</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-brand-navy-light/80 px-4 py-3">
                    <p className="font-semibold text-white">Operations &amp; Controls</p>
                    <p className="text-xs text-slate-300">Admin (Manager + Secretary)</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-brand-navy-light/80 px-4 py-3">
                    <p className="font-semibold text-white">Field Execution</p>
                    <p className="text-xs text-slate-300">Site Supervisors</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Suspense fallback={null}>
        <SiteGallerySection />
      </Suspense>

      {/* 2. Company Introduction */}
      <section className="border-b border-border bg-secondary/50">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-12 md:items-center">
            <div className="md:col-span-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
                Introduction
              </p>
              <h2 className="mt-1 text-2xl font-bold">{siteConfig.vision}</h2>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base md:col-span-8">
              Eight&amp;Eight brings construction execution, engineering supervision,
              procurement tracking, inspections, and financial accountability into one
              disciplined operating system—ensuring clients receive dependable delivery and
              leadership retains real-time oversight of every site.
            </p>
          </div>
        </div>
      </section>

      {/* 3. About Eight&Eight */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
              About Eight&amp;Eight
            </p>
            <h2 className="text-3xl font-bold sm:text-4xl">
              Practical engineering paired with accountable site management.
            </h2>
            <p className="leading-relaxed text-muted-foreground">
              Company profile summary, founding background, and verified corporate
              credentials will populate here once official Eight&amp;Eight materials are
              supplied. Our platform is structured around strict reporting discipline,
              documented site inspections, and clear project ownership from planning to
              handover.
            </p>
            <Link
              href={siteConfig.routes.about}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-navy hover:text-brand-gold"
            >
              Read more about Eight&amp;Eight
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="lg:col-span-5">
            <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border border-dashed border-brand-navy/25 bg-brand-concrete/40 p-8 text-center">
              <HardHat className="size-10 text-brand-navy/60" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-brand-navy">
                Corporate photography slot
              </p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Awaiting approved Eight&amp;Eight team or active-site photography via
                Supabase Storage.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Construction Services */}
      <section className="border-y border-border bg-secondary/40 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
                Construction Services
              </p>
              <h2 className="mt-1 text-3xl font-bold">
                Fourteen core construction &amp; engineering disciplines
              </h2>
            </div>
            <Link
              href={siteConfig.routes.services}
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-navy hover:text-brand-gold"
            >
              All services
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {COMPANY_SERVICES.slice(0, 6).map((service) => (
              <Card key={service.slug} className="border-border bg-white transition-shadow hover:shadow-sm">
                <CardHeader className="pb-2">
                  <div className="mb-2 flex size-10 items-center justify-center rounded-md bg-brand-navy text-brand-gold">
                    <ServiceIcon name={service.icon} className="size-5" />
                  </div>
                  <CardTitle className="text-lg">{service.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {service.summary}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 5, 6, 7. Featured, Completed & Ongoing Projects */}
      <section className="mx-auto max-w-7xl space-y-14 px-4 py-16 sm:px-6 lg:px-8">
        <div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
                Project Portfolio
              </p>
              <h2 className="mt-1 text-3xl font-bold">Featured Projects</h2>
            </div>
            <Link
              href={siteConfig.routes.projects}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-navy hover:text-brand-gold"
            >
              Browse portfolio
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-6">
            {featuredProjects.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {featuredProjects.map((project) => (
                  <ProjectCard key={project.slug} project={project} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Building2 className="size-5" aria-hidden="true" />}
                title="Featured projects awaiting verified company data"
                description="Real project titles, locations, descriptions, and approved photos will appear here once supplied and approved for public display."
              />
            )}
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <h3 className="text-xl font-bold">Completed Projects</h3>
            {completedProjects.length > 0 ? (
              <div className="grid gap-4">
                {completedProjects.slice(0, 2).map((project) => (
                  <ProjectCard key={project.slug} project={project} />
                ))}
              </div>
            ) : (
              <EmptyState
                title="No completed projects published yet"
                description="Verified completed works will populate automatically from published portfolio records."
              />
            )}
          </div>

          <div className="space-y-4">
            <h3 className="text-xl font-bold">Ongoing Projects</h3>
            {ongoingProjects.length > 0 ? (
              <div className="grid gap-4">
                {ongoingProjects.slice(0, 2).map((project) => (
                  <ProjectCard key={project.slug} project={project} />
                ))}
              </div>
            ) : (
              <EmptyState
                title="No ongoing projects published yet"
                description="Active public-facing builds will display here once approved by Admin."
              />
            )}
          </div>
        </div>
      </section>

      {/* 8. Why Choose Eight&Eight */}
      <section className="bg-brand-navy py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
              Why Choose Eight&amp;Eight
            </p>
            <h2 className="mt-1 text-3xl font-bold text-white">
              Engineered accountability from site ground to final handover.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {WHY_CHOOSE_ITEMS.map((item) => (
              <div
                key={item.title}
                className="rounded-lg border border-white/10 bg-brand-navy-light/70 p-6"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    className="mt-0.5 size-5 shrink-0 text-brand-gold"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-lg font-semibold text-white">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                      {item.description}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Company Statistics */}
      <section className="border-b border-border bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-center text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Company Statistics
          </p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {COMPANY_STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-border bg-secondary/30 p-6 text-center"
              >
                <p className="font-heading text-3xl font-extrabold text-brand-navy">
                  {stat.value ?? '—'}
                </p>
                <p className="mt-1 text-sm font-semibold text-brand-charcoal">
                  {stat.label}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{stat.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 10. Client Testimonials */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Client Testimonials
          </p>
          <h2 className="mt-1 text-3xl font-bold">Verified Client Perspectives</h2>
        </div>

        <div className="mt-8">
          {CLIENT_TESTIMONIALS.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-3">
              {CLIENT_TESTIMONIALS.map((item) => (
                <Card key={item.id} className="border-border">
                  <CardContent className="space-y-4 pt-6">
                    <Quote className="size-6 text-brand-gold" aria-hidden="true" />
                    <p className="text-sm leading-relaxed text-brand-charcoal">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                    <div className="border-t border-border pt-3 text-xs">
                      <p className="font-semibold text-brand-navy">{item.author}</p>
                      <p className="text-muted-foreground">
                        {item.role}, {item.organization}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Quote className="size-5" aria-hidden="true" />}
              title="Testimonials slot ready for verified client quotes"
              description="No placeholder or fabricated reviews are displayed. Approved client statements will appear here once supplied."
            />
          )}
        </div>
      </section>

      {/* 11. Request a Quotation Callout */}
      <section className="border-y border-border bg-brand-gold-soft/60 py-14">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-navy/80">
              Start a Conversation
            </p>
            <h2 className="text-2xl font-bold sm:text-3xl">
              Planning a construction, renovation, or civil engineering project?
            </h2>
            <p className="text-sm text-brand-charcoal/80">
              Share your scope, location, and timeline to request a formal project quotation.
            </p>
          </div>
          <Link
            href={siteConfig.routes.requestQuotation}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md bg-brand-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-navy-light"
          >
            Request a Quotation
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 12. Contact Information Summary (13. Footer renders via layout) */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-5 md:grid-cols-3">
          <div className="flex items-start gap-3 rounded-lg border border-border p-5">
            <MapPin className="mt-0.5 size-5 shrink-0 text-brand-gold" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-brand-navy">Office Address</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {COMPANY_CONTACT.address || 'Pending official address update'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-border p-5">
            <Phone className="mt-0.5 size-5 shrink-0 text-brand-gold" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-brand-navy">Phone</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {COMPANY_CONTACT.phone || 'Pending official phone update'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-border p-5">
            <Mail className="mt-0.5 size-5 shrink-0 text-brand-gold" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-brand-navy">Email</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {COMPANY_CONTACT.email || 'Pending official email update'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}