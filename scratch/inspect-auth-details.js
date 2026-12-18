const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const findChunk = (r, name) => {
  const p1 = `${dir}/scripts-${r}/files/origins/c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5/_next/static/chunks/${name}`;
  const p2 = `${dir}/scripts-${r}/origins/c6b29d677889432982d906764d759daf1b14fa283cbe69e1e7a61ca6a9ce1dc5/_next/static/chunks/${name}`;
  return fs.readFileSync(fs.existsSync(p1) ? p1 : p2, 'utf8');
};

// 1. SSE protocol in JobHistoryTable (6486d1dda2e28576.js)
const hist = findChunk('dash', '6486d1dda2e28576.js');
const sseIdx = hist.indexOf('EventSource');
console.log('=== SSE PROTOCOL (6486d1dda2e28576.js) ===');
console.log(hist.slice(Math.max(0, sseIdx - 200), sseIdx + 1200));

// 2. Copy in CENZ format in JobHistoryTable
const cenzIdx = hist.indexOf('copy_cenz');
console.log('\n=== COPY CENZ FORMAT ===');
console.log(hist.slice(Math.max(0, cenzIdx - 600), cenzIdx + 400));

// 3. Presigned R2 upload in ConvertWorkspace (d3f11319af7c97fd.js)
const conv = findChunk('dash', 'd3f11319af7c97fd.js');
const upIdx = conv.indexOf('upload-url');
console.log('\n=== PRESIGNED UPLOAD FLOW ===');
console.log(conv.slice(Math.max(0, upIdx - 300), upIdx + 1200));

// 4. Backup sub-routes & connection API in 5faa5c8a7f5ab229.js
const bak = findChunk('backup', '5faa5c8a7f5ab229.js');
console.log('\n=== BACKUP ROUTES & APIs ===');
console.log([...new Set(bak.match(/\/dashboard\/backup[^"'`\s)]*/g) || [])]);
console.log([...new Set(bak.match(/\/api\/backup[^"'`\s)]*/g) || [])]);

// 5. FingerprintJS version in 0c487d9d1f45139e.js
const fp = findChunk('dash', '0c487d9d1f45139e.js');
const fpVer = fp.match(/o="(\d+\.\d+\.\d+)"/) || fp.match(/version="(\d+\.\d+\.\d+)"/);
console.log('\n=== FINGERPRINTJS VERSION ===', fpVer ? fpVer[0] : 'unknown');
