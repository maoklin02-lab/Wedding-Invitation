/* Wedding invitation - main app (admin dashboard + guest invitation).
   Loaded after js/api.js, which provides google.script.run on top of the Apps Script JSON API. */

// Guest links (?token= / ?guest=) must never show developer error banners to visitors.
const IS_GUEST_VIEW = !!(INITIAL_TOKEN || new URLSearchParams(location.search).get('guest'));

// The event happens in Cambodia: countdown and calendar use this offset, so every guest sees the same moment.
const EVENT_TZ = '+07:00';
function parseEventTime(v) {
  v = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v += 'T00:00';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v)) v += EVENT_TZ;
  return new Date(v);
}

// Heavy libraries are only needed by the admin (ticket image, Excel import, QR): load them on first use.
const LIB_URLS = {
  html2canvas: ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', () => window.html2canvas],
  xlsx: ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', () => window.XLSX],
  qrcode: ['https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js', () => window.QRCode]
};
const libPromises = {};
function loadLib(name) {
  const [url, get] = LIB_URLS[name];
  if (get()) return Promise.resolve(get());
  if (!libPromises[name]) {
    libPromises[name] = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = url; el.async = true;
      el.onload = () => (get() ? resolve(get()) : reject(new Error(name + ' failed to load')));
      el.onerror = () => { delete libPromises[name]; reject(new Error(name + ' failed to load')); };
      document.head.appendChild(el);
    });
  }
  return libPromises[name];
}

    window.__booted = true;
    function showErrorBanner(msg) { try { console.error(msg); if (IS_GUEST_VIEW && !/[?&]debug=1/.test(location.search)) return; let b = document.getElementById('err-banner');
      if (!b) { b = document.createElement('div'); b.id = 'err-banner'; b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#7f1d1d;color:#fff;font:12px/1.6 sans-serif;padding:10px 14px;white-space:pre-wrap;max-height:35vh;overflow:auto'; b.onclick = () => b.remove(); document.body.appendChild(b); }
      b.textContent = '⚠ ' + msg + '  (tap to close)'; } catch (e) {} }
    window.addEventListener('error', e => showErrorBanner((e.message || 'error') + (e.lineno ? ' @line ' + e.lineno : '')));
    window.addEventListener('unhandledrejection', e => showErrorBanner('Promise: ' + ((e.reason && e.reason.message) || e.reason)));
    const safe = (name, fn) => { try { fn(); } catch (e) { showErrorBanner(name + ': ' + ((e && e.message) || e)); } };
    const IS_GAS = () => typeof google !== 'undefined' && google.script && google.script.run;
    const GUEST_QS = (new URLSearchParams(location.search).get('guest') || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
    const GUEST_TOKEN = (typeof INITIAL_TOKEN === 'string' && INITIAL_TOKEN.indexOf('__GUEST') !== 0 && /^[A-Za-z0-9_-]+$/.test(INITIAL_TOKEN)) ? INITIAL_TOKEN : '';

    let currentGuestPage = 1, guestPageSize = 10;
    let currentExpensePage = 1, expensePageSize = 10;
    let currentGiftPage = 1, giftPageSize = 10;
    let guestSort = { key: null, dir: 1 }, expenseSort = { key: null, dir: 1 };

    const defaultGroups = [
      { id: 'gr1', en: 'Groom Family', km: 'ខាងកូនកំលោះ', status: 'Active' },
      { id: 'gr2', en: 'Bride Family', km: 'ខាងកូនក្រមុំ', status: 'Active' },
      { id: 'gr3', en: 'Friends', km: 'មិត្តភក្តិ', status: 'Active' }
    ];
    const defaultTags = [
      { id: 'tg1', en: 'VIP', km: 'VIP', status: 'Active' },
      { id: 'tg2', en: 'Relatives', km: 'សាច់ញាតិ', status: 'Active' },
      { id: 'tg3', en: 'Close Friends', km: 'ជិតស្និទ្ធ', status: 'Active' }
    ];
    const sampleGuests = [
      { id: 'g1', name: 'អាឡុង', nickname: 'Ah Long', group: 'ខាងកូនកំលោះ', tag: 'VIP', status: 'មិនទាន់ឆ្លើយតប', wishes: 'សូមជូនពរឱ្យមានសុភមង្គល!', notes: 'តុលេខ ១', lang: 'km', token: 'alahlong1' },
      { id: 'g2', name: 'សុខ ជា', nickname: 'Chea', group: 'មិត្តភក្តិ', tag: 'ជិតស្និទ្ធ', status: 'ចូលរួម', wishes: 'ជ័យយោ! រីករាយថ្ងៃការ', notes: '', lang: 'km', token: 'sokhchea2' }
    ];
    const sampleExpenses = [
      { id: 'exp1', name: 'សំអាងការ', planned: 4000, notes: 'សំអាងការថ្ងៃត្រង់ និងល្ងាច', payments: [{ title: 'កក់ប្រាក់ 50%', amount: 2000 }] }
    ];
    const sampleGifts = [
      { id: 'gft1', guestId: 'g1', guestName: 'អាឡុង', nickname: 'Ah Long', type: 'CASH', currency: 'KHR', amount: 100000, notes: 'ជូនពរជ័យ!' }
    ];

    const DEFAULT_PROGRAM = [
      { time: 'ពេលម៉ោង ០៧:០០ ព្រឹក', title: 'ពិធីសែនកាត់សក់ & ផ្ទឹម' },
      { time: 'ពេលម៉ោង ០៥:០០ ល្ងាច', title: 'ពិធីពិសាភោជនាហារ' }
    ];
    const defaultWeddingSettings = {
      program: '[]',
      groomName: '', brideName: '', theme: 'oliver-gold',
      date: '', venue: '',
      countdownAt: '',
      messageTemplate: 'ជម្រាបសួរ {GUEST_NAME} 🙏\n\nយើងខ្ញុំ សូមគោរពអញ្ជើញ {GUEST_NAME} ចូលរួមក្នុងពិធីមង្គលអាពាហ៍ពិពាហ៍របស់ {COUPLE} ដែលនឹងប្រព្រឹត្តទៅនាពេលខាងមុខនេះ។\n\nយើងខ្ញុំសូមអភ័យទោស ដែលអញ្ជើញតាមធៀបការឌីជីថលនេះ ដោយមិនបានជូនដោយផ្ទាល់ សង្ឃឹមថា {GUEST_NAME} មិនប្រកាន់ 🙏\n\nការអញ្ជើញចូលរួមរបស់ {GUEST_NAME} និងក្រុមគ្រួសារ ជាកិត្តិយសដ៏ធំសម្រាប់ពិធីមង្គលការរបស់យើងខ្ញុំ ❤️\n\nសម្រាប់ព័ត៌មានលម្អិត សូមចូលទៅកាន់តំណភ្ជាប់ខាងក្រោម៖\n{LINK}\n\nសូមអរគុណ 🙏',
      ticketTime: 'វេលាម៉ោង ៥:០០ ល្ងាច • 05:00 PM',
      ticketImage: 'https:\/\/images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&q=80&w=600',
      ticketCredit: 'រចនាធៀបឌីជីថលដោយ Modern Wedding'
    };

    let groupsList = [], tagsList = [], guestsData = [], expensesData = [], giftsData = [], weddingSettings = {};
    let scriptUrl = '';
    let guestMode = false;
    let selectedGuestIds = new Set(), selectedExpenseIds = new Set(), selectedGiftIds = new Set();
    let activeGuestIdForModal = null, currentMenuGuestId = null, activePublicGuestToken = null;
    let paymentCounter = 0, editState = { type: null, id: null };

    function changeAppTheme(themeName, save = false) {
      if (!themeName) themeName = 'oliver-gold';
      document.documentElement.setAttribute('data-theme', themeName);
      if (typeof applyPalette === 'function') applyPalette(themeName);
      weddingSettings.theme = themeName;
      
      const s1 = $('app-theme-selector'); if (s1) s1.value = themeName;
      const s2 = $('setting-theme'); if (s2) s2.value = themeName;

      if (save && IS_GAS()) {
        callServer('saveWeddingSettings', [{ theme: themeName }], () => {
          showToast('បានប្តូរ Theme ទៅជា ' + themeName);
        });
      }
    }

    function $(id) { return document.getElementById(id); }
    function esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    const ICON_FALLBACK = { 'send': '✉', 'more-vertical': '⋮', 'edit-3': '✎', 'trash-2': '🗑', 'rotate-ccw': '↻', 'qr-code': '▦', 'chevron-left': '‹', 'chevron-right': '›', 'x': '✕', 'plus': '+', 'plus-circle': '+', 'copy': '⧉', 'download': '⬇', 'upload': '⬆', 'search': '🔍', 'heart': '♥', 'settings': '⚙', 'arrow-up-down': '⇅', 'eye': '👁', 'sparkles': '✦', 'arrow-left': '←', 'share-2': '⤴', 'refresh-cw': '↻', 'palette': '🎨' };
    function refreshIcons() {
      try { if (window.lucide) { lucide.createIcons(); return; } } catch (e) {}
      document.querySelectorAll('i[data-lucide]').forEach(el => {
        if (!el.textContent) { el.textContent = ICON_FALLBACK[el.getAttribute('data-lucide')] || '•'; el.style.fontStyle = 'normal'; el.style.lineHeight = '1'; }
      });
    }
    window.addEventListener('load', refreshIcons);
    function showLoading(show) { const el = $('loading-spinner'); if (el) el.classList.toggle('hidden', !show); }
    function openModal(id) { $(id)?.classList.remove('hidden'); }
    function closeModal(id) { $(id)?.classList.add('hidden'); }
    function newId(prefix) { return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
    function newToken() {
      // 12 chars from a-z0-9; values >= 252 are skipped so every character is equally likely (252 = 36 * 7)
      const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789', c = window.crypto || window.msCrypto, out = [];
      while (out.length < 12) {
        const buf = new Uint8Array(24); c.getRandomValues(buf);
        for (const b of buf) if (b < 252 && out.length < 12) out.push(alphabet[b % 36]);
      }
      return out.join('');
    }
    function money(n) { return '$' + (parseFloat(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function upsertLocal(arr, obj) {
      const i = arr.findIndex(x => String(x.id) === String(obj.id));
      if (i >= 0) arr[i] = { ...arr[i], ...obj }; else arr.push(obj);
    }
    function cmp(a, b, dir) {
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * dir;
      return String(a == null ? '' : a).localeCompare(String(b == null ? '' : b), 'km') * dir;
    }

    function showToast(msg, type) {
      let box = $('toast-box');
      if (!box) {
        box = document.createElement('div');
        box.id = 'toast-box';
        box.className = 'fixed top-20 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 items-center pointer-events-none';
        document.body.appendChild(box);
      }
      const t = document.createElement('div');
      t.className = 'px-4 py-2 rounded-xl text-xs font-semibold shadow-lg text-white ' + (type === 'error' ? 'bg-rose-600' : 'theme-primary-bg');
      t.textContent = msg;
      box.appendChild(t);
      setTimeout(() => t.remove(), 2800);
    }

    function callServer(fn, args, onOk) {
      if (!IS_GAS()) { onOk && onOk({ success: true, local: true }); return; }
      showLoading(true);
      const runner = google.script.run
        .withSuccessHandler(res => { showLoading(false); onOk && onOk(res); })
        .withFailureHandler(err => {
          showLoading(false);
          console.error(err); showErrorBanner(fn + ': ' + ((err && err.message) || err));
          showToast('មានបញ្ហា: ' + ((err && err.message) || err), 'error');
        });
      runner[fn].apply(runner, args);
    }

    function copyText(text, okMsg) {
      const done = () => showToast(okMsg || 'បានចម្លងរួចរាល់!');
      const fallback = () => {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { showToast('មិនអាចចម្លងបានទេ', 'error'); }
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done).catch(fallback);
      else fallback();
    }

    document.addEventListener('DOMContentLoaded', () => {
      if (GUEST_TOKEN && IS_GAS()) initGuestMode(); else if (GUEST_QS && IS_GAS()) initGuestMode(true); else loadDataFromGoogleSheets();

      document.addEventListener('click', (e) => {
        const menu = $('dropdown-action-menu');
        if (menu && !menu.contains(e.target) && !e.target.closest('.btn-3dots-trigger')) menu.classList.add('hidden');
        const dd = $('guest-dropdown-list'), inp = $('guest-search-input');
        if (dd && inp && !dd.contains(e.target) && e.target !== inp) dd.classList.add('hidden');
      });
      window.addEventListener('scroll', () => $('dropdown-action-menu')?.classList.add('hidden'), true);
      startCountdownTimer();
    });

    function applyServerData(data) {
      if (data) {
        guestsData = data.guests || [];
        expensesData = data.expenses || [];
        giftsData = data.gifts || [];
        groupsList = (data.groups && data.groups.length) ? data.groups : [...defaultGroups];
        tagsList = (data.tags && data.tags.length) ? data.tags : [...defaultTags];
        scriptUrl = String(data.scriptUrl || '').replace(/\/dev$/, '/exec');
        weddingSettings = { ...defaultWeddingSettings };
        (data.settings || []).forEach(s => { if (s.value !== '' && s.value != null) weddingSettings[s.key] = s.value; });
      }
      selectedGuestIds = new Set([...selectedGuestIds].filter(id => guestsData.some(g => g.id === id)));
      selectedExpenseIds = new Set([...selectedExpenseIds].filter(id => expensesData.some(g => g.id === id)));
      selectedGiftIds = new Set([...selectedGiftIds].filter(id => giftsData.some(g => g.id === id)));

      if (weddingSettings.theme) {
        changeAppTheme(weddingSettings.theme, false);
      }
    }

    function loadDataFromGoogleSheets() {
      showLoading(true);
      if (IS_GAS()) {
        google.script.run
          .withSuccessHandler(data => { showLoading(false); safe('applyServerData', () => applyServerData(data)); initAppUI(); })
          .withFailureHandler(err => { showLoading(false); console.error(err); showErrorBanner('getAllWeddingData: ' + ((err && err.message) || err) + '\n→ Apps Script: run authorizeAll once, then Deploy > Manage deployments > New version.'); showToast('ទាញទិន្នន័យមិនបាន: ' + (err && err.message || err), 'error'); fallbackToLocal(); })
          .getAllWeddingData();
      } else {
        showLoading(false);
        fallbackToLocal();
      }
    }

    function fallbackToLocal() {
      if (!guestsData.length && !IS_GAS()) { guestsData = [...sampleGuests]; expensesData = [...sampleExpenses]; giftsData = [...sampleGifts]; }
      if (!groupsList.length) groupsList = [...defaultGroups];
      if (!tagsList.length) tagsList = [...defaultTags];
      if (!Object.keys(weddingSettings).length) weddingSettings = { ...defaultWeddingSettings };
      initAppUI();
    }

    function initAppUI() {
      window.__dataLoaded = true;
      [['renderGroupsList', renderGroupsList], ['renderTagsList', renderTagsList], ['updateGroupSelectDropdowns', updateGroupSelectDropdowns], ['updateTagSelectDropdowns', updateTagSelectDropdowns],
       ['renderGuestsTable', renderGuestsTable], ['renderExpensesTable', renderExpensesTable], ['renderGiftsTable', renderGiftsTable],
       ['loadSettingsToForm', loadSettingsToForm], ['loadKhqrForm', loadKhqrForm], ['renderKhqr', renderKhqr]].forEach(([n, f]) => safe(n, f));
      safe('refreshIcons', refreshIcons);
    }

    function initGuestMode(byName) {
      window.__dataLoaded = true;
      guestMode = true;
      $('admin-dashboard-container')?.classList.add('hidden');
      $('floating-khqr-btn')?.classList.add('hidden');
      document.querySelector('header')?.classList.add('hidden');
      $('public-guest-selector')?.classList.add('hidden');
      $('public-guest-selector')?.closest('.sticky')?.classList.add('hidden');
      $('public-back-btn')?.classList.add('hidden');
      $('public-invitation-container')?.classList.remove('hidden');
      showLoading(true);
      const run = google.script.run
        .withSuccessHandler(res => {
          showLoading(false);
          if (byName) {
            if (!res || res.disabled || !res.settings) { $('invitation-guest-name-display').textContent = 'តំណនេះមិនទាន់បើកទេ'; showToast('សូមប្រើតំណផ្ទាល់ខ្លួនដែលបានផ្ញើជូន', 'error'); return; }
            res.guest = { id: 'pub', name: GUEST_QS, nickname: '', token: 'pub', status: '', wishes: '' };
          }
          weddingSettings = { ...defaultWeddingSettings };
          if (res && res.settings) Object.keys(res.settings).forEach(k => { if (res.settings[k] !== '') weddingSettings[k] = res.settings[k]; });
          if (weddingSettings.theme) changeAppTheme(weddingSettings.theme, false);
          if (!res || !res.guest) {
            $('invitation-guest-name-display').textContent = 'ទំព័រនេះមិនត្រឹមត្រូវ';
            return;
          }
          guestsData = [res.guest];
          envPending = true;
          switchPublicGuestPreview(res.guest.token);
          refreshIcons();
        })
        .withFailureHandler(err => {
          showLoading(false); showToast('មានបញ្ហា: ' + (err && err.message || err), 'error');
          const nm = $('invitation-guest-name-display');
          if (nm) nm.innerHTML = 'ទាញទិន្នន័យមិនបាន · <button type="button" class="underline" onclick="location.reload()">ព្យាយាមម្តងទៀត</button>';
        });
      if (byName) run.getPublicInvitation(); else run.getGuestInvitation(GUEST_TOKEN);
    }

    function filterGuests() { currentGuestPage = 1; renderGuestsTable(); }

    function getFilteredGuests() {
      const q = ($('guest-search')?.value || '').trim().toLowerCase();
      const fg = $('filter-group')?.value || '', ft = $('filter-tag')?.value || '', fr = $('filter-rsvp')?.value || '';
      let list = guestsData.filter(g => {
        const okQ = !q || (g.name || '').toLowerCase().includes(q) || (g.nickname || '').toLowerCase().includes(q) || (g.notes || '').toLowerCase().includes(q);
        const status = g.status || 'មិនទាន់ឆ្លើយតប';
        return okQ && (!fg || g.group === fg) && (!ft || g.tag === ft) && (!fr || status === fr);
      });
      if (guestSort.key) list = [...list].sort((a, b) => cmp(a[guestSort.key], b[guestSort.key], guestSort.dir));
      return list;
    }
    function getGuestPageItems() {
      const f = getFilteredGuests();
      const pages = Math.max(1, Math.ceil(f.length / guestPageSize));
      if (currentGuestPage > pages) currentGuestPage = pages;
      const s = (currentGuestPage - 1) * guestPageSize;
      return { filtered: f, pages, items: f.slice(s, s + guestPageSize) };
    }

    function setBulkButton(id, count) {
      const b = $(id); if (!b) return;
      b.disabled = count === 0;
      b.className = count
        ? 'flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium px-3 py-2 rounded-xl border border-rose-600 transition'
        : 'flex items-center gap-1.5 bg-rose-50 text-rose-300 text-xs font-medium px-3 py-2 rounded-xl border border-rose-100 cursor-not-allowed transition';
      const sp = b.querySelector('span'); if (sp) sp.textContent = count ? `លុប (${count})` : 'លុប';
    }
    function setPager(prefix, page, pages) {
      const p = $(`btn-${prefix}-prev`), n = $(`btn-${prefix}-next`);
      if (p) { p.disabled = page <= 1; p.classList.toggle('cursor-not-allowed', page <= 1); }
      if (n) { n.disabled = page >= pages; n.classList.toggle('cursor-not-allowed', page >= pages); }
    }
    function syncCheckAll(checkId, items, selectedSet) {
      const c = $(checkId); if (!c) return;
      c.checked = items.length > 0 && items.every(i => selectedSet.has(i.id));
    }

    function renderGuestsTable() {
      const tbody = $('guests-table-body'); if (!tbody) return;

      let attending = 0, declined = 0, pending = 0;
      guestsData.forEach(g => {
        if (g.status === 'ចូលរួម') attending++;
        else if (g.status === 'មិនបានចូលរួម') declined++;
        else pending++;
      });
      $('metric-rsvp-attending').textContent = `${attending} នាក់`;
      $('metric-rsvp-declined').textContent = `${declined} នាក់`;
      $('metric-rsvp-pending').textContent = `${pending} នាក់`;

      const { filtered, pages, items } = getGuestPageItems();
      $('guest-count-badge').textContent = `${filtered.length}/${guestsData.length}`;
      $('total-guests-count').textContent = filtered.length;
      $('guest-pagination-info').textContent = `ទំព័រ ${currentGuestPage} នៃ ${pages}`;
      setPager('guest', currentGuestPage, pages);
      setBulkButton('btn-delete-selected', selectedGuestIds.size);
      syncCheckAll('check-all', items, selectedGuestIds);

      if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="9" class="p-8 text-center text-gray-400"><i data-lucide="users" class="w-8 h-8 mx-auto mb-2 opacity-50"></i><span>មិនមានទិន្នន័យភ្ញៀវឡើយ</span></td></tr>`;
        refreshIcons(); return;
      }

      tbody.innerHTML = items.map(g => {
        const status = g.status || 'មិនទាន់ឆ្លើយតប';
        let badge = 'bg-amber-50 text-amber-600 border-amber-200';
        if (status === 'ចូលរួម') badge = 'bg-emerald-50 text-emerald-600 border-emerald-200';
        else if (status === 'មិនបានចូលរួម') badge = 'bg-rose-50 text-rose-600 border-rose-200';
        const id = esc(g.id);
        return `
          <tr class="hover:bg-rose-50/30 transition group">
            <td class="p-3 pl-4"><input type="checkbox" onchange="toggleGuestSelect('${id}', this.checked)" ${selectedGuestIds.has(g.id) ? 'checked' : ''} class="rounded text-rose-600"></td>
            <td class="p-3 font-semibold text-gray-800">${esc(g.name)}</td>
            <td class="p-3 text-gray-500">${esc(g.nickname) || 'N/A'}</td>
            <td class="p-3 text-gray-600">${esc(g.group) || 'N/A'}</td>
            <td class="p-3">${g.tag ? `<span class="px-2 py-0.5 theme-light-bg theme-primary-text rounded-md text-[11px] border border-rose-100">${esc(g.tag)}</span>` : 'N/A'}</td>
            <td class="p-3"><span class="px-2.5 py-1 rounded-full text-[11px] font-medium border ${badge}">${esc(status)}</span></td>
            <td class="p-3 text-gray-500 truncate max-w-[120px]" title="${esc(g.wishes)}">${esc(g.wishes) || 'N/A'}</td>
            <td class="p-3 text-gray-500 truncate max-w-[120px]" title="${esc(g.notes)}">${esc(g.notes) || 'N/A'}</td>
            <td class="p-3 text-right pr-4">
              <div class="flex items-center justify-end gap-1">
                <button type="button" title="ផ្ញើតំណអញ្ជើញ" onclick="openInvitationLinkModal('${id}')" class="p-1.5 hover:bg-amber-100 text-amber-700 rounded-lg"><i data-lucide="send" class="w-4 h-4"></i></button>
                <button type="button" onclick="toggleActionMenu(event, '${id}')" class="btn-3dots-trigger p-1.5 hover:bg-gray-100 text-gray-500 rounded-lg"><i data-lucide="more-vertical" class="w-4 h-4"></i></button>
              </div>
            </td>
          </tr>`;
      }).join('');
      refreshIcons();
    }

    function sortGuests(key) {
      guestSort = { key, dir: guestSort.key === key ? -guestSort.dir : 1 };
      renderGuestsTable();
    }
    function toggleGuestSelect(id, checked) {
      checked ? selectedGuestIds.add(id) : selectedGuestIds.delete(id);
      renderGuestsTable();
    }
    function toggleSelectAllGuests(cb) {
      getGuestPageItems().items.forEach(g => cb.checked ? selectedGuestIds.add(g.id) : selectedGuestIds.delete(g.id));
      renderGuestsTable();
    }
    function changeGuestPageSize(v) { guestPageSize = parseInt(v, 10) || 10; currentGuestPage = 1; renderGuestsTable(); }
    function prevGuestPage() { if (currentGuestPage > 1) { currentGuestPage--; renderGuestsTable(); } }
    function nextGuestPage() { const { pages } = getGuestPageItems(); if (currentGuestPage < pages) { currentGuestPage++; renderGuestsTable(); } }

    function ensureOption(selectEl, value) {
      if (!selectEl || !value) return;
      if (![...selectEl.options].some(o => o.value === value)) {
        const o = document.createElement('option'); o.value = value; o.textContent = value + ' (បិទ)'; selectEl.appendChild(o);
      }
    }

    function openAddNewGuestModal() {
      $('form-add-guest').reset();
      $('edit-guest-id').value = '';
      $('modal-guest-title').textContent = 'បន្ថែមភ្ញៀវថ្មី';
      $('btn-label-guest').textContent = 'រក្សាទុក';
      updateGroupSelectDropdowns(); updateTagSelectDropdowns();
      openModal('modal-add-guest');
    }
    function openEditGuestModal(id) {
      const g = guestsData.find(x => x.id === id); if (!g) return;
      $('form-add-guest').reset();
      updateGroupSelectDropdowns(); updateTagSelectDropdowns();
      $('edit-guest-id').value = g.id;
      $('input-guest-name').value = g.name || '';
      $('input-guest-nickname').value = g.nickname || '';
      ensureOption($('input-guest-group'), g.group); $('input-guest-group').value = g.group || '';
      ensureOption($('input-guest-tag'), g.tag); $('input-guest-tag').value = g.tag || '';
      $('input-guest-notes').value = g.notes || '';
      $('input-guest-lang').value = g.lang || 'km';
      $('modal-guest-title').textContent = 'កែសម្រួលភ្ញៀវ';
      $('btn-label-guest').textContent = 'រក្សាទុកការកែប្រែ';
      openModal('modal-add-guest');
    }

    function handleSaveGuest(e) {
      e.preventDefault();
      const editId = $('edit-guest-id').value;
      const old = editId ? guestsData.find(g => g.id === editId) : null;
      const name = $('input-guest-name').value.trim();
      if (!name) { showToast('សូមបញ្ចូលឈ្មោះភ្ញៀវ', 'error'); return; }
      const guest = {
        id: editId || newId('g'),
        name,
        nickname: $('input-guest-nickname').value.trim(),
        group: $('input-guest-group').value,
        tag: $('input-guest-tag').value,
        status: old ? (old.status || 'មិនទាន់ឆ្លើយតប') : 'មិនទាន់ឆ្លើយតប',
        wishes: old ? (old.wishes || '') : '',
        notes: $('input-guest-notes').value.trim(),
        lang: $('input-guest-lang').value,
        token: (old && old.token) ? old.token : newToken()
      };
      callServer('saveGuestToSheet', [guest], () => {
        upsertLocal(guestsData, guest);
        closeModal('modal-add-guest');
        renderGuestsTable();
        showToast(editId ? 'បានកែប្រែភ្ញៀវ' : 'បានបន្ថែមភ្ញៀវ');
      });
    }

    function confirmDeleteSelectedGuests() {
      const ids = [...selectedGuestIds]; if (!ids.length) return;
      openConfirmDeleteModal(`តើអ្នកពិតជាចង់លុបភ្ញៀវ ${ids.length} នាក់មែនទេ?`, () => {
        callServer('deleteGuestsBulk', [ids], () => {
          guestsData = guestsData.filter(g => !selectedGuestIds.has(g.id));
          selectedGuestIds.clear(); renderGuestsTable(); showToast('បានលុបរួចរាល់');
        });
      });
    }
    function deleteSingleGuest(id) {
      callServer('deleteGuestFromSheet', [id], () => {
        guestsData = guestsData.filter(g => g.id !== id);
        selectedGuestIds.delete(id); renderGuestsTable(); showToast('បានលុបភ្ញៀវ');
      });
    }

    function toggleActionMenu(event, id) {
      event.stopPropagation();
      const menu = $('dropdown-action-menu');
      if (!menu.classList.contains('hidden') && currentMenuGuestId === id) { menu.classList.add('hidden'); return; }
      currentMenuGuestId = id;
      const r = event.currentTarget.getBoundingClientRect();
      menu.classList.remove('hidden');
      const h = menu.offsetHeight || 130;
      let top = r.bottom + 4; if (top + h > window.innerHeight - 8) top = r.top - h - 4;
      menu.style.top = Math.max(8, top) + 'px';
      menu.style.left = Math.max(8, r.right - 176) + 'px';
    }
    function handleMenuEdit() { $('dropdown-action-menu').classList.add('hidden'); openEditGuestModal(currentMenuGuestId); }
    function handleMenuDigitalTicket() { $('dropdown-action-menu').classList.add('hidden'); openTicketModal(currentMenuGuestId); }
    function handleMenuDelete() {
      $('dropdown-action-menu').classList.add('hidden');
      const id = currentMenuGuestId, g = guestsData.find(x => x.id === id); if (!g) return;
      openConfirmDeleteModal(`តើអ្នកពិតជាចង់លុបភ្ញៀវ "${g.name}" មែនទេ?`, () => deleteSingleGuest(id));
    }

    function buildGuestLink(g) {
      const sb = String(weddingSettings.shareBase || '').trim();
      const base = /^https?:/i.test(sb) ? sb : (location.href.split('?')[0].split('#')[0]);
      return `${base}${base.indexOf('?') > -1 ? '&' : '?'}token=${encodeURIComponent(g.token)}`;
    }
    const OLD_MSG_TPL = 'សូមគោរពអញ្ជើញ {GUEST_NAME} ចូលរួមពិធីអាពាហ៍ពិពាហ៍របស់យើងខ្ញុំ។ សូមចុចតំណភ្ជាប់នេះដើម្បីមើលធៀបការ៖ {LINK}';
    function currentMsgTpl() {
      const t = weddingSettings.messageTemplate;
      return (t && t !== OLD_MSG_TPL) ? t : defaultWeddingSettings.messageTemplate;
    }
    function useSampleTemplate() { $('setting-msg-template').value = defaultWeddingSettings.messageTemplate; }
    function buildMessage(g) {
      const couple = [weddingSettings.groomName || defaultWeddingSettings.groomName, weddingSettings.brideName || defaultWeddingSettings.brideName].filter(Boolean).join(' & ');
      return currentMsgTpl()
        .replace(/\{GUEST_NAME\}/g, g.nickname || g.name)
        .replace(/\{COUPLE\}/g, couple)
        .replace(/\{VENUE\}/g, weddingSettings.venue || '')
        .replace(/\{LINK\}/g, buildGuestLink(g));
    }
    function openInvitationLinkModal(id) {
      const g = guestsData.find(x => x.id === id); if (!g) return;
      activeGuestIdForModal = id;
      $('link-modal-guest-name').textContent = g.name;
      $('modal-link-input').value = buildGuestLink(g);
      openModal('modal-invitation-link');
    }
    function activeModalGuest() { return guestsData.find(x => x.id === activeGuestIdForModal); }
    function copyOnlyLink() { copyText($('modal-link-input').value, 'បានចម្លងតំណ!'); }
    function copyLinkWithMessage() { const g = activeModalGuest(); if (g) copyText(buildMessage(g), 'បានចម្លងសារ!'); }
    function copyAllSelectedLinks() {
      const sel = guestsData.filter(g => selectedGuestIds.has(g.id));
      if (!sel.length) { showToast('សូមជ្រើសរើសភ្ញៀវជាមុនសិន', 'error'); return; }
      copyText(sel.map(g => `${g.name}: ${buildGuestLink(g)}`).join('\n'), `បានចម្លងតំណ ${sel.length} នាក់`);
    }
    function resetGuestToken() {
      const g = activeModalGuest(); if (!g) return;
      const modal = $('modal-confirm-reset');
      if (modal) {
        modal.classList.remove('hidden');
        const btnReset = $('btn-execute-reset');
        btnReset.onclick = () => {
          closeModal('modal-confirm-reset');
          const upd = { ...g, token: newToken() };
          callServer('saveGuestToSheet', [upd], () => {
            upsertLocal(guestsData, upd);
            $('modal-link-input').value = buildGuestLink(upd);
            renderGuestsTable(); 
            showToast('បានបង្កើតតំណថ្មី');
          });
        };
      }
    }

    function openCustomSettingsModal() {
      $('setting-msg-template').value = currentMsgTpl();
      $('setting-share-base').value = weddingSettings.shareBase || '';
      $('setting-preview-photo').value = weddingSettings.previewPhoto || ''; updatePreviewThumb();
      $('setting-ticket-time').value = weddingSettings.ticketTime || '';
      $('setting-ticket-image').value = weddingSettings.ticketImage || '';
      setTicketUI();
      openModal('modal-custom-invitation-settings');
    }
    function saveCustomInvitationSettings() {
      const s = {
        messageTemplate: $('setting-msg-template').value.trim() || defaultWeddingSettings.messageTemplate,
        shareBase: $('setting-share-base').value.trim(),
        previewPhoto: normUrl($('setting-preview-photo').value),
        ticketTime: $('setting-ticket-time').value.trim(),
        ticketImage: $('setting-ticket-image').value.trim(),
        ticketMode: ticketModeNow(),
        ticketOverlay: $('setting-ticket-overlay').checked ? '1' : '0',
        ticketCredit: $('setting-ticket-credit').value.trim()
      };
      callServer('saveWeddingSettings', [s], () => {
        weddingSettings = { ...weddingSettings, ...s };
        closeModal('modal-custom-invitation-settings');
        showToast('បានរក្សាទុក');
      });
    }

    function firstCardPhoto() { return safeUrl(asList(weddingSettings.cardPhotos).filter(Boolean)[0] || weddingSettings.cardPhoto); }
    function ticketModeNow() { const r = document.querySelector('input[name="ticket-mode"]:checked'); return r ? r.value : 'card'; }
    function setTicketUI() {
      const mode = weddingSettings.ticketMode || 'card';
      document.querySelectorAll('input[name="ticket-mode"]').forEach(r => { r.checked = r.value === mode; });
      $('setting-ticket-overlay').checked = weddingSettings.ticketOverlay !== '0';
      $('setting-ticket-credit').value = weddingSettings.ticketCredit || '';
      updateTicketPreview();
    }
    function updateTicketPreview() {
      const mode = ticketModeNow(), img = $('tk-prev-img'); if (!img) return;
      $('tk-custom').style.display = mode === 'custom' ? '' : 'none';
      $('tk-card-note').style.display = mode === 'card' ? '' : 'none';
      const raw = mode === 'card' ? firstCardPhoto() : ($('setting-ticket-image').value.trim() || defaultWeddingSettings.ticketImage);
      const u = imgUrl(safeUrl(raw));
      img.onerror = () => imgFail(img);
      img.dataset.src = raw || ''; img.dataset.k = 0;
      if (u) img.src = u; else img.removeAttribute('src');
      img.style.display = u ? '' : 'none';
      $('tk-empty').style.display = u ? 'none' : '';
      $('tk-prev-ov').style.display = (mode === 'custom' && $('setting-ticket-overlay').checked) ? '' : 'none';
      $('tk-prev-date').textContent = weddingSettings.date || '';
      $('tk-prev-time').textContent = $('setting-ticket-time').value.trim();
    }
    function handleTicketFile(input) {
      const f0 = input.files && input.files[0]; if (!f0) return;
      cropPhoto(f0, 16 / 9, 'កាត់រូបសំបុត្រ (១៦:៩)').then(f => {
        if (!f) { input.value = ''; return; }
        withBusy(async () => { $('setting-ticket-image').value = await uploadImage(f); updateTicketPreview(); showToast('បានផ្ទុករូបសំបុត្រ — សូមចុចរក្សាទុក'); input.value = ''; });
      });
    }
    function openTicketModalFromLinkModal() { closeModal('modal-invitation-link'); openTicketModal(activeGuestIdForModal); }
    function openTicketModal(id) {
      const g = guestsData.find(x => x.id === id); if (!g) return;
      activeGuestIdForModal = id;
      $('ticket-guest-name-body').textContent = g.nickname || g.name;
      $('ticket-date-display').textContent = weddingSettings.date || '';
      $('ticket-time-display').textContent = weddingSettings.ticketTime || '';
      $('ticket-credit-display').textContent = weddingSettings.ticketCredit || defaultWeddingSettings.ticketCredit;
      const img = $('ticket-img-element');
      img.removeAttribute('crossorigin'); img.onerror = () => imgFail(img);
      const mode = weddingSettings.ticketMode || 'card';
      const firstCard = firstCardPhoto();
      const cardUrl = (mode === 'card' && firstCard) ? imgUrl(firstCard) : '';
      const wrap = $('ticket-img-wrap'), ov = $('ticket-img-overlay');
      if (cardUrl) {
        wrap.classList.remove('h-44', 'bg-gray-900'); wrap.classList.add('bg-white');
        img.className = 'w-full h-auto block'; ov.classList.add('hidden');
        img.dataset.src = firstCard; img.dataset.k = 0;
        img.src = cardUrl;
        imageSrcFor(firstCard, src => { img.src = src; });
      } else {
        const raw = safeUrl(weddingSettings.ticketImage || defaultWeddingSettings.ticketImage);
        wrap.classList.add('h-44', 'bg-gray-900'); wrap.classList.remove('bg-white');
        img.className = 'w-full h-full object-cover opacity-85';
        ov.classList.toggle('hidden', weddingSettings.ticketOverlay === '0');
        img.dataset.src = raw; img.dataset.k = 0;
        img.src = imgUrl(raw);
        imageSrcFor(raw, src => { img.src = src; });
      }
      const box = $('qrcode-container'); box.innerHTML = '';
      loadLib('qrcode')
        .then(QR => { box.innerHTML = ''; new QR(box, { text: buildGuestLink(g), width: 128, height: 128, correctLevel: QR.CorrectLevel.M }); })
        .catch(() => { box.textContent = 'QR មិនអាចបង្កើតបាន'; });
      openModal('modal-digital-ticket');
      fitTicketName(); setTimeout(fitTicketName, 200);
    }
    function fitTicketName() {
      const el = $('ticket-guest-name-body'); if (!el) return;
      let size = 18; el.style.fontSize = size + 'px'; el.style.whiteSpace = 'nowrap';
      while (el.scrollWidth > el.clientWidth + 1 && size > 11) { size -= 1; el.style.fontSize = size + 'px'; }
      if (el.scrollWidth > el.clientWidth + 1) el.style.whiteSpace = 'normal';
    }
    function renderTicketCanvas() {
      return loadLib('html2canvas').then(h2c => h2c($('ticket-card-export'), { useCORS: true, scale: 2, backgroundColor: '#ffffff' }));
    }
    function downloadTicketImage() {
      const g = activeModalGuest();
      showLoading(true);
      renderTicketCanvas().then(canvas => {
        showLoading(false);
        const a = document.createElement('a');
        a.download = `ticket-${(g && g.token) || 'guest'}.png`;
        a.href = canvas.toDataURL('image/png');
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      }).catch(err => { showLoading(false); console.error(err); showToast('ទាញយកមិនបានទេ', 'error'); });
    }
    function shareTicket() {
      const g = activeModalGuest(); if (!g) return;
      const link = buildGuestLink(g), text = buildMessage(g);
      renderTicketCanvas().then(canvas => new Promise(res => canvas.toBlob(res, 'image/png')))
        .then(blob => {
          const file = blob ? new File([blob], 'ticket.png', { type: 'image/png' }) : null;
          if (file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], text });
          if (navigator.share) return navigator.share({ title: 'សំបុត្រអញ្ជើញ', text, url: link });
          copyText(text, 'បានចម្លងសារ សម្រាប់ចែករំលែក');
        })
        .catch(err => { if (err && err.name === 'AbortError') return; copyText(text, 'បានចម្លងសារ សម្រាប់ចែករំលែក'); });
    }

    function paidOf(e) { return (e.payments || []).reduce((s, p) => s + (parseFloat(p.amount) || 0), 0); }
    function filterExpenses() { currentExpensePage = 1; renderExpensesTable(); }
    function getExpensePage() {
      const q = ($('expense-search')?.value || '').trim().toLowerCase();
      let f = expensesData.filter(e => !q || (e.name || '').toLowerCase().includes(q) || (e.notes || '').toLowerCase().includes(q));
      if (expenseSort.key) {
        f = [...f].sort((a, b) => {
          if (expenseSort.key === 'paid') return cmp(paidOf(a), paidOf(b), expenseSort.dir);
          if (expenseSort.key === 'planned') return cmp(parseFloat(a.planned) || 0, parseFloat(b.planned) || 0, expenseSort.dir);
          return cmp(a[expenseSort.key], b[expenseSort.key], expenseSort.dir);
        });
      }
      const pages = Math.max(1, Math.ceil(f.length / expensePageSize));
      if (currentExpensePage > pages) currentExpensePage = pages;
      const s = (currentExpensePage - 1) * expensePageSize;
      return { filtered: f, pages, items: f.slice(s, s + expensePageSize) };
    }

    function renderExpensesTable() {
      const tbody = $('expenses-table-body'); if (!tbody) return;
      let planned = 0, paid = 0;
      expensesData.forEach(e => { planned += parseFloat(e.planned) || 0; paid += paidOf(e); });
      $('metric-expense-planned').textContent = money(planned);
      $('metric-expense-paid').textContent = money(paid);
      $('metric-expense-remaining').textContent = money(Math.max(0, planned - paid));

      const { filtered, pages, items } = getExpensePage();
      $('total-expenses-count').textContent = filtered.length;
      $('expense-pagination-info').textContent = `ទំព័រ ${currentExpensePage} នៃ ${pages}`;
      setPager('expense', currentExpensePage, pages);
      setBulkButton('btn-delete-selected-expenses', selectedExpenseIds.size);
      syncCheckAll('check-all-expenses', items, selectedExpenseIds);

      if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-gray-400"><i data-lucide="wallet" class="w-8 h-8 mx-auto mb-2 opacity-50"></i><span>មិនមានទិន្នន័យចំណាយឡើយ</span></td></tr>`;
        refreshIcons(); return;
      }
      tbody.innerHTML = items.map(exp => {
        const id = esc(exp.id), p = parseFloat(exp.planned) || 0, paidT = paidOf(exp);
        const pct = p > 0 ? Math.min(Math.round(paidT / p * 100), 100) : 0;
        return `
          <tr class="hover:bg-rose-50/30 transition group">
            <td class="p-3 pl-4"><input type="checkbox" onchange="toggleExpenseSelect('${id}', this.checked)" ${selectedExpenseIds.has(exp.id) ? 'checked' : ''} class="rounded text-rose-600"></td>
            <td class="p-3 font-semibold theme-primary-text">${esc(exp.name)}</td>
            <td class="p-3 font-semibold text-gray-800">${money(p)}</td>
            <td class="p-3">
              <div class="space-y-1">
                <div class="flex items-center justify-between text-[11px] font-semibold">
                  <span class="text-gray-800">${money(paidT)}</span><span class="text-gray-500">${money(p)}</span>
                </div>
                <div class="w-full bg-gray-100 h-2 rounded-full overflow-hidden"><div class="theme-accent-gold-bg h-full rounded-full transition-all duration-300" style="width:${pct}%"></div></div>
              </div>
            </td>
            <td class="p-3 text-gray-500">${esc(exp.notes) || 'N/A'}</td>
            <td class="p-3 text-right pr-4">
              <div class="flex items-center justify-end gap-1">
                <button type="button" onclick="openEditExpenseModal('${id}')" class="p-1.5 hover:bg-gray-100 text-gray-600 rounded-lg"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                <button type="button" onclick="confirmDeleteExpense('${id}')" class="p-1.5 hover:bg-rose-50 text-rose-500 rounded-lg"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
              </div>
            </td>
          </tr>`;
      }).join('');
      refreshIcons();
    }

    function sortExpenses(key) { expenseSort = { key, dir: expenseSort.key === key ? -expenseSort.dir : 1 }; renderExpensesTable(); }
    function toggleExpenseSelect(id, c) { c ? selectedExpenseIds.add(id) : selectedExpenseIds.delete(id); renderExpensesTable(); }
    function toggleSelectAllExpenses(cb) { getExpensePage().items.forEach(e => cb.checked ? selectedExpenseIds.add(e.id) : selectedExpenseIds.delete(e.id)); renderExpensesTable(); }
    function changeExpensePageSize(v) { expensePageSize = parseInt(v, 10) || 10; currentExpensePage = 1; renderExpensesTable(); }
    function prevExpensePage() { if (currentExpensePage > 1) { currentExpensePage--; renderExpensesTable(); } }
    function nextExpensePage() { if (currentExpensePage < getExpensePage().pages) { currentExpensePage++; renderExpensesTable(); } }

    function openAddNewExpenseModal() {
      $('form-add-expense').reset();
      $('edit-expense-id').value = '';
      $('modal-expense-title').textContent = 'បន្ថែមចំណាយថ្មី';
      $('payment-rows-container').innerHTML = '';
      addPaymentRow();
      updatePaymentTotal();
      openModal('modal-add-expense');
    }
    function openEditExpenseModal(id) {
      const e = expensesData.find(x => x.id === id); if (!e) return;
      $('form-add-expense').reset();
      $('edit-expense-id').value = e.id;
      $('modal-expense-title').textContent = 'កែសម្រួលចំណាយ';
      $('input-expense-name').value = e.name || '';
      $('input-expense-planned').value = e.planned || '';
      $('input-expense-notes').value = e.notes || '';
      $('payment-rows-container').innerHTML = '';
      (e.payments || []).forEach(p => addPaymentRow(p));
      updatePaymentTotal();
      openModal('modal-add-expense');
    }
    function addPaymentRow(p) {
      paymentCounter++;
      const n = paymentCounter;
      const html = `<div id="p-row-${n}" class="flex gap-2 items-center">
        <input type="text" class="payment-title-input w-1/2 p-2 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-400" placeholder="ចំណងជើង" value="${esc(p && p.title)}">
        <input type="number" step="0.01" min="0" oninput="updatePaymentTotal()" class="payment-amount-input w-1/2 p-2 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-400" placeholder="0.00" value="${p && p.amount ? esc(p.amount) : ''}">
        <button type="button" onclick="removePaymentRow(${n})" class="p-2 text-rose-500 hover:bg-rose-50 rounded-xl flex-shrink-0"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
      </div>`;
      $('payment-rows-container')?.insertAdjacentHTML('beforeend', html);
      refreshIcons();
    }
    function removePaymentRow(n) { $(`p-row-${n}`)?.remove(); updatePaymentTotal(); }
    function updatePaymentTotal() {
      let t = 0;
      document.querySelectorAll('#payment-rows-container .payment-amount-input').forEach(i => t += parseFloat(i.value) || 0);
      $('total-payment-calculated').textContent = money(t);
    }

    function handleSaveExpense(e) {
      e.preventDefault();
      const editId = $('edit-expense-id').value;
      const name = $('input-expense-name').value.trim();
      if (!name) { showToast('សូមបញ្ចូលឈ្មោះចំណាយ', 'error'); return; }
      const payments = [];
      document.querySelectorAll('#payment-rows-container > div').forEach(row => {
        const title = row.querySelector('.payment-title-input')?.value.trim() || '';
        const amount = parseFloat(row.querySelector('.payment-amount-input')?.value) || 0;
        if (title || amount > 0) payments.push({ title, amount });
      });
      const exp = { id: editId || newId('exp'), name, planned: parseFloat($('input-expense-planned').value) || 0, notes: $('input-expense-notes').value.trim(), payments };
      callServer('saveExpenseToSheet', [exp], () => {
        upsertLocal(expensesData, exp);
        closeModal('modal-add-expense'); renderExpensesTable();
        showToast(editId ? 'បានកែប្រែចំណាយ' : 'បានបន្ថែមចំណាយ');
      });
    }
    function confirmDeleteExpense(id) { openConfirmDeleteModal('តើអ្នកពិតជាចង់លុបការចំណាយនេះមែនទេ?', () => deleteSingleExpense(id)); }
    function deleteSingleExpense(id) {
      callServer('deleteExpenseFromSheet', [id], () => {
        expensesData = expensesData.filter(e => e.id !== id); selectedExpenseIds.delete(id);
        renderExpensesTable(); showToast('បានលុបចំណាយ');
      });
    }
    function confirmDeleteSelectedExpenses() {
      const ids = [...selectedExpenseIds]; if (!ids.length) return;
      openConfirmDeleteModal(`តើអ្នកពិតជាចង់លុបចំណាយ ${ids.length} ធាតុមែនទេ?`, () => {
        callServer('deleteExpensesBulk', [ids], () => {
          expensesData = expensesData.filter(e => !selectedExpenseIds.has(e.id));
          selectedExpenseIds.clear(); renderExpensesTable(); showToast('បានលុបរួចរាល់');
        });
      });
    }

    function filterGifts() { currentGiftPage = 1; renderGiftsTable(); }
    function getGiftPage() {
      const q = ($('gift-search')?.value || '').trim().toLowerCase();
      const ft = $('filter-gift-type')?.value || '', fc = $('filter-gift-currency')?.value || '';
      const f = giftsData.filter(g =>
        (!q || (g.guestName || '').toLowerCase().includes(q) || (g.nickname || '').toLowerCase().includes(q) || (g.notes || '').toLowerCase().includes(q)) &&
        (!ft || g.type === ft) && (!fc || g.currency === fc));
      const pages = Math.max(1, Math.ceil(f.length / giftPageSize));
      if (currentGiftPage > pages) currentGiftPage = pages;
      const s = (currentGiftPage - 1) * giftPageSize;
      return { filtered: f, pages, items: f.slice(s, s + giftPageSize) };
    }

    function renderGiftsTable() {
      const tbody = $('gifts-table-body'); if (!tbody) return;
      let usd = 0, khr = 0;
      giftsData.forEach(g => { const a = parseFloat(g.amount) || 0; if (g.currency === 'USD') usd += a; else if (g.currency === 'KHR') khr += a; });
      $('metric-gift-count').textContent = giftsData.length;
      $('metric-usd-total').textContent = money(usd);
      $('metric-khr-total').textContent = '៛' + khr.toLocaleString('en-US');
      $('metric-combined-usd').textContent = money(usd + khr / 4000);

      const { filtered, pages, items } = getGiftPage();
      $('total-gifts-table-count').textContent = filtered.length;
      $('gift-pagination-info').textContent = `ទំព័រ ${currentGiftPage} នៃ ${pages}`;
      setPager('gift', currentGiftPage, pages);
      setBulkButton('btn-delete-selected-gifts', selectedGiftIds.size);
      syncCheckAll('check-all-gifts', items, selectedGiftIds);

      if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400"><i data-lucide="gift" class="w-8 h-8 mx-auto mb-2 opacity-50"></i><span>មិនទាន់មានទិន្នន័យចំណងដៃឡើយ</span></td></tr>`;
        refreshIcons(); return;
      }
      tbody.innerHTML = items.map(g => {
        const id = esc(g.id), a = parseFloat(g.amount) || 0;
        const amt = g.currency === 'USD' ? money(a) : '៛' + a.toLocaleString('en-US');
        return `
          <tr class="hover:bg-rose-50/30 transition group">
            <td class="p-3 pl-4"><input type="checkbox" onchange="toggleGiftSelect('${id}', this.checked)" ${selectedGiftIds.has(g.id) ? 'checked' : ''} class="rounded text-rose-600"></td>
            <td class="p-3 font-semibold text-gray-800">${esc(g.guestName)}${(g.guestId && guestsData.some(x => x.id === g.guestId)) ? '' : ' <span class="ml-1 px-1.5 py-0.5 bg-amber-50 text-amber-600 border border-amber-200 rounded-md text-[10px] font-medium" title="មិនមានក្នុងបញ្ជីភ្ញៀវ">ក្រៅបញ្ជី</span>'}</td>
            <td class="p-3 text-gray-500">${esc(g.nickname) || 'N/A'}</td>
            <td class="p-3 font-semibold text-gray-700">${esc(g.type)}</td>
            <td class="p-3"><span class="px-2 py-0.5 ${g.currency === 'USD' ? 'bg-emerald-50 text-emerald-600' : 'bg-purple-50 text-purple-600'} rounded-md text-[11px] font-bold">${esc(g.currency)}</span></td>
            <td class="p-3 font-extrabold theme-primary-text">${amt}</td>
            <td class="p-3 text-gray-400">${esc(g.notes) || 'N/A'}</td>
            <td class="p-3 text-right pr-4">
              <div class="flex items-center justify-end gap-1">
                <button type="button" onclick="openEditGiftModal('${id}')" class="p-1.5 hover:bg-gray-100 text-gray-600 rounded-lg"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                <button type="button" onclick="confirmDeleteGift('${id}')" class="p-1.5 hover:bg-rose-50 text-rose-500 rounded-lg"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
              </div>
            </td>
          </tr>`;
      }).join('');
      refreshIcons();
    }

    function toggleGiftSelect(id, c) { c ? selectedGiftIds.add(id) : selectedGiftIds.delete(id); renderGiftsTable(); }
    function toggleSelectAllGifts(cb) { getGiftPage().items.forEach(g => cb.checked ? selectedGiftIds.add(g.id) : selectedGiftIds.delete(g.id)); renderGiftsTable(); }
    function changeGiftPageSize(v) { giftPageSize = parseInt(v, 10) || 10; currentGiftPage = 1; renderGiftsTable(); }
    function prevGiftPage() { if (currentGiftPage > 1) { currentGiftPage--; renderGiftsTable(); } }
    function nextGiftPage() { if (currentGiftPage < getGiftPage().pages) { currentGiftPage++; renderGiftsTable(); } }

    function renderGuestDropdown(q) {
      const dd = $('guest-dropdown-list'); if (!dd) return;
      q = (q || '').trim().toLowerCase();
      const list = guestsData.filter(g => !q || (g.name || '').toLowerCase().includes(q) || (g.nickname || '').toLowerCase().includes(q)).slice(0, 30);
      dd.innerHTML = list.length
        ? list.map(g => `<button type="button" onclick="selectGuestForGift('${esc(g.id)}')" class="w-full text-left px-3 py-2 rounded-xl hover:bg-rose-50 flex items-center justify-between text-xs"><span class="font-semibold text-gray-800">${esc(g.name)}</span><span class="text-gray-400">${esc(g.nickname)}</span></button>`).join('')
        : `<div class="p-3 text-center text-gray-400 text-xs">រកមិនឃើញ — អាចវាយឈ្មោះថ្មីបាន</div>`;
      dd.classList.remove('hidden');
    }
    function showGuestDropdown() { renderGuestDropdown($('guest-search-input').value); }
    function filterGuestListDropdown(v) {
      $('selected-guest-id').value = '';
      $('selected-guest-card-preview').classList.add('hidden');
      renderGuestDropdown(v);
      updateNewGuestHint();
    }
    function updateNewGuestHint() {
      const row = $('add-to-guestlist-row'); if (!row) return;
      const typed = $('guest-search-input').value.trim();
      row.classList.toggle('hidden', !!$('selected-guest-id').value || !typed);
    }
    function selectGuestForGift(id) {
      const g = guestsData.find(x => x.id === id); if (!g) return;
      $('selected-guest-id').value = g.id;
      $('guest-search-input').value = g.name;
      $('preview-name').textContent = g.name;
      $('preview-avatar').textContent = (g.nickname || g.name || '?').substring(0, 2).toUpperCase();
      $('preview-status-badge').textContent = 'ក្នុងបញ្ជីភ្ញៀវ';
      $('preview-status-badge').className = 'px-2 py-0.5 bg-emerald-500 text-white rounded-full text-[10px] font-medium';
      $('selected-guest-card-preview').classList.remove('hidden');
      $('guest-dropdown-list').classList.add('hidden');
      updateNewGuestHint();
    }
    function clearSelectedGuest() {
      $('selected-guest-id').value = '';
      $('guest-search-input').value = '';
      $('selected-guest-card-preview').classList.add('hidden');
      updateNewGuestHint();
    }

    function openAddNewGiftModal() {
      $('form-add-gift').reset();
      $('edit-gift-id').value = ''; $('selected-guest-id').value = '';
      $('selected-guest-card-preview').classList.add('hidden');
      $('guest-dropdown-list').classList.add('hidden');
      $('guest-search-wrapper').classList.remove('hidden');
      $('btn-clear-guest').classList.remove('hidden');
      $('chk-add-to-guestlist').checked = true;
      $('modal-gift-title').textContent = 'បន្ថែមចំណងដៃថ្មី';
      updateNewGuestHint();
      openModal('modal-add-gift');
    }
    function openEditGiftModal(id) {
      const g = giftsData.find(x => x.id === id); if (!g) return;
      openAddNewGiftModal();
      $('edit-gift-id').value = g.id;
      $('modal-gift-title').textContent = 'កែសម្រួលចំណងដៃ';
      if (g.guestId && guestsData.some(x => x.id === g.guestId)) {
        selectGuestForGift(g.guestId);
      } else {
        $('guest-search-input').value = g.guestName || '';
        $('preview-name').textContent = g.guestName || '';
        $('preview-avatar').textContent = (g.nickname || g.guestName || '?').substring(0, 2).toUpperCase();
        $('preview-status-badge').textContent = 'ក្រៅបញ្ជីភ្ញៀវ';
        $('preview-status-badge').className = 'px-2 py-0.5 bg-amber-500 text-white rounded-full text-[10px] font-medium';
        $('selected-guest-card-preview').classList.remove('hidden');
      }
      $('guest-search-wrapper').classList.add('hidden');
      $('btn-clear-guest').classList.add('hidden');
      $('guest-dropdown-list').classList.add('hidden');
      $('input-gift-type').value = g.type || 'CASH';
      $('input-gift-currency').value = g.currency || 'USD';
      $('input-gift-amount').value = g.amount;
      $('input-gift-notes').value = g.notes || '';
      updateNewGuestHint();
    }
    function handleSaveGift(e) {
      e.preventDefault();
      const editId = $('edit-gift-id').value;
      const typed = $('guest-search-input').value.trim();
      let guest = guestsData.find(g => g.id === $('selected-guest-id').value);
      if (!guest && !typed) { showToast('សូមជ្រើសរើស ឬវាយឈ្មោះភ្ញៀវ', 'error'); return; }
      const amount = parseFloat($('input-gift-amount').value);
      if (!(amount > 0)) { showToast('សូមបញ្ចូលចំនួនទឹកប្រាក់', 'error'); return; }
      const base = { type: $('input-gift-type').value, currency: $('input-gift-currency').value, amount, notes: $('input-gift-notes').value.trim() };

      const finish = (gst, createdGuest) => {
        const gift = { id: editId || newId('gft'), guestId: gst ? gst.id : '', guestName: gst ? gst.name : typed, nickname: gst ? (gst.nickname || '') : '', ...base };
        callServer('saveGiftToSheet', [gift], () => {
          upsertLocal(giftsData, gift);
          closeModal('modal-add-gift'); renderGiftsTable();
          showToast(createdGuest ? 'បានរក្សាទុក និងបន្ថែមភ្ញៀវថ្មីទៅក្នុងបញ្ជីភ្ញៀវ' : (editId ? 'បានកែប្រែចំណងដៃ' : 'បានបន្ថែមចំណងដៃ'));
        });
      };

      if (guest) return finish(guest);
      const same = guestsData.find(g => (g.name || '').trim().toLowerCase() === typed.toLowerCase());
      if (same) return finish(same);
      if ($('chk-add-to-guestlist').checked) {
        const ng = { id: newId('g'), name: typed, nickname: '', group: '', tag: '', status: 'មិនទាន់ឆ្លើយតប', wishes: '', notes: '', lang: 'km', token: newToken() };
        callServer('saveGuestToSheet', [ng], () => { upsertLocal(guestsData, ng); renderGuestsTable(); finish(ng, true); });
      } else finish(null);
    }
    function confirmDeleteGift(id) { openConfirmDeleteModal('តើអ្នកពិតជាចង់លុបចំណងដៃនេះមែនទេ?', () => deleteSingleGift(id)); }
    function deleteSingleGift(id) {
      callServer('deleteGiftFromSheet', [id], () => {
        giftsData = giftsData.filter(g => g.id !== id); selectedGiftIds.delete(id);
        renderGiftsTable(); showToast('បានលុបចំណងដៃ');
      });
    }
    function confirmDeleteSelectedGifts() {
      const ids = [...selectedGiftIds]; if (!ids.length) return;
      openConfirmDeleteModal(`តើអ្នកពិតជាចង់លុបចំណងដៃ ${ids.length} ធាតុមែនទេ?`, () => {
        callServer('deleteGiftsBulk', [ids], () => {
          giftsData = giftsData.filter(g => !selectedGiftIds.has(g.id));
          selectedGiftIds.clear(); renderGiftsTable(); showToast('បានលុបរួចរាល់');
        });
      });
    }

    function openConfirmDeleteModal(message, onConfirm, btnLabel) {
      $('confirm-delete-desc').textContent = message;
      const btn = $('btn-execute-delete');
      btn.textContent = btnLabel || 'លុបចោល';
      btn.onclick = () => { closeModal('modal-confirm-delete'); onConfirm && onConfirm(); };
      openModal('modal-confirm-delete');
    }

    const CAT = {
      group: { list: () => groupsList, save: 'saveGroupToSheet', del: 'deleteGroupFromSheet', guestField: 'group', prefix: 'gr', en: 'new-group-en', km: 'new-group-km', label: 'ក្រុម' },
      tag:   { list: () => tagsList,   save: 'saveTagToSheet',   del: 'deleteTagFromSheet',   guestField: 'tag',   prefix: 'tg', en: 'new-tag-en',   km: 'new-tag-km',   label: 'ស្លាក' }
    };
    const isActive = x => (x.status || 'Active') !== 'Inactive';

    function renderCategory(type) {
      const c = CAT[type], list = c.list();
      const container = $(type === 'group' ? 'groups-list-container' : 'tags-list-container');
      const counter = $(type === 'group' ? 'group-total-count' : 'tag-total-count');
      if (counter) counter.textContent = `(សរុប ${list.length}, ដំណើរការ ${list.filter(isActive).length})`;
      if (!container) return;
      if (!list.length) { container.innerHTML = `<div class="text-center text-gray-400 py-4">មិនទាន់មាន${c.label}ទេ</div>`; return; }
      container.innerHTML = list.map(it => {
        const on = isActive(it), id = esc(it.id);
        return `
          <div class="bg-white p-3 rounded-2xl border border-gray-100 flex items-center justify-between gap-2 ${on ? '' : 'opacity-60'}">
            <div class="min-w-0">
              <div class="font-bold text-xs text-gray-800 truncate">${esc(it.km)} <span class="font-normal text-gray-400">(${esc(it.en)})</span></div>
              <span class="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${on ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}">${on ? 'ដំណើរការ (Active)' : 'បិទ (Disabled)'}</span>
            </div>
            <div class="flex items-center gap-1.5 flex-shrink-0">
              <button type="button" role="switch" aria-checked="${on}" title="${on ? 'បិទ' : 'បើក'}" onclick="toggleCategoryStatus('${type}', '${id}')" class="relative w-9 h-5 rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-gray-300'}">
                <span class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}"></span>
              </button>
              <button type="button" onclick="openEditCategory('${type}', '${id}')" class="p-1.5 hover:bg-gray-100 text-gray-600 rounded-lg"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
              <button type="button" onclick="confirmDeleteCategory('${type}', '${id}')" class="p-1.5 hover:bg-rose-50 text-rose-500 rounded-lg"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            </div>
          </div>`;
      }).join('');
      refreshIcons();
    }
    function renderGroupsList() { renderCategory('group'); }
    function renderTagsList() { renderCategory('tag'); }

    function fillSelect(selectId, list, placeholder, onlyActive) {
      const el = $(selectId); if (!el) return;
      const prev = el.value;
      el.innerHTML = `<option value="">${placeholder}</option>` +
        list.filter(x => !onlyActive || isActive(x)).map(x => `<option value="${esc(x.km)}">${esc(x.km)}</option>`).join('');
      if (prev) { ensureOption(el, prev); el.value = prev; }
    }
    function updateGroupSelectDropdowns() {
      fillSelect('input-guest-group', groupsList, 'ជ្រើសរើសក្រុម', true);
      fillSelect('filter-group', groupsList, 'ក្រុម (ទាំងអស់)', false);
    }
    function updateTagSelectDropdowns() {
      fillSelect('input-guest-tag', tagsList, 'ជ្រើសរើសស្លាក', true);
      fillSelect('filter-tag', tagsList, 'ស្លាក (ទាំងអស់)', false);
    }
    function refreshCategoryUI(type) {
      renderCategory(type);
      type === 'group' ? updateGroupSelectDropdowns() : updateTagSelectDropdowns();
    }

    function addCategory(type) {
      const c = CAT[type];
      const en = $(c.en).value.trim(), km = $(c.km).value.trim();
      if (!en && !km) { showToast('សូមបញ្ចូលឈ្មោះ', 'error'); return; }
      const item = { id: newId(c.prefix), en: en || km, km: km || en, status: 'Active' };
      if (c.list().some(x => x.km.toLowerCase() === item.km.toLowerCase())) { showToast('ឈ្មោះនេះមានរួចហើយ', 'error'); return; }
      callServer(c.save, [item], () => {
        c.list().push(item);
        $(c.en).value = ''; $(c.km).value = '';
        refreshCategoryUI(type); showToast(`បានបន្ថែម${c.label}`);
      });
    }
    function addNewGroup() { addCategory('group'); }
    function addNewTag() { addCategory('tag'); }

    function toggleCategoryStatus(type, id) {
      const c = CAT[type], it = c.list().find(x => x.id === id); if (!it) return;
      const upd = { ...it, status: isActive(it) ? 'Inactive' : 'Active' };
      callServer(c.save, [upd], () => {
        Object.assign(it, upd);
        refreshCategoryUI(type);
        showToast(isActive(it) ? `បើក${c.label}រួចរាល់` : `បិទ${c.label}រួចរាល់`);
      });
    }
    function openEditCategory(type, id) {
      const it = CAT[type].list().find(x => x.id === id); if (!it) return;
      editState = { type, id };
      $('edit-item-modal-title').textContent = `កែសម្រួល${CAT[type].label}`;
      $('edit-item-en').value = it.en || ''; $('edit-item-km').value = it.km || '';
      openModal('modal-edit-item');
    }
    function saveItemEdit() {
      const { type, id } = editState; if (!type) return;
      const c = CAT[type], it = c.list().find(x => x.id === id); if (!it) return;
      const en = $('edit-item-en').value.trim(), km = $('edit-item-km').value.trim();
      if (!en && !km) { showToast('សូមបញ្ចូលឈ្មោះ', 'error'); return; }
      const upd = { ...it, en: en || km, km: km || en };
      if (c.list().some(x => x.id !== id && x.km.toLowerCase() === upd.km.toLowerCase())) { showToast('ឈ្មោះនេះមានរួចហើយ', 'error'); return; }
      const oldKm = it.km;
      callServer(c.save, [upd], () => {
        const finish = () => {
          Object.assign(it, upd);
          if (oldKm !== upd.km) guestsData.forEach(g => { if (g[c.guestField] === oldKm) g[c.guestField] = upd.km; });
          closeModal('modal-edit-item'); refreshCategoryUI(type); renderGuestsTable(); showToast('បានកែប្រែ');
        };
        if (oldKm !== upd.km) callServer('renameGuestField', [c.guestField, oldKm, upd.km], finish); else finish();
      });
    }
    function confirmDeleteCategory(type, id) {
      const c = CAT[type], it = c.list().find(x => x.id === id); if (!it) return;
      const used = guestsData.filter(g => g[c.guestField] === it.km).length;
      const msg = used
        ? `${c.label} "${it.km}" កំពុងប្រើដោយភ្ញៀវ ${used} នាក់។ ណែនាំឱ្យបិទ (Disable) ជំនួសការលុប។ តើចង់លុបមែនទេ?`
        : `តើអ្នកពិតជាចង់លុប${c.label} "${it.km}" មែនទេ?`;
      openConfirmDeleteModal(msg, () => {
        callServer(c.del, [id], () => {
          const arr = c.list(), i = arr.findIndex(x => x.id === id); if (i >= 0) arr.splice(i, 1);
          refreshCategoryUI(type); showToast('បានលុប');
        });
      });
    }

    function loadSettingsToForm() {
      const map = {
        'setting-groom-name': 'groomName', 'setting-groom-name-en': 'groomNameEn',
        'setting-bride-name': 'brideName', 'setting-bride-name-en': 'brideNameEn',
        'setting-groom-parents': 'groomParents', 'setting-bride-parents': 'brideParents',
        'setting-wedding-date': 'date', 'setting-lunar-date': 'lunarDate',
        'setting-wedding-venue': 'venue', 'setting-maps-url': 'mapsUrl',
        'setting-card-photo': 'cardPhoto', 'setting-photo-cover': 'photoCover', 'setting-photo-couple': 'photoCouple', 'setting-photo-full': 'photoFull',
        'setting-countdown-at': 'countdownAt', 'setting-theme': 'theme', 'setting-menu': 'menu'
      };
      Object.keys(map).forEach(id => { if ($(id)) $(id).value = weddingSettings[map[id]] || ''; });

      mapImageDraft = weddingSettings.mapImage || '';
      logoDraft = weddingSettings.gateLogo || '';
      musicDraft = weddingSettings.musicUrl || '';
      cardDraft = asList(weddingSettings.cardPhotos).filter(Boolean);
      if (!cardDraft.length && weddingSettings.cardPhoto) cardDraft = [weddingSettings.cardPhoto];
      updateMapThumb(); updateLogoThumb(); updateCardThumb(); updateMusicStatus();

      const photoBox = $('setting-photos-list');
      if (photoBox) {
        photoBox.innerHTML = '';
        const photos = asList(weddingSettings.photos);
        (photos.length ? photos : ['']).forEach(addPhotoRow);
      }
      if ($('setting-days')) { $('setting-days').innerHTML = ''; asDays(weddingSettings.program).forEach(addDayBlock); }
      if ($('setting-date-pick')) $('setting-date-pick').value = String(weddingSettings.countdownAt || '').slice(0, 10);
      SLOT_IDS.forEach(updateSlotThumb);
      refreshIcons();
    }

    const INP_CLS = 'w-full px-3 py-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-rose-400 focus:outline-none';
    let mapImageDraft = '', musicDraft = '', cardDraft = [];

    function asList(v, fallback) {
      if (Array.isArray(v)) return v;
      if (typeof v === 'string' && v.trim()) { try { const a = JSON.parse(v); if (Array.isArray(a)) return a; } catch (e) {} }
      return fallback || [];
    }
    function safeUrl(u) { u = String(u || '').trim(); return /^(https?:\/\/|data:image\/|blob:)/i.test(u) ? u : ''; }

    function relabelPhotoRows() {
      document.querySelectorAll('#setting-photos-list .photo-url-input').forEach((inp, i) => { inp.placeholder = 'https:\/\/... photo URL ' + (i + 1); });
    }

    function asDays(v) {
      const l = asList(v, []);
      if (l.length && l[0] && Array.isArray(l[0].items)) return l.map(d => ({ date: d.date || '', items: asList(d.items) }));
      return [{ date: '', items: l }];
    }
    function fmtDay(str) {
      const d = new Date(String(str) + 'T00:00'); if (isNaN(d)) return '';
      return `ថ្ងៃ${KH_DAY[d.getDay()]} ទី${toKh(d.getDate())} ខែ${KH_MON[d.getMonth()]} ឆ្នាំ${toKh(d.getFullYear())}`;
    }

    const driveId = u => { const m = String(u || '').match(/(?:\/d\/|[?&]id=)([\w-]{20,})/); return m ? m[1] : ''; };
    const DRV = [id => `https:\/\/drive.google.com/thumbnail?id=${id}&sz=w1600`, id => `https:\/\/lh3.googleusercontent.com/d/${id}=w1600`, id => `https:\/\/drive.google.com/uc?export=view&id=${id}`];
    function imgUrl(u, k) { const id = driveId(u); return id ? DRV[k || 0](id) : u; }
    function normUrl(u) { u = String(u || '').trim(); const id = driveId(u); return id && /google/.test(u) ? DRV[0](id) : u; }
    function imgFail(el) {
      const id = driveId(el.dataset.src), k = (+el.dataset.k || 0) + 1;
      if (id && k < DRV.length) { el.dataset.k = k; el.src = DRV[k](id); return; }
      (el.closest('.frame') || el).style.display = 'none';
    }
    function fitBar() {
      const sel = $('public-guest-selector'); let n = sel, tb = null;
      while (n && n !== document.body) { const p = getComputedStyle(n).position; if (p === 'fixed' || p === 'sticky') { tb = n; break; } n = n.parentElement; }
      tb = tb || (sel && sel.parentElement);
      const h = tb && tb.offsetHeight ? Math.max(0, tb.getBoundingClientRect().bottom) : 0;
      document.documentElement.style.setProperty('--tbh', h + 'px');
    }
    window.addEventListener('scroll', fitBar, { passive: true }); window.addEventListener('resize', fitBar);

    const SLOT_IDS = ['setting-photo-cover', 'setting-photo-couple', 'setting-photo-full'];
    function updateSlotThumb(id) {
      const box = $(id + '-thumb'); if (!box) return; const u = safeUrl(normUrl($(id).value));
      box.innerHTML = u ? `<img src="${esc(imgUrl(u))}" data-src="${esc(u)}" onerror="imgFail(this)" class="h-20 rounded-lg border border-gray-200 object-cover" alt="">` : '';
    }
    function cropPhoto(file, ratio, title) {
      return new Promise(resolve => {
        if (!/^image\x2F/.test(file.type)) { resolve(file); return; }
        const url = URL.createObjectURL(file);
        const im = new Image();
        im.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
        im.onload = () => {
          const iw = im.naturalWidth, ih = im.naturalHeight;
          const presets = [['9:16', 9 / 16], ['3:4', 3 / 4], ['1:1', 1], ['4:3', 4 / 3], ['16:9', 16 / 9], ['ដើម', iw / ih]];
          if (ratio && !presets.some(x => Math.abs(x[1] - ratio) < 0.01)) presets.unshift(['ណែនាំ', ratio]);
          let r = ratio || iw / ih, zoom = 1, ox = 0, oy = 0, sw = 0, sh = 0, base = 1;
          const btn = 'border:1px solid #d9b15a;border-radius:10px;padding:8px 12px;font-weight:600;font-size:13px;background:#fff;color:#444';
          const ov = document.createElement('div');
          ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;padding:12px';
          ov.innerHTML = `<div style="background:#fff;border-radius:18px;padding:14px;width:min(94vw,440px);max-height:96vh;overflow:auto">
            <div style="font-weight:700;margin-bottom:8px">✂ ${esc(title || 'កាត់រូបភាព')}</div>
            <div id="cp-stage" style="position:relative;margin:0 auto;background:#111;overflow:hidden;touch-action:none;cursor:grab;border-radius:10px"><img id="cp-img" src="${url}" draggable="false" style="position:absolute;max-width:none;user-select:none"></div>
            <div style="font-size:11px;color:#888;margin:6px 0 2px;text-align:center">អូសរូបដើម្បីរំកិល · ប្រើរបារដើម្បីពង្រីក</div>
            <div id="cp-ratios" style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0"></div>
            <input id="cp-zoom" type="range" min="1" max="4" step="0.01" value="1" style="width:100%">
            <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
              <button type="button" id="cp-cancel" style="${btn}">បោះបង់</button>
              <button type="button" id="cp-skip" style="${btn}">ប្រើរូបដើម</button>
              <button type="button" id="cp-ok" style="${btn};background:#3f5646;color:#fff;border-color:#3f5646;flex:1">កាត់ និងផ្ទុកឡើង</button>
            </div></div>`;
          document.body.appendChild(ov);
          const stage = ov.querySelector('#cp-stage'), pic = ov.querySelector('#cp-img'), zoomEl = ov.querySelector('#cp-zoom'), rbox = ov.querySelector('#cp-ratios');
          const draw = () => {
            const s = base * zoom, w = iw * s, hh = ih * s;
            const mx = Math.max(0, (w - sw) / 2), my = Math.max(0, (hh - sh) / 2);
            ox = Math.min(mx, Math.max(-mx, ox)); oy = Math.min(my, Math.max(-my, oy));
            pic.style.width = w + 'px'; pic.style.height = hh + 'px';
            pic.style.left = (sw / 2 + ox - w / 2) + 'px'; pic.style.top = (sh / 2 + oy - hh / 2) + 'px';
          };
          const layout = () => {
            const maxW = Math.min(400, window.innerWidth - 56), maxH = Math.min(window.innerHeight * 0.5, 460);
            sw = Math.min(maxW, maxH * r); sh = sw / r;
            stage.style.width = sw + 'px'; stage.style.height = sh + 'px';
            base = Math.max(sw / iw, sh / ih);
            draw();
          };
          const paintRatios = () => {
            rbox.innerHTML = '';
            presets.forEach(pr => {
              const b = document.createElement('button'); b.type = 'button'; b.textContent = pr[0];
              const on = Math.abs(pr[1] - r) < 0.01;
              b.style.cssText = btn + ';padding:5px 10px;font-size:12px;' + (on ? 'background:#f6e7bd;border-color:#b8872e' : '');
              b.onclick = () => { r = pr[1]; zoom = 1; ox = 0; oy = 0; zoomEl.value = 1; layout(); paintRatios(); };
              rbox.appendChild(b);
            });
          };
          let drag = null;
          stage.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY }; stage.setPointerCapture(e.pointerId); stage.style.cursor = 'grabbing'; };
          stage.onpointermove = e => { if (!drag) return; ox += e.clientX - drag.x; oy += e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; draw(); };
          stage.onpointerup = stage.onpointercancel = () => { drag = null; stage.style.cursor = 'grab'; };
          stage.onwheel = e => { e.preventDefault(); zoom = Math.min(4, Math.max(1, zoom - e.deltaY * 0.002)); zoomEl.value = zoom; draw(); };
          zoomEl.oninput = () => { zoom = parseFloat(zoomEl.value) || 1; draw(); };
          const done = v => { ov.remove(); URL.revokeObjectURL(url); resolve(v); };
          ov.querySelector('#cp-cancel').onclick = () => done(null);
          ov.querySelector('#cp-skip').onclick = () => done(file);
          ov.querySelector('#cp-ok').onclick = () => {
            const s = base * zoom, w = iw * s, hh = ih * s;
            const sx = -(sw / 2 + ox - w / 2) / s, sy = -(sh / 2 + oy - hh / 2) / s, sW = sw / s, sH = sh / s;
            let outW = Math.round(Math.min(1400, sW)), outH = Math.round(outW / r);
            if (outH > 1400) { outH = 1400; outW = Math.round(outH * r); }
            const cv = document.createElement('canvas'); cv.width = outW; cv.height = outH;
            cv.getContext('2d').drawImage(im, sx, sy, sW, sH, 0, 0, outW, outH);
            cv.toBlob(b => done(b ? new File([b], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.9);
          };
          layout(); paintRatios();
        };
        im.src = url;
      });
    }
    const SLOT_RATIO = { 'setting-photo-cover': 9 / 16, 'setting-photo-couple': 1 / 0.92, 'setting-photo-full': 3 / 4 };
    function handleSlotFile(input, id) {
      const f0 = input.files && input.files[0]; if (!f0) return;
      cropPhoto(f0, SLOT_RATIO[id], 'កាត់រូបឱ្យសមនឹងកន្លែង').then(f => {
        if (!f) { input.value = ''; return; }
        withBusy(async () => { $(id).value = await uploadImage(f); updateSlotThumb(id); showToast('បានផ្ទុករូបភាព'); input.value = ''; saveWeddingSettings(); });
      });
    }
    function relabelDays() { document.querySelectorAll('#setting-days .day-block').forEach((b, i) => { b.querySelector('.day-title').textContent = 'ថ្ងៃទី ' + (i + 1); }); }
    function addDayBlock(day) {
      const box = $('setting-days'); if (!box) return;
      day = (day && typeof day === 'object' && !(day instanceof Event)) ? day : { date: '', items: [{}] };
      const w = document.createElement('div');
      w.className = 'day-block bg-white rounded-2xl border border-slate-200 p-3 space-y-2';
      w.innerHTML = `<div class="flex items-center gap-2 flex-wrap"><b class="day-title text-sm text-gray-800"></b>
        <input type="date" class="day-date ${INP_CLS}" value="${esc(day.date || '')}">
        <button type="button" data-add class="ml-auto theme-button text-[11px] font-semibold px-3 py-1.5 rounded-xl">+ បន្ថែមកម្មវិធី</button>
        <button type="button" data-del title="លុបថ្ងៃ" class="text-rose-500 hover:text-rose-700 px-1">✕</button></div><div class="day-items space-y-2"></div>`;
      const items = w.querySelector('.day-items');
      w.querySelector('[data-add]').onclick = () => addProgramRow({}, items);
      w.querySelector('[data-del]').onclick = () => { w.remove(); relabelDays(); };
      box.appendChild(w);
      (day.items && day.items.length ? day.items : [{}]).forEach(p => addProgramRow(p, items));
      relabelDays();
    }
    function collectDays() {
      return Array.from(document.querySelectorAll('#setting-days .day-block')).map(b => ({
        date: b.querySelector('.day-date').value,
        items: Array.from(b.querySelectorAll('.program-row')).map(r => { const o = { time: r.querySelector('.prog-time').value.trim(), title: r.querySelector('.prog-title').value.trim() }; const sub = r.querySelector('.prog-sub').value.trim(), ic = r.querySelector('.prog-icon').value; if (sub) o.sub = sub; if (ic) o.icon = ic; return o; }).filter(p => p.time || p.title)
      })).filter(d => d.date || d.items.length);
    }
    function onDatePick(v) {
      if (!v) return;
      $('setting-wedding-date').value = fmtDay(v);
      const c = $('setting-countdown-at'), t = (c.value || '').slice(11, 16) || '00:00';
      c.value = v + 'T' + t;
    }

    function addPhotoRow(url) {
      const box = $('setting-photos-list'); if (!box) return;
      const row = document.createElement('div');
      row.className = 'flex items-center gap-2';
      const inp = document.createElement('input');
      inp.type = 'text'; inp.value = url || ''; inp.className = 'photo-url-input ' + INP_CLS;
      const del = document.createElement('button');
      del.type = 'button'; del.title = 'លុប'; del.textContent = '✕';
      del.className = 'text-gray-400 hover:text-rose-600 text-sm px-1';
      del.onclick = () => { if (box.children.length <= 1) inp.value = ''; else row.remove(); relabelPhotoRows(); };
      row.append(inp, del); box.appendChild(row); relabelPhotoRows();
    }

    function addProgramRow(p, box) {
      if (!box) return;
      p = (p && typeof p === 'object') ? p : {};
      const row = document.createElement('div');
      row.className = 'program-row grid grid-cols-2 gap-2 items-center p-2 rounded-xl border border-slate-100 bg-slate-50/60';
      const mk = (cls, val, ph) => { const i = document.createElement('input'); i.type = 'text'; i.value = val || ''; i.placeholder = ph; i.className = cls + ' ' + INP_CLS; return i; };
      const t = mk('prog-time', p.time, 'ពេលម៉ោង ០៧:០០ ព្រឹក');
      const n = mk('prog-title', p.title, 'ពិធីសែនកាត់សក់ & ផ្ទឹម');
      const e = mk('prog-sub', p.sub, 'English (optional) e.g. Hair Cutting Ceremony');
      const sel = document.createElement('select'); sel.className = 'prog-icon ' + INP_CLS;
      sel.innerHTML = '<option value="">✨ Icon: ស្វ័យប្រវត្តិ (Auto)</option>' + Object.keys(P_ICON_NAMES).map(k => `<option value="${k}">${P_ICON_NAMES[k]}</option>`).join('');
      sel.value = p.icon && P_ICONS[p.icon] ? p.icon : '';
      const del = document.createElement('button');
      del.type = 'button'; del.title = 'លុប';
      del.className = 'text-rose-500 hover:text-rose-700 p-2 justify-self-end';
      del.innerHTML = '<i data-lucide="trash-2" class="w-4 h-4"></i>';
      del.onclick = () => row.remove();
      const w = document.createElement('div'); w.className = 'flex items-center gap-1'; sel.style.flex = '1'; w.append(sel, del);
      row.append(t, n, e, w); box.appendChild(row); refreshIcons();
    }
    function gasCall(fn, payload) {
      return new Promise((resolve, reject) => {
        google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[fn](payload);
      });
    }
    function readAsDataURL(file) {
      return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('read failed')); r.readAsDataURL(file); });
    }
    function loadImageEl(src) {
      return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('អានរូបភាពមិនបានទេ')); i.src = src; });
    }
    async function shrinkImage(file, maxPx, quality) {
      const img = await loadImageEl(await readAsDataURL(file));
      const k = Math.min(1, maxPx / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', quality);
    }
    async function uploadImage(file) {
      if (!/^image\x2F/.test(file.type)) throw new Error('សូមជ្រើសរើសឯកសាររូបភាព');
      const dataUrl = await shrinkImage(file, 1400, 0.82);
      if (!IS_GAS()) return dataUrl;
      const res = await gasCall('uploadAsset', { name: file.name.replace(/\.[^.]+$/, '') + '.jpg', mime: 'image/jpeg', data: dataUrl.split(',')[1] });
      if (!res || !res.url) throw new Error('Upload failed');
      return res.url;
    }
    async function withBusy(fn) {
      showLoading(true);
      try { await fn(); }
      catch (e) { console.error(e); showToast('ផ្ទុកឡើងមិនបាន: ' + ((e && e.message) || e), 'error'); }
      finally { showLoading(false); }
    }

    function updateMapThumb() {
      const box = $('map-thumb'); if (!box) return;
      const u = safeUrl(mapImageDraft);
      box.innerHTML = u ? `<div class="flex items-center gap-2"><img src="${esc(imgUrl(u))}" data-src="${esc(u)}" onerror="imgFail(this)" class="w-14 h-14 object-cover rounded-lg border border-gray-200" alt="map"><button type="button" onclick="removeMapImage()" class="text-[11px] font-semibold text-rose-600">លុបរូប</button></div>` : '';
    }
    function removeMapImage() { mapImageDraft = ''; $('map-file').value = ''; updateMapThumb(); }

    // ===== Gate logo: a PNG the admin uploads (transparent background is kept). Empty = the built-in emblem. =====
    let logoDraft = '';
    const LOGO_DRV = [id => `https://lh3.googleusercontent.com/d/${id}=w600-rp`, id => `https://drive.google.com/thumbnail?id=${id}&sz=w600`, id => `https://drive.google.com/uc?export=view&id=${id}`];
    function logoSrc(u, k) { u = safeUrl(u); if (!u) return GATE_COUPLE; const id = driveId(u); return id ? LOGO_DRV[k || 0](id) : u; }
    function logoFail(el) {
      const id = driveId(el.dataset.src), k = (+el.dataset.k || 0) + 1;
      if (id && k < LOGO_DRV.length) { el.dataset.k = k; el.src = LOGO_DRV[k](id); return; }
      el.onerror = null; el.src = GATE_COUPLE;                    // nothing worked -> the built-in crest
    }
    async function shrinkPng(file) {
      const img = await loadImageEl(await readAsDataURL(file));
      let out = '';
      for (const max of [600, 440, 320]) {                          // smaller until it is light enough for a phone
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);   // no white fill: transparency stays
        out = c.toDataURL('image/png');
        if (out.length < 900000) break;
      }
      return out;
    }
    async function uploadLogo(file) {
      if (file.type !== 'image/png') throw new Error('សូមជ្រើសរើសឯកសារ PNG');
      const dataUrl = await shrinkPng(file);
      if (!IS_GAS()) return dataUrl;
      const res = await gasCall('uploadAsset', { name: 'gate-logo.png', mime: 'image/png', data: dataUrl.split(',')[1] });
      if (!res || !res.url) throw new Error('Upload failed');
      return res.url;
    }
    function updateLogoThumb() {
      const box = $('logo-thumb'); if (!box) return;
      const u = safeUrl(logoDraft);
      box.innerHTML = u ? `<div class="flex items-center gap-3"><img src="${esc(logoSrc(u))}" data-src="${esc(u)}" onerror="logoFail(this)" class="w-16 h-16 object-contain rounded-lg border border-gray-200" style="background:repeating-conic-gradient(#e5e7eb 0 25%,#fff 0 50%) 0 0/12px 12px" alt="logo"><button type="button" onclick="removeLogo()" class="text-[11px] font-semibold text-red-600">លុប / ប្រើឡូហ្គោដើម</button></div>` : '<p class="text-[11px] text-gray-400">កំពុងប្រើឡូហ្គោដើម (Default)</p>';
    }
    function removeLogo() { logoDraft = ''; $('logo-file').value = ''; updateLogoThumb(); saveWeddingSettings(); }
    function handleLogoFile(input) {
      const f = input.files && input.files[0]; if (!f) return;
      withBusy(async () => { logoDraft = await uploadLogo(f); updateLogoThumb(); showToast('បានផ្ទុកឡូហ្គោ'); saveWeddingSettings(); input.value = ''; });
    }
    function handleMapFile(input) {
      const f0 = input.files && input.files[0]; if (!f0) return;
      cropPhoto(f0, 4 / 3, 'កាត់រូបទីតាំង').then(f => {
        if (!f) { input.value = ''; return; }
        withBusy(async () => { mapImageDraft = await uploadImage(f); updateMapThumb(); showToast('បានផ្ទុករូបទីតាំង'); saveWeddingSettings(); input.value = ''; });
      });
    }

    function handlePhotosFiles(input) {
      const picked = Array.from(input.files || []); if (!picked.length) return;
      (async () => {
        const files = [];
        for (let i = 0; i < picked.length; i++) {
          const c = await cropPhoto(picked[i], 3 / 4, 'កាត់រូបថតទី ' + (i + 1) + ' / ' + picked.length);
          if (c) files.push(c);
        }
        if (!files.length) { input.value = ''; return; }
      withBusy(async () => {
        for (const f of files) {
          const url = await uploadImage(f);
          const empty = Array.from(document.querySelectorAll('#setting-photos-list .photo-url-input')).find(i => !i.value.trim());
          if (empty) empty.value = url; else addPhotoRow(url);
        }
        showToast('បានផ្ទុករូបថត ' + files.length + ' សន្លឹក'); saveWeddingSettings(); input.value = '';
      });
      })();
    }

    function updateCardThumb() {
      const box = $('card-thumb'); if (!box) return;
      box.innerHTML = cardDraft.map((u, i) => `<div class="relative inline-block mr-2 mb-2"><img src="${esc(imgUrl(safeUrl(u)))}" data-src="${esc(u)}" onerror="imgFail(this)" class="h-20 rounded-lg border border-gray-200 object-cover" alt="card"><button type="button" onclick="removeCard(${i})" class="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-rose-600 text-white text-xs leading-5">×</button><span class="absolute bottom-0 left-0 bg-black/60 text-white text-[10px] px-1 rounded-tr">${i + 1}</span></div>`).join('');
    }
    function updatePreviewThumb() {
      const box = $('preview-thumb'); if (!box) return;
      const u = safeUrl($('setting-preview-photo').value);
      box.innerHTML = u ? `<img src="${esc(imgUrl(u))}" data-src="${esc(u)}" onerror="imgFail(this)" class="w-full max-w-xs rounded-lg border border-gray-200" alt="preview">` : '';
    }
    function handlePreviewFile(input) {
      const f0 = input.files && input.files[0]; if (!f0) return;
      cropPhoto(f0, 1200 / 630, 'កាត់រូប Preview (១២០០×៦៣០)').then(f => {
        if (!f) { input.value = ''; return; }
        withBusy(async () => { $('setting-preview-photo').value = await uploadImage(f); updatePreviewThumb(); showToast('បានផ្ទុករូប Preview — សូមចុចរក្សាទុក'); input.value = ''; });
      });
    }
    function removeCard(i) { cardDraft.splice(i, 1); updateCardThumb(); }
    function handleCardFile(input) {
      const picked = Array.from(input.files || []); if (!picked.length) return;
      (async () => {
        const files = [];
        for (let i = 0; i < picked.length; i++) {
          const c = await cropPhoto(picked[i], 0, 'កាត់រូបកាតទី ' + (i + 1) + ' / ' + picked.length);
          if (c) files.push(c);
        }
        if (!files.length) { input.value = ''; return; }
        withBusy(async () => {
          for (const f of files) cardDraft.push(await uploadImage(f));
          updateCardThumb(); showToast('បានផ្ទុករូបកាត ' + files.length + ' សន្លឹក'); saveWeddingSettings(); input.value = '';
        });
      })();
    }

    const imgBlobs = {};
    function imageSrcFor(url, cb) {
      const id = driveId(url);
      if (!id || !IS_GAS()) return;
      if (imgBlobs[id]) { cb(imgBlobs[id]); return; }
      google.script.run
        .withSuccessHandler(res => { if (res && res.success) { imgBlobs[id] = 'data:' + res.mime + ';base64,' + res.data; cb(imgBlobs[id]); } })
        .withFailureHandler(() => {})
        .getImageData(id);
    }
    const audioBlobs = {};
    function audioDriveId(u) {
      const m = String(u || '').match(/[?&]id=([\w-]+)/);
      return (m && /drive\.(usercontent\.)?google\.com/.test(u)) ? m[1] : '';
    }
    function audioSrcFor(url, cb) {
      const id = audioDriveId(url);
      if (!id || !IS_GAS()) { cb(fixAudioUrl(url)); return; }
      if (audioBlobs[id]) { cb(audioBlobs[id]); return; }
      google.script.run
        .withSuccessHandler(res => {
          if (res && res.success) {
            const bin = atob(res.data), arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            audioBlobs[id] = URL.createObjectURL(new Blob([arr], { type: res.mime || 'audio/mpeg' }));
            cb(audioBlobs[id]);
          } else cb(fixAudioUrl(url));
        })
        .withFailureHandler(() => cb(fixAudioUrl(url)))
        .getAudioData(id);
    }
    function fixAudioUrl(u) {
      const m = String(u || '').match(/drive\.google\.com\/uc\?(?:export=download&)?id=([\w-]+)/);
      return m ? 'https:\/\/drive.usercontent.google.com\/download?id=' + m[1] + '&export=download' : u;
    }
    function updateMusicStatus() {
      const mi = $('music-url-input'); if (mi && document.activeElement !== mi) mi.value = musicDraft || '';
      const box = $('music-status'); if (!box) return;
      if (!musicDraft) { box.innerHTML = '<span class="text-[11px] text-gray-400">មិនទាន់មានតន្ត្រី</span>'; return; }
      box.innerHTML = `<div class="flex items-center gap-2"><audio controls preload="none" class="h-8 flex-1 min-w-0"></audio><button type="button" onclick="removeMusic()" class="text-[11px] font-semibold text-rose-600">លុប</button></div>`;
      audioSrcFor(musicDraft, src => { const a = box.querySelector('audio'); if (a) a.src = src; });
    }
    function removeMusic() { musicDraft = ''; $('music-file').value = ''; updateMusicStatus(); }
    function handleMusicFile(input) {
      const f = input.files && input.files[0]; if (!f) return;
      if (!/^audio\x2F/.test(f.type) && !/\.mp3$/i.test(f.name)) { showToast('សូមជ្រើសរើសឯកសារ MP3', 'error'); return; }
      if (f.size > 8 * 1024 * 1024) { showToast('ឯកសារធំពេក (អតិបរមា ៨MB)', 'error'); return; }
      withBusy(async () => {
        if (IS_GAS()) {
          const dataUrl = await readAsDataURL(f);
          const res = await gasCall('uploadAsset', { name: f.name, mime: 'audio/mpeg', data: dataUrl.split(',')[1] });
          if (!res || !res.url) throw new Error('Upload failed');
          musicDraft = res.url;
        } else { musicDraft = URL.createObjectURL(f); }
        updateMusicStatus(); showToast('បានផ្ទុកតន្ត្រី'); input.value = '';
      });
    }

    function saveWeddingSettings() {
      const g = id => ($(id) ? $(id).value.trim() : '');
      const photos = Array.from(document.querySelectorAll('#setting-photos-list .photo-url-input')).map(i => normUrl(i.value)).filter(Boolean);
      const program = collectDays();
      const s = {
        groomName: g('setting-groom-name'), groomNameEn: g('setting-groom-name-en'),
        brideName: g('setting-bride-name'), brideNameEn: g('setting-bride-name-en'),
        groomParents: g('setting-groom-parents'), brideParents: g('setting-bride-parents'),
        date: g('setting-wedding-date'), lunarDate: g('setting-lunar-date'),
        theme: $('setting-theme').value,
        venue: g('setting-wedding-venue'), mapsUrl: g('setting-maps-url'), mapImage: normUrl(mapImageDraft), gateLogo: normUrl(logoDraft),
        photos: JSON.stringify(photos), cardPhoto: normUrl(cardDraft[0] || ''), cardPhotos: JSON.stringify(cardDraft.map(normUrl)), photoCover: normUrl(g('setting-photo-cover')), photoCouple: normUrl(g('setting-photo-couple')), photoFull: normUrl(g('setting-photo-full')), musicUrl: musicDraft,
        countdownAt: $('setting-countdown-at').value,
        menu: g('setting-menu'),
        program: JSON.stringify(program),
        ...khqrFields()
      };
      callServer('saveWeddingSettings', [s], () => {
        weddingSettings = { ...weddingSettings, ...s };
        changeAppTheme(s.theme, false);
        renderKhqr();
        showToast('បានរក្សាទុកការកំណត់ដោយជោគជ័យ!');
      });
    }

    const PROGRAM_ICONS = ['sun', 'utensils', 'heart', 'music', 'camera', 'sparkles'];
    function renderInvitationExtras() {
      const s = weddingSettings;
      const setTxt = (id, v) => { const el = $(id); if (el) { el.textContent = v || ''; el.classList.toggle('hidden', !v); } };
      setTxt('invitation-groom-en', s.groomNameEn);
      setTxt('invitation-bride-en', s.brideNameEn);
      setTxt('invitation-lunar-display', s.lunarDate);
      setTxt('invitation-groom-parents', s.groomParents);
      setTxt('invitation-bride-parents', s.brideParents);
      $('invitation-groom-parents-wrap')?.classList.toggle('hidden', !s.groomParents);
      $('invitation-bride-parents-wrap')?.classList.toggle('hidden', !s.brideParents);
      $('invitation-parents-block')?.classList.toggle('hidden', !s.groomParents && !s.brideParents);

      const list = $('invitation-program-list');
      if (list) {
        const prog = asDays(s.program).flatMap(d => d.items);
        list.innerHTML = prog.map((p, i) => `
          <div class="flex gap-3 ${i % 2 ? 'bg-rose-50/50 border-rose-100' : 'bg-amber-50/50 border-amber-100'} p-3.5 rounded-2xl border theme-light-bg">
            <div class="w-10 h-10 rounded-xl theme-primary-bg text-white flex items-center justify-center flex-shrink-0 font-bold">
              <i data-lucide="${PROGRAM_ICONS[i % PROGRAM_ICONS.length]}" class="w-5 h-5"></i>
            </div>
            <div>
              <span class="font-bold theme-primary-text block text-sm">${esc(p.title)}</span>
              <span class="theme-accent-gold-text block font-medium mt-0.5">${esc(p.time)}</span>
            </div>
          </div>`).join('');
      }

      const card = safeUrl(s.cardPhoto);
      $('invitation-card-block')?.classList.toggle('hidden', !card);
      if (card && $('invitation-card-img')) $('invitation-card-img').src = card;

      const photos = asList(s.photos).map(safeUrl).filter(Boolean);
      $('invitation-gallery-block')?.classList.toggle('hidden', !photos.length);
      galleryPhotos = photos;
      if ($('invitation-gallery')) $('invitation-gallery').innerHTML = photos.map((u, i) =>
        `<img src="${esc(u)}" loading="lazy" onclick="openViewer(${i})" class="w-full mb-3 rounded-2xl border border-amber-100 shadow-sm cursor-pointer" alt="" onerror="this.style.display='none'">`).join('');
      if ($('invitation-gallery')) $('invitation-gallery').className = 'columns-2 gap-3';
      renderVenue();

      const link = $('invitation-map-link');
      if (link) {
        const url = safeUrl(s.mapsUrl) || (s.venue ? 'https:\/\/www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.venue) : 'https:\/\/maps.google.com');
        link.href = url;
      }
      const mi = safeUrl(s.mapImage);
      $('invitation-map-img-wrap')?.classList.toggle('hidden', !mi);
      if (mi && $('invitation-map-img')) $('invitation-map-img').src = mi;

      const audio = $('invitation-audio'), btn = $('music-toggle-btn');
      const mu = fixAudioUrl(safeUrl(s.musicUrl));
      if (audio && btn) {
        if (mu) { audio.dataset.has = '1'; audioSrcFor(mu, src => { if (audio.getAttribute('src') !== src) { audio.src = src; if (window.__musicWanted) { window.__musicWanted = false; audio.play().then(syncMusicBtn).catch(() => {}); } } }); btn.style.display = 'flex'; }
        else { audio.pause(); audio.removeAttribute('src'); audio.dataset.has = ''; btn.style.display = 'none'; }
        syncMusicBtn();
      }
      refreshIcons();
    }
    function syncMusicBtn() {
      const a = $('invitation-audio'), b = $('music-toggle-btn'); if (!a) return;
      const lb = document.querySelector('#lv-bar button');
      if (lb) { lb.style.display = a.dataset.has ? '' : 'none'; lb.textContent = a.paused ? '♪ តន្ត្រី' : '❚❚ បិទតន្ត្រី'; }
      if (b) { b.querySelector('span').textContent = a.paused ? '♪' : '❚❚'; b.title = a.paused ? 'បើកតន្ត្រី' : 'បិទតន្ត្រី'; }
    }
    function toggleInvitationMusic() {
      const a = $('invitation-audio'); if (!a) return;
      if (!a.getAttribute('src') || a.getAttribute('src') === SILENT_WAV) { if (a.dataset.has) { window.__musicWanted = true; showToast('កំពុងផ្ទុកតន្ត្រី... សូមរង់ចាំបន្តិច'); } return; }
      if (a.paused) a.play().catch(() => showToast('មិនអាចចាក់តន្ត្រីបានទេ', 'error')); else a.pause();
      syncMusicBtn();
    }
    function stopInvitationMusic() { const a = $('invitation-audio'); if (a) { a.pause(); syncMusicBtn(); } }

    function switchMainTab(tabName) {
      ['guests', 'expenses', 'gifts', 'invitation'].forEach(t => {
        $(`section-${t}`)?.classList.add('hidden');
        const b = $(`tab-btn-${t}`);
        if (b) b.className = 'flex flex-col items-center justify-center min-w-[90px] py-2 px-3 rounded-2xl text-xs font-medium text-gray-500 hover:text-rose-600 hover:bg-rose-50/50 transition';
      });
      $(`section-${tabName}`)?.classList.remove('hidden');
      const ab = $(`tab-btn-${tabName}`);
      if (ab) ab.className = 'relative flex flex-col items-center justify-center min-w-[90px] py-2 px-3 rounded-2xl text-xs font-medium theme-light-bg theme-primary-text shadow-sm transition';
    }


    let envPending = false;
    const KH_DIG = '០១២៣៤៥៦៧៨៩', KH_MON = ['មករា','កុម្ភៈ','មីនា','មេសា','ឧសភា','មិថុនា','កក្កដា','សីហា','កញ្ញា','តុលា','វិច្ឆិកា','ធ្នូ'];
    const KH_DAY = ['អាទិត្យ','ច័ន្ទ','អង្គារ','ពុធ','ព្រហស្បតិ៍','សុក្រ','សៅរ៍'];
    const toKh = n => String(n).replace(/\d/g, d => KH_DIG[d]);
    const shortName = n => String(n || '').trim().split(/\s+/).pop();
    // Cover photo: start downloading as early as possible, use a lighter size, try the other Drive links if one fails,
    // and tell the gate when it is ready (the gate waits instead of opening onto an empty cover).
    function coverUrls() {
      const raw = safeUrl(weddingSettings.photoCover); if (!raw) return [];
      const id = driveId(raw), sm = u => u.replace('sz=w1600', 'sz=w1100').replace('=w1600', '=w1100');
      return id ? [sm(DRV[0](id)), sm(DRV[1](id)), DRV[2](id)] : [raw];
    }
    function coverPreload() {
      const urls = coverUrls(), key = urls.join('|');
      if (window.__coverKey === key) return; window.__coverKey = key;
      const setBg = u => ['live-cover', 'env-screen'].forEach(id => { if ($(id)) $(id).style.backgroundImage = 'url("' + String(u).replace(/"/g, '') + '")'; });
      if (!urls.length) { window.__coverReady = true; return; }
      window.__coverReady = false; let k = 0;
      const next = () => {
        if (k >= urls.length) { window.__coverReady = true; return; }
        const u = urls[k], im = new Image();
        try { im.fetchPriority = 'high'; } catch (e) {}
        im.onload = () => { setBg(u); (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { window.__coverReady = true; }); };
        im.onerror = () => { k++; next(); };
        im.src = u;
      };
      next();
    }
    function titleCase(t) { return String(t || '').toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()); }
    function fitLive() {
      const cov = $('live-cover'); if (!cov) return;
      const lim = cov.clientWidth * 0.84;
      const fit = (els, lines, limit) => {
        els = els.filter(Boolean); if (!els.length) return;
        els.forEach(e => { e.style.removeProperty('font-size'); });
        let size = Math.max.apply(null, els.map(e => parseFloat(getComputedStyle(e).fontSize) || 16));
        const ok = e => {
          const r = e.getBoundingClientRect();
          if (!r.width) return true;
          if (lines === 1) return r.width <= limit;
          const lh = parseFloat(getComputedStyle(e).lineHeight) || size * 1.9;
          return r.height <= lines * lh * 1.05;
        };
        while (size > 9 && !els.every(ok)) { size -= 1; els.forEach(e => { e.style.setProperty('font-size', size + 'px', 'important'); }); }
      };
      fit([$('lc-groom'), $('lc-bride')], 1, lim);
      fit([$('lc-en')], 1, lim);
      (function fitGuest() {
        const p = $('lc-guest'), fr = $('lc-gframe');
        if (!p || !fr || !fr.clientWidth) return;
        const cs = getComputedStyle(fr);
        const avail = fr.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 6;   // inner width of the box
        const put = px => p.style.setProperty('font-size', px + 'px', 'important');
        ['font-size', 'max-width', 'text-align', 'overflow-wrap'].forEach(k => p.style.removeProperty(k));
        p.style.setProperty('white-space', 'nowrap', 'important');
        const base = parseFloat(getComputedStyle(p).fontSize) || 22;
        const floor1 = Math.max(17, base * 0.78);                 // keep the name large on one line
        let size = base;
        while (size > floor1 && p.scrollWidth > avail) { size -= 1; put(size); }
        if (p.scrollWidth <= avail) return;
        // still too long: two centred lines (the box grows), name stays big
        p.style.setProperty('white-space', 'normal', 'important');
        p.style.maxWidth = avail + 'px'; p.style.textAlign = 'center'; p.style.overflowWrap = 'anywhere';
        size = Math.min(base, 21); put(size);
        while (size > 13 && (p.scrollWidth > avail + 1 || p.offsetHeight > size * 1.6 * 2.2)) { size -= 1; put(size); }
      })();
      fit(Array.from(document.querySelectorAll('#lv .nm2 h3')), 2, 0);
      document.querySelectorAll('#lv .lv-en').forEach(e => fit([e], 1, lim));
      const fr = $('lc-gframe'), rg = document.querySelector('#live-cover .lc-logo .mid');
      if (fr && rg) {
        const a = fr.getBoundingClientRect(), b = rg.getBoundingClientRect();
        if (a.height && b.height) {
          fr.style.setProperty('--bf-dy', Math.round(b.top + b.height / 2 - (a.top + a.height / 2)) + 'px');
          fr.style.setProperty('--bf-dx', Math.round(b.left + b.width / 2 - (a.left + a.width / 2)) + 'px');
          fr.style.setProperty('--bf-rest', Math.round(a.height / 2 + 17) + 'px');
        }
      }
    }
    window.addEventListener('resize', fitLive);
    if (document.fonts) {
      if (document.fonts.ready) document.fonts.ready.then(fitLive);
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', fitLive);
      if (document.fonts.load) document.fonts.load("24px 'Great Vibes'").then(fitLive).catch(() => {});
    }
    function renderLiveCover() {
      const s = weddingSettings, g = guestsData.find(x => x.token === activePublicGuestToken);
      const set = (id, v) => { if ($(id)) $(id).textContent = v || ''; };
      coverPreload();
      set('lc-groom', shortName(s.groomName)); set('lc-bride', shortName(s.brideName));
      set('lc-en', [s.groomNameEn, s.brideNameEn].filter(Boolean).map(n => String(n).toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())).join(' & '));
      const gn = g ? (g.nickname || g.name) : '';
      set('lc-guest', gn); set('env-card-guest', gn); set('env-flap-logo', shortName(s.groomName) + ' & ' + shortName(s.brideName)); set('env-card-names', shortName(s.groomName) + ' & ' + shortName(s.brideName));
      { const f = $('ev-flap-names'); if (f) f.innerHTML = `<span style="padding-right:6%">${esc(shortName(s.groomName))} <svg viewBox="0 0 130 78" style="width:1.5em;height:.9em;vertical-align:-.08em;margin-left:.2em" aria-hidden="true"><g fill="none" stroke="#f3dc9c" stroke-width="7"><circle cx="48" cy="44" r="25"/><circle cx="82" cy="44" r="25"/></g><path d="M82 6 L90 15 L82 24 L74 15 Z" fill="#f3dc9c"/></svg></span><span style="padding-left:4%">${esc(shortName(s.brideName))}</span>`; } set('lc-lunar', s.lunarDate); set('lc-venue', s.venue);
      const d = new Date(s.countdownAt);
      renderGate();
      $('lc-date').textContent = isNaN(d) ? '' : 'ថ្ងៃ' + KH_DAY[d.getDay()] + ' ទី' + toKh(d.getDate()) + ' ខែ' + KH_MON[d.getMonth()] + ' ឆ្នាំ' + toKh(d.getFullYear());
    }

    function scallopPts(n, amp) {
      const L = [[3, 0], [50, 93]], R = [[97, 0], [50, 93]];
      const edge = (A, B, sign) => { const dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy), nx = sign * dy / len, ny = -sign * dx / len, out = [];
        for (let k = 0; k < n; k++) for (let j = 0; j < 8; j++) { const u = (k + j / 8) / n, b = Math.abs(Math.sin(Math.PI * ((k + j / 8) % 1))) * amp;
          out.push([A[0] + dx * u + nx * b, A[1] + dy * u + ny * b]); } return out; };
      return edge(L[0], L[1], -1).concat([[50, 93]], edge(R[1], R[0], -1).reverse().reverse());
    }
    function initEnvelope() {
      if (window.__envInit) return; window.__envInit = true;
      document.body.appendChild($('env-screen'));
      const left = scallopPts(8, 3.2), right = left.map(p => [100 - p[0], p[1]]).reverse();
      const pts = left.concat(right), poly = 'polygon(' + pts.map(p => p[0].toFixed(1) + '% ' + p[1].toFixed(1) + '%').join(',') + ')';
      document.querySelectorAll('.ev-flap b').forEach(b => { b.style.clipPath = poly; });
      $('ev-flap-names').parentNode.style.clipPath = poly;
      document.querySelector('.ev-fshadow').style.clipPath = poly;
      $('ev-line').setAttribute('points', pts.map(p => (50 + (p[0] - 50) * .9).toFixed(1) + ',' + (4 + p[1] * .84).toFixed(1)).join(' '));
      const t = $('ev-tilt'), set = (x, y) => { t.style.setProperty('--ry', (x * 7).toFixed(1) + 'deg'); t.style.setProperty('--rx', (-y * 6).toFixed(1) + 'deg'); };
      $('env-screen').addEventListener('pointermove', e => set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5));
      window.addEventListener('deviceorientation', e => { if (e.gamma != null) set(Math.max(-.5, Math.min(.5, e.gamma / 60)), Math.max(-.5, Math.min(.5, (e.beta - 45) / 90))); });
    }

    // ===== Intro style: 'gate' = double doors (default) | 'envelope' = classic envelope. Test with ?intro=envelope =====
    const INTRO_STYLE = new URLSearchParams(location.search).get('intro') === 'envelope' ? 'envelope' : 'gate';
    const GATE_EMBLEM = '/img/gate-emblem.webp';
    const GATE_EMBLEM_MAROON = '/img/gate-emblem-maroon.webp';
    const GATE_KC = '/img/gate-kc.webp';
    const GATE_SIDE = '/img/gate-side.webp';
    const GATE_COUPLE = '/img/gate-couple.webp';
    // Gate theme: 'arch' = velvet + gold arch background (remove the class by setting 'classic' to bring back the frame/corner ornaments)
    const GATE_THEME = new URLSearchParams(location.search).get('gate') === 'classic' ? 'classic' : 'arch';
    const GATE_ART = `<i class="gt-glow-x"></i><div class="gt-col"><i class="gt-line a"></i><i class="gt-line b"></i>
      <i class="gt-topline"></i><img class="gt-kc l" src="${GATE_KC}" alt=""><img class="gt-kc r" src="${GATE_KC}" alt=""><img class="gt-sd l" src="${GATE_SIDE}" alt=""><img class="gt-sd r" src="${GATE_SIDE}" alt=""><img data-kit="corner" class="gt-cn bl" alt=""><img data-kit="corner" class="gt-cn br" alt="">
      <i class="gt-sp" style="left:18%;top:30%"></i><i class="gt-sp" style="left:80%;top:26%;animation-delay:1s"></i><i class="gt-sp" style="left:12%;top:58%;animation-delay:2s"></i><i class="gt-sp" style="left:88%;top:62%;animation-delay:.6s"></i><i class="gt-sp" style="left:34%;top:46%;animation-delay:1.6s"></i><i class="gt-sp" style="left:70%;top:44%;animation-delay:2.4s"></i>
      <div class="gt-body">
        <img class="gt-couple" src="${GATE_COUPLE}" alt="" onerror="this.remove()">
        <h1 class="foil gt-moul gt-title">សិរីសួស្តីអាពាហ៍ពិពាហ៍</h1>
        <img data-kit="divider" class="gt-div" alt="">
        <p class="foil gt-moul gt-names g-names"></p>
        <p class="gt-en g-en"></p>
        <div class="gt-gem"><div class="gt-emb"><img src="${GATE_EMBLEM}" alt=""></div></div>
        <div class="gt-tap"><b class="foil gt-moul">ចុចទីនេះ</b><span>Touch here to open</span></div>
        <div class="gt-date g-date"><span class="gt-wd g-wd"></span><div class="gt-dr"><div><small>ខែ</small><b class="g-mon"></b></div><div class="mid"><b class="g-day"></b></div><div><small>ឆ្នាំ</small><b class="g-yr"></b></div></div></div>
        <p class="gt-venue g-venue"></p>
      </div></div>`;
    function initGate() {
      if (window.__gateInit) return; window.__gateInit = true;
      const g = $('gate-screen'); document.body.appendChild(g);
      if (GATE_THEME === 'arch') g.classList.add('arch');
      g.querySelectorAll('.gt-art').forEach(a => { a.innerHTML = GATE_ART; });
      g.querySelectorAll('.gt-glow-x').forEach(x => x.remove());
      applyKit();
    }
    function renderGate() {
      const g = $('gate-screen'); if (!g || !window.__gateInit) return;
      const s = weddingSettings || {}, guest = (guestsData || []).find(x => x.token === activePublicGuestToken);
      const all = (c, fn) => g.querySelectorAll('.' + c).forEach(fn), put = (c, v) => all(c, e => { e.textContent = v || ''; });
      const gs = String(s.groomName || '').trim(), bs = String(s.brideName || '').trim();
      const escH = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      all('g-names', e => { e.innerHTML = (gs ? '<span class="gt-nm"><small class="gt-role">កូនកំលោះ</small><span>' + escH(gs) + '</span></span>' : '') + (gs && bs ? '<span class="gt-rg"><svg class="gt-rings" viewBox="0 0 48 30" aria-hidden="true"><circle cx="17" cy="17" r="10" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="31" cy="17" r="10" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M27 17 A10 10 0 0 1 24 24.14" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M31 1.2 L34.2 5 L31 8.8 L27.8 5 Z" fill="currentColor"/></svg></span>' : '') + (bs ? '<span class="gt-nm"><small class="gt-role">កូនក្រមុំ</small><span>' + escH(bs) + '</span></span>' : ''); });
      put('g-en', [s.groomNameEn, s.brideNameEn].filter(Boolean).map(n => String(n).toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())).join(' & '));
      const d = new Date(s.countdownAt), okd = !isNaN(d) && s.countdownAt;
      all('g-date', e => { e.style.display = okd ? '' : 'none'; });
      if (okd) { put('g-wd', 'ថ្ងៃ' + KH_DAY[d.getDay()]); put('g-mon', KH_MON[d.getMonth()]); put('g-day', toKh(d.getDate())); put('g-yr', toKh(d.getFullYear())); }
      put('g-venue', s.venue); all('g-venue', e => { e.style.display = s.venue ? '' : 'none'; });
      const gn = guest ? (guest.nickname || guest.name) : '';
      put('g-guest', gn); all('g-gwrap', e => { e.style.display = gn ? '' : 'none'; });
      const seal = document.documentElement.classList.contains('lt') ? GATE_EMBLEM_MAROON : GATE_EMBLEM;
      all('gt-emb', box => { const im = box.querySelector('img'); if (im && im.getAttribute('src') !== seal) im.src = seal; });
      const want = String(s.gateLogo || '');
      all('gt-couple', im => { if (im.dataset.logo === want) return;   // the gold crest above the title; skip when unchanged: no reload flicker
        im.dataset.logo = want; im.dataset.src = want; im.dataset.k = 0; im.onerror = () => logoFail(im); im.src = logoSrc(want); });
      fitGate();
    }
    function fitGate() {
      const g = $('gate-screen'); if (!g || g.style.display === 'none' || !window.__gateInit) return;
      const first = sel => g.querySelector('.gt-l ' + sel);
      const setAll = (sel, px) => g.querySelectorAll(sel).forEach(e => { px ? e.style.setProperty('font-size', px + 'px', 'important') : e.style.removeProperty('font-size'); });
      [['.gt-title', 12, e => e.scrollWidth <= e.clientWidth + 1],
       ['.g-names', 10, e => e.scrollWidth <= e.clientWidth + 1],
       ['.g-en', 12, e => e.scrollWidth <= e.clientWidth + 1],
       ['.g-guest', 11, e => e.scrollWidth <= e.clientWidth + 1 && e.offsetHeight <= parseFloat(getComputedStyle(e).fontSize) * 1.7 * 2.2 + 4]
      ].forEach(([sel, min, ok]) => {
        const el = first(sel); if (!el || !el.getClientRects().length) return;
        setAll(sel, 0);
        let size = parseFloat(getComputedStyle(el).fontSize) || 16;
        while (size > min && !ok(el)) { size -= 1; setAll(sel, size); }
      });
    }
    function showGate() {
      initGate(); envPending = false;
      const g = $('gate-screen'); if (!g) return;
      if (!window.__preDone) { window.__preDone = true; const p = $('preload'); p.style.opacity = 1; p.style.display = 'flex'; let n = 0;
        const t = setInterval(() => { n = Math.min(100, n + 8); $('pre-n').textContent = toKh(n); if (n >= 100) { clearInterval(t); setTimeout(() => { p.style.opacity = 0; setTimeout(() => { p.style.display = 'none'; }, 650); }, 250); } }, 70); }
      if (g.parentNode !== document.body) document.body.appendChild(g);
      window.scrollTo(0, 0);
      $('live-cover').classList.remove('go', 'done'); g.classList.remove('opening');
      g.style.display = 'block'; document.body.style.overflow = 'hidden';
      renderGate(); requestAnimationFrame(fitGate);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitGate);
    }
    function openGate() {
      const g = $('gate-screen'); if (!g || g.classList.contains('opening') || g.classList.contains('waiting')) return;
      startMusic();                                              // must happen inside the tap
      const run = () => {
        g.classList.remove('waiting');
        g.querySelectorAll('.gt-tap b').forEach(e => { if (e.dataset.t) e.textContent = e.dataset.t; });
        g.classList.add('opening');
      setTimeout(() => { fitLive(); $('live-cover').classList.add('go'); }, 900);
      setTimeout(() => { g.style.display = 'none'; g.classList.remove('opening'); document.body.style.overflow = ''; window.scrollTo(0, 0); fitLive(); }, 2700);
      setTimeout(() => $('live-cover').classList.add('done'), 4700);
      };
      if (window.__coverReady !== false) return run();
      g.classList.add('waiting');                                // photo still downloading: keep the gate, show a small loader
      g.querySelectorAll('.gt-tap b').forEach(e => { e.dataset.t = e.textContent; e.textContent = 'កំពុងរៀបចំ…'; });
      const t0 = Date.now(), iv = setInterval(() => {
        if (window.__coverReady !== false || Date.now() - t0 > 7000) { clearInterval(iv); run(); }
      }, 100);
    }
    window.addEventListener('resize', () => { if (typeof fitGate === 'function') fitGate(); });
    function showEnvelope() {
      if (INTRO_STYLE === 'gate') return showGate();
      initEnvelope();
      envPending = false;
      const e = $('env-screen'); if (!e) return;
      if (!window.__preDone) { window.__preDone = true; const p = $('preload'); p.style.opacity = 1; p.style.display = 'flex'; let n = 0;
        const t = setInterval(() => { n = Math.min(100, n + 8); $('pre-n').textContent = toKh(n); if (n >= 100) { clearInterval(t); setTimeout(() => { p.style.opacity = 0; setTimeout(() => { p.style.display = 'none'; }, 650); }, 250); } }, 70); }
      if (e.parentNode !== document.body) document.body.appendChild(e);
      window.scrollTo(0, 0);
      $('env-stage').classList.remove('open'); $('env-screen').classList.remove('opening'); $('live-cover').classList.remove('go', 'done');
      e.style.opacity = 1; e.style.display = 'flex'; document.body.style.overflow = 'hidden';
    }
    const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
    function startMusic() {
      const a = $('invitation-audio'); if (!a || !a.dataset.has) return;
      const cur = a.getAttribute('src');
      if (cur && cur !== SILENT_WAV) { a.play().then(syncMusicBtn).catch(() => {}); return; }
      window.__musicWanted = true;
      a.src = SILENT_WAV; a.play().catch(() => {});
    }
    function openEnvelope() {
      const st = $('env-stage'); if (st.classList.contains('open')) return;
      st.classList.add('open'); $('env-screen').classList.add('opening');
      startMusic();
      setTimeout(() => { $('env-screen').style.opacity = 0; }, 5400);
      setTimeout(() => { $('env-screen').style.display = 'none'; document.body.style.overflow = ''; window.scrollTo(0, 0); fitLive(); $('live-cover').classList.add('go'); setTimeout(() => $('live-cover').classList.add('done'), 3800); }, 6400);
    }
    (function () { const t = () => $('env-tilt'), set = (x, y) => { if (t()) t().style.transform = `rotateY(${x * 7}deg) rotateX(${-y * 7}deg)`; };
      document.addEventListener('pointermove', e => { if ($('env-screen')?.style.display === 'flex') set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5); });
      window.addEventListener('deviceorientation', e => { if ($('env-screen')?.style.display === 'flex' && e.gamma != null) set(Math.max(-1, Math.min(1, e.gamma / 40)) / 2, Math.max(-1, Math.min(1, (e.beta - 45) / 40)) / 2); }); })();
    function previewGuestLive(id) {
      const g = guestsData.find(x => x.id === id); if (!g) return;
      if ($('public-invitation-container').classList.contains('hidden')) togglePublicInvitationPreview();
      $('public-guest-selector').value = g.token; switchPublicGuestPreview(g.token);
    }
    function handleMenuLivePreview() { $('dropdown-action-menu').classList.add('hidden'); previewGuestLive(currentMenuGuestId); }


    const KIT = {"crest": "<svg xmlns=\"http:\/\/www.w3.org/2000/svg\" viewBox=\"-110 -135 220 150\" aria-hidden=\"true\"><defs><linearGradient id=\"g-foil\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".35\"><stop offset=\"0\" stop-color=\"#9c7124\"/><stop offset=\".25\" stop-color=\"#d9b15a\"/><stop offset=\".45\" stop-color=\"#fbefc0\"/><stop offset=\".62\" stop-color=\"#d9b15a\"/><stop offset=\".85\" stop-color=\"#9c7124\"/><stop offset=\"1\" stop-color=\"#d9b15a\"/></linearGradient></defs><g transform=\"translate(0 -14) scale(1.25)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(-10 -12) rotate(-24) scale(1.0)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(10 -12) rotate(24) scale(1.0)\"><path class=\"kb-fill\" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\" transform=\"scale(-1 1)\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\" transform=\"scale(-1 1)\"/></g><g transform=\"translate(-22 -8) rotate(-52) scale(.82)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(22 -8) rotate(52) scale(.82)\"><path class=\"kb-fill\" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\" transform=\"scale(-1 1)\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\" transform=\"scale(-1 1)\"/></g><g transform=\"translate(-34 -2) rotate(-78) scale(.62)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(34 -2) rotate(78) scale(.62)\"><path class=\"kb-fill\" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\" transform=\"scale(-1 1)\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\" transform=\"scale(-1 1)\"/></g><path class=\"kb-line kb-curl\" d=\"M0 0 C8 -2 14 -9 13 -17 C12 -24 4 -27 -1 -23 C-5 -19 -3 -13 2 -13 C5 -13 6 -17 4 -18\" transform=\"translate(-58 4) scale(1.3)\"/><path class=\"kb-line kb-curl\" d=\"M0 0 C8 -2 14 -9 13 -17 C12 -24 4 -27 -1 -23 C-5 -19 -3 -13 2 -13 C5 -13 6 -17 4 -18\" transform=\"translate(58 4) scale(-1.3 1.3)\"/><path class=\"kb-line\" d=\"M-92 6 C-60 10 -30 -2 0 -2 C30 -2 60 10 92 6\"/><path class=\"kb-fill\" d=\"M-14 -2 C-10 -12 10 -12 14 -2 C8 0 -8 0 -14 -2 Z\"/><circle class=\"kb-fill\" cx=\"0\" cy=\"-118\" r=\"3\"/></svg>", "corner": "<svg xmlns=\"http:\/\/www.w3.org/2000/svg\" viewBox=\"0 0 160 160\" aria-hidden=\"true\"><defs><linearGradient id=\"g-foil\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".35\"><stop offset=\"0\" stop-color=\"#9c7124\"/><stop offset=\".25\" stop-color=\"#d9b15a\"/><stop offset=\".45\" stop-color=\"#fbefc0\"/><stop offset=\".62\" stop-color=\"#d9b15a\"/><stop offset=\".85\" stop-color=\"#9c7124\"/><stop offset=\"1\" stop-color=\"#d9b15a\"/></linearGradient></defs><g transform=\"\"><g class=\"kb-sway\"><path class=\"kb-line\" d=\"M6 6 H150 M6 6 V150\"/><path class=\"kb-line\" d=\"M14 14 H110 M14 14 V110\"/><g transform=\"translate(22 22) rotate(135) scale(.9)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(40 16) rotate(100) scale(.55)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(16 40) rotate(170) scale(.55) scale(-1 1)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><path class=\"kb-line kb-curl\" d=\"M0 0 C8 -2 14 -9 13 -17 C12 -24 4 -27 -1 -23 C-5 -19 -3 -13 2 -13 C5 -13 6 -17 4 -18\" transform=\"translate(62 24) scale(1.1)\"/><path class=\"kb-line kb-curl\" d=\"M0 0 C8 -2 14 -9 13 -17 C12 -24 4 -27 -1 -23 C-5 -19 -3 -13 2 -13 C5 -13 6 -17 4 -18\" transform=\"translate(24 62) rotate(90) scale(1.1 -1.1)\"/><g transform=\"translate(92 22) rotate(90) scale(.42)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(22 92) rotate(180) scale(.42) scale(-1 1)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><circle class=\"kb-fill\" cx=\"122\" cy=\"14\" r=\"2.4\"/><circle class=\"kb-fill\" cx=\"14\" cy=\"122\" r=\"2.4\"/></g></g></svg>", "divider": "<svg xmlns=\"http:\/\/www.w3.org/2000/svg\" viewBox=\"-160 -40 320 50\" aria-hidden=\"true\"><defs><linearGradient id=\"g-foil\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".35\"><stop offset=\"0\" stop-color=\"#9c7124\"/><stop offset=\".25\" stop-color=\"#d9b15a\"/><stop offset=\".45\" stop-color=\"#fbefc0\"/><stop offset=\".62\" stop-color=\"#d9b15a\"/><stop offset=\".85\" stop-color=\"#9c7124\"/><stop offset=\"1\" stop-color=\"#d9b15a\"/></linearGradient></defs>\n  <path class=\"kb-line\" d=\"M-150 0 H-40 M40 0 H150\"/>\n  <path class=\"kb-line kb-curl\" d=\"M0 0 C8 -2 14 -9 13 -17 C12 -24 4 -27 -1 -23 C-5 -19 -3 -13 2 -13 C5 -13 6 -17 4 -18\" transform=\"translate(-40 0) scale(-.9 .9)\"/><path class=\"kb-line kb-curl\" d=\"M0 0 C8 -2 14 -9 13 -17 C12 -24 4 -27 -1 -23 C-5 -19 -3 -13 2 -13 C5 -13 6 -17 4 -18\" transform=\"translate(40 0) scale(.9)\"/>\n  <g transform=\"translate(0 2) scale(.5)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(-6 2) rotate(-40) scale(.36)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(6 2) rotate(40) scale(.36)\"><path class=\"kb-fill\" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\" transform=\"scale(-1 1)\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\" transform=\"scale(-1 1)\"/></g>\n  <circle class=\"kb-fill\" cx=\"-154\" cy=\"0\" r=\"2.2\"/><circle class=\"kb-fill\" cx=\"154\" cy=\"0\" r=\"2.2\"/>\n</svg>", "butterfly": "<svg xmlns=\"http:\/\/www.w3.org/2000/svg\" viewBox=\"0 0 100 80\" aria-hidden=\"true\"><defs><linearGradient id=\"g-foil\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".35\"><stop offset=\"0\" stop-color=\"#9c7124\"/><stop offset=\".25\" stop-color=\"#d9b15a\"/><stop offset=\".45\" stop-color=\"#fbefc0\"/><stop offset=\".62\" stop-color=\"#d9b15a\"/><stop offset=\".85\" stop-color=\"#9c7124\"/><stop offset=\"1\" stop-color=\"#d9b15a\"/></linearGradient></defs>\n  <g class=\"wing-l\"><g transform=\"translate(100 0) scale(-1 1)\">\n  <path d=\"M51 38 C58 14 82 1 94 10 C103 18 92 33 75 39 C66 42 57 41 51 40 Z\" fill=\"url(#g-foil)\" fill-opacity=\".9\"/>\n  <path d=\"M51 42 C62 44 80 50 81 62 C82 74 66 76 59 66 C54 59 51 51 51 42 Z\" fill=\"url(#g-foil)\" fill-opacity=\".75\"/>\n  <path d=\"M53 39 C64 30 76 20 90 13 M56 39 C68 36 80 33 92 24 M54 44 C62 52 70 58 78 64 M53 46 C57 56 61 64 66 70\" fill=\"none\" stroke=\"#5a4113\" stroke-width=\".8\" stroke-opacity=\".55\"/>\n  <circle cx=\"86\" cy=\"15\" r=\"1.6\" fill=\"#fff6d8\" opacity=\".8\"/><circle cx=\"90\" cy=\"22\" r=\"1.1\" fill=\"#fff6d8\" opacity=\".7\"/></g></g>\n  <g class=\"wing-r\">\n  <path d=\"M51 38 C58 14 82 1 94 10 C103 18 92 33 75 39 C66 42 57 41 51 40 Z\" fill=\"url(#g-foil)\" fill-opacity=\".9\"/>\n  <path d=\"M51 42 C62 44 80 50 81 62 C82 74 66 76 59 66 C54 59 51 51 51 42 Z\" fill=\"url(#g-foil)\" fill-opacity=\".75\"/>\n  <path d=\"M53 39 C64 30 76 20 90 13 M56 39 C68 36 80 33 92 24 M54 44 C62 52 70 58 78 64 M53 46 C57 56 61 64 66 70\" fill=\"none\" stroke=\"#5a4113\" stroke-width=\".8\" stroke-opacity=\".55\"/>\n  <circle cx=\"86\" cy=\"15\" r=\"1.6\" fill=\"#fff6d8\" opacity=\".8\"/><circle cx=\"90\" cy=\"22\" r=\"1.1\" fill=\"#fff6d8\" opacity=\".7\"/></g>\n  <ellipse cx=\"50\" cy=\"44\" rx=\"2.4\" ry=\"13\" fill=\"url(#g-foil)\"/>\n  <path d=\"M49 32 C46 22 42 16 37 12 M51 32 C54 22 58 16 63 12\" fill=\"none\" stroke=\"url(#g-foil)\" stroke-width=\"1\"/>\n  <circle cx=\"37\" cy=\"12\" r=\"1.4\" fill=\"url(#g-foil)\"/><circle cx=\"63\" cy=\"12\" r=\"1.4\" fill=\"url(#g-foil)\"/>\n</svg>", "lotus": "<svg xmlns=\"http:\/\/www.w3.org/2000/svg\" viewBox=\"0 0 120 120\" fill=\"none\" aria-hidden=\"true\"><defs><linearGradient id=\"g-foil\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".35\"><stop offset=\"0\" stop-color=\"#9c7124\"/><stop offset=\".25\" stop-color=\"#d9b15a\"/><stop offset=\".45\" stop-color=\"#fbefc0\"/><stop offset=\".62\" stop-color=\"#d9b15a\"/><stop offset=\".85\" stop-color=\"#9c7124\"/><stop offset=\"1\" stop-color=\"#d9b15a\"/></linearGradient></defs>\n  <g stroke=\"url(#g-foil)\" stroke-width=\"1.4\" stroke-linejoin=\"round\">\n    <path class=\"draw\" d=\"M60 18 C73 38 73 70 60 90 C47 70 47 38 60 18 Z\"/>\n    <path class=\"draw\" d=\"M60 90 C40 82 26 62 28 38 C42 46 54 62 60 90 Z\"/>\n    <path class=\"draw\" d=\"M60 90 C80 82 94 62 92 38 C78 46 66 62 60 90 Z\"/>\n    <path class=\"draw\" d=\"M60 92 C34 94 14 80 8 62 C26 61 46 71 60 92 Z\"/>\n    <path class=\"draw\" d=\"M60 92 C86 94 106 80 112 62 C94 61 74 71 60 92 Z\"/>\n    <path class=\"draw\" d=\"M18 104 Q60 94 102 104\"/>\n    <path class=\"draw\" d=\"M34 112 Q60 106 86 112\"/>\n  </g>\n</svg>", "wax-seal": "<svg xmlns=\"http:\/\/www.w3.org/2000/svg\" viewBox=\"0 0 140 140\" aria-hidden=\"true\"><defs><linearGradient id=\"g-foil\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".35\"><stop offset=\"0\" stop-color=\"#9c7124\"/><stop offset=\".25\" stop-color=\"#d9b15a\"/><stop offset=\".45\" stop-color=\"#fbefc0\"/><stop offset=\".62\" stop-color=\"#d9b15a\"/><stop offset=\".85\" stop-color=\"#9c7124\"/><stop offset=\"1\" stop-color=\"#d9b15a\"/></linearGradient></defs>\n  <defs>\n    <radialGradient id=\"wax\" cx=\"38%\" cy=\"32%\" r=\"75%\">\n      <stop offset=\"0\" stop-color=\"#c7a354\"/><stop offset=\".5\" stop-color=\"#a27a30\"/><stop offset=\"1\" stop-color=\"#65460f\"/>\n    </radialGradient>\n    <filter id=\"wax-lit\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\">\n      <feGaussianBlur in=\"SourceAlpha\" stdDeviation=\"3.2\" result=\"b\"/>\n      <feSpecularLighting in=\"b\" surfaceScale=\"3.2\" specularConstant=\".32\" specularExponent=\"12\" lighting-color=\"#f1dfae\" result=\"s\">\n        <fePointLight x=\"20\" y=\"-10\" z=\"90\"/>\n      </feSpecularLighting>\n      <feComposite in=\"s\" in2=\"SourceAlpha\" operator=\"in\" result=\"s2\"/>\n      <feComposite in=\"SourceGraphic\" in2=\"s2\" operator=\"arithmetic\" k1=\"0\" k2=\"1\" k3=\".4\" k4=\"0\"/>\n    </filter>\n    <filter id=\"wax-press\" x=\"-30%\" y=\"-30%\" width=\"160%\" height=\"160%\">\n      <feOffset dx=\"-1.2\" dy=\"-1.2\" in=\"SourceAlpha\" result=\"hi\"/><feFlood flood-color=\"#3b2706\" flood-opacity=\".5\"/><feComposite in2=\"hi\" operator=\"in\" result=\"dark\"/>\n      <feOffset dx=\"1.2\" dy=\"1.4\" in=\"SourceAlpha\" result=\"lo\"/><feFlood flood-color=\"#fff3cf\" flood-opacity=\".38\"/><feComposite in2=\"lo\" operator=\"in\" result=\"light\"/>\n      <feMerge><feMergeNode in=\"light\"/><feMergeNode in=\"dark\"/><feMergeNode in=\"SourceGraphic\"/></feMerge>\n    </filter>\n  <filter id=\"wax-grain\" x=\"0\" y=\"0\" width=\"100%\" height=\"100%\"><feTurbulence type=\"fractalNoise\" baseFrequency=\".85\" numOctaves=\"2\" seed=\"4\" result=\"n\"/><feColorMatrix in=\"n\" type=\"matrix\" values=\"0 0 0 0 .22  0 0 0 0 .14  0 0 0 0 .03  0 0 0 .9 -.28\" result=\"g\"/><feComposite in=\"g\" in2=\"SourceAlpha\" operator=\"in\"/></filter></defs>\n  <path d=\"M127.5106 72 L127.8549 77.6982 L130.0486 83.9444 L131.3372 90.6065 L129.2111 96.526 L124.46 101.1095 L119.7242 105.2247 L115.9648 109.7223 L111.9183 113.9183 L106.7365 116.7635 L101.421 119.0249 L97.0863 122.6748 L93.1304 127.8416 L88.176 131.9184 L82.072 132.69 L75.8364 131.2582 L70 130.4861 L64.1746 131.1462 L58.2043 131.3012 L52.5384 129.5633 L47.1558 127.1509 L41.2849 125.7221 L34.9251 124.4933 L29.674 121.1373 L26.884 115.116 L25.5235 108.5009 L23.2246 103.2543 L19.3818 99.056 L15.7758 94.4604 L13.7215 89.0719 L12.1078 83.5155 L9.4518 77.9635 L6.8298 72 L6.9303 65.7882 L10.2861 60.1222 L14.2204 55.0795 L16.2193 49.7233 L16.984 43.6624 L18.9951 37.9196 L23.0089 33.4354 L27.5469 29.5469 L31.567 25.1693 L35.9241 21.0019 L41.6438 18.9492 L48.0891 19.1023 L53.8835 18.8709 L58.8847 16.1197 L64.099 12.0865 L70 9.8053 L76.0846 10.2216 L82.0265 11.5387 L88.0654 12.4464 L93.9585 14.1591 L98.732 18.2462 L102.2302 23.7641 L105.9609 28.1815 L111.2554 30.7446 L117.1178 33.3315 L121.2476 37.7575 L123.1074 43.6135 L124.5151 49.4191 L126.769 54.7793 L128.6781 60.3282 L128.6235 66.2261 L127.5106 72 Z\" fill=\"#000\" opacity=\".35\" transform=\"translate(2 5)\" style=\"filter:blur(3px)\"/>\n  <g filter=\"url(#wax-lit)\">\n    <path d=\"M127.5106 70 L127.8549 75.6982 L130.0486 81.9444 L131.3372 88.6065 L129.2111 94.526 L124.46 99.1095 L119.7242 103.2247 L115.9648 107.7223 L111.9183 111.9183 L106.7365 114.7635 L101.421 117.0249 L97.0863 120.6748 L93.1304 125.8416 L88.176 129.9184 L82.072 130.69 L75.8364 129.2582 L70 128.4861 L64.1746 129.1462 L58.2043 129.3012 L52.5384 127.5633 L47.1558 125.1509 L41.2849 123.7221 L34.9251 122.4933 L29.674 119.1373 L26.884 113.116 L25.5235 106.5009 L23.2246 101.2543 L19.3818 97.056 L15.7758 92.4604 L13.7215 87.0719 L12.1078 81.5155 L9.4518 75.9635 L6.8298 70 L6.9303 63.7882 L10.2861 58.1222 L14.2204 53.0795 L16.2193 47.7233 L16.984 41.6624 L18.9951 35.9196 L23.0089 31.4354 L27.5469 27.5469 L31.567 23.1693 L35.9241 19.0019 L41.6438 16.9492 L48.0891 17.1023 L53.8835 16.8709 L58.8847 14.1197 L64.099 10.0865 L70 7.8053 L76.0846 8.2216 L82.0265 9.5387 L88.0654 10.4464 L93.9585 12.1591 L98.732 16.2462 L102.2302 21.7641 L105.9609 26.1815 L111.2554 28.7446 L117.1178 31.3315 L121.2476 35.7575 L123.1074 41.6135 L124.5151 47.4191 L126.769 52.7793 L128.6781 58.3282 L128.6235 64.2261 L127.5106 70 Z\" fill=\"url(#wax)\"/>\n    <circle cx=\"70\" cy=\"70\" r=\"44\" fill=\"#97702a\"/>\n  </g>\n  <path d=\"M127.5106 70 L127.8549 75.6982 L130.0486 81.9444 L131.3372 88.6065 L129.2111 94.526 L124.46 99.1095 L119.7242 103.2247 L115.9648 107.7223 L111.9183 111.9183 L106.7365 114.7635 L101.421 117.0249 L97.0863 120.6748 L93.1304 125.8416 L88.176 129.9184 L82.072 130.69 L75.8364 129.2582 L70 128.4861 L64.1746 129.1462 L58.2043 129.3012 L52.5384 127.5633 L47.1558 125.1509 L41.2849 123.7221 L34.9251 122.4933 L29.674 119.1373 L26.884 113.116 L25.5235 106.5009 L23.2246 101.2543 L19.3818 97.056 L15.7758 92.4604 L13.7215 87.0719 L12.1078 81.5155 L9.4518 75.9635 L6.8298 70 L6.9303 63.7882 L10.2861 58.1222 L14.2204 53.0795 L16.2193 47.7233 L16.984 41.6624 L18.9951 35.9196 L23.0089 31.4354 L27.5469 27.5469 L31.567 23.1693 L35.9241 19.0019 L41.6438 16.9492 L48.0891 17.1023 L53.8835 16.8709 L58.8847 14.1197 L64.099 10.0865 L70 7.8053 L76.0846 8.2216 L82.0265 9.5387 L88.0654 10.4464 L93.9585 12.1591 L98.732 16.2462 L102.2302 21.7641 L105.9609 26.1815 L111.2554 28.7446 L117.1178 31.3315 L121.2476 35.7575 L123.1074 41.6135 L124.5151 47.4191 L126.769 52.7793 L128.6781 58.3282 L128.6235 64.2261 L127.5106 70 Z\" fill=\"#000\" filter=\"url(#wax-grain)\" opacity=\".5\"/>\n  <path d=\"M127.5106 70 L127.8549 75.6982 L130.0486 81.9444 L131.3372 88.6065 L129.2111 94.526 L124.46 99.1095 L119.7242 103.2247 L115.9648 107.7223 L111.9183 111.9183 L106.7365 114.7635 L101.421 117.0249 L97.0863 120.6748 L93.1304 125.8416 L88.176 129.9184 L82.072 130.69 L75.8364 129.2582 L70 128.4861 L64.1746 129.1462 L58.2043 129.3012 L52.5384 127.5633 L47.1558 125.1509 L41.2849 123.7221 L34.9251 122.4933 L29.674 119.1373 L26.884 113.116 L25.5235 106.5009 L23.2246 101.2543 L19.3818 97.056 L15.7758 92.4604 L13.7215 87.0719 L12.1078 81.5155 L9.4518 75.9635 L6.8298 70 L6.9303 63.7882 L10.2861 58.1222 L14.2204 53.0795 L16.2193 47.7233 L16.984 41.6624 L18.9951 35.9196 L23.0089 31.4354 L27.5469 27.5469 L31.567 23.1693 L35.9241 19.0019 L41.6438 16.9492 L48.0891 17.1023 L53.8835 16.8709 L58.8847 14.1197 L64.099 10.0865 L70 7.8053 L76.0846 8.2216 L82.0265 9.5387 L88.0654 10.4464 L93.9585 12.1591 L98.732 16.2462 L102.2302 21.7641 L105.9609 26.1815 L111.2554 28.7446 L117.1178 31.3315 L121.2476 35.7575 L123.1074 41.6135 L124.5151 47.4191 L126.769 52.7793 L128.6781 58.3282 L128.6235 64.2261 L127.5106 70 Z\" fill=\"none\" stroke=\"#f1dca0\" stroke-opacity=\".22\" stroke-width=\"1.2\"/>\n  <circle cx=\"70\" cy=\"70\" r=\"44\" fill=\"none\" stroke=\"#5e400f\" stroke-opacity=\".55\" stroke-width=\"1.4\"/>\n  <circle cx=\"70\" cy=\"70\" r=\"39\" fill=\"none\" stroke=\"#f3dc9c\" stroke-opacity=\".35\" stroke-width=\".8\" stroke-dasharray=\"1.6 3\"/>\n  <g filter=\"url(#wax-press)\" transform=\"translate(70 92) scale(.36)\" class=\"wax-crest\"><g transform=\"translate(0 -14) scale(1.25)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(-10 -12) rotate(-24) scale(1.0)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(10 -12) rotate(24) scale(1.0)\"><path class=\"kb-fill\" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\" transform=\"scale(-1 1)\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\" transform=\"scale(-1 1)\"/></g><g transform=\"translate(-22 -8) rotate(-52) scale(.82)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(22 -8) rotate(52) scale(.82)\"><path class=\"kb-fill\" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\" transform=\"scale(-1 1)\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\" transform=\"scale(-1 1)\"/></g><g transform=\"translate(-34 -2) rotate(-78) scale(.62)\"><path class=\"kb-fill \" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\"/></g><g transform=\"translate(34 -2) rotate(78) scale(.62)\"><path class=\"kb-fill\" d=\"M0 0 C-10 -16 -14 -36 -6 -54 C0 -68 12 -77 21 -85 C27 -90 35 -87 34 -79 C33 -73 26 -73 26 -78 C21 -71 14 -64 15 -54 C16 -42 24 -38 23 -27 C22 -14 12 -6 0 0 Z\" transform=\"scale(-1 1)\"/><path class=\"kb-line\" d=\"M0 -6 C-3 -20 -2 -36 4 -50\" transform=\"scale(-1 1)\"/></g><path class=\"kb-line kb-curl\" d=\"M0 0 C8 -2 14 -9 13 -17 C12 -24 4 -27 -1 -23 C-5 -19 -3 -13 2 -13 C5 -13 6 -17 4 -18\" transform=\"translate(-58 4) scale(1.3)\"/><path class=\"kb-line kb-curl\" d=\"M0 0 C8 -2 14 -9 13 -17 C12 -24 4 -27 -1 -23 C-5 -19 -3 -13 2 -13 C5 -13 6 -17 4 -18\" transform=\"translate(58 4) scale(-1.3 1.3)\"/><path class=\"kb-line\" d=\"M-92 6 C-60 10 -30 -2 0 -2 C30 -2 60 10 92 6\"/><path class=\"kb-fill\" d=\"M-14 -2 C-10 -12 10 -12 14 -2 C8 0 -8 0 -14 -2 Z\"/><circle class=\"kb-fill\" cx=\"0\" cy=\"-118\" r=\"3\"/></g>\n</svg>"};
    const PALETTES = {
      'oliver-gold': { paper: '#687437', deep: '#2a2f16', f: ['#9c7124', '#d9b15a', '#fbefc0'], cream: '#f2ecda', accent: '#c72c6a' },
      'blush-rose': { paper: '#e9cfc6', deep: '#4a2a2a', f: ['#a8695a', '#e0a995', '#f8e1d6'], cream: '#fbf5f0', accent: '#b2455e' },
      'navy-silver': { paper: '#233554', deep: '#111a2b', f: ['#8a8f96', '#d9dde2', '#ffffff'], cream: '#f3f1ec', accent: '#c9a24a' },
      'maroon-gold': { paper: '#6e1f27', deep: '#2b0b10', f: ['#9c7124', '#d9b15a', '#fbefc0'], cream: '#f6eedd', accent: '#e7c46b' },
      'ivory-champagne': { paper: '#efe6d2', deep: '#3b3326', f: ['#a38b5b', '#d8c49a', '#f7efdc'], cream: '#fffaf0', accent: '#7c8b6a' },
      // Light live page: maroon gate + cover, cream paper page. page = page background, ink = body text, light = turns on the html.lt styles
      'maroon-cream': { paper: '#fffaf0', deep: '#5a0f1b', f: ['#8f6414', '#c99a2e', '#f0d98a'], cream: '#fff7e6', accent: '#e7c46b', page: '#fffaf0', ink: '#4a1a1f', light: true }
    };
    let curPalette = PALETTES['oliver-gold'], galleryPhotos = [], viewerIdx = 0;
    function kitUri(name) {
      const [d, m, l] = ['#9c7124', '#d9b15a', '#fbefc0'], f = curPalette.f;
      // An SVG used as <img> cannot see the page's CSS, so its own style travels inside it.
      // Lines use a plain colour: a gradient stroke disappears on perfectly straight lines.
      const style = '<style>.kb-fill{fill:url(#g-foil)}.kb-line{fill:none;stroke:' + m + ';stroke-width:1.6;stroke-linecap:round}</style>';
      const svg = KIT[name].replace(/<svg[^>]*>/, tag => tag + style).split(d).join(f[0]).split(m).join(f[1]).split(l).join(f[2]);
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    }
    function applyKit() { document.querySelectorAll('img[data-kit]').forEach(el => { el.src = kitUri(el.dataset.kit); }); }
    function applyPalette(theme) {
      curPalette = PALETTES[theme] || PALETTES['oliver-gold'];
      const r = document.documentElement.style, p = curPalette;
      r.setProperty('--paper', p.paper); r.setProperty('--deep', p.deep); r.setProperty('--cream', p.cream); r.setProperty('--accent', p.accent);
      ['--f1', '--f2', '--f3'].forEach((k, i) => r.setProperty(k, p.f[i]));
      r.setProperty('--page', p.page || p.deep); r.setProperty('--ink', p.ink || p.cream);
      document.documentElement.classList.toggle('lt', !!p.light);
      applyKit();
      if (window.__gateInit) renderGate();             // the gate seal follows the theme
    }
    function openViewer(i) { viewerIdx = i; const v = $('viewer'); v.querySelector('img').src = galleryPhotos[i]; v.style.display = 'flex'; }
    function closeViewer() { $('viewer').style.display = 'none'; }
    function stepViewer(d) { if (!galleryPhotos.length) return; viewerIdx = (viewerIdx + d + galleryPhotos.length) % galleryPhotos.length; $('viewer').querySelector('img').src = galleryPhotos[viewerIdx]; }
    (function () { let x = null; document.addEventListener('touchstart', e => { if ($('viewer')?.style.display === 'flex') x = e.touches[0].clientX; }, { passive: true });
      document.addEventListener('touchend', e => { if (x === null) return; const dx = e.changedTouches[0].clientX - x; x = null; if (Math.abs(dx) > 50) stepViewer(dx < 0 ? 1 : -1); }); })();

    // The guest page only offers buttons (no embedded map): the saved Google Maps link, or a search for the venue name.
    function mapLink() {
      const s = weddingSettings;
      return safeUrl(s.mapsUrl) || (s.venue ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.venue) : '');
    }
    function renderVenue() {
      const s = weddingSettings, link = mapLink();
      $('invitation-venue-block')?.classList.toggle('hidden', !link);
      if (!link) return;
      $('venue-name').textContent = s.venue || '';
      $('venue-open').href = link;
    }
    function saveToCalendar() {
      const d = parseEventTime(weddingSettings.countdownAt);
      if (isNaN(d)) { showToast('មិនទាន់កំណត់ពេលវេលា', 'error'); return; }
      const st = weddingSettings, fmt = x => x.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      const txt = v => String(v || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
      const title = (st.groomNameEn && st.brideNameEn ? st.groomNameEn + ' & ' + st.brideNameEn + ' Wedding' : 'Wedding');
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wedding Invitation//EN', 'BEGIN:VEVENT',
        'UID:' + fmt(d) + '-' + (activePublicGuestToken || 'wedding') + '@wedding-invitation',
        'DTSTAMP:' + fmt(new Date()), 'DTSTART:' + fmt(d), 'DTEND:' + fmt(new Date(d.getTime() + 4 * 3600000)),
        'SUMMARY:' + txt(title), 'LOCATION:' + txt(st.venue), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
      const a = document.createElement('a'); a.href = url; a.download = 'wedding.ics';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function injectThanks() {
      if ($('live-thanks')) return;
      const el = document.createElement('div'); el.id = 'live-thanks';
      el.className = 'max-w-xl mx-auto px-4 pb-10 text-center space-y-4';
      el.innerHTML = `<div class="rounded-3xl p-8 space-y-4" style="background:var(--deep)">
        <div class="flex justify-center gap-4" id="candles">${'<span class="candle"></span>'.repeat(5)}</div>
        <p class="foil font-moul text-2xl">សូមអរគុណ</p><p id="thanks-names" class="foil font-moul text-sm"></p>
        <p class="text-xs text-amber-100/80">ផ្ញើធៀបនេះបន្តទៅមិត្តភក្តិ</p>
        <div class="grid grid-cols-2 gap-2 text-xs font-semibold text-white">
          <button type="button" onclick="shareLive('tg')" class="py-2.5 rounded-xl" style="background:#229ed9">ផ្ញើតាម Telegram</button>
          <button type="button" onclick="shareLive('ms')" class="py-2.5 rounded-xl" style="background:#0084ff">ផ្ញើតាម Messenger</button>
          <button type="button" onclick="shareLive('fb')" class="py-2.5 rounded-xl" style="background:#1877f2">ផ្ញើតាម Facebook</button>
          <button type="button" onclick="shareLive('cp')" class="py-2.5 rounded-xl bg-stone-600">ចម្លងតំណភ្ជាប់</button>
        </div></div>
        <p class="text-[10px] text-gray-400">Design inspired by <a href="https:\/\/somethphay.me" target="_blank" rel="noopener" class="underline">Someth Phay · somethphay.me</a></p>`;
      $('public-invitation-container').appendChild(el);
    }
    function shareLive(k) {
      const g = guestsData.find(x => x.token === activePublicGuestToken); const url = g ? buildGuestLink(g) : location.href, e = encodeURIComponent(url);
      if (k === 'cp') return copyText(url, 'បានចម្លងតំណ!');
      if (k === 'ms') {
        // fb-messenger:// only exists on phones. Elsewhere copy the link instead of opening a blank tab.
        if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return copyText(url, 'បានចម្លងតំណ! សូមបិទភ្ជាប់ក្នុង Messenger');
        location.href = 'fb-messenger://share?link=' + e;        // window.open() with an app scheme leaves a blank tab on iPhone
        return;
      }
      window.open({ tg: 'https://t.me/share/url?url=' + e, fb: 'https://www.facebook.com/sharer/sharer.php?u=' + e }[k], '_blank', 'noopener');
    }
    function setupReveal() {
      injectThanks();
      $('thanks-names').textContent = [weddingSettings.groomNameEn, weddingSettings.brideNameEn].filter(Boolean).join(' & ');
      const fx = ['up', 'lf', 'rt', 'zm'];
      document.querySelectorAll('#public-invitation-container .max-w-xl > div, #live-thanks > div').forEach((el, i) => { if (!el.classList.contains('rv')) el.classList.add('rv', fx[i % 4]); });
      if (!window.__io) window.__io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) {
        en.target.classList.add('in'); if (en.target.querySelector('#candles')) document.querySelectorAll('.candle').forEach((c, i) => setTimeout(() => c.classList.add('lit'), 500 + i * 450)); } }), { threshold: .15 });
      document.querySelectorAll('.rv:not(.in)').forEach(el => window.__io.observe(el));
    }


    const INVITE_TXT = 'ឯកឧត្តម អ្នកឧកញ៉ា លោកជំទាវ លោក លោកស្រី អ្នកនាង កញ្ញា និង ប្រិយមិត្តអញ្ជើញចូលរួមជាអធិបតី និងជាភ្ញៀវកិត្តិយស ដើម្បីប្រសិទ្ធពរជ័យសិរីសួស្តី ជ័យមង្គលក្នុង ពិធីរៀបអាពាហ៍ពិពាហ៍ កូនប្រុស-ស្រី របស់យើងខ្ញុំ';
    const P_ICONS = {
      gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
      rings: '<circle cx="9" cy="14" r="5"/><circle cx="15" cy="14" r="5"/><path d="M15 3.4l2 2.3-2 2.3-2-2.3z"/>',
      scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><path d="M14.8 14.8 20 20"/>',
      heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
      sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
      utensils: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3Zm0 0v7"/>',
      music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
      cake: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><path d="M7 8v3M12 8v3M17 8v3"/><path d="M7 4h.01M12 4h.01M17 4h.01"/>',
      lotus: '<path d="M12 21c-4.5 0-8-3-8-7.5 3 0 5.6 1.3 8 4 2.4-2.7 5-4 8-4 0 4.5-3.5 7.5-8 7.5z"/><path d="M12 17.5C9.5 14.5 9.5 8.5 12 3c2.5 5.5 2.5 11.5 0 14.5z"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
    };
    const P_ICON_NAMES = { gift: 'ជំនូន / Gift', rings: 'ចិញ្ចៀន / Rings', scissors: 'កាត់សក់ / Scissors', heart: 'ចងដៃ / Heart', lotus: 'សូត្រមន្ត / Lotus', utensils: 'ភោជនាហារ / Meal', music: 'កម្សាន្ត / Music', users: 'ទទួលភ្ញៀវ / Guests', camera: 'ថតរូប / Photo', cake: 'កាត់នំ / Cake', sparkles: 'ពិសេស / Sparkles', clock: 'ម៉ោង / Clock' };
    const P_RULES = [
      ['rings', /ចិញ្ចៀន|ភ្ជាប់ពាក្យ|បំពាក់|សន្យា|\brings?\b|betroth|\bengage/i],
      ['scissors', /កាត់សក់|សក់|\bhair/i],
      ['cake', /កាត់នំ|នំ|\bcake\b/i],
      ['heart', /ចងដៃ|ចងអំបោះ|ផ្ទឹម|ក្រមាបាត|\bknot|bai sri|\bunity\b/i],
      ['lotus', /សូត្រមន្ត|មន្ត|ព្រះសង្ឃ|បង្សុកូល|បួងសួង|ទេវតា|\bchant|\bmonks?\b|\bbless|\bpray/i],
      ['gift', /ហែ|ជំនូន|ជូនដំណើរ|\bprocession\b|\boffering/i],
      ['utensils', /ភោជនាហារ|ពិសា|អាហារ|ញ៉ាំ|\bdinner\b|\blunch\b|\bmeal\b|\bgala\b|\bfeast\b/i],
      ['music', /កម្សាន្ត|តន្ត្រី|រាំ|ច្រៀង|\bmusic\b|\bdance\b|\bband\b|\bparty\b/i],
      ['camera', /ថតរូប|រូបថត|\bphoto/i],
      ['users', /ទទួលភ្ញៀវ|ស្វាគមន៍|ភ្ញៀវ|\bwelcome\b|\breception\b|\bguests?\b|\barrival\b/i],
      ['sparkles', /ជូនពរ|\bwish|\btoast\b|\bcelebrat/i]
    ];
    function progIconKey(p) {
      if (p.icon && P_ICONS[p.icon]) return p.icon;
      const t = (p.title || '') + ' ' + (p.sub || '');
      const r = P_RULES.find(x => x[1].test(t));
      return r ? r[0] : 'sparkles';
    }
    function progCard(p) {
      return `<div class="tli">${p.time ? `<span class="tm">${esc(p.time)}</span>` : '<span></span>'}<b class="tt">${esc(p.title)}</b>${p.sub ? `<span class="ts">${esc(p.sub)}</span>` : ''}<span class="ti"><svg viewBox="0 0 24 24" aria-hidden="true">${P_ICONS[progIconKey(p)]}</svg></span></div>`;
    }
    function khqrSets() {
      const s = weddingSettings, nm = (s.groomName || '') + ' & ' + (s.brideName || '');
      const mk = (cur, sym, img, txt, name, acc) => (img || txt) ? { cur, sym, gen: !img, src: img || qrFromText(txt, true), name: name || s.khqrName || nm, acc: acc || '' } : null;
      return [mk('USD', '$', s.khqrImage, s.khqrText, s.khqrName, s.khqrAcc), mk('KHR', '៛', s.khqrImageKhr, s.khqrTextKhr, s.khqrNameKhr, s.khqrAccKhr)].filter(Boolean);
    }
    function khqrCard(k, i) {
      const top = k.acc ? `<small>${esc(k.name)}</small><b>${esc(k.acc)}</b>` : `<small>Account name</small><b style="font-size:.95rem">${esc(k.name)}</b>`;
      return `<div class="gpane${i ? '' : ' on'}"><div class="kq"><div class="kq-h">KHQR<span>${k.cur}</span></div><div class="kq-i">${top}</div>
        <div class="kq-q"><div class="kq-qw"><img class="qr" src="${esc(k.src)}" alt="KHQR ${k.cur}">${k.gen ? `<i class="kq-c">${k.sym}</i>` : ''}</div></div><div class="kq-f">Scan with ABA, ACLEDA, or any Bakong App</div></div>
        <div class="vb" style="max-width:22rem;margin:1rem auto 0">${k.acc ? `<button type="button" data-copy="${esc(k.acc)}" onclick="copyText(this.dataset.copy, 'បានចម្លងលេខគណនី')">ចម្លងលេខគណនី</button>` : ''}<a download="khqr-${k.cur.toLowerCase()}.png" href="${esc(k.src)}" target="_blank" rel="noopener">រក្សាទុក QR</a></div></div>`;
    }
    // Menu: one dish per line in the settings, "Khmer | English" (the English part is optional).
    function menuHtml(raw) {
      const rows = String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 30).map(l => { const [kh, en] = l.split('|').map(x => x.trim()); return `<li><b>${esc(kh)}</b>${en ? `<small>${esc(en)}</small>` : ''}</li>`; });
      return rows.length ? `<section id="lv-menu" class="rv up"><div class="pc mnu"><h2 class="foil">ម៉ឺនុយពិសាភោជនាហារ</h2><img data-kit="divider" alt=""><ul>${rows.join('')}</ul></div></section>` : '';
    }
    function giftHtml() {
      const kq = khqrSets(); if (!kq.length) return '';
      return `<section id="lv-gift" class="rv up"><h2 class="foil">ចំណងដៃ</h2><img data-kit="divider" alt=""><p class="mu" style="max-width:30rem;margin:0 auto 1.4rem">${GIFT_TXT}</p>
        <div class="pc" style="padding:1.6rem 1rem">${kq.length > 1 ? `<div class="gtabs">${kq.map((k, i) => `<button type="button" class="${i ? '' : 'on'}" onclick="giftTab(${i})">KHQR ${k.cur} (${k.sym})</button>`).join('')}</div>` : ''}${kq.map(khqrCard).join('')}</div></section>`;
    }
    function giftTab(i) {
      document.querySelectorAll('#lv-gift .gtabs button').forEach((b, j) => b.classList.toggle('on', i === j));
      document.querySelectorAll('#lv-gift .gpane').forEach((p, j) => p.classList.toggle('on', i === j));
    }
    const GIFT_TXT = 'វត្តមានរបស់លោកអ្នក គឺជាកាដូដ៏មានតម្លៃបំផុត។ សម្រាប់អ្នកដែលមិនអាចអញ្ជើញមកបាន អាចផ្ញើចំណងដៃតាមរយៈ KHQR។';
    function khTime(d) { let h = d.getHours(); const m = d.getMinutes(), p = h < 12 ? 'ព្រឹក' : h < 16 ? 'រសៀល' : h < 20 ? 'ល្ងាច' : 'យប់'; h = h % 12 || 12; return toKh(h) + ':' + toKh(String(m).padStart(2, '0')) + ' ' + p; }
    function parLines(t) { const a = String(t || '').split(/\s*និង\s*/); return a.length > 1 ? esc(a[0]) + '<br>និង ' + esc(a.slice(1).join(' និង ')) : esc(t || ''); }
    const NAV_ICONS = {
      home: '<path d="M3 11 L12 3 L21 11 M5 10 V20 H19 V10"/>',
      prog: '<path d="M8 6 H20 M8 12 H20 M8 18 H20 M4 6 H4.01 M4 12 H4.01 M4 18 H4.01"/>',
      loc: '<path d="M12 21 C6 14 5 11 5 9 A7 7 0 0 1 19 9 C19 11 18 14 12 21 Z"/><circle cx="12" cy="9" r="2.5"/>',
      gift: '<path d="M4 10 H20 V20 H4 Z M3 7 H21 V10 H3 Z M12 7 V20 M12 7 C9 7 8 3.5 10 3.5 C11.5 3.5 12 5.5 12 7 C12 5.5 12.5 3.5 14 3.5 C16 3.5 15 7 12 7"/>',
      rsvp: '<circle cx="12" cy="12" r="9"/><path d="M8 12 L11 15 L16 9"/>'
    };
    const NAV_ITEMS = [['home', 'ទំព័រដើម', ''], ['prog', 'កម្មវិធី', 'lv-prog-sec'], ['loc', 'ទីតាំង', 'lv-venue'], ['gift', 'ចំណងដៃ', 'lv-gift'], ['rsvp', 'ឆ្លើយតប', 'rsvp-section']];
    function buildLiveNav() {
      const nav = $('lv-nav'); if (!nav) return;
      const items = NAV_ITEMS.filter(it => !it[2] || $(it[2]));
      nav.dataset.sig = items.map(it => it[0]).join();
      nav.innerHTML = items.map(it => `<button type="button" data-t="${it[2]}" onclick="navGo('${it[2]}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${NAV_ICONS[it[0]]}</svg><span>${it[1]}</span></button>`).join('');
      liveNavSpy();
    }
    function navGo(id) {
      const el = id ? $(id) : null;
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); else window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    function liveNavSpy() {
      const nav = $('lv-nav'); if (!nav) return;
      const sig = NAV_ITEMS.filter(it => !it[2] || $(it[2])).map(it => it[0]).join();
      if (nav.dataset.sig !== sig) { buildLiveNav(); return; }
      let cur = '';
      nav.querySelectorAll('button').forEach(b => { const t = b.dataset.t; if (t && $(t) && $(t).getBoundingClientRect().top < window.innerHeight * 0.45) cur = t; });
      nav.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === cur));
      const cue = document.querySelector('.lc-cue'); if (cue) cue.style.opacity = window.scrollY > 30 ? 0 : '';
      const cov = $('live-cover'); document.body.classList.toggle('past-cover', !!cov && cov.getBoundingClientRect().bottom < window.innerHeight * 0.6);
    }
    window.addEventListener('scroll', liveNavSpy, { passive: true });
    function renderLive() {
      const el = $('lv'); if (!el) return;
      const s = weddingSettings, d = new Date(s.countdownAt), ok = !isNaN(d);
      const photos = asList(s.photos).map(safeUrl).filter(Boolean), pic = safeUrl(s.photoCouple), full = safeUrl(s.photoFull);
      const dateTxt = ok ? `ថ្ងៃ${KH_DAY[d.getDay()]}<br>ទី${toKh(d.getDate())} ខែ${KH_MON[d.getMonth()]} ឆ្នាំ${toKh(d.getFullYear())}<br>ម៉ោង ${khTime(d)}` : esc(s.date || '');
      const dateInline = ok ? `ថ្ងៃ${KH_DAY[d.getDay()]} ទី${toKh(d.getDate())} ខែ${KH_MON[d.getMonth()]} ឆ្នាំ${toKh(d.getFullYear())} វេលាម៉ោង ${khTime(d)}` : esc(s.date || '');
      const days = asDays(s.program), mapUrl = mapLink();
      const cards = asList(s.cardPhotos).map(safeUrl).filter(Boolean);
      if (!cards.length && safeUrl(s.cardPhoto)) cards.push(safeUrl(s.cardPhoto));
      const mapImg = safeUrl(s.mapImage);
      const en = n => n ? `<div class="foil lv-en">${esc(titleCase(n))}</div>` : '';
      const dateBlock = ok ? `<div class="dblk"><div><small>ខែ</small><b class="foil">${KH_MON[d.getMonth()]}</b></div><div class="mid"><small>ថ្ងៃ${KH_DAY[d.getDay()]}</small><b class="foil">${toKh(d.getDate())}</b><span>${khTime(d)}</span></div><div><small>ឆ្នាំ</small><b class="foil">${toKh(d.getFullYear())}</b></div></div>` : '';
      $('lv-logo').innerHTML = esc(shortName(s.groomName)) + '<br>&nbsp;&nbsp;&nbsp;' + esc(shortName(s.brideName));
      el.innerHTML = `
      ${(s.groomName || s.brideName || s.groomParents || s.brideParents) ? `<section class="rv up"><div class="pc">
        ${(s.groomParents || s.brideParents) ? `<div class="pc2"><div>${parLines(s.groomParents)}</div><div>${parLines(s.brideParents)}</div></div>` : ""}
        <h2 class="foil">មានកិត្តិយសសូមគោរពអញ្ជើញ</h2>
        <p class="mu" style="font-size:.9rem">${INVITE_TXT}</p>
        <div class="nm2"><div><small>កូនប្រុសនាម</small><h3 class="foil">${esc(s.groomName)}</h3></div><img data-kit="lotus" alt=""><div><small>កូនស្រីនាម</small><h3 class="foil">${esc(s.brideName)}</h3></div></div>
        <hr class="dash">${dateBlock}<p class="mu">ពិសាភោជនាហារប្រព្រឹត្តនៅ ${dateInline}${s.lunarDate ? ' ' + esc(s.lunarDate) : ''}${s.venue ? ' ស្ថិតនៅ' + esc(s.venue) : ''} ដោយមេត្រីភាព។ សូមអរគុណ!</p>
      </div></section>` : ''}
      ${(pic || s.groomName || s.brideName) ? `<section class="rv zm">
        ${pic ? `<div class="frame"><div><img src="${esc(imgUrl(pic))}" data-src="${esc(pic)}" onerror="imgFail(this)" alt=""></div><span class="bf"><img data-kit="butterfly" alt=""></span></div>` : ''}
        ${s.groomName ? `<div style="margin-top:${pic ? '4rem' : '0'}"><div class="mu">កូនកំលោះ</div><h3 class="foil" style="font-size:1.6rem">${esc(s.groomName)}</h3>${en(s.groomNameEn)}<p class="mu">${s.groomParents ? 'កូនប្រុសរបស់<br>' + parLines(s.groomParents) : ''}</p></div>` : ''}
        ${s.brideName ? `<div style="margin-top:1.6rem"><div class="mu">កូនក្រមុំ</div><h3 class="foil" style="font-size:1.6rem">${esc(s.brideName)}</h3>${en(s.brideNameEn)}<p class="mu">${s.brideParents ? 'កូនស្រីរបស់<br>' + parLines(s.brideParents) : ''}</p></div>` : ''}
      </section>` : ''}
      ${cards.length ? `<section class="rv zm"><h2 class="foil">រូបថតអាពាហ៍ពិពាហ៍</h2><div style="display:grid;gap:1rem;max-width:30rem;margin:0 auto">${cards.map((u, i) => `<img src="${esc(imgUrl(u))}" data-src="${esc(u)}" onclick="openViewer(${photos.length + i})" onerror="imgFail(this)" alt="" style="width:100%;border-radius:.8rem;box-shadow:0 8px 24px #0008;cursor:zoom-in">`).join('')}</div></section>` : ''}
      ${ok ? `<section class="rv up cdw"><div class="mq">សិរីមង្គលអាពាហ៍ពិពាហ៍ សិរីមង្គលអាពាហ៍ពិពាហ៍</div><h2 class="foil" style="position:relative">រាប់ថយក្រោយ ឆ្ពោះទៅថ្ងៃមង្គល</h2>
        <div id="lv-cd" style="display:grid"><div><b class="foil">--</b><small>ថ្ងៃ</small></div><div><b class="foil">--</b><small>ម៉ោង</small></div><div><b class="foil">--</b><small>នាទី</small></div><div><b class="foil">--</b><small>វិនាទី</small></div></div>
        <img data-kit="divider" alt=""><p>${dateTxt}</p>${s.lunarDate ? '<p style="opacity:.85;font-size:.9em">' + esc(s.lunarDate) + '</p>' : ''}</section>` : ''}
      ${menuHtml(s.menu)}
      ${days.some(d => d.items.length) ? `<section id="lv-prog-sec" class="rv up"><div class="pc"><h2 class="foil">កម្មវិធីសិរីមង្គលអាពាហ៍ពិពាហ៍</h2>
        ${days.map((dy, i) => `<h3 class="dh">កម្មវិធីទី${toKh(i + 1)}${dy.date ? ' ' + fmtDay(dy.date) : (days.length === 1 && ok ? ' ' + fmtDay(d.toISOString().slice(0, 10)) : '')}</h3><div class="tline">${dy.items.map(progCard).join('')}</div>`).join('')}</div></section>` : ''}
      ${photos.length ? `<section class="rv zm"><h2 class="foil">កម្រងរូបភាព</h2><div class="masonry">${photos.map((u, i) => `<img src="${esc(imgUrl(u))}" data-src="${esc(u)}" loading="lazy" onclick="openViewer(${i})" alt="" onerror="imgFail(this)">`).join('')}</div></section>` : ''}
      ${full ? `<section class="rv zm" style="padding:0"><div class="fbleed"><img src="${esc(imgUrl(full))}" data-src="${esc(full)}" onerror="imgFail(this)" alt=""></div></section>` : ''}
      ${(mapUrl || mapImg) ? `<section id="lv-venue" class="vn rv up"><h2 class="foil" style="font-size:.9rem">ទីកន្លែងប្រារព្ធពិធី</h2>
        <svg width="38" height="56" viewBox="0 0 38 56" fill="none" stroke="var(--f2)" stroke-width="1.5" style="margin:.8rem auto 0;display:block"><path d="M19 54C8 40 2 30 2 19a17 17 0 0 1 34 0c0 11-6 21-17 35z"/><ellipse cx="19" cy="19" rx="3.5" ry="8" fill="var(--f2)"/></svg>
        <h3 class="foil">${esc(s.venue || '')}</h3><p class="mu">${dateInline}</p>
        <div class="pc" style="margin-top:1.6rem;padding:2rem 1rem">${mapImg ? `<img src="${esc(imgUrl(mapImg))}" data-src="${esc(mapImg)}" onclick="openViewer(${photos.length + cards.length})" onerror="imgFail(this)" alt="" style="width:100%;border-radius:.7rem;margin-bottom:1rem;cursor:zoom-in">` : ''}
          <div class="vb">${mapUrl ? `<button type="button" data-copy="${esc(mapUrl)}" onclick="copyText(this.dataset.copy, 'បានចម្លងទីតាំង')">ចម្លងទីតាំង</button><a target="_blank" rel="noopener" href="${esc(mapUrl)}">បើក Google Maps</a>` : ''}<button type="button" onclick="saveToCalendar()">រក្សាទុកក្នុងប្រតិទិន</button></div></div></section>` : ''}
      ${giftHtml()}`;
      galleryPhotos = photos.concat(cards, mapImg ? [mapImg] : []).map(u => imgUrl(u)); fitBar(); buildLiveNav(); setTimeout(buildLiveNav, 600); setTimeout(buildLiveNav, 2000);
      const host = $('public-invitation-container');
      if (host && !$('lt-frame')) host.insertAdjacentHTML('beforeend', '<div id="lt-frame" aria-hidden="true">' + ['tl', 'tr', 'bl', 'br'].map(c => '<img data-kit="corner" class="ltc ' + c + '" alt="">').join('') + '</div>');
      applyKit(); tickLive();
      el.querySelectorAll('.rv').forEach(n => window.__io && window.__io.observe(n));
    }
    function tickLive() {
      if (document.hidden) return;
      const d = parseEventTime(weddingSettings.countdownAt), box = $('lv-cd'); if (!box || isNaN(d)) return;
      const t = Math.max(0, Math.floor((d - Date.now()) / 1000)), v = [Math.floor(t / 86400), Math.floor(t % 86400 / 3600), Math.floor(t % 3600 / 60), t % 60];
      box.querySelectorAll('b').forEach((b, i) => { b.textContent = toKh(String(v[i]).padStart(2, '0')); });
    }
    setInterval(tickLive, 1000);
    let scrollTicking = false;
    window.addEventListener('scroll', () => {
      if (scrollTicking) return; scrollTicking = true;
      requestAnimationFrame(() => {
        scrollTicking = false;
        const b = $('lv-bar'); if (!b) return;
        b.classList.toggle('sc', scrollY > 40);
        const i = document.querySelector('#lv-prog i'); if (!i) return;
        const h = document.documentElement.scrollHeight - innerHeight;
        i.style.top = (h > 0 ? scrollY / h * 100 : 0) + '%';
      });
    }, { passive: true });

    function togglePublicInvitationPreview() {
      if (guestMode) return;
      const admin = $('admin-dashboard-container'), pub = $('public-invitation-container'), fl = $('floating-khqr-btn');
      if (pub.classList.contains('hidden')) {
        envPending = true; document.body.classList.add('live-on');
        admin.classList.add('hidden'); fl?.classList.add('hidden'); pub.classList.remove('hidden');
        const sel = $('public-guest-selector');
        sel.innerHTML = guestsData.map(g => `<option value="${esc(g.token)}">${esc(g.name)} (${esc(g.nickname) || 'N/A'})</option>`).join('');
        if (guestsData.length) { sel.value = guestsData[0].token; switchPublicGuestPreview(guestsData[0].token); }
        else { $('invitation-guest-name-display').textContent = 'មិនទាន់មានភ្ញៀវ'; switchPublicGuestPreview(null); }
        window.scrollTo(0, 0);
      } else {
        document.body.classList.remove('live-on'); stopInvitationMusic(); $('env-screen').style.display = 'none'; if ($('gate-screen')) $('gate-screen').style.display = 'none'; document.body.style.overflow = '';
        pub.classList.add('hidden'); admin.classList.remove('hidden'); fl?.classList.remove('hidden');
      }
      refreshIcons();
    }

    function switchPublicGuestPreview(token) {
      activePublicGuestToken = token;
      const guest = guestsData.find(g => g.token === token);
      if (guest) {
        $('invitation-guest-name-display').textContent = guest.nickname || guest.name;
        const r = document.querySelector(`input[name="rsvp_status"][value="${guest.status === 'មិនបានចូលរួម' ? 'មិនបានចូលរួម' : 'ចូលរួម'}"]`);
        if (r) r.checked = true;
        $('rsvp-wishes').value = guest.wishes || '';
      }
      $('invitation-groom-display').textContent = weddingSettings.groomName || defaultWeddingSettings.groomName;
      $('invitation-bride-display').textContent = weddingSettings.brideName || defaultWeddingSettings.brideName;
      if ($('invitation-date-display')) $('invitation-date-display').textContent = weddingSettings.date || '';
      if ($('invitation-venue-display')) $('invitation-venue-display').textContent = weddingSettings.venue || '';
      renderKhqr();
      renderInvitationExtras();
      renderLiveCover();
      setupReveal(); renderLive(); applyKit();
      fitLive(); setTimeout(fitLive, 500); setTimeout(fitLive, 1800);
      if (envPending) showEnvelope();
    }

    function handlePublicRSVPSubmit(e) {
      e.preventDefault();
      if (activePublicGuestToken === 'pub') { showToast('សូមប្រើតំណផ្ទាល់ខ្លួនដើម្បីឆ្លើយតប', 'error'); return; }
      const guest = guestsData.find(g => g.token === activePublicGuestToken);
      if (!guest) { showToast('រកមិនឃើញភ្ញៀវ', 'error'); return; }
      const status = document.querySelector('input[name="rsvp_status"]:checked')?.value || 'ចូលរួម';
      const wishes = $('rsvp-wishes').value.trim();
      const done = () => { guest.status = status; guest.wishes = wishes; if (!guestMode) renderGuestsTable(); showToast('សូមអរគុណ! ការឆ្លើយតបត្រូវបានផ្ញើរួចរាល់'); };
      if (guestMode) callServer('submitRSVP', [guest.token, status, wishes], res => res && res.success ? done() : showToast('ផ្ញើមិនបានទេ', 'error'));
      else callServer('saveGuestToSheet', [{ ...guest, status, wishes }], done);
    }

    function startCountdownTimer() {
      const pad = n => String(Math.max(0, n)).padStart(2, '0');
      const tick = () => {
        if (document.hidden) return;
        const target = parseEventTime(weddingSettings.countdownAt || defaultWeddingSettings.countdownAt).getTime();
        const diff = isNaN(target) ? 0 : Math.max(0, target - Date.now());
        const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
        set('timer-days', Math.floor(diff / 86400000));
        set('timer-hours', pad(Math.floor(diff % 86400000 / 3600000)));
        set('timer-mins', pad(Math.floor(diff % 3600000 / 60000)));
        set('timer-secs', pad(Math.floor(diff % 60000 / 1000)));
      };
      tick(); setInterval(tick, 1000);
    }

    function exportDataToCSV(type) {
      let headers, rows;
      if (type === 'expenses') {
        headers = ['ឈ្មោះ', 'គ្រោងចំណាយ ($)', 'បានបង់ ($)', 'នៅសល់ ($)', 'កំណត់ចំណាំ'];
        rows = expensesData.map(e => [e.name, e.planned, paidOf(e), Math.max(0, (parseFloat(e.planned) || 0) - paidOf(e)), e.notes]);
      } else if (type === 'gifts') {
        headers = ['ឈ្មោះភ្ញៀវ', 'ឈ្មោះហៅក្រៅ', 'ប្រភេទ', 'រូបិយវត្ថុ', 'ចំនួនទឹកប្រាក់', 'កំណត់ចំណាំ'];
        rows = giftsData.map(g => [g.guestName, g.nickname, g.type, g.currency, g.amount, g.notes]);
      } else {
        headers = ['ឈ្មោះ', 'ឈ្មោះហៅក្រៅ', 'ក្រុម', 'ស្លាក', 'RSVP', 'សារជូនពរ', 'កំណត់ចំណាំ', 'ភាសា'];
        rows = getFilteredGuests().map(g => [g.name, g.nickname, g.group, g.tag, g.status, g.wishes, g.notes, g.lang]);
      }
      if (!rows.length) { showToast('មិនមានទិន្នន័យសម្រាប់ទាញយកទេ', 'error'); return; }
      saveCsv(`${type}_wedding_data.csv`, headers, rows);
    }

    let importItems = [];

    function openImportModal() {
      importItems = [];
      $('import-file').value = ''; $('import-paste').value = '';
      renderImportPreview();
      openModal('modal-import-guests');
    }

    function parseDelimited(text) {
      text = String(text || '').replace(/^\uFEFF/, '');
      const firstLine = text.split(/\r?\n/).find(l => l.trim()) || '';
      const delim = firstLine.includes('\t') ? '\t' : (firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',');
      const rows = []; let row = [], cur = '', inQ = false;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inQ) {
          if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += c;
        } else if (c === '"') inQ = true;
        else if (c === delim) { row.push(cur); cur = ''; }
        else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
        else cur += c;
      }
      if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
      return rows;
    }

    const IMPORT_HEADERS = [
      ['nickname', /nick|ហៅក្រៅ|english|អង់គ្លេស/i], ['group', /group|ក្រុម/i], ['tag', /tag|ស្លាក/i],
      ['notes', /note|ចំណាំ/i], ['status', /rsvp|status|ស្ថានភាព/i], ['wishes', /wish|ជូនពរ/i],
      ['lang', /lang|ភាសា/i], ['name', /name|ឈ្មោះ/i]
    ];

    function processImportRows(rows2d) {
      const rows = rows2d.map(r => r.map(c => String(c == null ? '' : c).trim())).filter(r => r.some(c => c));
      if (!rows.length) { importItems = []; renderImportPreview(); return; }
      let map = null;
      const hdr = {};
      rows[0].forEach((cell, idx) => {
        if (!cell || cell.length > 40) return;
        const f = IMPORT_HEADERS.find(([, re]) => re.test(cell));
        if (f && hdr[f[0]] === undefined) hdr[f[0]] = idx;
      });
      let body = rows;
      if (hdr.name !== undefined) { map = hdr; body = rows.slice(1); }
      else map = { name: 0, nickname: 1, group: 2, tag: 3, notes: 4 };
      const get = (r, k) => (map[k] !== undefined ? (r[map[k]] || '') : '');
      importItems = body.map(r => ({
        name: get(r, 'name'), nickname: get(r, 'nickname'), group: get(r, 'group'), tag: get(r, 'tag'),
        notes: get(r, 'notes'), status: get(r, 'status'), wishes: get(r, 'wishes'), lang: get(r, 'lang')
      })).filter(x => x.name);
      renderImportPreview();
    }

    function matchCategory(list, val) {
      const v = (val || '').trim().toLowerCase(); if (!v) return null;
      return list.find(x => (x.km || '').toLowerCase() === v || (x.en || '').toLowerCase() === v) || null;
    }

    function buildImportPlan() {
      const seen = new Set(guestsData.map(g => `${(g.name || '').toLowerCase()}|${(g.nickname || '').toLowerCase()}`));
      const newGroups = new Map(), newTags = new Map(), guests = [];
      let dup = 0;
      importItems.forEach(it => {
        const key = `${it.name.toLowerCase()}|${it.nickname.toLowerCase()}`;
        if (seen.has(key)) { dup++; return; }
        seen.add(key);
        let group = '', tag = '';
        if (it.group) {
          const m = matchCategory(groupsList, it.group) || newGroups.get(it.group.toLowerCase());
          if (m) group = m.km; else { const ng = { id: newId('gr'), en: it.group, km: it.group, status: 'Active' }; newGroups.set(it.group.toLowerCase(), ng); group = ng.km; }
        }
        if (it.tag) {
          const m = matchCategory(tagsList, it.tag) || newTags.get(it.tag.toLowerCase());
          if (m) tag = m.km; else { const nt = { id: newId('tg'), en: it.tag, km: it.tag, status: 'Active' }; newTags.set(it.tag.toLowerCase(), nt); tag = nt.km; }
        }
        guests.push({
          id: newId('g'), name: it.name, nickname: it.nickname, group, tag,
          status: ['ចូលរួម', 'មិនបានចូលរួម', 'មិនទាន់ឆ្លើយតប'].includes(it.status) ? it.status : 'មិនទាន់ឆ្លើយតប',
          wishes: it.wishes, notes: it.notes, lang: it.lang === 'en' ? 'en' : 'km', token: newToken()
        });
      });
      return { guests, groups: [...newGroups.values()], tags: [...newTags.values()], dup };
    }

    function renderImportPreview() {
      const box = $('import-preview'), btn = $('btn-do-import');
      if (!importItems.length) { box.textContent = 'មិនទាន់មានទិន្នន័យ'; btn.disabled = true; btn.textContent = 'នាំចូល'; return; }
      const plan = buildImportPlan();
      const sample = plan.guests.slice(0, 5).map(g => `<li class="truncate">${esc(g.name)}${g.nickname ? ' · ' + esc(g.nickname) : ''}${g.group ? ' · ' + esc(g.group) : ''}${g.tag ? ' · ' + esc(g.tag) : ''}</li>`).join('');
      box.innerHTML = `
        <div class="text-gray-800 font-semibold mb-1">រកឃើញ ${importItems.length} ជួរ → នាំចូលថ្មី <span class="text-emerald-600">${plan.guests.length}</span> នាក់${plan.dup ? ` · រំលង (ស្ទួន) <span class="text-amber-600">${plan.dup}</span>` : ''}</div>
        ${(plan.groups.length || plan.tags.length) ? `<div class="text-[11px] text-gray-500 mb-1">នឹងបង្កើតថ្មី៖ ${plan.groups.length ? 'ក្រុម ' + plan.groups.map(g => esc(g.km)).join(', ') : ''} ${plan.tags.length ? 'ស្លាក ' + plan.tags.map(g => esc(g.km)).join(', ') : ''}</div>` : ''}
        <ul class="text-[11px] text-gray-500 list-disc pl-4 space-y-0.5">${sample}${plan.guests.length > 5 ? '<li>...</li>' : ''}</ul>`;
      btn.disabled = plan.guests.length === 0;
      btn.textContent = plan.guests.length ? `នាំចូល ${plan.guests.length} នាក់` : 'នាំចូល';
    }

    function handleImportPaste(v) { processImportRows(parseDelimited(v)); }

    function handleImportFile(input) {
      const f = input.files && input.files[0]; if (!f) return;
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      const reader = new FileReader();
      if (ext === 'xlsx' || ext === 'xls') {
        reader.onload = () => {
          loadLib('xlsx').then(X => {
            const wb = X.read(new Uint8Array(reader.result), { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            processImportRows(X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' }));
          }).catch(e => { console.error(e); showToast('អានឯកសារមិនបានទេ។ សូមរក្សាទុកជា .csv ឬ Paste ជំនួស', 'error'); });
        };
        reader.readAsArrayBuffer(f);
      } else {
        reader.onload = () => processImportRows(parseDelimited(String(reader.result)));
        reader.readAsText(f, 'UTF-8');
      }
    }

    function doImportGuests() {
      const plan = buildImportPlan();
      if (!plan.guests.length) return;
      const payload = { guests: plan.guests, groups: plan.groups, tags: plan.tags };
      callServer('importGuests', [payload], () => {
        guestsData.push(...plan.guests);
        groupsList.push(...plan.groups); tagsList.push(...plan.tags);
        refreshCategoryUI('group'); refreshCategoryUI('tag');
        closeModal('modal-import-guests');
        currentGuestPage = 1; renderGuestsTable();
        showToast(`បាននាំចូលភ្ញៀវ ${plan.guests.length} នាក់`);
      });
    }

    function saveCsv(filename, headers, rows) {
      // guest wishes are public input: stop Excel/Sheets from running them as formulas (=, +, -, @)
      const q = v => { let t = String(v == null ? '' : v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
      const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(q).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a'); a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    function downloadImportTemplate() {
      saveCsv('guest_import_template.csv', ['ឈ្មោះ', 'ឈ្មោះហៅក្រៅ', 'ក្រុម', 'ស្លាក', 'កំណត់ចំណាំ'],
        [['សុខ ជា', 'Chea', 'មិត្តភក្តិ', 'VIP', 'តុលេខ ១'], ['ចាន់ ដារា', 'Dara', 'ខាងកូនក្រមុំ', '', '']]);
    }

    let khqrDraftImage = '';
    const qrFromText = (txt, hi) => 'https:\/\/api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(txt) + (hi ? '&ecc=H&margin=6' : '');

    function khqrSrc() {
      const s = weddingSettings;
      if (s.khqrImage) return s.khqrImage;
      return qrFromText(s.khqrText || 'ModernDigitalWeddingKHQR');
    }
    function renderKhqr() {
      const s = weddingSettings, src = khqrSrc();
      ['modal-khqr-img', 'public-khqr-img'].forEach(id => { const el = $(id); if (el) el.src = src; });
      const name = s.khqrName || ((s.groomName || '') + ' & ' + (s.brideName || ''));
      if ($('public-khqr-name')) $('public-khqr-name').textContent = 'គណនី៖ ' + name;
      if ($('khqr-account-name-display')) $('khqr-account-name-display').textContent = 'គណនី៖ ' + name;
    }
    const KQ = {
      usd: { name: 'setting-khqr-name', text: 'setting-khqr-text', url: 'setting-khqr-url', file: 'khqr-file', prev: 'khqr-edit-preview', acc: 'setting-khqr-acc', k: ['khqrName', 'khqrText', 'khqrImage', 'khqrAcc'] },
      khr: { name: 'setting-khqr-name-khr', text: 'setting-khqr-text-khr', url: 'setting-khqr-url-khr', file: 'khqr-file-khr', prev: 'khqr-edit-preview-khr', acc: 'setting-khqr-acc-khr', k: ['khqrNameKhr', 'khqrTextKhr', 'khqrImageKhr', 'khqrAccKhr'] }
    };
    let khqrDraftImageKhr = '';
    const kqCur = c => c === 'khr' ? 'khr' : 'usd';
    const kqImg = c => kqCur(c) === 'khr' ? khqrDraftImageKhr : khqrDraftImage;
    const kqSet = (c, v) => { if (kqCur(c) === 'khr') khqrDraftImageKhr = v; else khqrDraftImage = v; };
    function loadKhqrForm() {
      const s = weddingSettings;
      ['usd', 'khr'].forEach(c => {
        const m = KQ[c]; if (!$(m.name)) return;
        $(m.name).value = s[m.k[0]] || ''; $(m.text).value = s[m.k[1]] || ''; $(m.acc).value = s[m.k[3]] || '';
        const im = s[m.k[2]] || ''; kqSet(c, im); $(m.url).value = im.startsWith('data:') ? '' : im; updateKhqrEditPreview(c);
      });
    }
    function updateKhqrEditPreview(c) {
      c = kqCur(c); const m = KQ[c], el = $(m.prev); if (!el) return;
      const txt = ($(m.text)?.value || '').trim();
      el.src = kqImg(c) || qrFromText(txt || 'ModernDigitalWeddingKHQR');
    }
    function onKhqrUrlInput(v, c) { kqSet(c, v.trim()); updateKhqrEditPreview(c); }
    function removeKhqrImage(c) {
      c = kqCur(c); kqSet(c, ''); $(KQ[c].url).value = ''; $(KQ[c].file).value = '';
      updateKhqrEditPreview(c);
    }
    function handleKhqrFile(input, c) {
      c = kqCur(c);
      const f = input.files && input.files[0]; if (!f) return;
      if (!/^image\x2F/.test(f.type)) { showToast('សូមជ្រើសរើសឯកសាររូបភាព', 'error'); return; }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let url = '';
          for (const max of [400, 320, 260, 200]) {
            const k = Math.min(1, max / Math.max(img.width, img.height));
            const cv = document.createElement('canvas');
            cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
            const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height);
            url = cv.toDataURL('image/png');
            if (url.length > 45000) url = cv.toDataURL('image/jpeg', 0.85);
            if (url.length <= 45000) break;
          }
          if (url.length > 45000) { showToast('រូបធំពេក។ សូមប្រើ Link រូប (Image URL) ឬកូដ KHQR ជំនួស', 'error'); return; }
          kqSet(c, url); $(KQ[c].url).value = ''; updateKhqrEditPreview(c);
        };
        img.onerror = () => showToast('អានរូបភាពមិនបានទេ', 'error');
        img.src = reader.result;
      };
      reader.readAsDataURL(f);
    }
    function khqrFields() {
      const o = {};
      ['usd', 'khr'].forEach(c => { const m = KQ[c]; if (!$(m.name)) return;
        o[m.k[0]] = $(m.name).value.trim(); o[m.k[1]] = $(m.text).value.trim(); o[m.k[2]] = kqImg(c); o[m.k[3]] = $(m.acc).value.trim(); });
      return o;
    }
    function goEditKhqr() {
      closeModal('modal-khqr-preview');
      switchMainTab('invitation');
      $('khqr-settings-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  
