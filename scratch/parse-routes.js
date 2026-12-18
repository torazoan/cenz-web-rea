const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const b = JSON.parse(fs.readFileSync(`${dir}/evidence-routes.json`, 'utf8'));
const rec = b.records[0];
console.log('evidence_id:', rec.evidence_id);
const nr = rec.normalized_result;

console.log('\n=== STEPS SUMMARY ===');
for (const s of nr.steps) {
  console.log(s.step_index, s.step_id.padEnd(16), s.status, '->', s.after_url?.url, s.error ? JSON.stringify(s.error) : '');
}

const items = nr.events.items;
const reqMap = new Map();
for (const e of items) if (e.kind === 'request') reqMap.set(e.transaction_id, e);
const respMap = new Map();
for (const e of items) if (e.kind === 'response') respMap.set(e.transaction_id, e);

console.log('\n=== DOCUMENT / REDIRECT TRANSACTIONS ===');
for (const e of items) {
  if (e.kind === 'request' && (e.resource_type === 'document' || (e.url?.url || '').match(/robots|sitemap/))) {
    const r = respMap.get(e.transaction_id);
    const nc = items.find(x => x.kind === 'network-content' && x.transaction_id === e.transaction_id && x.phase === 'response');
    const loc = nc?.headers?.items?.find(h => h.name === 'location')?.value;
    const ct = nc?.headers?.items?.find(h => h.name === 'content-type')?.value;
    console.log(e.transaction_id, e.method, r?.status, (e.url?.url || '').replace('https://beta.cenzstudio.com', ''), loc ? `-> ${loc}` : '', ct || '');
  }
}

console.log('\n=== NEW _next JS CHUNKS DISCOVERED ===');
const homeManifest = JSON.parse(fs.readFileSync(`${dir}/scripts-cdp/manifest.json`, 'utf8'));
const known = new Set(homeManifest.scripts.map(s => s.url));
const newChunks = [...new Set(items.filter(e => e.kind === 'request' && (e.url?.url || '').includes('/_next/static/chunks/')).map(e => e.url.url).filter(u => !known.has(u)))];
for (const u of newChunks) console.log(' ', u);

console.log('\n=== CONSOLE / ERRORS ===');
for (const e of items.filter(x => x.kind === 'console' || x.kind === 'page-error')) {
  if ((e.text || '').includes('cloudflareinsights') || (e.text || '').includes('lazily')) continue;
  console.log(e.kind, e.level, e.text?.slice(0, 300));
}

// Save robots.txt, sitemap.xml, privacy a11y, terms a11y
const saveText = (stepId, outName) => {
  const s = nr.steps.find(x => x.step_id === stepId);
  const t = s?.artifacts?.accessibility?.value?.text;
  if (t) {
    fs.writeFileSync(`${dir}/${outName}`, t);
    console.log(`Saved ${outName}: ${t.length} bytes`);
  }
};
saveText('wait-robots', 'robots-a11y.txt');
saveText('wait-sitemap', 'sitemap-a11y.txt');
saveText('wait-privacy', 'privacy-a11y.txt');
saveText('wait-terms', 'terms-a11y.txt');
saveText('wait-login', 'login-a11y.txt');

// Also print raw body for robots.txt and sitemap.xml if captured
for (const e of items) {
  if (e.kind === 'network-content' && e.phase === 'response') {
    const r = reqMap.get(e.transaction_id);
    const u = r?.url?.url || '';
    if (u.endsWith('/robots.txt') || u.endsWith('/sitemap.xml')) {
      console.log(`\n=== RAW ${u} (${e.body?.state}) ===`);
      if (e.body?.content) console.log(e.body.content.slice(0, 4000));
    }
  }
}

// Check ETag timestamp
console.log('\nETag mtime 0x1a26336ea28 =', new Date(parseInt('1a26336ea28', 16)).toISOString());
