// True Spectral — registration gate: email / SMS one-time code sign-in.
// Works against the spectral-api backend (/api/auth/*).
(() => {
  'use strict';
  const API = window.TS_API || 'https://omb.x-connect.ai/spectral-api';
  const TOKEN_KEY = 'trueSpectral.session';
  const $ = (s, r = document) => r.querySelector(s);
  const els = {
    gate: $('#gateModal'), gateTitle: $('#gateTitle'), gateSub: $('#gateSub'),
    tabs: $('#gateTabs'), target: $('#gateTarget'), sendBtn: $('#gateSend'),
    codeRow: $('#gateCodeRow'), code: $('#gateCode'), verifyBtn: $('#gateVerify'),
    err: $('#gateError'), ok: $('#gateHint'), close: $('#gateClose'),
    name: $('#gateName'), company: $('#gateCompany'),
    accountBtn: $('#accountBtn'), accountMenu: $('#accountMenu'),
    accountWho: $('#accountWho'), signOut: $('#accountSignOut'), userPage: $('#user'),
    accountOpenPage: $('#accountOpenPage')
  };

  let channel = 'email';
  let stage = 'request';   // request | verify | profile
  let pendingTarget = '';
  let me = null;
  let gateReturnFocus = null;
  const gateInertBackup = new Map();

  const token = () => localStorage.getItem(TOKEN_KEY) || '';
  const authHeaders = () => token() ? { Authorization: 'Bearer ' + token() } : {};

  async function api(path, opts = {}) {
    const res = await fetch(API + path, {
      ...opts,
      headers: { 'content-type': 'application/json', ...(opts.headers || {}), ...authHeaders() }
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || ('Request failed (' + res.status + ')'));
    return body;
  }

  function showError(msg) { els.err.hidden = !msg; els.err.textContent = msg || ''; }
  function showHint(msg) { els.ok.hidden = !msg; els.ok.textContent = msg || ''; }

  function closeAccountMenu() {
    els.accountMenu.hidden = true;
    els.accountBtn.setAttribute('aria-expanded', 'false');
  }
  function toggleAccountMenu() {
    const open = els.accountMenu.hidden;
    els.accountMenu.hidden = !open;
    els.accountBtn.setAttribute('aria-expanded', String(open));
  }

  function setChannel(c) {
    channel = c;
    els.tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.channel === c)));
    els.target.type = c === 'email' ? 'email' : 'tel';
    els.target.placeholder = c === 'email' ? 'name@example.com' : '+61 4xx xxx xxx';
    els.target.setAttribute('aria-label', c === 'email' ? 'Email address' : 'Mobile number');
    showError(''); showHint('');
  }

  function openGate(reason) {
    const wasOpen = !els.gate.hidden;
    if (!wasOpen) {
      gateReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      ['#topbar', '#main', 'footer.footer'].forEach(sel => {
        const el = document.querySelector(sel);
        if (el && !gateInertBackup.has(el)) gateInertBackup.set(el, el.inert);
      });
      gateInertBackup.forEach((_, el) => { el.inert = true; });
    }
    els.gate.hidden = false;
    els.gate.classList.add('is-open');
    document.body.classList.add('gate-open');
    if (reason) els.gateSub.textContent = reason.includes('API or MCP') ? reason : reason + ' After you sign in, you can connect the API or MCP.';
    showError(''); showHint('');
    const first = stage === 'request' ? els.target : stage === 'verify' ? els.code : stage === 'profile' ? els.name : null;
    (first && !first.hidden ? first : els.close).focus();
  }

  function closeGate() {
    if (els.gate.hidden) return;
    els.gate.hidden = true;
    els.gate.classList.remove('is-open');
    gateInertBackup.forEach((value, el) => { el.inert = value; });
    gateInertBackup.clear();
    document.body.classList.remove('gate-open');
    if (gateReturnFocus?.isConnected && !gateReturnFocus.closest('[inert]')) gateReturnFocus.focus();
    gateReturnFocus = null;
  }

  function gateFocusable() {
    return [...els.gate.querySelectorAll('button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])')]
      .filter(el => !el.closest('[hidden]'));
  }

  document.addEventListener('keydown', e => {
    if (els.gate.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeGate(); return; }
    if (e.key !== 'Tab') return;
    const items = gateFocusable();
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1], active = document.activeElement;
    if (!items.includes(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
    if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  });

  function renderGateStage() {
    els.gateTitle.textContent = stage === 'request' ? 'Create your account or sign in'
      : stage === 'verify' ? 'Enter the 6-digit code' : 'Finish your customer profile';
    els.tabs.hidden = stage !== 'request';
    els.target.hidden = stage !== 'request';
    els.sendBtn.hidden = stage !== 'request';
    els.codeRow.hidden = stage !== 'verify';
    els.verifyBtn.hidden = stage !== 'verify';
    $('#gateProfileRow').hidden = stage !== 'profile';
    $('#gateProfileBtn').hidden = stage !== 'profile';
    document.querySelector('#gateProfileSkip').hidden = stage !== 'profile';
    els.gateSub.textContent = stage === 'verify'
      ? `We sent a code to ${pendingTarget}.`
      : stage === 'profile' ? 'Optional — helps our studio match your case to your team.'
      : 'Use your email or mobile number — we\'ll send a 6-digit verification code. After you sign in, you can connect the API or MCP.';
  }

  async function sendCode() {
    const target = els.target.value.trim();
    if (!target) { showError(channel === 'email' ? 'Enter your email address.' : 'Enter your mobile number.'); return; }
    showError(''); showHint('Sending the code…');
    els.sendBtn.disabled = true;
    try {
      const r = await api('/api/auth/request-code', {
        method: 'POST', body: JSON.stringify({ channel, target })
      });
      pendingTarget = r.target || target;
      stage = 'verify';
      renderGateStage();
      els.code.value = '';
      els.code.focus();
      showHint(r.dev_code ? `Development mode: your code is ${r.dev_code}` : 'Code sent. Check your messages.');
      if (r.dev_code) els.code.value = r.dev_code;
    } catch (e) {
      showError(e.message);
    } finally {
      els.sendBtn.disabled = false;
    }
  }

  async function verifyCode() {
    const code = els.code.value.trim();
    if (code.length < 6) { showError('Enter the 6-digit code.'); return; }
    els.verifyBtn.disabled = true;
    try {
      const r = await api('/api/auth/verify', {
        method: 'POST', body: JSON.stringify({ channel, target: pendingTarget, code })
      });
      localStorage.setItem(TOKEN_KEY, r.token);
      me = r.user;
      applySignedIn();
      showError('');
      stage = 'profile';
      renderGateStage();
      $('#gateProfileBtn').focus();
      showHint('');
    } catch (e) {
      showError(e.message);
    } finally {
      els.verifyBtn.disabled = false;
    }
  }

  async function saveProfile() {
    const name = els.name.value.trim(), company = els.company.value.trim();
    try {
      const r = await api('/api/auth/profile', {
        method: 'PUT', body: JSON.stringify({ name, company })
      });
      me = r.user; applySignedIn(); closeGate();
      if (!$('#user').hidden) document.dispatchEvent(new CustomEvent('ts:profile'));
    } catch (e) { showError(e.message); }
  }

  function applySignedIn() {
    const signedIn = !!me;
    els.accountBtn.textContent = signedIn ? (me.name || (me.email || me.phone || 'Account')) : 'Sign in';
    els.accountBtn.classList.toggle('is-signed-in', signedIn);
    els.accountWho.textContent = signedIn ? (me.email || me.phone) : '';
    els.accountWho.hidden = !signedIn;
    els.signOut.hidden = !signedIn;
    if (!signedIn) closeAccountMenu();
    document.dispatchEvent(new CustomEvent('ts:auth', { detail: { user: me } }));
  }

  async function refreshMe() {
    if (!token()) { me = null; applySignedIn(); return; }
    try { me = (await api('/api/auth/me')).user; } catch { me = null; localStorage.removeItem(TOKEN_KEY); }
    applySignedIn();
  }

  // ---- events
  els.tabs.querySelectorAll('button').forEach(b => b.onclick = () => setChannel(b.dataset.channel));
  els.sendBtn.onclick = sendCode;
  els.verifyBtn.onclick = verifyCode;
  $('#gateProfileBtn').onclick = saveProfile;
  $('#gateProfileSkip').onclick = () => { closeGate(); };
  els.close.onclick = closeGate;
  els.code.addEventListener('input', () => { els.code.value = els.code.value.replace(/\D/g, '').slice(0, 6); });
  els.code.addEventListener('keydown', e => { if (e.key === 'Enter') verifyCode(); });
  els.target.addEventListener('keydown', e => { if (e.key === 'Enter') sendCode(); });
  els.accountBtn.onclick = () => {
    if (me) { toggleAccountMenu(); }
    else { closeAccountMenu(); stage = 'request'; renderGateStage(); openGate(); }
  };
  els.accountOpenPage.onclick = () => { closeAccountMenu(); };
  document.addEventListener('click', e => {
    if (els.accountMenu.hidden) return;
    if (els.accountMenu.contains(e.target) || els.accountBtn.contains(e.target)) return;
    closeAccountMenu();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !els.accountMenu.hidden) closeAccountMenu();
  });
  els.signOut.onclick = async () => {
    try { await api('/api/auth/sign-out', { method: 'POST' }); } catch {}
    localStorage.removeItem(TOKEN_KEY); me = null; applySignedIn(); closeAccountMenu();
    location.hash = 'user';
  };
  document.querySelectorAll('[data-open-gate]').forEach(el => el.onclick = e => {
    e.preventDefault(); stage = 'request'; renderGateStage(); openGate();
  });

  // ---- exports for other modules
  window.TSAuth = {
    api, token, authHeaders, openGate, closeGate,
    getUser: () => me,
    requireUser: () => { if (!me) { stage = 'request'; renderGateStage(); openGate('Sign in to upload a recording.'); return false; } return true; },
  };

  setChannel('email'); renderGateStage(); refreshMe();
  document.addEventListener('ts:open-gate', e => { stage = 'request'; renderGateStage(); openGate(e.detail?.reason); });
})();
