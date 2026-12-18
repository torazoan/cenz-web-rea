const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const base = `${dir}/scripts-cdp/files/origins/c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5/_next/static/chunks`;
const altBase = `${dir}/scripts-cdp/origins/c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5/_next/static/chunks`;
const chunkDir = fs.existsSync(base) ? base : altBase;

// 1. Inspect small chunks completely
for (const f of ['ff1a16fafef87110.js', '7ee478da8ce9b1f5.js', '05071ebaf3b40953.js']) {
  const p = `${chunkDir}/${f}`;
  if (fs.existsSync(p)) {
    console.log(`\n=== ${f} ===`);
    console.log(fs.readFileSync(p, 'utf8'));
  }
}

// 2. Inspect Next.js version in 813fa343b1ef2048.js & 12daa96885968840.js & 694836347d1e5ef3.js
for (const f of fs.readdirSync(chunkDir)) {
  const c = fs.readFileSync(`${chunkDir}/${f}`, 'utf8');
  const m = c.match(/version:"(15\.\d+\.\d+[^"]*|16\.\d+\.\d+[^"]*)"/) || c.match(/window\.next=\{version:"([^"]+)"/);
  if (m) console.log(`NEXT_VERSION in ${f}:`, m[0]);
  const m2 = c.match(/discord/gi);
  if (m2 && f !== 'b76962e407284b81.js') {
    const idx = c.toLowerCase().indexOf('discord');
    console.log(`discord in ${f} (count=${m2.length}):`, c.slice(Math.max(0, idx - 60), idx + 100));
  }
}

// 3. Pretty-inspect b76962e407284b81.js (the first-party landing chunk!)
const appChunk = fs.readFileSync(`${chunkDir}/b76962e407284b81.js`, 'utf8');
// Split into lines at module boundaries for readability
const formatted = appChunk
  .replace(/,(\d{4,6}),(e|t|\(|function)/g, '\n\n// === MODULE $1 ===\n,$1,$2');
fs.writeFileSync(`${dir}/first-party-b76962e4.js`, formatted);
console.log('\nSaved first-party-b76962e4.js, lines:', formatted.split('\n').length);

// Print first-party module headers and summaries
const mods = formatted.split('\n\n// === MODULE ');
for (let i = 1; i < mods.length; i++) {
  const lines = mods[i];
  const id = lines.match(/^(\d+)/)[1];
  const body = lines.slice(id.length + 5);
  // Skip pure lucide SVG icon definitions (short & contain createLucideIcon or forwardRef with polyline/path)
  const isIcon = body.includes('createLucideIcon') || (body.length < 600 && (body.includes('["path",') || body.includes('["polyline",') || body.includes('["circle",') || body.includes('["rect",') || body.includes('["line",')));
  if (!isIcon) {
    console.log(`\n--- MODULE ${id} (${body.length} bytes) ---`);
    console.log(body.slice(0, 600));
  } else {
    const iconName = (body.match(/"([A-Z][a-zA-Z0-9]+)"/) || [])[1] || '?';
    process.stdout.write(`[icon:${id}:${iconName}] `);
  }
}
console.log('');

// 4. Identify 1e9f768250e0891c.js (26.5KB, 1 module)
const c1e = fs.readFileSync(`${chunkDir}/1e9f768250e0891c.js`, 'utf8');
console.log('\n=== 1e9f768250e0891c.js head ===');
console.log(c1e.slice(0, 400));

// 5. Inspect CSS files header/tokens
const css1 = fs.readFileSync(`${dir}/raw-css/request-6_f43a4f3bcfac08eb.css`, 'utf8');
console.log('\n=== CSS 1 (10KB) head ===');
console.log(css1.slice(0, 1200));
const css2 = fs.readFileSync(`${dir}/raw-css/request-7_8e0589b1096a92d1.css`, 'utf8');
console.log('\n=== CSS 2 (101KB) head ===');
console.log(css2.slice(0, 1500));
