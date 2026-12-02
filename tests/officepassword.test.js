const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend } = require('./fakes/apps-script.js');

const PASSWORD = 'pantry-office-2026';

function seeded() {
  const app = loadBackend();
  const t = app.db.tables;
  t.Locations.push(
    { location_id: 'S1', name: 'Central Store', type: 'STORE', active: true },
    { location_id: 'P1', name: 'Pantri 1', type: 'PANTRY', active: true },
    { location_id: 'P2', name: 'Pantri 2', type: 'PANTRY', active: false },
  );
  t.Items.push({ item_id: 'NB-001', name: 'Rice', active: true });
  t.Staff.push({ email: 'admin@uitm.edu.my', role: 'admin', active: true }, { email: 'staff@uitm.edu.my', role: 'staff', active: true });
  return app;
}

const post = (app, body) => JSON.parse(app.fn('doPost')({ postData: { contents: JSON.stringify(body) } }).text);
const redeem = (app, password, extra) => post(app, { action: 'redeemOfficePassword', payload: Object.assign({ password, name: 'Aminah Office', location_id: 'P1', label: 'Office laptop' }, extra) });

function withPassword() {
  const app = seeded();
  app.user.email = 'admin@uitm.edu.my';
  app.fn('adminSetOfficePassword')(PASSWORD);
  app.user.email = '';
  return app;
}

test('only admins set the office password; it must be long enough and is kept only as a hash', () => {
  const app = seeded();
  app.user.email = 'staff@uitm.edu.my';
  assert.throws(() => app.fn('adminSetOfficePassword')(PASSWORD), /Only an admin/);
  app.user.email = 'admin@uitm.edu.my';
  assert.throws(() => app.fn('adminSetOfficePassword')('short'), /at least 10 characters/);
  assert.equal(app.fn('adminSetOfficePassword')(PASSWORD).on, true);
  const saved = app.properties.OFFICE_PASSWORD;
  assert.match(saved, /^v1\$1000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.equal(saved.includes(PASSWORD), false);
  assert.equal(JSON.stringify(app.db.tables).includes(PASSWORD), false);
  assert.deepEqual(app.db.tables.AuditLog.map((a) => a.action), ['office_password_set']);
});

test('the setup screen lists active pantries and whether an office password is set', () => {
  const app = seeded();
  assert.deepEqual(post(app, { action: 'setupPantries' }).data, { pantries: [{ location_id: 'P1', name: 'Pantri 1' }], office_password: false });
  assert.equal(redeem(app, PASSWORD).error.code, 'PASSWORD_OFF');
});

test('the right password sets up a device for the chosen pantry, and it works like any pantry device', () => {
  const app = withPassword();
  assert.equal(post(app, { action: 'setupPantries' }).data.office_password, true);
  const res = redeem(app, PASSWORD);
  assert.equal(res.ok, true);
  assert.equal(res.data.location_name, 'Pantri 1');
  assert.equal(res.data.label, 'Office laptop');
  const device = app.db.tables.Devices[0];
  assert.equal(device.created_by, 'office password: Aminah Office');
  assert.equal(JSON.stringify(device).includes(res.data.device_key), false); // Only the hash is kept.
  const catalog = post(app, { action: 'catalog', device: { id: res.data.device_id, key: res.data.device_key }, payload: {} });
  assert.equal(catalog.data.location.name, 'Pantri 1');
  assert.equal(app.db.tables.AuditLog.at(-1).action, 'device_setup');
  assert.equal(app.db.tables.AuditLog.at(-1).staff_email, 'office password: Aminah Office');
  // Only active pantries: not the store, not a closed pantry.
  assert.equal(redeem(app, PASSWORD, { location_id: 'S1' }).error.code, 'LOCATION_INVALID');
  assert.equal(redeem(app, PASSWORD, { location_id: 'P2' }).error.code, 'LOCATION_INVALID');
});

test('after 5 wrong passwords, password setup locks for everyone, even with the right password', () => {
  const app = withPassword();
  const codes = [1, 2, 3, 4].map(() => redeem(app, 'wrong-password').error.code);
  assert.deepEqual(codes, ['PASSWORD_WRONG', 'PASSWORD_WRONG', 'PASSWORD_WRONG', 'PASSWORD_WRONG']);
  assert.equal(redeem(app, 'wrong-password').error.code, 'PASSWORD_LOCKED');
  assert.equal(redeem(app, PASSWORD).error.code, 'PASSWORD_LOCKED');
  assert.equal(app.db.tables.AuditLog.at(-1).action, 'office_password_locked');
  assert.equal(app.db.tables.Devices.length, 0);
  delete app.cache.officelock; // 15 minutes later.
  assert.equal(redeem(app, PASSWORD).ok, true);
});

test('turning the password off stops it; it never opens the staff functions', () => {
  const app = withPassword();
  assert.equal(post(app, { action: 'staff', pass: PASSWORD, fn: 'staffBootstrap', args: [] }).error.code, 'SIGNED_OUT');
  app.user.email = 'admin@uitm.edu.my';
  assert.equal(app.fn('adminSetOfficePassword')('').on, false);
  assert.equal(app.properties.OFFICE_PASSWORD, undefined);
  assert.equal(redeem(app, PASSWORD).error.code, 'PASSWORD_OFF');
});

test('the person must give their name; a missing name does not count as a wrong password', () => {
  const app = withPassword();
  for (const name of [undefined, '', ' ', 'A']) {
    assert.equal(redeem(app, 'wrong-password', { name }).error.code, 'NAME_REQUIRED');
  }
  assert.equal(app.cache.officefails, undefined);
  assert.equal(redeem(app, PASSWORD, { name: '=HYPERLINK("x")' }).ok, true);
  assert.equal(app.db.tables.Devices[0].created_by, "office password: '=HYPERLINK(\"x\")"); // Stored as text, never a formula.
});
