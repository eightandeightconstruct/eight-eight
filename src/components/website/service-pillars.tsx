'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  ChevronDown,
  Compass,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { COMPANY_SERVICES, type ServiceCategory } from '@/config/company';

interface PillarDef {
  id: string;
  num: string;
  title: string;
  shortLine: string;
  category: ServiceCategory;
  icon: typeof Building2;
}

const PILLARS: readonly PillarDef[] = [
  {
    id: 'build',
    num: '01',
    title: 'Build',
    shortLine: 'Homes, commercial & civil',
    category: 'Core Build',
    icon: Building2,
  },
  {
    id: 'design',
    num: '02',
    title: 'Design',
    shortLine: 'Architecture & structure',
    category: 'Engineering & Design',
    icon: Compass,
  },
  {
    id: 'finishing',
    num: '03',
    title: 'Finishing',
    shortLine: 'MEP, interiors & facades',
    category: 'MEP & Finishing',
    icon: Layers,
  },
  {
    id: 'oversight',
    num: '04',
    title: 'Oversight',
    shortLine: 'Management & advisory',
    category: 'Advisory & Upkeep',
    icon: ShieldCheck,
  },
] as const;

export function ServicePillars() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const activePillar = PILLARS.find((p) => p.id === activeId) ?? null;
  const subServices = activePillar
    ? COMPANY_SERVICES.filter((s) => s.category === activePillar.category)
    : [];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          const selected = pillar.id === activeId;
          const count = COMPANY_SERVICES.filter(
            (s) => s.category === pillar.category
          ).length;

          return (
            <button
              key={pillar.id}
              type="button"
              onClick={() =>
                setActiveId((prev) => (prev === pillar.id ? null : pillar.id))
              }
              aria-expanded={selected}
              className={`group flex flex-col justify-between rounded-[1.5rem] p-4 text-left transition-all duration-200 sm:p-5 ${
                selected
                  ? 'border border-[#0E1318] bg-[#0E1318] text-white shadow-xl shadow-slate-900/15'
                  : 'ee-glass hover:-translate-y-0.5 hover:border-brand-gold/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                    selected
                      ? 'bg-brand-gold text-[#0E1318]'
                      : 'bg-slate-900/5 text-[#0E1318]'
                  }`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span
                  className={`font-mono text-[10px] tracking-[0.14em] ${
                    selected ? 'text-brand-gold' : 'text-slate-400'
                  }`}
                >
                  {pillar.num}
                </span>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between gap-1">
                  <h3
                    className={`font-heading text-base font-bold sm:text-lg ${
                      selected ? 'text-white' : 'text-[#0E1318]'
                    }`}
                  >
                    {pillar.title}
                  </h3>
                  <ChevronDown
                    className={`size-4 transition-transform duration-200 ${
                      selected ? 'rotate-180 text-brand-gold' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p
                  className={`mt-1 text-xs ${
                    selected ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {pillar.shortLine}
                </p>
                <p
                  className={`mt-2.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                    selected ? 'text-brand-gold' : 'text-[#9A7210]'
                  }`}
                >
                  {selected ? 'Hide' : `View ${count} scopes`}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {activePillar ? (
        <div className="ee-glass-strong ee-reveal rounded-[1.5rem] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9A7210]">
              {activePillar.title} &middot; Sub-services
            </span>
            <Link
              href="/services"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E1318] hover:text-[#9A7210]"
            >
              All services
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {subServices.map((service) => (
              <Link
                key={service.slug}
                href={`/request-quotation?service=${service.slug}`}
                className="group flex items-center justify-between gap-3 rounded-full border border-slate-200/80 bg-white/85 px-4 py-2.5 transition-all hover:border-brand-gold/60 hover:bg-white"
              >
                <span className="truncate text-xs font-semibold text-[#0E1318]">
                  {service.title}
                </span>
                <ArrowUpRight
                  className="size-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#9A7210]"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}