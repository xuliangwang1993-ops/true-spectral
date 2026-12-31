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
      'Repair runs automatically as soon as you upload: most jobs finish within minutes, and every job is delivered within 24 hours. The 30-second blind test is free.'],
    [/格式|上传|format|wav|mp3|flac|m4a|上传/i,
      'You can upload WAV, MP3, M4A, FLAC or OGG recordings up to 300 MB and 60 minutes. Over 60 minutes is refused. Between 30 and 60 minutes, the pipeline splits the file into 30-minute segments, repairs each one, then joins them.'],
    [/价格|报价|多少钱|price|cost|rate|A\$/i,
      'Rates: 30-second blind test is A$0. Standard working copy starts at A$180 per job; complex spectral repair starts at A$300. You pick the tier before uploading, and we never take payment on the page. Studio overflow is by written quote — email info@truecite.com.au.'],
    [/隐私|保密|删除|purge|privacy|delete/i,
      'Files are kept on our Australian processing server for 7 days and then deleted. Short clips and spectrograms are read by Google Gemini to plan repairs; your audio is never used to train public models. SHA-256 fingerprints are included in the downloadable report.md.'],
    [/你好|hello|hi|嗨/i, 'Hello — welcome to True Spectral. Ask me about rates, file formats, turnaround, or our non-evidence boundary.'],
  ];

  function answer(text) {
    for (const [re, reply] of KB) if (re.test(text)) return reply;
    return `I only cover formats, pricing, turnaround and boundaries — I cannot look up a specific case. For case status open Account → Your uploads, and for volume quotes email ${CONTACT}. To send a recording, use the attach button; you confirm the tier first.`;
  }

  const GREETING = 'Ask me about rates, file formats, turnaround, or our non-evidence boundary. For a specific case, sign in and open Account → Your uploads.';
  function createBot(root) {
    if (!root) return;
    const log = $('.bot-log', root), input = $('.bot-input', root), send = $('.bot-send', root),
      mic = $('.bot-mic', root), fileInput = $('.bot-file', root), attach = $('.bot-attach', root),
      status = $('.bot-status', root);
    let sessionId = 'S-' + Math.random().toString(36).slice(2, 10).toUpperCase();
    if (log && !log.children.length) {
      const hi = document.createElement('div');
      hi.className = 'bot-msg bot-bot';
      hi.textContent = GREETING;
      log.appendChild(hi);
    }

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
      const low = t.toLowerCase();
      if (pendingUpload && /^(complex|standard|cancel|free|blind)/i.test(low)) {
        add('user', t);
        const job = pendingUpload; pendingUpload = null;
        const tier = /cancel/i.test(low) ? 'cancel' : /complex/i.test(low) ? 'complex' : /standard/i.test(low) ? 'standard' : 'blind';
        if (tier === 'cancel') { add('bot', 'Upload cancelled.'); return; }
        doBotUpload(job.f, tier);
        return;
      }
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
    async function uploadFile(f, confirmedTier) {
      if (!/\.(wav|mp3|flac|m4a|ogg)$/i.test(f.name) || !f.size) { add('bot', 'Please choose one WAV, MP3, M4A, FLAC or OGG file.', 'bot-err'); return; }
      if (f.size > 300 * 1024 * 1024) { add('bot', 'That file is over 300 MB. Please choose a shorter clip.', 'bot-err'); return; }
      add('bot', 'Checking the recording…');
      let n = 0;
      try { n = await durationOf(f); }
      catch (e) { add('bot', e.message, 'bot-err'); return; }
      if (n > 3600) { add('bot', 'Over 60 minutes. Email info@truecite.com.au for longer or batch recordings.', 'bot-err'); return; }
      const tier = confirmedTier || (n > 30 ? 'blind' : 'blind');
      if (!confirmedTier) {
        const label = tier === 'blind' ? 'the free 30-second blind test (A$0' + (n > 30 ? ', first 30 seconds only' : '') + ')' : tier;
        add('bot', `Ready: ${f.name} (${n.toFixed(1)} s). I will upload it as ${label} unless you reply with another choice first: type "complex" for A$300+, "standard" for A$180+, or "cancel".`);
        pendingUpload = { f, seconds: n, timer: null };
        return;
      }
      if (!A || !A.getUser()) {
        pendingFileForLater = { f, tier };
        add('bot', `Before uploading ${tier === 'blind' ? 'the free 30-second blind test (A$0)' : tier === 'complex' ? 'complex repair (From A$300)' : 'standard repair (From A$180)'} I need you to sign in. After signing in, click Confirm upload below — it will not start by itself.`);
        confirmBotBtn(pendingFileForLater);
        if (A) A.requireUser(() => {}, 'Sign in to upload your recording to True Spectral.');
        return;
      }
      await doBotUpload(f, tier);
    }

    let pendingUpload = null, pendingFileForLater = null;
    function confirmBotBtn(job) {
      const bar = document.createElement('div'); bar.className = 'bot-confirm-bar';
      const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'bot-send'; yes.textContent = 'Confirm upload';
      const no = document.createElement('button'); no.type = 'button'; no.className = 'bot-cancel'; no.textContent = 'Cancel';
      yes.onclick = () => { if (!A || !A.getUser()) { A && A.requireUser(() => yes.click(), 'Sign in to confirm the upload.'); return; } bar.remove(); const f = job.f, tier = job.tier; pendingFileForLater = null; doBotUpload(f, tier); };
      no.onclick = () => { bar.remove(); pendingFileForLater = null; add('bot', 'Upload cancelled.'); };
      bar.append(yes, no); log.appendChild(bar); log.scrollTop = log.scrollHeight;
    }

    async function doBotUpload(f, tier) {
      if (!A || !A.getUser()) { uploadFile(f, tier); return; }
      if (tier === 'cancel') { add('bot', 'Upload cancelled.'); return; }
      let payload = f;
      if (tier === 'blind' && pendingUpload && pendingUpload.seconds > 30) {
        try { payload = await window.TSClip(f, 30); } catch { add('bot', 'Could not trim the first 30 seconds — using the original file.', 'bot-err'); }
      }
      pendingUpload = null;
      add('bot', `Uploading as ${tier === 'blind' ? 'free blind test (A$0)' : tier === 'complex' ? 'complex spectral rescue (From A$300)' : 'standard working copy (From A$180)'} — working copy only, not evidence.`);
      const fd = new FormData();
      fd.append('file', payload);
      fd.append('notes', 'Uploaded via customer-service assistant. Working copy only, not for evidence.');
      fd.append('client_type', '');
      fd.append('job_type', tier === 'standard' || tier === 'complex' ? tier : 'blind');
      try {
        const res = await fetch(API + '/api/cases', { method: 'POST', body: fd, headers: A.authHeaders() });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || ('Upload failed (' + res.status + ')'));
        add('bot', `Uploaded as case ${j.id}. It starts automatically; you can follow status and download it under Account → Your uploads.`, 'bot-ok');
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
