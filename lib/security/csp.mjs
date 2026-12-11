export function buildContentSecurityPolicy(nonce, development = false, configuredConnectOrigins = []) {
  const scriptSources = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (development) scriptSources.push("'unsafe-eval'");
  const connectOrigins = [...new Set(configuredConnectOrigins.flatMap((value) => {
    try {
      const url = new URL(value);
      if (url.username || url.password || url.protocol !== 'https:' && !(development && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) return [];
      return [url.origin];
    } catch {
      return [];
    }
  }))];

  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    `style-src-elem 'self' 'nonce-${nonce}' https://fonts.googleapis.com`,
    "style-src-attr 'unsafe-inline'",
    "font-src 'self' https://fonts.gstatic.com data:",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co ${connectOrigins.join(' ')}`.trim(),
    "img-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    ...(!development ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

export function buildOfflineContentSecurityPolicy() {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "style-src-attr 'unsafe-inline'",
    "font-src 'self' https://fonts.gstatic.com data:",
    "connect-src 'self'",
    "img-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join('; ');
}
