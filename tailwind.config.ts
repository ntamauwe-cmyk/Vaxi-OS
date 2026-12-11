import type { Config } from 'tailwindcss';

const config = {
  content: ['./app/**/*.{js,ts,jsx,tsx,mdx}', './components/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        vaxi: {
          background: '#050816',
          secondary: '#0B1020',
          surface: '#121826',
          border: '#232D42',
          accent: '#7C3AED',
          blue: '#3B82F6',
          success: '#10B981',
          warning: '#F59E0B',
          danger: '#EF4444',
          secondaryText: '#B8C2D1',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['SF Pro Display', 'Inter', 'sans-serif'],
        mono: ['IBM Plex Mono', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config;

export default config;
