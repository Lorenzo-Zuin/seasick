/** Tutti i suoni sono sintetizzati al momento: nessun file audio da scaricare. */
type Wave = OscillatorType;

interface Tone {
  f: number;
  to?: number;
  at?: number;
  d?: number;
  v?: number;
  type?: Wave;
  vib?: number;
}

interface Hiss {
  f?: number;
  to?: number;
  at?: number;
  d?: number;
  v?: number;
  q?: number;
  type?: BiquadFilterType;
}

class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  on = localStorage.getItem('suono') !== 'no';

  /** I browser accettano l'audio solo dopo un gesto dell'utente. */
  wake(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = this.on ? 0.55 : 0;
    const comp = ctx.createDynamicsCompressor();
    this.out.connect(comp).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.sea();
  }

  toggle(): boolean {
    this.on = !this.on;
    localStorage.setItem('suono', this.on ? 'si' : 'no');
    if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 0.55 : 0, this.ctx.currentTime, 0.05);
    return this.on;
  }

  private sea(): void {
    const c = this.ctx!;
    for (const [freq, speed, vol] of [[420, 0.11, 0.05], [900, 0.17, 0.018]]) {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = freq;
      const g = c.createGain();
      g.gain.value = vol;
      const lfo = c.createOscillator();
      lfo.frequency.value = speed;
      const depth = c.createGain();
      depth.gain.value = vol * 0.7;
      lfo.connect(depth).connect(g.gain);
      src.connect(f).connect(g).connect(this.out);
      src.start();
      lfo.start();
    }
  }

  private tone({ f, to = f, at = 0, d = 0.2, v = 0.2, type = 'sine', vib = 0 }: Tone): void {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    if (vib) {
      const l = c.createOscillator();
      const lg = c.createGain();
      l.frequency.value = vib;
      lg.gain.value = f * 0.04;
      l.connect(lg).connect(o.frequency);
      l.start(t);
      l.stop(t + d);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.02, d / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + d + 0.02);
  }

  private hiss({ f = 1000, to = f, at = 0, d = 0.4, v = 0.3, q = 0.8, type = 'bandpass' }: Hiss): void {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const b = c.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(b).connect(g).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + d + 0.02);
  }

  private tune(notes: string, step: number, type: Wave, v: number, at = 0): void {
    const base: Record<string, number> = { c: 261.6, d: 293.7, e: 329.6, f: 349.2, g: 392, a: 440, b: 493.9 };
    notes.split(' ').forEach((n, i) => {
      if (n === '-') return;
      const oct = Number(n.at(-1));
      const sharp = n.includes('#') ? 1.05946 : 1;
      this.tone({ f: base[n[0]] * sharp * 2 ** (oct - 4), at: at + i * step, d: step * 1.7, v, type });
    });
  }

  private quack(at = 0, v = 0.25, p = 1): void {
    this.tone({ f: 620 * p, to: 330 * p, at, d: 0.13, v, type: 'sawtooth' });
    this.tone({ f: 940 * p, to: 520 * p, at, d: 0.1, v: v * 0.5, type: 'square' });
  }

  play(id: string, power = 1): void {
    // La campana serve proprio a chi sta guardando altrove.
    if (!this.ctx || !this.on || (document.hidden && id !== 'campana')) return;
    const r = 0.92 + Math.random() * 0.16;
    switch (id) {
      case 'click': return this.tone({ f: 640 * r, to: 880, d: 0.07, v: 0.12, type: 'triangle' });
      case 'pop': return this.tone({ f: 300 * r, to: 900, d: 0.1, v: 0.2 });
      case 'presa': return this.tone({ f: 420, to: 560, d: 0.08, v: 0.14, type: 'triangle' });
      case 'gira': return this.hiss({ f: 700, to: 2200, d: 0.16, v: 0.16 });
      case 'no': return void [0, 0.11].forEach((at) => this.tone({ f: 190, to: 150, at, d: 0.1, v: 0.18, type: 'square' }));
      case 'mira': return this.tone({ f: 1150, d: 0.035, v: 0.045, type: 'triangle' });
      case 'splash':
        this.hiss({ f: 1500 * r, to: 340, d: 0.62, v: 0.5 * power, q: 0.5 });
        return this.tone({ f: 260 * r, to: 80, d: 0.2, v: 0.25 * power });
      case 'emersione':
        this.hiss({ f: 300, to: 1600, d: 0.8, v: 0.4, q: 0.6 });
        return this.tone({ f: 80, to: 240, d: 0.7, v: 0.22 });
      case 'boom':
      case 'quack-boom':
        this.hiss({ f: 900, to: 60, d: 0.85, v: 0.85 * power, q: 0.3, type: 'lowpass' });
        this.tone({ f: 150, to: 34, d: 0.6, v: 0.65 * power });
        if (id === 'quack-boom') this.quack(0.12, 0.3, 1.5);
        return;
      case 'affonda':
        this.tone({ f: 420, to: 70, at: 0.1, d: 1.4, v: 0.24, type: 'triangle', vib: 7 });
        for (let i = 0; i < 9; i++) this.tone({ f: 260 + Math.random() * 420, to: 760, at: 0.7 + i * 0.11, d: 0.07, v: 0.1 });
        return;
      case 'quack': return this.quack(0, 0.22, r);
      case 'gabbiano':
        return void [0, 0.2, 0.36].forEach((at) => this.tone({ f: 1250 * r, to: 780, at, d: 0.17, v: 0.13, type: 'sawtooth', vib: 26 }));
      case 'balena': return void (this.tone({ f: 170, to: 330, d: 1.1, v: 0.2, vib: 5 }), this.tone({ f: 330, to: 120, at: 1, d: 1.4, v: 0.2, vib: 5 }), this.hiss({ f: 2400, to: 900, d: 1, v: 0.12 }));
      case 'tappo': return void (this.tone({ f: 380, to: 1300, d: 0.06, v: 0.35 }), this.hiss({ f: 2600, to: 700, at: 0.05, d: 0.35, v: 0.16 }));
      case 'fuoco':
        this.tone({ f: 500, to: 1500, d: 0.3, v: 0.05 });
        return this.hiss({ f: 1400 * r, to: 120, at: 0.25, d: 0.7, v: 0.32, q: 0.4 });
      case 'turno': return this.tune('g5 c6', 0.1, 'triangle', 0.16);
      case 'inizio': return this.tune('c4 c4 g4 - e4 g4 c5', 0.12, 'square', 0.08);
      case 'vittoria':
        this.tune('c5 c5 c5 e5 g5 - e5 g5 - c6', 0.13, 'square', 0.09);
        return this.tune('c4 - g3 - c4 - g3 - c4 c3', 0.13, 'triangle', 0.18);
      case 'sconfitta': return void ['d5', 'c#5', 'c5', 'b4'].forEach((n, i) => this.tune(n, i === 3 ? 0.75 : 0.3, 'sawtooth', 0.09, i * 0.42));
      case 'egg': return this.tune('e5 g5 b5 e6 g6', 0.07, 'triangle', 0.14);
      case 'kraken': return void (this.tone({ f: 62, to: 44, d: 2.4, v: 0.5, type: 'sawtooth', vib: 9 }), this.hiss({ f: 160, to: 90, d: 2.2, v: 0.5, type: 'lowpass' }));
      case 'brindisi': return void ([0, 0.3].forEach((at) => (this.tone({ f: 2300, at, d: 0.7, v: 0.13 }), this.tone({ f: 3460, at, d: 0.5, v: 0.07 }))), this.tune('g4 c5 e5 g5 e5 c5 g5 e5 c5', 0.17, 'triangle', 0.11, 0.6));
      case 'sirena': return void [0, 1.7].forEach((at) => (this.tone({ f: 220, to: 560, at, d: 0.9, v: 0.16, type: 'triangle' }), this.tone({ f: 560, to: 220, at: at + 0.8, d: 0.9, v: 0.16, type: 'triangle' })));
      case 'cocco': return this.tune('g4 g4 e4 - g4 g4 e4 - a4 g4 e4 d4 c4', 0.17, 'triangle', 0.16);
      case 'ufo': return void this.tone({ f: 520, to: 760, d: 4, v: 0.1, vib: 6 });
      case 'campanelle': return void Array.from({ length: 22 }, (_, i) => this.tone({ f: i % 2 ? 3100 : 2700, at: i * 0.15, d: 0.12, v: 0.07 }));
      case 'applausi': return void Array.from({ length: 120 }, () => this.hiss({ f: 1300 + Math.random() * 900, at: Math.random() * 3.6, d: 0.05, v: 0.17, q: 1.4 }));
      case 'russare': return void [0, 1.5].forEach((at) => (this.hiss({ f: 190, to: 320, at, d: 0.7, v: 0.3, q: 4 }), this.tone({ f: 900, to: 500, at: at + 0.8, d: 0.45, v: 0.06 })));
      case 'disco': return this.disco();
      case 'campana': return void [0, 0.28].forEach((at) => [1, 2.76, 5.4].forEach((k, i) => this.tone({ f: 880 * k, at, d: 1.3 / (i + 1), v: 0.22 / (i + 1) })));
      case 'foto': return void (this.hiss({ f: 3800, to: 1500, d: 0.06, v: 0.5, q: 1.2 }), this.hiss({ f: 2600, to: 900, at: 0.13, d: 0.08, v: 0.4, q: 1.2 }));
      case 'fretta': return void [0, 0.5, 1].forEach((at) => (this.tone({ f: 1250, at, d: 0.05, v: 0.13, type: 'square' }), this.tone({ f: 900, at: at + 0.25, d: 0.05, v: 0.1, type: 'square' })));
      case 'sonar': return void [0, 0.16, 0.32].forEach((at, i) => this.tone({ f: 1480, to: 1420, at, d: 0.5, v: 0.17 / (i * 2.2 + 1) }));
      case 'catena':
        for (let i = 0; i < 11; i++) this.tone({ f: 2100 + Math.random() * 1700, at: i * 0.085, d: 0.06, v: 0.07, type: 'square' });
        return this.hiss({ f: 500, to: 120, d: 0.3, v: 0.5, type: 'lowpass' });
      case 'marea':
        this.tone({ f: 220, to: 560, d: 0.9, v: 0.14, type: 'triangle' });
        this.tone({ f: 560, to: 220, at: 0.8, d: 0.9, v: 0.14, type: 'triangle' });
        return this.hiss({ f: 260, to: 900, at: 0.3, d: 2.6, v: 0.4, q: 0.5 });
      case 'gnam': return void [0, 0.19, 0.38, 0.62].forEach((at) => (this.hiss({ f: 2300, to: 700, at, d: 0.11, v: 0.45, q: 1.6 }), this.tone({ f: 190, to: 90, at, d: 0.1, v: 0.25 })));
      case 'papera': return void [0, 0.18, 0.36, 0.62, 0.74, 0.86].forEach((at, i) => this.quack(at, 0.24, i > 2 ? 1.5 : 1));
      case 'salta': return void [0, 0.16, 0.32].forEach((at, i) => this.tone({ f: 260 - i * 40, to: 620 - i * 120, at, d: 0.16, v: 0.2, type: 'triangle' }));
    }
    if (!id.startsWith('lancio-')) return;
    switch (id.slice(7)) {
      case 'galattica': return void [0, 0.09].forEach((at) => this.tone({ f: 1900, to: 180, at, d: 0.26, v: 0.16, type: 'sawtooth' }));
      case 'paperelle': return void [0, 0.22, 0.44].forEach((at) => this.quack(at, 0.16, 1 + at));
      case 'gomma': return void (this.tone({ f: 130, to: 520, d: 0.55, v: 0.2, type: 'sawtooth' }), this.tone({ f: 520, to: 190, at: 0.55, d: 0.4, v: 0.2, type: 'sawtooth' }));
      case 'aeroplanino': return this.hiss({ f: 2600, to: 1200, d: 0.9, v: 0.12 });
      case 'bombardiere': return void (this.hiss({ f: 220, to: 420, d: 0.9, v: 0.4, type: 'lowpass' }), this.tone({ f: 1700, to: 420, d: 0.9, v: 0.12 }));
      default:
        this.hiss({ f: 500, to: 120, d: 0.25, v: 0.45, type: 'lowpass' });
        this.tone({ f: 1500 * r, to: 480, at: 0.08, d: 0.8, v: 0.085 });
    }
  }

  private disco(): void {
    const beat = 0.238;
    for (let i = 0; i < 60; i++) {
      const at = i * beat;
      if (i % 2 === 0) this.tone({ f: 150, to: 42, at, d: 0.17, v: 0.5 });
      else this.hiss({ f: 7000, at, d: 0.07, v: 0.13, type: 'highpass' });
      if (i % 4 === 2) this.hiss({ f: 1900, to: 900, at, d: 0.14, v: 0.25 });
      const bass = [110, 110, 220, 110, 87.3, 87.3, 174.6, 87.3, 130.8, 130.8, 261.6, 130.8, 98, 98, 196, 98][i % 16];
      this.tone({ f: bass, at, d: beat * 0.8, v: 0.15, type: 'sawtooth' });
      if (i % 8 === 0) for (const m of [2, 2.4, 3]) this.tone({ f: [110, 87.3, 130.8, 98][(i / 4) % 4 | 0] * m * 2, at: at + beat, d: 0.22, v: 0.05, type: 'square' });
    }
  }
}

export const sound = new Sound();
