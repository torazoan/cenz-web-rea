const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const originHash = 'c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5';

const loadChunk = (route, name) => {
  const p1 = `${dir}/scripts-${route}/files/origins/${originHash}/_next/static/chunks/${name}`;
  const p2 = `${dir}/scripts-${route}/origins/${originHash}/_next/static/chunks/${name}`;
  const p = fs.existsSync(p1) ? p1 : p2;
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};

const targets = [
  ['dash', '62ffed9eaa506ff8.js'],
  ['dash', 'd3f11319af7c97fd.js'],
  ['dash', '6486d1dda2e28576.js'],
  ['dash', '3e5ddc3f739ec513.js'],
  ['library', 'fd4667a2a78f2d1b.js'],
  ['library', '1bb654cc86f63820.js'],
  ['album', '44a7edeb27ecd66e.js'],
  ['backup', '5faa5c8a7f5ab229.js'],
  ['backup', '33beacc7692fb22f.js'],
  ['account', '28fe96475a356d66.js'],
  ['account', 'cb9ec7fc288b800f.js'],
  ['history', 'bc451191045994fd.js']
];

const out = [];

// 1. Extract EVERY fetch() call with surrounding 500 chars (method, body, response handling)
out.push('========================================');
out.push('1. ALL FETCH() & API CALL CONTEXTS');
out.push('========================================');
for (const [route, name] of targets) {
  const code = loadChunk(route, name);
  if (!code) continue;
  const re = /fetch\((`[^`]*\/api\/[^`]*`|"[^"]*\/api\/[^"]*")/g;
  let m;
  while ((m = re.exec(code)) !== null) {
    const start = Math.max(0, m.index - 80);
    const end = Math.min(code.length, m.index + 520);
    out.push(`\n[${route}:${name} @${m.index}] ${m[1]}`);
    out.push(code.slice(start, end).replace(/\n/g, ' '));
  }
}

// 2. Extract shared helper/constant chunks (c99d971522370276, c892275c6f59d72f) — why did they have 0 exports? Probably small or Cloudflare!
out.push('\n========================================');
out.push('2. REGEXES, PATTERNS & CENZ CONSTANTS');
out.push('========================================');
for (const [route, name] of targets) {
  const code = loadChunk(route, name);
  if (!code) continue;
  // Regex patterns for album/youtube/soundcloud/url/rbxassetid
  const pats = code.match(/[A-Z_]{4,}\s*=\s*(?:\/[^/\n]+\/[gimsuy]*|\[[^\]]{1,400}\]|\{[^}]{1,400}\}|"[^"]+"|\d+)/g) || [];
  const filtered = [...new Set(pats)].filter(p => !/^(?:VISUALLY_HIDDEN|ARROW_|DEFAULT_)/.test(p));
  if (filtered.length) {
    out.push(`\n[${route}:${name} CONSTANTS]:`);
    for (const p of filtered) out.push('  ' + p.slice(0, 300));
  }
}

// 3. Extract exact copy_cenz formatter, ALBUM_NAME_PATTERN, payment return params, storage addons, polling intervals, YouTube/SoundCloud URL regexes
const hist = loadChunk('dash', '6486d1dda2e28576.js');
out.push('\n========================================');
out.push('3. COPY CENZ FORMATTER (JobHistoryTable)');
out.push('========================================');
const clipIdx = hist.indexOf('clipboard.writeText');
if (clipIdx >= 0) out.push(hist.slice(Math.max(0, clipIdx - 800), clipIdx + 300));
const clipIdx2 = hist.indexOf('clipboard.writeText', clipIdx + 1);
if (clipIdx2 >= 0) out.push('\n--- SECOND CLIPBOARD ---\n' + hist.slice(Math.max(0, clipIdx2 - 800), clipIdx2 + 300));

const lib = loadChunk('library', 'fd4667a2a78f2d1b.js');
out.push('\n========================================');
out.push('4. LIBRARY MANAGER ACTIONS (POST /library)');
out.push('========================================');
let idx = 0;
while ((idx = lib.indexOf('/library', idx)) !== -1) {
  out.push('\n@' + idx + ': ' + lib.slice(Math.max(0, idx - 100), idx + 450));
  idx += 8;
}

const conv = loadChunk('dash', 'd3f11319af7c97fd.js');
out.push('\n========================================');
out.push('5. CONVERT WORKSPACE: VALIDATION, LIMITS, SUBMIT');
out.push('========================================');
for (const kw of ['PaymentReturnNotice', 'transaction_status', 'youtube', 'soundcloud', '200', '15', 'MAX_']) {
  const i = conv.toLowerCase().indexOf(kw.toLowerCase());
  if (i >= 0) out.push(`\n[kw=${kw} @${i}]: ` + conv.slice(Math.max(0, i - 150), i + 450));
}

const pay = loadChunk('dash', '3e5ddc3f739ec513.js');
out.push('\n========================================');
out.push('6. PAYMENT / PLAN MODAL');
out.push('========================================');
const payIdx = pay.indexOf('/api/payment/create');
if (payIdx >= 0) out.push(pay.slice(Math.max(0, payIdx - 400), payIdx + 900));

const bak = loadChunk('backup', '5faa5c8a7f5ab229.js');
out.push('\n========================================');
out.push('7. BACKUP DASHBOARD DETAILS');
out.push('========================================');
for (const kw of ['/api/backup/connections', '/api/backup/uploads', '/api/backup/storage/checkout', '/api/backup/storage/status', 'setInterval', '1048576', '100']) {
  const i = bak.indexOf(kw);
  if (i >= 0) out.push(`\n[kw=${kw} @${i}]: ` + bak.slice(Math.max(0, i - 150), i + 500));
}

const bak2 = loadChunk('backup', '33beacc7692fb22f.js');
out.push('\n========================================');
out.push('8. BACKUP RESTORE / KEY HELPERS');
out.push('========================================');
for (const kw of ['/api/backup/restores', 'control: create', 'objects:', 'ordered', 'cenzbak']) {
  const i = bak2.toLowerCase().indexOf(kw.toLowerCase());
  if (i >= 0) out.push(`\n[kw=${kw} @${i}]: ` + bak2.slice(Math.max(0, i - 150), i + 500));
}

const acc = loadChunk('account', '28fe96475a356d66.js');
out.push('\n========================================');
out.push('9. ACCOUNT / ROBLOX LINKING');
out.push('========================================');
for (const kw of ['/api/roblox/link', '/api/roblox/unlink', '/api/roblox/games', '/api/roblox/games/validate', '/api/roblox/games/unlink', 'asset-permissions']) {
  const i = acc.indexOf(kw);
  if (i >= 0) out.push(`\n[kw=${kw} @${i}]: ` + acc.slice(Math.max(0, i - 100), i + 450));
}

fs.writeFileSync(`${dir}/dissect-dump.txt`, out.join('\n'), 'utf8');
console.log('Wrote dissect-dump.txt:', out.join('\n').length, 'bytes,', out.length, 'blocks');
