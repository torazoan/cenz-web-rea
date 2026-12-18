const fs = require('fs');
const path = require('path');

const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const routes = ['dash', 'library', 'album', 'backup', 'account', 'history'];

const seenUrls = new Set();
// Seed with home manifest
const homeM = JSON.parse(fs.readFileSync(`${dir}/scripts-cdp/manifest.json`, 'utf8'));
for (const s of homeM.scripts) seenUrls.add(s.url);

const allApis = new Map(); // api -> Set(route:chunk)
const allActions = new Map(); // id -> {name, where}
const newChunksByRoute = {};
const allChunkTexts = new Map(); // chunkName -> {route, code}

for (const r of routes) {
  const mPath = `${dir}/scripts-${r}/manifest.json`;
  if (!fs.existsSync(mPath)) { console.log('Missing manifest:', r); continue; }
  const m = JSON.parse(fs.readFileSync(mPath, 'utf8'));
  newChunksByRoute[r] = [];
  for (const s of m.scripts) {
    if (!s.url || !s.url.includes('/_next/static/chunks/')) continue;
    if (seenUrls.has(s.url)) continue;
    seenUrls.add(s.url);
    const rel = s.content?.relative_path;
    if (!rel) continue;
    const p1 = path.join(dir, `scripts-${r}`, 'files', rel);
    const p2 = path.join(dir, `scripts-${r}`, rel);
    const full = fs.existsSync(p1) ? p1 : p2;
    if (!fs.existsSync(full)) continue;
    const code = fs.readFileSync(full, 'utf8');
    const name = s.url.split('/').pop();
    allChunkTexts.set(name, { route: r, code, bytes: s.content.bytes, hasMap: !!(s.source?.source_map_url || code.includes('sourceMappingURL')) });

    const apis = [...new Set(code.match(/\/api\/[a-zA-Z0-9_/${}.?=&#%-]+/g) || [])];
    for (const a of apis) {
      const clean = a.replace(/[),;'"`]+$/, '');
      if (!allApis.has(clean)) allApis.set(clean, new Set());
      allApis.get(clean).add(`${r}:${name}`);
    }

    for (const am of code.matchAll(/createServerReference\)\("([a-f0-9]+)"[^)]*,"([^"]+)"\)/g)) {
      allActions.set(am[1], { name: am[2], where: `${r}:${name}` });
    }

    const exports = [...new Set([...code.matchAll(/e\.s\(\[([^\]]+)\]/g)].flatMap(mm => [...mm[1].matchAll(/"([A-Za-z0-9_]+)"/g)].map(x => x[1])))];
    const hasSSE = code.includes('EventSource');
    const hasWS = code.includes('new WebSocket');
    const hasXHR = code.includes('XMLHttpRequest');
    const hasLS = code.includes('localStorage');
    const hasSS = code.includes('sessionStorage');
    const hasCookie = code.includes('document.cookie');
    const flags = [hasSSE&&'SSE', hasWS&&'WS', hasXHR&&'XHR', hasLS&&'localStorage', hasSS&&'sessionStorage', hasCookie&&'cookie'].filter(Boolean);

    newChunksByRoute[r].push({ name, bytes: code.length, apis, flags, exportsCount: exports.length, exports: exports.slice(0, 15) });
  }
}

console.log('=== NEW CHUNKS PER ROUTE ===');
for (const r of routes) {
  console.log(`\n[${r}] (${newChunksByRoute[r]?.length || 0} new):`);
  for (const c of (newChunksByRoute[r] || [])) {
    console.log(`  ${String(c.bytes).padStart(6)} B  ${c.name}  flags=[${c.flags.join(',')}]  apis=${c.apis.length}  exports(${c.exportsCount})=[${c.exports.join(', ')}]`);
  }
}

console.log('\n=== COMPLETE UNIQUE API ENDPOINTS (' + allApis.size + ') ===');
for (const [api, where] of [...allApis.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  console.log(`  ${api.padEnd(72)} <- ${[...where].join(', ')}`);
}

console.log('\n=== ALL SERVER ACTIONS (' + allActions.size + ') ===');
for (const [id, info] of allActions.entries()) {
  console.log(`  ${id}  ${info.name}  (${info.where})`);
}

// Check ordered DataStore presets / CenzMusic / CenzDJLibrary / .cenzbak / Roblox URLs / sourceMappingURL
console.log('\n=== INTERESTING CONSTANTS & EXTERNAL URLS IN AUTH CHUNKS ===');
for (const [name, { route, code, hasMap }] of allChunkTexts.entries()) {
  if (hasMap) console.log(`  [SOURCEMAP] ${route}:${name}`);
  const urls = [...new Set((code.match(/https?:\/\/[a-zA-Z0-9._-]+(?:\/[^"'`\s\\)]*)?/g) || [])
    .filter(u => !/w3\.org|react\.dev|nextjs\.org|mozilla\.org|radix|floating-ui|example\.com|github\.com/.test(u)))];
  if (urls.length) console.log(`  [URLS ${route}:${name}]: ${urls.join(', ')}`);
  if (code.includes('CenzMusic') || code.includes('CenzDJLibrary') || code.includes('cenzbak')) {
    const m = code.match(/.{0,60}(?:CenzMusic|CenzDJLibrary|cenzbak).{0,60}/g) || [];
    console.log(`  [CENZ ${route}:${name}]:`);
    for (const x of m.slice(0, 6)) console.log('    ', x);
  }
  if (code.includes('localStorage') || code.includes('sessionStorage')) {
    const m = code.match(/(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\([^)]+\)/g) || [];
    if (m.length) console.log(`  [STORAGE ${route}:${name}]: ${[...new Set(m)].join(' | ')}`);
  }
  if (code.includes('document.cookie')) {
    const m = code.match(/.{0,40}document\.cookie.{0,40}/g) || [];
    console.log(`  [COOKIE ${route}:${name}]: ${m.slice(0, 3).join(' | ')}`);
  }
}

// Save a clean summary of fetch methods for every API call across auth chunks
console.log('\n=== HTTP METHODS ON /api/ CALLS ===');
const methodHits = new Set();
for (const [name, { route, code }] of allChunkTexts.entries()) {
  for (const m of code.matchAll(/fetch\((`[^`]*\/api\/[^`]*`|"[^"]*\/api\/[^"]*")(?:,\s*\{([^}]{0,220})\})?/g)) {
    const url = m[1].slice(1, -1);
    const opts = m[2] || '';
    const meth = (opts.match(/method:\s*["']([A-Z]+)["']/) || [])[1] || (opts.includes('method:') ? 'DYNAMIC' : 'GET');
    methodHits.add(`${meth.padEnd(7)} ${url.padEnd(65)} (${route}:${name})`);
  }
}
for (const h of [...methodHits].sort()) console.log(' ', h);
