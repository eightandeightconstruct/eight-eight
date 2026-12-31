import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Eight&Eight Portal',
    short_name: 'Eight&Eight',
    description: 'Eight&Eight Construction operations and field management portal',
    start_url: '/portal/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#0f2342',
    theme_color: '#0f2342',
    icons: [
      {
        src: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}