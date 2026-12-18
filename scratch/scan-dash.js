const fs = require('fs');
const path = require('path');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const base = `${dir}/scripts-dash/files/origins/c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5/_next/static/chunks`;
const alt = `${dir}/scripts-dash/origins/c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5/_next/static/chunks`;
const chunkDir = fs.existsSync(base) ? base : alt;

const newFiles = [
  '62ffed9eaa506ff8.js',
  'd3f11319af7c97fd.js',
  'a6487cd389470b87.js',
  '3e5ddc3f739ec513.js',
  'c233139b2bded0de.js',
  '6486d1dda2e28576.js',
  '74638d781bc60797.js',
  '09a3c073771a5754.js',
  '0c487d9d1f45139e.js',
  '1068a9e08b2e71e5.js',
  'c99d971522370276.js'
];

for (const f of newFiles) {
  const p = `${chunkDir}/${f}`;
  if (!fs.existsSync(p)) continue;
  const c = fs.readFileSync(p, 'utf8');
  // Identify API paths (including template literals!)
  const apis = [...new Set(c.match(/\/api\/[a-zA-Z0-9_/${}.?=&#%-]+/g) || [])].sort();
  // Identify Server Actions
  const actions = [...new Set(c.match(/createServerReference\)\("([a-f0-9]+)"[^)]*,"([^"]+)"\)/g) || [])];
  // Identify exported symbols e.s(["Name",...])
  const exports = [...new Set([...c.matchAll(/e\.s\(\[([^\]]+)\]/g)].flatMap(m => [...m[1].matchAll(/"([A-Za-z0-9_]+)"/g)].map(x => x[1])))];
  // Identify radix / vendor packages
  const vendors = [];
  if (c.includes('radix.')) vendors.push('radix:' + [...new Set([...c.matchAll(/radix\.([a-zA-Z0-9_]+)/g)].map(x => x[1]))].join(','));
  if (c.includes('DialogPrimitive') || c.includes('data-slot="dialog')) vendors.push('shadcn-dialog');
  if (c.includes('SelectPrimitive') || c.includes('data-slot="select')) vendors.push('shadcn-select');
  if (c.includes('DropdownMenu') || c.includes('data-slot="dropdown')) vendors.push('shadcn-dropdown');
  if (c.includes('TabsPrimitive') || c.includes('data-slot="tabs')) vendors.push('shadcn-tabs');
  if (c.includes('Tooltip') || c.includes('data-slot="tooltip')) vendors.push('shadcn-tooltip');
  if (c.includes('fingerprint') || c.includes('Fingerprint') || c.includes('canvas') || c.includes('webgl')) vendors.push('fingerprint');
  if (c.includes('EventSource')) vendors.push('SSE');
  if (c.includes('XMLHttpRequest')) vendors.push('XHR-upload');
  if (c.includes('midtrans') || c.includes('snap')) vendors.push('midtrans');
  if (c.includes('sonner') || c.includes('data-sonner')) vendors.push('sonner');

  console.log(`\n=== ${f} (${c.length} B) ===`);
  if (vendors.length) console.log('  Vendors:', vendors.join(' | '));
  if (actions.length) console.log('  ServerActions:', actions.join(' | '));
  if (apis.length) console.log('  APIs:', apis.join(', '));
  console.log('  Exports (' + exports.length + '):', exports.slice(0, 25).join(', '));
}

// Inspect key first-party logic snippets:
// 1. /api/user/fingerprint in 62ffed9eaa506ff8.js
const f62 = fs.readFileSync(`${chunkDir}/62ffed9eaa506ff8.js`, 'utf8');
const fpIdx = f62.indexOf('fingerprint');
if (fpIdx >= 0) {
  console.log('\n=== FINGERPRINT LOGIC (62ffed9eaa506ff8.js) ===');
  console.log(f62.slice(Math.max(0, fpIdx - 1200), fpIdx + 800));
}

// 2. Speed presets & amplification formula in d3f11319af7c97fd.js
const fd3 = fs.readFileSync(`${chunkDir}/d3f11319af7c97fd.js`, 'utf8');
const spIdx = fd3.indexOf('preset_ultra') >= 0 ? fd3.indexOf('preset_ultra') : fd3.indexOf('ultra');
if (spIdx >= 0) {
  console.log('\n=== SPEED PRESETS (d3f11319af7c97fd.js) ===');
  console.log(fd3.slice(Math.max(0, spIdx - 400), spIdx + 600));
}
