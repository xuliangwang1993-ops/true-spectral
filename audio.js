// True Spectral · Under the canopy. No audio is allocated before start().
(() => {
  'use strict';
  const rnd = (a, b) => a + (b - a) * Math.random();
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const tau = Math.PI * 2, sin = Math.sin;
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => x * x * (3 - 2 * x);
  const buf = (c, seconds, rate = 24000) => c.createBuffer(1, Math.ceil(seconds * rate), rate);

  // A short, non-periodic stereo impulse. Sparse trunks give way to darker,
  // denser reflections. Delay is in the impulse itself, not a train of echoes.
  function grove(c) {
    const sr = c.sampleRate, ir = c.createBuffer(2, Math.ceil(sr * .68), sr);
    for (let ch = 0; ch < 2; ++ch) {
      const d = ir.getChannelData(ch);
      for (const ms of [16, 33, 54, 81, 127]) {
        const i = Math.floor(sr * (ms + rnd(-4, 4)) / 1000);
        d[i] = (rnd(0, 1) < .5 ? -1 : 1) * .48 * Math.exp(-ms / 79);
        d[i + 1] = d[i] * .46;
      }
      let damp = 0;
      for (let i = Math.floor(sr * .031); i < d.length; ++i) {
        const t = i / sr;
        damp += (rnd(-1, 1) - damp) * Math.min(.85, 28500 / sr / (1 + 4 * t));
        d[i] += damp * Math.sqrt(250 / sr) * Math.exp(-8.6 * t) * clamp(19 * t - .59);
      }
    }
    const space = c.createConvolver();
    space.normalize = false;
    space.buffer = ir;
    return space;
  }

  // Fundamental contours at unequal time knots (fractions of a breath, kHz).
  const syllables = [
    [0,2.17, .12,2.76, .47,3.05, .7,3.72, .84,3.63, 1,3.14],
    [0,3.38, .14,3.94, .48,3.33, .84,2.73, 1,2.15],
    [0,3.1, .24,2.76, .42,2.82, .81,3.58, 1,4.17],
    [0,2.61, .19,3.12, .53,3.32, .74,2.48, .91,2.33, 1,2.54],
    [0,2.25, .13,2.59, .32,2.54, .62,2.37, .86,2.75, 1,2.22],
    [0,4.27, .16,3.85, .44,3.69, .7,3.23, 1,3.1]
  ];
  function whistle(c, shape, length, pitch, trill) {
    const b = buf(c, length, 32000), d = b.getChannelData(0), path = syllables[shape];
    const flutter = rnd(18, 36), tremor = rnd(5, 10), bend = rnd(-.06, .06);
    let p = 0, j = 0, jitter = 0, breath = 0;
    for (let i = 0; i < d.length; ++i) {
      const t = i / 32000, x = i / (d.length - 1);
      if (x > path[j + 2]) j += 2;
      const u = (x - path[j]) / (path[j + 2] - path[j]);
      const f = path[j + 1] + (path[j + 3] - path[j + 1]) * (.32 * u + .68 * smooth(u));
      const wave = sin(tau * flutter * t * (.83 + .21 * x));
      const flutterDepth = trill ? smooth(clamp((x - .14) * 3)) : .06;
      jitter = .958 * jitter + rnd(-.004, .004);
      breath = .64 * breath + rnd(-.025, .025);
      p += tau / 32 * pitch * f * (1 + bend * x + .008 * sin(tau * tremor * t)
        + .045 * wave * flutterDepth + jitter);
      const pressure = smooth(clamp(x * 6)) * smooth(clamp((1 - x) * 3.1))
        * (1 - .24 * x - .31 * flutterDepth * (1 - wave));
      const s = sin(p);
      d[i] = pressure * (s + (.045 + .085 * pressure) * sin(2 * p + .4)
        + .019 * (3 * s - 4 * s * s * s) + breath * (2 - pressure));
    }
    return b;
  }

  // Wings rubbing in short, accelerating pulse groups, with a noisy onset
  // and a slightly detuned second resonance. No steady oscillator bed.
  function wings(c, hz) {
    const b = buf(c, rnd(.38, .95)), d = b.getChannelData(0);
    const speed = rnd(21, 43), warp = rnd(-.042, .056);
    let p = 0, h = 0, rasp = 0;
    for (let i = 0; i < d.length; ++i) {
      const x = i / (d.length - 1), t = i / 24000;
      const beat = .5 - .5 * Math.cos(tau * speed * t * (.86 + .11 * x));
      const a = beat * beat * smooth(clamp(5 * x)) * smooth(clamp(3.6 * (1 - x)));
      p += tau * hz / 24000 * (1 + warp * x + .026 * beat + rnd(-.04, .04));
      h = .67 * h + rnd(-.24, .24);
      rasp = .83 * rasp + .17 * h;
      d[i] = a * (sin(p) + .38 * sin(p * 1.043) + (h - rasp) * 1.8);
    }
    return b;
  }

  function gain(c, value) {
    const g = c.createGain();
    g.gain.value = value;
    return g;
  }
  function filter(c, type, freq, q) {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }
  function position(c, node, pan, output) {
    if (!c.createStereoPanner) { node.connect(output); return; }
    const p = c.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    p.connect(output);
  }

  // Shared raw turbulence, never a loop of the mix. Each branch samples a
  // different stretch/speed, and follows its own evolving pressure front.
  function canopy(c, mix, t) {
    const noise = buf(c, 5.71), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rnd(-1, 1);
    const beds = [];
    function layer(side, freq, volume, speed, leaf) {
      const s = c.createBufferSource(), v = gain(c, 0);
      s.buffer = noise;
      s.loop = true;
      s.playbackRate.value = speed;
      const cut = filter(c, 'highpass', leaf ? 735 : 77, 0);
      const tone = filter(c, 'lowpass', freq, leaf ? -2 : 3.7);
      s.connect(cut); cut.connect(tone); tone.connect(v);
      position(c, v, side, mix);
      const a = v.gain, end = t + (leaf ? 1.66 : 1.1);
      a.setValueAtTime(0, t);
      a.linearRampToValueAtTime(leaf ? 0 : volume * .094, t + (leaf ? 1 : .4));
      a.linearRampToValueAtTime(volume, end);
      tone.frequency.setValueAtTime(freq, end);
      s.start(t, rnd(0, noise.duration));
      beds.push(until => {
        while (next < until) {
          const swell = rnd(-1, 1);
          next += leaf ? rnd(.23, 1.28) : rnd(.8, 3.2);
          a.linearRampToValueAtTime(volume * (1 + .48 * swell), next);
          tone.frequency.linearRampToValueAtTime(freq * (1 + .23 * swell + rnd(-.11, .11)), next);
        }
      });
      let next = end;
    }
    layer(-.55, 232, .34, .83, false);
    layer(.49, 327, .28, .973, false);
    layer(-.73, 3300, .026, 1.04, true);
    layer(.79, 4100, .021, 1.137, true);
    return beds;
  }

  // Clustered little folds in the leaf bed, not identical clicks or LFOs.
  function rustle(c) {
    const b = buf(c, rnd(.5, 1.65)), d = b.getChannelData(0);
    let last = 0, silk = 0, level = 0, target = 0;
    for (let i = 0; i < d.length; i++) {
      const x = i / (d.length - 1), n = rnd(-1, 1);
      if (Math.random() < .0022) target = rnd(.08, 1);
      level += .018 * (target - level);
      target *= .9981;
      silk += .64 * (n - last - silk);
      last += .17 * (n - last);
      d[i] = silk * level * smooth(clamp(5 * x)) * smooth(clamp(1.8 * (1 - x)));
    }
    return b;
  }

  // Schedule by the audio clock, not animation frames. Short sounds are
  // rendered only once, slightly ahead of playback, then left to native DSP.
  function scene(c, mix) {
    const wet = grove(c), send = gain(c, .34);
    send.connect(wet); wet.connect(mix);
    const t = c.currentTime;
    const beds = canopy(c, mix, t);
    function play(b, when, volume, pan, distance) {
      const s = c.createBufferSource(), v = gain(c, volume);
      s.buffer = b;
      s.connect(v);
      if (distance) {
        const air = gain(c, distance);
        v.connect(air); air.connect(send);
      }
      position(c, v, pan, mix);
      s.start(when);
    }
    function song(at, side, far, first) {
      const motif = first ? [0, 1, 2, 3] : pick([[3, 2, 2, 1], [0, 5, 1], [4, 3], [1, 2, 3], [2, 0, 1, 5, 3], [4, 2, 4]]);
      const pitch = first ? rnd(.98, 1.04) : rnd(.83, 1.085);
      const level = far ? rnd(.017, .029) : rnd(.044, .068);
      const tempo = rnd(.85, 1.12);
      for (let i = 0; i < motif.length; i++) {
        const tr = i === motif.length - 1 && Math.random() < .56;
        const len = tempo * (tr ? rnd(.18, .32) : i ? rnd(.079, .151) : rnd(.17, .235));
        const b = whistle(c, motif[i], len, pitch * rnd(.977, 1.024), tr);
        play(b, at, level * rnd(.81, 1.1), side + rnd(-.023, .023), far ? 2.45 : 1);
        at += len + tempo * (i === 1 ? rnd(.086, .238) : rnd(.021, .082));
      }
      return at;
    }
    let bird = t + 1.72, bug = t + 1.08, tree = t + 1.15, first = true;
    let side = -.37, reply = false;
    return () => {
      const now = c.currentTime, until = now + .65;
      for (const update of beds) update(until);
      if (bug < until) {
        bug = Math.max(bug, now + .04);
        const pan = rnd(-.85, .85), hz = rnd(1540, 2190);
        for (let i = 0, n = rnd(1, 3.7); i < n; i++) {
          const b = wings(c, hz * rnd(.97, 1.03));
          play(b, bug, rnd(.009, .018), pan, 1);
          bug += b.duration + rnd(.055, .29);
        }
        bug += rnd(.37, 1.85);
      }
      if (tree < until) {
        tree = Math.max(tree, now + .04);
        play(rustle(c), tree, rnd(.022, .046), rnd(-.91, .91), .5);
        tree += rnd(.45, 2.1);
      }
      if (bird < until) {
        bird = song(Math.max(now + .04, bird), side, reply, first);
        reply = !reply && (first || Math.random() < .63);
        first = false;
        side = -Math.sign(side) * rnd(.18, .79);
        bird += reply ? rnd(-.2, .64) : rnd(1.32, 4.8);
      }
    };
  }

  function meter(c, fft) {
    fft.fftSize = 2048;
    fft.minDecibels = -100;
    fft.maxDecibels = -28;
    fft.smoothingTimeConstant = 0;
    const bins = new Uint8Array(fft.frequencyBinCount), pcm = new Float32Array(fft.fftSize);
    const rate = c.sampleRate, edges = [150,600,2500,8000].map(hz => Math.min(bins.length, Math.ceil(hz * pcm.length / rate)));
    const power = Float32Array.from({length:256}, (_, i) => i ? 10 ** ((-100 + 72 * i / 255) / 10) : 0);
    let last = c.currentTime, low = 0, mid = 0, high = 0;
    function band(n, prev, floor, span, dt) {
      let sum = 0;
      for (let i = edges[n]; i < edges[n+1]; i++) sum += power[bins[i]];
      const target = clamp((10 * Math.log10(sum + 1e-14) - floor) / span);
      return prev + (target - prev) * (1 - Math.exp(-dt / (target > prev ? .046 : .175)));
    }
    return () => {
      const now = c.currentTime, dt = now - last;
      last = now;
      fft.getByteFrequencyData(bins);
      fft.getFloatTimeDomainData(pcm);
      low = band(0, low, -52, 23, dt);
      mid = band(1, mid, -65, 26, dt);
      high = band(2, high, -66, 29, dt);
      let sq = 0;
      for (let i = 0; i < pcm.length; i++) sq += pcm[i] * pcm[i];
      return {low, mid, high, bins, db:10 * Math.log10(sq / pcm.length + 1e-12), rate};
    };
  }

  window.SpectralAudio = class SpectralAudio {
    start(muted = false) {
      if (this.c && this.c.state !== 'closed') {
        this.mute(muted);
        if (this.c.state === 'suspended') return this.resume();
        return Promise.resolve(true);
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return Promise.resolve(false);
      try {
        const c = this.c = new AC();
        const ready = c.resume().then(() => this.c === c && c.state === 'running', () => false);
        const fft = c.createAnalyser(), out = this.out = gain(c, muted ? 0 : 1);
        fft.connect(out); out.connect(c.destination);
        this.measure = meter(c, fft);
        // Optional, already decoded AudioBuffers. All three required; no fetch at run time.
        const stems = window.TrueSpectralStems;
        const names = ['wind','insects','birdsong'];
        let tick;
        if(stems && names.every(key => stems[key] instanceof AudioBuffer)) {
          const t=c.currentTime;
          names.forEach((k,i)=>{
            const s=c.createBufferSource(), v=gain(c,0); s.buffer=stems[k]; s.loop=true;
            s.connect(v); v.connect(fft); const at=t+[0,1,1.7][i];
            v.gain.setValueAtTime(0,at); v.gain.linearRampToValueAtTime([.3,.18,.16][i],at+.8);s.start(at);
          }); tick=()=>{};
        } else tick=scene(c, fft);
        this.paused = false;
        tick();
        this.timer = setInterval(() => { if (c.state === 'running') tick(); }, 225);
        return ready;
      } catch (_) {
        this.stop();
        return Promise.resolve(false);
      }
    }
    mute(value) {
      if (!this.out) return;
      const param = this.out.gain, t = this.c.currentTime;
      param.setTargetAtTime(value ? 0 : 1, t, .018);
    }
    read() {
      return !this.paused && this.c && this.c.state === 'running' ? this.measure() : null;
    }
    suspend() {
      this.paused = true;
      return this.c && this.c.state === 'running' && this.c.suspend().catch(() => false);
    }
    resume() {
      this.paused = false;
      return this.c && this.c.resume().then(() => true, () => false);
    }
    stop() {
      clearInterval(this.timer);
      const c = this.c;
      this.c = this.measure = this.out = null;
      if (c && c.state !== 'closed') return c.close().catch(() => false);
    }
  };
})();
