const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const html = fs.readFileSync(`${dir}/home.html`, 'utf8');

// Breakdown HTML size
const scripts = html.match(/<script[\s\S]*?<\/script>/gi) || [];
let totalScriptBytes = 0;
let nextFBytes = 0;
let nextFCount = 0;
for (const s of scripts) {
  totalScriptBytes += s.length;
  if (s.includes('__next_f.push')) {
    nextFBytes += s.length;
    nextFCount++;
  }
}
const svgs = html.match(/<svg[\s\S]*?<\/svg>/gi) || [];
const svgBytes = svgs.reduce((a, b) => a + b.length, 0);
console.log({ htmlBytes: html.length, scriptCount: scripts.length, totalScriptBytes, nextFCount, nextFBytes, svgCount: svgs.length, svgBytes });

// Print largest inline scripts
const sorted = scripts.map((s, i) => ({ i, len: s.length, head: s.slice(0, 120).replace(/\n/g, ' ') })).sort((a, b) => b.len - a.len);
console.log('\nLargest scripts:');
for (const x of sorted.slice(0, 10)) console.log(x.len, x.head);

// Full JSON-LD
const jld = html.match(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/i);
if (jld) {
  console.log('\nFull JSON-LD:');
  console.log(JSON.stringify(JSON.parse(jld[1]), null, 2));
}

// Look for i18n/messages or route keys inside __next_f
const allNextF = scripts.filter(s => s.includes('__next_f.push')).join('\n');
fs.writeFileSync(`${dir}/next_f_dump.txt`, allNextF);
console.log('\nSaved next_f_dump.txt:', allNextF.length);

// Search for /en/ or /api/ or /dashboard or messages keys
const routeMatches = [...new Set(allNextF.match(/\\?"\/(?:en|id|api|dashboard|login|admin|auth|billing|backup|music|songs|upload|settings|pricing|privacy|terms|callback|webhook|convert|library|albums|tracks|games|keys|account|profile)[a-zA-Z0-9_/?=&.-]*/g) || [])];
console.log('\nRoutes/paths in __next_f:', routeMatches.slice(0, 60));

// Look for top-level message namespaces (next-intl pattern: "messages":{...})
const msgIdx = allNextF.indexOf('messages');
console.log('messages idx:', msgIdx);
