// Alert emails (CLAUDE.md section 8). Emails never include student IDs, keys or names.

function alertRecipients_() {
  return Db.read('Staff').filter((s) => truthy_(s.active) && truthy_(s.receives_alerts)).map((s) => String(s.email));
}

function adminRecipients_() {
  return Db.read('Staff').filter((s) => truthy_(s.active) && String(s.role).toLowerCase() === 'admin').map((s) => String(s.email));
}

function escapeHtml_(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function htmlTable_(headers, rows) {
  const cell = 'style="border:1px solid #ccc;padding:4px 8px;text-align:left"';
  return '<table style="border-collapse:collapse">' +
    '<tr>' + headers.map((h) => '<th ' + cell + '>' + escapeHtml_(h) + '</th>').join('') + '</tr>' +
    rows.map((r) => '<tr>' + r.map((v) => '<td ' + cell + '>' + escapeHtml_(v) + '</td>').join('') + '</tr>').join('') +
    '</table>';
}

// A Gmail account may email 100 recipients a day (a Workspace account 1,500). Alerts always leave this many for
// staff sign-in codes; when the allowance is low they wait, and stock alerts try again at the next hourly run
// (docs/DECISIONS.md 42).
const SIGN_IN_EMAIL_RESERVE = 20;

/** Sends one email to the list. Returns false if there is no one to send to or the daily allowance is low. */
function sendMail_(to, subject, html) {
  if (!to.length) return false;
  if (MailApp.getRemainingDailyQuota() - to.length < SIGN_IN_EMAIL_RESERVE) {
    console.warn('Daily email allowance low: "' + subject + '" not sent.');
    return false;
  }
  const settings = getSettings_();
  const link = settings.staff_url ? '<p><a href="' + escapeHtml_(settings.staff_url) + '">Open the staff app</a></p>' : '';
  MailApp.sendEmail({
    to: to.join(','),
    subject: subject,
    htmlBody: html + link + '<p style="color:#666">Food Bank UiTMCPP. Sent automatically.</p>',
    name: 'Food Bank UiTMCPP',
  });
  return true;
}
