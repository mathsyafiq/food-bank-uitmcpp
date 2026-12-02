// Builds the staff page that runs on the student app's site (docs/DECISIONS.md 41) from the same files as the
// UiTM-only staff deployment (backend/ui), so the staff screens exist only once. Sign-in and the calls to the
// API are in web/staff/signin.js. GitHub Actions runs this when it publishes the site; the simulator builds the
// page in memory.
//   node tools/build-staff-page.js <output folder>      (for example _site/staff)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8');

function buildStaffPage() {
  const page = read('backend/ui/staff.html')
    .replace("<?!= include_('backend/ui/staff-style') ?>", [
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<meta name="robots" content="noindex">',
      '<title>Food Bank UiTMCPP: staff</title>',
      '<link rel="icon" href="../icons/icon.svg" type="image/svg+xml">',
      read('backend/ui/staff-style.html'),
    ].join('\n    '))
    // Instead of the signed-in user that Apps Script fills in, sign in here first, then load the screens.
    .replace(/<script>\s*const BOOT = <\?!= boot \?>;\s*<\/script>\s*<\?!= include_\('backend\/ui\/staff-script'\) \?>/,
      '<script src="../config.js"></script>\n    <script src="signin.js"></script>');
  if (page.indexOf('<?') >= 0) throw new Error('backend/ui/staff.html has a template tag this build does not handle.');
  return {
    'index.html': page,
    'app.js': read('backend/ui/staff-script.html').replace(/^\s*<script>\s*/, '').replace(/\s*<\/script>\s*$/, '\n'),
    'carbon.html': read('backend/ui/staff-carbon.html'),
  };
}

module.exports = { buildStaffPage };

if (require.main === module) {
  const out = process.argv[2];
  if (!out) throw new Error('Usage: node tools/build-staff-page.js <output folder>');
  fs.mkdirSync(out, { recursive: true });
  const files = buildStaffPage();
  Object.keys(files).forEach((name) => fs.writeFileSync(path.join(out, name), files[name]));
  console.log('Staff page written to ' + out + ': ' + Object.keys(files).join(', '));
}
