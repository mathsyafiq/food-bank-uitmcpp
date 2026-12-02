// Staff page on the student app's site (docs/DECISIONS.md 41). Staff sign in with a code sent to their email
// (any address on the Staff tab, Gmail included), then get the same screens as the UiTM-only staff link
// (app.js, built from backend/ui by tools/build-staff-page.js). Calls that Apps Script pages make with
// google.script.run go to the public API instead, with a signed pass kept only in this browser tab:
// closing the tab signs out, and the pass ends after one shift.
(function () {
  'use strict';

  const PASS_KEY = 'foodbank.staffPass';
  const NOTE_KEY = 'foodbank.staffNote';
  const view = document.getElementById('view');

  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    Object.keys(props || {}).forEach((key) => {
      const value = props[key];
      if (value === undefined || value === null || value === false) return;
      if (key === 'class') node.className = value;
      else if (key.indexOf('on') === 0) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    });
    children.flat().forEach((child) => {
      if (child !== null && child !== undefined && child !== false) node.append(child instanceof Node ? child : String(child));
    });
    return node;
  }

  function session(key, value) {
    try {
      if (value === undefined) return JSON.parse(sessionStorage.getItem(key) || 'null');
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      return null; // Private mode without storage: sign in again on each page load.
    }
    return null;
  }

  function currentPass() {
    const pass = session(PASS_KEY);
    return pass && new Date(pass.expires_at) > new Date() ? pass : null;
  }

  // ---------- The public API ----------

  async function post(body) {
    let reply;
    try {
      const response = await fetch(window.APP_CONFIG.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // A "simple" request: Apps Script answers no preflight.
        body: JSON.stringify(body),
      });
      reply = await response.json();
    } catch (err) {
      throw new Error('No connection to the server. Check the internet and try again.');
    }
    if (!reply.ok) {
      const err = new Error(reply.error.en);
      err.code = reply.error.code;
      throw err;
    }
    return reply.data;
  }

  /** Ends the session and shows the sign-in form, with a note saying why. */
  function signOut(note) {
    session(PASS_KEY, null);
    if (note) session(NOTE_KEY, note);
    location.reload();
  }

  async function staffCall(fn, args) {
    if (fn === 'staffCarbonStyles') return (await fetch('carbon.html')).text(); // A plain file on this site.
    const pass = currentPass();
    if (!pass) {
      signOut('Your sign-in has ended. Please sign in again.');
      throw new Error('Signed out');
    }
    let data;
    try {
      data = await post({ action: 'staff', pass: pass.pass, fn: fn, args: args });
    } catch (err) {
      if (err.code === 'SIGNED_OUT' || err.code === 'NOT_STAFF') signOut(err.message);
      throw err;
    }
    if (data.error) throw new Error(data.error);
    return data.result;
  }

  // Stand-in for google.script.run, so app.js runs unchanged.
  function runner(ok, fail) {
    return new Proxy({}, {
      get(_, name) {
        if (name === 'withSuccessHandler') return (fn) => runner(fn, fail);
        if (name === 'withFailureHandler') return (fn) => runner(ok, fn);
        return (...args) => staffCall(String(name), args).then((r) => ok && ok(r), (e) => fail && fail(e));
      },
    });
  }
  window.google = { script: { run: runner() } };

  // ---------- Waiting on the server: the same spinner and top bar as app.js (decision 38) ----------

  function busy(button, promise) {
    if (!button.querySelector(':scope > .btn-spinner')) {
      const label = el('span', { class: 'btn-label' });
      label.append(...button.childNodes);
      button.append(label, el('span', { class: 'btn-spinner', 'aria-hidden': 'true' }));
    }
    button.classList.add('is-busy');
    button.setAttribute('aria-busy', 'true');
    document.documentElement.classList.add('waiting');
    const done = () => {
      button.classList.remove('is-busy');
      button.removeAttribute('aria-busy');
      document.documentElement.classList.remove('waiting');
    };
    promise.then(done, done);
    return promise;
  }

  // ---------- Sign-in ----------

  function askForEmail(note) {
    const email = el('input', { type: 'email', autocomplete: 'email', required: true, maxlength: '120', placeholder: 'name@gmail.com' });
    const error = el('p', { class: 'signin-error', role: 'alert' }, note || '');
    const send = el('button', { class: 'primary', type: 'submit' }, 'Email me a code');
    const form = el('form', { class: 'card signin', novalidate: true },
      el('h2', null, 'Staff sign-in'),
      el('p', { class: 'muted' }, 'Enter the email on the staff list (Gmail or UiTM). We will email you a 6-digit code.'),
      el('label', null, 'Email', email),
      error,
      el('div', { class: 'actions' }, send));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (send.classList.contains('is-busy')) return;
      error.textContent = '';
      try {
        const result = await busy(send, post({ action: 'staffRequestCode', payload: { email: email.value } }));
        askForCode(email.value.trim(), result.minutes);
      } catch (err) {
        error.textContent = err.message;
        email.focus();
      }
    });
    view.replaceChildren(form);
    email.focus();
  }

  function askForCode(email, minutes) {
    const code = el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', class: 'signin-code', placeholder: '123456' });
    const error = el('p', { class: 'signin-error', role: 'alert' });
    const go = el('button', { class: 'primary', type: 'submit' }, 'Sign in');
    const resend = el('button', { class: 'text-button', type: 'button' }, 'Send a new code');
    const form = el('form', { class: 'card signin', novalidate: true },
      el('h2', null, 'Check your email'),
      el('p', { class: 'muted' }, 'If ', el('b', null, email), ' is on the staff list, a code is on its way. It works for ' +
        minutes + ' minutes. Check the spam folder if it does not arrive.'),
      el('label', null, 'Code', code),
      error,
      el('div', { class: 'actions' }, go),
      el('p', { class: 'signin-links' },
        resend, ' · ', el('button', { class: 'text-button', type: 'button', onclick: () => askForEmail() }, 'Use a different email')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (go.classList.contains('is-busy')) return;
      error.textContent = '';
      try {
        const pass = await busy(go, post({ action: 'staffVerifyCode', payload: { email: email, code: code.value } }));
        session(PASS_KEY, pass);
        start(pass);
      } catch (err) {
        error.textContent = err.message;
        code.select();
      }
    });
    resend.addEventListener('click', async () => {
      if (resend.classList.contains('is-busy')) return;
      try {
        await busy(resend, post({ action: 'staffRequestCode', payload: { email: email } }));
        error.textContent = 'A new code is on its way.';
      } catch (err) {
        error.textContent = err.message;
      }
    });
    view.replaceChildren(form);
    code.focus();
  }

  // ---------- The staff screens ----------

  function start(pass) {
    window.BOOT = { me: pass.me };
    const who = document.getElementById('who');
    who.after(el('button', { class: 'secondary', type: 'button', onclick: () => signOut() }, 'Sign out'));
    view.replaceChildren(el('p', { class: 'muted' }, 'Loading…'));
    const script = document.createElement('script');
    script.src = 'app.js?v=' + encodeURIComponent(window.APP_CONFIG.version || '');
    document.body.append(script);
  }

  const note = session(NOTE_KEY);
  session(NOTE_KEY, null);
  const pass = currentPass();
  if (pass) start(pass);
  else askForEmail(note);
})();
