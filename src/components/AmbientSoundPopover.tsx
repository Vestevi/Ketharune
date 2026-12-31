import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  CloudRain,
  Coffee,
  Flame,
  Waves,
  Keyboard,
  X,
  Music,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  Shuffle,
  Repeat,
  Repeat1,
  Upload,
  Trash2,
  ListMusic,
  ListPlus,
  Search,
  ChevronUp,
  ChevronDown,
  Disc3,
  Pencil,
  Check,
  Loader2,
  Heart,
  Plus,
  Pin,
  PinOff,
  Timer,
  Sliders,
  GripHorizontal,
} from 'lucide-react';
import {
  ambientAudio,
  AMBIENT_PRESETS,
  type AmbientChannelId,
  type AmbientState,
} from '../utils/ambientAudio';
import {
  musicPlayer,
  formatTrackTime,
  EQ_BAND_LABELS,
  EQ_PRESETS,
  PLAYBACK_RATES,
  SLEEP_TIMER_OPTIONS,
  type EqPreset,
  type MusicPlayerState,
  type PlaylistId,
  type SleepTimerMode,
} from '../utils/musicPlayer';
import { LOFI_PLAYLIST_NAME } from '../data/lofiPlaylist';
import { useStore } from '../store/useStore';
import { t } from '../i18n';

const CHANNELS: Array<{ id: AmbientChannelId; label: string; icon: React.ElementType }> = [
  { id: 'rain', label: 'Дождь', icon: CloudRain },
  { id: 'cafe', label: 'Кофейня', icon: Coffee },
  { id: 'fireplace', label: 'Камин', icon: Flame },
  { id: 'brown', label: 'Глубокий фокус-шум', icon: Waves },
];

const RATES: readonly number[] = PLAYBACK_RATES;
const EQ_DELAYS = [0, 0.18, 0.36, 0.12, 0.28, 0.08, 0.42];
const EQ_HEIGHTS = [0.65, 1, 0.78, 0.92, 0.55, 0.85, 0.6];

function LiveSpectrumCanvas({ playing }: { playing: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bars = 20;
    const freqBuf = new Uint8Array(new ArrayBuffer(32));
    const smooth = new Float32Array(bars);
    let raf = 0;

    const paint = (ts: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const hasLive = playing ? musicPlayer.getFrequencyData(freqBuf) : false;
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#d97706';
      ctx.fillStyle = accent;

      const gap = 3;
      const bw = Math.max(2, (w - gap * (bars - 1)) / bars);
      for (let i = 0; i < bars; i++) {
        let target = 0.08;
        if (playing) {
          if (hasLive) {
            const raw = freqBuf[Math.min(freqBuf.length - 1, i)] / 255;
            target = Math.max(0.12, raw);
          } else {
            const wave = Math.sin(ts * 0.006 + i * 0.65) * 0.35 + Math.cos(ts * 0.0035 - i * 0.4) * 0.25 + 0.5;
            target = Math.max(0.12, Math.min(0.95, wave));
          }
        }
        smooth[i] += (target - smooth[i]) * (playing ? 0.28 : 0.2);
        const bh = Math.max(2, smooth[i] * h);
        ctx.globalAlpha = playing ? 0.45 + smooth[i] * 0.55 : 0.22;
        ctx.fillRect(i * (bw + gap), h - bh, bw, bh);
      }
      ctx.globalAlpha = 1;
      if (playing) raf = requestAnimationFrame(paint);
    };

    paint(performance.now());
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [playing]);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={26}
      className="w-full h-[22px] block rounded"
      aria-hidden="true"
    />
  );
}

export function useAmbientState(): AmbientState {
  const [state, setState] = useState<AmbientState>(() => ambientAudio.getState());
  useEffect(() => ambientAudio.subscribe(() => setState(ambientAudio.getState())), []);
  return state;
}

export function useMusicPlayerState(): MusicPlayerState {
  const [state, setState] = useState<MusicPlayerState>(() => musicPlayer.getState());
  useEffect(() => musicPlayer.subscribe(() => setState(musicPlayer.getState())), []);
  return state;
}

/**
 * Compact inline playback pill for the bottom StatusBar when music is active.
 */
export function MiniMusicStatusPill({ onOpenPlayer }: { onOpenPlayer: () => void }) {
  const lang = useStore((s) => s.language);
  const design = useStore((s) => s.design);
  const music = useMusicPlayerState();
  const track = musicPlayer.getCurrentTrack();
  if (!track || (!music.playing && music.currentTime <= 0)) return null;
  const volPct = music.muted ? 0 : Math.round(music.volume * 100);

  const pillRadius =
    design === 'cyber' ? 'rounded-sm font-mono' : design === 'studio' ? 'rounded-md' : 'rounded-full';

  return (
    <div
      className={`hidden md:flex items-center gap-1 px-2 py-0.5 bg-accent/10 text-accent dark:bg-dark-accent/15 dark:text-dark-accent text-[11px] max-w-[270px] ${pillRadius}`}
      title={`${track.title} · ${volPct}%`}
    >
      <button
        onClick={() => musicPlayer.prev()}
        className="p-0.5 rounded hover:bg-accent/15 transition-colors shrink-0"
        title={t(lang, 'Предыдущий трек')}
      >
        <SkipBack className="w-3 h-3" />
      </button>
      <button
        onClick={() => musicPlayer.togglePlay()}
        className="p-0.5 rounded hover:bg-accent/15 transition-colors shrink-0"
        title={music.playing ? t(lang, 'Пауза') : t(lang, 'Воспроизвести')}
      >
        {music.playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
      </button>
      <button
        onClick={() => musicPlayer.next()}
        className="p-0.5 rounded hover:bg-accent/15 transition-colors shrink-0"
        title={t(lang, 'Следующий трек')}
      >
        <SkipForward className="w-3 h-3" />
      </button>
      <button
        onClick={onOpenPlayer}
        className="truncate font-medium hover:underline text-left ml-0.5"
        title={track.title}
      >
        {track.title}
      </button>
      <span className="text-[10px] opacity-75 tabular-nums shrink-0 pl-0.5">{volPct}%</span>
    </div>
  );
}

/**
 * Globally mounted draggable floating mini-player deck (when user clicks Pin).
 */
export function FloatingMusicPlayer() {
  const playerPinned = useStore((s) => s.playerPinned);
  const setPlayerPinned = useStore((s) => s.setPlayerPinned);
  const lang = useStore((s) => s.language);
  const design = useStore((s) => s.design);

  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: typeof window !== 'undefined' ? Math.max(16, window.innerWidth - 420) : 24,
    y: typeof window !== 'undefined' ? Math.max(56, window.innerHeight - 540) : 80,
  }));
  const dragRef = useRef<{ ox: number; oy: number } | null>(null);

  useEffect(() => {
    if (!playerPinned) return;
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const nx = Math.max(8, Math.min(window.innerWidth - 360, e.clientX - dragRef.current.ox));
      const ny = Math.max(40, Math.min(window.innerHeight - 120, e.clientY - dragRef.current.oy));
      setPos({ x: nx, y: ny });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [playerPinned]);

  if (!playerPinned) return null;

  return (
    <div
      className="keth-popover keth-player-shell fixed z-[10035] bg-paper dark:bg-dark-bg p-5 shadow-2xl"
      style={{ left: pos.x, top: pos.y }}
    >
      <div
        className={`flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-border-light/60 dark:border-dark-border/60 cursor-move select-none ${
          design === 'cyber' ? 'font-mono text-[10px] uppercase tracking-wider' : 'text-[11px]'
        }`}
        onMouseDown={(e) => {
          dragRef.current = { ox: e.clientX - pos.x, oy: e.clientY - pos.y };
        }}
      >
        <span className="flex items-center gap-1.5 text-ink-secondary dark:text-dark-text-secondary font-medium">
          <GripHorizontal className="w-3.5 h-3.5" />
          {t(lang, 'Плеер (закреплён)')}
        </span>
        <button
          onClick={() => setPlayerPinned(false)}
          className="p-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary hover:text-ink dark:hover:text-dark-text"
          title={t(lang, 'Закрыть')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <AmbientSoundControls compact isPinned onClose={() => setPlayerPinned(false)} />
    </div>
  );
}

export function AmbientSoundControls({
  compact = false,
  isPinned = false,
  onClose,
}: {
  compact?: boolean;
  isPinned?: boolean;
  onClose?: () => void;
}) {
  const lang = useStore((s) => s.language);
  const design = useStore((s) => s.design);
  const playerPinned = useStore((s) => s.playerPinned);
  const setPlayerPinned = useStore((s) => s.setPlayerPinned);
  const ambient = useAmbientState();
  const music = useMusicPlayerState();

  const [tab, setTab] = useState<'player' | 'ambient'>('player');
  const [showList, setShowList] = useState(true);
  const [showQueue, setShowQueue] = useState(false);
  const [showAudioTools, setShowAudioTools] = useState(false);
  const [showRemaining, setShowRemaining] = useState(false);
  const [seekDraft, setSeekDraft] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'order' | 'title' | 'duration'>('order');
  const [trackQuery, setTrackQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const trackListRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLDivElement>(null);

  const anyAmbientOn = Object.values(ambient.volumes).some((v) => v > 0.01);
  const lofiTracks = useMemo(() => musicPlayer.getTracks('lofi'), []);
  const activeTracks = useMemo(
    () => musicPlayer.getTracks(music.playlistId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [music.playlistId, music.customTracks, music.favoriteIds, music.customPlaylists],
  );
  const currentTrack = musicPlayer.getCurrentTrack();
  const musicVolPct = music.muted ? 0 : Math.round(music.volume * 100);
  const ambientMasterPct = ambient.muted ? 0 : Math.round(ambient.masterVolume * 100);
  const currentFav = currentTrack ? music.favoriteIds.includes(currentTrack.id) : false;

  const filteredTracks = useMemo(() => {
    const q = trackQuery.trim().toLowerCase();
    const list = activeTracks
      .map((tr, originalIdx) => ({ tr, originalIdx }))
      .filter(({ tr }) => !q || tr.title.toLowerCase().includes(q) || tr.artist.toLowerCase().includes(q));
    if (sortBy === 'title') {
      list.sort((a, b) => a.tr.title.localeCompare(b.tr.title));
    } else if (sortBy === 'duration') {
      list.sort((a, b) => (a.tr.duration || 0) - (b.tr.duration || 0));
    }
    return list;
  }, [activeTracks, trackQuery, sortBy]);

  const totalPlaylistSec = useMemo(
    () => activeTracks.reduce((sum, tr) => sum + (tr.duration || 0), 0),
    [activeTracks],
  );

  const queuedTracks = useMemo(() => {
    const map = new Map(musicPlayer.getAllTracksMap());
    for (const ct of music.customTracks) {
      map.set(ct.id, ct);
    }
    return music.upNextIds
      .map((id) => map.get(id))
      .filter((tr): tr is NonNullable<typeof tr> => Boolean(tr));
  }, [music.upNextIds, music.customTracks]);

  const scrollToActiveTrack = () => {
    activeRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleUploadFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const addedCount = await musicPlayer.addCustomFiles(files);
      if (addedCount > 0) setShowList(true);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const switchPlaylist = (pid: PlaylistId) => {
    setTrackQuery('');
    musicPlayer.setPlaylist(pid, false);
  };

  const commitRename = async (id: string) => {
    if (editingTitle.trim()) await musicPlayer.renameCustomTrack(id, editingTitle);
    setEditingId(null);
    setEditingTitle('');
  };

  const commitCreatePlaylist = () => {
    const pl = musicPlayer.createPlaylist(newPlaylistName);
    if (pl) {
      setNewPlaylistName('');
      setCreatingPlaylist(false);
      musicPlayer.setPlaylist(`pl:${pl.id}`, false);
      setShowList(true);
    }
  };

  const handleTogglePin = () => {
    if (isPinned) {
      setPlayerPinned(false);
    } else {
      setPlayerPinned(true);
      onClose?.();
    }
  };

  const safeDuration = music.duration > 0 ? music.duration : currentTrack?.duration || 0;
  const shownTime = seekDraft !== null ? seekDraft : music.currentTime;
  const progressPct = safeDuration > 0 ? Math.min(100, (shownTime / safeDuration) * 100) : 0;
  const remainingSec = Math.max(0, safeDuration - shownTime);

  const cycleRate = () => {
    const idx = RATES.indexOf(music.playbackRate);
    const next = RATES[(idx >= 0 ? idx + 1 : 2) % RATES.length];
    musicPlayer.setPlaybackRate(next);
  };

  const activeEqDef = EQ_PRESETS.find((e) => e.id === music.eqPreset);
  const activeEqLabel = activeEqDef ? t(lang, activeEqDef.label) : t(lang, 'Свой');

  const repeatTitle =
    music.repeat === 'one'
      ? t(lang, 'Повтор одного трека')
      : music.repeat === 'all'
        ? t(lang, 'Повтор плейлиста')
        : t(lang, 'Без повтора');

  const isGlass = design === 'new';
  const isStudio = design === 'studio';
  const isZen = design === 'zen';
  const isCyber = design === 'cyber';

  const cardRadius = isCyber ? 'rounded-sm' : isZen ? 'rounded-3xl' : isGlass ? 'rounded-2xl' : isStudio ? 'rounded-md' : 'rounded-xl';
  const btnRadius = isCyber ? 'rounded-sm' : isStudio ? 'rounded' : 'rounded-full';
  const playSize = isZen ? 'w-11 h-11' : isGlass ? 'w-10 h-10' : 'w-9 h-9';

  const activeCustomPlaylistId = music.playlistId.startsWith('pl:') ? music.playlistId.slice(3) : null;

  const sleepBadgeText =
    music.sleepTimerMode === 'track_end'
      ? t(lang, 'Стоп в конце')
      : music.sleepTimerRemainingSec !== null
        ? formatTrackTime(music.sleepTimerRemainingSec)
        : null;

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus,.webm"
      multiple
      className="hidden"
      onChange={(e) => void handleUploadFiles(e.target.files)}
    />
  );

  // Volume + Speed + Tools row (always shows explicit 0%–100% readout)
  const renderVolumeRow = (extraCls = '') => (
    <div
      className={`flex items-center gap-2 ${
        isGlass
          ? 'px-2.5 py-1.5 rounded-full bg-paper-elevated/60 dark:bg-dark-elevated/60 border border-border-light/60 dark:border-dark-border/60'
          : isCyber
            ? 'px-2 py-1.5 border border-accent/35 bg-accent/5 font-mono'
            : isStudio
              ? 'px-2.5 py-1.5 rounded bg-paper dark:bg-dark-bg border border-accent/25'
              : 'pt-1.5 border-t border-border-light/60 dark:border-dark-border/60'
      } ${extraCls}`}
    >
      <button
        onClick={() => musicPlayer.setMuted(!music.muted)}
        className={`p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary shrink-0 ${btnRadius}`}
        title={music.muted ? t(lang, 'Включить звук') : t(lang, 'Выключить звук')}
      >
        {music.muted || music.volume <= 0.01 ? (
          <VolumeX className="w-3.5 h-3.5 text-ink-tertiary" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
        )}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={music.muted ? 0 : music.volume}
        onChange={(e) => musicPlayer.setVolume(parseFloat(e.target.value))}
        className="flex-1 h-1.5 accent-accent dark:accent-dark-accent cursor-pointer min-w-[60px]"
        aria-label={t(lang, 'Громкость')}
      />
      <span className="text-[11px] font-medium tabular-nums text-ink-secondary dark:text-dark-text-secondary w-9 text-right shrink-0">
        {musicVolPct}%
      </span>
      <button
        onClick={cycleRate}
        className={`text-[10px] font-semibold px-1.5 py-0.5 bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/15 text-ink-secondary dark:text-dark-text-secondary transition-colors shrink-0 ${btnRadius}`}
        title={t(lang, 'Скорость воспроизведения')}
      >
        {music.playbackRate}x
      </button>
      <button
        onClick={() => setShowAudioTools((v) => !v)}
        className={`p-1 transition-colors shrink-0 ${btnRadius} ${
          showAudioTools || music.eqPreset !== 'flat' || music.sleepTimerMode !== 'off'
            ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
            : 'text-ink-tertiary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
        }`}
        title={t(lang, 'Эквалайзер и таймер сна')}
      >
        <Sliders className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  // Collapsible 5-Band EQ + A-B Loop + Sleep Timer panel
  const renderAudioToolsDrawer = () => {
    if (!showAudioTools) return null;
    return (
      <div className={`p-2.5 space-y-2.5 border border-border-light/70 dark:border-dark-border/70 bg-paper-surface/70 dark:bg-dark-surface/70 ${cardRadius}`}>
        {/* 5-Band Graphic Equalizer */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-ink-tertiary font-medium">
            <span>{t(lang, 'Эквалайзер')}</span>
            <span className="text-accent dark:text-dark-accent">{activeEqLabel}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {EQ_PRESETS.map((eq) => {
              const active = music.eqPreset === eq.id;
              return (
                <button
                  key={eq.id}
                  onClick={() => musicPlayer.setEqPreset(eq.id as EqPreset)}
                  className={`px-2 py-0.5 text-[10px] font-medium border transition-colors ${btnRadius} ${
                    active
                      ? 'bg-accent text-white border-accent dark:bg-dark-accent dark:text-dark-bg dark:border-dark-accent'
                      : 'border-border-light dark:border-dark-border hover:border-accent/50 text-ink-secondary'
                  }`}
                >
                  {t(lang, eq.label)}
                </button>
              );
            })}
          </div>
          <div className="space-y-1.5 pt-1.5">
            {EQ_BAND_LABELS.map((freqLbl, bIdx) => {
              const db = music.eqBands[bIdx] ?? 0;
              return (
                <div key={freqLbl} className="flex items-center gap-2">
                  <span className="w-9 text-[10px] font-mono text-ink-secondary shrink-0 text-right">{freqLbl} Hz</span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={db}
                    onChange={(e) => musicPlayer.setEqBand(bIdx, parseFloat(e.target.value))}
                    className="flex-1 h-1.5 accent-accent dark:accent-dark-accent cursor-pointer"
                    aria-label={`${freqLbl} Hz`}
                  />
                  <span className="w-10 text-[10px] tabular-nums text-ink-tertiary shrink-0 text-right">
                    {db > 0 ? `+${db}` : db} dB
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* A-B Section Loop */}
        <div className="space-y-1 pt-1.5 border-t border-border-light/60 dark:border-dark-border/60">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-ink-tertiary font-medium">
            <span>{t(lang, 'Повтор отрезка A–B')}</span>
            {(music.loopA !== null || music.loopB !== null) && (
              <span className="text-accent dark:text-dark-accent tabular-nums">
                {music.loopA !== null ? formatTrackTime(music.loopA) : '--'} → {music.loopB !== null ? formatTrackTime(music.loopB) : '--'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => musicPlayer.setLoopA()}
              className={`px-2 py-0.5 text-[10px] font-semibold border transition-colors ${btnRadius} ${
                music.loopA !== null
                  ? 'bg-accent text-white border-accent dark:bg-dark-accent dark:text-dark-bg'
                  : 'border-border-light dark:border-dark-border text-ink-secondary hover:border-accent/50'
              }`}
            >
              A {music.loopA !== null ? `(${formatTrackTime(music.loopA)})` : ''}
            </button>
            <button
              type="button"
              onClick={() => musicPlayer.setLoopB()}
              className={`px-2 py-0.5 text-[10px] font-semibold border transition-colors ${btnRadius} ${
                music.loopB !== null
                  ? 'bg-accent text-white border-accent dark:bg-dark-accent dark:text-dark-bg'
                  : 'border-border-light dark:border-dark-border text-ink-secondary hover:border-accent/50'
              }`}
            >
              B {music.loopB !== null ? `(${formatTrackTime(music.loopB)})` : ''}
            </button>
            {(music.loopA !== null || music.loopB !== null) && (
              <button
                type="button"
                onClick={() => musicPlayer.clearABLoop()}
                className={`px-2 py-0.5 text-[10px] text-rose-500 hover:bg-rose-500/10 ${btnRadius}`}
              >
                {t(lang, 'Сброс')}
              </button>
            )}
          </div>
        </div>

        {/* Sleep Timer */}
        <div className="space-y-1 pt-1.5 border-t border-border-light/60 dark:border-dark-border/60">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-ink-tertiary font-medium">
            <span className="flex items-center gap-1">
              <Timer className="w-3 h-3" /> {t(lang, 'Таймер сна')}
            </span>
            {sleepBadgeText && <span className="text-accent dark:text-dark-accent tabular-nums">{sleepBadgeText}</span>}
          </div>
          <div className="flex flex-wrap gap-1">
            {SLEEP_TIMER_OPTIONS.map((opt) => {
              const active = music.sleepTimerMode === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => musicPlayer.setSleepTimer(opt.id as SleepTimerMode)}
                  className={`px-2 py-0.5 text-[10px] font-medium border transition-colors ${btnRadius} ${
                    active
                      ? 'bg-accent text-white border-accent dark:bg-dark-accent dark:text-dark-bg dark:border-dark-accent'
                      : 'border-border-light dark:border-dark-border hover:border-accent/50 text-ink-secondary'
                  }`}
                >
                  {t(lang, opt.label)}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // Shared drag-safe seek bar with clickable track, A-B loop indicator, and remaining/total toggle
  const renderSeekBar = (timeClass = 'text-[10px] tabular-nums text-ink-tertiary') => {
    const loopLeftPct = safeDuration > 0 && music.loopA !== null ? Math.min(100, (music.loopA / safeDuration) * 100) : null;
    const loopRightPct = safeDuration > 0 && music.loopB !== null ? Math.min(100, (music.loopB / safeDuration) * 100) : null;
    return (
      <div className="space-y-1">
        <div className="relative flex items-center h-4">
          <div className="absolute inset-x-0 h-1.5 rounded-full bg-border-light/70 dark:bg-dark-border/70 overflow-hidden pointer-events-none">
            <div
              className="h-full bg-accent dark:bg-dark-accent rounded-full transition-[width] duration-75"
              style={{ width: `${progressPct}%` }}
            />
            {loopLeftPct !== null && loopRightPct !== null && loopRightPct > loopLeftPct && (
              <div
                className="absolute top-0 bottom-0 bg-emerald-400/55"
                style={{ left: `${loopLeftPct}%`, width: `${loopRightPct - loopLeftPct}%` }}
              />
            )}
          </div>
          <input
            type="range"
            min={0}
            max={safeDuration || 1}
            step={0.25}
            value={Math.min(shownTime, safeDuration || 1)}
            onPointerDown={() => setSeekDraft(music.currentTime)}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              setSeekDraft(v);
              musicPlayer.seek(v);
            }}
            onPointerUp={(e) => {
              const v = parseFloat((e.currentTarget as HTMLInputElement).value);
              musicPlayer.seek(v);
              setSeekDraft(null);
            }}
            onPointerCancel={() => setSeekDraft(null)}
            onBlur={() => setSeekDraft(null)}
            className="relative z-10 w-full h-4 accent-accent dark:accent-dark-accent cursor-pointer opacity-90"
            aria-label={t(lang, 'Перемотка')}
          />
        </div>
        <div className={`flex items-center justify-between ${timeClass}`}>
          <span>{formatTrackTime(shownTime)}</span>
          <span className="text-[9.5px] opacity-70 tabular-nums">
            {activeTracks.length > 0 ? `#${music.trackIndex + 1} / ${activeTracks.length}` : ''}
          </span>
          <button
            type="button"
            onClick={() => setShowRemaining((v) => !v)}
            className="hover:text-ink dark:hover:text-dark-text transition-colors tabular-nums"
            title={t(lang, 'Переключить оставшееся / общее время')}
          >
            {showRemaining ? `-${formatTrackTime(remainingSec)}` : formatTrackTime(safeDuration)}
          </button>
        </div>
      </div>
    );
  };

  // Full transport row: Shuffle, Prev, -10s, Play/Pause, +10s, Next, Repeat
  const renderTransport = (centerPlayClass: string) => (
    <div className="flex items-center justify-between gap-1">
      <button
        onClick={() => musicPlayer.toggleShuffle()}
        className={`p-1.5 transition-colors ${btnRadius} ${
          music.shuffle
            ? 'text-accent bg-accent/12 dark:text-dark-accent dark:bg-dark-accent/15'
            : 'text-ink-tertiary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
        }`}
        title={t(lang, 'Случайный порядок')}
      >
        <Shuffle className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => musicPlayer.prev()}
        className={`p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary ${btnRadius}`}
        title={t(lang, 'Предыдущий трек')}
      >
        <SkipBack className="w-4 h-4" />
      </button>
      <button
        onClick={() => musicPlayer.seekBy(-10)}
        className={`p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary hover:text-ink dark:hover:text-dark-text ${btnRadius}`}
        title={t(lang, 'Назад 10 сек')}
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => musicPlayer.togglePlay()}
        className={`flex items-center justify-center transition-all shadow-sm shrink-0 ${playSize} ${btnRadius} ${centerPlayClass}`}
        title={music.playing ? t(lang, 'Пауза') : t(lang, 'Воспроизвести')}
      >
        {music.loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : music.playing ? (
          <Pause className="w-4 h-4" />
        ) : (
          <Play className="w-4 h-4 ml-0.5" />
        )}
      </button>
      <button
        onClick={() => musicPlayer.seekBy(10)}
        className={`p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary hover:text-ink dark:hover:text-dark-text ${btnRadius}`}
        title={t(lang, 'Вперёд 10 сек')}
      >
        <RotateCw className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => musicPlayer.next()}
        className={`p-1.5 hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary ${btnRadius}`}
        title={t(lang, 'Следующий трек')}
      >
        <SkipForward className="w-4 h-4" />
      </button>
      <button
        onClick={() => musicPlayer.cycleRepeat()}
        className={`p-1.5 transition-colors ${btnRadius} ${
          music.repeat !== 'off'
            ? 'text-accent bg-accent/12 dark:text-dark-accent dark:bg-dark-accent/15'
            : 'text-ink-tertiary hover:text-ink dark:hover:text-dark-text hover:bg-paper-elevated dark:hover:bg-dark-elevated'
        }`}
        title={repeatTitle}
      >
        {music.repeat === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
      </button>
    </div>
  );

  // Shared playlist bar + upload + queue toggle + custom playlist creation (wheel-scrollable!)
  const renderPlaylistBar = () => (
    <div className="space-y-1.5">
      <div
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-0.5"
      >
        <button
          onClick={() => switchPlaylist('lofi')}
          className={`px-2 py-1 text-[10px] font-medium whitespace-nowrap transition-colors border shrink-0 ${btnRadius} ${
            music.playlistId === 'lofi'
              ? 'bg-accent/15 text-accent border-accent/40 dark:bg-dark-accent/20 dark:text-dark-accent'
              : 'border-transparent hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'
          }`}
        >
          {LOFI_PLAYLIST_NAME} ({lofiTracks.length})
        </button>
        <button
          onClick={() => switchPlaylist('favorites')}
          className={`px-2 py-1 text-[10px] font-medium whitespace-nowrap transition-colors border shrink-0 flex items-center gap-1 ${btnRadius} ${
            music.playlistId === 'favorites'
              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/40'
              : 'border-transparent hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'
          }`}
        >
          <Heart className="w-2.5 h-2.5" />
          <span>{t(lang, 'Избранное')} ({music.favoriteIds.length})</span>
        </button>
        <button
          onClick={() => switchPlaylist('custom')}
          className={`px-2 py-1 text-[10px] font-medium whitespace-nowrap transition-colors border shrink-0 ${btnRadius} ${
            music.playlistId === 'custom'
              ? 'bg-accent/15 text-accent border-accent/40 dark:bg-dark-accent/20 dark:text-dark-accent'
              : 'border-transparent hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'
          }`}
        >
          {t(lang, 'Моя музыка')} ({music.customTracks.length})
        </button>
        {music.customPlaylists.map((pl) => (
          <button
            key={pl.id}
            onClick={() => switchPlaylist(`pl:${pl.id}`)}
            className={`px-2 py-1 text-[10px] font-medium whitespace-nowrap transition-colors border shrink-0 ${btnRadius} ${
              music.playlistId === `pl:${pl.id}`
                ? 'bg-accent/15 text-accent border-accent/40 dark:bg-dark-accent/20 dark:text-dark-accent'
                : 'border-transparent hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary'
            }`}
          >
            {pl.name} ({pl.trackIds.length})
          </button>
        ))}
        <button
          onClick={() => setCreatingPlaylist((v) => !v)}
          className={`p-1 text-ink-tertiary hover:text-accent hover:bg-paper-elevated dark:hover:bg-dark-elevated shrink-0 ${btnRadius}`}
          title={t(lang, 'Новый плейлист')}
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>

      {creatingPlaylist && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            autoFocus
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitCreatePlaylist();
              if (e.key === 'Escape') setCreatingPlaylist(false);
            }}
            placeholder={t(lang, 'Название плейлиста...')}
            className="input text-xs py-1 flex-1"
          />
          <button
            onClick={commitCreatePlaylist}
            disabled={!newPlaylistName.trim()}
            className="px-2 py-1 rounded bg-accent text-white text-[11px] font-medium disabled:opacity-40"
          >
            {t(lang, 'Создать')}
          </button>
        </div>
      )}

      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-border-light dark:border-dark-border hover:border-accent text-ink-secondary hover:text-accent transition-colors ${btnRadius}`}
            title={t(lang, 'Загрузить музыку (MP3, WAV, OGG, FLAC, M4A)')}
          >
            {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            <span>{t(lang, 'Загрузить')}</span>
          </button>
          {music.upNextIds.length > 0 && (
            <button
              onClick={() => setShowQueue((v) => !v)}
              className={`px-2 py-1 text-[10px] font-medium transition-colors ${btnRadius} ${
                showQueue
                  ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg'
                  : 'bg-accent/10 text-accent dark:text-dark-accent'
              }`}
              title={t(lang, 'Очередь воспроизведения')}
            >
              {t(lang, 'Очередь')}: {music.upNextIds.length}
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          {activeCustomPlaylistId && (
            <button
              onClick={() => musicPlayer.deletePlaylist(activeCustomPlaylistId)}
              className="p-1 rounded text-red-500 hover:bg-red-500/10"
              title={t(lang, 'Удалить плейлист')}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
          <button
            onClick={() => setShowList((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium transition-colors ${btnRadius} ${
              showList
                ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
                : 'text-ink-secondary hover:bg-paper-elevated dark:hover:bg-dark-elevated'
            }`}
            title={t(lang, 'Список треков')}
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>{t(lang, 'Список')}</span>
          </button>
        </div>
      </div>
      {showQueue && queuedTracks.length > 0 && (
        <div className={`p-2 border border-border-light/80 dark:border-dark-border/80 bg-paper-surface/70 dark:bg-dark-surface/70 space-y-1 ${cardRadius}`}>
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-ink-tertiary font-medium px-1">
            <span>{t(lang, 'Очередь воспроизведения')} ({queuedTracks.length})</span>
            <button
              type="button"
              onClick={() => { musicPlayer.clearQueue(); setShowQueue(false); }}
              className="text-rose-500 hover:underline normal-case"
            >
              {t(lang, 'Очистить')}
            </button>
          </div>
          <div className="max-h-28 overflow-y-auto custom-scrollbar space-y-0.5">
            {queuedTracks.map((qt, qi) => (
              <div key={`${qt.id}-${qi}`} className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-paper-elevated/70 dark:hover:bg-dark-elevated/70 text-[11px]">
                <span className="text-[10px] text-ink-tertiary w-4 tabular-nums">{qi + 1}.</span>
                <span className="flex-1 truncate">{qt.title}</span>
                <button type="button" onClick={() => musicPlayer.moveInQueue(qt.id, -1)} disabled={qi === 0} className="p-0.5 text-ink-tertiary hover:text-ink dark:hover:text-dark-text disabled:opacity-30"><ChevronUp className="w-3 h-3" /></button>
                <button type="button" onClick={() => musicPlayer.moveInQueue(qt.id, 1)} disabled={qi === queuedTracks.length - 1} className="p-0.5 text-ink-tertiary hover:text-ink dark:hover:text-dark-text disabled:opacity-30"><ChevronDown className="w-3 h-3" /></button>
                <button type="button" onClick={() => musicPlayer.removeFromQueue(qt.id)} className="p-0.5 text-rose-500 hover:bg-rose-500/10 rounded"><X className="w-3 h-3" /></button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  // Shared Track List Drawer with guaranteed smooth scroll, sort, scroll-to-current, favorites, queue, rename/reorder/delete
  const renderTrackList = () => {
    if (!showList) return null;
    return (
      <div
        className={`border border-border-light dark:border-dark-border bg-paper-surface/65 dark:bg-dark-surface/65 overflow-hidden ${cardRadius}`}
        onWheel={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleUploadFiles(e.dataTransfer.files);
        }}
      >
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 border-b border-border-light/70 dark:border-dark-border/70">
          <Search className="w-3 h-3 text-ink-tertiary shrink-0" />
          <input
            type="text"
            value={trackQuery}
            onChange={(e) => setTrackQuery(e.target.value)}
            placeholder={t(lang, 'Поиск трека...')}
            className="w-full bg-transparent text-xs outline-none placeholder:text-ink-tertiary min-w-0"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'order' | 'title' | 'duration')}
            className="bg-transparent text-[10px] text-ink-tertiary outline-none cursor-pointer shrink-0"
            title={t(lang, 'Сортировка треков')}
          >
            <option value="order">#</option>
            <option value="title">A–Z</option>
            <option value="duration">⏱</option>
          </select>
          <button
            type="button"
            onClick={scrollToActiveTrack}
            className="text-[10px] text-accent dark:text-dark-accent hover:underline whitespace-nowrap shrink-0"
            title={t(lang, 'Прокрутить к текущему треку')}
          >
            #{music.trackIndex + 1}
          </button>
          {music.playlistId === 'custom' && music.customTracks.length > 0 && (
            <button
              onClick={() => void musicPlayer.clearCustomTracks()}
              className="text-[10px] text-red-500 hover:underline whitespace-nowrap shrink-0"
              title={t(lang, 'Очистить всё')}
            >
              {t(lang, 'Очистить')}
            </button>
          )}
        </div>

        <div
          ref={trackListRef}
          className={`max-h-56 overflow-y-auto overscroll-contain custom-scrollbar divide-y divide-border-light/40 dark:divide-dark-border/40 ${dragOver ? 'ring-2 ring-inset ring-accent bg-accent/5' : ''}`}
        >
          {filteredTracks.length === 0 ? (
            <div className="p-4 text-center space-y-2">
              <p className="text-[11px] text-ink-tertiary">
                {music.playlistId === 'favorites'
                  ? t(lang, 'Нажмите на сердечко, чтобы добавить трек в избранное')
                  : music.playlistId === 'custom' && music.customTracks.length === 0
                    ? t(lang, 'Перетащите аудиофайлы сюда или нажмите «Загрузить»')
                    : t(lang, 'Ничего не найдено')}
              </p>
              {music.playlistId === 'custom' && music.customTracks.length === 0 && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent/12 text-accent text-xs font-medium hover:bg-accent/20"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Выбрать аудиофайлы')}</span>
                </button>
              )}
            </div>
          ) : (
            filteredTracks.map(({ tr, originalIdx }) => {
              const isActive = originalIdx === music.trackIndex;
              const isFav = music.favoriteIds.includes(tr.id);
              const isEditing = editingId === tr.id;
              return (
                <div
                  key={`${tr.id}-${originalIdx}`}
                  ref={isActive ? activeRowRef : undefined}
                  className={`relative group flex items-center gap-1.5 px-2 py-1.5 text-xs transition-colors ${
                    isActive
                      ? 'bg-accent/12 text-accent dark:bg-dark-accent/18 dark:text-dark-accent font-medium'
                      : 'hover:bg-paper-elevated/70 dark:hover:bg-dark-elevated/70'
                  }`}
                >
                  <span className="w-4 text-[10px] text-ink-tertiary tabular-nums shrink-0 text-right">
                    {isActive && music.playing ? '▶' : originalIdx + 1}
                  </span>

                  {isEditing ? (
                    <div className="flex-1 flex items-center gap-1 min-w-0">
                      <input
                        autoFocus
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename(tr.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="flex-1 bg-paper dark:bg-dark-bg border border-accent rounded px-1.5 py-0.5 text-xs outline-none min-w-0"
                      />
                      <button onClick={() => void commitRename(tr.id)} className="p-0.5 text-emerald-600 hover:bg-emerald-500/10 rounded">
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => musicPlayer.selectTrack(originalIdx, true)}
                      className="flex-1 min-w-0 text-left truncate"
                      title={tr.title}
                    >
                      {tr.title}
                    </button>
                  )}

                  <span className="text-[10px] text-ink-tertiary tabular-nums shrink-0 group-hover:hidden">
                    {tr.duration > 0 ? formatTrackTime(tr.duration) : ''}
                  </span>

                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={() => musicPlayer.toggleFavorite(tr.id)}
                      className={`p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg ${isFav ? 'text-rose-500' : 'text-ink-tertiary'}`}
                      title={t(lang, 'В избранное')}
                    >
                      <Heart className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      onClick={() => musicPlayer.queueNext(tr.id)}
                      className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg text-ink-tertiary hover:text-accent"
                      title={t(lang, 'Воспроизвести следующим')}
                    >
                      <ListPlus className="w-3 h-3" />
                    </button>
                    {music.customPlaylists.length > 0 && (
                      <button
                        onClick={() => setPlaylistMenuTrackId(playlistMenuTrackId === tr.id ? null : tr.id)}
                        className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg text-ink-tertiary hover:text-accent"
                        title={t(lang, 'Добавить в плейлист')}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                    {activeCustomPlaylistId && (
                      <button
                        onClick={() => musicPlayer.removeTrackFromPlaylist(activeCustomPlaylistId, tr.id)}
                        className="p-0.5 rounded hover:bg-red-500/10 text-red-500"
                        title={t(lang, 'Убрать из плейлиста')}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    {tr.source === 'custom' && music.playlistId === 'custom' && !isEditing && (
                      <>
                        <button
                          onClick={() => {
                            setEditingId(tr.id);
                            setEditingTitle(tr.title);
                          }}
                          className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg text-ink-tertiary hover:text-ink dark:hover:text-dark-text"
                          title={t(lang, 'Переименовать')}
                        >
                          <Pencil className="w-2.5 h-2.5" />
                        </button>
                        <button
                          onClick={() => void musicPlayer.moveCustomTrack(tr.id, -1)}
                          disabled={originalIdx === 0}
                          className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg text-ink-tertiary disabled:opacity-30"
                          title={t(lang, 'Выше')}
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => void musicPlayer.moveCustomTrack(tr.id, 1)}
                          disabled={originalIdx === activeTracks.length - 1}
                          className="p-0.5 rounded hover:bg-paper dark:hover:bg-dark-bg text-ink-tertiary disabled:opacity-30"
                          title={t(lang, 'Ниже')}
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => void musicPlayer.removeCustomTrack(tr.id)}
                          className="p-0.5 rounded hover:bg-red-500/10 text-red-500"
                          title={t(lang, 'Удалить')}
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </>
                    )}
                  </div>

                  {playlistMenuTrackId === tr.id && music.customPlaylists.length > 0 && (
                    <div className="absolute right-2 top-full z-20 mt-0.5 min-w-[140px] rounded-lg border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg shadow-lg p-1 space-y-0.5">
                      {music.customPlaylists.map((pl) => {
                        const inPl = pl.trackIds.includes(tr.id);
                        return (
                          <button
                            key={pl.id}
                            onClick={() => {
                              if (inPl) musicPlayer.removeTrackFromPlaylist(pl.id, tr.id);
                              else musicPlayer.addTrackToPlaylist(pl.id, tr.id);
                              setPlaylistMenuTrackId(null);
                            }}
                            className="w-full text-left px-2 py-1 rounded text-[11px] hover:bg-paper-elevated dark:hover:bg-dark-elevated flex items-center justify-between gap-2"
                          >
                            <span className="truncate">{pl.name}</span>
                            {inPl && <Check className="w-3 h-3 text-accent shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        {activeTracks.length > 0 && (
          <div className="px-2.5 py-1 border-t border-border-light/60 dark:border-dark-border/60 flex items-center justify-between text-[10px] text-ink-tertiary tabular-nums">
            <span>{filteredTracks.length} / {activeTracks.length} {t(lang, 'треков')}</span>
            <span>{totalPlaylistSec > 0 ? formatTrackTime(totalPlaylistSec) : ''}</span>
          </div>
        )}
      </div>
    );
  };

  // Now-Playing heart button helper
  const renderFavButton = () =>
    currentTrack ? (
      <button
        onClick={() => musicPlayer.toggleFavorite(currentTrack.id)}
        className={`p-1.5 transition-colors shrink-0 ${btnRadius} ${
          currentFav
            ? 'text-rose-500 bg-rose-500/10'
            : 'text-ink-tertiary hover:text-rose-500 hover:bg-paper-elevated dark:hover:bg-dark-elevated'
        }`}
        title={currentFav ? t(lang, 'Убрать из избранного') : t(lang, 'В избранное')}
      >
        <Heart className={`w-3.5 h-3.5 ${currentFav ? 'fill-current' : ''}`} />
      </button>
    ) : null;

  // Shared Ambient Tab (with 1-click Atmosphere Presets, Master Ambient Volume %, and 4 channels)
  const renderAmbientTab = () => (
    <div className="space-y-3">
      {/* Quick Atmosphere Presets */}
      <div className="grid grid-cols-2 gap-1.5">
        {AMBIENT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            onClick={() => ambientAudio.applyPreset(preset.id)}
            className={`px-2 py-1.5 text-[11px] font-medium border border-border-light dark:border-dark-border hover:border-accent hover:bg-accent/5 text-ink-secondary dark:text-dark-text-secondary hover:text-accent transition-colors text-center ${cardRadius}`}
          >
            {t(lang, preset.label)}
          </button>
        ))}
      </div>

      {/* Master Ambient Volume */}
      <div className={`px-2.5 py-2 border border-border-light/70 dark:border-dark-border/70 bg-paper-surface/60 dark:bg-dark-surface/60 ${cardRadius}`}>
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span className="font-medium text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Общая громкость атмосферы')}</span>
          <span className="font-semibold tabular-nums text-accent dark:text-dark-accent">{ambientMasterPct}%</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => ambientAudio.setMuted(!ambient.muted)}
            className={`p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated ${btnRadius}`}
            title={ambient.muted ? t(lang, 'Включить звук') : t(lang, 'Выключить звук')}
          >
            {ambient.muted ? <VolumeX className="w-3.5 h-3.5 text-ink-tertiary" /> : <Volume2 className="w-3.5 h-3.5 text-accent" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={ambient.muted ? 0 : ambient.masterVolume}
            onChange={(e) => ambientAudio.setMasterVolume(parseFloat(e.target.value))}
            className="flex-1 h-1.5 accent-accent dark:accent-dark-accent cursor-pointer"
          />
        </div>
      </div>

      {/* 4 Channels */}
      <div className="space-y-2.5">
        {CHANNELS.map(({ id, label, icon: Icon }) => {
          const val = ambient.volumes[id] ?? 0;
          const pct = Math.round(val * 100);
          return (
            <div key={id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-ink-secondary dark:text-dark-text-secondary">
                  <Icon className={`w-3.5 h-3.5 ${val > 0.01 && !ambient.muted ? 'text-accent dark:text-dark-accent' : ''}`} />
                  {t(lang, label)}
                </span>
                <span className={`text-[11px] tabular-nums font-medium ${val > 0.01 && !ambient.muted ? 'text-accent dark:text-dark-accent' : 'text-ink-tertiary'}`}>
                  {pct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={val}
                onChange={(e) => ambientAudio.setVolume(id, parseFloat(e.target.value))}
                className="w-full h-1.5 accent-accent dark:accent-dark-accent cursor-pointer"
              />
            </div>
          );
        })}
      </div>

      <div className="pt-2 border-t border-border-light dark:border-dark-border flex items-center justify-between gap-2">
        <button
          onClick={() => ambientAudio.setTypewriterClicks(!ambient.typewriterClicks)}
          className={`flex items-center gap-2 text-xs px-2.5 py-1.5 transition-colors flex-1 ${btnRadius} ${
            ambient.typewriterClicks
              ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent font-medium'
              : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary'
          }`}
        >
          <Keyboard className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t(lang, 'Клики печатной машинки')}</span>
        </button>
        {anyAmbientOn && (
          <button
            onClick={() => ambientAudio.stopAll()}
            className="text-[11px] text-red-500 hover:underline px-1.5 shrink-0"
          >
            {t(lang, 'Выкл всё')}
          </button>
        )}
      </div>
    </div>
  );

  // Header controls common across all 5 designs
  const renderHeaderActions = () => (
    <div className="flex items-center gap-0.5 shrink-0">
      {sleepBadgeText && (
        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-accent/12 text-accent dark:text-dark-accent tabular-nums flex items-center gap-0.5 mr-0.5">
          <Timer className="w-2.5 h-2.5" /> {sleepBadgeText}
        </span>
      )}
      {!isPinned && (
        <button
          onClick={handleTogglePin}
          className={`p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated ${btnRadius} ${
            playerPinned ? 'text-accent' : 'text-ink-tertiary hover:text-ink dark:hover:text-dark-text'
          }`}
          title={t(lang, 'Закрепить мини-плеер поверх окон')}
        >
          {playerPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
        </button>
      )}
      {onClose && !isPinned && (
        <button
          onClick={onClose}
          className={`p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated ${btnRadius}`}
          title={t(lang, 'Закрыть')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const renderPlayerBody = () => {
    if (isCyber) {
      return (
        <div className="space-y-2.5 font-mono">
          <div className="p-2.5 border border-accent/45 bg-accent/[0.04] rounded-sm space-y-2">
            <div className="flex items-center justify-between text-[10px] text-accent/80 uppercase tracking-widest">
              <span>[{music.playing ? 'PLAY' : music.loading ? 'LOAD' : 'IDLE'}]</span>
              <div className="flex items-center gap-1.5">
                <span>
                  {activeTracks.length > 0 ? `#${String(music.trackIndex + 1).padStart(2, '0')}/${String(activeTracks.length).padStart(2, '0')}` : '#00/00'}
                </span>
                {renderFavButton()}
              </div>
            </div>
            <div className="text-xs font-bold truncate text-ink dark:text-dark-text">
              {currentTrack?.title || t(lang, 'Нет треков')}
            </div>
            <div className="flex items-end gap-[3px] h-5 pt-0.5">
              {EQ_DELAYS.map((d, i) => (
                <span
                  key={i}
                  className={`flex-1 bg-accent dark:bg-dark-accent rounded-[1px] ${music.playing ? 'keth-eq-bar' : ''}`}
                  style={{
                    height: `${Math.round(EQ_HEIGHTS[i] * 100)}%`,
                    animationDelay: `${d}s`,
                    opacity: music.playing ? 0.9 : 0.25,
                    transform: music.playing ? undefined : 'scaleY(0.28)',
                  }}
                />
              ))}
            </div>
            <div className="h-1 bg-border-light/60 dark:bg-dark-border/60 rounded-[1px] overflow-hidden">
              <div className="h-full bg-accent dark:bg-dark-accent transition-all duration-150" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          {renderSeekBar('text-[10px] tabular-nums text-accent/80')}
          {renderTransport('bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:brightness-110')}
          {renderVolumeRow()}
          {renderAudioToolsDrawer()}
          {renderPlaylistBar()}
          {renderTrackList()}
        </div>
      );
    }

    if (isZen) {
      return (
        <div className="space-y-3 text-center">
          <div className="flex flex-col items-center gap-1.5 pt-1">
            <div
              className={`relative w-14 h-14 rounded-full bg-gradient-to-br from-accent/20 via-accent/10 to-transparent border border-accent/25 flex items-center justify-center ${
                music.playing ? 'animate-[spin_9s_linear_infinite]' : ''
              }`}
            >
              <Disc3 className="w-7 h-7 text-accent dark:text-dark-accent" />
            </div>
            <div className="w-full px-2 flex items-center justify-center gap-1">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate text-ink dark:text-dark-text">
                  {currentTrack?.title || t(lang, 'Нет треков')}
                </div>
                <div className="text-[11px] text-ink-tertiary truncate">
                  {currentTrack?.artist || (music.playlistId === 'lofi' ? LOFI_PLAYLIST_NAME : t(lang, 'Моя музыка'))}
                </div>
              </div>
              {renderFavButton()}
            </div>
          </div>

          {renderSeekBar('text-[10px] tabular-nums text-ink-tertiary px-1')}
          <div className="px-1">{renderTransport('bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90')}</div>
          {renderVolumeRow('bg-paper-surface/70 dark:bg-dark-surface/70 px-3 py-1.5 rounded-full border border-border-light/50 dark:border-dark-border/50')}
          <div className="text-left">{renderAudioToolsDrawer()}</div>
          <div className="text-left">{renderPlaylistBar()}</div>
          <div className="text-left">{renderTrackList()}</div>
        </div>
      );
    }

    if (isStudio) {
      return (
        <div className="space-y-2.5">
          <div className="flex items-center gap-3 p-2.5 rounded-md bg-paper dark:bg-dark-bg border border-accent/35 shadow-inner">
            <div className="w-11 h-11 rounded-md border-2 border-accent/35 bg-accent/10 flex items-center justify-center shrink-0">
              <Disc3 className={`w-6 h-6 text-accent dark:text-dark-accent ${music.playing ? 'animate-[spin_6s_linear_infinite]' : ''}`} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-serif font-semibold truncate text-ink dark:text-dark-text leading-tight">
                {currentTrack?.title || t(lang, 'Нет треков')}
              </div>
              <div className="text-[11px] italic text-ink-secondary dark:text-dark-text-secondary truncate">
                {currentTrack?.artist || (music.playlistId === 'lofi' ? LOFI_PLAYLIST_NAME : t(lang, 'Моя музыка'))}
              </div>
            </div>
            {renderFavButton()}
          </div>

          {renderSeekBar()}
          {renderTransport('bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90')}
          {renderVolumeRow()}
          {renderAudioToolsDrawer()}
          {renderPlaylistBar()}
          {renderTrackList()}
        </div>
      );
    }

    if (isGlass) {
      return (
        <div className="space-y-3">
          <div className="p-3 rounded-2xl bg-gradient-to-br from-accent/18 via-paper-elevated/55 to-transparent dark:from-dark-accent/22 dark:via-dark-elevated/45 border border-white/35 dark:border-white/10 shadow-sm space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-accent/20 dark:bg-dark-accent/25 backdrop-blur-md flex items-center justify-center shrink-0 shadow-sm">
                <Disc3 className={`w-6 h-6 text-accent dark:text-dark-accent ${music.playing ? 'animate-[spin_7s_linear_infinite]' : ''}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold truncate text-ink dark:text-dark-text">
                  {currentTrack?.title || t(lang, 'Нет треков')}
                </div>
                <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary truncate">
                  {currentTrack?.artist || (music.playlistId === 'lofi' ? LOFI_PLAYLIST_NAME : t(lang, 'Моя музыка'))}
                </div>
              </div>
              {renderFavButton()}
            </div>
            {renderSeekBar()}
          </div>

          {renderTransport('bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:scale-105 shadow-md')}
          {renderVolumeRow()}
          {renderAudioToolsDrawer()}
          {renderPlaylistBar()}
          {renderTrackList()}
        </div>
      );
    }

    // Classic Desk (current)
    return (
      <div className="space-y-2.5">
        <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-paper-surface dark:bg-dark-surface border border-border-light/80 dark:border-dark-border/80">
          <div className={`w-10 h-10 rounded-xl bg-accent/12 dark:bg-dark-accent/15 flex items-center justify-center shrink-0 ${music.playing ? 'text-accent dark:text-dark-accent' : 'text-ink-tertiary'}`}>
            <Disc3 className={`w-5 h-5 ${music.playing ? 'animate-[spin_6s_linear_infinite]' : ''}`} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate text-ink dark:text-dark-text">
              {currentTrack ? currentTrack.title : t(lang, 'Нет треков')}
            </div>
            <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary truncate">
              {currentTrack ? currentTrack.artist || (music.playlistId === 'lofi' ? LOFI_PLAYLIST_NAME : t(lang, 'Моя музыка')) : t(lang, 'Загрузите аудиофайлы ниже')}
            </div>
          </div>
          {renderFavButton()}
        </div>

        <LiveSpectrumCanvas playing={music.playing} />
        {renderSeekBar()}
        {renderTransport('bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:bg-accent/90')}
        {renderVolumeRow()}
        {renderAudioToolsDrawer()}
        {renderPlaylistBar()}
        {renderTrackList()}
      </div>
    );
  };

  return (
    <div
      tabIndex={-1}
      onKeyDown={(e) => {
        const ae = document.activeElement as HTMLElement | null;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
        if (e.code === 'Space') { e.preventDefault(); musicPlayer.togglePlay(); }
        else if (e.key === 'ArrowRight' && e.shiftKey) { e.preventDefault(); void musicPlayer.next(); }
        else if (e.key === 'ArrowLeft' && e.shiftKey) { e.preventDefault(); void musicPlayer.prev(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); musicPlayer.seekBy(5); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); musicPlayer.seekBy(-5); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); musicPlayer.setVolume(music.volume + 0.05); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); musicPlayer.setVolume(music.volume - 0.05); }
        else if (e.code === 'KeyM') { e.preventDefault(); musicPlayer.setMuted(!music.muted); }
      }}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types || []).includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          setDragOver(false);
          void handleUploadFiles(e.dataTransfer.files);
        }
      }}
      className={compact ? 'space-y-2.5 outline-none' : 'space-y-3 outline-none'}
    >
      {hiddenFileInput}

      {/* Top Mode Switcher + Actions */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <div
          className={`flex items-center p-0.5 flex-1 ${
            isCyber
              ? 'border border-accent/40 rounded-sm bg-accent/5 font-mono'
              : isZen
                ? 'rounded-full bg-paper-elevated/60 dark:bg-dark-elevated/60'
                : isStudio
                  ? 'rounded-md bg-paper-surface dark:bg-dark-surface border border-accent/30'
                  : isGlass
                    ? 'rounded-full bg-paper-elevated/70 dark:bg-dark-elevated/70 border border-white/25 dark:border-white/10'
                    : 'rounded-lg bg-paper-elevated/80 dark:bg-dark-elevated/80'
          }`}
        >
          <button
            onClick={() => setTab('player')}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-all ${btnRadius} ${
              tab === 'player'
                ? isCyber
                  ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-bold'
                  : 'bg-paper dark:bg-dark-bg text-accent dark:text-dark-accent shadow-sm'
                : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>{isCyber ? 'DECK' : t(lang, 'Плеер')}</span>
          </button>
          <button
            onClick={() => setTab('ambient')}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-all ${btnRadius} ${
              tab === 'ambient'
                ? isCyber
                  ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-bold'
                  : 'bg-paper dark:bg-dark-bg text-accent dark:text-dark-accent shadow-sm'
                : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            <span>{isCyber ? 'ENV' : t(lang, 'Атмосфера')}</span>
            {anyAmbientOn && !ambient.muted && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
          </button>
        </div>
        {renderHeaderActions()}
      </div>

      {tab === 'player' ? renderPlayerBody() : renderAmbientTab()}
    </div>
  );
}
