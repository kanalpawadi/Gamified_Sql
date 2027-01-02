import { defineConfig, loadEnv } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { allQuestions } from './src/data/index';
import { lessons } from './src/data/lessons';
import { ADS } from './src/data/ads';

// The site's public address. Change it here if the site moves to its own domain.
const SITE = 'https://sqlquestbykp.in';

// robots.txt and sitemap.xml tell Google which public pages exist.
function searchFiles(): Plugin {
  return {
    name: 'search-files',
    apply: 'build',
    generateBundle() {
      const pages = ['/', '/learn', ...lessons.map((l) => `/learn/${l.slug}`), '/questions', '/privacy', ...allQuestions.map((q) => `/questions/${q.id}`)];
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}\n</urlset>\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`,
      });
    },
  };
}

// Tells AdSense who owns the site. Does nothing until src/data/ads.ts is filled in.
function adsOwner(): Plugin {
  return {
    name: 'ads-owner',
    apply: 'build',
    transformIndexHtml: () => ADS.publisher
      ? [{ tag: 'meta', attrs: { name: 'google-adsense-account', content: `ca-${ADS.publisher}` }, injectTo: 'head' }]
      : [],
    generateBundle() {
      if (ADS.publisher) this.emitFile({ type: 'asset', fileName: 'ads.txt', source: `google.com, ${ADS.publisher}, DIRECT, f08c47fec0942fa0\n` });
    },
  };
}

// Dev-only: serve the Vercel functions in /api through the Vite dev server so
// `npm run dev` works without `vercel dev`. In production Vercel runs them.
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      Object.assign(process.env, loadEnv(server.config.mode, process.cwd(), ''));
      server.middlewares.use('/api', async (req, res, next) => {
        const name = (req.url ?? '').split('?')[0].replace(/^\/+|\/+$/g, '');
        if (!/^[\w-]+$/.test(name)) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.ts`);
          const handler = mod[req.method ?? 'GET'];
          if (typeof handler !== 'function') { res.statusCode = 405; res.end(); return; }
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const request = new Request(`http://localhost${req.originalUrl ?? req.url}`, {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          });
          const response: Response = await handler(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          server.config.logger.error(`[dev-api] ${(e as Error).stack ?? e}`);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: (e as Error).message }));
        }
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), devApi(), searchFiles(), adsOwner()],
  build: {
    target: 'esnext',
    outDir: 'dist',
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: false,
  }
});
