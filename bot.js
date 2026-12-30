// True Spectral — customer-service bot widget (home page + clients page).
// Text, voice (Web Speech API) and file upload. Rule-based answers; uploads
// are recorded as a case request when signed in.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const API = window.TS_API || 'https://omb.x-connect.ai/spectral-api';
  const A = window.TSAuth;

  const KB = [
    [/证据|法庭|鉴定|见证|court|eviden|authentic/i,
      'True Spectral only produces working copies for internal review and transcription — not courtroom evidence. We do not authenticate recordings or identify speakers.'],
    [/多久|时间|turnaround|24|交付|deliver/i,
      'Standard intake includes one complete working draft within 24 hours. The free 30-second blind test is also returned within 24 hours.'],
    [/格式|上传|format|wav|mp3|flac|m4a|上传/i,
      'You can upload WAV, MP3, M4A, FLAC or OGG recordings up to 300 MB and 60 minutes. Over 60 minutes is refused. Between 30 and 60 minutes, the pipeline splits the file into 30-minute segments, repairs each one, then joins them.'],
    [/价格|报价|多少钱|price|cost|rate|A\$/i,
      'Rates: 30-second blind test is free. Standard working copy from A$180 per job. Complex spectral rescue from A$300. Studio overflow by enquiry.'],
    [/隐私|保密|删除|purge|privacy|delete/i,
      'Files are kept 7 days and never used for evidentiary purposes. Originals are preserved unchanged; each case includes a SHA-256 fingerprint and processing log.'],
    [/你好|hello|hi|嗨/i, 'Hello — welcome to True Spectral. Ask me about the service, upload a recording, or check a case.'],
  ];

  function answer(text) {
    for (const [re, reply] of KB) if (re.test(text)) return reply;
    return 'I can help with the service, pricing, file formats, turnaround and case status. You can also upload a recording with the 📎 button, or sign in to see your uploads.';
  }

  function createBot(root) {
    if (!root) return;
    const log = $('.bot-log', root), input = $('.bot-input', root), send = $('.bot-send', root),
      mic = $('.bot-mic', root), fileInput = $('.bot-file', root), attach = $('.bot-attach', root),
      status = $('.bot-status', root);
    let sessionId = 'S-' + Math.random().toString(36).slice(2, 10).toUpperCase();

    function add(role, text, cls) {
      const div = document.createElement('div');
      div.className = 'bot-msg bot-' + role + (cls ? ' ' + cls : '');
      div.textContent = text;
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    }

    function reply(text) {
      add('user', text);
      const a = answer(text);
      setTimeout(() => add('bot', a), 180);
    }

    send.onclick = () => {
      const t = input.value.trim();
      if (!t) return;
      input.value = '';
      reply(t);
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send.click(); } });

    // ---- voice (Web Speech API)
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    let rec = null, listening = false;
    if (!SR) { mic.hidden = true; }
    mic.onclick = () => {
      if (!SR) return;
      if (listening) { rec && rec.stop(); return; }
      rec = new SR();
      rec.lang = navigator.language || 'en-AU';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      listening = true;
      mic.classList.add('is-listening');
      mic.setAttribute('aria-label', 'Stop voice input');
      status.hidden = false; status.textContent = 'Listening…';
      rec.onresult = e => {
        const t = e.results[0][0].transcript;
        input.value = (input.value ? input.value + ' ' : '') + t;
        reply(t);
      };
      rec.onerror = () => { status.textContent = 'Voice input unavailable — type instead.'; };
      rec.onend = () => {
        listening = false; mic.classList.remove('is-listening');
        mic.setAttribute('aria-label', 'Speak your question');
        setTimeout(() => { status.hidden = true; }, 1200);
      };
      try { rec.start(); } catch { listening = false; }
    };

    // ---- file upload
    attach.onclick = () => fileInput.click();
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
    async function uploadFile(f) {
      if (!A || !A.getUser()) {
        add('bot', 'Please sign in first. This upload is a working copy, not evidence. The sign-in form is now open.');
        if (A) A.requireUser(() => uploadFile(f));
        return;
      }
      add('bot', 'Checking the recording…');
      let n = 0;
      try { n = await durationOf(f); }
      catch (e) { add('bot', e.message, 'bot-err'); return; }
      if (n > 3600) { add('bot', 'Over 60 minutes. Split the recording into parts of up to one hour and upload again.', 'bot-err'); return; }
      const split = n > 1800 ? ' It is over 30 minutes, so the pipeline will split it into 30-minute segments.' : '';
      add('bot', 'Uploading your recording as a working copy, not evidence.' + split);
      const fd = new FormData();
      fd.append('file', f);
      fd.append('notes', 'Uploaded via customer-service bot. Working copy only, not for evidence.');
      fd.append('client_type', '');
      fd.append('job_type', 'standard');
      try {
        const res = await fetch(API + '/api/cases', { method: 'POST', body: fd, headers: A.authHeaders() });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || ('Upload failed (' + res.status + ')'));
        add('bot', `Uploaded as case ${j.id}. When it is ready, play or download it under Account → Your uploads.`, 'bot-ok');
        document.dispatchEvent(new CustomEvent('ts:uploaded', { detail: { caseId: j.id } }));
      } catch (e) {
        add('bot', 'Upload failed: ' + e.message, 'bot-err');
      }
    }
    fileInput.onchange = () => {
      const f = fileInput.files[0];
      if (!f) return;
      fileInput.value = '';
      add('user', `📎 ${f.name} (${(f.size / 1048576).toFixed(2)} MB)`);
      uploadFile(f);
    };
  }

  document.querySelectorAll?.('[data-bot]') && document.querySelectorAll('[data-bot]').forEach(createBot);
  // createBot is idempotent for elements that exist now
})();
