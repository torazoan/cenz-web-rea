const fs = require('fs');
const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const text = fs.readFileSync(dir + '/first-party-b76962e4.js', 'utf8');
const mods = text.split('\n\n// === MODULE ');
for (let i = 1; i < mods.length; i++) {
  const m = mods[i];
  const id = m.match(/^(\d+)/)[1];
  const body = m.slice(id.length + 5).trim();
  if (body.includes('createLucideIcon') || body.includes('getImageProps') || body.includes('imageConfigDefault') || body.includes('getImgProps') || body.includes('blurDataURL') || body.includes('__esModule')) continue;
  if (body.length < 350 && body.includes('["path"')) continue;
  console.log('\n*** MODULE ' + id + ' (' + body.length + ' B) ***');
  console.log(body);
}

const css2 = fs.readFileSync(`${dir}/raw-css/request-7_8e0589b1096a92d1.css`, 'utf8');
console.log('\n\n=== CSS KEYFRAMES ===');
const kfs = css2.match(/@keyframes\s+[^{]+\{[^}]*(?:\{[^}]*\}[^}]*)*\}/g) || [];
for (const k of kfs) console.log(k.slice(0, 300));

console.log('\n=== CSS :root / theme blocks ===');
const roots = css2.match(/:root(?:,\s*:host)?\{[^}]+\}/g) || [];
for (const r of roots) console.log(r);

console.log('\n=== CSS TAILWIND VERSION / CUSTOM CLASSES ===');
const custom = css2.match(/\.(?:tile|spotlight|tilt|text-platinum|beam|type-anim|marquee|reveal|anim-paused|glass|card|btn)[^{]*\{[^}]+\}/g) || [];
console.log('custom count:', custom.length);
for (const c of custom.slice(0, 30)) console.log(c);
