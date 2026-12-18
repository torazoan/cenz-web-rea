const fs = require('fs');
const path = require('path');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';

// 1. Unwrap inspect record for rea export-web-scripts
const inspectBundle = JSON.parse(fs.readFileSync(`${dir}/evidence-cdp-inspect.json`, 'utf8'));
fs.writeFileSync(`${dir}/inspect-record.json`, JSON.stringify(inspectBundle.records[0]));

// 2. Also list scripts directly from inspect record
const nr = inspectBundle.records[0].normalized_result;
const scripts = nr.scripts?.items || nr.scripts || [];
console.log('=== CDP CAPTURED SCRIPTS ===');
const outDir = `${dir}/raw-scripts`;
fs.mkdirSync(outDir, { recursive: true });
for (const s of scripts) {
  const url = s.url || s.source_url || 'inline';
  const name = url.includes('/') ? url.split('/').pop().split('?')[0] : 'inline';
  const src = s.source?.text || s.source_text || s.text || '';
  const hasMap = !!(s.source_map_url || src.includes('sourceMappingURL'));
  console.log(String(src.length).padStart(7), hasMap ? '[MAP]' : '     ', s.script_id || '', url);
  if (src) {
    const safeName = `${(s.script_id || 'x').replace(/[^a-zA-Z0-9_-]/g, '_')}_${name || 'inline.js'}`;
    fs.writeFileSync(`${outDir}/${safeName}`, src);
  }
}

// 3. Extract CSS from evidence-home.json
const homeBundle = JSON.parse(fs.readFileSync(`${dir}/evidence-home.json`, 'utf8'));
const items = homeBundle.records[0].normalized_result.events.items;
const reqMap = new Map();
for (const e of items) if (e.kind === 'request') reqMap.set(e.transaction_id, e);
fs.mkdirSync(`${dir}/raw-css`, { recursive: true });
console.log('\n=== CSS & FETCH BODIES FROM HOME ===');
for (const e of items) {
  if (e.kind === 'network-content' && e.phase === 'response') {
    const r = reqMap.get(e.transaction_id);
    if (!r) continue;
    const u = r.url?.url || r.url;
    if (r.resource_type === 'stylesheet' || r.resource_type === 'fetch') {
      const val = e.body?.value;
      const text = val?.text ?? (val?.data_base64 ? Buffer.from(val.data_base64, 'base64').toString('utf8') : null) ?? (val?.bytes_base64 ? Buffer.from(val.bytes_base64, 'base64').toString('utf8') : null);
      if (text !== null) {
        const fname = u.split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '_');
        fs.writeFileSync(`${dir}/raw-css/${e.transaction_id}_${fname}`, text);
        console.log(e.transaction_id, r.resource_type, text.length, fname);
      } else {
        console.log(e.transaction_id, r.resource_type, 'no text, keys:', e.body?.state, val ? Object.keys(val) : null);
      }
    }
  }
}

// 4. Parse the 67KB next-intl messages chunk from home.html
const html = fs.readFileSync(`${dir}/home.html`, 'utf8');
const scriptTags = html.match(/<script[\s\S]*?<\/script>/gi) || [];
const bigScript = scriptTags.find(s => s.length > 50000 && s.includes('__next_f.push'));
if (bigScript) {
  const m = bigScript.match(/self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/);
  if (m) {
    const decoded = JSON.parse(m[1]);
    fs.writeFileSync(`${dir}/next_f_big_decoded.txt`, decoded);
    // Find JSON array starting at [
    const arrStart = decoded.indexOf('[');
    if (arrStart >= 0) {
      try {
        const parsed = JSON.parse(decoded.slice(arrStart));
        const props = parsed[3];
        if (props && props.messages) {
          fs.writeFileSync(`${dir}/messages-en.json`, JSON.stringify(props.messages, null, 2));
          console.log('\n=== NEXT-INTL MESSAGES TOP-LEVEL NAMESPACES ===');
          for (const [k, v] of Object.entries(props.messages)) {
            const subkeys = (v && typeof v === 'object') ? Object.keys(v) : [];
            console.log(`- ${k} (${JSON.stringify(v).length} bytes, ${subkeys.length} keys): ${subkeys.slice(0, 12).join(', ')}${subkeys.length > 12 ? ', ...' : ''}`);
          }
          console.log('Other provider props:', Object.keys(props).filter(k => k !== 'messages' && k !== 'children').map(k => `${k}=${JSON.stringify(props[k])}`).join(', '));
        }
      } catch (err) {
        console.log('JSON parse error on big chunk:', err.message);
      }
    }
  }
}
