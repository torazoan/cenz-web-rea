const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const originHash = 'c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5';
const load = (r, n) => {
  const p1 = `${dir}/scripts-${r}/files/origins/${originHash}/_next/static/chunks/${n}`;
  const p2 = `${dir}/scripts-${r}/origins/${originHash}/_next/static/chunks/${n}`;
  return fs.readFileSync(fs.existsSync(p1) ? p1 : p2, 'utf8');
};

// 1. LibraryManager error codes & POST action payloads
const lib = load('library', 'fd4667a2a78f2d1b.js');
console.log('=== LIBRARY ERROR SWITCH ===');
const scIdx = lib.indexOf('function sc(e,s)');
console.log(lib.slice(scIdx, scIdx + 900));
console.log('\n=== LIBRARY MUTATION CALLS (action:) ===');
const acts = [...lib.matchAll(/\{action:"[^"]+"[^}]*\}/g)].map(m => m[0]);
for (const a of [...new Set(acts)]) console.log(' ', a);

// 2. Push-to-game error switch & polling
const hist = load('dash', '6486d1dda2e28576.js');
console.log('\n=== PUSH-TO-GAME ERROR SWITCH ===');
const pIdx = hist.indexOf('switch(e.code)');
console.log(hist.slice(pIdx, pIdx + 1200));
console.log('\n=== POLLING INTERVALS ===');
const polIdx = hist.indexOf('I.current?45e3');
console.log(hist.slice(polIdx - 120, polIdx + 250));

// 3. access-check verdicts & eD() destination payload & album query param
const conv = load('dash', 'd3f11319af7c97fd.js');
console.log('\n=== ACCESS-CHECK VERDICTS ===');
const acIdx = conv.indexOf('access_key_dead');
console.log(conv.slice(Math.max(0, acIdx - 300), acIdx + 600));
console.log('\n=== DESTINATION PAYLOAD eD ===');
const edIdx = conv.indexOf('function eD(');
console.log(edIdx >= 0 ? conv.slice(edIdx, edIdx + 350) : conv.match(/eD=[^;]{1,300}/)?.[0]);

// 4. planSlug & pricing hierarchy
const pay = load('dash', '3e5ddc3f739ec513.js');
console.log('\n=== PLAN SLUGS ===');
const psIdx = pay.indexOf('three_months');
if (psIdx >= 0) console.log(pay.slice(Math.max(0, psIdx - 300), psIdx + 600));
console.log('planSlug literals:', [...new Set(pay.match(/["'](?:free|weekly|monthly|three_months|three-months|7days|30days|90days|quarterly)["']/g) || [])]);

// 5. Backup gameHref & storage tiers & orderId regex & KeyForm permissions
const bak2 = load('backup', '33beacc7692fb22f.js');
console.log('\n=== BACKUP gameHref ===');
const ghIdx = bak2.indexOf('gameHref');
console.log(ghIdx >= 0 ? bak2.slice(Math.max(0, ghIdx - 300), ghIdx + 300) : 'not found');
console.log('\n=== BACKUP PERMISSIONS TABLE ===');
const bpIdx = bak2.indexOf('control:');
if (bpIdx >= 0) console.log(bak2.slice(Math.max(0, bpIdx - 300), bpIdx + 800));

const bak = load('backup', '5faa5c8a7f5ab229.js');
console.log('\n=== BACKUP STORAGE orderId REGEX & ADDON ===');
const oiIdx = bak.indexOf('orderId');
console.log(bak.slice(Math.max(0, oiIdx - 200), oiIdx + 400));

// 6. ALBUM_NAME_PATTERN
for (const [r, n] of [['dash', '6486d1dda2e28576.js'], ['dash', '3e5ddc3f739ec513.js'], ['dash', 'c99d971522370276.js'], ['library', '1bb654cc86f63820.js'], ['history', 'bc451191045994fd.js'], ['dash', 'd3f11319af7c97fd.js']]) {
  const c = load(r, n);
  const i = c.indexOf('ALBUM_NAME_PATTERN');
  if (i >= 0) console.log(`\n[ALBUM_NAME_PATTERN in ${r}:${n}]:`, c.slice(Math.max(0, i - 100), i + 250));
}

// 7. Full custom CSS tokens & surfaces
const css = fs.readFileSync(`${dir}/raw-css/request-7_8e0589b1096a92d1.css`, 'utf8');
console.log('\n=== CSS SEMANTIC VARS ===');
const vars = [...new Set(css.match(/--(?:color|font|radius|shadow|background|foreground|card|popover|primary|secondary|muted|accent|destructive|success|warning|border|input|ring|chart|sidebar)[a-z0-9-]*:[^;{}]+/g) || [])];
for (const v of vars.filter(x => !x.includes('initial') && !x.includes('--color-orange') && !x.includes('--color-amber') && !x.includes('--color-green') && !x.includes('--color-emerald'))) {
  console.log(' ', v);
}
console.log('\n=== CSS .surface-glass / .shadow-raised ===');
for (const m of (css.match(/\.(?:surface-glass|shadow-raised|font-heading)[^{]*\{[^}]+\}/g) || [])) console.log(' ', m);
