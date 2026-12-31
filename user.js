// True Spectral — signed-in user page: upload a recording, check the status of
// uploaded files, and edit the customer profile.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const A = window.TSAuth;
  const MAX = 300 * 1024 * 1024;
  let uploads = [];
  let polling = null;

  const el = {
    page: $('#user'), list: $('#userUploads'), empty: $('#userEmpty'),
    file: $('#userFile'), drop: $('#userDrop'), fileMeta: $('#userFileMeta'),
    start: $('#userUploadBtn'), msg: $('#userMsg'), err: $('#userError'),
    name: $('#userName'), company: $('#userCompany'), email: $('#userEmail'),
    phone: $('#userPhone'), saveProfile: $('#userSaveProfile'), saveMsg: $('#userProfileMsg'),
    refresh: $('#userRefresh'), who: $('#userWho'), agree: $('#userNonEvidence'), job: $('#userJobType')
  };

  function showError(m) { el.err.hidden = !m; el.err.textContent = m || ''; }
  function showMsg(m) { el.msg.hidden = !m; el.msg.textContent = m || ''; }

  function renderProfile() {
    const u = A.getUser();
    if (!u) return;
    el.who.textContent = (u.name || u.email || u.phone || '') ;
    el.email.textContent = u.email || '—';
    el.phone.textContent = u.phone || '—';
    el.name.value = u.name || '';
    el.company.value = u.company || '';
  }

  const STAGE = { queued: 'Queued', analyzing: 'Analysing audio', listening: 'Agent listening',
    looking: 'Agent reading spectrogram', planning: 'Writing repair plan', processing: 'Spectral repair processing',
    done: 'Working copy ready', failed: 'Failed' };

  function renderList() {
    el.list.innerHTML = '';
    el.empty.hidden = uploads.length > 0;
    uploads.forEach(u => {
      const li = document.createElement('li'); li.className = 'upload-row';
      const label = STAGE[u.stage] || STAGE[u.status] || '—';
      const when = u.created_at ? new Date(u.created_at * 1000).toLocaleString() : '';
      const main = document.createElement('div'); main.className = 'upload-main';
      const name = document.createElement('strong'); name.textContent = u.filename || '(no name)';
      const meta = document.createElement('span'); meta.className = 'upload-meta';
      meta.textContent = `${u.case_id} · ${(u.size_bytes / 1048576).toFixed(2)} MB · ${when}`;
      main.append(name, meta);
      const status = document.createElement('span');
      status.className = 'upload-status' + (u.status === 'done' ? ' is-done' : u.status === 'failed' ? ' is-failed' : '');
      status.textContent = label;
      li.append(main, status);
      if (u.status === 'done' && u.sha256 && (u.sha256.original || u.sha256.working_copy)) {
        const hashes = document.createElement('div'); hashes.className = 'upload-hashes';
        if (u.sha256.original) { const a = document.createElement('span'); a.textContent = 'source ' + u.sha256.original.slice(0, 16) + '…'; a.title = 'SHA-256 of the original: ' + u.sha256.original; hashes.appendChild(a); }
        if (u.sha256.working_copy) { const b = document.createElement('span'); b.textContent = 'copy ' + u.sha256.working_copy.slice(0, 16) + '…'; b.title = 'SHA-256 of the working copy: ' + u.sha256.working_copy; hashes.appendChild(b); }
        li.appendChild(hashes);
      }
      if (u.status === 'done' && A.mountCaseFiles) A.mountCaseFiles(li, u.case_id);
      else if (u.status !== 'failed') {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'upload-check';
        b.textContent = 'Check status';
        b.onclick = () => refreshOne(u.case_id);
        li.appendChild(b);
      }
      el.list.appendChild(li);
    });
  }

  async function loadUploads() {
    if (!A.getUser()) return;
    try {
      const r = await A.api('/api/auth/uploads');
      uploads = r.uploads || [];
      renderList();
    } catch (e) { showError(e.message); }
  }

  async function refreshOne(caseId) {
    try {
      const job = await A.api('/api/auth/upload-status/' + encodeURIComponent(caseId));
      const u = uploads.find(x => x.case_id === caseId);
      if (u) { u.status = job.status; u.stage = job.stage; }
      renderList();
    } catch (e) { showError(e.message); }
  }

  function startPolling() {
    clearInterval(polling);
    if (!uploads.some(u => u.status !== 'done' && u.status !== 'failed')) return;
    polling = setInterval(loadUploads, 5000);
  }

  // ---- upload
  let file = null;
  function syncLock() {
    const signed = !!A.getUser();
    el.page.classList.toggle('is-locked', !signed);
    ['#userUploadCard', '#userFilesCard', '#userProfileCard'].forEach(sel => {
      const node = document.querySelector(sel);
      if (node) node.inert = !signed;
    });
    const banner = document.getElementById('userSignInNote');
    if (banner) banner.hidden = signed;
  }
  function canStart() { return !!file && !!(el.agree && el.agree.checked); }
  function setFile(f) {
    file = f || null;
    el.fileMeta.hidden = !file;
    if (file) el.fileMeta.textContent = `${file.name} · ${(file.size / 1048576).toFixed(2)} MB`;
    el.start.disabled = !canStart();
  }
  function durationOf(f) {
    return new Promise((resolve, reject) => {
      const a = document.createElement('audio'), url = URL.createObjectURL(f);
      const fail = () => { clearTimeout(timer); URL.revokeObjectURL(url); reject(new Error('Cannot read this recording. Use WAV, MP3, M4A, FLAC or OGG.')); };
      const timer = setTimeout(fail, 12000);
      a.preload = 'metadata';
      a.onloadedmetadata = () => {
        const n = a.duration; clearTimeout(timer); URL.revokeObjectURL(url);
        if (!Number.isFinite(n) || n <= 0) fail(); else resolve(n);
      };
      a.onerror = fail; a.src = url;
    });
  }
  if (el.agree) el.agree.onchange = () => { el.start.disabled = !canStart(); };
  el.file.onchange = () => setFile(el.file.files[0]);
  if (el.drop) {
    el.drop.ondragover = e => { e.preventDefault(); el.drop.classList.add('is-dragging'); };
    el.drop.ondragleave = () => el.drop.classList.remove('is-dragging');
    el.drop.ondrop = e => { e.preventDefault(); el.drop.classList.remove('is-dragging'); setFile(e.dataTransfer.files[0]); };
  }

  el.start.onclick = async () => {
    if (!file) { showError('Choose a recording first.'); el.file.focus(); return; }
    if (!el.agree || !el.agree.checked) { showError('Confirm this is a working copy, not evidence.'); return; }
    if (file.size > MAX) { showError('That file is over the 300 MB upload limit. Compress it, or use the free 30-second blind test — email info@truecite.com.au for larger work.'); return; }
    if (!A.requireUser(() => el.start.click(), 'Sign in to upload your recording.')) return;
    const jobType = el.job ? el.job.value : 'blind';
    const rateLabel = jobType === 'blind' ? 'Free 30-second blind test (A$0)' : jobType === 'complex' ? 'Complex spectral rescue (From A$300)' : 'Standard working copy (From A$180)';
    if (!window.confirm('Start processing?\n\nSelected: ' + rateLabel + '\nFile: ' + file.name + '\n\nRepair starts immediately on upload. No payment is taken on this page.')) return;
    showError(''); showMsg('Checking duration…');
    el.start.disabled = true;
    let payload = file, secs = 0;
    try {
      secs = await durationOf(file);
      if (secs > 3600) { showError('Over 60 minutes. Email info@truecite.com.au for longer or batch files, or split into parts of up to one hour.'); showMsg(''); el.start.disabled = !canStart(); return; }
      if (jobType === 'blind' && secs > 30) { showMsg('Preparing the first 30 seconds…'); payload = await window.TSClip(file, 30); }
      showMsg('Uploading…');
    } catch (e) { showError(e.message); showMsg(''); el.start.disabled = !canStart(); return; }
    const fd = new FormData();
    fd.append('file', payload);
    fd.append('notes', 'Uploaded from the account page');
    fd.append('client_type', '');
    fd.append('job_type', jobType);
    try {
      const res = await fetch((window.TS_API || 'https://omb.x-connect.ai/spectral-api') + '/api/cases', {
        method: 'POST', body: fd, headers: A.authHeaders()
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || ('Upload failed (' + res.status + ')'));
      showMsg(`Uploaded ${j.id} — ${jobType === 'blind' ? 'free blind test' : 'repair'} queued.`);
      setFile(null); el.file.value = '';
      await loadUploads(); startPolling();
    } catch (e) { showError(e.message); showMsg(''); }
    finally { el.start.disabled = !canStart(); }
  };

  el.saveProfile.onclick = async () => {
    if (!A.requireUser(() => el.saveProfile.click(), 'Sign in to save your profile.')) return;
    el.saveMsg.hidden = true;
    try {
      await A.api('/api/auth/profile', { method: 'PUT', body: JSON.stringify({
        name: el.name.value.trim(), company: el.company.value.trim()
      }) });
      el.saveMsg.hidden = false; el.saveMsg.textContent = 'Profile saved.';
    } catch (e) { showError(e.message); }
  };

  el.refresh.onclick = () => { loadUploads(); };

  document.addEventListener('ts:auth', e => {
    const signed = !!e.detail.user;
    syncLock();
    if (signed) { renderProfile(); loadUploads().then(startPolling); }
    else { uploads = []; renderList(); clearInterval(polling); }
  });
  document.addEventListener('ts:profile', renderProfile);

  // open the account page from the top bar
  syncLock();
  window.TSUser = { loadUploads, renderProfile, syncLock };
})();
