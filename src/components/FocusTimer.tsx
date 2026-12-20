import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useStore } from '../store/useStore';
import { X, Play, Pause, Square, RotateCcw, Coffee, Plus, Minus, Bell, BellOff, Headphones, History } from 'lucide-react';
import { projectWordCount } from '../utils/nodes';
import { AmbientSoundControls } from './AmbientSoundPopover';
import { formatDateTime, t } from '../i18n';
import type { FocusSession } from '../types';

interface Props {
  onClose: () => void;
}

type Mode = 'Time' | 'Pomodoro';
type Phase = 'work' | 'break';
type Modal = 'distraction' | 'finish' | null;
type TimerTab = 'timer' | 'ambient' | 'history';

function playBell() {
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const now = ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = now + i * 0.16;
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.28, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.75);
    });
    setTimeout(() => { void ctx.close(); }, 1600);
  } catch { /* ignore */ }
}

export function FocusTimer({ onClose }: Props) {
  const currentProject = useStore((s) => s.currentProject);
  const currentNode = useStore((s) => s.currentNode);
  const focusDefaultMode = useStore((s) => s.focusDefaultMode);
  const focusMinutes = useStore((s) => s.focusMinutes);
  const focusWords = useStore((s) => s.focusWords);
  const notifyFocusSessionSaved = useStore((s) => s.notifyFocusSessionSaved);
  const lang = useStore((s) => s.language);
  const design = useStore((s) => s.design);

  const [tab, setTab] = useState<TimerTab>('timer');
  const [mode, setMode] = useState<Mode>(focusDefaultMode === 'Pomodoro' ? 'Pomodoro' : 'Time');
  const [minutes, setMinutes] = useState(focusMinutes);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [remaining, setRemaining] = useState(focusMinutes * 60);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [bellMuted, setBellMuted] = useState(false);
  const [phase, setPhase] = useState<Phase>('work');
  const [completed, setCompleted] = useState(0);
  const [wordsStart, setWordsStart] = useState(0);
  const [wordsGoal, setWordsGoal] = useState(focusWords);
  const [wordsEnabled, setWordsEnabled] = useState(focusDefaultMode === 'Words' || focusWords > 0);
  const [distractions, setDistractions] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<string | null>(null);
  const wordsStartRef = useRef(0);
  const distractionsRef = useRef(0);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [sessions, setSessions] = useState<FocusSession[]>([]);

  useEffect(() => {
    if (!currentProject) return;
    invoke<FocusSession[]>('load_focus_sessions', { projectId: currentProject.id })
      .then((list) => setSessions(Array.isArray(list) ? list : []))
      .catch(() => setSessions([]));
  }, [currentProject?.id]);

  useEffect(() => {
    if (!running || paused) return;
    const id = setInterval(() => {
      setRemaining((r) => Math.max(0, r - 1));
      setElapsedSec((e) => e + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [running, paused]);

  useEffect(() => {
    if (!running || paused || remaining > 0) return;
    if (mode === 'Pomodoro' && phase === 'work') {
      const nextDone = completed + 1;
      setCompleted(nextDone);
      setPhase('break');
      // Long break every 4 cycles
      setRemaining((nextDone % 4 === 0 ? Math.min(30, breakMinutes * 3) : breakMinutes) * 60);
      if (!bellMuted) playBell();
      setModal('finish');
      return;
    }
    if (mode === 'Pomodoro' && phase === 'break') {
      setPhase('work');
      setRemaining(minutes * 60);
      if (!bellMuted) playBell();
      return;
    }
    setRunning(false);
    setPaused(false);
    if (!bellMuted) playBell();
    setModal('finish');
  }, [remaining, running, paused, mode, phase, minutes, breakMinutes, completed, bellMuted]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      setPos({ x: Math.max(0, d.ox + e.clientX - d.sx), y: Math.max(0, d.oy + e.clientY - d.sy) });
    };
    const onUp = () => { dragRef.current = null; setDragging(false); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragging]);

  const currentTotalWords = currentProject ? projectWordCount(currentProject.binder) : 0;

  const start = () => {
    if (running && paused) {
      setPaused(false);
      return;
    }
    setWordsStart(currentTotalWords);
    wordsStartRef.current = currentTotalWords;
    startRef.current = new Date().toISOString();
    distractionsRef.current = 0;
    setDistractions(0);
    setElapsedSec(0);
    setPaused(false);
    setRunning(true);
  };

  const finish = async () => {
    setRunning(false);
    setPaused(false);
    const startedAt = startRef.current;
    startRef.current = null;
    if (currentProject && startedAt) {
      const wc = projectWordCount(currentProject.binder);
      const isWordsGoal = mode !== 'Pomodoro' && wordsEnabled && focusDefaultMode === 'Words';
      const session: FocusSession = {
        id: `fs_${Date.now()}`,
        projectId: currentProject.id,
        started: startedAt,
        ended: new Date().toISOString(),
        wordsStart: wordsStartRef.current,
        wordsEnd: wc,
        documentId: currentNode?.id ?? '',
        goalType: mode === 'Pomodoro' ? 'pomodoro' : isWordsGoal ? 'words' : 'time',
        goalValue: isWordsGoal ? wordsGoal : minutes,
        distractions: distractionsRef.current,
      };
      try {
        await invoke('save_focus_session', { session });
        setSessions((prev) => [...prev, session]);
        notifyFocusSessionSaved();
      } catch (e) {
        console.error(e);
      }
    }
    setRemaining(minutes * 60);
    setPhase('work');
    setElapsedSec(0);
  };

  const reset = () => {
    setRunning(false);
    setPaused(false);
    startRef.current = null;
    setPhase('work');
    setRemaining(minutes * 60);
    setElapsedSec(0);
    setModal(null);
  };

  const changeMode = (m: Mode) => {
    setMode(m);
    setRunning(false);
    setPaused(false);
    setPhase('work');
    startRef.current = null;
    setRemaining(minutes * 60);
  };

  const beginDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: rect.left, oy: rect.top };
    setPos({ x: rect.left, y: rect.top });
    setDragging(true);
  };

  const totalSec = Math.max(1, (phase === 'work' ? minutes : breakMinutes) * 60);
  const ringPct = Math.max(0, Math.min(1, remaining / totalSec));
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');
  const wordsDelta = running || startRef.current ? Math.max(0, currentTotalWords - wordsStart) : 0;
  const wordsPct = wordsGoal > 0 ? Math.min(100, Math.round((wordsDelta / wordsGoal) * 100)) : 0;
  const wordsDone = wordsEnabled && wordsGoal > 0 && wordsDelta >= wordsGoal;
  const liveWpm = elapsedSec >= 15 ? Math.round((wordsDelta / elapsedSec) * 60) : 0;

  const panelStyle: React.CSSProperties = pos
    ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' }
    : { right: 16, bottom: 48 };

  if (hidden) {
    return (
      <button
        onClick={() => setHidden(false)}
        className="fixed z-40 flex items-center gap-2 rounded-full bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border shadow-xl px-4 py-2 text-sm"
        style={{ right: 16, bottom: 48 }}
      >
        <Coffee className={`w-4 h-4 ${running && !paused ? 'text-accent dark:text-dark-accent animate-pulse' : 'text-ink-tertiary'}`} />
        <span className="tabular-nums font-medium">{mm}:{ss}</span>
        {wordsEnabled && <span className="text-xs text-ink-tertiary">+{wordsDelta}</span>}
      </button>
    );
  }

  return (
    <>
      <div
        ref={panelRef}
        className={`keth-popover fixed z-40 w-80 max-w-[92vw] bg-paper dark:bg-dark-bg p-4 ${
          design === 'cyber' ? 'font-mono' : ''
        }`}
        style={panelStyle}
      >
        <div className="keth-modal-header flex items-center justify-between mb-2.5 pb-1.5 border-b border-transparent cursor-move touch-none" onPointerDown={beginDrag}>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Coffee className="w-4 h-4 text-accent dark:text-dark-accent" />
            <span className={design === 'studio' ? 'font-serif text-base' : ''}>
              {design === 'cyber' ? `[ ${t(lang, 'Фокус-сессия')} ]` : t(lang, 'Фокус-сессия')}
            </span>
          </div>
          <div className="flex items-center gap-0.5">
            <button onClick={() => setBellMuted((m) => !m)} title={bellMuted ? t(lang, 'Включить звонок') : t(lang, 'Отключить звонок')} className="p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded text-ink-secondary">
              {bellMuted ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
            </button>
            <button onClick={() => setHidden(true)} title={t(lang, 'Скрыть без сброса')} className="p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded">
              <Minus className="w-4 h-4" />
            </button>
            <button onClick={() => { if (running) void finish(); onClose(); }} title={t(lang, 'Закрыть')} className="p-1 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-tabs: Timer / Ambient Sounds / Session History */}
        <div
          className={`flex gap-1 mb-3 p-0.5 bg-paper-elevated dark:bg-dark-elevated text-[11px] ${
            design === 'cyber' ? 'rounded-sm border border-accent/25' : design === 'new' || design === 'zen' ? 'rounded-full' : 'rounded-lg'
          }`}
        >
          <button onClick={() => setTab('timer')} className={`flex-1 py-1 font-medium ${design === 'cyber' ? 'rounded-sm' : design === 'new' || design === 'zen' ? 'rounded-full' : 'rounded-md'} ${tab === 'timer' ? 'bg-paper dark:bg-dark-bg shadow-sm text-accent dark:text-dark-accent' : 'text-ink-secondary'}`}>
            {t(lang, 'Таймер')}
          </button>
          <button onClick={() => setTab('ambient')} className={`flex-1 py-1 font-medium flex items-center justify-center gap-1 ${design === 'cyber' ? 'rounded-sm' : design === 'new' || design === 'zen' ? 'rounded-full' : 'rounded-md'} ${tab === 'ambient' ? 'bg-paper dark:bg-dark-bg shadow-sm text-accent dark:text-dark-accent' : 'text-ink-secondary'}`}>
            <Headphones className="w-3 h-3" /> {t(lang, 'Звуки')}
          </button>
          <button onClick={() => setTab('history')} className={`flex-1 py-1 font-medium flex items-center justify-center gap-1 ${design === 'cyber' ? 'rounded-sm' : design === 'new' || design === 'zen' ? 'rounded-full' : 'rounded-md'} ${tab === 'history' ? 'bg-paper dark:bg-dark-bg shadow-sm text-accent dark:text-dark-accent' : 'text-ink-secondary'}`}>
            <History className="w-3 h-3" /> {sessions.length}
          </button>
        </div>

        {tab === 'ambient' ? (
          <AmbientSoundControls compact />
        ) : tab === 'history' ? (
          <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar text-xs">
            {sessions.length === 0 ? (
              <div className="py-8 text-center text-ink-tertiary">{t(lang, 'Завершённых сессий пока нет')}</div>
            ) : (
              [...sessions].reverse().slice(0, 20).map((s) => {
                const dw = Math.max(0, (s.wordsEnd || 0) - (s.wordsStart || 0));
                return (
                  <div key={s.id} className="p-2 rounded-lg bg-paper-surface dark:bg-dark-surface border border-border-light/60 dark:border-dark-border/60 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{formatDateTime(lang, s.started)}</div>
                      <div className="text-[10px] text-ink-tertiary">{s.goalValue} {t(lang, 'мин')} · {t(lang, 'Отвлечения:')} {s.distractions}</div>
                    </div>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">+{dw}</span>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <>
            <div className="flex gap-1 mb-3">
              {(['Pomodoro', 'Time'] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => changeMode(m)}
                  className={`flex-1 text-xs py-1 rounded ${mode === m ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'}`}
                >
                  {m === 'Pomodoro' ? t(lang, 'Помодоро таймер') : t(lang, 'Время')}
                </button>
              ))}
            </div>

            {mode === 'Pomodoro' && (
              <div className="flex items-center justify-between mb-2 text-[11px]">
                <span className={`px-2 py-0.5 rounded ${phase === 'work' ? 'bg-accent/10 text-accent dark:text-dark-accent' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'}`}>
                  {phase === 'work' ? t(lang, 'Работа') : t(lang, 'Перерыв')}
                </span>
                <span className="text-ink-tertiary">{t(lang, 'Циклов:')} {completed}</span>
              </div>
            )}

            {/* Circular SVG Progress Ring + Digital Clock */}
            <div className="flex flex-col items-center mb-3">
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                  <circle cx={60} cy={60} r={52} fill="none" stroke="currentColor" strokeWidth={6} className="text-paper-elevated dark:text-dark-elevated" />
                  <circle
                    cx={60}
                    cy={60}
                    r={52}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={6}
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 52}
                    strokeDashoffset={2 * Math.PI * 52 * (1 - ringPct)}
                    className={phase === 'break' ? 'text-emerald-500 transition-all duration-500' : 'text-accent dark:text-dark-accent transition-all duration-500'}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-3xl font-bold tabular-nums">{mm}:{ss}</div>
                  {liveWpm > 0 && <div className="text-[10px] text-ink-tertiary">{liveWpm} {t(lang, 'сл/мин')}</div>}
                </div>
              </div>

              {wordsEnabled && (
                <div className="w-full mt-2 space-y-1">
                  <div className={`flex justify-between text-xs ${wordsDone ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-ink-secondary dark:text-dark-text-secondary'}`}>
                    <span>{t(lang, 'Слова:')} {wordsDelta} / {wordsGoal}</span>
                    <span>{wordsPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-paper-elevated dark:bg-dark-elevated overflow-hidden">
                    <div className={`h-full transition-all ${wordsDone ? 'bg-emerald-500' : 'bg-accent dark:bg-dark-accent'}`} style={{ width: `${wordsPct}%` }} />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 mb-3">
              <input
                type="range" min={5} max={90} step={5}
                value={minutes}
                onChange={(e) => { const v = parseInt(e.target.value, 10); setMinutes(v); if (!running && phase === 'work') setRemaining(v * 60); }}
                className="w-full accent-accent"
              />
              {mode === 'Pomodoro' && (
                <div className="flex items-center gap-2 text-[11px] text-ink-secondary dark:text-dark-text-secondary">
                  <span>{t(lang, 'Перерыв')}</span>
                  <input
                    type="range" min={1} max={30} step={1}
                    value={breakMinutes}
                    onChange={(e) => { const v = parseInt(e.target.value, 10); setBreakMinutes(v); if (!running && phase === 'break') setRemaining(v * 60); }}
                    className="flex-1 accent-accent"
                  />
                  <span className="w-6 text-right">{breakMinutes}{t(lang, 'м')}</span>
                </div>
              )}
              <label className="flex items-center gap-2 text-[11px] text-ink-secondary dark:text-dark-text-secondary cursor-pointer">
                <input type="checkbox" checked={wordsEnabled} onChange={(e) => setWordsEnabled(e.target.checked)} className="rounded accent-accent" />
                {t(lang, 'Цель по словам')}
                <input
                  type="number" min={1} max={1000000} value={wordsGoal}
                  onChange={(e) => setWordsGoal(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="input text-xs w-20 ml-auto py-0.5"
                />
              </label>
            </div>

            <div className="flex gap-1.5">
              {!running || paused ? (
                <button onClick={start} className="btn btn-primary flex-1 text-xs flex items-center justify-center gap-1.5">
                  <Play className="w-3.5 h-3.5" /> {paused ? t(lang, 'Продолжить') : t(lang, 'Старт')}
                </button>
              ) : (
                <button onClick={() => setPaused(true)} className="btn btn-secondary flex-1 text-xs flex items-center justify-center gap-1.5">
                  <Pause className="w-3.5 h-3.5" /> {t(lang, 'Пауза')}
                </button>
              )}
              {running && (
                <button onClick={() => { void finish(); }} className="btn btn-primary text-xs px-2.5 flex items-center gap-1" title={t(lang, 'Завершить и сохранить сессию')}>
                  <Square className="w-3.5 h-3.5" />
                </button>
              )}
              <button onClick={reset} className="btn btn-secondary text-xs px-2.5" title={t(lang, 'Сброс')}>
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {running && (
              <button
                onClick={() => { distractionsRef.current += 1; setDistractions(distractionsRef.current); if (!bellMuted) playBell(); setModal('distraction'); }}
                className="mt-2 w-full text-[11px] py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10 flex items-center justify-center gap-1"
              >
                <Plus className="w-3 h-3" /> {t(lang, 'Отвлечение')} ({distractions})
              </button>
            )}
          </>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-paper dark:bg-dark-bg rounded-xl shadow-2xl border border-border-light dark:border-dark-border p-6 w-full max-w-sm text-center">
            <Bell className="w-8 h-8 mx-auto mb-3 text-accent dark:text-dark-accent" />
            {modal === 'distraction' ? (
              <>
                <div className="text-lg font-semibold mb-4">{t(lang, 'Не отвлекайся от работы!')}</div>
                <button onClick={() => setModal(null)} className="btn btn-primary w-full">{t(lang, 'Хорошо')}</button>
              </>
            ) : (
              <>
                <div className="text-lg font-semibold mb-4">{t(lang, 'Фокус сессия закончилась, повторить ?')}</div>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      setModal(null);
                      await finish();
                      start();
                    }}
                    className="btn btn-primary flex-1"
                  >
                    {t(lang, 'Давай')}
                  </button>
                  <button onClick={() => { setModal(null); void finish(); }} className="btn btn-secondary flex-1">
                    {t(lang, 'Хватит')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
