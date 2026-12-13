import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const html = await readFile(join(root, 'index.html'), 'utf8');
const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);

if (!bodyMatch || !styleMatch) {
  throw new Error('The existing VAXI workspace body or design styles could not be found.');
}

const output = join(root, 'public', 'legacy');
await mkdir(output, { recursive: true });
const body = bodyMatch[1].replace(/\s*<script\s+type=["']module["'][^>]*>\s*<\/script>\s*/gi, '');
const offlineDocument = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#050816" />
  <meta name="description" content="VAXI OS offline workspace. Drafts are saved in this browser." />
  <title>VAXI OS — Offline workspace</title>
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="stylesheet" href="/legacy/vaxi.css" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
</head>
<body>
${body}
<script src="/legacy/app.js?v=4" type="module"></script>
</body>
</html>`;
await Promise.all([
  writeFile(join(output, 'body.html'), body, 'utf8'),
  writeFile(join(output, 'vaxi.css'), styleMatch[1], 'utf8'),
  copyFile(join(root, 'app.js'), join(output, 'app.js')),
  writeFile(join(root, 'public', 'offline.html'), offlineDocument, 'utf8'),
]);
