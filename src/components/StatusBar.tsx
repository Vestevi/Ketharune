import { useStore } from '../store/useStore';
import { t, formatNumber, formatTime } from '../i18n';
import {
  Flame, Save, Target, CheckCircle2, Headphones, AlignVerticalJustifyCenter,
  Maximize2, FileText, Clock, Calendar, X,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { flattenDocuments, projectWordCount, nodeOwnWordCount } from '../utils/nodes';
import { AmbientSoundControls, MiniMusicStatusPill, useAmbientState, useMusicPlayerState } from './AmbientSoundPopover';
import { appConfig } from '../core/AppConfig';
import type { FocusSession } from '../types';

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

export function StatusBar() {
  const currentProject = useStore((s) => s.currentProject);
  const currentNode = useStore((s) => s.currentNode);
  const isDirty = useStore((s) => s.isDirty);
  const isSaving = useStore((s) => s.isSaving);
  const lastSavedAt = useStore((s) => s.lastSavedAt);
  const sessionStartWords = useStore((s) => s.sessionStartWords);
  const focusSessionVersion = useStore((s) => s.focusSessionVersion);
  const editorSelection = useStore((s) => s.editorSelection);
  const typewriter = useStore((s) => s.typewriter);
  const toggleTypewriter = useStore((s) => s.toggleTypewriter);
  const toggleFocusMode = useStore((s) => s.toggleFocusMode);
  const saveProject = useStore((s) => s.saveProject);
  const updateProject = useStore((s) => s.updateProject);
  const lang = useStore((s) => s.language);
  const showWordGoalInBar = useStore((s) => s.showWordGoalInBar);

  const [todayWords, setTodayWords] = useState(0);
  const [goalOpen, setGoalOpen] = useState(false);
  const [ambientOpen, setAmbientOpen] = useState(false);
  const [draftWordGoal, setDraftWordGoal] = useState(0);
  const [draftDailyGoal, setDraftDailyGoal] = useState(0);
  const popRef = useRef<HTMLDivElement>(null);

  const ambient = useAmbientState();
  const musicState = useMusicPlayerState();
  const musicPlaying = musicState.playing;
  const ambientActive = !ambient.muted && (Object.values(ambient.volumes).some((v) => v > 0.01) || ambient.typewriterClicks);

  useEffect(() => {
    if (!currentProject?.id) { setTodayWords(0); return; }
    let cancelled = false;
    invoke<FocusSession[]>('load_focus_sessions', { projectId: currentProject.id })
      .then((list) => {
        if (!cancelled) {
          setTodayWords(
            list
              .filter((s) => isToday(s.started))
              .reduce((sum, s) => sum + Math.max(0, s.wordsEnd - s.wordsStart), 0),
          );
        }
      })
      .catch(() => { if (!cancelled) setTodayWords(0); });
    return () => { cancelled = true; };
  }, [currentProject?.id, focusSessionVersion]);

  useEffect(() => {
    if (!goalOpen && !ambientOpen) return;
    const onDown = (e: PointerEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setGoalOpen(false);
        setAmbientOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGoalOpen(false);
        setAmbientOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [goalOpen, ambientOpen]);

  const projectBinder = currentProject?.binder;
  const deferredBinder = useDeferredValue(projectBinder);
  const deferredNode = useDeferredValue(currentNode);
  const projectWordGoal = currentProject?.wordGoal ?? 0;
  const projectDailyGoal = currentProject?.dailyGoal ?? 0;

  const totalWords = useMemo(
    () => (deferredBinder ? projectWordCount(deferredBinder) : 0),
    [deferredBinder],
  );

  const docCount = useMemo(
    () => (deferredBinder ? flattenDocuments(deferredBinder).length : 0),
    [deferredBinder],
  );

  const activeDocWords = useMemo(
    () => (deferredNode && deferredNode.kind === 'document' ? nodeOwnWordCount(deferredNode) : null),
    [deferredNode],
  );

  const activeDocMinutes = activeDocWords !== null ? Math.max(1, Math.round(activeDocWords / 200)) : 0;

  const progress = projectWordGoal
    ? Math.min(100, (totalWords / projectWordGoal) * 100)
    : 0;

  const sessionDelta = currentProject ? Math.max(0, totalWords - sessionStartWords) : 0;
  const liveTodayWords = todayWords + sessionDelta;

  const projectedFinish = useMemo(() => {
    if (!projectWordGoal || projectWordGoal <= totalWords || projectDailyGoal <= 0) return null;
    const remaining = projectWordGoal - totalWords;
    const days = Math.ceil(remaining / projectDailyGoal);
    const finishDate = new Date(Date.now() + days * 86_400_000);
    return {
      days,
      dateStr: finishDate.toLocaleDateString(lang === 'ru' ? 'ru-RU' : lang, { day: 'numeric', month: 'short', year: 'numeric' }),
    };
  }, [projectWordGoal, projectDailyGoal, totalWords, lang]);

  const openGoalPopover = () => {
    if (!currentProject) return;
    setDraftWordGoal(currentProject.wordGoal || 0);
    setDraftDailyGoal(currentProject.dailyGoal || 0);
    setAmbientOpen(false);
    setGoalOpen((v) => !v);
  };

  const applyGoals = () => {
    updateProject({
      wordGoal: Math.max(0, Math.round(draftWordGoal)),
      dailyGoal: Math.max(0, Math.round(draftDailyGoal)),
    });
    setGoalOpen(false);
  };

  const savedLabel = isSaving
    ? t(lang, 'Сохранение...')
    : isDirty
      ? t(lang, 'Не сохранено')
      : `${t(lang, 'Сохранено')}: ${formatTime(lang, lastSavedAt ? new Date(lastSavedAt) : (currentProject?.modified || new Date()))}`;

  return (
    <div
      ref={popRef}
      data-tutorial="statusbar"
      className="relative h-8 border-t border-border-light dark:border-dark-border bg-paper-surface/95 dark:bg-dark-surface/95 px-3 flex items-center justify-between gap-2 text-xs text-ink-secondary dark:text-dark-text-secondary tabular-nums no-select"
    >
      {/* Left */}
      <div className="flex items-center gap-3 min-w-0 overflow-hidden">
        <button
          onClick={() => void saveProject()}
          title={t(lang, 'Сохранить (Ctrl+S)')}
          className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors shrink-0 ${
            isDirty ? 'text-accent dark:text-dark-accent font-medium' : ''
          }`}
        >
          <Save className="w-3 h-3" />
          <span>{savedLabel}</span>
        </button>

        {currentProject && (
          <button
            onClick={openGoalPopover}
            title={t(lang, 'Настроить цели проекта')}
            className="flex items-center gap-2 px-1.5 py-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors shrink-0"
          >
            <span>
              {formatNumber(lang, totalWords)}
              {showWordGoalInBar && currentProject.wordGoal > 0 ? ` / ${formatNumber(lang, currentProject.wordGoal)}` : ''} {t(lang, 'слов')}
            </span>
            {sessionDelta > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium" title={t(lang, 'Написано за сессию')}>
                +{formatNumber(lang, sessionDelta)}
              </span>
            )}
            {showWordGoalInBar && currentProject.wordGoal > 0 && (
              <div className="w-20 h-1.5 bg-border-light dark:bg-dark-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent dark:bg-dark-accent transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}
          </button>
        )}

        {showWordGoalInBar && currentProject && currentProject.dailyGoal > 0 && (
          <button
            onClick={openGoalPopover}
            title={t(lang, 'Настроить цели проекта')}
            className={`hidden md:flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors shrink-0 ${
              liveTodayWords >= currentProject.dailyGoal ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''
            }`}
          >
            {liveTodayWords >= currentProject.dailyGoal ? <CheckCircle2 className="w-3 h-3" /> : <Target className="w-3 h-3" />}
            <span>
              {t(lang, 'Дневная цель')}: {formatNumber(lang, liveTodayWords)} / {formatNumber(lang, currentProject.dailyGoal)}
            </span>
          </button>
        )}

        {activeDocWords !== null && (
          <div className="hidden lg:flex items-center gap-2 text-ink-tertiary dark:text-dark-text-tertiary shrink-0 border-l border-border-light dark:border-dark-border pl-3">
            <span className="flex items-center gap-1" title={t(lang, 'Слов в текущем документе')}>
              <FileText className="w-3 h-3" />
              {formatNumber(lang, activeDocWords)} {t(lang, 'сл.')}
            </span>
            <span className="flex items-center gap-1" title={t(lang, 'Время чтения')}>
              <Clock className="w-3 h-3" />
              ~{activeDocMinutes} {t(lang, 'мин')}
            </span>
          </div>
        )}

        {editorSelection && editorSelection.chars > 0 && (
          <div className="hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent font-medium shrink-0">
            <span>
              {t(lang, 'Выделено')}: {formatNumber(lang, editorSelection.words)} {t(lang, 'сл.')} · {formatNumber(lang, editorSelection.chars)} {t(lang, 'зн.')}
            </span>
          </div>
        )}
      </div>

      {/* Right */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden xl:flex items-center gap-1.5 mr-2">
          <Flame className="w-3 h-3 text-orange-500 dark:text-orange-400" />
          <span>
            {t(lang, 'Документов:')} {docCount}
            {currentProject && currentProject.trash.length > 0 ? t(lang, ' · Корзина: {count}', { count: currentProject.trash.length }) : ''}
          </span>
        </div>

        <button
          onClick={toggleTypewriter}
          title={t(lang, 'Режим печатной машинки')}
          aria-label={t(lang, 'Режим печатной машинки')}
          className={`p-1 rounded transition-colors ${
            typewriter
              ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
              : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'
          }`}
        >
          <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />
        </button>

        <MiniMusicStatusPill onOpenPlayer={() => { setGoalOpen(false); setAmbientOpen(true); }} />

        <button
          onClick={() => { setGoalOpen(false); setAmbientOpen((v) => !v); }}
          title={t(lang, 'Плеер и атмосферные звуки')}
          aria-label={t(lang, 'Плеер и атмосферные звуки')}
          className={`relative p-1 rounded transition-colors ${
            ambientActive || musicPlaying || ambientOpen
              ? 'bg-accent/15 text-accent dark:bg-dark-accent/20 dark:text-dark-accent'
              : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'
          }`}
        >
          <Headphones className="w-3.5 h-3.5" />
          {(ambientActive || musicPlaying) && (
            <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500" />
          )}
        </button>

        <button
          onClick={toggleFocusMode}
          title={t(lang, 'Режим фокусировки (F11)')}
          aria-label={t(lang, 'Режим фокусировки (F11)')}
          className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-border-light dark:bg-dark-border mx-1" />

        <span className="text-[11px] opacity-75">{appConfig.versionTag}</span>
      </div>

      {/* Goal Editor Popover */}
      {goalOpen && currentProject && (
        <div className="keth-popover absolute bottom-9 left-3 w-72 max-w-[calc(100vw-16px)] p-3.5 rounded-xl border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg shadow-2xl z-50 space-y-3 text-ink dark:text-dark-text">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold text-xs">
              <Target className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'Цели рукописи')}</span>
            </div>
            <button onClick={() => setGoalOpen(false)} className="p-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <label className="block space-y-1">
              <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Общая цель (слов)')}</span>
              <input
                type="number"
                min={0}
                step={500}
                value={draftWordGoal}
                onChange={(e) => setDraftWordGoal(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-ink-secondary dark:text-dark-text-secondary">{t(lang, 'Дневная цель (слов)')}</span>
              <input
                type="number"
                min={0}
                step={100}
                value={draftDailyGoal}
                onChange={(e) => setDraftDailyGoal(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-paper-surface dark:bg-dark-surface border border-border-light dark:border-dark-border focus:outline-none focus:border-accent"
              />
            </label>
          </div>

          {projectedFinish && (
            <div className="p-2 rounded-lg bg-paper-surface dark:bg-dark-surface border border-border-light/70 dark:border-dark-border/70 flex items-center gap-2 text-[11px] text-ink-secondary dark:text-dark-text-secondary">
              <Calendar className="w-3.5 h-3.5 text-accent dark:text-dark-accent shrink-0" />
              <span>
                {t(lang, 'Прогноз завершения')}: <strong className="text-ink dark:text-dark-text">{projectedFinish.dateStr}</strong> (~{projectedFinish.days} {t(lang, 'дн.')})
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              onClick={() => setGoalOpen(false)}
              className="px-2.5 py-1 rounded-lg text-xs hover:bg-paper-elevated dark:hover:bg-dark-elevated"
            >
              {t(lang, 'Отмена')}
            </button>
            <button
              onClick={applyGoals}
              className="px-3 py-1 rounded-lg text-xs font-medium bg-accent text-white dark:bg-dark-accent dark:text-dark-bg hover:opacity-90"
            >
              {t(lang, 'Применить')}
            </button>
          </div>
        </div>
      )}

      {/* Ambient & Music Player Popover */}
      {ambientOpen && (
        <div className="keth-popover keth-player-shell absolute bottom-9 right-3 p-3.5 bg-paper dark:bg-dark-bg z-50 text-ink dark:text-dark-text max-h-[calc(100vh-84px)] overflow-y-auto custom-scrollbar">
          <AmbientSoundControls compact onClose={() => setAmbientOpen(false)} />
        </div>
      )}
    </div>
  );
}
