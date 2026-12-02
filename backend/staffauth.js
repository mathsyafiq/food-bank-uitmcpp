// Staff sign-in with an emailed code (docs/DECISIONS.md 41), for staff without a UiTM account (for example a
// personal Gmail), who cannot open the UiTM-only staff deployment. The staff page on the student app's site
// (built by tools/build-staff-page.js) asks for a code, then sends every call through staffApi_() with a signed
// pass that lasts one shift. The UiTM-only staff link keeps working with Google's own sign-in.

const STAFF_CODE_MINUTES = 10;
const STAFF_CODE_TRIES = 5;
const STAFF_PASS_HOURS = 12;
const STAFF_CODES_PER_HOUR = 30; // Across everyone, so no one can use up the daily email allowance (100 on Gmail).

// Whose pass the current request carries: null on the staff deployment, where Google says who is signed in
// (auth.js currentStaff_). Set only while staffApi_() runs one call.
let passEmail_ = null;

function staffEmail_(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (email.length > 120 || !/^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/.test(email)) throw new ApiError('EMAIL_INVALID');
  return email;
}

function activeStaffRow_(email) {
  return Db.read('Staff').filter((s) => String(s.email).trim().toLowerCase() === email && truthy_(s.active))[0] || null;
}

const codeKey_ = (email) => 'code:' + sha256Hex_(email).slice(0, 32);

/**
 * Public API: emails a 6-digit sign-in code if the address is an active row of the Staff tab. The reply and the
 * one-a-minute wait are the same for any address, so the form never reveals who is staff.
 */
function staffRequestCode_(payload) {
  const email = staffEmail_(payload.email);
  const cache = CacheService.getScriptCache();
  const wait = 'codewait:' + sha256Hex_(email).slice(0, 32);
  if (cache.get(wait)) throw new ApiError('CODE_WAIT');
  cache.put(wait, '1', 60);
  const staff = activeStaffRow_(email);
  if (staff) {
    const hour = 'codes:' + Math.floor(Date.now() / 3600000);
    const sent = Number(cache.get(hour)) || 0;
    if (sent >= STAFF_CODES_PER_HOUR) throw new ApiError('TOO_MANY_REQUESTS');
    if (MailApp.getRemainingDailyQuota() < 1) throw new ApiError('EMAIL_LIMIT');
    cache.put(hour, String(sent + 1), 3700);
    const code = String(parseInt(randomHex_(8), 16) % 1000000).padStart(6, '0');
    const expires = Date.now() + STAFF_CODE_MINUTES * 60000;
    cache.put(codeKey_(email), JSON.stringify({ hash: sha256Hex_(email + ':' + code), tries: 0, expires: expires }), STAFF_CODE_MINUTES * 60);
    MailApp.sendEmail({
      to: email,
      name: 'Food Bank UiTMCPP',
      subject: 'Food Bank UiTMCPP sign-in code: ' + code,
      body: 'Your code for the Food Bank UiTMCPP staff page is ' + code + '.\n\n' +
        'It works once, for ' + STAFF_CODE_MINUTES + ' minutes. If you did not ask for it, ignore this email: ' +
        'no one can sign in without the code.',
    });
  }
  return { sent: true, minutes: STAFF_CODE_MINUTES };
}

/** Public API: checks the code (5 tries) and returns a pass for one shift. */
function staffVerifyCode_(payload) {
  const email = staffEmail_(payload.email);
  const code = String(payload.code || '').replace(/\s/g, '');
  const cache = CacheService.getScriptCache();
  const key = codeKey_(email);
  const saved = JSON.parse(cache.get(key) || 'null');
  if (!saved || saved.tries >= STAFF_CODE_TRIES || saved.expires <= Date.now()) {
    cache.remove(key);
    throw new ApiError('CODE_EXPIRED');
  }
  if (!/^\d{6}$/.test(code) || sha256Hex_(email + ':' + code) !== saved.hash) {
    saved.tries++;
    if (saved.tries >= STAFF_CODE_TRIES) cache.remove(key);
    else cache.put(key, JSON.stringify(saved), Math.max(1, Math.ceil((saved.expires - Date.now()) / 1000)));
    throw new ApiError(saved.tries >= STAFF_CODE_TRIES ? 'CODE_EXPIRED' : 'CODE_WRONG');
  }
  cache.remove(key); // A code works once.
  const row = activeStaffRow_(email);
  if (!row) throw new ApiError('NOT_STAFF');
  const me = { email: email, name: String(row.name || ''), role: String(row.role).trim().toLowerCase() === 'admin' ? 'admin' : 'staff' };
  audit_(me, 'staff_sign_in', 'email code');
  const expires = Date.now() + STAFF_PASS_HOURS * 3600000;
  return { pass: makeStaffPass_(email, expires), expires_at: new Date(expires).toISOString(), me: me };
}

function staffPassSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('STAFF_PASS_KEY');
  if (!secret) {
    secret = randomHex_(64);
    props.setProperty('STAFF_PASS_KEY', secret);
  }
  return secret;
}

/** "email|expiry|signature". Only this script can sign one (the key is in Script Properties). */
function makeStaffPass_(email, expires) {
  const body = email + '|' + expires;
  return body + '|' + hmacHex_(body, staffPassSecret_());
}

/** The email in a pass this script signed and that has not expired, otherwise ''. */
function emailFromStaffPass_(pass) {
  const parts = String(pass || '').split('|');
  if (parts.length !== 3) return '';
  const body = parts[0] + '|' + parts[1];
  if (hmacHex_(body, staffPassSecret_()) !== parts[2] || !(Number(parts[1]) > Date.now())) return '';
  return parts[0];
}

/**
 * Public API: runs one staff function for the staff page, as the pass holder. Only the staff and admin functions
 * the staff deployment offers can be named, and each still checks the role itself (staffCall_). A removed or
 * inactive staff member is turned away at once, whatever their pass says.
 * Returns {result} or, for a problem the staff member should read (a toast), {error}.
 */
function staffApi_(request) {
  const name = String(request.fn || '');
  if (!/^(staff|admin)[A-Z][A-Za-z]*$/.test(name) || typeof globalThis[name] !== 'function') throw new ApiError('UNKNOWN_ACTION');
  const email = emailFromStaffPass_(request.pass);
  if (!email) throw new ApiError('SIGNED_OUT');
  passEmail_ = email;
  try {
    currentStaff_();
    try {
      return { result: globalThis[name].apply(null, Array.isArray(request.args) ? request.args : []) };
    } catch (err) {
      return { error: String((err && err.message) || err) };
    }
  } finally {
    passEmail_ = null;
  }
}
