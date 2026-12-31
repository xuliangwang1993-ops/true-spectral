// True Spectral intake: uploads the recording to the backend pipeline
// (orchestrator agent -> listening/vision models -> spectral repair engine) and shows live progress.
(() => {
  const API = (window.TS_API || 'https://omb.x-connect.ai/spectral-api');
  const $ = s => document.querySelector(s), form = $('#intakeForm'), input = $('#audioFile'), drop = $('#dropzone'), msg = $('#fileError'), meta = $('#fileMeta'), job = $('#jobType'), submit = $('#submitButton'), receipt = $('#receipt');
  let file, version = 0, seconds = 0, pollTimer = null, currentCase = null;
  const MAX_UPLOAD = 300 * 1024 * 1024;
  const cleanText = s => String(s || '').replace(/\bRX\s*12\s*(?:Spectral\s*De-noise|De-hum|De-click|De-reverb|Dialogue\s*Isolate)?\b/gi, 'spectral repair engine').replace(/\bRX\b/g, 'spectral repair engine');
  function formErrors() { const out = []; if (!file) out.push({ el: drop, text: 'Choose a source recording.' }); if (!form.querySelector('#clientType').value) out.push({ el: form.querySelector('#clientType'), text: 'Select your professional team type.' }); if (!form.querySelector('#nonEvidence').checked) out.push({ el: form.querySelector('#nonEvidence'), text: 'Confirm this is for an internal working copy, not evidence.' }); return out; }
  function showFormErrors(list) { const box = $('#formError'); if (!list.length) { box.hidden = true; box.innerHTML = ''; return; } box.hidden = false; box.innerHTML = ''; const h = document.createElement('h3'); h.textContent = 'Before uploading'; box.appendChild(h); const ul = document.createElement('ul'); list.forEach(item => { const li = document.createElement('li'); const a = document.createElement('a'); a.href = '#'; a.textContent = item.text; a.onclick = ev => { ev.preventDefault(); if (item.el === drop) input.click(); else item.el.focus(); }; li.appendChild(a); ul.appendChild(li); }); box.appendChild(ul); }

  function clear() {
    version++; clearTimeout(pollTimer); pollTimer = null; currentCase = null;
    receipt.hidden = true; showFormErrors([]); submit.disabled = false;
    $('#jobLog').innerHTML = ''; $('#jobPlan').hidden = true; $('#planSteps').innerHTML = ''; $('#planSummary').textContent = '';
    $('#jobResults').hidden = true; $('#jobResults').innerHTML = ''; const je = $('#jobError'); je.hidden = true; je.textContent = '';
    $('#caseId').textContent = ''; $('#caseStatus').textContent = ''; $('#caseStage').textContent = ''; $('#receiptMessage').textContent = '';
  }
  function error(text) { msg.hidden = !text; msg.textContent = text; input.setCustomValidity(text); drop.classList.toggle('is-invalid', !!text) }
  function describe() { if (!file) return; meta.hidden = false; meta.textContent = `${seconds.toFixed(1)} s · ${(file.size / 1048576).toFixed(2)} MB` + (job.value === 'blind' && seconds > 30 ? ' · Only the first 30 seconds will be uploaded' : '') + (seconds > 1800 ? ' · This recording is longer than 30 minutes, so it will be split into 30-minute segments. A recording of about an hour is too long to write up as one complete report, so each segment is repaired separately and then joined.' : '') }
  function duration(f) {
    return new Promise((resolve, reject) => {
      const a = document.createElement('audio'), url = URL.createObjectURL(f); a.preload = 'metadata';
      const done = () => { clearTimeout(timeout); URL.revokeObjectURL(url); a.onloadedmetadata = a.onerror = null; a.removeAttribute('src') };
      const fail = () => { done(); reject(new Error('This browser could not read that file\'s duration. The file may be damaged, or encoded in a way browsers cannot decode — try exporting a WAV or MP3 copy.')) };
      const timeout = setTimeout(fail, 12000);
      a.onloadedmetadata = () => { const n = a.duration; if (!Number.isFinite(n) || n <= 0) return fail(); done(); resolve(n) }; a.onerror = fail; a.src = url;
    })
  }
  const ready = () => !!file && !!form.querySelector('#clientType').value && form.querySelector('#nonEvidence').checked;
  async function choose(list) {
    clear(); checkboxLock(); const v = version, f = list?.[0]; file = null; submit.disabled = false; meta.hidden = true; error(''); $('#dropTitle').textContent = 'Choose a source recording';
    if (!f) return;
    if (list.length !== 1 || !f.size || !(/\.(wav|mp3|flac|m4a|ogg)$/i.test(f.name))) return error('Choose one non-empty WAV, MP3, M4A, FLAC or OGG file.');
    if (f.size > MAX_UPLOAD) return error('That file is over the 300 MB upload limit. Compress it, or use the free 30-second blind test on a short excerpt — email info@truecite.com.au for larger or batch files.');
    submit.disabled = true; $('#dropTitle').textContent = 'Checking duration…';
    try {
      const n = await duration(f); if (v !== version) return;
      if (n > 3600) { offerBlindTest(f, n); throw Error('That recording is ' + Math.round(n / 60) + ' minutes, over the 60-minute automatic limit. Email info@truecite.com.au for longer or batch work, or send the first 30 seconds as a free blind test instead.'); }
      file = f; seconds = n; $('#dropTitle').textContent = f.name; describe()
    }
    catch (e) { if (v === version) { $('#dropTitle').textContent = 'Choose another recording'; error(e.message) } }
    finally { if (v === version) submit.disabled = false }
  }
  function offerBlindTest(f, seconds) {
    file = f; job.value = 'blind'; $('#dropTitle').textContent = f.name; describe();
  }
  function checkboxLock() { input.required = false; input.setAttribute('aria-required', 'true') }
  checkboxLock();
  submit.disabled = false;
  input.onchange = () => choose(input.files);
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('is-dragging') }; drop.ondragleave = () => drop.classList.remove('is-dragging'); drop.ondrop = e => { e.preventDefault(); drop.ondragleave(); input.value = ''; choose(e.dataTransfer.files) };
  form.oninput = e => { if (e.target !== input) { if (!currentCase) { const keepFile = file, keepSeconds = seconds; clear(); file = keepFile; seconds = keepSeconds; } describe(); submit.disabled = false } };
  const invalidateOnChange = () => {
    if (!currentCase) return;
    const keepFile = file, keepSeconds = seconds;
    clear(); file = keepFile; seconds = keepSeconds; describe(); submit.disabled = false;
  };
  ['#jobType', '#notes', '#clientType'].forEach(sel => form.querySelector(sel).addEventListener('change', invalidateOnChange));
  form.onreset = () => { input.value = ''; choose(null); submit.disabled = true; form.querySelectorAll('select').forEach(q => q.selectedIndex = 0); form.querySelector('#nonEvidence').checked = false; form.querySelector('#notes').value = ''; $('#dropTitle').textContent = 'Choose a source recording'; $('#fileHelp').textContent = 'or drop one WAV, MP3, M4A, FLAC or OGG here · 60 min max'; input.focus() };
  document.querySelectorAll('[data-job]').forEach(el => el.addEventListener('click', e => { const val = el.dataset.job; if (!val || val === 'overflow') return; if (el.tagName !== 'BUTTON') return; e.preventDefault(); const keepFile = file, keepSeconds = seconds; clear(); file = keepFile; seconds = keepSeconds; job.value = val; describe(); submit.disabled = false; location.hash = 'intake'; }));

  const STAGE_LABEL = { queued: 'Queued', analyzing: 'Analysing audio', listening: 'Agent listening', looking: 'Agent reading spectrogram', planning: 'Writing repair plan', processing: 'Spectral repair engine processing', done: 'Working copy ready', failed: 'Failed' };
  function addLog(l) {
    const li = document.createElement('li'); li.className = 'job-log-item job-log-' + l.stage;
    const t = document.createElement('span'); t.className = 'job-log-t'; t.textContent = (l.stage || '').toUpperCase();
    const m = document.createElement('span'); m.className = 'job-log-m'; m.textContent = cleanText(l.message || '');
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
      const b = document.createElement('strong'); b.textContent = cleanText(s.plugin);
      const p = document.createElement('code'); p.textContent = JSON.stringify(s.params || {});
      const r = document.createElement('span'); r.textContent = cleanText(s.reason);
      li.append(b, ' ', p, ' ', r); ol.appendChild(li);
    });
  }
  function pct(v) { return v == null ? '—' : (v > 0 ? '+' : '') + v + ' dB' }
  async function clipFirstSeconds(source, maxSeconds) {
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(await source.arrayBuffer());
      const rate = decoded.sampleRate, channels = decoded.numberOfChannels;
      const frames = Math.min(decoded.length, Math.floor(rate * maxSeconds));
      if (!frames) throw new Error('Could not decode that recording in the browser to take the first 30 seconds. Try exporting a WAV or MP3 copy.');
      const block = channels * 2, dataSize = frames * block, out = new ArrayBuffer(44 + dataSize), view = new DataView(out);
      const writeStr = (at, s) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
      writeStr(0, 'RIFF'); view.setUint32(4, 36 + dataSize, true); writeStr(8, 'WAVE');
      writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
      view.setUint16(22, channels, true); view.setUint32(24, rate, true);
      view.setUint32(28, rate * block, true); view.setUint16(32, block, true); view.setUint16(34, 16, true);
      writeStr(36, 'data'); view.setUint32(40, dataSize, true);
      const data = [];
      for (let c = 0; c < channels; c++) data.push(decoded.getChannelData(c));
      let offset = 44;
      for (let i = 0; i < frames; i++) {
        for (let c = 0; c < channels; c++) {
          const s = Math.max(-1, Math.min(1, data[c][i] || 0));
          view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
          offset += 2;
        }
      }
      const stem = (source.name || 'recording').replace(/\.[^.]+$/, '') || 'recording';
      return new File([out], stem + '-first-30s.wav', { type: 'audio/wav' });
    } finally { ctx.close(); }
  }
  window.TSClip = clipFirstSeconds;
  function renderHashes(j) {
    const sha = (j && j.result && j.result.sha256) || (j && j.sha256) || {};
    const rowO = document.getElementById('hashRowOriginal'), rowR = document.getElementById('hashRowResult');
    const outO = document.getElementById('hashOriginal'), outR = document.getElementById('hashResult');
    if (!rowO || !rowR) return;
    if (sha.original) { outO.textContent = sha.original; rowO.hidden = false; } else { rowO.hidden = true; }
    if (sha.working_copy) { outR.textContent = sha.working_copy; rowR.hidden = false; } else { rowR.hidden = true; }
  }
  function renderResults(j) {
    const r = j.result, box = $('#jobResults'); box.hidden = false; box.innerHTML = '';
    const sum = document.createElement('p'); sum.textContent = (r.report && r.report.summary) || ''; box.appendChild(sum);
    const ul = document.createElement('ul'); ul.className = 'job-findings';
    ((r.report && r.report.findings) || []).forEach(f => { const li = document.createElement('li'); li.textContent = f; ul.appendChild(li) });
    box.appendChild(ul);
    const windowNote = document.createElement('p');
    windowNote.textContent = 'A/B is 12 s of the original, then the repair' + ((r.ab_window_s || []).length ? ' (' + r.ab_window_s.join('–') + ' s)' : '') + '. Play and download use your sign-in.';
    box.appendChild(windowNote);
    const Afiles = window.TSAuth;
    if (Afiles && Afiles.mountCaseFiles) Afiles.mountCaseFiles(box, j.id);
    const est = r.estimate;
    if (est) { const ep = document.createElement('p'); ep.className = 'job-estimate'; ep.textContent = 'Price estimate: ' + (est.label || '') + (est.reason ? ' — ' + est.reason : ''); box.appendChild(ep); }
    if (r.chunks && r.chunks.length) { const cp = document.createElement('p'); cp.textContent = 'Split into ' + r.chunks.length + ' segments of up to 30 minutes, repaired separately, then merged. A recording of about an hour is too long to write up as one complete report, so it is handled in 30-minute segments.'; box.appendChild(cp); }
    renderHashes(j);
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
      if (j.status === 'done') { $('#receiptStep').textContent = 'Automated working copy · complete'; $('#receiptTitle').textContent = 'Working copy ready.'; $('#receiptMessage').textContent = 'The orchestrator agent listened, read the spectrogram and applied our spectral repair plan. Review the diagnosis and warnings below before use.'; renderResults(j); submit.disabled = false; return }
      if (j.status === 'failed') { const je = $('#jobError'); je.hidden = false; je.textContent = 'Pipeline error: ' + (j.error || 'unknown'); $('#receiptTitle').textContent = 'Could not process this recording.'; submit.disabled = false; return }
      pollTimer = setTimeout(() => poll(id, v, 0), 2500);
    } catch (e) { if (v !== version) return; retry(); }
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const errs = formErrors();
    showFormErrors(errs);
    if (job.value === 'overflow') { showFormErrors([{ el: job, text: 'Studio overflow is by written quote — please email info@truecite.com.au instead of uploading here.' }]); job.focus(); return; }
    if (errs.length) { if (errs[0].el === drop) drop.focus?.(); else errs[0].el.focus(); return; }
    const A = window.TSAuth;
    if (!A || !A.requireUser(() => form.requestSubmit(), 'Sign in to upload your recording and start the repair.')) return;
    clear(); const v = version; submit.disabled = true; currentCase = 'pending';
    receipt.hidden = false; $('#receiptStep').textContent = 'Automated working copy · uploading'; $('#receiptTitle').textContent = 'Uploading recording.'; $('#receiptMessage').textContent = 'Sending the recording to the True Spectral pipeline.'; $('#caseStatus').textContent = 'Uploading'; receipt.scrollIntoView({ block: 'center' });
    let payload = file;
    const jobType = job.value || 'blind';
    if (jobType === 'blind' && seconds > 30) {
      $('#receiptMessage').textContent = 'Preparing the first 30 seconds…';
      try { payload = await clipFirstSeconds(file, 30); }
      catch (err) {
        if (v !== version) return;
        currentCase = null; submit.disabled = !ready();
        const je = $('#jobError'); je.hidden = false; je.textContent = err.message || 'Could not keep only the first 30 seconds.';
        $('#receiptTitle').textContent = 'Upload failed.';
        return;
      }
      if (v !== version) return;
      $('#receiptMessage').textContent = 'Sending the first 30 seconds to the True Spectral pipeline.';
    }
    const fd = new FormData(); fd.append('file', payload); fd.append('notes', form.querySelector('#notes').value || ''); fd.append('client_type', form.querySelector('#clientType').value || ''); fd.append('job_type', jobType);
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
      currentCase = null; submit.disabled = !ready();
      const je = $('#jobError'); je.hidden = false; je.textContent = err.message || 'Upload failed'; $('#receiptTitle').textContent = 'Upload failed.';
    }
  };
})();
