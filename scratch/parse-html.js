const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const html = fs.readFileSync(`${dir}/home.html`, 'utf8');

console.log('=== TITLE ===');
console.log((html.match(/<title[^>]*>[\s\S]*?<\/title>/i) || [])[0]);

console.log('\n=== META TAGS ===');
for (const m of (html.match(/<meta[^>]+>/gi) || [])) console.log(m);

console.log('\n=== LINK TAGS ===');
for (const l of (html.match(/<link[^>]+>/gi) || [])) console.log(l);

console.log('\n=== SCRIPT TAGS (with src) ===');
for (const s of (html.match(/<script[^>]*\bsrc=[^>]+>/gi) || [])) console.log(s);

console.log('\n=== ALL HREFS ===');
const hrefs = [...new Set((html.match(/href="[^"]+"/gi) || []).map(x => x.slice(6, -1)))].sort();
for (const h of hrefs) console.log(h);

console.log('\n=== ALL _next CHUNKS ===');
const chunks = [...new Set(html.match(/\/_next\/static\/chunks\/[a-zA-Z0-9._-]+/g) || [])].sort();
for (const c of chunks) console.log(c);

console.log('\n=== API / ROUTE STRINGS ===');
const apis = [...new Set(html.match(/\/api\/[a-zA-Z0-9_/-]+/g) || [])].sort();
for (const a of apis) console.log(a);

console.log('\n=== JSON-LD / STRUCTURED DATA ===');
const jsonld = html.match(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || [];
console.log('Count:', jsonld.length);
for (const j of jsonld) console.log(j.slice(0, 1000));

console.log('\n=== EXTERNAL URLS ===');
const urls = [...new Set(html.match(/https?:\/\/[a-zA-Z0-9._-]+(?:\/[^\s"'<>\\)]*)?/g) || [])].sort();
for (const u of urls.filter(x => !x.includes('w3.org'))) console.log(u.slice(0, 150));

console.log('\n=== HTML TAG ATTRS ===');
console.log((html.match(/<html[^>]*>/i) || [])[0]);
