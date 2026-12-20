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

  playKeyClick(isEnter = false): void {
    if (!this.state.typewriterClicks || this.state.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = isEnter ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isEnter ? 620 : 1200 + Math.random() * 260, now);
    osc.frequency.exponentialRampToValueAtTime(isEnter ? 220 : 280, now + (isEnter ? 0.07 : 0.022));
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(isEnter ? 0.08 : 0.045, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (isEnter ? 0.075 : 0.026));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isEnter ? 0.08 : 0.03));
  }
}

export const ambientAudio = new AmbientAudioEngine();
