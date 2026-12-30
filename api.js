/* Emulates google.script.run on top of the Apps Script JSON API (apps-script/Code.gs),
   so the rest of the app can keep calling google.script.run.withSuccessHandler(...).fn(...).
   Needs the globals API_URL and INITIAL_TOKEN from the inline config in app.html. */
(function () {
  'use strict';
  if (typeof google !== 'undefined' && google.script && google.script.run) return;

  const KEY_NAME = 'wedding_admin_key';
  const REQUEST_TIMEOUT_MS = 90000;           // uploads can be slow on mobile data
  let memKey = '';

  // ---- admin key storage (falls back to memory when storage is blocked, e.g. private mode) ----
  const getKey = () => { try { return localStorage.getItem(KEY_NAME) || sessionStorage.getItem(KEY_NAME) || memKey; } catch (e) { return memKey; } };
  const setKey = k => { memKey = k; try { localStorage.setItem(KEY_NAME, k); } catch (e) { try { sessionStorage.setItem(KEY_NAME, k); } catch (e2) { /* memory only */ } } };
  const clearKey = () => { memKey = ''; try { localStorage.removeItem(KEY_NAME); sessionStorage.removeItem(KEY_NAME); } catch (e) { /* ignore */ } };

  // ---- admin key dialog (window.prompt is blocked or hidden in many in-app browsers, e.g. Telegram) ----
  let pendingKey = null;                      // one dialog at a time, shared by parallel requests
  function askKey(wrong) {
    if (!pendingKey) pendingKey = openKeyDialog(wrong).finally(() => { pendingKey = null; });
    return pendingKey;
  }
  function openKeyDialog(wrong) {
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
      wrap.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.55);font-family:"Kantumruy Pro",system-ui,sans-serif';
      wrap.innerHTML =
        '<form style="width:100%;max-width:340px;background:#fff;color:#1f2937;border-radius:16px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.35)">' +
        '<h2 style="margin:0 0 4px;font-size:16px;font-weight:700">លេខសម្ងាត់អ្នកគ្រប់គ្រង</h2>' +
        '<p data-msg style="margin:0 0 12px;font-size:12px;color:#6b7280">Admin key</p>' +
        '<input type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;font-size:16px">' +
        '<div style="display:flex;gap:8px;margin-top:14px">' +
        '<button type="button" data-cancel style="flex:1;padding:10px;border:1px solid #d1d5db;border-radius:10px;background:#fff;font-size:14px">បោះបង់</button>' +
        '<button type="submit" style="flex:1;padding:10px;border:0;border-radius:10px;background:#92400e;color:#fff;font-size:14px;font-weight:600">បញ្ចូល</button></div></form>';
      const form = wrap.firstChild, input = form.querySelector('input'), msg = form.querySelector('[data-msg]');
      if (wrong) { msg.textContent = 'លេខសម្ងាត់មិនត្រឹមត្រូវ - សូមព្យាយាមម្តងទៀត (Wrong key, try again)'; msg.style.color = '#b91c1c'; }
      const done = v => { document.removeEventListener('keydown', onKey, true); wrap.remove(); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') done(null); };
      form.addEventListener('submit', e => { e.preventDefault(); done(input.value.trim() || null); });
      form.querySelector('[data-cancel]').addEventListener('click', () => done(null));
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(wrap);
      setTimeout(() => input.focus(), 30);
    });
  }

  // ---- one request (text/plain avoids a CORS preflight against script.google.com) ----
  async function post(fn, args, key) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS) : 0;
    try {
      const res = await fetch(API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ fn: fn, args: args, key: key }), signal: ctrl ? ctrl.signal : undefined
      });
      const text = await res.text();
      try { return JSON.parse(text); }
      catch (e) { throw new Error('Server did not return JSON. In Apps Script: Deploy > Web app > Execute as "Me", access "Anyone", then deploy a new version.'); }
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('Request timed out. Check your connection and try again.');
      throw e;
    } finally { clearTimeout(timer); }
  }

  async function call(fn, args) {
    if (!/^https:\/\/script\.google\.com\//.test(API_URL)) throw new Error('API_URL is not set in app.html');
    let asked = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      const used = getKey();
      const j = await post(fn, args, used);
      if (j && j.ok) return j.result;
      if (j && j.error === 'UNAUTHORIZED') {
        if (getKey() && getKey() !== used) continue;     // another request already entered a new key
        clearKey();
        const k = await askKey(asked);
        asked = true;
        if (!k) throw new Error('Unauthorized');
        setKey(k);
        continue;
      }
      throw new Error((j && j.error) || 'Server error');
    }
    throw new Error('Unauthorized');
  }

  function runner(ok, fail) {
    return new Proxy({}, { get: function (_, prop) {
      if (prop === 'withSuccessHandler') return f => runner(f, fail);
      if (prop === 'withFailureHandler') return f => runner(ok, f);
      return function () {
        // Two-argument then(): an error thrown inside the success handler must not be sent to the failure handler
        // (it would show a "server failed" message for what is really a page bug).
        call(String(prop), Array.prototype.slice.call(arguments)).then(
          r => { try { ok && ok(r); } catch (e) { console.error(e); } },
          e => { fail ? fail(e) : console.error(e); });
      };
    } });
  }
  window.google = { script: { run: runner(null, null) } };
})();
