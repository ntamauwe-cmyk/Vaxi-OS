import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { Providers } from './Providers';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://vaxi-os.com'),
  title: 'VAXI OS — The Operating System for Intelligence',
  description: 'Build. Learn. Automate. Scale. VAXI OS unifies AI models, agents, learning, research, automation, knowledge, and enterprise operations.',
  applicationName: 'VAXI OS',
};

export const viewport: Viewport = {
  themeColor: '#050816',
  colorScheme: 'dark light',
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <AppRouterCacheProvider options={{ enableCssLayer: true, nonce }}>
          <Providers>{children}</Providers>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
