const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadBackend } = require('./fakes/apps-script.js');

function seeded() {
  const app = loadBackend();
  const t = app.db.tables;
  t.Locations.push({ location_id: 'P1', name: 'Pantri 1', type: 'PANTRY', active: true });
  t.Items.push({ item_id: 'NB-001', name: 'Rice', active: true });
  t.Staff.push(
    { email: 'volunteer@gmail.com', name: 'Volunteer', role: 'staff', active: true },
    { email: 'boss@gmail.com', name: 'Boss', role: 'admin', active: true },
    { email: 'gone@gmail.com', name: 'Gone', role: 'staff', active: false },
  );
  return app;
}

const post = (app, body) => JSON.parse(app.fn('doPost')({ postData: { contents: JSON.stringify(body) } }).text);
const codeIn = (mail) => /code: (\d{6})/.exec(mail.subject)[1];

function signIn(app, email) {
  assert.equal(post(app, { action: 'staffRequestCode', payload: { email } }).ok, true);
  const res = post(app, { action: 'staffVerifyCode', payload: { email, code: codeIn(app.mail[app.mail.length - 1]) } });
  assert.equal(res.ok, true);
  return res.data;
}

test('a code is emailed only to active staff, and the reply is the same for anyone', () => {
  const app = seeded();
  const staff = post(app, { action: 'staffRequestCode', payload: { email: ' Volunteer@Gmail.com ' } });
  const stranger = post(app, { action: 'staffRequestCode', payload: { email: 'someone@gmail.com' } });
  const inactive = post(app, { action: 'staffRequestCode', payload: { email: 'gone@gmail.com' } });
  assert.deepEqual(staff.data, stranger.data);
  assert.deepEqual(staff.data, inactive.data);
  assert.equal(app.mail.length, 1);
  assert.equal(app.mail[0].to, 'volunteer@gmail.com');
  assert.match(app.mail[0].subject, /^Food Bank UiTMCPP sign-in code: \d{6}$/);
  assert.equal(post(app, { action: 'staffRequestCode', payload: { email: 'not an email' } }).error.code, 'EMAIL_INVALID');
});

test('asking again within a minute waits, for staff and strangers alike', () => {
  const app = seeded();
  post(app, { action: 'staffRequestCode', payload: { email: 'volunteer@gmail.com' } });
  post(app, { action: 'staffRequestCode', payload: { email: 'someone@gmail.com' } });
  assert.equal(post(app, { action: 'staffRequestCode', payload: { email: 'volunteer@gmail.com' } }).error.code, 'CODE_WAIT');
  assert.equal(post(app, { action: 'staffRequestCode', payload: { email: 'someone@gmail.com' } }).error.code, 'CODE_WAIT');
});

test('the right code signs in once; wrong codes run out after 5 tries', () => {
  const app = seeded();
  const data = signIn(app, 'volunteer@gmail.com');
  assert.deepEqual(data.me, { email: 'volunteer@gmail.com', name: 'Volunteer', role: 'staff' });
  assert.ok(new Date(data.expires_at) > new Date(Date.now() + 11 * 3600000));
  assert.equal(app.db.tables.AuditLog[0].action, 'staff_sign_in');
  // The same code does not work twice.
  const again = post(app, { action: 'staffVerifyCode', payload: { email: 'volunteer@gmail.com', code: codeIn(app.mail[0]) } });
  assert.equal(again.error.code, 'CODE_EXPIRED');

  const fresh = seeded();
  post(fresh, { action: 'staffRequestCode', payload: { email: 'boss@gmail.com' } });
  const right = codeIn(fresh.mail[0]);
  const wrong = right === '000000' ? '111111' : '000000';
  const tries = [1, 2, 3, 4].map(() => post(fresh, { action: 'staffVerifyCode', payload: { email: 'boss@gmail.com', code: wrong } }).error.code);
  assert.deepEqual(tries, ['CODE_WRONG', 'CODE_WRONG', 'CODE_WRONG', 'CODE_WRONG']);
  assert.equal(post(fresh, { action: 'staffVerifyCode', payload: { email: 'boss@gmail.com', code: wrong } }).error.code, 'CODE_EXPIRED');
  assert.equal(post(fresh, { action: 'staffVerifyCode', payload: { email: 'boss@gmail.com', code: right } }).error.code, 'CODE_EXPIRED');
});

test('with a pass, the staff page can use staff functions; roles are still checked', () => {
  const app = seeded();
  const volunteer = signIn(app, 'volunteer@gmail.com').pass;
  const boot = post(app, { action: 'staff', pass: volunteer, fn: 'staffBootstrap', args: [] });
  assert.equal(boot.ok, true);
  assert.equal(boot.data.result.me.email, 'volunteer@gmail.com');
  const receive = post(app, { action: 'staff', pass: volunteer, fn: 'staffReceive', args: [{ location_id: 'P1', quantities: { 'NB-001': 3 } }] });
  assert.equal(receive.ok, true);
  assert.equal(app.db.tables.Batches[0].staff_email, 'volunteer@gmail.com');
  // An admin-only function answers with a message for the toast, not a crash.
  const denied = post(app, { action: 'staff', pass: volunteer, fn: 'adminStudentsCsv', args: [] });
  assert.equal(denied.data.error, 'Only an admin can do that.');
});

test('a missing, forged or expired pass, or a removed staff member, is signed out', () => {
  const app = seeded();
  const pass = signIn(app, 'volunteer@gmail.com').pass;
  const call = (p) => post(app, { action: 'staff', pass: p, fn: 'staffBootstrap', args: [] });
  assert.equal(call(undefined).error.code, 'SIGNED_OUT');
  assert.equal(call(pass.replace('volunteer@gmail.com', 'boss@gmail.com')).error.code, 'SIGNED_OUT');
  const [email, , signature] = pass.split('|');
  assert.equal(call([email, Date.now() + 999999999, signature].join('|')).error.code, 'SIGNED_OUT');
  const expired = app.fn('makeStaffPass_')('volunteer@gmail.com', Date.now() - 1000);
  assert.equal(call(expired).error.code, 'SIGNED_OUT');
  app.db.tables.Staff[0].active = false;
  assert.equal(call(pass).error.code, 'NOT_STAFF');
});

test('only staff and admin functions can be called, and never as the script owner', () => {
  const app = seeded();
  const pass = signIn(app, 'volunteer@gmail.com').pass;
  for (const fn of ['setup', 'doPost', 'staffApi_', 'studentKey_', 'nightlyJobs', 'staffCall_', 'constructor']) {
    assert.equal(post(app, { action: 'staff', pass, fn, args: [] }).error.code, 'UNKNOWN_ACTION', fn);
  }
  // Without a pass, the owner's own Google session is never used.
  app.user.email = 'boss@gmail.com';
  assert.equal(post(app, { action: 'staff', fn: 'staffBootstrap', args: [] }).error.code, 'SIGNED_OUT');
});

test('every function the staff page can name checks the role itself', () => {
  const dir = path.join(__dirname, '..', 'backend');
  const source = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const names = [...source.matchAll(/^function ((?:staff|admin)[A-Z][A-Za-z]*)\(/gm)].map((m) => m[1]);
  assert.ok(names.length > 30);
  for (const name of names) {
    const body = source.slice(source.indexOf('function ' + name + '('));
    assert.match(body.split('\n')[1], /staffCall_\('(staff|admin)'/, name + ' must go through staffCall_');
  }
});

test('when the day\'s email allowance is used up, staff are told instead of waiting for a code', () => {
  const app = seeded();
  app.mailQuota.daily = 0;
  assert.equal(post(app, { action: 'staffRequestCode', payload: { email: 'volunteer@gmail.com' } }).error.code, 'EMAIL_LIMIT');
  assert.equal(app.mail.length, 0);
});

test('admins are warned when the student key does not match the student list, as after a copy without it', () => {
  const app = seeded();
  const key = app.fn('studentKey_');
  app.db.tables.Students.push(
    { student_key: key('2024000001'), student_id: '2024000001', name: 'A', source: 'ROSTER' },
    { student_key: key('2024000002'), student_id: '2024000002', name: 'B', source: 'ROSTER' },
  );
  const admin = signIn(app, 'boss@gmail.com').pass;
  const boot = () => post(app, { action: 'staff', pass: admin, fn: 'staffBootstrap', args: [] }).data.result;
  assert.deepEqual(boot().student_key_check, { checked: 2, matched: 2 });
  app.properties.STUDENT_HMAC_KEY = 'a-different-key-made-by-setup';
  assert.deepEqual(boot().student_key_check, { checked: 2, matched: 0 });
  const volunteer = signIn(app, 'volunteer@gmail.com').pass;
  assert.equal(post(app, { action: 'staff', pass: volunteer, fn: 'staffBootstrap', args: [] }).data.result.student_key_check, undefined);
});
