// The office password (docs/DECISIONS.md 43): lets someone in the office set up a pantry device when no staff
// member is free to issue a setup code. It works only on the device setup screen; it cannot open the staff
// page, change stock or see student data. Admins set it on the staff Setup page. Only a salted, repeated
// HMAC of it is kept, in Script Properties, never in the Sheet or the code.

const OFFICE_PASSWORD_MIN = 10;
const OFFICE_PASSWORD_ROUNDS = 1000;
const OFFICE_PASSWORD_TRIES = 5;
const OFFICE_PASSWORD_LOCK_SECONDS = 15 * 60;
const OFFICE_DEVICE_BY = 'office password';

function officePasswordHash_(password, salt, rounds) {
  let hash = hmacHex_(salt + ':' + password, salt);
  for (let i = 1; i < rounds; i++) hash = hmacHex_(hash + password, salt);
  return hash;
}

function officePasswordIsSet_() {
  return !!PropertiesService.getScriptProperties().getProperty('OFFICE_PASSWORD');
}

/** Admin: sets the office password, or turns it off with an empty one. */
function adminSetOfficePassword(password) {
  return staffCall_('admin', (me) => {
    const props = PropertiesService.getScriptProperties();
    const text = String(password == null ? '' : password);
    if (!text) {
      props.deleteProperty('OFFICE_PASSWORD');
      audit_(me, 'office_password_off', '');
      return { on: false };
    }
    if (text.length < OFFICE_PASSWORD_MIN || text.length > 200) throw new ApiError('PASSWORD_SHORT');
    const salt = randomHex_(32);
    props.setProperty('OFFICE_PASSWORD', ['v1', OFFICE_PASSWORD_ROUNDS, salt, officePasswordHash_(text, salt, OFFICE_PASSWORD_ROUNDS)].join('$'));
    CacheService.getScriptCache().remove('officefails');
    CacheService.getScriptCache().remove('officelock');
    audit_(me, 'office_password_set', '');
    return { on: true };
  });
}

/** Public API: the active pantries, for the device setup screen. Pantry names are on the QR posters anyway. */
function setupPantries_() {
  return {
    pantries: Db.read('Locations').filter((l) => truthy_(l.active) && l.type === 'PANTRY')
      .map((l) => ({ location_id: String(l.location_id), name: String(l.name) })),
    office_password: officePasswordIsSet_(),
  };
}

/**
 * Public API: sets up this device as a pantry device with the office password instead of a setup code.
 * The person types their name, which is recorded with the device and in AuditLog (decision 44). It is what they
 * typed, not checked: the record says who claimed to set the device up.
 * After 5 wrong passwords, password setup stops for 15 minutes for everyone; setup codes keep working.
 */
function redeemOfficePassword_(payload) {
  const saved = String(PropertiesService.getScriptProperties().getProperty('OFFICE_PASSWORD') || '');
  if (!saved) throw new ApiError('PASSWORD_OFF');
  const person = safeText_(payload.name, 80);
  if (person.replace(/^'/, '').length < 2) throw new ApiError('NAME_REQUIRED');
  const by = OFFICE_DEVICE_BY + ': ' + person;
  const cache = CacheService.getScriptCache();
  if (cache.get('officelock')) throw new ApiError('PASSWORD_LOCKED');
  const parts = saved.split('$');
  const password = String(payload.password == null ? '' : payload.password);
  if (!password || password.length > 200 || officePasswordHash_(password, parts[2], Number(parts[1])) !== parts[3]) {
    const fails = (Number(cache.get('officefails')) || 0) + 1;
    if (fails >= OFFICE_PASSWORD_TRIES) {
      cache.remove('officefails');
      cache.put('officelock', '1', OFFICE_PASSWORD_LOCK_SECONDS);
      audit_({ email: by }, 'office_password_locked', OFFICE_PASSWORD_TRIES + ' wrong passwords; the last by this name');
      throw new ApiError('PASSWORD_LOCKED');
    }
    cache.put('officefails', String(fails), OFFICE_PASSWORD_LOCK_SECONDS);
    throw new ApiError('PASSWORD_WRONG');
  }
  cache.remove('officefails');
  const label = safeText_(payload.label, 60) || 'Pantry device';
  return Db.withLock(() => {
    const device = createDevice_(payload.location_id, label, by);
    audit_({ email: by }, 'device_setup', device.label + ' at ' + device.location_name);
    return device;
  });
}
