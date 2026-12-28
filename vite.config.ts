import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Service worker su šio build failų sąrašu: atidarius vieną kartą, programa atsidaro ir be ryšio.
 * Į podėlį patenka tik pati programa – API atsakymai (kliento duomenys) niekada.
 */
function beRysio(): Plugin {
  return {
    name: 'be-rysio',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const santrauka = createHash('sha256');
      const viesi = readdirSync('public');
      for (const f of viesi) santrauka.update(readFileSync(`public/${f}`));
      for (const x of Object.values(bundle)) santrauka.update(x.type === 'chunk' ? x.code : x.source);
      const failai = ['./', ...[...Object.keys(bundle), ...viesi].filter((f) => f !== 'index.html')];
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const VERSIJA = 'mechanikas-${santrauka.digest('hex').slice(0, 12)}';
const FAILAI = ${JSON.stringify(failai)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSIJA)
  .then((c) => c.addAll(FAILAI.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((visi) => Promise.all(visi.filter((k) => k.startsWith('mechanikas-') && k !== VERSIJA).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  const podelyje = (k) => caches.match(k, { cacheName: VERSIJA, ignoreSearch: true, ignoreVary: true });
  // Puslapis – pirma iš tinklo, kad naujinimai ateitų iš karto; kiti failai turi turinio santraukas varduose.
  e.respondWith(e.request.mode === 'navigate'
    ? fetch(e.request).catch(() => podelyje('./'))
    : podelyje(e.request).then((r) => r ?? fetch(e.request)));
});
`,
      });
    },
  };
}

export default defineConfig({
  base: './',
  // Serverio režimas: sąsaja ir API tame pačiame adrese, todėl nereikia CORS ir silpnesnio CSP.
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
  plugins: [beRysio()],
});
