import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Building2, Calendar, MapPin } from 'lucide-react';
import { StatusBadge } from '@/components/shared/status-badge';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import type { PublicProject } from '@/config/company';

export function ProjectCard({ project }: { project: PublicProject }) {
  return (
    <Card className="flex h-full flex-col overflow-hidden border-border transition-shadow hover:shadow-md">
      <div className="relative flex aspect-[16/10] items-center justify-center bg-brand-navy/95 text-brand-gold/80">
        {(() => {
          const coverPhoto = project.photoUrls[0];
          return coverPhoto ? (
            <Image
              src={coverPhoto}
              alt={project.title}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover"
            />
          ) : (
          <div className="flex flex-col items-center gap-2 text-center">
            <Building2 className="size-8" aria-hidden="true" />
            <span className="text-xs uppercase tracking-widest text-slate-300">
              Photograph pending upload
            </span>
          </div>
          );
        })()}
        <div className="absolute top-3 left-3">
          <StatusBadge status={project.status} className="bg-white/95" />
        </div>
      </div>

      <CardHeader className="pb-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">
          {project.category}
        </p>
        <CardTitle className="text-lg">{project.title}</CardTitle>
      </CardHeader>

      <CardContent className="flex-1 space-y-2 text-sm text-muted-foreground">
        <p className="flex items-center gap-1.5">
          <MapPin className="size-3.5 shrink-0 text-brand-navy" aria-hidden="true" />
          <span>{project.location}</span>
        </p>
        {project.startDate ? (
          <p className="flex items-center gap-1.5">
            <Calendar className="size-3.5 shrink-0 text-brand-navy" aria-hidden="true" />
            <span>
              {project.startDate}
              {project.completionDate ? ` — ${project.completionDate}` : ''}
            </span>
          </p>
        ) : null}
        <p className="line-clamp-3 pt-1 leading-relaxed">{project.description}</p>
      </CardContent>

      <CardFooter className="border-t border-border/60 pt-4">
        <Link
          href={`/projects/${project.slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-navy hover:text-brand-gold"
        >
          View project details
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </CardFooter>
    </Card>
  );
}