import type { MetadataRoute } from 'next';
import { cacheLife, cacheTag } from 'next/cache';
import { siteConfig } from '@/config/site';
import { getPublishedPublicProjects } from '@/lib/public-projects';

function getSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || 'https://eight-eight-rho.vercel.app'
  ).replace(/\/+$/, '');
}

async function getCachedSitemapProjects() {
  'use cache';
  cacheLife('hours');
  cacheTag('public-projects');
  return getPublishedPublicProjects();
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}${siteConfig.routes.home}`, changeFrequency: 'weekly', priority: 1 },
    { url: `${siteUrl}${siteConfig.routes.services}`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${siteUrl}${siteConfig.routes.projects}`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${siteUrl}${siteConfig.routes.requestQuotation}`, changeFrequency: 'monthly', priority: 0.85 },
    { url: `${siteUrl}${siteConfig.routes.bookCall}`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${siteUrl}${siteConfig.routes.about}`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${siteUrl}${siteConfig.routes.team}`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${siteUrl}${siteConfig.routes.careers}`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${siteUrl}${siteConfig.routes.contact}`, changeFrequency: 'monthly', priority: 0.7 },
  ];

  const projects = await getCachedSitemapProjects();
  const projectRoutes: MetadataRoute.Sitemap = projects.map((project) => ({
    url: `${siteUrl}/projects/${project.slug}`,
    lastModified: project.updated_at ? new Date(project.updated_at) : undefined,
    changeFrequency: 'weekly',
    priority: 0.75,
  }));

  return [...staticRoutes, ...projectRoutes];
}