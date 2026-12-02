// Pushes the backend and points the web app deployments at new versions (docs/PLAN.md section 1).
// The API deployment must allow "Anyone". On a Google Workspace account there was also a staff deployment for
// UiTM accounts only; the food bank Gmail has none (docs/DECISIONS.md 42), so it runs only if deploy-ids.json
// lists one. Apps Script reads the access from appsscript.json inside the version a deployment uses, so each
// deployment gets its own version.
//   npm run deploy
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MANIFEST = path.join(ROOT, 'appsscript.json');
const ids = JSON.parse(fs.readFileSync(path.join(__dirname, 'deploy-ids.json'), 'utf8'));
const clasp = (...args) => execFileSync('clasp', args, { cwd: ROOT, encoding: 'utf8' });
const original = fs.readFileSync(MANIFEST, 'utf8');
const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

function release(label, access, deploymentId) {
  const manifest = JSON.parse(original);
  manifest.webapp.access = access;
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  clasp('push', '--force');
  const version = /Created version (\d+)/.exec(clasp('create-version', label + ' ' + stamp));
  if (!version) throw new Error('Could not read the new version number from clasp.');
  const output = clasp('update-deployment', deploymentId, '-V', version[1], '-d', label);
  // clasp exits normally even when Google refuses the change (for example a Workspace admin blocking "Anyone"
  // access), so check that the deployment really serves the new version.
  const live = new RegExp(deploymentId + ' @(\\d+)').exec(clasp('deployments'));
  if (!live || live[1] !== version[1]) {
    throw new Error(label + ' deployment was NOT updated: it still serves version ' + (live ? live[1] : '?') +
      ', not ' + version[1] + '. Google said: ' + output.trim());
  }
  console.log(label + ': version ' + version[1] + ' (' + access + ')');
}

try {
  release('API', 'ANYONE_ANONYMOUS', ids.api);
  if (ids.staff) release('Staff', 'DOMAIN', ids.staff);
} finally {
  fs.writeFileSync(MANIFEST, original);
  clasp('push', '--force');
}
