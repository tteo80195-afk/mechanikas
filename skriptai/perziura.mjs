// Vieno failo versija privačiai peržiūrai ribotame rėmelyje: be service worker, manifesto ir išorinių failų.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

process.env.VITE_PERZIURA = '1';
const { output } = await build({ logLevel: 'warn', build: { write: false, modulePreload: false } });
const js = output.filter((x) => x.type === 'chunk');
const css = output.filter((x) => x.type === 'asset' && x.fileName.endsWith('.css'));
if (js.length !== 1 || css.length !== 1) throw new Error(`Tikėtasi vieno JS ir vieno CSS, gauta ${js.length} ir ${css.length}.`);

const app = readFileSync('index.html', 'utf8').match(/<body>([\s\S]*)<script[\s\S]*<\/body>/)[1].trim();
const puslapis = `<!doctype html>
<html lang="lt">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mechanikas</title>
<meta name="claude:search" content="Mechanikas: transparent car repair case prototype in Lithuanian. A driver records estimates, approvals, extra work, bills and photos; demo garages are invented. Looks like a phone app. Also called remonto byla.">
<style>${String(css[0].source).replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body>
${app}
<script type="module">${js[0].code.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`;
mkdirSync('dist-perziura', { recursive: true });
writeFileSync('dist-perziura/index.html', puslapis);
console.log(`dist-perziura/index.html, ${Math.round(puslapis.length / 1024)} KB`);
