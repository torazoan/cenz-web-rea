const fs = require('fs');
const { execFileSync } = require('child_process');
const path = require('path');

const dir = 'C:/Users/bisma/.gemini/antigravity/brain/429b312c-ce10-4ee8-8d36-0316da00af24/scratch/cenzstudio';
const tid = '0BBF1993866B1055A0AF46D6B32F26D4';
const reaCmd = 'C:/Users/bisma/AppData/Roaming/npm/rea.cmd';
const routes = ['library', 'album', 'backup', 'account', 'history'];

function runRea(args) {
  try {
    return execFileSync(reaCmd, args, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024, shell: true });
  } catch (e) {
    console.log('  ERR:', (e.stdout || e.stderr || e.message).slice(0, 400));
    return null;
  }
}

for (const r of routes) {
  console.log(`\n=== /en/dashboard/${r} ===`);
  const scen = {
    browser: { mode: 'connect', cdp_endpoint: 'http://127.0.0.1:9222', target_id: tid },
    start_url: { url: `https://beta.cenzstudio.com/en/dashboard/${r}` },
    actions: [{ step_id: 'wait', action: 'wait_for_timeout', duration_ms: 2500 }],
    capture: {
      at_end: ['url'],
      events: [],
      network: { request_body: false, response_body: false, header_values: false }
    }
  };
  const scenPath = `${dir}/scen-${r}.json`;
  fs.writeFileSync(scenPath, JSON.stringify(scen), 'utf8');
  const navOut = runRea(['capture-browser-scenario', scenPath, '--no-retain', '--json']);
  if (navOut) {
    try {
      const parsed = JSON.parse(navOut);
      const after = parsed.normalized_result?.steps?.slice(-1)[0]?.after_url?.url;
      console.log('  nav OK ->', after);
    } catch { console.log('  nav OK (unparsed)'); }
  }

  const inspOut = `${dir}/ev-auth-${r}.json`;
  if (fs.existsSync(inspOut)) fs.unlinkSync(inspOut);
  const sumOut = runRea([
    'inspect-web-page', 'http://127.0.0.1:9222', tid,
    '--allowed-origins', 'https://beta.cenzstudio.com',
    '--observation-ms', '1000',
    '--command-timeout-ms', '45000',
    '--include-script-sources',
    '--include-storage-keys',
    '--detail', 'summary',
    '--evidence_output', inspOut,
    '--json'
  ]);
  if (sumOut && fs.existsSync(inspOut)) {
    fs.writeFileSync(`${dir}/sum-auth-${r}.json`, sumOut, 'utf8');
    const b = JSON.parse(fs.readFileSync(inspOut, 'utf8'));
    const rec = b.records[0];
    console.log('  inspect OK id=' + rec.evidence_id, 'url=' + rec.normalized_result?.target?.url, 'scripts=' + (rec.normalized_result?.scripts?.items?.length ?? '?'));
    // Unwrap and export scripts
    const recPath = `${dir}/rec-auth-${r}.json`;
    fs.writeFileSync(recPath, JSON.stringify(rec), 'utf8');
    const expDir = `${dir}/scripts-${r}`;
    if (fs.existsSync(expDir)) fs.rmSync(expDir, { recursive: true, force: true });
    runRea(['export-web-scripts', recPath, expDir, '--json']);
  }
}

// Return cleanly to /en/dashboard
const back = {
  browser: { mode: 'connect', cdp_endpoint: 'http://127.0.0.1:9222', target_id: tid },
  start_url: { url: 'https://beta.cenzstudio.com/en/dashboard' },
  actions: [{ step_id: 'wait', action: 'wait_for_timeout', duration_ms: 1000 }],
  capture: { at_end: ['url'], events: [] }
};
fs.writeFileSync(`${dir}/scen-back.json`, JSON.stringify(back), 'utf8');
runRea(['capture-browser-scenario', `${dir}/scen-back.json`, '--no-retain', '--json']);
console.log('\nReturned to /en/dashboard');
