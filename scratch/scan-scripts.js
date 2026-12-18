const fs = require('fs');
const path = require('path');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';

// 1. Read manifest and list all exported JS files + classify them
const manifest = JSON.parse(fs.readFileSync(`${dir}/scripts-cdp/manifest.json`, 'utf8'));
console.log('=== EXPORTED SCRIPTS MANIFEST (' + manifest.scripts.length + ') ===');
for (const s of manifest.scripts) {
  const rel = s.content?.relative_path;
  const full = rel ? path.join(dir, 'scripts-cdp', 'files', rel) : null;
  let code = '';
  if (full && fs.existsSync(full)) code = fs.readFileSync(full, 'utf8');
  else if (rel) {
    const alt = path.join(dir, 'scripts-cdp', rel);
    if (fs.existsSync(alt)) code = fs.readFileSync(alt, 'utf8');
  }
  // Check vendor fingerprints
  const tags = [];
  if (code.includes('TURBOPACK')) tags.push('turbopack');
  if (code.includes('react.transitional.element') || code.includes('__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE')) tags.push('react19');
  if (code.includes('react-dom')) tags.push('react-dom');
  const nextVer = code.match(/version="(\d+\.\d+\.\d+[^"]*)"/) || code.match(/window\.next=\{version:"([^"]+)"/);
  if (nextVer) tags.push('next:' + nextVer[1]);
  const reactVer = code.match(/t\.version="(\d+\.\d+\.\d+[^"]*)"/);
  if (reactVer) tags.push('v:' + reactVer[1]);
  if (code.includes('NextIntlClientProvider') || code.includes('IntlProvider') || code.includes('use-intl')) tags.push('next-intl');
  if (code.includes('next-auth') || code.includes('auth/signin') || code.includes('auth/session') || code.includes('better-auth')) tags.push('auth');
  if (code.includes('lucide')) tags.push('lucide');
  if (code.includes('framer-motion') || code.includes('motion')) tags.push('motion?');
  if (code.includes('sonner') || code.includes('toast')) tags.push('toast?');
  if (code.includes('cenz') || code.includes('Cenz') || code.includes('CENZ')) tags.push('FIRST-PARTY:cenz');
  if (code.includes('discord') || code.includes('Discord')) tags.push('discord');
  if (code.includes('roblox') || code.includes('Roblox')) tags.push('roblox');
  if (code.includes('midtrans') || code.includes('Midtrans') || code.includes('qris')) tags.push('midtrans');
  if (code.includes('cloudflare') || code.includes('rocket-loader')) tags.push('cloudflare');
  if (code.includes('sourceMappingURL')) tags.push('HAS_SOURCEMAP');

  // Extract Turbopack module count (patterns like ,12345,( or ,12345,e=>)
  const modIds = [...new Set(code.match(/(?:^|[,\[])(\d{4,6}),(?:e|t|function|\()/g) || [])];
  console.log(
    String(s.content?.bytes ?? 0).padStart(7),
    s.content?.state.padEnd(8),
    (s.url || '').replace('https://beta.cenzstudio.com', '').slice(0, 58).padEnd(58),
    `mods:${modIds.length}`.padEnd(8),
    tags.join(', ')
  );
}

// 2. Also inspect ff1a16fafef87110.js / check missing ones and extract CSS
const home = JSON.parse(fs.readFileSync(`${dir}/evidence-home.json`, 'utf8'));
const items = home.records[0].normalized_result.events.items;
const reqMap = new Map();
for (const e of items) if (e.kind === 'request') reqMap.set(e.transaction_id, e);
fs.mkdirSync(`${dir}/raw-css`, { recursive: true });
console.log('\n=== CSS CHUNKS ===');
for (const e of items) {
  if (e.kind === 'network-content' && e.phase === 'response') {
    const r = reqMap.get(e.transaction_id);
    if (!r) continue;
    const u = r.url?.url || r.url;
    if (r.resource_type === 'stylesheet' || r.resource_type === 'fetch') {
      const content = e.body?.encoding === 'base64' ? Buffer.from(e.body.content, 'base64').toString('utf8') : e.body?.content;
      const fname = `${e.transaction_id}_${u.split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      fs.writeFileSync(`${dir}/raw-css/${fname}`, content || '');
      console.log(e.transaction_id, r.resource_type, e.body?.bytes, fname);
    }
  }
}

// 3. Check exact Next.js & React version across all exported files
console.log('\n=== FIRST-PARTY & INTERESTING STRINGS IN ALL SCRIPTS ===');
for (const s of manifest.scripts) {
  const rel = s.content?.relative_path;
  if (!rel) continue;
  const full = fs.existsSync(path.join(dir, 'scripts-cdp', 'files', rel))
    ? path.join(dir, 'scripts-cdp', 'files', rel)
    : path.join(dir, 'scripts-cdp', rel);
  if (!fs.existsSync(full)) continue;
  const code = fs.readFileSync(full, 'utf8');
  const shortUrl = (s.url || '').replace('https://beta.cenzstudio.com', '');
  if (shortUrl.includes('cdn-cgi')) continue;
  const hits = [
    ...new Set([
      ...(code.match(/["'`]\/(?:api|auth|login|dashboard|convert|history|roblox|subscription|billing|admin|backup|library|album|join-discord|privacy|terms)[^"'`\s\\]*/g) || []),
      ...(code.match(/https?:\/\/[a-zA-Z0-9._-]+(?:\/[^"'`\s\\)]*)?/g) || []).filter(u => !u.includes('w3.org') && !u.includes('react.dev') && !u.includes('nextjs.org') && !u.includes('mozilla.org') && !u.includes('github.com/facebook') && !u.includes('reactjs.org') && !u.includes('example.com')),
      ...(code.match(/next\.js|Next\.js|\d+\.\d+\.\d+-canary\.\d+/gi) || []),
      ...(code.match(/NEXT_PUBLIC_[A-Z0-9_]+/g) || [])
    ])
  ];
  if (hits.length > 0) {
    console.log(`\n[${shortUrl}] (${code.length} bytes):`);
    for (const h of hits.slice(0, 40)) console.log('  ', h.slice(0, 140));
  }
}
