import { LOFI_HIP_HOP_PLAYLIST, LOFI_PLAYLIST_NAME, type BuiltinMusicTrack } from '../data/lofiPlaylist.ts';
import { ambientAudio } from './ambientAudio.ts';

export type PlaylistId = 'lofi' | 'favorites' | 'custom' | `pl:${string}`;
export type RepeatMode = 'all' | 'one' | 'off';
export type EqPreset = 'flat' | 'bass' | 'vocal' | 'warm' | 'night' | 'lofi' | 'concert' | 'custom';
export type SleepTimerMode = 'off' | '15' | '30' | '45' | '60' | 'track_end';
export type EqBands5 = [number, number, number, number, number];

export const EQ_BAND_FREQS = [60, 250, 1000, 4000, 12000] as const;
export const EQ_BAND_LABELS = ['60', '250', '1k', '4k', '12k'] as const;
export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export interface CustomPlaylist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
}

export const EQ_PRESETS: Array<{ id: Exclude<EqPreset, 'custom'>; label: string; low: number; mid: number; high: number; bands: EqBands5 }> = [
  { id: 'flat', label: 'Плоский', low: 0, mid: 0, high: 0, bands: [0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Бас', low: 6, mid: -1, high: 1.5, bands: [6.5, 4, -1, 0.5, 1.5] },
  { id: 'vocal', label: 'Вокал', low: -2, mid: 4.5, high: 2, bands: [-2.5, 0.5, 4.5, 3, 1.5] },
  { id: 'warm', label: 'Тёплый', low: 3.5, mid: 1, high: -3, bands: [3.5, 2.5, 1, -1.5, -3] },
  { id: 'night', label: 'Ночной', low: -3, mid: 1.5, high: -5, bands: [-3, -1, 1.5, -2.5, -5] },
  { id: 'lofi', label: 'Лоу-фай', low: 2.5, mid: 2, high: -6, bands: [2.5, 3, 2, -3.5, -6] },
  { id: 'concert', label: 'Концерт', low: 4, mid: 1.5, high: 4, bands: [4.5, 1.5, 1, 3, 4.5] },
];

export const SLEEP_TIMER_OPTIONS: Array<{ id: SleepTimerMode; label: string }> = [
  { id: 'off', label: 'Выкл' },
  { id: '15', label: '15 мин' },
  { id: '30', label: '30 мин' },
  { id: '45', label: '45 мин' },
  { id: '60', label: '60 мин' },
  { id: 'track_end', label: 'До конца трека' },
];

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  duration: number;
  source: 'builtin' | 'custom';
  src?: string;
  fileName?: string;
  sizeBytes?: number;
  addedAt?: number;
}

export interface MusicPlayerState {
  playlistId: PlaylistId;
  trackIndex: number;
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number; // 0..1
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  customTracks: MusicTrack[];
  favoriteIds: string[];
  customPlaylists: CustomPlaylist[];
  upNextIds: string[];
  eqPreset: EqPreset;
  eqBands: EqBands5;
  loopA: number | null;
  loopB: number | null;
  sleepTimerMode: SleepTimerMode;
  sleepTimerRemainingSec: number | null;
  loading: boolean;
  error: string | null;
}

interface PersistedPlayerPrefs {
  playlistId: PlaylistId;
  trackIndex: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  favoriteIds: string[];
  customPlaylists: CustomPlaylist[];
  eqPreset: EqPreset;
  eqBands?: EqBands5;
}

interface StoredCustomRecord {
  id: string;
  title: string;
  artist: string;
  duration: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: number;
  order: number;
  blob: Blob;
}

export const MUSIC_STORAGE_KEY = 'ketharune.music.v1';
const IDB_NAME = 'ketharune_custom_music_v1';
const IDB_STORE = 'tracks';

function isValidPlaylistId(val: unknown): val is PlaylistId {
  return val === 'lofi' || val === 'favorites' || val === 'custom' || (typeof val === 'string' && val.startsWith('pl:') && val.length > 3);
}

function isValidEqPreset(val: unknown): val is EqPreset {
  return (
    val === 'flat' ||
    val === 'bass' ||
    val === 'vocal' ||
    val === 'warm' ||
    val === 'night' ||
    val === 'lofi' ||
    val === 'concert' ||
    val === 'custom'
  );
}

function sanitizeEqBands(val: unknown, preset: EqPreset): EqBands5 {
  if (Array.isArray(val) && val.length === 5 && val.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return val.map((n) => Math.max(-12, Math.min(12, n))) as EqBands5;
  }
  const found = EQ_PRESETS.find((p) => p.id === preset);
  return found ? [...found.bands] as EqBands5 : [0, 0, 0, 0, 0];
}

function loadPrefs(): PersistedPlayerPrefs {
  const defaults: PersistedPlayerPrefs = {
    playlistId: 'lofi',
    trackIndex: 0,
    volume: 0.65,
    muted: false,
    shuffle: false,
    repeat: 'all',
    playbackRate: 1,
    favoriteIds: [],
    customPlaylists: [],
    eqPreset: 'flat',
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(MUSIC_STORAGE_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<PersistedPlayerPrefs>;
    const favoriteIds = Array.isArray(p.favoriteIds)
      ? Array.from(new Set(p.favoriteIds.filter((x): x is string => typeof x === 'string' && x.length > 0)))
      : [];
    const customPlaylists = Array.isArray(p.customPlaylists)
      ? p.customPlaylists
          .filter((pl): pl is CustomPlaylist => Boolean(pl && typeof pl.id === 'string' && typeof pl.name === 'string' && Array.isArray(pl.trackIds)))
          .map((pl) => ({
            id: pl.id,
            name: pl.name.slice(0, 48),
            trackIds: pl.trackIds.filter((id): id is string => typeof id === 'string'),
            createdAt: typeof pl.createdAt === 'number' ? pl.createdAt : Date.now(),
          }))
      : [];
    return {
      playlistId: isValidPlaylistId(p.playlistId) ? p.playlistId : 'lofi',
      trackIndex: typeof p.trackIndex === 'number' && p.trackIndex >= 0 ? Math.floor(p.trackIndex) : 0,
      volume: typeof p.volume === 'number' && Number.isFinite(p.volume) ? Math.max(0, Math.min(1, p.volume)) : 0.65,
      muted: Boolean(p.muted),
      shuffle: Boolean(p.shuffle),
      repeat: p.repeat === 'one' || p.repeat === 'off' ? p.repeat : 'all',
      playbackRate: typeof p.playbackRate === 'number' && (PLAYBACK_RATES as readonly number[]).includes(p.playbackRate) ? p.playbackRate : 1,
      favoriteIds,
      customPlaylists,
      eqPreset: isValidEqPreset(p.eqPreset) ? p.eqPreset : 'flat',
      eqBands: sanitizeEqBands(p.eqBands, isValidEqPreset(p.eqPreset) ? p.eqPreset : 'flat'),
    };
  } catch {
    return defaults;
  }
}

function savePrefs(state: MusicPlayerState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload: PersistedPlayerPrefs = {
      playlistId: state.playlistId,
      trackIndex: state.trackIndex,
      volume: state.volume,
      muted: state.muted,
      shuffle: state.shuffle,
      repeat: state.repeat,
      playbackRate: state.playbackRate,
      favoriteIds: state.favoriteIds,
      customPlaylists: state.customPlaylists,
      eqPreset: state.eqPreset,
      eqBands: state.eqBands,
    };
    window.localStorage.setItem(MUSIC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota
  }
}

function openMusicDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll(): Promise<StoredCustomRecord[]> {
  const db = await openMusicDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredCustomRecord[]) || [];
        rows.sort((a, b) => (a.order ?? a.addedAt) - (b.order ?? b.addedAt));
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbPut(rec: StoredCustomRecord): Promise<void> {
  const db = await openMusicDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbGet(id: string): Promise<StoredCustomRecord | null> {
  const db = await openMusicDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve((req.result as StoredCustomRecord) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbDelete(id: string): Promise<void> {
  const db = await openMusicDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbClear(): Promise<void> {
  const db = await openMusicDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function stripAudioExtension(fileName: string): string {
  return fileName.replace(/\.(mp3|wav|ogg|flac|m4a|aac|opus|webm|wma)$/i, '').replace(/[_]+/g, ' ').trim() || fileName;
}

export function parseArtistAndTitle(rawName: string): { artist: string; title: string } {
  const clean = stripAudioExtension(rawName);
  const sep = clean.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (sep && sep[1].length <= 48 && sep[2].length >= 2) {
    return { artist: sep[1].trim(), title: sep[2].trim() };
  }
  return { artist: '', title: clean };
}

function probeAudioDuration(blob: Blob): Promise<number> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve(0);
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const a = new Audio();
    const done = (dur: number) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
      resolve(Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0);
    };
    const timer = setTimeout(() => done(0), 4000);
    a.onloadedmetadata = () => {
      clearTimeout(timer);
      done(a.duration);
    };
    a.onerror = () => {
      clearTimeout(timer);
      done(0);
    };
    a.src = url;
  });
}

export function formatTrackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getBuiltinLofiTracks(): MusicTrack[] {
  return LOFI_HIP_HOP_PLAYLIST.map((t: BuiltinMusicTrack) => ({
    id: t.id,
    title: t.title,
    artist: t.artist || LOFI_PLAYLIST_NAME,
    duration: t.duration,
    source: 'builtin' as const,
    src: t.src,
  }));
}

class MusicPlayerEngine {
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private eqNodes: BiquadFilterNode[] | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaSourceAttached = false;
  private sleepInterval: ReturnType<typeof setInterval> | null = null;
  private sleepBaseVolume: number | null = null;
  private mediaSessionWired = false;
  private objectUrls = new Map<string, string>();
  private builtinBlobUrls = new Map<string, string>();
  private pendingSeekSec: number | null = null;
  private shuffleHistory: number[] = [];
  private listeners = new Set<() => void>();
  private loadedTrackId: string | null = null;
  private state: MusicPlayerState;
  private customHydrated = false;

  constructor() {
    const prefs = loadPrefs();
    this.state = {
      playlistId: prefs.playlistId,
      trackIndex: prefs.trackIndex,
      playing: false,
      currentTime: 0,
      duration: 0,
      volume: prefs.volume,
      muted: prefs.muted,
      shuffle: prefs.shuffle,
      repeat: prefs.repeat,
      playbackRate: prefs.playbackRate,
      customTracks: [],
      favoriteIds: prefs.favoriteIds,
      customPlaylists: prefs.customPlaylists,
      upNextIds: [],
      eqPreset: prefs.eqPreset,
      eqBands: prefs.eqBands ?? sanitizeEqBands(undefined, prefs.eqPreset),
      loopA: null,
      loopB: null,
      sleepTimerMode: 'off',
      sleepTimerRemainingSec: null,
      loading: false,
      error: null,
    };
    if (typeof window !== 'undefined') {
      void this.hydrateCustomTracks();
    }
  }

  getState(): MusicPlayerState {
    return this.state;
  }

  getAllTracksMap(): Map<string, MusicTrack> {
    const map = new Map<string, MusicTrack>();
    for (const tr of getBuiltinLofiTracks()) map.set(tr.id, tr);
    for (const tr of this.state.customTracks) map.set(tr.id, tr);
    return map;
  }

  getTracks(playlistId: PlaylistId = this.state.playlistId): MusicTrack[] {
    if (playlistId === 'lofi') return getBuiltinLofiTracks();
    if (playlistId === 'custom') return this.state.customTracks;
    const map = this.getAllTracksMap();
    if (playlistId === 'favorites') {
      return this.state.favoriteIds
        .map((id) => map.get(id))
        .filter((tr): tr is MusicTrack => Boolean(tr));
    }
    if (playlistId.startsWith('pl:')) {
      const id = playlistId.slice(3);
      const pl = this.state.customPlaylists.find((p) => p.id === id);
      if (!pl) return [];
      return pl.trackIds
        .map((tid) => map.get(tid))
        .filter((tr): tr is MusicTrack => Boolean(tr));
    }
    return getBuiltinLofiTracks();
  }

  getCurrentTrack(): MusicTrack | null {
    const list = this.getTracks();
    if (list.length === 0) return null;
    const idx = Math.max(0, Math.min(list.length - 1, this.state.trackIndex));
    return list[idx] ?? null;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    if (!this.customHydrated && typeof window !== 'undefined') {
      void this.hydrateCustomTracks();
    }
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(persist = false): void {
    if (persist) savePrefs(this.state);
    this.listeners.forEach((fn) => fn());
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audio) {
      const a = new Audio();
      a.preload = 'metadata';
      a.volume = this.state.muted ? 0 : this.state.volume;
      a.playbackRate = this.state.playbackRate;

      a.addEventListener('timeupdate', () => {
        const cur = a.currentTime || 0;
        // Seamless A-B section loop repeat
        if (
          this.state.loopA !== null &&
          this.state.loopB !== null &&
          this.state.loopB > this.state.loopA + 0.4 &&
          cur >= this.state.loopB
        ) {
          try {
            a.currentTime = this.state.loopA;
          } catch {
            /* ignore */
          }
        }
        this.state = {
          ...this.state,
          currentTime: a.currentTime || 0,
          duration: Number.isFinite(a.duration) && a.duration > 0 ? a.duration : this.state.duration,
        };
        this.emit(false);
      });
      a.addEventListener('loadedmetadata', () => {
        const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : this.state.duration;
        if (this.pendingSeekSec !== null) {
          const target = Math.max(0, dur > 0 ? Math.min(dur - 0.1, this.pendingSeekSec) : this.pendingSeekSec);
          this.pendingSeekSec = null;
          try {
            a.currentTime = target;
          } catch {
            /* ignore */
          }
          this.state = { ...this.state, currentTime: target, duration: dur, loading: false };
        } else {
          this.state = { ...this.state, duration: dur, loading: false };
        }
        this.emit(false);
      });
      a.addEventListener('playing', () => {
        this.state = { ...this.state, playing: true, loading: false, error: null };
        this.emit(false);
      });
      a.addEventListener('pause', () => {
        if (!a.ended) {
          this.state = { ...this.state, playing: false };
          this.emit(false);
        }
      });
      a.addEventListener('waiting', () => {
        this.state = { ...this.state, loading: true };
        this.emit(false);
      });
      a.addEventListener('ended', () => {
        this.handleTrackEnded();
      });
      a.addEventListener('error', () => {
        this.state = { ...this.state, playing: false, loading: false, error: 'audio_load_failed' };
        this.emit(false);
      });
      this.audio = a;
      if (this.state.eqPreset !== 'flat') {
        this.applyEqToAudio(this.state.eqPreset);
      }
      this.wireMediaSession();
    }
    return this.audio;
  }

  private wireMediaSession(): void {
    if (this.mediaSessionWired || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    this.mediaSessionWired = true;
    try {
      const ms = navigator.mediaSession;
      ms.setActionHandler('play', () => { void this.play(); });
      ms.setActionHandler('pause', () => { this.pause(); });
      ms.setActionHandler('previoustrack', () => { void this.prev(); });
      ms.setActionHandler('nexttrack', () => { void this.next(); });
      ms.setActionHandler('seekbackward', (details) => { this.seekBy(-(details?.seekOffset || 10)); });
      ms.setActionHandler('seekforward', (details) => { this.seekBy(details?.seekOffset || 10); });
      ms.setActionHandler('seekto', (details) => {
        if (typeof details?.seekTime === 'number') this.seek(details.seekTime);
      });
    } catch {
      // ignore unsupported handlers
    }
  }

  private updateMediaSessionMetadata(track: MusicTrack | null): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const ms = navigator.mediaSession;
      if (track && typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist || LOFI_PLAYLIST_NAME,
          album: 'Ketharune Studio',
        });
      }
      ms.playbackState = this.state.playing ? 'playing' : 'paused';
    } catch {
      // ignore
    }
  }

  private ensureWebAudioChain(): void {
    if (!this.audio || this.mediaSourceAttached) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = this.audioCtx || new AC();
      this.audioCtx = ctx;
      const source = ctx.createMediaElementSource(this.audio);
      const filters: BiquadFilterNode[] = EQ_BAND_FREQS.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_BAND_FREQS.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = idx === 0 || idx === EQ_BAND_FREQS.length - 1 ? 0.7 : 1.1;
        f.gain.value = this.state.eqBands[idx] ?? 0;
        return f;
      });
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      let prev: AudioNode = source;
      for (const f of filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(analyser);
      analyser.connect(ctx.destination);
      this.eqNodes = filters;
      this.analyser = analyser;
      this.mediaSourceAttached = true;
    } catch {
      // Gracefully ignore CORS/WebAudio restrictions so playback never breaks
    }
  }

  private applyEqBandsToAudio(bands: EqBands5): void {
    if (!this.audio) return;
    const isAllZero = bands.every((g) => Math.abs(g) < 0.05);
    if (isAllZero && !this.mediaSourceAttached) return;
    this.ensureWebAudioChain();
    if (this.audioCtx?.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    if (this.eqNodes && this.audioCtx) {
      const t = this.audioCtx.currentTime;
      for (let i = 0; i < this.eqNodes.length; i++) {
        this.eqNodes[i].gain.setTargetAtTime(bands[i] ?? 0, t, 0.04);
      }
    }
  }

  private applyEqToAudio(preset: EqPreset): void {
    const def = EQ_PRESETS.find((e) => e.id === preset);
    const bands: EqBands5 = def ? [...def.bands] as EqBands5 : this.state.eqBands;
    this.applyEqBandsToAudio(bands);
  }

  /**
   * Reads real-time FFT frequency magnitudes (0..255) into `out` for live spectrum rendering.
   * Connects the analyser lazily only while actively playing.
   */
  getFrequencyData(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.state.playing || !this.audio) return false;
    if (!this.analyser && this.audio.src.startsWith('blob:')) {
      this.ensureWebAudioChain();
    }
    if (!this.analyser) return false;
    try {
      this.analyser.getByteFrequencyData(out);
      return true;
    } catch {
      return false;
    }
  }

  private async hydrateCustomTracks(): Promise<void> {
    if (this.customHydrated) return;
    this.customHydrated = true;
    const rows = await idbGetAll();
    const tracks: MusicTrack[] = rows.map((r) => ({
      id: r.id,
      title: r.title,
      artist: r.artist,
      duration: r.duration,
      source: 'custom',
      fileName: r.fileName,
      sizeBytes: r.sizeBytes,
      addedAt: r.addedAt,
    }));
    this.state = { ...this.state, customTracks: tracks };
    if (this.state.playlistId === 'custom' && tracks.length === 0) {
      this.state = { ...this.state, playlistId: 'lofi', trackIndex: 0 };
    }
    this.emit(false);
  }

  private async resolveTrackUrl(track: MusicTrack): Promise<string | null> {
    if (track.source === 'builtin') {
      if (!track.src) return null;
      // Convert bundled MP3s into local blob: URLs (6-track LRU cache) so scrubbing/seeking works
      // instantaneously in Tauri WebView2 & Android WebView even without HTTP 206 Range responses!
      const cachedBlob = this.builtinBlobUrls.get(track.id);
      if (cachedBlob) {
        this.builtinBlobUrls.delete(track.id);
        this.builtinBlobUrls.set(track.id, cachedBlob);
        return cachedBlob;
      }
      if (typeof fetch === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        try {
          const resp = await fetch(track.src);
          if (resp.ok) {
            const blob = await resp.blob();
            const blobUrl = URL.createObjectURL(blob);
            this.builtinBlobUrls.set(track.id, blobUrl);
            if (this.builtinBlobUrls.size > 6) {
              const oldestKey = this.builtinBlobUrls.keys().next().value;
              if (oldestKey) {
                const oldUrl = this.builtinBlobUrls.get(oldestKey);
                this.builtinBlobUrls.delete(oldestKey);
                if (oldUrl) {
                  try { URL.revokeObjectURL(oldUrl); } catch { /* ignore */ }
                }
              }
            }
            return blobUrl;
          }
        } catch {
          // fall back to direct URL
        }
      }
      return track.src;
    }
    const cached = this.objectUrls.get(track.id);
    if (cached) return cached;
    const rec = await idbGet(track.id);
    if (!rec?.blob) return null;
    const url = URL.createObjectURL(rec.blob);
    this.objectUrls.set(track.id, url);
    return url;
  }

  private async loadTrack(track: MusicTrack, autoPlay: boolean, preserveSeek = false): Promise<void> {
    const audio = this.ensureAudio();
    if (!audio) return;
    const keepTime = preserveSeek ? (this.pendingSeekSec ?? this.state.currentTime ?? 0) : 0;
    if (!preserveSeek) {
      this.pendingSeekSec = null;
    } else if (keepTime > 0) {
      this.pendingSeekSec = keepTime;
    }
    this.state = {
      ...this.state,
      loading: true,
      error: null,
      currentTime: keepTime,
      duration: track.duration || 0,
      loopA: preserveSeek ? this.state.loopA : null,
      loopB: preserveSeek ? this.state.loopB : null,
    };
    this.emit(true);

    const url = await this.resolveTrackUrl(track);
    if (!url) {
      this.state = { ...this.state, loading: false, playing: false, error: 'audio_load_failed' };
      this.emit(false);
      return;
    }

    if (this.loadedTrackId !== track.id || audio.src !== url) {
      this.loadedTrackId = track.id;
      audio.src = url;
      audio.load();
    } else if (keepTime > 0 && Number.isFinite(audio.duration)) {
      try { audio.currentTime = Math.min(audio.duration, keepTime); } catch { /* ignore */ }
      this.pendingSeekSec = null;
    }
    audio.volume = this.state.muted ? 0 : this.state.volume;
    audio.playbackRate = this.state.playbackRate;

    if (autoPlay) {
      try {
        if (this.audioCtx?.state === 'suspended') {
          void this.audioCtx.resume().catch(() => {});
        }
        await audio.play();
        if (this.pendingSeekSec !== null && Number.isFinite(audio.duration) && audio.duration > 0) {
          const t = Math.max(0, Math.min(audio.duration - 0.1, this.pendingSeekSec));
          this.pendingSeekSec = null;
          try { audio.currentTime = t; } catch { /* ignore */ }
        }
        this.state = { ...this.state, playing: true, loading: false, error: null };
      } catch {
        this.state = { ...this.state, playing: false, loading: false };
      }
      this.updateMediaSessionMetadata(track);
      this.emit(false);
    } else {
      this.state = { ...this.state, loading: false };
      this.updateMediaSessionMetadata(track);
      this.emit(false);
    }
  }

  private handleTrackEnded(): void {
    if (this.state.sleepTimerMode === 'track_end') {
      this.clearSleepTimer();
      this.pause();
      ambientAudio.setMuted(true);
      return;
    }
    if (this.state.upNextIds.length > 0) {
      void this.next(true);
      return;
    }
    const list = this.getTracks();
    if (list.length === 0) {
      this.state = { ...this.state, playing: false };
      this.emit(false);
      return;
    }
    if (this.state.repeat === 'one') {
      const a = this.ensureAudio();
      if (a) {
        a.currentTime = 0;
        void a.play().catch(() => {});
      }
      return;
    }
    if (this.state.repeat === 'off' && !this.state.shuffle && this.state.trackIndex >= list.length - 1) {
      this.state = { ...this.state, playing: false, currentTime: 0 };
      this.emit(false);
      return;
    }
    void this.next(true);
  }

  setPlaylist(playlistId: PlaylistId, autoPlay = false): void {
    if (this.state.playlistId === playlistId) return;
    this.shuffleHistory = [];
    const list = this.getTracks(playlistId);
    this.state = {
      ...this.state,
      playlistId,
      trackIndex: 0,
      currentTime: 0,
      duration: list[0]?.duration ?? 0,
      error: null,
    };
    this.loadedTrackId = null;
    if (autoPlay && list[0]) {
      void this.loadTrack(list[0], true);
    } else {
      if (this.audio) {
        try { this.audio.pause(); } catch { /* ignore */ }
      }
      this.state = { ...this.state, playing: false };
      this.emit(true);
    }
  }

  selectTrack(index: number, autoPlay = true, playlistId: PlaylistId = this.state.playlistId): void {
    const list = this.getTracks(playlistId);
    if (list.length === 0) return;
    const clamped = Math.max(0, Math.min(list.length - 1, index));
    if (playlistId === this.state.playlistId && clamped !== this.state.trackIndex) {
      this.shuffleHistory.push(this.state.trackIndex);
      if (this.shuffleHistory.length > 64) this.shuffleHistory.shift();
    }
    this.state = {
      ...this.state,
      playlistId,
      trackIndex: clamped,
      currentTime: 0,
      duration: list[clamped].duration || 0,
    };
    void this.loadTrack(list[clamped], autoPlay);
  }

  async play(): Promise<void> {
    const track = this.getCurrentTrack();
    if (!track) return;
    const audio = this.ensureAudio();
    if (!audio) return;
    if (this.loadedTrackId !== track.id || !audio.src) {
      await this.loadTrack(track, true, this.state.currentTime > 0 || this.pendingSeekSec !== null);
      return;
    }
    if (this.audioCtx?.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    audio.volume = this.state.muted ? 0 : this.state.volume;
    audio.playbackRate = this.state.playbackRate;
    try {
      await audio.play();
      this.state = { ...this.state, playing: true, error: null };
    } catch {
      this.state = { ...this.state, playing: false };
    }
    this.emit(false);
  }

  pause(): void {
    if (this.audio) {
      try { this.audio.pause(); } catch { /* ignore */ }
    }
    this.state = { ...this.state, playing: false };
    this.emit(false);
  }

  togglePlay(): void {
    if (this.state.playing) {
      this.pause();
    } else {
      void this.play();
    }
  }

  stop(): void {
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    this.state = { ...this.state, playing: false, currentTime: 0 };
    this.emit(false);
  }

  async next(forcePlay?: boolean): Promise<void> {
    const shouldPlay = forcePlay ?? this.state.playing;
    // Consume explicit "Up Next" queue first
    if (this.state.upNextIds.length > 0) {
      const [nextId, ...rest] = this.state.upNextIds;
      const queuedTrack = this.getAllTracksMap().get(nextId);
      this.state = { ...this.state, upNextIds: rest };
      if (queuedTrack) {
        const list = this.getTracks();
        const foundIdx = list.findIndex((tr) => tr.id === queuedTrack.id);
        if (foundIdx >= 0) {
          this.state = { ...this.state, trackIndex: foundIdx, currentTime: 0, duration: queuedTrack.duration || 0 };
        }
        await this.loadTrack(queuedTrack, shouldPlay);
        return;
      }
    }
    const list = this.getTracks();
    if (list.length === 0) return;
    let nextIdx: number;
    if (this.state.shuffle && list.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * list.length);
      } while (nextIdx === this.state.trackIndex);
    } else {
      nextIdx = (this.state.trackIndex + 1) % list.length;
    }
    this.shuffleHistory.push(this.state.trackIndex);
    if (this.shuffleHistory.length > 64) this.shuffleHistory.shift();
    this.state = { ...this.state, trackIndex: nextIdx, currentTime: 0, duration: list[nextIdx].duration || 0 };
    await this.loadTrack(list[nextIdx], shouldPlay);
  }

  async prev(forcePlay?: boolean): Promise<void> {
    const list = this.getTracks();
    if (list.length === 0) return;
    if (this.audio && this.audio.currentTime > 3) {
      this.audio.currentTime = 0;
      this.state = { ...this.state, currentTime: 0 };
      this.emit(false);
      return;
    }
    const shouldPlay = forcePlay ?? this.state.playing;
    let prevIdx: number;
    if (this.state.shuffle && this.shuffleHistory.length > 0) {
      prevIdx = this.shuffleHistory.pop()!;
      if (prevIdx < 0 || prevIdx >= list.length) prevIdx = (this.state.trackIndex - 1 + list.length) % list.length;
    } else {
      prevIdx = (this.state.trackIndex - 1 + list.length) % list.length;
    }
    this.state = { ...this.state, trackIndex: prevIdx, currentTime: 0, duration: list[prevIdx].duration || 0 };
    await this.loadTrack(list[prevIdx], shouldPlay);
  }

  seek(seconds: number): void {
    const maxDur = this.state.duration > 0 ? this.state.duration : this.getCurrentTrack()?.duration || 0;
    const clamped = Math.max(0, maxDur > 0 ? Math.min(maxDur, seconds) : seconds);
    if (this.audio && this.audio.readyState >= 1 && Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      try {
        this.audio.currentTime = Math.min(this.audio.duration, clamped);
        this.pendingSeekSec = null;
      } catch {
        this.pendingSeekSec = clamped;
      }
    } else {
      this.pendingSeekSec = clamped;
      const track = this.getCurrentTrack();
      if (track && typeof window !== 'undefined' && typeof Audio !== 'undefined' && (!this.audio || !this.audio.src)) {
        void this.loadTrack(track, false, true);
      }
    }
    this.state = { ...this.state, currentTime: clamped };
    this.emit(false);
  }

  seekBy(deltaSeconds: number): void {
    this.seek((this.state.currentTime || 0) + deltaSeconds);
  }

  setLoopA(sec?: number): void {
    const t = Math.max(0, sec ?? this.state.currentTime ?? 0);
    const nextB = this.state.loopB !== null && this.state.loopB <= t + 0.5 ? null : this.state.loopB;
    this.state = { ...this.state, loopA: t, loopB: nextB };
    this.emit(false);
  }

  setLoopB(sec?: number): void {
    const t = Math.max(0, sec ?? this.state.currentTime ?? 0);
    const a = this.state.loopA ?? 0;
    if (t <= a + 0.5) return;
    this.state = { ...this.state, loopA: a, loopB: t };
    this.emit(false);
  }

  clearABLoop(): void {
    this.state = { ...this.state, loopA: null, loopB: null };
    this.emit(false);
  }

  isFavorite(trackId: string): boolean {
    return this.state.favoriteIds.includes(trackId);
  }

  toggleFavorite(trackId: string): void {
    const exists = this.state.favoriteIds.includes(trackId);
    const nextFavs = exists
      ? this.state.favoriteIds.filter((id) => id !== trackId)
      : [trackId, ...this.state.favoriteIds];
    let nextIdx = this.state.trackIndex;
    if (this.state.playlistId === 'favorites' && exists) {
      nextIdx = Math.max(0, Math.min(nextFavs.length - 1, nextIdx));
    }
    this.state = { ...this.state, favoriteIds: nextFavs, trackIndex: nextIdx };
    this.emit(true);
  }

  createPlaylist(name: string): CustomPlaylist | null {
    const clean = name.trim().slice(0, 48);
    if (!clean) return null;
    const pl: CustomPlaylist = {
      id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      trackIds: [],
      createdAt: Date.now(),
    };
    this.state = { ...this.state, customPlaylists: [...this.state.customPlaylists, pl] };
    this.emit(true);
    return pl;
  }

  renamePlaylist(id: string, name: string): void {
    const clean = name.trim().slice(0, 48);
    if (!clean) return;
    this.state = {
      ...this.state,
      customPlaylists: this.state.customPlaylists.map((p) => (p.id === id ? { ...p, name: clean } : p)),
    };
    this.emit(true);
  }

  deletePlaylist(id: string): void {
    const next = this.state.customPlaylists.filter((p) => p.id !== id);
    const wasActive = this.state.playlistId === `pl:${id}`;
    this.state = {
      ...this.state,
      customPlaylists: next,
      playlistId: wasActive ? 'lofi' : this.state.playlistId,
      trackIndex: wasActive ? 0 : this.state.trackIndex,
    };
    this.emit(true);
  }

  addTrackToPlaylist(playlistId: string, trackId: string): void {
    this.state = {
      ...this.state,
      customPlaylists: this.state.customPlaylists.map((p) =>
        p.id === playlistId && !p.trackIds.includes(trackId)
          ? { ...p, trackIds: [...p.trackIds, trackId] }
          : p,
      ),
    };
    this.emit(true);
  }

  removeTrackFromPlaylist(playlistId: string, trackId: string): void {
    this.state = {
      ...this.state,
      customPlaylists: this.state.customPlaylists.map((p) =>
        p.id === playlistId
          ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) }
          : p,
      ),
    };
    this.emit(true);
  }

  queueNext(trackId: string): void {
    if (!trackId) return;
    const filtered = this.state.upNextIds.filter((id) => id !== trackId);
    this.state = { ...this.state, upNextIds: [trackId, ...filtered].slice(0, 30) };
    this.emit(false);
  }

  removeFromQueue(trackId: string): void {
    this.state = { ...this.state, upNextIds: this.state.upNextIds.filter((id) => id !== trackId) };
    this.emit(false);
  }

  moveInQueue(trackId: string, dir: -1 | 1): void {
    const arr = [...this.state.upNextIds];
    const idx = arr.indexOf(trackId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    this.state = { ...this.state, upNextIds: arr };
    this.emit(false);
  }

  clearQueue(): void {
    this.state = { ...this.state, upNextIds: [] };
    this.emit(false);
  }

  setEqPreset(preset: EqPreset): void {
    if (!isValidEqPreset(preset)) return;
    const def = EQ_PRESETS.find((e) => e.id === preset);
    const nextBands: EqBands5 = def ? [...def.bands] as EqBands5 : this.state.eqBands;
    this.state = { ...this.state, eqPreset: preset, eqBands: nextBands };
    this.applyEqBandsToAudio(nextBands);
    this.emit(true);
  }

  setEqBand(bandIdx: number, gainDb: number): void {
    if (bandIdx < 0 || bandIdx >= 5 || !Number.isFinite(gainDb)) return;
    const clamped = Math.max(-12, Math.min(12, Math.round(gainDb * 2) / 2));
    const nextBands = [...this.state.eqBands] as EqBands5;
    nextBands[bandIdx] = clamped;
    this.state = { ...this.state, eqPreset: 'custom', eqBands: nextBands };
    this.applyEqBandsToAudio(nextBands);
    this.emit(true);
  }

  private clearSleepTimer(): void {
    if (this.sleepInterval) {
      clearInterval(this.sleepInterval);
      this.sleepInterval = null;
    }
    if (this.sleepBaseVolume !== null) {
      if (this.audio) {
        this.audio.volume = this.state.muted ? 0 : this.sleepBaseVolume;
      }
      this.state = { ...this.state, volume: this.sleepBaseVolume };
      this.sleepBaseVolume = null;
    }
    this.state = { ...this.state, sleepTimerMode: 'off', sleepTimerRemainingSec: null };
  }

  setSleepTimer(mode: SleepTimerMode): void {
    this.clearSleepTimer();
    if (mode === 'off') {
      this.emit(false);
      return;
    }
    if (mode === 'track_end') {
      this.state = { ...this.state, sleepTimerMode: 'track_end', sleepTimerRemainingSec: null };
      this.emit(false);
      return;
    }
    const mins = parseInt(mode, 10);
    if (!Number.isFinite(mins) || mins <= 0) return;
    const totalSec = mins * 60;
    this.sleepBaseVolume = this.state.volume;
    this.state = { ...this.state, sleepTimerMode: mode, sleepTimerRemainingSec: totalSec };
    this.emit(false);

    this.sleepInterval = setInterval(() => {
      const rem = (this.state.sleepTimerRemainingSec ?? 0) - 1;
      if (rem <= 0) {
        const restoreVol = this.sleepBaseVolume ?? this.state.volume;
        if (this.sleepInterval) {
          clearInterval(this.sleepInterval);
          this.sleepInterval = null;
        }
        this.sleepBaseVolume = null;
        this.pause();
        ambientAudio.setMuted(true);
        if (this.audio) this.audio.volume = this.state.muted ? 0 : restoreVol;
        this.state = {
          ...this.state,
          volume: restoreVol,
          sleepTimerMode: 'off',
          sleepTimerRemainingSec: null,
        };
        this.emit(false);
        return;
      }
      // Smooth 5-second fade-out before sleeping
      if (rem <= 5 && this.audio && !this.state.muted && this.sleepBaseVolume !== null) {
        this.audio.volume = Math.max(0, this.sleepBaseVolume * (rem / 5));
      }
      this.state = { ...this.state, sleepTimerRemainingSec: rem };
      this.emit(false);
    }, 1000);
  }

  setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    const muted = clamped === 0 ? true : false;
    if (this.audio) {
      this.audio.volume = muted ? 0 : clamped;
    }
    this.state = { ...this.state, volume: clamped, muted };
    this.emit(true);
  }

  setMuted(muted: boolean): void {
    if (this.audio) {
      this.audio.volume = muted ? 0 : this.state.volume;
    }
    this.state = { ...this.state, muted };
    this.emit(true);
  }

  toggleShuffle(): void {
    this.state = { ...this.state, shuffle: !this.state.shuffle };
    this.emit(true);
  }

  cycleRepeat(): void {
    const order: RepeatMode[] = ['all', 'one', 'off'];
    const next = order[(order.indexOf(this.state.repeat) + 1) % order.length];
    this.state = { ...this.state, repeat: next };
    this.emit(true);
  }

  setPlaybackRate(rate: number): void {
    const safe = (PLAYBACK_RATES as readonly number[]).includes(rate) ? rate : 1;
    if (this.audio) {
      this.audio.playbackRate = safe;
    }
    this.state = { ...this.state, playbackRate: safe };
    this.emit(true);
  }

  async addCustomFiles(files: FileList | File[]): Promise<number> {
    const arr = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|flac|m4a|aac|opus|webm|wma)$/i.test(f.name),
    );
    if (arr.length === 0) return 0;

    const existing = await idbGetAll();
    let maxOrder = existing.reduce((m, r) => Math.max(m, r.order ?? 0), 0);
    const added: MusicTrack[] = [];

    for (const file of arr) {
      const id = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const { artist, title } = parseArtistAndTitle(file.name);
      const duration = await probeAudioDuration(file);
      maxOrder += 1;
      const rec: StoredCustomRecord = {
        id,
        title,
        artist,
        duration,
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
        sizeBytes: file.size,
        addedAt: Date.now(),
        order: maxOrder,
        blob: file,
      };
      await idbPut(rec);
      const url = URL.createObjectURL(file);
      this.objectUrls.set(id, url);
      added.push({
        id,
        title,
        artist,
        duration,
        source: 'custom',
        fileName: file.name,
        sizeBytes: file.size,
        addedAt: rec.addedAt,
      });
    }

    const wasEmpty = this.state.customTracks.length === 0;
    const nextCustom = [...this.state.customTracks, ...added];
    this.state = {
      ...this.state,
      customTracks: nextCustom,
      playlistId: 'custom',
      trackIndex: wasEmpty ? 0 : this.state.playlistId === 'custom' ? this.state.trackIndex : nextCustom.length - added.length,
    };
    this.emit(true);
    return added.length;
  }

  async removeCustomTrack(id: string): Promise<void> {
    const idx = this.state.customTracks.findIndex((t) => t.id === id);
    if (idx < 0) return;

    const url = this.objectUrls.get(id);
    if (url) {
      try { URL.revokeObjectURL(url); } catch { /* ignore */ }
      this.objectUrls.delete(id);
    }
    await idbDelete(id);

    const next = this.state.customTracks.filter((t) => t.id !== id);
    const wasCurrent = this.state.playlistId === 'custom' && this.state.trackIndex === idx;
    if (wasCurrent && this.audio) {
      try { this.audio.pause(); } catch { /* ignore */ }
      this.loadedTrackId = null;
    }

    let nextIdx = this.state.trackIndex;
    if (this.state.playlistId === 'custom') {
      if (next.length === 0) nextIdx = 0;
      else if (idx < nextIdx) nextIdx = nextIdx - 1;
      else if (nextIdx >= next.length) nextIdx = next.length - 1;
    }

    this.state = {
      ...this.state,
      customTracks: next,
      trackIndex: nextIdx,
      playing: wasCurrent ? false : this.state.playing,
      currentTime: wasCurrent ? 0 : this.state.currentTime,
    };
    this.emit(true);
  }

  async renameCustomTrack(id: string, newTitle: string): Promise<void> {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const rec = await idbGet(id);
    if (rec) {
      rec.title = trimmed;
      await idbPut(rec);
    }
    this.state = {
      ...this.state,
      customTracks: this.state.customTracks.map((t) => (t.id === id ? { ...t, title: trimmed } : t)),
    };
    this.emit(false);
  }

  async moveCustomTrack(id: string, dir: -1 | 1): Promise<void> {
    const list = [...this.state.customTracks];
    const idx = list.findIndex((t) => t.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];

    for (let i = 0; i < list.length; i++) {
      const rec = await idbGet(list[i].id);
      if (rec) {
        rec.order = i + 1;
        await idbPut(rec);
      }
    }

    let nextIdx = this.state.trackIndex;
    if (this.state.playlistId === 'custom') {
      if (nextIdx === idx) nextIdx = target;
      else if (nextIdx === target) nextIdx = idx;
    }
    this.state = { ...this.state, customTracks: list, trackIndex: nextIdx };
    this.emit(true);
  }

  async clearCustomTracks(): Promise<void> {
    for (const url of this.objectUrls.values()) {
      try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
    this.objectUrls.clear();
    await idbClear();
    const wasCustom = this.state.playlistId === 'custom';
    if (wasCustom && this.audio) {
      try { this.audio.pause(); } catch { /* ignore */ }
      this.loadedTrackId = null;
    }
    this.state = {
      ...this.state,
      customTracks: [],
      trackIndex: wasCustom ? 0 : this.state.trackIndex,
      playing: wasCustom ? false : this.state.playing,
      currentTime: wasCustom ? 0 : this.state.currentTime,
    };
    this.emit(true);
  }
}

export const musicPlayer = new MusicPlayerEngine();
