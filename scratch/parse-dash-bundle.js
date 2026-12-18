const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';

// 1. Parse bundle analysis (endpoints, candidates, routes, chunks)
const b = JSON.parse(fs.readFileSync(`${dir}/evidence-auth-dashboard-bundle.json`, 'utf8'));
const nr = b.records[0].normalized_result;
console.log('=== ENDPOINTS (' + (nr.observations?.endpoints?.length || 0) + ') ===');
for (const e of (nr.observations?.endpoints || [])) {
  console.log(' ', JSON.stringify(e));
}
console.log('\n=== INFERENCES ===');
for (const i of (nr.inferences || [])) {
  console.log(' ', i.kind, i.confidence, i.value, i.basis?.[0]?.detector);
}
console.log('\n=== ROUTES ===');
for (const r of (nr.observations?.routes || [])) console.log(' ', JSON.stringify(r));
console.log('\n=== ROUTE INVENTORY ===');
for (const r of (nr.route_inventory?.routes || [])) console.log(' ', JSON.stringify(r));
console.log('\n=== SOURCE MAPS ===');
console.log(JSON.stringify(nr.observations?.source_maps));

// 2. Compare chunks vs home
const homeManifest = JSON.parse(fs.readFileSync(`${dir}/scripts-cdp/manifest.json`, 'utf8'));
const known = new Set(homeManifest.scripts.map(s => s.url));
console.log('\n=== NEW SCRIPTS ON /en/dashboard ===');
const chunkNodes = nr.observations?.chunks?.nodes || [];
for (const c of chunkNodes) {
  if (!known.has(c.url)) {
    console.log(' ', String(c.bytes).padStart(7), c.script_key.slice(0, 14), c.url.replace('https://beta.cenzstudio.com', ''));
  }
}

// 3. Check accessibility & metadata_dom_urls in inspect-record-dash.json
const insp = JSON.parse(fs.readFileSync(`${dir}/inspect-record-dash.json`, 'utf8'));
const inr = insp.normalized_result;
console.log('\n=== METADATA DOM URLS ===');
const urls = inr.metadata?.dom_urls || inr.metadata_dom_urls || [];
for (const u of urls) {
  const s = typeof u === 'string' ? u : (u.url || JSON.stringify(u));
  if (s.includes('beta.cenzstudio.com') && !s.includes('/_next/')) console.log(' ', s);
}
console.log('\n=== RESOURCES (non-chunk) ===');
for (const r of (inr.resources?.items || inr.resources || [])) {
  const u = r.url || '';
  if (!u.includes('/_next/static/media/') && !u.includes('/_next/static/chunks/')) {
    console.log(' ', r.type || r.resource_type, u);
  }
}
