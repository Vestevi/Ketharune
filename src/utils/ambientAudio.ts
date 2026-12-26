/**
 * Hybrid Ambient Audio Engine:
 * - Uses bundled 10-minute real MP3 recordings for cafe, rain, and fireplace (/audio/ambient/*.mp3)
 *   with smooth looping and graceful fallback to Web Audio synthesis if audio element fails.
 * - Uses pure Web Audio API for deep brown focus noise and typewriter key clicks.
 */

export type AmbientChannelId = 'rain' | 'cafe' | 'fireplace' | 'brown';

export interface AmbientState {
  muted: boolean;
  typewriterClicks: boolean;
  masterVolume: number; // 0..1
  volumes: Record<AmbientChannelId, number>; // 0..1
}

export interface AmbientPreset {
  id: string;
  label: string;
  volumes: Record<AmbientChannelId, number>;
}

export const AMBIENT_PRESETS: AmbientPreset[] = [
  {
    id: 'rainy-cafe',
    label: 'Дождливая кофейня',
    volumes: { rain: 0.45, cafe: 0.4, fireplace: 0, brown: 0.1 },
  },
  {
    id: 'night-hearth',
    label: 'Ночной камин',
    volumes: { rain: 0.25, cafe: 0, fireplace: 0.65, brown: 0 },
  },
  {
    id: 'deep-focus',
    label: 'Глубокий фокус',
    volumes: { rain: 0.2, cafe: 0, fireplace: 0, brown: 0.55 },
  },
  {
    id: 'silence',
    label: 'Тишина',
    volumes: { rain: 0, cafe: 0, fireplace: 0, brown: 0 },
  },
];

export const AMBIENT_STORAGE_KEY = 'ketharune.ambient.v1';

export const AMBIENT_MP3_SOURCES: Partial<Record<AmbientChannelId, string>> = {
  cafe: '/audio/ambient/cafe.mp3',
  rain: '/audio/ambient/rain.mp3',
  fireplace: '/audio/ambient/fireplace.mp3',
};

export const DEFAULT_AMBIENT_STATE: AmbientState = {
  muted: false,
  typewriterClicks: false,
  masterVolume: 0.7,
  volumes: {
    rain: 0,
    cafe: 0,
    fireplace: 0,
    brown: 0,
  },
};

export function loadAmbientState(): AmbientState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_AMBIENT_STATE, volumes: { ...DEFAULT_AMBIENT_STATE.volumes } };
    }
    const raw = window.localStorage.getItem(AMBIENT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AMBIENT_STATE, volumes: { ...DEFAULT_AMBIENT_STATE.volumes } };
    const parsed = JSON.parse(raw) as Partial<AmbientState>;
    const clamp = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
    return {
      muted: Boolean(parsed.muted),
      typewriterClicks: Boolean(parsed.typewriterClicks),
      masterVolume: typeof parsed.masterVolume === 'number' && Number.isFinite(parsed.masterVolume)
        ? Math.max(0, Math.min(1, parsed.masterVolume))
        : 0.7,
      volumes: {
        rain: clamp(parsed.volumes?.rain),
        cafe: clamp(parsed.volumes?.cafe),
        fireplace: clamp(parsed.volumes?.fireplace),
        brown: clamp(parsed.volumes?.brown),
      },
    };
  } catch {
    return { ...DEFAULT_AMBIENT_STATE, volumes: { ...DEFAULT_AMBIENT_STATE.volumes } };
  }
}

function saveAmbientState(state: AmbientState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AMBIENT_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage quota errors
  }
}

interface RunningSynthChannel {
  kind: 'synth';
  gain: GainNode;
  stop: () => void;
}

interface RunningMp3Channel {
  kind: 'mp3';
  audio: HTMLAudioElement;
  setVolume: (v: number) => void;
  stop: () => void;
}

type RunningChannel = RunningSynthChannel | RunningMp3Channel;

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private clickNoiseBuf: AudioBuffer | null = null;
  private lastClickMs = 0;
  private channels = new Map<AmbientChannelId, RunningChannel>();
  private state: AmbientState = loadAmbientState();
  private listeners = new Set<() => void>();

  getState(): AmbientState {
    return this.state;
  }

  isAnyActive(): boolean {
    if (this.state.muted) return false;
    return Object.values(this.state.volumes).some((v) => v > 0.01);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    saveAmbientState(this.state);
    this.listeners.forEach((fn) => fn());
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.state.muted ? 0 : this.state.masterVolume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number, color: 'white' | 'pink' | 'brown'): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (color === 'white') {
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      } else if (color === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
      } else {
        let last = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.2;
        }
      }
    }
    return buffer;
  }

  private startMp3Channel(id: AmbientChannelId, src: string, volume: number): boolean {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return false;
    const existing = this.channels.get(id);
    const effective = this.state.muted ? 0 : Math.max(0, Math.min(1, volume * this.state.masterVolume));
    if (existing?.kind === 'mp3') {
      existing.setVolume(effective);
      if (existing.audio.paused && !this.state.muted && volume > 0.01) {
        void existing.audio.play().catch(() => {});
      }
      return true;
    }

    try {
      const audio = new Audio(src);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = effective;

      const onError = () => {
        if (this.channels.get(id)?.kind === 'mp3') {
          this.stopChannel(id);
          const currentVol = this.state.volumes[id] ?? 0;
          if (currentVol > 0.01) {
            this.startSynthChannel(id, currentVol);
          }
        }
      };
      audio.addEventListener('error', onError, { once: true });

      const ch: RunningMp3Channel = {
        kind: 'mp3',
        audio,
        setVolume: (v: number) => {
          audio.volume = Math.max(0, Math.min(1, v));
        },
        stop: () => {
          audio.removeEventListener('error', onError);
          try {
            audio.pause();
            audio.currentTime = 0;
            audio.src = '';
          } catch {
            /* ignore */
          }
        },
      };

      this.channels.set(id, ch);
      if (!this.state.muted) {
        void audio.play().catch(() => {
          // Autoplay may require gesture; stays ready on next interaction
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  private startSynthChannel(id: AmbientChannelId, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const existing = this.channels.get(id);
    if (existing?.kind === 'synth') {
      existing.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.08);
      return;
    }

    const chGain = ctx.createGain();
    chGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    chGain.gain.setTargetAtTime(volume, ctx.currentTime, 0.12);
    chGain.connect(this.master);

    const nodes: AudioNode[] = [chGain];
    const sources: AudioBufferSourceNode[] = [];
    let intervalId: ReturnType<typeof setInterval> | null = null;

    if (id === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4, 'pink');
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1350;
      bp.Q.value = 0.45;
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 4000;
      shelf.gain.value = -6;
      src.connect(bp);
      bp.connect(shelf);
      shelf.connect(chGain);
      src.start();
      sources.push(src);
      nodes.push(bp, shelf);
    } else if (id === 'brown') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4, 'brown');
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      src.connect(lp);
      lp.connect(chGain);
      src.start();
      sources.push(src);
      nodes.push(lp);
    } else if (id === 'cafe') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 5, 'pink');
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650;
      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.value = 320;
      peak.gain.value = 5;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.23;
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();
      src.connect(lp);
      lp.connect(peak);
      peak.connect(chGain);
      src.start();
      sources.push(src);
      nodes.push(lp, peak, lfo, lfoGain);
    } else if (id === 'fireplace') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4, 'brown');
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 210;
      src.connect(lp);
      lp.connect(chGain);
      src.start();
      sources.push(src);
      nodes.push(lp);

      intervalId = setInterval(() => {
        if (!this.ctx || this.state.muted || (this.state.volumes.fireplace ?? 0) <= 0.01) return;
        if (Math.random() > 0.42) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1800 + Math.random() * 2400;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(900 + Math.random() * 2200, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(0.09 + Math.random() * 0.12, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        osc.connect(hp);
        hp.connect(g);
        g.connect(chGain);
        osc.start(now);
        osc.stop(now + 0.036);
      }, 170);
    }

    this.channels.set(id, {
      kind: 'synth',
      gain: chGain,
      stop: () => {
        if (intervalId) clearInterval(intervalId);
        sources.forEach((s) => {
          try { s.stop(); } catch { /* ignore */ }
        });
        nodes.forEach((n) => {
          try { n.disconnect(); } catch { /* ignore */ }
        });
      },
    });
  }

  private startChannel(id: AmbientChannelId, volume: number): void {
    const mp3Src = AMBIENT_MP3_SOURCES[id];
    if (mp3Src && this.startMp3Channel(id, mp3Src, volume)) {
      return;
    }
    this.startSynthChannel(id, volume);
  }

  private stopChannel(id: AmbientChannelId): void {
    const ch = this.channels.get(id);
    if (!ch) return;
    ch.stop();
    this.channels.delete(id);
  }

  setVolume(id: AmbientChannelId, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.state = {
      ...this.state,
      muted: clamped > 0 ? false : this.state.muted,
      volumes: { ...this.state.volumes, [id]: clamped },
    };
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.state.muted ? 0 : this.state.masterVolume, this.ctx.currentTime, 0.06);
    }
    if (clamped > 0.01) {
      this.startChannel(id, clamped);
    } else {
      this.stopChannel(id);
    }
    this.emit();
  }

  setMasterVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.state = { ...this.state, masterVolume: clamped };
    (Object.keys(this.state.volumes) as AmbientChannelId[]).forEach((id) => {
      const v = this.state.volumes[id];
      const existing = this.channels.get(id);
      if (existing?.kind === 'mp3') {
        existing.setVolume(this.state.muted ? 0 : Math.max(0, Math.min(1, v * clamped)));
      }
    });
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.state.muted ? 0 : clamped, this.ctx.currentTime, 0.06);
    }
    this.emit();
  }

  applyPreset(presetId: string): void {
    const preset = AMBIENT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (preset.id === 'silence') {
      this.stopAll();
      return;
    }
    this.state = {
      ...this.state,
      muted: false,
      volumes: { ...preset.volumes },
    };
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.state.masterVolume, this.ctx.currentTime, 0.06);
    }
    (Object.keys(preset.volumes) as AmbientChannelId[]).forEach((id) => {
      const v = preset.volumes[id];
      if (v > 0.01) this.startChannel(id, v);
      else this.stopChannel(id);
    });
    this.emit();
  }

  setMuted(muted: boolean): void {
    this.state = { ...this.state, muted };
    (Object.keys(this.state.volumes) as AmbientChannelId[]).forEach((id) => {
      const v = this.state.volumes[id];
      const existing = this.channels.get(id);
      if (existing?.kind === 'mp3') {
        existing.setVolume(muted ? 0 : Math.max(0, Math.min(1, v * this.state.masterVolume)));
        if (muted) {
          try { existing.audio.pause(); } catch { /* ignore */ }
        } else if (v > 0.01) {
          void existing.audio.play().catch(() => {});
        }
      } else if (!muted && v > 0.01) {
        this.startChannel(id, v);
      }
    });
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : this.state.masterVolume, this.ctx.currentTime, 0.08);
    }
    this.emit();
  }

  stopAll(): void {
    (Object.keys(this.state.volumes) as AmbientChannelId[]).forEach((id) => this.stopChannel(id));
    this.state = {
      ...this.state,
      volumes: { rain: 0, cafe: 0, fireplace: 0, brown: 0 },
    };
    this.emit();
  }

  setTypewriterClicks(enabled: boolean): void {
    this.state = { ...this.state, typewriterClicks: enabled };
    if (enabled) this.ensureContext();
    this.emit();
  }

  private ensureClickNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.clickNoiseBuf && this.clickNoiseBuf.sampleRate === ctx.sampleRate) {
      return this.clickNoiseBuf;
    }
    const len = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.clickNoiseBuf = buf;
    return buf;
  }

  playKeyClick(kind: 'char' | 'space' | 'backspace' | 'enter' | boolean = 'char'): void {
    if (!this.state.typewriterClicks || this.state.muted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastClickMs < 24) return;
    this.lastClickMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const mode: 'char' | 'space' | 'backspace' | 'enter' =
      typeof kind === 'boolean' ? (kind ? 'enter' : 'char') : kind;

    const now = ctx.currentTime;
    const noiseBuf = this.ensureClickNoiseBuffer(ctx);
    const volScale = Math.max(0.35, Math.min(1, this.state.masterVolume));

    const out = ctx.createGain();
    out.gain.value = volScale;
    out.connect(ctx.destination);

    const playNoiseBurst = (
      offset: number,
      duration: number,
      filterType: BiquadFilterType,
      freqStart: number,
      freqEnd: number,
      q: number,
      gainPeak: number,
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freqStart, now + offset);
      if (freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + offset + duration);
      }
      filter.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(gainPeak, now + offset + 0.0012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      const startOffset = Math.random() * Math.max(0.01, noiseBuf.duration - duration - 0.01);
      src.start(now + offset, startOffset, duration + 0.01);
      src.stop(now + offset + duration + 0.012);
    };

    const playThud = (
      offset: number,
      duration: number,
      freqStart: number,
      freqEnd: number,
      gainPeak: number,
      type: OscillatorType = 'triangle',
    ) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + offset);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + offset + duration);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(gainPeak, now + offset + 0.0018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(g);
      g.connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.008);
    };

    if (mode === 'enter') {
      // Warm, cushioned vintage typewriter carriage return (pleasant woody thump + gentle damped chime, never piercing)
      const j = 0.95 + Math.random() * 0.10;
      playNoiseBurst(0, 0.016, 'bandpass', 1150 * j, 680 * j, 1.15, 0.12);
      playThud(0, 0.032, 152 * j, 58, 0.17, 'triangle');

      // Warm low-passed mechanical bell resonance (soft and mellow, zero harsh high frequencies)
      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.setValueAtTime(1950, now);
      warmFilter.Q.value = 0.7;
      warmFilter.connect(out);

      const bellPartials: Array<[number, number, number]> = [
        [1360 + (Math.random() - 0.5) * 24, 0.034, 0.22],
        [2710 + (Math.random() - 0.5) * 36, 0.009, 0.11],
      ];
      for (const [freq, amp, dur] of bellPartials) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + 0.010);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + 0.010);
        g.gain.linearRampToValueAtTime(amp, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.010 + dur);
        osc.connect(g);
        g.connect(warmFilter);
        osc.start(now + 0.010);
        osc.stop(now + 0.02 + dur);
      }

      // Soft damped carriage glide + cushioned stop thud
      playNoiseBurst(0.045, 0.080, 'bandpass', 880 * j, 1380 * j, 1.5, 0.055);
      playNoiseBurst(0.130, 0.014, 'bandpass', 1050 * j, 620 * j, 1.2, 0.09);
      playThud(0.130, 0.026, 126 * j, 52, 0.12, 'triangle');
      return;
    }

    if (mode === 'space') {
      // Heavy hollow wooden/metal spacebar clunk
      const jitter = 0.92 + Math.random() * 0.16;
      playNoiseBurst(0, 0.020, 'bandpass', 1280 * jitter, 680 * jitter, 1.1, 0.20);
      playThud(0, 0.036, 146 * jitter, 58, 0.24, 'triangle');
      playNoiseBurst(0.030, 0.010, 'highpass', 2400 * jitter, 2400 * jitter, 0.9, 0.07);
      return;
    }

    if (mode === 'backspace') {
      // Crisp escapement ratchet reverse click
      const jitter = 0.93 + Math.random() * 0.14;
      playNoiseBurst(0, 0.011, 'bandpass', 3100 * jitter, 2200 * jitter, 2.2, 0.19);
      playThud(0, 0.020, 310 * jitter, 132, 0.11, 'triangle');
      return;
    }

    // Regular mechanical keystroke: 3-layer strike (metal typebar + platen thud + spring return)
    const j = 0.88 + Math.random() * 0.24;
    const amp = 0.86 + Math.random() * 0.26;
    playNoiseBurst(0, 0.011, 'bandpass', 3200 * j, 1900 * j, 1.85, 0.26 * amp);
    playThud(0, 0.024, 228 * j, 76, 0.18 * amp, 'triangle');
    playNoiseBurst(0.021, 0.008, 'highpass', 3700 * j, 3700 * j, 0.9, 0.08 * amp);
  }
}

export const ambientAudio = new AmbientAudioEngine();
