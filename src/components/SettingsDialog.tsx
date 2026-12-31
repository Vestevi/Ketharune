import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useShallow } from 'zustand/react/shallow';
import { X, Settings as SettingsIcon, Type, BarChart3, Download, Cpu, RotateCcw, LayoutGrid, Brain, RefreshCw, CheckCircle2, Palette, GraduationCap, Upload, BookOpen, Feather, Terminal, Code2, Wifi, WifiOff, Loader2, AlertTriangle, Wand2, BookmarkPlus, Trash2, Sparkles } from 'lucide-react';
import { useStore } from '../store/useStore';
import { LANGUAGES, t, trBackend, type Language } from '../i18n';
import { showAlert, showConfirm } from '../utils/dialog';
import {
  ACCENT_PRESETS, BG_PATTERN_OPTIONS, CRYSTAL_GLASS_TINTS, SEPIA_ACCENT_PRESETS, STUDIO_THEME_PRESETS,
  contrastFgForBg, contrastRatio, generateHarmoniousPalette,
  loadCustomizationProfiles, saveCustomizationProfiles,
  type AnimationSpeed, type BgPattern, type CrystalGlassTint, type EditorPageStyle, type EditorTextAlign,
  type SavedCustomizationProfile, type ScrollbarStyle, type SidebarPosition,
  type UiBorderStyle, type UiDensity, type UiDesign, type UiRadius, type UiShadow,
} from '../utils/theme';
import {
  FONT_OPTIONS,
  MONO_FONT_OPTIONS,
  RECOMMENDED_HEADING_FONTS,
  RECOMMENDED_UI_FONTS,
  getFontFamilyCss,
} from '../utils/fonts';
import { FontGalleryPicker } from './FontGalleryPicker';
import { CrystalTabRail } from './CrystalTabRail';
import { CursorSettingsSection } from './CursorSettingsSection';
import { docTypeLabel, statusLabel } from '../utils/labels';
import { aiPullModel, aiDownloadOllama, aiStartOllama } from '../utils/ai';
import { appConfig } from '../core/AppConfig';
import type { LocalStatus } from '../types';

const LOCAL_MODELS = [
  { id: 'llama3.2', name: 'Llama 3.2 (3B)', size: '2 ГБ' },
  { id: 'llama3.1', name: 'Llama 3.1 (8B)', size: '4.7 ГБ' },
  { id: 'qwen2.5', name: 'Qwen 2.5 (7B)', size: '4.7 ГБ' },
  { id: 'mistral', name: 'Mistral (7B)', size: '4.1 ГБ' },
  { id: 'gemma2', name: 'Gemma 2 (9B)', size: '5.4 ГБ' },
  { id: 'phi3', name: 'Phi-3 (3.8B)', size: '2.3 ГБ' },
  { id: 'deepseek-coder', name: 'DeepSeek Coder (6.7B)', size: '3.8 ГБ' },
  { id: 't-lite', name: 'T-lite (Qwen 1.5B)', size: '1 ГБ' },
];

interface Props {
  onClose: () => void;
}

type Tab = 'appearance' | 'editor' | 'features' | 'analysis' | 'ai' | 'export' | 'system';

const tabs: Array<{ id: Tab; label: string; icon: React.ElementType }> = [
  { id: 'appearance', label: 'Внешний вид', icon: Palette },
  { id: 'editor', label: 'Редактор', icon: Type },
  { id: 'features', label: 'Функции', icon: LayoutGrid },
  { id: 'analysis', label: 'Анализ', icon: BarChart3 },
  { id: 'ai', label: 'Нейросеть', icon: Brain },
  { id: 'export', label: 'Экспорт', icon: Download },
  { id: 'system', label: 'Система', icon: Cpu },
];

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const lang = useStore((s) => s.language);
  return (
    <div className="flex items-center justify-between gap-4 py-2 border-b border-border-light dark:border-dark-border last:border-0">
      <div>
        <div className="text-sm font-medium">{t(lang, label)}</div>
        {hint && <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">{t(lang, hint)}</div>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!on)}
      className={`w-11 h-6 rounded-full transition-colors ${on ? 'bg-accent' : 'bg-gray-300 dark:bg-gray-600'}`}
    >
      <span className={`block w-5 h-5 bg-white rounded-full transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}

function CommitRange({ value, min, max, step, onCommit, formatValue }: { value: number; min: number; max: number; step: number; onCommit: (v: number) => void; formatValue?: (v: number) => string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => onCommit(draft);
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={draft}
        onChange={(e) => setDraft(parseFloat(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      {formatValue && <span className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary min-w-[40px] text-right">{formatValue(draft)}</span>}
    </div>
  );
}

export function SettingsDialog({ onClose }: Props) {
  const [tab, setTab] = useState<Tab>('appearance');
  const s = useStore(useShallow((st) => ({
    accent: st.accent,
    aiApiKey: st.aiApiKey,
    aiBaseUrl: st.aiBaseUrl,
    aiConnection: st.aiConnection,
    aiMaxTokens: st.aiMaxTokens,
    aiModel: st.aiModel,
    aiSystem: st.aiSystem,
    aiTemperature: st.aiTemperature,
    analysisCreative: st.analysisCreative,
    analysisLanguage: st.analysisLanguage,
    analysisScripted: st.analysisScripted,
    animationSpeed: st.animationSpeed,
    appBg: st.appBg,
    appBgBlur: st.appBgBlur,
    appBgOpacity: st.appBgOpacity,
    autosave: st.autosave,
    autosaveSeconds: st.autosaveSeconds,
    bgPattern: st.bgPattern,
    bgPatternOpacity: st.bgPatternOpacity,
    checkAiConnection: st.checkAiConnection,
    contentWidth: st.contentWidth,
    contrastBoost: st.contrastBoost,
    corkCardSize: st.corkCardSize,
    corkColumns: st.corkColumns,
    corkShowStatus: st.corkShowStatus,
    corkShowSynopsis: st.corkShowSynopsis,
    cpuLimit: st.cpuLimit,
    customBg: st.customBg,
    customBorder: st.customBorder,
    customCaret: st.customCaret,
    customCss: st.customCss,
    customEditorBg: st.customEditorBg,
    customFg: st.customFg,
    customHeadingColor: st.customHeadingColor,
    customSelection: st.customSelection,
    customSurface: st.customSurface,
    defaultDocType: st.defaultDocType,
    defaultStatus: st.defaultStatus,
    density: st.density,
    design: st.design,
    editorFont: st.editorFont,
    editorFontSize: st.editorFontSize,
    editorLetterSpacing: st.editorLetterSpacing,
    editorPaddingX: st.editorPaddingX,
    editorPageStyle: st.editorPageStyle,
    editorParagraphIndent: st.editorParagraphIndent,
    editorParagraphSpacing: st.editorParagraphSpacing,
    editorTextAlign: st.editorTextAlign,
    expChapterNewPage: st.expChapterNewPage,
    expIndent: st.expIndent,
    expPageNumbers: st.expPageNumbers,
    expSceneSeparator: st.expSceneSeparator,
    expToc: st.expToc,
    exportFont: st.exportFont,
    exportFormat: st.exportFormat,
    exportLineSpacing: st.exportLineSpacing,
    exportMargin: st.exportMargin,
    exportPageSize: st.exportPageSize,
    focusDefaultMode: st.focusDefaultMode,
    focusMinutes: st.focusMinutes,
    focusWords: st.focusWords,
    headingFont: st.headingFont,
    homeBlockOrder: st.homeBlockOrder,
    inspectorWidth: st.inspectorWidth,
    language: st.language,
    lineHeight: st.lineHeight,
    crystalGlass: st.crystalGlass,
    crystalGlassStrength: st.crystalGlassStrength,
    crystalGlassTint: st.crystalGlassTint,
    cursorGlow: st.cursorGlow,
    cursorGlowIntensity: st.cursorGlowIntensity,
    cursorEffect: st.cursorEffect,
    cursorSkin: st.cursorSkin,
    customCursorDataUrl: st.customCursorDataUrl,
    customCursorHotspotX: st.customCursorHotspotX,
    customCursorHotspotY: st.customCursorHotspotY,
    customCursorWidth: st.customCursorWidth,
    customCursorHeight: st.customCursorHeight,
    customCursorAnimated: st.customCursorAnimated,
    mindColor: st.mindColor,
    mindGrid: st.mindGrid,
    mindNodeWidth: st.mindNodeWidth,
    monoFont: st.monoFont,
    outlineShowSynopsis: st.outlineShowSynopsis,
    outlineShowWords: st.outlineShowWords,
    ramLimit: st.ramLimit,
    reduceMotion: st.reduceMotion,
    resetSettings: st.resetSettings,
    scrollbarStyle: st.scrollbarStyle,
    searchCase: st.searchCase,
    searchRegex: st.searchRegex,
    searchWhole: st.searchWhole,
    setDesign: st.setDesign,
    setEditorFont: st.setEditorFont,
    setEditorFontSize: st.setEditorFontSize,
    setHomeBlockOrder: st.setHomeBlockOrder,
    setTheme: st.setTheme,
    showAcademyInProject: st.showAcademyInProject,
    showBreadcrumbs: st.showBreadcrumbs,
    showComplexity: st.showComplexity,
    showProductivity: st.showProductivity,
    showQuickActions: st.showQuickActions,
    showReadability: st.showReadability,
    showSplash: st.showSplash,
    showStatusBar: st.showStatusBar,
    showTutorialButton: st.showTutorialButton,
    showViewLabels: st.showViewLabels,
    showWordGoalInBar: st.showWordGoalInBar,
    sidebarPosition: st.sidebarPosition,
    sidebarWidth: st.sidebarWidth,
    spellcheck: st.spellcheck,
    startTutorial: st.startTutorial,
    theme: st.theme,
    timelineDefaultArc: st.timelineDefaultArc,
    timelineSortAsc: st.timelineSortAsc,
    typewriter: st.typewriter,
    uiBorderStyle: st.uiBorderStyle,
    uiFont: st.uiFont,
    uiRadius: st.uiRadius,
    uiScale: st.uiScale,
    uiShadow: st.uiShadow,
    updateSettings: st.updateSettings,
    useGrammarEngine: st.useGrammarEngine,
  })));
  const [local, setLocal] = useState<LocalStatus>({ running: false, models: [] });
  const [pulling, setPulling] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [totalRamBytes, setTotalRamBytes] = useState(0);
  const [showCustomCss, setShowCustomCss] = useState(false);
  const [showAllUiFonts, setShowAllUiFonts] = useState(false);
  const [customProfiles, setCustomProfiles] = useState<SavedCustomizationProfile[]>(() => loadCustomizationProfiles());
  const [profileName, setProfileName] = useState('');

  const saveCurrentProfile = () => {
    const name = profileName.trim();
    if (!name) return;
    const item: SavedCustomizationProfile = {
      id: `prof-${Date.now().toString(36)}`,
      name,
      createdAt: Date.now(),
      design: s.design,
      theme: s.theme,
      settings: {
        accent: s.accent,
        customBg: s.customBg,
        customSurface: s.customSurface,
        customBorder: s.customBorder,
        customFg: s.customFg,
        customEditorBg: s.customEditorBg,
        customSelection: s.customSelection,
        customCaret: s.customCaret,
        customHeadingColor: s.customHeadingColor,
        bgPattern: s.bgPattern,
        bgPatternOpacity: s.bgPatternOpacity,
        uiScale: s.uiScale,
        uiFont: s.uiFont,
        headingFont: s.headingFont,
        monoFont: s.monoFont,
        uiRadius: s.uiRadius,
        uiShadow: s.uiShadow,
        uiBorderStyle: s.uiBorderStyle,
        scrollbarStyle: s.scrollbarStyle,
        density: s.density,
        sidebarPosition: s.sidebarPosition,
        editorPageStyle: s.editorPageStyle,
        editorParagraphIndent: s.editorParagraphIndent,
        editorLetterSpacing: s.editorLetterSpacing,
        editorParagraphSpacing: s.editorParagraphSpacing,
        editorTextAlign: s.editorTextAlign,
        editorPaddingX: s.editorPaddingX,
        animationSpeed: s.animationSpeed,
        contrastBoost: s.contrastBoost,
        crystalGlass: s.crystalGlass,
        crystalGlassStrength: s.crystalGlassStrength,
        crystalGlassTint: s.crystalGlassTint,
        cursorGlow: s.cursorGlow,
        cursorGlowIntensity: s.cursorGlowIntensity,
        cursorEffect: s.cursorEffect,
        cursorSkin: s.cursorSkin,
        editorFont: s.editorFont,
        editorFontSize: s.editorFontSize,
        lineHeight: s.lineHeight,
        contentWidth: s.contentWidth,
        customCss: s.customCss,
      },
    };
    const next = [item, ...customProfiles.filter((p) => p.name.toLowerCase() !== name.toLowerCase())];
    saveCustomizationProfiles(next);
    setCustomProfiles(next);
    setProfileName('');
  };

  const applySavedProfile = (prof: SavedCustomizationProfile) => {
    s.setDesign(prof.design);
    s.setTheme(prof.theme);
    s.updateSettings(prof.settings);
  };

  const deleteSavedProfile = (id: string) => {
    const next = customProfiles.filter((p) => p.id !== id);
    saveCustomizationProfiles(next);
    setCustomProfiles(next);
  };

  const exportAppearanceJson = () => {
    const payload = {
      version: 2,
      design: s.design,
      theme: s.theme,
      accent: s.accent,
      customBg: s.customBg,
      customSurface: s.customSurface,
      customBorder: s.customBorder,
      customFg: s.customFg,
      customEditorBg: s.customEditorBg,
      customSelection: s.customSelection,
      customCaret: s.customCaret,
      customHeadingColor: s.customHeadingColor,
      appBgOpacity: s.appBgOpacity,
      appBgBlur: s.appBgBlur,
      bgPattern: s.bgPattern,
      bgPatternOpacity: s.bgPatternOpacity,
      uiScale: s.uiScale,
      uiFont: s.uiFont,
      headingFont: s.headingFont,
      monoFont: s.monoFont,
      uiRadius: s.uiRadius,
      uiShadow: s.uiShadow,
      uiBorderStyle: s.uiBorderStyle,
      scrollbarStyle: s.scrollbarStyle,
      density: s.density,
      sidebarPosition: s.sidebarPosition,
      showViewLabels: s.showViewLabels,
      showStatusBar: s.showStatusBar,
      showBreadcrumbs: s.showBreadcrumbs,
      showQuickActions: s.showQuickActions,
      showWordGoalInBar: s.showWordGoalInBar,
      editorPageStyle: s.editorPageStyle,
      editorParagraphIndent: s.editorParagraphIndent,
      editorLetterSpacing: s.editorLetterSpacing,
      editorParagraphSpacing: s.editorParagraphSpacing,
      editorTextAlign: s.editorTextAlign,
      editorPaddingX: s.editorPaddingX,
      animationSpeed: s.animationSpeed,
      contrastBoost: s.contrastBoost,
      crystalGlass: s.crystalGlass,
      crystalGlassStrength: s.crystalGlassStrength,
      crystalGlassTint: s.crystalGlassTint,
      cursorGlow: s.cursorGlow,
      customCss: s.customCss,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ketharune-theme-${s.design}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importAppearanceJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');
        const next: Record<string, unknown> = {};
        if (['current', 'new', 'studio', 'zen', 'cyber'].includes(parsed.design)) next.design = parsed.design as UiDesign;
        if (['light', 'dark', 'sepia'].includes(parsed.theme)) next.theme = parsed.theme;
        for (const k of ['accent', 'customBg', 'customSurface', 'customBorder', 'customFg', 'customEditorBg', 'customSelection', 'customCaret', 'customHeadingColor', 'uiFont', 'headingFont', 'monoFont', 'customCss']) {
          if (typeof parsed[k] === 'string') next[k] = parsed[k];
        }
        for (const k of ['uiScale', 'appBgOpacity', 'appBgBlur', 'bgPatternOpacity', 'editorLetterSpacing', 'editorParagraphSpacing', 'editorPaddingX', 'crystalGlassStrength']) {
          if (typeof parsed[k] === 'number' && Number.isFinite(parsed[k])) next[k] = parsed[k];
        }
        if (typeof next.crystalGlassStrength !== 'number' && typeof parsed.liquidGlassStrength === 'number' && Number.isFinite(parsed.liquidGlassStrength)) {
          next.crystalGlassStrength = parsed.liquidGlassStrength;
        }
        const importedTint = parsed.crystalGlassTint ?? parsed.liquidGlassTint;
        if (CRYSTAL_GLASS_TINTS.includes(importedTint)) next.crystalGlassTint = importedTint;
        if (BG_PATTERN_OPTIONS.includes(parsed.bgPattern)) next.bgPattern = parsed.bgPattern;
        if (['left', 'justify'].includes(parsed.editorTextAlign)) next.editorTextAlign = parsed.editorTextAlign;
        if (['off', 'fast', 'normal', 'smooth'].includes(parsed.animationSpeed)) next.animationSpeed = parsed.animationSpeed;
        if (['sharp', 'soft', 'rounded', 'pill'].includes(parsed.uiRadius)) next.uiRadius = parsed.uiRadius;
        if (['none', 'subtle', 'elevated'].includes(parsed.uiShadow)) next.uiShadow = parsed.uiShadow;
        if (['subtle', 'crisp', 'accent'].includes(parsed.uiBorderStyle)) next.uiBorderStyle = parsed.uiBorderStyle;
        if (['thin', 'normal', 'hidden'].includes(parsed.scrollbarStyle)) next.scrollbarStyle = parsed.scrollbarStyle;
        if (['compact', 'comfortable', 'spacious'].includes(parsed.density)) next.density = parsed.density;
        if (['left', 'right'].includes(parsed.sidebarPosition)) next.sidebarPosition = parsed.sidebarPosition;
        if (['seamless', 'paper', 'framed'].includes(parsed.editorPageStyle)) next.editorPageStyle = parsed.editorPageStyle;
        for (const k of ['showViewLabels', 'showStatusBar', 'showBreadcrumbs', 'showQuickActions', 'showWordGoalInBar', 'editorParagraphIndent', 'contrastBoost', 'crystalGlass', 'cursorGlow']) {
          if (typeof parsed[k] === 'boolean') next[k] = parsed[k];
        }
        if (typeof next.crystalGlass !== 'boolean' && typeof parsed.liquidGlass === 'boolean') {
          next.crystalGlass = parsed.liquidGlass;
        }
        s.updateSettings(next);
        void showAlert(t(s.language, 'Оформление успешно импортировано.'));
      } catch {
        void showAlert(t(s.language, 'Не удалось прочитать файл оформления.'));
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    invoke<number>('get_total_ram_bytes').then(setTotalRamBytes).catch(() => {});
  }, []);

  const ramLimitGb = totalRamBytes > 0
    ? (totalRamBytes * (s.ramLimit / 100) / (1024 * 1024 * 1024)).toFixed(1)
    : ((s.ramLimit / 100) * 8).toFixed(1);

  const refreshLocal = async () => {
    const conn = await s.checkAiConnection({ autoConnectOllama: true });
    setLocal({ running: conn.localRunning, models: conn.localModels });
  };
  useEffect(() => {
    if (tab !== 'ai') return;
    const timer = window.setTimeout(() => {
      void refreshLocal();
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  useEffect(() => {
    setLocal({ running: s.aiConnection.localRunning, models: s.aiConnection.localModels });
  }, [s.aiConnection.localRunning, s.aiConnection.localModels]);

  const installModel = async (id: string) => {
    setPulling(id);
    try {
      await aiPullModel(id);
      await refreshLocal();
      void showAlert(t(s.language, 'Модель {id} установлена. Выберите её в поле «Модель» и укажите Base URL http://127.0.0.1:11434/v1', { id }));
    } catch (e) {
      void showAlert(t(s.language, 'Ошибка установки: {error}', { error: trBackend(s.language, String(e)) }));
    } finally {
      setPulling(null);
    }
  };

  const startOllama = async () => {
    setStarting(true);
    try {
      await aiStartOllama();
      await refreshLocal();
      void showAlert(t(s.language, 'Ollama запущена.'));
    } catch (e) {
      void showAlert(t(s.language, 'Не удалось запустить Ollama: {error}', { error: trBackend(s.language, String(e)) }));
    } finally {
      setStarting(false);
    }
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 bg-black/50 flex items-center justify-center z-[10060]"
      style={{ top: 'var(--titlebar-h, 0px)' }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className={`keth-modal bg-paper dark:bg-dark-bg w-full flex flex-col overflow-hidden ${
          s.design === 'new' || s.design === 'cyber'
            ? 'max-w-4xl h-[680px] max-h-[88vh]'
            : s.design === 'zen'
              ? 'max-w-3xl h-[660px] max-h-[88vh]'
              : 'max-w-3xl h-[640px] max-h-[88vh]'
        }`}
      >
        <div
          className={`keth-modal-header border-b border-border-light dark:border-dark-border flex items-center justify-between ${
            s.design === 'zen' ? 'px-7 pt-6 pb-3' : s.design === 'cyber' ? 'px-5 py-3.5' : 'px-6 py-5'
          }`}
        >
          <div className="flex items-center gap-3">
            <SettingsIcon className={`text-accent dark:text-dark-accent ${s.design === 'cyber' ? 'w-5 h-5' : 'w-6 h-6'}`} />
            <h2 className={s.design === 'cyber' ? 'text-base font-bold' : s.design === 'studio' ? 'text-2xl font-bold' : 'text-xl font-semibold'}>
              {s.design === 'cyber'
                ? `[ ${t(s.language, 'Настройки и кастомизация')} // ${appConfig.versionTag} ]`
                : t(s.language, 'Настройки и кастомизация')}
            </h2>
          </div>
          <button
            onClick={onClose}
            className={`p-2 hover:bg-paper-elevated dark:hover:bg-dark-elevated ${
              s.design === 'cyber' ? 'rounded-sm border border-accent/30' : s.design === 'new' || s.design === 'zen' ? 'rounded-full' : 'rounded-lg'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`flex-1 flex overflow-hidden ${s.design === 'new' || s.design === 'zen' ? 'flex-col' : 'flex-row'}`}>
          {s.design === 'new' || s.design === 'zen' ? (
            <div
              className={`shrink-0 overflow-x-auto no-scrollbar ${
                s.design === 'new'
                  ? 'px-6 py-3 border-b border-border-light/60 dark:border-dark-border/60 bg-paper-surface/40 dark:bg-dark-surface/40'
                  : 'px-7 pb-2 pt-1 border-b border-border-light/50 dark:border-dark-border/50 flex justify-center'
              }`}
            >
              <CrystalTabRail
                seamless={s.design === 'zen'}
                activeKey={`${tab}:${s.design}`}
                className={
                  s.design === 'new'
                    ? 'p-1 gap-1 rounded-full border border-border-light/60 dark:border-dark-border/60 bg-paper/60 dark:bg-dark-bg/40'
                    : 'gap-1.5'
                }
              >
                {tabs.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      data-cg-item="true"
                      data-cg-active={active ? 'true' : undefined}
                      onClick={() => setTab(item.id)}
                      className={`keth-fluid-btn flex items-center gap-2 whitespace-nowrap transition-colors shrink-0 ${
                        s.design === 'new'
                          ? `px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                              active
                                ? 'text-accent dark:text-dark-accent'
                                : 'text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                            }`
                          : `px-3 py-1.5 rounded-full text-xs font-medium ${
                              active
                                ? 'text-accent dark:text-dark-accent font-semibold'
                                : 'text-ink-tertiary hover:text-ink dark:hover:text-dark-text'
                            }`
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t(s.language, item.label)}</span>
                    </button>
                  );
                })}
              </CrystalTabRail>
            </div>
          ) : (
            <div
              className={`shrink-0 border-r border-border-light dark:border-dark-border p-2 overflow-y-auto custom-scrollbar ${
                s.design === 'cyber' ? 'w-48 font-mono bg-paper-surface/40 dark:bg-dark-bg/40' : s.design === 'studio' ? 'w-48 bg-paper-surface/50 dark:bg-dark-surface/50' : 'w-44'
              }`}
            >
              <CrystalTabRail seamless activeKey={`${tab}:${s.design}`} className="flex-col items-stretch gap-1 w-full">
                {tabs.map((item, idx) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][idx] ?? String(idx + 1);
                  return (
                    <button
                      key={item.id}
                      data-cg-item="true"
                      data-cg-active={active ? 'true' : undefined}
                      onClick={() => setTab(item.id)}
                      className={`keth-fluid-btn w-full flex items-center gap-2.5 transition-colors text-left ${
                        s.design === 'cyber'
                          ? `px-2.5 py-2 rounded-sm text-xs ${
                              active
                                ? 'text-accent dark:text-dark-accent font-bold'
                                : 'hover:bg-paper-elevated/50 dark:hover:bg-dark-elevated/50'
                            }`
                          : s.design === 'studio'
                            ? `px-3 py-2.5 rounded-md text-sm ${
                                active
                                  ? 'text-accent dark:text-dark-accent font-semibold'
                                  : 'hover:bg-paper-elevated/70 dark:hover:bg-dark-elevated/70'
                              }`
                            : `p-3 rounded-lg text-sm ${
                                active ? 'text-accent dark:text-dark-accent font-semibold' : 'hover:bg-paper-elevated dark:hover:bg-dark-elevated'
                              }`
                      }`}
                    >
                      {s.design === 'cyber' ? (
                        <span className="text-[10px] opacity-70 shrink-0">[{String(idx + 1).padStart(2, '0')}]</span>
                      ) : s.design === 'studio' ? (
                        <span className="w-5 font-serif text-xs opacity-65 shrink-0">{roman}.</span>
                      ) : (
                        <Icon className="w-5 h-5 shrink-0" />
                      )}
                      <span className={`${s.design === 'cyber' ? 'uppercase tracking-wider text-[11px]' : 'font-medium'} truncate`}>
                        {t(s.language, item.label)}
                      </span>
                    </button>
                  );
                })}
              </CrystalTabRail>
            </div>
          )}
          <div key={tab} className={`keth-view-enter flex-1 overflow-y-auto custom-scrollbar ${s.design === 'zen' ? 'px-8 py-5' : 'p-6'}`}>
            {tab === 'appearance' && (
              <div className="space-y-2">
                {/* Layout designs */}
                <div className="py-3 border-b border-border-light dark:border-dark-border">
                  <div className="text-sm font-semibold mb-0.5">{t(s.language, 'Дизайн интерфейса')}</div>
                  <div className="text-xs text-ink-secondary dark:text-dark-text-secondary mb-3">{t(s.language, '5 полностью разных макетов с полной поддержкой всех функций')}</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {/* Classic */}
                    <button
                      onClick={() => s.setDesign('current')}
                      className={`p-3 rounded-xl border-2 flex flex-col items-center justify-start text-center gap-1.5 transition-all ${s.design === 'current' ? 'border-accent bg-accent/5 text-accent dark:border-dark-accent dark:text-dark-accent shadow-sm' : 'border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:border-accent/50 dark:hover:border-dark-accent/50'}`}
                    >
                      <div className="w-full h-14 rounded-lg border border-border-light dark:border-dark-border bg-[#fbf7f0] dark:bg-[#1a1816] overflow-hidden flex flex-col">
                        <div className="h-2 bg-[#ffffff] dark:bg-[#2a2622] border-b border-[#e5dfd6] dark:border-[#3a3632] flex items-center px-1 gap-1">
                          <span className="w-1 h-1 rounded-full bg-accent/80" />
                          <span className="w-5 h-0.5 rounded bg-ink/20 dark:bg-white/20" />
                        </div>
                        <div className="h-1.5 bg-[#ffffff]/80 dark:bg-[#2a2622]/80 border-b border-[#e5dfd6] dark:border-[#3a3632] flex items-center px-1 gap-1">
                          <span className="w-2.5 h-0.5 rounded bg-accent" />
                          <span className="w-2.5 h-0.5 rounded bg-ink/15 dark:bg-white/15" />
                          <span className="w-2.5 h-0.5 rounded bg-ink/15 dark:bg-white/15" />
                        </div>
                        <div className="flex-1 flex min-h-0">
                          <div className="w-5 border-r border-[#e5dfd6] dark:border-[#3a3632] bg-[#ffffff]/60 dark:bg-[#2a2622]/60" />
                          <div className="flex-1 p-1 space-y-0.5">
                            <div className="w-7 h-1 rounded bg-ink/25 dark:bg-white/25" />
                            <div className="w-full h-0.5 rounded bg-ink/15 dark:bg-white/15" />
                          </div>
                          <div className="w-4 border-l border-[#e5dfd6] dark:border-[#3a3632] bg-[#ffffff]/60 dark:bg-[#2a2622]/60" />
                        </div>
                        <div className="h-1.5 bg-[#ffffff] dark:bg-[#2a2622] border-t border-[#e5dfd6] dark:border-[#3a3632]" />
                      </div>
                      <div className="flex items-center gap-1">
                        <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-xs font-semibold">{t(s.language, 'Классический')}</span>
                      </div>
                      <div className="text-[10px] leading-3 text-ink-tertiary dark:text-dark-text-tertiary">{t(s.language, 'Полный интерфейс с меню')}</div>
                    </button>

                    {/* Minimalist */}
                    <button
                      onClick={() => s.setDesign('new')}
                      className={`p-3 rounded-xl border-2 flex flex-col items-center justify-start text-center gap-1.5 transition-all ${s.design === 'new' ? 'border-accent bg-accent/5 text-accent dark:border-dark-accent dark:text-dark-accent shadow-sm' : 'border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:border-accent/50 dark:hover:border-dark-accent/50'}`}
                    >
                      <div className="w-full h-14 rounded-lg border border-[#d6dce6] dark:border-[#232936] bg-[#eef1f6] dark:bg-[#0a0c10] overflow-hidden flex p-1 gap-1">
                        <div className="w-2.5 flex flex-col items-center gap-0.5">
                          <span className="w-1.5 h-1.5 rounded bg-accent" />
                          <span className="w-1.5 h-0.5 rounded bg-slate-400/50" />
                          <span className="w-1.5 h-0.5 rounded bg-slate-400/50 mt-auto" />
                        </div>
                        <div className="flex-1 flex flex-col gap-1 min-w-0">
                          <div className="h-1.5 flex items-center justify-center">
                            <span className="w-8 h-1.5 rounded-full bg-white dark:bg-[#13171f]" />
                          </div>
                          <div className="flex-1 flex gap-1 min-h-0">
                            <div className="w-4 rounded bg-[#f7f8fa] dark:bg-[#101318]" />
                            <div className="flex-1 rounded bg-white dark:bg-[#13171f] p-1 space-y-0.5">
                              <div className="w-6 h-0.5 rounded bg-slate-500/40" />
                              <div className="w-full h-0.5 rounded bg-slate-400/30" />
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Palette className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-xs font-semibold">{t(s.language, 'Минимализм')}</span>
                      </div>
                      <div className="text-[10px] leading-3 text-ink-tertiary dark:text-dark-text-tertiary">{t(s.language, 'Левая панель и парящие листы')}</div>
                    </button>

                    {/* Book Studio */}
                    <button
                      onClick={() => s.setDesign('studio')}
                      className={`p-3 rounded-xl border-2 flex flex-col items-center justify-start text-center gap-1.5 transition-all ${s.design === 'studio' ? 'border-accent bg-accent/5 text-accent dark:border-dark-accent dark:text-dark-accent shadow-sm' : 'border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:border-accent/50 dark:hover:border-dark-accent/50'}`}
                    >
                      <div className="w-full h-14 rounded-lg border border-[#e0d6c2] dark:border-[#312a22] bg-[#f3ede1] dark:bg-[#13100d] overflow-hidden flex flex-col p-1 gap-1">
                        <div className="h-1.5 flex items-center justify-center">
                          <span className="w-10 h-0.5 rounded bg-amber-900/30 dark:bg-amber-100/30" />
                        </div>
                        <div className="flex-1 flex gap-1 min-h-0">
                          <div className="w-4 rounded bg-[#f9f4ea] dark:bg-[#181411]" />
                          <div className="flex-1 rounded bg-[#fffdf8] dark:bg-[#1d1915] p-1 space-y-0.5">
                            <div className="w-7 h-0.5 rounded bg-amber-900/35 dark:bg-amber-100/35" />
                            <div className="w-full h-0.5 rounded bg-amber-900/15 dark:bg-amber-100/15" />
                          </div>
                        </div>
                        <div className="h-2 flex items-center justify-center">
                          <span className="w-14 h-2 rounded-full bg-[#fffdf8] dark:bg-[#1d1915] border border-[#e0d6c2] dark:border-[#312a22] flex items-center justify-center gap-1">
                            <span className="w-2 h-1 rounded-full bg-accent" />
                            <span className="w-1 h-1 rounded-full bg-amber-900/25 dark:bg-amber-100/25" />
                            <span className="w-1 h-1 rounded-full bg-amber-900/25 dark:bg-amber-100/25" />
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-xs font-semibold">{t(s.language, 'Книжная студия')}</span>
                      </div>
                      <div className="text-[10px] leading-3 text-ink-tertiary dark:text-dark-text-tertiary">{t(s.language, 'Нижний док и книжный макет')}</div>
                    </button>

                    {/* Zen Focus */}
                    <button
                      onClick={() => s.setDesign('zen')}
                      className={`p-3 rounded-xl border-2 flex flex-col items-center justify-start text-center gap-1.5 transition-all ${s.design === 'zen' ? 'border-accent bg-accent/5 text-accent dark:border-dark-accent dark:text-dark-accent shadow-sm' : 'border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:border-accent/50 dark:hover:border-dark-accent/50'}`}
                    >
                      <div className="w-full h-14 rounded-lg border border-[#d6e1da] dark:border-[#20312a] bg-[#edf2ee] dark:bg-[#0b110f] overflow-hidden flex flex-col p-1 gap-1">
                        <div className="h-2 flex items-center justify-between gap-1">
                          <span className="w-3 h-1.5 rounded-full bg-white dark:bg-[#121b18]" />
                          <span className="flex-1 h-1.5 rounded-full bg-white dark:bg-[#121b18] flex items-center justify-center gap-0.5">
                            <span className="w-2.5 h-1 rounded-full bg-accent" />
                            <span className="w-1.5 h-0.5 rounded-full bg-emerald-800/25 dark:bg-emerald-200/25" />
                          </span>
                          <span className="w-3 h-1.5 rounded-full bg-white dark:bg-[#121b18]" />
                        </div>
                        <div className="flex-1 rounded-lg bg-[#fafcfa] dark:bg-[#121b18] p-1.5 relative">
                          <div className="w-9 h-0.5 rounded bg-emerald-900/30 dark:bg-emerald-100/30 mx-auto mb-1" />
                          <div className="w-4/5 h-0.5 rounded bg-emerald-900/15 dark:bg-emerald-100/15 mx-auto" />
                          <span className="absolute bottom-1 right-1 w-5 h-1 rounded-full bg-emerald-900/20 dark:bg-emerald-100/20" />
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Feather className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-xs font-semibold">{t(s.language, 'Дзен-фокус')}</span>
                      </div>
                      <div className="text-[10px] leading-3 text-ink-tertiary dark:text-dark-text-tertiary">{t(s.language, 'Верхние капсулы и максимум холста')}</div>
                    </button>

                    {/* Cyber / Neon Studio */}
                    <button
                      onClick={() => s.setDesign('cyber')}
                      className={`p-3 rounded-xl border-2 flex flex-col items-center justify-start text-center gap-1.5 transition-all ${s.design === 'cyber' ? 'border-accent bg-accent/5 text-accent dark:border-dark-accent dark:text-dark-accent shadow-sm' : 'border-border-light dark:border-dark-border text-ink-secondary dark:text-dark-text-secondary hover:border-accent/50 dark:hover:border-dark-accent/50'}`}
                    >
                      <div className="w-full h-14 rounded-lg border border-[#ccd5ea] dark:border-[#1e2747] bg-[#e9edf7] dark:bg-[#070911] overflow-hidden flex">
                        <div className="flex-1 flex flex-col p-1 gap-0.5 min-w-0">
                          <div className="h-1.5 rounded-sm bg-[#f0f3fb] dark:bg-[#0b0e1a] border border-accent/30" />
                          <div className="flex-1 flex gap-0.5 min-h-0">
                            <div className="w-4 rounded-sm bg-[#f8fafe] dark:bg-[#0e1221] border border-[#ccd5ea] dark:border-[#1e2747]" />
                            <div className="flex-1 rounded-sm bg-[#f8fafe] dark:bg-[#0e1221] border border-accent/30 p-1 space-y-0.5">
                              <div className="w-6 h-0.5 bg-accent/60" />
                              <div className="w-full h-0.5 bg-indigo-400/30" />
                            </div>
                          </div>
                        </div>
                        <div className="w-2.5 bg-[#f0f3fb] dark:bg-[#0b0e1a] border-l border-[#ccd5ea] dark:border-[#1e2747] flex flex-col items-center py-1 gap-0.5">
                          <span className="w-1.5 h-1.5 rounded-sm bg-accent" />
                          <span className="w-1.5 h-1 rounded-sm bg-indigo-400/40" />
                          <span className="w-1.5 h-1 rounded-sm bg-indigo-400/40 mt-auto" />
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Terminal className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-xs font-semibold">{t(s.language, 'Неон-студия')}</span>
                      </div>
                      <div className="text-[10px] leading-3 text-ink-tertiary dark:text-dark-text-tertiary">{t(s.language, 'Правая панель и кокпит-режим')}</div>
                    </button>
                  </div>
                  <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mt-2">
                    {t(s.language, 'Мгновенное переключение, данные и настройки не затрагиваются.')}
                  </div>
                </div>

                {/* 1B. CRYSTAL GLASS MODE (original Ketharune faceted glassmorphism) */}
                <div className="py-3 border-b border-border-light dark:border-dark-border space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-4 h-4 text-accent dark:text-dark-accent" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">{t(s.language, 'Кристальное стекло (Crystal Glass)')}</div>
                        <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">
                          {t(s.language, 'Оригинальный полупрозрачный кристаллический интерфейс Ketharune с матовым стеклом, граневыми бликами и мягкой глубиной')}
                        </div>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={s.crystalGlass}
                        onChange={(e) => s.updateSettings({ crystalGlass: e.target.checked })}
                      />
                      <div className="w-11 h-6 bg-border-light dark:bg-dark-border rounded-full peer peer-checked:bg-accent transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:shadow after:transition-transform peer-checked:after:translate-x-5" />
                    </label>
                  </div>

                  {s.crystalGlass && (
                    <div className="p-3 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium">{t(s.language, 'Глубина и размытие стекла')}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.25}
                            max={1}
                            step={0.05}
                            value={s.crystalGlassStrength}
                            onChange={(e) => s.updateSettings({ crystalGlassStrength: parseFloat(e.target.value) })}
                            className="w-32"
                          />
                          <span className="text-xs font-mono tabular-nums w-9 text-right">{Math.round(s.crystalGlassStrength * 100)}%</span>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <span className="text-xs font-medium block">{t(s.language, 'Оттенок кристалла')}</span>
                        <div className="flex flex-wrap gap-1.5">
                          {([
                            ['auto', 'Авто'],
                            ['crystal', 'Кристалл'],
                            ['aurora', 'Аврора'],
                            ['warm', 'Тёплый'],
                            ['prism', 'Призма'],
                          ] as Array<[CrystalGlassTint, string]>).map(([tintId, label]) => {
                            const active = s.crystalGlassTint === tintId;
                            return (
                              <button
                                key={tintId}
                                type="button"
                                onClick={() => s.updateSettings({ crystalGlassTint: tintId })}
                                className={`px-2.5 py-1 rounded-lg border text-xs transition-all ${
                                  active
                                    ? 'bg-accent text-white border-accent font-semibold shadow-sm'
                                    : 'border-border-light dark:border-dark-border hover:border-accent/50'
                                }`}
                              >
                                {t(s.language, label)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                {/* 1C. CURSOR GLOW 0-100%, VISUAL EFFECTS, 29 SKINS & GUIDED CUSTOM CURSOR UPLOADER */}
                <CursorSettingsSection />
                </div>

                {/* 2. ONE-CLICK MOOD PRESETS (20 themes) + SMART PALETTE GENERATOR */}
                <div className="py-3 border-b border-border-light dark:border-dark-border">
                  <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                    <div className="text-sm font-semibold">{t(s.language, 'Готовые темы-настроения')} ({STUDIO_THEME_PRESETS.length})</div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          const pal = generateHarmoniousPalette(s.theme === 'dark');
                          s.updateSettings(pal);
                        }}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-accent/12 text-accent dark:bg-dark-accent/15 dark:text-dark-accent hover:bg-accent/20 font-semibold flex items-center gap-1"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>{t(s.language, 'Случайная гармония')}</span>
                      </button>
                      {(s.customBg || s.customSurface || s.customBorder || s.customFg || s.customEditorBg || s.customSelection || s.customCaret || s.customHeadingColor || s.bgPattern !== 'none') && (
                        <button
                          onClick={() => s.updateSettings({
                            customBg: '', customSurface: '', customBorder: '', customFg: '',
                            customEditorBg: '', customSelection: '', customCaret: '', customHeadingColor: '',
                            bgPattern: 'none', uiRadius: 'soft', uiShadow: 'subtle', uiBorderStyle: 'subtle',
                          })}
                          className="text-[11px] text-accent dark:text-dark-accent hover:underline"
                        >
                          {t(s.language, 'Сбросить цвета')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-ink-secondary dark:text-dark-text-secondary mb-2.5">{t(s.language, 'Применяет гармоничную палитру, углы и тени в один клик')}</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {STUDIO_THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        onClick={() => {
                          s.setTheme(preset.theme);
                          s.updateSettings({
                            accent: preset.accent,
                            customBg: preset.customBg,
                            customSurface: preset.customSurface,
                            customBorder: preset.customBorder,
                            customFg: preset.customFg,
                            bgPattern: preset.bgPattern ?? 'none',
                            uiRadius: preset.uiRadius,
                            uiShadow: preset.uiShadow,
                            uiBorderStyle: preset.uiBorderStyle,
                          });
                        }}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface hover:border-accent dark:hover:border-dark-accent transition-all text-left"
                      >
                        <span className="flex items-center -space-x-1 shrink-0">
                          {preset.swatch.map((col, idx) => (
                            <span key={idx} className="w-3.5 h-3.5 rounded-full border border-black/15" style={{ backgroundColor: col }} />
                          ))}
                        </span>
                        <span className="text-[11px] font-medium truncate">{t(s.language, preset.label)}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2B. SAVED USER CUSTOMIZATION PROFILES */}
                <div className="py-3 border-b border-border-light dark:border-dark-border space-y-2">
                  <div className="text-sm font-semibold">{t(s.language, 'Ваши профили оформления')}</div>
                  <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">
                    {t(s.language, 'Сохраняйте полные наборы дизайна, цветов, текстур и шрифтов и переключайтесь за 1 клик')}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') saveCurrentProfile(); }}
                      placeholder={t(s.language, 'Название профиля (например: Ночной роман)...')}
                      className="input text-xs flex-1"
                    />
                    <button
                      onClick={saveCurrentProfile}
                      disabled={!profileName.trim()}
                      className="btn btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>{t(s.language, 'Сохранить профиль')}</span>
                    </button>
                  </div>
                  {customProfiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {customProfiles.map((prof) => (
                        <div
                          key={prof.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface text-xs"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: prof.settings.accent || '#d97706' }}
                          />
                          <button
                            onClick={() => applySavedProfile(prof)}
                            className="font-medium hover:text-accent dark:hover:text-dark-accent"
                          >
                            {prof.name}
                          </button>
                          <button
                            onClick={() => deleteSavedProfile(prof.id)}
                            className="text-ink-tertiary hover:text-red-500 ml-0.5"
                            title={t(s.language, 'Удалить')}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. BASE THEME & FULL PALETTE */}
                <Row label="Тема" hint="Светлая, тёмная или сепия">
                  <select value={s.theme} onChange={(e) => s.setTheme(e.target.value as 'light' | 'dark' | 'sepia')} className="input text-sm w-auto">
                    <option value="light">{t(s.language, 'Светлая')}</option>
                    <option value="dark">{t(s.language, 'Тёмная')}</option>
                    <option value="sepia">{t(s.language, 'Сепия')}</option>
                  </select>
                </Row>

                <div className="py-3 border-b border-border-light dark:border-dark-border">
                  <div className="text-sm font-medium mb-1">{t(s.language, 'Акцентный цвет')}</div>
                  <div className="text-xs text-ink-secondary dark:text-dark-text-secondary mb-2">{t(s.language, 'Цвет выделения, кнопок и ссылок')}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(s.theme === 'sepia' ? SEPIA_ACCENT_PRESETS : ACCENT_PRESETS).map((c) => (
                      <button
                        key={c}
                        onClick={() => s.updateSettings({ accent: c })}
                        className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${s.accent === c ? 'border-ink dark:border-dark-text scale-110' : 'border-transparent'}`}
                        style={{ background: c }}
                      />
                    ))}
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input type="color" value={s.accent} onChange={(e) => s.updateSettings({ accent: e.target.value })} className="w-7 h-7 rounded cursor-pointer" />
                      {t(s.language, 'Свой')}
                    </label>
                  </div>
                </div>

                <Row label="Свой фон" hint="Пусто = тема по умолчанию">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={s.customBg || '#fbf7f0'}
                      onChange={(e) => {
                        const bg = e.target.value;
                        s.updateSettings({ customBg: bg });
                        const curFg = s.customFg || '#221e1a';
                        if (!s.customFg || curFg.toLowerCase() === bg.toLowerCase() || contrastRatio(curFg, bg) < 2) {
                          s.updateSettings({ customFg: contrastFgForBg(bg) });
                        }
                      }}
                      className="w-10 h-8 rounded cursor-pointer"
                    />
                    {s.customBg && (
                      <button onClick={() => s.updateSettings({ customBg: '' })} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">
                        {t(s.language, 'Сбросить')}
                      </button>
                    )}
                  </div>
                </Row>
                <Row label="Цвет панелей и карточек" hint="Боковые панели, шапка, карточки">
                  <div className="flex items-center gap-2">
                    <input type="color" value={s.customSurface || '#ffffff'} onChange={(e) => s.updateSettings({ customSurface: e.target.value })} className="w-10 h-8 rounded cursor-pointer" />
                    {s.customSurface && (
                      <button onClick={() => s.updateSettings({ customSurface: '' })} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">
                        {t(s.language, 'Сбросить')}
                      </button>
                    )}
                  </div>
                </Row>
                <Row label="Цвет границ" hint="Рамки панелей и полей ввода">
                  <div className="flex items-center gap-2">
                    <input type="color" value={s.customBorder || '#e5dfd6'} onChange={(e) => s.updateSettings({ customBorder: e.target.value })} className="w-10 h-8 rounded cursor-pointer" />
                    {s.customBorder && (
                      <button onClick={() => s.updateSettings({ customBorder: '' })} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">
                        {t(s.language, 'Сбросить')}
                      </button>
                    )}
                  </div>
                </Row>
                <Row label="Свой цвет текста">
                  <div className="flex items-center gap-2">
                    <input type="color" value={s.customFg || '#221e1a'} onChange={(e) => s.updateSettings({ customFg: e.target.value })} className="w-10 h-8 rounded cursor-pointer" />
                    {s.customFg && (
                      <button onClick={() => s.updateSettings({ customFg: '' })} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">
                        {t(s.language, 'Сбросить')}
                      </button>
                    )}
                  </div>
                </Row>
                <Row label="Отдельный фон листа редактора" hint="Позволяет задать цвет бумаги независимо от боковых панелей">
                  <div className="flex items-center gap-2">
                    <input type="color" value={s.customEditorBg || '#fffdf8'} onChange={(e) => s.updateSettings({ customEditorBg: e.target.value })} className="w-10 h-8 rounded cursor-pointer" />
                    {s.customEditorBg && (
                      <button onClick={() => s.updateSettings({ customEditorBg: '' })} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">
                        {t(s.language, 'Сбросить')}
                      </button>
                    )}
                  </div>
                </Row>
                <Row label="Цвет выделения текста" hint="Подсветка выделенного фрагмента">
                  <div className="flex items-center gap-2">
                    <input type="color" value={s.customSelection || s.accent} onChange={(e) => s.updateSettings({ customSelection: e.target.value })} className="w-10 h-8 rounded cursor-pointer" />
                    {s.customSelection && (
                      <button onClick={() => s.updateSettings({ customSelection: '' })} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">
                        {t(s.language, 'Сбросить')}
                      </button>
                    )}
                  </div>
                </Row>
                <Row label="Цвет курсора и заголовков" hint="Курсор ввода и цвет заголовков">
                  <div className="flex items-center gap-2">
                    <input type="color" title={t(s.language, 'Цвет курсора')} value={s.customCaret || s.accent} onChange={(e) => s.updateSettings({ customCaret: e.target.value })} className="w-9 h-8 rounded cursor-pointer" />
                    <input type="color" title={t(s.language, 'Цвет заголовков')} value={s.customHeadingColor || s.customFg || '#221e1a'} onChange={(e) => s.updateSettings({ customHeadingColor: e.target.value })} className="w-9 h-8 rounded cursor-pointer" />
                    {(s.customCaret || s.customHeadingColor) && (
                      <button onClick={() => s.updateSettings({ customCaret: '', customHeadingColor: '' })} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">
                        {t(s.language, 'Сбросить')}
                      </button>
                    )}
                  </div>
                </Row>
                <Row label="Текстура фона холста" hint="Встроенные процедурные текстуры (работают без интернета)">
                  <select value={s.bgPattern} onChange={(e) => s.updateSettings({ bgPattern: e.target.value as BgPattern })} className="input text-sm w-auto">
                    <option value="none">{t(s.language, 'Без текстуры')}</option>
                    <option value="dots">{t(s.language, 'Точечная сетка')}</option>
                    <option value="grid">{t(s.language, 'Миллиметровка')}</option>
                    <option value="lined">{t(s.language, 'Тетрадные линии')}</option>
                    <option value="parchment">{t(s.language, 'Зерно бумаги')}</option>
                    <option value="aurora">{t(s.language, 'Мягкое сияние')}</option>
                    <option value="diagonal">{t(s.language, 'Тонкая штриховка')}</option>
                    <option value="stars">{t(s.language, 'Ночное небо')}</option>
                  </select>
                </Row>
                {s.bgPattern !== 'none' && (
                  <Row label="Интенсивность текстуры" hint={`${Math.round(s.bgPatternOpacity * 100)}%`}>
                    <input type="range" min={0.03} max={0.45} step={0.02} value={s.bgPatternOpacity} onChange={(e) => s.updateSettings({ bgPatternOpacity: parseFloat(e.target.value) })} />
                  </Row>
                )}
                <Row label="Фон приложения" hint={s.appBg ? 'Загружено изображение' : 'Не задан'}>
                  <div className="flex items-center gap-2">
                    <label className="text-xs px-2.5 py-1 rounded border border-border-light dark:border-dark-border cursor-pointer hover:border-accent">
                      {t(s.language, 'Изображение')}
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        if (f.size > 2 * 1024 * 1024) { void showAlert(t(s.language, 'Изображение больше 2 МБ')); return; }
                        const r = new FileReader();
                        r.onload = () => { if (typeof r.result === 'string') s.updateSettings({ appBg: r.result }); };
                        r.readAsDataURL(f);
                        e.target.value = '';
                      }} />
                    </label>
                    {s.appBg && <button onClick={() => s.updateSettings({ appBg: '' })} className="text-xs px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent">{t(s.language, 'Сбросить')}</button>}
                  </div>
                </Row>
                {s.appBg && (
                  <>
                    <Row label="Затемнение фонового изображения" hint={`${Math.round(s.appBgOpacity * 100)}%`}>
                      <input type="range" min={0.15} max={0.95} step={0.05} value={s.appBgOpacity} onChange={(e) => s.updateSettings({ appBgOpacity: parseFloat(e.target.value) })} />
                    </Row>
                    <Row label="Размытие стекла над фоном" hint={`${s.appBgBlur}px`}>
                      <input type="range" min={0} max={24} step={2} value={s.appBgBlur} onChange={(e) => s.updateSettings({ appBgBlur: parseInt(e.target.value) })} />
                    </Row>
                  </>
                )}

                {/* 4. GEOMETRY & UI TYPOGRAPHY (Non-Writing App Fonts) */}
                <div className="py-3 border-b border-border-light dark:border-dark-border space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">{t(s.language, 'Типографика интерфейса')}</div>
                      <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">
                        {t(s.language, 'Меняет шрифты самого приложения, не затрагивая шрифт текста в редакторе')}
                      </div>
                    </div>
                    {(s.uiFont !== 'auto' || s.headingFont !== 'auto' || s.monoFont !== 'auto') && (
                      <button
                        type="button"
                        onClick={() => s.updateSettings({ uiFont: 'auto', headingFont: 'auto', monoFont: 'auto' })}
                        className="text-xs px-2.5 py-1 rounded-lg border border-border-light dark:border-dark-border hover:border-accent text-ink-secondary"
                      >
                        {t(s.language, 'Сбросить шрифты')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAllUiFonts((v) => !v)}
                      className="text-xs px-2.5 py-1 rounded-lg border border-border-light dark:border-dark-border hover:border-accent text-ink-secondary"
                    >
                      {showAllUiFonts ? t(s.language, 'Рекомендуемые') : `${t(s.language, 'Все шрифты')} (${FONT_OPTIONS.length})`}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">{t(s.language, 'Шрифт интерфейса')}</span>
                      <select
                        data-i18n-ignore
                        value={s.uiFont}
                        onChange={(e) => s.updateSettings({ uiFont: e.target.value })}
                        className="input text-xs w-full"
                      >
                        <option value="auto">{t(s.language, 'По дизайну (авто)')}</option>
                        <option value="system">{t(s.language, 'Системный')}</option>
                        {s.uiFont !== 'auto' && s.uiFont !== 'system' && !RECOMMENDED_UI_FONTS.includes(s.uiFont) && !showAllUiFonts && (
                          <option value={s.uiFont}>{s.uiFont}</option>
                        )}
                        <optgroup label={t(s.language, 'Рекомендуемые')}>
                          {RECOMMENDED_UI_FONTS.map((f) => (
                            <option key={`ui-rec-${f}`} value={f}>{f}</option>
                          ))}
                        </optgroup>
                        {showAllUiFonts && (
                          <optgroup label={t(s.language, 'Все шрифты')}>
                            {FONT_OPTIONS.map((f) => (
                              <option key={`ui-all-${f}`} value={f}>{f}</option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </label>

                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">{t(s.language, 'Шрифт заголовков')}</span>
                      <select
                        data-i18n-ignore
                        value={s.headingFont}
                        onChange={(e) => s.updateSettings({ headingFont: e.target.value })}
                        className="input text-xs w-full"
                      >
                        <option value="auto">{t(s.language, 'Как у интерфейса')}</option>
                        <option value="system">{t(s.language, 'Системный')}</option>
                        {s.headingFont !== 'auto' && s.headingFont !== 'system' && !RECOMMENDED_HEADING_FONTS.includes(s.headingFont) && !showAllUiFonts && (
                          <option value={s.headingFont}>{s.headingFont}</option>
                        )}
                        <optgroup label={t(s.language, 'Рекомендуемые')}>
                          {RECOMMENDED_HEADING_FONTS.map((f) => (
                            <option key={`hf-rec-${f}`} value={f}>{f}</option>
                          ))}
                        </optgroup>
                        {showAllUiFonts && (
                          <optgroup label={t(s.language, 'Все шрифты')}>
                            {FONT_OPTIONS.map((f) => (
                              <option key={`hf-all-${f}`} value={f}>{f}</option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </label>

                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-ink-secondary dark:text-dark-text-secondary">{t(s.language, 'Шрифт кода и цифр (Моно)')}</span>
                      <select
                        data-i18n-ignore
                        value={s.monoFont}
                        onChange={(e) => s.updateSettings({ monoFont: e.target.value })}
                        className="input text-xs w-full"
                      >
                        <option value="auto">{t(s.language, 'По умолчанию (авто)')}</option>
                        <option value="system">{t(s.language, 'Системный моно')}</option>
                        {s.monoFont !== 'auto' && s.monoFont !== 'system' && !MONO_FONT_OPTIONS.includes(s.monoFont) && !showAllUiFonts && (
                          <option value={s.monoFont}>{s.monoFont}</option>
                        )}
                        <optgroup label={t(s.language, 'Моноширинные')}>
                          {MONO_FONT_OPTIONS.map((f) => (
                            <option key={`mf-rec-${f}`} value={f}>{f}</option>
                          ))}
                        </optgroup>
                        {showAllUiFonts && (
                          <optgroup label={t(s.language, 'Все шрифты')}>
                            {FONT_OPTIONS.map((f) => (
                              <option key={`mf-all-${f}`} value={f}>{f}</option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </label>
                  </div>

                  {/* Live UI Typography Preview */}
                  <div className="font-preview-sample flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-paper-elevated/60 dark:bg-dark-elevated/60 border border-border-light/70 dark:border-dark-border/70">
                    <div className="min-w-0">
                      <div
                        className="text-sm font-bold truncate"
                        style={{
                          fontFamily:
                            s.headingFont !== 'auto'
                              ? s.headingFont === 'system'
                                ? 'sans-serif'
                                : getFontFamilyCss(s.headingFont)
                              : s.uiFont !== 'auto'
                                ? getFontFamilyCss(s.uiFont)
                                : undefined,
                        }}
                      >
                        {t(s.language, 'Пример заголовка раздела')}
                      </div>
                      <div
                        className="text-xs text-ink-secondary dark:text-dark-text-secondary truncate"
                        style={{
                          fontFamily:
                            s.uiFont !== 'auto'
                              ? s.uiFont === 'system'
                                ? 'sans-serif'
                                : getFontFamilyCss(s.uiFont)
                              : undefined,
                        }}
                      >
                        {t(s.language, 'Обычный текст кнопок, меню и карточек')}
                      </div>
                    </div>
                    <span
                      className="text-[11px] px-2 py-0.5 rounded bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border tabular-nums"
                      style={{
                        fontFamily:
                          s.monoFont !== 'auto'
                            ? s.monoFont === 'system'
                              ? 'monospace'
                              : getFontFamilyCss(s.monoFont)
                            : 'ui-monospace, Consolas, monospace',
                      }}
                    >
                      01:24 · 100% · SQL
                    </span>
                  </div>
                </div>

                <Row label="Скорость анимаций" hint="Плавность переходов во всём интерфейсе">
                  <select value={s.animationSpeed} onChange={(e) => s.updateSettings({ animationSpeed: e.target.value as AnimationSpeed })} className="input text-sm w-auto">
                    <option value="off">{t(s.language, 'Отключены')}</option>
                    <option value="fast">{t(s.language, 'Быстрые')}</option>
                    <option value="normal">{t(s.language, 'Стандартные')}</option>
                    <option value="smooth">{t(s.language, 'Плавные')}</option>
                  </select>
                </Row>

                <Row label="Повышенный контраст" hint="Усиливает чёткость текста и элементов для долгой работы">
                  <Toggle on={s.contrastBoost} onChange={(v) => s.updateSettings({ contrastBoost: v })} />
                </Row>

                <Row label="Скругление углов" hint="Форма кнопок, карточек и панелей">
                  <div className="flex gap-1">
                    {([
                      { id: 'sharp', label: 'Строгие' },
                      { id: 'soft', label: 'Мягкие' },
                      { id: 'rounded', label: 'Округлые' },
                      { id: 'pill', label: 'Воздушные' },
                    ] as Array<{ id: UiRadius; label: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => s.updateSettings({ uiRadius: opt.id })}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${s.uiRadius === opt.id ? 'bg-accent/12 border-accent text-accent dark:border-dark-accent dark:text-dark-accent font-medium' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                      >
                        {t(s.language, opt.label)}
                      </button>
                    ))}
                  </div>
                </Row>

                <Row label="Глубина теней" hint="Объём карточек и рабочих листов">
                  <div className="flex gap-1">
                    {([
                      { id: 'none', label: 'Плоский' },
                      { id: 'subtle', label: 'Лёгкие' },
                      { id: 'elevated', label: 'Объёмный' },
                    ] as Array<{ id: UiShadow; label: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => s.updateSettings({ uiShadow: opt.id })}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${s.uiShadow === opt.id ? 'bg-accent/12 border-accent text-accent dark:border-dark-accent dark:text-dark-accent font-medium' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                      >
                        {t(s.language, opt.label)}
                      </button>
                    ))}
                  </div>
                </Row>

                <Row label="Стиль границ" hint="Контраст рамок элементов">
                  <div className="flex gap-1">
                    {([
                      { id: 'subtle', label: 'Мягкие' },
                      { id: 'crisp', label: 'Чёткие' },
                      { id: 'accent', label: 'Акцентные' },
                    ] as Array<{ id: UiBorderStyle; label: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => s.updateSettings({ uiBorderStyle: opt.id })}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${s.uiBorderStyle === opt.id ? 'bg-accent/12 border-accent text-accent dark:border-dark-accent dark:text-dark-accent font-medium' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                      >
                        {t(s.language, opt.label)}
                      </button>
                    ))}
                  </div>
                </Row>

                <Row label="Полосы прокрутки" hint="Толщина скроллбаров во всём приложении">
                  <select value={s.scrollbarStyle} onChange={(e) => s.updateSettings({ scrollbarStyle: e.target.value as ScrollbarStyle })} className="input text-sm w-auto">
                    <option value="normal">{t(s.language, 'Обычные')}</option>
                    <option value="thin">{t(s.language, 'Тонкие')}</option>
                    <option value="hidden">{t(s.language, 'Скрытые')}</option>
                  </select>
                </Row>

                <Row label="Масштаб интерфейса" hint={`${Math.round(s.uiScale * 100)}%`}>
                  <CommitRange min={0.8} max={1.4} step={0.05} value={s.uiScale} onCommit={(v) => s.updateSettings({ uiScale: v })} formatValue={(v) => `${Math.round(v * 100)}%`} />
                </Row>

                <Row label="Плотность интерфейса">
                  <select value={s.density} onChange={(e) => s.updateSettings({ density: e.target.value as UiDensity })} className="input text-sm w-auto">
                    <option value="compact">{t(s.language, 'Компактная')}</option>
                    <option value="comfortable">{t(s.language, 'Свободная')}</option>
                    <option value="spacious">{t(s.language, 'Просторная')}</option>
                  </select>
                </Row>

                {/* 5. LAYOUT & MODULAR CHROME */}
                <Row label="Положение дерева проекта" hint="Сторона боковой панели Binder">
                  <div className="flex gap-1.5">
                    {([
                      { id: 'left', label: 'Слева' },
                      { id: 'right', label: 'Справа' },
                    ] as Array<{ id: SidebarPosition; label: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => s.updateSettings({ sidebarPosition: opt.id })}
                        className={`px-3 py-1 rounded-lg text-xs border transition-colors ${s.sidebarPosition === opt.id ? 'bg-accent/12 border-accent text-accent dark:border-dark-accent dark:text-dark-accent font-medium' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                      >
                        {t(s.language, opt.label)}
                      </button>
                    ))}
                  </div>
                </Row>

                <Row label="Порядок блоков на главном экране" hint="Какой блок показывать первым">
                  <div className="flex gap-2">
                    <button
                      onClick={() => s.setHomeBlockOrder('templates-first')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        s.homeBlockOrder === 'templates-first'
                          ? 'bg-accent/10 border-accent text-accent dark:bg-dark-accent/10 dark:border-dark-accent dark:text-dark-accent'
                          : 'border-border-light dark:border-dark-border hover:border-accent/50'
                      }`}
                    >
                      {t(s.language, 'Шаблоны')} → {t(s.language, 'Проекты')}
                    </button>
                    <button
                      onClick={() => s.setHomeBlockOrder('projects-first')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        s.homeBlockOrder === 'projects-first'
                          ? 'bg-accent/10 border-accent text-accent dark:bg-dark-accent/10 dark:border-dark-accent dark:text-dark-accent'
                          : 'border-border-light dark:border-dark-border hover:border-accent/50'
                      }`}
                    >
                      {t(s.language, 'Проекты')} → {t(s.language, 'Шаблоны')}
                    </button>
                  </div>
                </Row>

                <Row label="Ширина Binder" hint={`${s.sidebarWidth}px`}>
                  <input type="range" min={200} max={400} step={10} value={s.sidebarWidth} onChange={(e) => s.updateSettings({ sidebarWidth: parseInt(e.target.value) })} />
                </Row>
                <Row label="Ширина Inspector" hint={`${s.inspectorWidth}px`}>
                  <input type="range" min={260} max={480} step={10} value={s.inspectorWidth} onChange={(e) => s.updateSettings({ inspectorWidth: parseInt(e.target.value) })} />
                </Row>

                <Row label="Подписи в панели видов"><Toggle on={s.showViewLabels} onChange={(v) => s.updateSettings({ showViewLabels: v })} /></Row>
                <Row label="Показывать строку статуса" hint="Счётчик слов, цели и быстрые переключатели внизу"><Toggle on={s.showStatusBar} onChange={(v) => s.updateSettings({ showStatusBar: v })} /></Row>
                <Row label="Показывать путь документа" hint="Название проекта и активной главы в шапке"><Toggle on={s.showBreadcrumbs} onChange={(v) => s.updateSettings({ showBreadcrumbs: v })} /></Row>
                <Row label="Кнопки быстрого создания в шапке" hint="Быстрое создание документа и папки в верхней панели"><Toggle on={s.showQuickActions} onChange={(v) => s.updateSettings({ showQuickActions: v })} /></Row>
                <Row label="Прогресс цели в строке статуса" hint="Полоска прогресса и дневная цель слов"><Toggle on={s.showWordGoalInBar} onChange={(v) => s.updateSettings({ showWordGoalInBar: v })} /></Row>
                <Row label="Уменьшить анимации" hint="Отключить переходы и движение">
                  <Toggle on={s.reduceMotion} onChange={(v) => s.updateSettings({ reduceMotion: v })} />
                </Row>
                <Row label="Показывать заставку при запуске" hint="Отключить, чтобы не показывать splash screen">
                  <Toggle on={s.showSplash} onChange={(v) => s.updateSettings({ showSplash: v, splashAutoDisabled: true })} />
                </Row>
                <Row label="Кнопка обучения в главном меню" hint="Скрыть кнопку из главного меню (она останется доступной здесь, в настройках)">
                  <Toggle on={s.showTutorialButton} onChange={(v) => s.updateSettings({ showTutorialButton: v })} />
                </Row>
                <Row label="Академия письма в разделах проекта" hint="Показывать вкладку «Академия» внутри проектов (с главного экрана она доступна всегда)">
                  <Toggle on={s.showAcademyInProject} onChange={(v) => s.updateSettings({ showAcademyInProject: v })} />
                </Row>
                <Row label="Обучение" hint={!s.showTutorialButton ? 'Кнопка перемещена сюда из главного меню' : 'Интерактивное знакомство со всеми разделами приложения'}>
                  <button
                    onClick={() => { onClose(); s.startTutorial(); }}
                    className={`btn text-xs px-3 py-1.5 flex items-center gap-1.5 ${!s.showTutorialButton ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>{t(s.language, 'Начать обучение')}</span>
                  </button>
                </Row>

                {/* 6. CUSTOM CSS & THEME EXPORT/IMPORT */}
                <div className="pt-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <button
                      onClick={() => setShowCustomCss((v) => !v)}
                      className="text-xs font-medium flex items-center gap-1.5 text-ink-secondary dark:text-dark-text-secondary hover:text-accent dark:hover:text-dark-accent"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>{t(s.language, 'Пользовательский CSS')}</span>
                      {s.customCss.trim() && <span className="w-1.5 h-1.5 rounded-full bg-accent" />}
                    </button>
                    <div className="flex items-center gap-2">
                      <button onClick={exportAppearanceJson} className="btn btn-secondary text-xs px-2.5 py-1 flex items-center gap-1.5">
                        <Download className="w-3.5 h-3.5" /> {t(s.language, 'Экспорт стиля')}
                      </button>
                      <label className="btn btn-secondary text-xs px-2.5 py-1 flex items-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" /> {t(s.language, 'Импорт стиля')}
                        <input
                          type="file"
                          accept="application/json,.json"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) importAppearanceJson(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {showCustomCss && (
                    <div className="space-y-1.5">
                      <textarea
                        value={s.customCss}
                        onChange={(e) => s.updateSettings({ customCss: e.target.value })}
                        rows={4}
                        placeholder="/* :root { --ui-radius: 16px; } */"
                        className="textarea font-mono text-xs"
                      />
                      {s.customCss.trim() && (
                        <button onClick={() => s.updateSettings({ customCss: '' })} className="text-xs text-red-500 hover:underline">
                          {t(s.language, 'Очистить CSS')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'editor' && (
              <div className="space-y-1">
                <div className="py-2 border-b border-border-light dark:border-dark-border">
                  <div className="text-sm font-medium mb-2">{t(s.language, 'Шрифт')}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: 'serif', label: 'С засечками', ex: 'font-serif' },
                      { value: 'sans', label: 'Без засечек', ex: 'font-sans' },
                      { value: 'mono', label: 'Моно', ex: 'font-mono' },
                    ].map((f) => (
                      <button key={f.value} onClick={() => s.setEditorFont(f.value as 'serif' | 'sans' | 'mono')}
                        className={`p-3 rounded-lg border-2 ${s.editorFont === f.value ? 'border-accent bg-accent/5' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}>
                        <div className={`text-sm ${f.ex} mb-1`}>
                          {s.language === 'ru' ? 'Аа' : s.language === 'ja' ? 'あA' : s.language === 'zh' ? '中A' : s.language === 'ko' ? '한A' : 'Aa'}
                        </div>
                        <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">{t(s.language, f.label)}</div>
                      </button>
                    ))}
                  </div>
                  <FontGalleryPicker
                    lang={s.language}
                    value={s.editorFont}
                    onChange={(f) => s.setEditorFont(f)}
                  />
                </div>

                <Row label="Размер шрифта" hint={`${s.editorFontSize}px`}>
                  <input type="range" min={12} max={32} value={s.editorFontSize} onChange={(e) => s.setEditorFontSize(parseInt(e.target.value))} />
                </Row>
                <Row label="Межстрочный интервал" hint={String(s.lineHeight)}>
                  <input type="range" min={1.2} max={2.4} step={0.1} value={s.lineHeight} onChange={(e) => s.updateSettings({ lineHeight: parseFloat(e.target.value) })} />
                </Row>
                <Row label="Ширина колонки текста" hint={s.contentWidth === 0 ? 'На всю ширину' : `${s.contentWidth}px`}>
                  <input type="range" min={0} max={1000} step={50} value={s.contentWidth} onChange={(e) => s.updateSettings({ contentWidth: parseInt(e.target.value) })} />
                </Row>
                <Row label="Стиль страницы редактора" hint="Оформление листа текста">
                  <select value={s.editorPageStyle} onChange={(e) => s.updateSettings({ editorPageStyle: e.target.value as EditorPageStyle })} className="input text-sm w-auto">
                    <option value="seamless">{t(s.language, 'Сплошной холст')}</option>
                    <option value="paper">{t(s.language, 'Лист бумаги')}</option>
                    <option value="framed">{t(s.language, 'В рамке')}</option>
                  </select>
                </Row>
                <Row label="Межбуквенный интервал" hint={`${s.editorLetterSpacing.toFixed(2)}em`}>
                  <input type="range" min={-0.02} max={0.12} step={0.01} value={s.editorLetterSpacing} onChange={(e) => s.updateSettings({ editorLetterSpacing: parseFloat(e.target.value) })} />
                </Row>
                <Row label="Выравнивание текста в редакторе" hint="По левому краю или по ширине страницы">
                  <select value={s.editorTextAlign} onChange={(e) => s.updateSettings({ editorTextAlign: e.target.value as EditorTextAlign })} className="input text-sm w-auto">
                    <option value="left">{t(s.language, 'По левому краю')}</option>
                    <option value="justify">{t(s.language, 'По ширине')}</option>
                  </select>
                </Row>
                <Row label="Красная строка абзацев" hint="Отступ первой строки в редакторе">
                  <Toggle on={s.editorParagraphIndent} onChange={(v) => s.updateSettings({ editorParagraphIndent: v })} />
                </Row>
                <Row label="Typewriter-режим" hint="Текущая строка по центру">
                  <Toggle on={s.typewriter} onChange={(v) => s.updateSettings({ typewriter: v })} />
                </Row>
                <Row label="Проверка орфографии" hint="Подчёркивать ошибки">
                  <Toggle on={s.spellcheck} onChange={(v) => s.updateSettings({ spellcheck: v })} />
                </Row>

                <div className="font-preview-sample p-4 rounded-lg bg-paper-elevated dark:bg-dark-elevated mt-3 space-y-1.5 border border-border-light/70 dark:border-dark-border/70">
                  <div className="flex items-center justify-between text-xs text-ink-secondary dark:text-dark-text-secondary">
                    <span>{t(s.language, 'Предпросмотр')}</span>
                    <span className="font-medium text-accent dark:text-dark-accent">{s.editorFont}</span>
                  </div>
                  <div
                    className={s.editorFont === 'serif' ? 'font-serif' : s.editorFont === 'sans' ? 'font-sans' : s.editorFont === 'mono' ? 'font-mono' : ''}
                    style={{
                      fontFamily: getFontFamilyCss(s.editorFont),
                      fontSize: `${Math.min(28, s.editorFontSize + 2)}px`,
                      fontWeight: 600,
                      letterSpacing: `${s.editorLetterSpacing}em`,
                    }}
                  >
                    {t(s.language, 'Глава 1. Начало пути')}
                  </div>
                  <p
                    className={s.editorFont === 'serif' ? 'font-serif' : s.editorFont === 'sans' ? 'font-sans' : s.editorFont === 'mono' ? 'font-mono' : ''}
                    style={{
                      fontFamily: getFontFamilyCss(s.editorFont),
                      fontSize: `${s.editorFontSize}px`,
                      lineHeight: s.lineHeight,
                      letterSpacing: `${s.editorLetterSpacing}em`,
                      textAlign: s.editorTextAlign,
                      textIndent: s.editorParagraphIndent ? '1.75em' : undefined,
                    }}
                  >
                    {t(s.language, 'Съешь ещё этих мягких французских булок, да выпей чаю.')}
                  </p>
                </div>
              </div>
            )}

            {tab === 'analysis' && (
              <div className="space-y-1">
                <Row label="Язык анализа" hint="Для метрик читабельности">
                  <select value={s.analysisLanguage} onChange={(e) => s.updateSettings({ analysisLanguage: e.target.value as 'ru' | 'en' | 'auto' })} className="input text-sm w-auto">
                    <option value="ru">{t(s.language, 'Русский')}</option>
                    <option value="en">English</option>
                    <option value="auto">{t(s.language, 'Авто')}</option>
                  </select>
                </Row>
                <Row label="Модуль грамматики" hint="Локальный движок проверки грамматики, без интернета">
                  <Toggle on={s.useGrammarEngine} onChange={(v) => s.updateSettings({ useGrammarEngine: v })} />
                </Row>
                <Row label="Творческий режим" hint="Мягче правила для художественного текста">
                  <Toggle on={s.analysisCreative} onChange={(v) => s.updateSettings({ analysisCreative: v })} />
                </Row>
                <Row label="Сценарный режим" hint="Учитывать формат сценария">
                  <Toggle on={s.analysisScripted} onChange={(v) => s.updateSettings({ analysisScripted: v })} />
                </Row>
                <Row label="Показывать читабельность" hint="Индексы лёгкости чтения в разделе «Аналитика»">
                  <Toggle on={s.showReadability} onChange={(v) => s.updateSettings({ showReadability: v })} />
                </Row>
                <Row label="Показывать сложность текста" hint="Оценка лексического разнообразия и длины предложений">
                  <Toggle on={s.showComplexity} onChange={(v) => s.updateSettings({ showComplexity: v })} />
                </Row>
                <Row label="Показывать продуктивность" hint="Серия дней письма и статистика фокус-сессий">
                  <Toggle on={s.showProductivity} onChange={(v) => s.updateSettings({ showProductivity: v })} />
                </Row>
              </div>
            )}

            {tab === 'features' && (
              <div className="space-y-4">
                <div>
                  <div className="text-sm font-semibold mb-1">{t(s.language, 'Карточки (Corkboard)')}</div>
                  <Row label="Размер карточек" hint="Размер карточек сцен">
                    <select value={s.corkCardSize} onChange={(e) => s.updateSettings({ corkCardSize: e.target.value as 'sm' | 'md' | 'lg' })} className="input text-sm w-auto">
                      <option value="sm">{t(s.language, 'Маленькие')}</option><option value="md">{t(s.language, 'Средние')}</option><option value="lg">{t(s.language, 'Большие')}</option>
                    </select>
                  </Row>
                  <Row label="Колонок в ряду" hint={s.corkColumns === 0 ? 'Авто' : String(s.corkColumns)}>
                    <input type="range" min={0} max={6} value={s.corkColumns} onChange={(e) => s.updateSettings({ corkColumns: parseInt(e.target.value) })} />
                  </Row>
                  <Row label="Показывать синопсис"><Toggle on={s.corkShowSynopsis} onChange={(v) => s.updateSettings({ corkShowSynopsis: v })} /></Row>
                  <Row label="Показывать статус"><Toggle on={s.corkShowStatus} onChange={(v) => s.updateSettings({ corkShowStatus: v })} /></Row>
                </div>

                <div>
                  <div className="text-sm font-semibold mb-1">{t(s.language, 'Структура (Outline)')}</div>
                  <Row label="Показывать счётчик слов"><Toggle on={s.outlineShowWords} onChange={(v) => s.updateSettings({ outlineShowWords: v })} /></Row>
                  <Row label="Показывать синопсисы"><Toggle on={s.outlineShowSynopsis} onChange={(v) => s.updateSettings({ outlineShowSynopsis: v })} /></Row>
                </div>

                <div>
                  <div className="text-sm font-semibold mb-1">{t(s.language, 'Таймлайн')}</div>
                  <Row label="Шаблон по умолчанию">
                    <select value={s.timelineDefaultArc} onChange={(e) => s.updateSettings({ timelineDefaultArc: e.target.value })} className="input text-sm w-auto">
                      <option value="three_act">{t(s.language, 'Трёхактная')}</option>
                      <option value="hero_journey">{t(s.language, 'Путь героя')}</option>
                      <option value="five_act">{t(s.language, 'Пятиактная')}</option>
                      <option value="save_the_cat">{t(s.language, 'Спасите котика')}</option>
                      <option value="fichtean">{t(s.language, 'Фихтеанская')}</option>
                      <option value="seven_point">{t(s.language, '7 точек')}</option>
                      <option value="story_circle">{t(s.language, 'Круг истории')}</option>
                      <option value="kishotenketsu">{t(s.language, 'Кисётэнкэцу')}</option>
                    </select>
                  </Row>
                  <Row label="Сортировка по возрастанию"><Toggle on={s.timelineSortAsc} onChange={(v) => s.updateSettings({ timelineSortAsc: v })} /></Row>
                </div>

                <div>
                  <div className="text-sm font-semibold mb-1">{t(s.language, 'Интеллект-карта')}</div>
                  <Row label="Показывать сетку"><Toggle on={s.mindGrid} onChange={(v) => s.updateSettings({ mindGrid: v })} /></Row>
                  <Row label="Цвет новых узлов">
                    <input type="color" value={s.mindColor} onChange={(e) => s.updateSettings({ mindColor: e.target.value })} className="w-10 h-8 rounded cursor-pointer" />
                  </Row>
                  <Row label="Ширина узла" hint={`${s.mindNodeWidth}px`}>
                    <input type="range" min={100} max={240} step={10} value={s.mindNodeWidth} onChange={(e) => s.updateSettings({ mindNodeWidth: parseInt(e.target.value) })} />
                  </Row>
                </div>

                <div>
                  <div className="text-sm font-semibold mb-1">{t(s.language, 'Поиск')}</div>
                  <Row label="Учитывать регистр"><Toggle on={s.searchCase} onChange={(v) => s.updateSettings({ searchCase: v })} /></Row>
                  <Row label="Регулярные выражения"><Toggle on={s.searchRegex} onChange={(v) => s.updateSettings({ searchRegex: v })} /></Row>
                  <Row label="Целые слова"><Toggle on={s.searchWhole} onChange={(v) => s.updateSettings({ searchWhole: v })} /></Row>
                </div>

                <div>
                  <div className="text-sm font-semibold mb-1">{t(s.language, 'Фокус-сессии')}</div>
                  <Row label="Режим по умолчанию">
                    <select value={s.focusDefaultMode} onChange={(e) => s.updateSettings({ focusDefaultMode: e.target.value as 'Pomodoro' | 'Time' | 'Words' })} className="input text-sm w-auto">
                      <option value="Pomodoro">{t(s.language, 'Помодоро таймер')}</option><option value="Time">{t(s.language, 'Время')}</option><option value="Words">{t(s.language, 'Слова')}</option>
                    </select>
                  </Row>
                  <Row label="Минут в сессии" hint={String(s.focusMinutes)}>
                    <input type="range" min={5} max={90} step={5} value={s.focusMinutes} onChange={(e) => s.updateSettings({ focusMinutes: parseInt(e.target.value) })} />
                  </Row>
                  <Row label="Цель по словам" hint={String(s.focusWords)}>
                    <input type="range" min={100} max={5000} step={50} value={s.focusWords} onChange={(e) => s.updateSettings({ focusWords: parseInt(e.target.value) })} />
                  </Row>
                </div>

                <div>
                  <div className="text-sm font-semibold mb-1">{t(s.language, 'Документы по умолчанию')}</div>
                  <Row label="Тип документа">
                    <select value={s.defaultDocType} onChange={(e) => s.updateSettings({ defaultDocType: e.target.value })} className="input text-sm w-auto">
                      {['prose', 'poem', 'prosePoem', 'screenplay', 'stage', 'comic', 'game', 'podcast', 'essay', 'letter', 'markdown'].map((d) => <option key={d} value={d}>{docTypeLabel(s.language, d)}</option>)}
                    </select>
                  </Row>
                  <Row label="Стартовый статус">
                    <select value={s.defaultStatus} onChange={(e) => s.updateSettings({ defaultStatus: e.target.value })} className="input text-sm w-auto">
                      {['idea', 'plan', 'draft', 'revision', 'done'].map((st) => <option key={st} value={st}>{statusLabel(s.language, st)}</option>)}
                    </select>
                  </Row>
                </div>
              </div>
            )}

            {tab === 'ai' && (
              <div className="space-y-3">
                <div className="text-sm text-ink-secondary dark:text-dark-text-secondary">
                  {t(s.language, 'Подключите любую OpenAI-совместимую нейросеть: OpenAI, OpenRouter, Groq, Together, Ollama (localhost:11434/v1), LM Studio и др.')}
                </div>

                {/* Live AI Connection Status & Manual Check */}
                <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  s.aiConnection.status === 'connected'
                    ? 'border-emerald-500/35 bg-emerald-500/5'
                    : s.aiConnection.status === 'ollama_no_models' || s.aiConnection.status === 'model_missing'
                      ? 'border-amber-500/35 bg-amber-500/5'
                      : 'border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60'
                }`}>
                  <div className="min-w-0 flex items-start gap-2.5">
                    {s.aiConnection.status === 'checking' ? (
                      <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0 mt-0.5" />
                    ) : s.aiConnection.status === 'connected' ? (
                      <Wifi className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    ) : s.aiConnection.status === 'ollama_no_models' || s.aiConnection.status === 'model_missing' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-ink-tertiary shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold flex items-center gap-2 flex-wrap">
                        <span>
                          {s.aiConnection.status === 'checking'
                            ? t(s.language, 'Проверка подключения...')
                            : s.aiConnection.status === 'connected'
                              ? t(s.language, 'Нейросеть подключена')
                              : s.aiConnection.status === 'ollama_no_models'
                                ? t(s.language, 'Ollama запущена (нужна модель)')
                                : s.aiConnection.status === 'auth_error'
                                  ? t(s.language, 'Ошибка API-ключа')
                                  : t(s.language, 'Нейросеть не подключена')}
                        </span>
                        {s.aiConnection.status === 'connected' && s.aiConnection.latencyMs > 0 && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            {s.aiConnection.latencyMs} ms
                          </span>
                        )}
                      </div>
                      {s.aiConnection.detail && (
                        <div className="text-[11px] text-ink-secondary dark:text-dark-text-secondary mt-0.5 break-words">
                          {trBackend(s.language, s.aiConnection.detail)}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => void refreshLocal()}
                    disabled={s.aiConnection.status === 'checking'}
                    className="btn btn-secondary text-xs px-3 py-1.5 shrink-0 flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${s.aiConnection.status === 'checking' ? 'animate-spin' : ''}`} />
                    {t(s.language, 'Проверить подключение')}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Base URL</label>
                  <input value={s.aiBaseUrl} onChange={(e) => s.updateSettings({ aiBaseUrl: e.target.value })} className="input text-sm" placeholder="https://api.openai.com/v1" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">{t(s.language, 'API ключ')}</label>
                  <input type="password" value={s.aiApiKey} onChange={(e) => s.updateSettings({ aiApiKey: e.target.value })} className="input text-sm" placeholder="sk-..." />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">{t(s.language, 'Модель')}</label>
                  <input value={s.aiModel} onChange={(e) => s.updateSettings({ aiModel: e.target.value })} className="input text-sm" placeholder="gpt-4o-mini" />
                </div>
                <Row label="Температура" hint={String(s.aiTemperature)}>
                  <input type="range" min={0} max={2} step={0.1} value={s.aiTemperature} onChange={(e) => s.updateSettings({ aiTemperature: parseFloat(e.target.value) })} />
                </Row>
                <Row label="Макс. токенов" hint={String(s.aiMaxTokens)}>
                  <input type="range" min={256} max={8192} step={128} value={s.aiMaxTokens} onChange={(e) => s.updateSettings({ aiMaxTokens: parseInt(e.target.value) })} />
                </Row>
                <div>
                  <label className="block text-xs font-medium mb-1.5">{t(s.language, 'Системный промпт (роль ИИ)')}</label>
                  <textarea value={s.aiSystem} onChange={(e) => s.updateSettings({ aiSystem: e.target.value })} rows={4} className="textarea text-sm" />
                </div>

                <div className="pt-2 border-t border-border-light dark:border-dark-border">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-semibold">{t(s.language, 'Локальная нейросеть (Ollama)')}</div>
                    <button onClick={refreshLocal} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1">
                      <RefreshCw className="w-3 h-3" /> {t(s.language, 'Обновить')}
                    </button>
                  </div>

                  {!local.running ? (
                    <div className="p-3 rounded-lg bg-orange-500/10 border border-orange-500/30 text-xs space-y-2">
                      <div>{t(s.language, 'Ollama не запущена. Установите движок или запустите уже установленный, затем обновите статус.')}</div>
                      <div className="flex gap-2">
                        <button
                          onClick={async () => {
                            try {
                              await aiDownloadOllama();
                              void showAlert(t(s.language, 'Открыта официальная страница загрузки Ollama. Установите и запустите Ollama — Ketharune обнаружит её и подключится автоматически.'));
                            } catch (e) {
                              void showAlert(t(s.language, 'Ошибка: {error}', { error: trBackend(s.language, String(e)) }));
                            }
                          }}
                          className="btn btn-primary text-xs px-3 py-1">
                          {t(s.language, 'Скачать и установить Ollama')}
                        </button>
                        <button
                          onClick={() => void startOllama()}
                          disabled={starting}
                          className="btn btn-secondary text-xs px-3 py-1">
                          {starting ? t(s.language, 'Запуск...') : t(s.language, 'Запустить Ollama')}
                        </button>
                      </div>
                      <div className="text-ink-secondary dark:text-dark-text-secondary">{t(s.language, 'После установки можно нажать «Запустить Ollama» или открыть приложение Ollama вручную.')}</div>
                    </div>
                  ) : (
                    <>
                      <div className="text-xs text-green-600 dark:text-green-400 mb-2 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> {t(s.language, 'Ollama запущена.')} ({local.models.length})
                      </div>
                      {local.models.length > 0 && (
                        <div className="mb-3 space-y-1">
                          <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">{t(s.language, 'Установленные модели — нажмите для подключения:')}</div>
                          <div className="flex flex-wrap gap-1.5">
                            {local.models.map((tag) => {
                              const active = s.aiModel === tag && /localhost|127\.0\.0\.1|ollama/.test(s.aiBaseUrl.toLowerCase());
                              return (
                                <button
                                  key={tag}
                                  onClick={() => {
                                    s.updateSettings({ aiBaseUrl: 'http://127.0.0.1:11434/v1', aiModel: tag, aiApiKey: '' });
                                    void s.checkAiConnection({ autoConnectOllama: false });
                                  }}
                                  className={`text-[11px] font-mono px-2.5 py-1 rounded border transition-colors ${active ? 'border-accent bg-accent/15 text-accent dark:text-dark-accent' : 'border-border-light dark:border-dark-border hover:border-accent/50'}`}
                                >
                                  {tag}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div className="grid gap-2 mt-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                    {LOCAL_MODELS.map((m) => {
                      const matched = local.models.find((x) => x === m.id || x.startsWith(`${m.id}:`));
                      return (
                        <div key={m.id} className="card p-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{m.name}</div>
                            <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">{t(s.language, m.size)}</div>
                          </div>
                          {matched ? (
                            <button
                              onClick={() => s.updateSettings({ aiBaseUrl: 'http://127.0.0.1:11434/v1', aiModel: matched, aiApiKey: '' })}
                              className="text-[11px] px-2 py-1 rounded bg-green-500/10 text-green-600 dark:text-green-400">
                              {t(s.language, 'Выбрать')}
                            </button>
                          ) : (
                            <button
                              onClick={() => installModel(m.id)}
                              disabled={pulling !== null || !local.running}
                              className="text-[11px] px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent disabled:opacity-40">
                              {pulling === m.id ? t(s.language, 'Установка...') : t(s.language, 'Установить')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mt-2">
                    {t(s.language, 'Локальные модели работают офлайн и бесплатно. Base URL для Ollama:')} <code>http://127.0.0.1:11434/v1</code>.
                  </div>
                </div>
              </div>
            )}

            {tab === 'export' && (
              <div className="space-y-1">
                <Row label="Формат по умолчанию">
                  <select value={s.exportFormat} onChange={(e) => s.updateSettings({ exportFormat: e.target.value })} className="input text-sm w-auto">
                    {['txt', 'md', 'html', 'fountain', 'pdf', 'epub', 'docx', 'odt', 'rtf', 'tex', 'fdx'].map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                  </select>
                </Row>
                <Row label="Шрифт экспорта">
                  <select value={s.exportFont} onChange={(e) => s.updateSettings({ exportFont: e.target.value })} className="input text-sm w-44">
                    {FONT_OPTIONS.map((f, i) => <option key={`${f}-${i}`} value={f}>{f}</option>)}
                  </select>
                </Row>
                <Row label="Размер страницы">
                  <select value={s.exportPageSize} onChange={(e) => s.updateSettings({ exportPageSize: e.target.value })} className="input text-sm w-auto">
                    <option value="a4">A4</option><option value="a5">A5</option><option value="letter">Letter</option><option value="legal">Legal</option><option value="b5">B5</option><option value="6x9">6×9&quot;</option>
                  </select>
                </Row>
                <Row label="Межстрочный интервал" hint={String(s.exportLineSpacing)}>
                  <input type="range" min={1} max={2.5} step={0.1} value={s.exportLineSpacing} onChange={(e) => s.updateSettings({ exportLineSpacing: parseFloat(e.target.value) })} />
                </Row>
                <Row label="Поля (мм)" hint={String(s.exportMargin)}>
                  <input type="range" min={10} max={50} value={s.exportMargin} onChange={(e) => s.updateSettings({ exportMargin: parseInt(e.target.value) })} />
                </Row>
                <Row label="Оглавление (TOC)"><Toggle on={s.expToc} onChange={(v) => s.updateSettings({ expToc: v })} /></Row>
                <Row label="Главы с новой страницы"><Toggle on={s.expChapterNewPage} onChange={(v) => s.updateSettings({ expChapterNewPage: v })} /></Row>
                <Row label="Нумерация страниц"><Toggle on={s.expPageNumbers} onChange={(v) => s.updateSettings({ expPageNumbers: v })} /></Row>
                <Row label="Красная строка"><Toggle on={s.expIndent} onChange={(v) => s.updateSettings({ expIndent: v })} /></Row>
                <Row label="Разделитель сцен">
                  <input value={s.expSceneSeparator} onChange={(e) => s.updateSettings({ expSceneSeparator: e.target.value })} className="input text-sm w-32" />
                </Row>
              </div>
            )}

            {tab === 'system' && (
              <div className="space-y-1">
                <Row label="Язык интерфейса" hint="Применяется сразу">
                  <select data-i18n-ignore value={s.language} onChange={(e) => s.updateSettings({ language: e.target.value as Language })} className="input text-sm w-auto">
                    {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                  </select>
                </Row>
                <Row label="Автосохранение" hint="Сохранять проект автоматически">
                  <Toggle on={s.autosave} onChange={(v) => s.updateSettings({ autosave: v })} />
                </Row>
                <Row label="Интервал автосохранения" hint={t(s.language, '{seconds} сек', { seconds: s.autosaveSeconds })}>
                  <input type="range" min={10} max={120} step={5} value={s.autosaveSeconds} onChange={(e) => s.updateSettings({ autosaveSeconds: parseInt(e.target.value) })} />
                </Row>
                <div className="pt-4">
                  <div className="text-sm font-semibold mb-1">{t(s.language, 'Ограничения нагрузки графа')}</div>
                  <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary mb-3 leading-relaxed">
                    {t(s.language, 'Управляет частотой расчёта физики и лимитом отрисовки связей на больших графах. По умолчанию 50% — оптимальный баланс.')}
                  </p>
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium">{t(s.language, 'Частота физики графа (CPU)')}</span>
                        <span className="text-xs text-ink-tertiary">{s.cpuLimit}%</span>
                      </div>
                      <input type="range" min={10} max={100} step={5} value={s.cpuLimit} onChange={(e) => s.updateSettings({ cpuLimit: parseInt(e.target.value) })} className="w-full" />
                      <p className="text-[10px] text-ink-tertiary mt-0.5">{t(s.language, 'Влияет на частоту кадров (FPS) и скорость симуляции графа')}</p>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium">{t(s.language, 'Лимит отрисовки связей (RAM)')}</span>
                        <span className="text-xs text-ink-tertiary">{s.ramLimit}% (~{ramLimitGb} GB)</span>
                      </div>
                      <input type="range" min={10} max={100} step={5} value={s.ramLimit} onChange={(e) => s.updateSettings({ ramLimit: parseInt(e.target.value) })} className="w-full" />
                      <p className="text-[10px] text-ink-tertiary mt-0.5">{t(s.language, 'Влияет на максимальное число одновременно отрисовываемых рёбер на огромных графах')}</p>
                    </div>
                  </div>
                </div>
                <div className="pt-4">
                  <button onClick={async () => { if (await showConfirm(t(s.language, 'Сбросить все настройки к значениям по умолчанию?'), t(s.language, 'Сбросить настройки'), { danger: true, confirmLabel: t(s.language, 'Подтвердить') })) s.resetSettings(); }}
                    className="btn btn-secondary text-sm flex items-center gap-2">
                    <RotateCcw className="w-4 h-4" /> {t(s.language, 'Сбросить настройки')}
                  </button>
                </div>
                <div className="pt-4 mt-4 border-t border-border-light dark:border-dark-border text-xs text-ink-secondary dark:text-dark-text-secondary space-y-1">
                  <div className="font-semibold text-ink dark:text-dark-text">{appConfig.fullTitle}</div>
                  <div>{t(s.language, 'Автор и правообладатель: Vestevi')} · GNU GPLv3</div>
                  <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
                    {t(s.language, 'Все используемые сторонние open-source библиотеки и шрифты указаны в файле THIRD_PARTY_LICENSES.md.')}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="p-6 border-t border-border-light dark:border-dark-border flex justify-end">
          <button onClick={onClose} className="btn btn-primary">{t(s.language, 'Готово')}</button>
        </div>
      </div>
    </div>
  );
}