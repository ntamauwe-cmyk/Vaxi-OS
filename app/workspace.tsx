'use client';

import { useEffect, type ReactNode } from 'react';
import Script from 'next/script';
import { motion, useReducedMotion } from 'framer-motion';
import { useDispatch } from 'react-redux';
import type { AppDispatch } from '../lib/store';
import { addActivity, setActiveView, setCommandBarOpen } from '../lib/store';
import { Button } from '../components/ui/button';

export function Workspace({
  markup, apiBase, academyCatalogUrl = process.env.NEXT_PUBLIC_VAXI_ACADEMY_FUNCTION_URL ?? '', supabasePublishableKey = process.env.NEXT_PUBLIC_VAXI_SUPABASE_PUBLISHABLE_KEY ?? '', oidcIssuer, oidcClientId, oidcAudience, oidcResource, oidcScope, oidcRedirectUri,
}: { markup: string; apiBase: string; academyCatalogUrl?: string; supabasePublishableKey?: string; oidcIssuer: string; oidcClientId: string; oidcAudience: string; oidcResource: string; oidcScope: string; oidcRedirectUri: string }) {
  const reduceMotion = useReducedMotion();
  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then(() => dispatch(addActivity('Offline workspace shell registered')))
        .catch(() => dispatch(addActivity('Offline shell registration unavailable')));
    }
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const navigation = target.closest<HTMLElement>('[data-view], [data-go]');
      if (navigation) {
        const view = navigation.dataset.view || navigation.dataset.go;
        if (view) dispatch(setActiveView(view));
      }
      if (target.closest('#commandOpen, #footerCommand')) dispatch(setCommandBarOpen(true));
      if (target.closest('[data-command-view], [data-create]')) dispatch(setCommandBarOpen(false));
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') dispatch(setCommandBarOpen(true));
      if (event.key === 'Escape') dispatch(setCommandBarOpen(false));
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [dispatch]);

  return (
    <>
      <Button asChild variant="primary" size="sm" className="skip-to-workspace"><a href="#mainContent">Skip to workspace</a></Button>
      <motion.div
        className="legacy-workspace min-h-screen"
        data-vaxi-api-base={apiBase}
        data-vaxi-academy-catalog-url={academyCatalogUrl}
        data-vaxi-supabase-publishable-key={supabasePublishableKey}
        data-oidc-issuer={oidcIssuer}
        data-oidc-client-id={oidcClientId}
        data-oidc-audience={oidcAudience}
        data-oidc-resource={oidcResource}
        data-oidc-scope={oidcScope}
        data-oidc-redirect-uri={oidcRedirectUri}
        initial={reduceMotion ? false : { opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduceMotion ? { duration: 0 } : { duration: 0.24, ease: 'easeOut' }}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
      <Script src="/legacy/app.js?v=5" strategy="afterInteractive" type="module" onReady={() => { dispatch(addActivity('VAXI workspace interface loaded')); }} />
      <link rel="stylesheet" href="/legacy/vaxi.css?v=4" />
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    </>
  );
}
