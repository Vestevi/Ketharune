import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { invoke } from '@tauri-apps/api/core';
import { useStore } from './store/useStore';
import { aiLocalStatus } from './utils/ai';
import { WelcomeScreen } from './components/WelcomeScreen';
import { applyAppearance } from './utils/theme';
import { LANGUAGES, installLanguageObserver, isRtlLanguage, loadUiLocale, subscribeUiLocale, t, type Language } from './i18n';
import { TitleBar } from './components/TitleBar';
import { DialogHost } from './components/DialogHost';
import { ContextMenuHost } from './components/ContextMenuHost';
import { isNativeMobilePlatform } from './utils/useIsMobile';
import { ambientAudio } from './utils/ambientAudio';
import { SplashScreen } from './components/SplashScreen';
import { LanguagePicker } from './components/LanguagePicker';

const MainLayout = lazy(() => import('./components/MainLayout').then((m) => ({ default: m.MainLayout })));
const NewDesignLayout = lazy(() => import('./components/NewDesign/NewDesignLayout').then((m) => ({ default: m.NewDesignLayout })));
const StudioDockLayout = lazy(() => import('./components/designs/StudioDockLayout').then((m) => ({ default: m.StudioDockLayout })));
const ZenCanvasLayout = lazy(() => import('./components/designs/ZenCanvasLayout').then((m) => ({ default: m.ZenCanvasLayout })));
const CyberCockpitLayout = lazy(() => import('./components/designs/CyberCockpitLayout').then((m) => ({ default: m.CyberCockpitLayout })));
const Tutorial = lazy(() => import('./components/Tutorial').then((m) => ({ default: m.Tutorial })));
const SettingsDialog = lazy(() => import('./components/SettingsDialog').then((m) => ({ default: m.SettingsDialog })));
const FloatingMusicPlayer = lazy(() => import('./components/AmbientSoundPopover').then((m) => ({ default: m.FloatingMusicPlayer })));

const WINDOW_TITLES: Record<Language, string> = {
  ru: 'Ketharune — Писательская Мастерская',
  en: "Ketharune — Writer's Workshop",
  es: 'Ketharune — Taller del Escritor',
  fr: "Ketharune — Atelier d'Écriture",
  de: 'Ketharune — Schreibwerkstatt',
  pt: 'Ketharune — Oficina do Escritor',
  it: 'Ketharune — Laboratorio dello Scrittore',
  ar: 'Ketharune — ورشة الكاتب',
  hi: 'Ketharune — लेखक कार्यशाला',
  id: 'Ketharune — Sanggar Penulis',
  tr: 'Ketharune — Yazar Atölyesi',
  vi: 'Ketharune — Xưởng Viết Văn',
  ja: 'Ketharune — 作家の工房',
  zh: 'Ketharune — 作家工作室',
  ko: 'Ketharune — 작가의 작업실',
  hy: 'Ketharune — Գրողի արհեստանոց',
  kk: 'Ketharune — Жазушы шеберханасы',
  uk: 'Ketharune — Письменницька майстерня',
  be: 'Ketharune — Пісьменніцкая майстэрня',
  uz: 'Ketharune — Yozuvchi ustaxonasi',
  az: 'Ketharune — Yazıçı emalatxanası',
  ky: 'Ketharune — Жазуучу устаканасы',
  tg: 'Ketharune — Устохонаи нависанда',
  tk: 'Ketharune — Ýazyjy ussahanasy',
  ro: 'Ketharune — Atelierul Scriitorului',
  ka: 'Ketharune — მწერლის სახელოსნო',
};

function App() {
  const hasProject = useStore((s) => s.currentProject !== null);
  const activeProjectId = useStore((s) => s.currentProject?.id ?? null);
  const loadProjects = useStore((s) => s.loadProjects);
  const theme = useStore((s) => s.theme);
  const accent = useStore((s) => s.accent);
  const customBg = useStore((s) => s.customBg);
  const customFg = useStore((s) => s.customFg);
  const customSurface = useStore((s) => s.customSurface);
  const customBorder = useStore((s) => s.customBorder);
  const customEditorBg = useStore((s) => s.customEditorBg);
  const customSelection = useStore((s) => s.customSelection);
  const customCaret = useStore((s) => s.customCaret);
  const customHeadingColor = useStore((s) => s.customHeadingColor);
  const appBg = useStore((s) => s.appBg);
  const appBgOpacity = useStore((s) => s.appBgOpacity);
  const appBgBlur = useStore((s) => s.appBgBlur);
  const bgPattern = useStore((s) => s.bgPattern);
  const bgPatternOpacity = useStore((s) => s.bgPatternOpacity);
  const glassOpacity = useStore((s) => s.glassOpacity);
  const uiScale = useStore((s) => s.uiScale);
  const uiFont = useStore((s) => s.uiFont);
  const headingFont = useStore((s) => s.headingFont);
  const monoFont = useStore((s) => s.monoFont);
  const uiRadius = useStore((s) => s.uiRadius);
  const uiShadow = useStore((s) => s.uiShadow);
  const uiBorderStyle = useStore((s) => s.uiBorderStyle);
  const scrollbarStyle = useStore((s) => s.scrollbarStyle);
  const editorPageStyle = useStore((s) => s.editorPageStyle);
  const editorParagraphIndent = useStore((s) => s.editorParagraphIndent);
  const editorLetterSpacing = useStore((s) => s.editorLetterSpacing);
  const editorParagraphSpacing = useStore((s) => s.editorParagraphSpacing);
  const editorTextAlign = useStore((s) => s.editorTextAlign);
  const editorPaddingX = useStore((s) => s.editorPaddingX);
  const animationSpeed = useStore((s) => s.animationSpeed);
  const contrastBoost = useStore((s) => s.contrastBoost);
  const crystalGlass = useStore((s) => s.crystalGlass);
  const crystalGlassStrength = useStore((s) => s.crystalGlassStrength);
  const crystalGlassTint = useStore((s) => s.crystalGlassTint);
  const cursorGlow = useStore((s) => s.cursorGlow);
  const customCss = useStore((s) => s.customCss);
  const [, setLocaleTick] = useState(0);
  const reduceMotion = useStore((s) => s.reduceMotion);
  const language = useStore((s) => s.language);
  const design = useStore((s) => s.design);
  const showSplashSetting = useStore((s) => s.showSplash);
  const updateSettings = useStore((s) => s.updateSettings);
  const tutorialOpen = useStore((s) => s.tutorialOpen);
  const startTutorial = useStore((s) => s.startTutorial);
  const settingsOpen = useStore((s) => s.settingsOpen);
  const playerPinned = useStore((s) => s.playerPinned);
  const closeSettings = useStore((s) => s.closeSettings);
  const toggleSettings = useStore((s) => s.toggleSettings);

  // Global Settings shortcut (Ctrl+, / Cmd+,), Escape to close, global Ctrl+Shift+Z Redo fallback,
  // and global realistic mechanical typewriter audio across the ENTIRE app (every input/textarea/editor).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'Comma') {
        e.preventDefault();
        toggleSettings();
        return;
      }
      if (e.key === 'Escape' && useStore.getState().settingsOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeSettings();
        return;
      }
      // Realistic typewriter clicks everywhere in the app (skip modifiers/shortcuts/F-keys/arrows)
      const amb = ambientAudio.getState();
      if (amb.typewriterClicks && !amb.muted && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'Enter') {
          ambientAudio.playKeyClick('enter');
        } else if (e.key === ' ') {
          ambientAudio.playKeyClick('space');
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
          ambientAudio.playKeyClick('backspace');
        } else if (e.key.length === 1 || e.key === 'Tab') {
          ambientAudio.playKeyClick('char');
        }
      }
    };
    const onRedoBubble = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.shiftKey && e.code === 'KeyZ' && !e.defaultPrevented) {
        const ae = document.activeElement as HTMLElement | null;
        const isEditable =
          ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT' || ae.isContentEditable);
        if (isEditable) {
          e.preventDefault();
          try {
            document.execCommand('redo');
          } catch {
            // ignore unsupported execCommand
          }
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keydown', onRedoBubble, false);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keydown', onRedoBubble, false);
    };
  }, [toggleSettings, closeSettings]);

  const showTitleBar = !isNativeMobilePlatform();
  const [bootComplete, setBootComplete] = useState(false);
  const [showSplash, setShowSplash] = useState(showSplashSetting);
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [showTutorialPrompt, setShowTutorialPrompt] = useState(false);
  const [showAutosavePrompt, setShowAutosavePrompt] = useState(false);
  const initLangCheckRef = useRef<Promise<void> | null>(null);
  const bootStartedRef = useRef(false);

  const advanceOnboarding = useCallback((langDone: boolean, tutDone: boolean) => {
    if (!langDone) {
      setShowLangPicker(true);
    } else if (!tutDone) {
      setShowTutorialPrompt(true);
    } else if (!localStorage.getItem('ketharune.autosaveAsked')) {
      setShowAutosavePrompt(true);
    }
  }, []);

  // Read initial language from Windows installer, load projects, complete boot loader 0%->100%,
  // and ONLY AFTER loading completes, either play SplashScreen (if enabled) or open Main Menu / onboarding.
  useEffect(() => {
    if (bootStartedRef.current) return;
    bootStartedRef.current = true;
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
    const check = isTauri
      ? invoke<string | null>('read_initial_language')
          .then((lang) => {
            if (lang && LANGUAGES.some((l) => l.id === lang)) {
              void loadUiLocale(lang);
              updateSettings({ language: lang as Language, languageChosen: true });
            }
          })
          .catch(() => {})
      : Promise.resolve();
    initLangCheckRef.current = check;

    window.__kethBoot?.setProgress(86);
    Promise.allSettled([check, Promise.resolve(loadProjects())]).finally(() => {
      const onBootDone = () => {
        setBootComplete(true);
        if (!showSplashSetting) {
          const st = useStore.getState();
          advanceOnboarding(st.languageChosen, st.tutorialCompleted);
        }
      };
      if (window.__kethBoot) {
        window.__kethBoot.finish(undefined, onBootDone);
      } else {
        onBootDone();
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatic AI connection check on startup + live Ollama auto-discovery & auto-connect watcher.
  useEffect(() => {
    let alive = true;
    const runCheck = () => {
      if (!alive) return;
      void useStore.getState().checkAiConnection({ autoConnectOllama: true, silent: true });
    };

    // Initial check on app startup
    runCheck();

    // Instant re-check whenever user switches back to Ketharune (e.g., right after launching Ollama)
    const onFocus = () => runCheck();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runCheck();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    // Lightweight background watcher: detects Ollama started while Ketharune is already open
    const timer = window.setInterval(async () => {
      if (!alive || document.visibilityState === 'hidden') return;
      const st = useStore.getState();
      const conn = st.aiConnection;
      // Only poll local Ollama when not currently connected to an active AI provider
      if (conn.status === 'connected' || conn.status === 'checking') return;
      try {
        const local = await aiLocalStatus();
        if (!alive) return;
        const becameRunning = local.running && !conn.localRunning;
        const modelsChanged = local.running && local.models.length !== conn.localModels.length;
        if (becameRunning || modelsChanged || (local.running && local.models.length > 0)) {
          await useStore.getState().checkAiConnection({ autoConnectOllama: true, silent: true });
        }
      } catch {
        // Ignore transient probe failures
      }
    }, 6000);

    return () => {
      alive = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty('--titlebar-h', showTitleBar ? '2.25rem' : '0px');
  }, [showTitleBar]);

  useEffect(() => {
    document.documentElement.classList.remove('dark', 'sepia');
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else if (theme === 'sepia') document.documentElement.classList.add('sepia');
    document.documentElement.dataset.design = design;
    applyAppearance({
      accent, customBg, customFg, customSurface, customBorder,
      customEditorBg, customSelection, customCaret, customHeadingColor,
      appBg, appBgOpacity, appBgBlur, bgPattern, bgPatternOpacity, glassOpacity,
      uiScale, uiFont, headingFont, monoFont, uiRadius,
      uiShadow, uiBorderStyle, scrollbarStyle, editorPageStyle,
      editorParagraphIndent, editorLetterSpacing, editorParagraphSpacing,
      editorTextAlign, editorPaddingX, animationSpeed, contrastBoost,
      crystalGlass, crystalGlassStrength, crystalGlassTint, cursorGlow, customCss,
    });
  }, [
    theme, accent, customBg, customFg, customSurface, customBorder,
    customEditorBg, customSelection, customCaret, customHeadingColor,
    appBg, appBgOpacity, appBgBlur, bgPattern, bgPatternOpacity, glassOpacity,
    uiScale, uiFont, headingFont, monoFont, uiRadius,
    uiShadow, uiBorderStyle, scrollbarStyle, editorPageStyle,
    editorParagraphIndent, editorLetterSpacing, editorParagraphSpacing,
    editorTextAlign, editorPaddingX, animationSpeed, contrastBoost,
    crystalGlass, crystalGlassStrength, crystalGlassTint, cursorGlow, customCss, design,
  ]);

  // GPU-only subtle ambient crystal glow orb + lightweight specular cursor reflection on hovered surfaces
  const cgOrbRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!crystalGlass || reduceMotion || !cursorGlow) return;
    let raf = 0;
    let px = window.innerWidth * 0.5;
    let py = window.innerHeight * 0.2;
    let hoveredCard: HTMLElement | null = null;
    const onMove = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('[data-artboard-stage="true"]')) {
        hoveredCard = null;
        return;
      }
      px = e.clientX;
      py = e.clientY;
      hoveredCard = t?.closest<HTMLElement>('.card, .nd-sheet, .keth-fluid-btn') ?? null;
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const el = cgOrbRef.current;
        if (el) {
          el.style.transform = `translate3d(${px - 260}px, ${py - 260}px, 0)`;
        }
        if (hoveredCard) {
          const r = hoveredCard.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            hoveredCard.style.setProperty('--keth-mx', `${Math.round(px - r.left)}px`);
            hoveredCard.style.setProperty('--keth-my', `${Math.round(py - r.top)}px`);
          }
        }
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [crystalGlass, reduceMotion, cursorGlow]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
  }, [reduceMotion]);

  // Load extended UI locale JSON bundle on demand and trigger instant re-render + DOM observer refresh
  useEffect(() => {
    let active = true;
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    const unsub = subscribeUiLocale(() => {
      if (active) setLocaleTick((n) => n + 1);
    });
    void loadUiLocale(language).then((bundle) => {
      if (active && bundle) {
        setLocaleTick((n) => n + 1);
      }
    });
    const stopObserver = installLanguageObserver(() => useStore.getState().language);
    return () => {
      active = false;
      unsub();
      stopObserver();
    };
  }, [language]);

  useEffect(() => {
    const title = WINDOW_TITLES[language] || WINDOW_TITLES.ru;
    document.title = title;
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      try {
        getCurrentWindow().setTitle(title).catch(() => {});
      } catch {
        // ignore outside Tauri window context
      }
    }
  }, [language]);

  const handleSplashDone = useCallback(() => {
    setShowSplash(false);
    const run = async () => {
      if (initLangCheckRef.current) await initLangCheckRef.current;
      const st = useStore.getState();
      advanceOnboarding(st.languageChosen, st.tutorialCompleted);
    };
    void run();
  }, [advanceOnboarding]);

  const handleLangDone = useCallback(() => {
    setShowLangPicker(false);
    updateSettings({ languageChosen: true });
    const st = useStore.getState();
    advanceOnboarding(true, st.tutorialCompleted);
  }, [updateSettings, advanceOnboarding]);

  const maybeShowAutosave = useCallback(() => {
    if (!localStorage.getItem('ketharune.autosaveAsked')) {
      setShowAutosavePrompt(true);
    }
  }, []);

  return (
    <>
      {crystalGlass && cursorGlow && !reduceMotion && (
        <div
          ref={cgOrbRef}
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-0 w-[520px] h-[520px] rounded-full opacity-22 dark:opacity-18"
          style={{
            transform: 'translate3d(30vw, 10vh, 0)',
            background: 'radial-gradient(circle, rgb(var(--accent-rgb) / 0.36) 0%, transparent 68%)',
            willChange: 'transform',
          }}
        />
      )}
      {bootComplete && showSplashSetting && showSplash && <SplashScreen onDone={handleSplashDone} />}
      {showLangPicker && <LanguagePicker onDone={handleLangDone} />}
      {showTutorialPrompt && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-paper dark:bg-dark-bg rounded-2xl shadow-2xl p-6 w-80 max-w-[90vw] text-center border border-border-light dark:border-dark-border">
            <h2 className="text-lg font-bold mb-3">{t(language, 'Обучение')}</h2>
            <p className="text-sm text-ink-secondary dark:text-dark-text-secondary mb-6">{t(language, 'Хотите пройти полное обучение по всем функциям приложения?')}</p>
            <div className="flex gap-2 justify-center">
              <button onClick={() => { setShowTutorialPrompt(false); startTutorial(); }} className="px-4 py-2 rounded-lg bg-accent text-white font-medium hover:bg-accent/90 transition-colors text-sm">{t(language, 'Начать обучение')}</button>
              <button onClick={() => { setShowTutorialPrompt(false); updateSettings({ tutorialCompleted: true }); maybeShowAutosave(); }} className="px-4 py-2 rounded-lg border border-border-light dark:border-dark-border hover:border-accent/50 transition-colors text-sm">{t(language, 'Пропустить')}</button>
            </div>
          </div>
        </div>
      )}
      {tutorialOpen && (
        <Suspense fallback={null}>
          <Tutorial onDone={maybeShowAutosave} />
        </Suspense>
      )}
      {showAutosavePrompt && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-paper dark:bg-dark-bg rounded-2xl shadow-2xl p-6 w-80 max-w-[90vw] text-center border border-border-light dark:border-dark-border">
            <h2 className="text-lg font-bold mb-3">{t(language, 'Автосохранение')}</h2>
            <p className="text-sm text-ink-secondary dark:text-dark-text-secondary mb-6">{t(language, 'Включить автосохранение проекта? Проект будет автоматически сохраняться каждые 30 секунд.')}</p>
            <div className="flex gap-2 justify-center">
              <button onClick={() => { updateSettings({ autosave: true }); localStorage.setItem('ketharune.autosaveAsked', '1'); setShowAutosavePrompt(false); }} className="px-4 py-2 rounded-lg bg-accent text-white font-medium hover:bg-accent/90 transition-colors text-sm">{t(language, 'Включить')}</button>
              <button onClick={() => { updateSettings({ autosave: false }); localStorage.setItem('ketharune.autosaveAsked', '1'); setShowAutosavePrompt(false); }} className="px-4 py-2 rounded-lg border border-border-light dark:border-dark-border hover:border-accent/50 transition-colors text-sm">{t(language, 'Отключить')}</button>
            </div>
          </div>
        </div>
      )}
      {showTitleBar && <TitleBar />}
      <DialogHost />
      <ContextMenuHost />
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsDialog onClose={closeSettings} />
        </Suspense>
      )}
      {playerPinned && (
        <Suspense fallback={null}>
          <FloatingMusicPlayer />
        </Suspense>
      )}
      <div
        className="h-[100dvh] overflow-hidden"
        style={{ paddingTop: showTitleBar ? 'var(--titlebar-h, 2.25rem)' : 0 }}
      >
        <div
          key={hasProject ? `proj-${activeProjectId}-${design}` : `welcome-${design}`}
          className="h-full overflow-hidden keth-stage-enter"
        >
          {!hasProject ? (
            <WelcomeScreen onStartTutorial={startTutorial} />
          ) : (
            <Suspense fallback={<div className="h-full flex items-center justify-center text-sm text-ink-tertiary">{t(language, 'Загрузка...')}</div>}>
              {design === 'new' ? <NewDesignLayout />
                : design === 'studio' ? <StudioDockLayout />
                : design === 'zen' ? <ZenCanvasLayout />
                : design === 'cyber' ? <CyberCockpitLayout />
                : <MainLayout />}
            </Suspense>
          )}
        </div>
      </div>
    </>
  );
}

export default App;
