import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'VAXI OS — The Operating System for Intelligence',
    short_name: 'VAXI OS',
    description: 'Build. Learn. Automate. Scale.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#050816',
    theme_color: '#050816',
    categories: ['productivity', 'education', 'business'],
    icons: [
      { src: '/vaxi-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/vaxi-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  };
}
