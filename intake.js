// True Spectral intake: uploads the recording to the backend pipeline
// (orchestrator agent -> listening/vision models -> RX 12) and shows live progress.
(() => {
  const API = (window.TS_API || 'https://omb.x-connect.ai/spectral-api');
  const $ = s => document.querySelector(s), form = $('#intakeForm'), input = $('#audioFile'), drop = $('#dropzone'), msg = $('#fileError'), meta = $('#fileMeta'), job = $('#jobType'), submit = $('#submitButton'), receipt = $('#receipt');
  let file, version = 0, seconds = 0, pollTimer = null, currentCase = null;
  const MAX_UPLOAD = 300 * 1024 * 1024;

  function clear() {
    version++; clearTimeout(pollTimer); pollTimer = null; currentCase = null;
    receipt.hidden = true; submit.disabled = false;
    $('#jobLog').innerHTML = ''; $('#jobPlan').hidden = true; $('#planSteps').innerHTML = ''; $('#planSummary').textContent = '';
    $('#jobResults').hidden = true; $('#jobResults').innerHTML = ''; const je = $('#jobError'); je.hidden = true; je.textContent = '';
    $('#caseId').textContent = ''; $('#caseStatus').textContent = ''; $('#caseStage').textContent = ''; $('#receiptMessage').textContent = '';
  }
  function error(text) { msg.hidden = !text; msg.textContent = text; input.setCustomValidity(text); drop.classList.toggle('is-invalid', !!text) }
  function describe() { if (!file) return; meta.hidden = false; meta.textContent = `${seconds.toFixed(1)} s · ${(file.size / 1048576).toFixed(2)} MB` + (job.value === 'blind' && seconds > 30 ? ' · Blind test: first 30 seconds used' : '') + (seconds > 1800 ? ' · This recording is longer than 30 minutes, so it will be split into 30-minute segments. A recording of about an hour is too long to write up as one complete report, so each segment is repaired separately and then joined.' : '') }
  function duration(f) {
    return new Promise((resolve, reject) => {
      const a = document.createElement('audio'), url = URL.createObjectURL(f); a.preload = 'metadata';
      const done = () => { clearTimeout(timeout); URL.revokeObjectURL(url); a.onloadedmetadata = a.onerror = null; a.removeAttribute('src') };
      const fail = () => { done(); reject(new Error('Cannot read this recording. Try a supported PCM WAV file.')) };
      const timeout = setTimeout(fail, 12000);
      a.onloadedmetadata = () => { const n = a.duration; if (!Number.isFinite(n) || n <= 0) return fail(); done(); resolve(n) }; a.onerror = fail; a.src = url;
    })
  }
  const ready = () => !!file && !!form.querySelector('#clientType').value && form.querySelector('#nonEvidence').checked;
  async function choose(list) {
    clear(); checkboxLock(); const v = version, f = list?.[0]; file = null; meta.hidden = true; error(''); $('#dropTitle').textContent = 'Choose a source recording';
    if (!f) return;
    if (list.length !== 1 || !f.size || !(/\.(wav|mp3|flac|m4a|ogg)$/i.test(f.name))) return error('Select one non-empty WAV, MP3, M4A, FLAC or OGG file.');
    if (f.size > MAX_UPLOAD) return error('Over 300 MB. Select a shorter recording.');
    submit.disabled = true; $('#dropTitle').textContent = 'Checking duration…';
    try { const n = await duration(f); if (v !== version) return; if (n > 3600) throw Error('Over 60 minutes. Please split the recording into parts of up to one hour and upload again.'); file = f; seconds = n; $('#dropTitle').textContent = f.name; describe() }
    catch (e) { if (v === version) { $('#dropTitle').textContent = 'Choose another recording'; error(e.message) } }
    finally { if (v === version) submit.disabled = !ready() }
  }
  function checkboxLock() { input.required = false; input.setAttribute('aria-required', 'true') }
  checkboxLock();
  input.onchange = () => choose(input.files);
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('is-dragging') }; drop.ondragleave = () => drop.classList.remove('is-dragging'); drop.ondrop = e => { e.preventDefault(); drop.ondragleave(); input.value = ''; choose(e.dataTransfer.files) };
  form.oninput = e => { if (e.target !== input) { if (!currentCase) { const keepFile = file, keepSeconds = seconds; clear(); file = keepFile; seconds = keepSeconds; } describe(); submit.disabled = !ready() || !!currentCase } };
  const invalidateOnChange = () => {
    if (!currentCase) return;
    const keepFile = file, keepSeconds = seconds;
    clear(); file = keepFile; seconds = keepSeconds; describe(); submit.disabled = !ready();
  };
  ['#jobType', '#notes', '#clientType'].forEach(sel => form.querySelector(sel).addEventListener('change', invalidateOnChange));
  form.onreset = () => { input.value = ''; choose(null); submit.disabled = true; form.querySelectorAll('select').forEach(q => q.selectedIndex = 0); form.querySelector('#nonEvidence').checked = false; form.querySelector('#notes').value = ''; $('#dropTitle').textContent = 'Choose a source recording'; $('#fileHelp').textContent = 'or drop one WAV, MP3, M4A or FLAC here · 60 min max'; input.focus() };
  document.querySelectorAll('[data-job]').forEach(el => el.onclick = () => { if (el.tagName === 'BUTTON' && !currentCase) { clear(); file = null; } job.value = el.dataset.job; describe(); if (el.tagName === 'BUTTON') location.hash = 'intake' });

  const STAGE_LABEL = { queued: 'Queued', analyzing: 'Analysing audio', listening: 'Agent listening', looking: 'Agent reading spectrogram', planning: 'Writing repair plan', processing: 'RX 12 processing', done: 'Working copy ready', failed: 'Failed' };
  function addLog(l) {
    const li = document.createElement('li'); li.className = 'job-log-item job-log-' + l.stage;
    const t = document.createElement('span'); t.className = 'job-log-t'; t.textContent = (l.stage || '').toUpperCase();
    const m = document.createElement('span'); m.className = 'job-log-m'; m.textContent = l.message || '';
    li.append(t, m);
    const log = $('#jobLog'); log.appendChild(li);
    while (log.children.length > 14) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
  }
  function renderPlan(plan) {
    if (!plan) return;
    $('#jobPlan').hidden = false; $('#planSummary').textContent = plan.summary || '';
    const ol = $('#planSteps'); ol.innerHTML = '';
    (plan.steps || []).forEach(s => {
      const li = document.createElement('li');
      const b = document.createElement('strong'); b.textContent = s.plugin;
      const p = document.createElement('code'); p.textContent = JSON.stringify(s.params || {});
      const r = document.createElement('span'); r.textContent = s.reason || '';
      li.append(b, ' ', p, ' ', r); ol.appendChild(li);
    });
  }
  function fileLink(href, label) { const a = document.createElement('a'); a.href = href; a.textContent = label; a.className = 'text-link job-link'; a.target = '_blank'; a.rel = 'noopener'; return a }
  function pct(v) { return v == null ? '—' : (v > 0 ? '+' : '') + v + ' dB' }
  function renderResults(j) {
    const r = j.result, box = $('#jobResults'); box.hidden = false; box.innerHTML = '';
    const h = document.createElement('h4'); h.textContent = 'Working copy ready'; box.appendChild(h);
    const sum = document.createElement('p'); sum.textContent = (r.report && r.report.summary) || ''; box.appendChild(sum);
    const ul = document.createElement('ul'); ul.className = 'job-findings';
    ((r.report && r.report.findings) || []).forEach(f => { const li = document.createElement('li'); li.textContent = f; ul.appendChild(li) });
    box.appendChild(ul);
    // Note: result file URLs rely on backend auth policy for /files/.
    const base = `${API}/api/cases/${j.id}/files/`;
    const audio = document.createElement('div'); audio.className = 'job-audio';
    const lab = document.createElement('span'); lab.textContent = 'Repaired working copy'; audio.appendChild(lab);
    const au = document.createElement('audio'); au.controls = true; au.preload = 'none'; au.src = base + 'result.mp3'; audio.appendChild(au);
    box.appendChild(audio);
    const abw = document.createElement('div'); abw.className = 'job-audio';
    const lab2 = document.createElement('span'); lab2.textContent = 'A/B · 12 s original then repaired (' + (r.ab_window_s || []).join('–') + ' s)'; abw.appendChild(lab2);
    const au2 = document.createElement('audio'); au2.controls = true; au2.preload = 'none'; au2.src = base + 'ab.mp3'; abw.appendChild(au2);
    box.appendChild(abw);
    const links = document.createElement('div'); links.className = 'job-links';
    links.append(fileLink(base + 'result.mp3', 'Download result.mp3 ↗'), fileLink(base + 'ab.mp3', 'Download A/B clip ↗'), fileLink(base + 'spectrogram-overview.png', 'Spectrogram before ↗'), fileLink(base + 'spectrogram-after.png', 'Spectrogram after ↗'), fileLink(base + 'report.md', 'Read report.md ↗'));
    box.appendChild(links);
    const est = r.estimate;
    if (est) { const ep = document.createElement('p'); ep.className = 'job-estimate'; ep.textContent = 'Price estimate: ' + (est.label || '') + (est.reason ? ' — ' + est.reason : ''); box.appendChild(ep); }
    if (r.chunks && r.chunks.length) { const cp = document.createElement('p'); cp.textContent = 'Split into ' + r.chunks.length + ' segments of up to 30 minutes, repaired separately, then merged. A recording of about an hour is too long to write up as one complete report, so it is handled in 30-minute segments.'; box.appendChild(cp); }
    const note = document.createElement('p'); note.className = 'job-caution'; note.textContent = 'Working copy only — not for evidentiary or authentication purposes. Files are kept 7 days.';
    box.appendChild(note);
  }
  async function poll(id, v, attempt = 0) {
    if (v !== version) return;
    const stop = text => {
      clearTimeout(pollTimer); pollTimer = null; currentCase = null; submit.disabled = !ready();
      const je = $('#jobError'); je.hidden = false; je.textContent = text;
    };
    const retry = () => {
      if (v !== version) return;
      if (attempt + 1 >= 5) { stop('Could not reach the pipeline.'); return; }
      pollTimer = setTimeout(() => poll(id, v, attempt + 1), 4000 * Math.pow(2, attempt));
    };
    try {
      const A = window.TSAuth;
      const headers = A ? A.authHeaders() : {};
      const res = await fetch(`${API}/api/cases/${id}`, Object.keys(headers).length ? { headers } : undefined);
      if (v !== version) return;
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        const body = await res.json().catch(() => ({}));
        stop(body.error || `Case unavailable (HTTP ${res.status})`);
        return;
      }
      if (res.status === 429 || res.status >= 500) { retry(); return; }
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Case unavailable');
      const j = await res.json();
      $('#caseStatus').textContent = STAGE_LABEL[j.status] || j.status; $('#caseStage').textContent = STAGE_LABEL[j.stage] || j.stage || '—';
      $('#jobLog').innerHTML = ''; (j.log || []).slice(-12).forEach(addLog);
      const planLog = (j.log || []).slice().reverse().find(l => l.stage === 'planning' && l.data && l.data.plan); if (planLog) renderPlan(planLog.data.plan);
      if (j.status === 'done') { $('#receiptStep').textContent = 'Automated working copy · complete'; $('#receiptTitle').textContent = 'Working copy ready.'; $('#receiptMessage').textContent = 'The orchestrator agent listened, read the spectrogram and applied the RX 12 plan. Review the diagnosis and warnings below before use.'; renderResults(j); submit.disabled = false; return }
      if (j.status === 'failed') { const je = $('#jobError'); je.hidden = false; je.textContent = 'Pipeline error: ' + (j.error || 'unknown'); $('#receiptTitle').textContent = 'Could not process this recording.'; submit.disabled = false; return }
      pollTimer = setTimeout(() => poll(id, v, 0), 2500);
    } catch (e) { if (v !== version) return; retry(); }
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const A = window.TSAuth; if (!A || !A.requireUser()) return;
    if (!file) { error('Choose a recording before starting.'); input.focus(); return }
    if (!ready()) return;
    clear(); const v = version; submit.disabled = true; currentCase = 'pending';
    receipt.hidden = false; $('#receiptStep').textContent = 'Automated working copy · uploading'; $('#receiptTitle').textContent = 'Uploading recording.'; $('#receiptMessage').textContent = 'Sending the recording to the True Spectral pipeline.'; $('#caseStatus').textContent = 'Uploading'; receipt.scrollIntoView({ block: 'center' });
    const fd = new FormData(); fd.append('file', file); fd.append('notes', form.querySelector('#notes').value || ''); fd.append('client_type', form.querySelector('#clientType').value || ''); fd.append('job_type', job.value || 'blind');
    try {
      const res = await fetch(`${API}/api/cases`, { method: 'POST', body: fd, headers: A.authHeaders() });
      if (v !== version) return;
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Upload failed (' + res.status + ')');
      if (v !== version) return;
      currentCase = j.id; $('#caseId').textContent = j.id; $('#receiptStep').textContent = 'Automated working copy · uploaded'; $('#caseStatus').textContent = 'Queued'; $('#jobLog').innerHTML = '';
      addLog({ stage: 'uploaded', message: `Uploaded ${(j.size_bytes / 1048576).toFixed(2)} MB · ${j.duration_s} s · case ${j.id}` });
      poll(j.id, v);
    } catch (err) {
      if (v !== version) return;
      currentCase = null; submit.disabled = false;
      const je = $('#jobError'); je.hidden = false; je.textContent = err.message || 'Upload failed'; $('#receiptTitle').textContent = 'Upload failed.';
    }
  };
})();
