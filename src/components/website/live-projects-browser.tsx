import { ProjectsBrowser } from '@/components/website/projects-browser';
import { getPublishedPublicProjects, toPublicProject } from '@/lib/public-projects';
import { getPublishedWebsiteMedia } from '@/lib/website-media';

export async function LiveProjectsBrowser() {
  const [rows, media] = await Promise.all([
    getPublishedPublicProjects(),
    getPublishedWebsiteMedia({ limit: 120 }),
  ]);

  const photosBySlug = new Map<string, string[]>();
  for (const item of media) {
    if (!item.project_slug || item.media_type !== 'image') continue;
    const list = photosBySlug.get(item.project_slug) ?? [];
    list.push(item.public_url);
    photosBySlug.set(item.project_slug, list);
  }

  const projects = rows.map((row) =>
    toPublicProject(row, photosBySlug.get(row.slug) ?? [])
  );

  return <ProjectsBrowser projects={projects} />;
}