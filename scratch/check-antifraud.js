const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const originHash = 'c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5';
const load = (r, n) => {
  const p1 = `${dir}/scripts-${r}/files/origins/${originHash}/_next/static/chunks/${n}`;
  const p2 = `${dir}/scripts-${r}/origins/${originHash}/_next/static/chunks/${n}`;
  return fs.readFileSync(fs.existsSync(p1) ? p1 : p2, 'utf8');
};

const targets = [
  ['dash', '62ffed9eaa506ff8.js'],
  ['dash', 'd3f11319af7c97fd.js'],
  ['dash', '6486d1dda2e28576.js'],
  ['dash', '3e5ddc3f739ec513.js'],
  ['library', 'fd4667a2a78f2d1b.js'],
  ['album', '44a7edeb27ecd66e.js'],
  ['backup', '5faa5c8a7f5ab229.js'],
  ['backup', '33beacc7692fb22f.js'],
  ['account', '28fe96475a356d66.js'],
  ['account', 'cb9ec7fc288b800f.js']
];

const re = /fingerprint|duplicate|check-new-user|isNewUser|join-discord|banned|suspend|snowflake|account.?age|multi|cooldown|rate.?limit|abuse|blocked|already has an active|perangkat ini|UNIVERSE_CLAIMED/gi;

for (const [r, n] of targets) {
  const c = load(r, n);
  const hits = [];
  let m;
  while ((m = re.exec(c)) !== null) {
    hits.push(`@${m.index}: ${c.slice(Math.max(0, m.index - 80), m.index + 160).replace(/\n/g, ' ')}`);
  }
  if (hits.length) {
    console.log(`\n=== ${r}:${n} (${hits.length} hits) ===`);
    for (const h of hits.slice(0, 15)) console.log(' ', h);
  }
}

// Check 429 / cooldown / check-speed-change details in d3f11319af7c97fd.js
const conv = load('dash', 'd3f11319af7c97fd.js');
console.log('\n=== CONVERT 429 / 503 HANDLING ===');
const i429 = conv.indexOf('429===t.status');
console.log(conv.slice(i429 - 100, i429 + 500));
