import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import type { Project, Node, ProjectSummary, ViewMode, AiConnectionStatus, CustomLabel, CardLink, CardLinkKind } from '../types';
import {
  aiLocalStatus, aiTestConnection, buildConfig, canAutoConnectOllama,
  isOllamaUrl, pickBestOllamaModel,
} from '../utils/ai';
import {
  applyAppearance, isValidDesign, repairLegacyAppearance,
  type AnimationSpeed, type BgPattern, type EditorPageStyle, type EditorTextAlign,
  type CrystalGlassTint, type ScrollbarStyle, type SidebarPosition,
  type UiBorderStyle, type UiDensity, type UiDesign, type UiRadius, type UiShadow,
} from '../utils/theme';
import type { CursorEffectType } from '../utils/cursorLibrary';
import { safeDocType, safeStatus, sanitizeNodes, projectWordCount, displayTitleStr, flattenDocuments, uid } from '../utils/nodes';
import { sanitizeHexColor } from '../utils/customLabels';
import { arrayBufferToBase64, classifyExtension, extractExtFromFileName, isTextCodeExtension } from '../utils/fileTypes';
import { LANGUAGES, t, trBackend, type Language } from '../i18n';
import { showAlert } from '../utils/dialog';
import { localizeTemplate } from '../templateLocalize';
import { createTutorialDemoProject } from '../utils/tutorialDemo';
import { waitForPendingArtboardFlushes } from '../utils/artboardEngine';
import { appConfig, appEventBus, documentTreeManager, rustBridge, RustComputeBridge } from '../core';

export interface AiConnectionState {
  status: AiConnectionStatus;
  provider: string;
  model: string;
  latencyMs: number;
  detail: string;
  localRunning: boolean;
  localModels: string[];
  autoConnected: boolean;
  checkedAt: number | null;
}

const INITIAL_AI_CONNECTION: AiConnectionState = {
  status: 'idle',
  provider: '',
  model: '',
  latencyMs: 0,
  detail: '',
  localRunning: false,
  localModels: [],
  autoConnected: false,
  checkedAt: null,
};

type Theme = 'light' | 'dark' | 'sepia';
type Font = 'serif' | 'sans' | 'mono' | (string & {});

function firstDocument(nodes: Node[]): Node | null {
  return documentTreeManager.firstDocument(nodes) ?? nodes[0] ?? null;
}

function updateNodeTree(nodes: Node[], nodeId: string, updates: Partial<Node>): Node[] {
  return documentTreeManager.updateById(nodes, nodeId, updates);
}

function extractNode(nodes: Node[], id: string): { list: Node[]; removed: Node | null } {
  return documentTreeManager.extractById(nodes, id);
}

function swapInList(nodes: Node[], id: string, dir: -1 | 1): Node[] {
  const idx = nodes.findIndex((n) => n.id === id);
  if (idx >= 0) {
    const j = idx + dir;
    if (j < 0 || j >= nodes.length) return nodes;
    const copy = [...nodes];
    [copy[idx], copy[j]] = [copy[j], copy[idx]];
    return copy;
  }
  let changed = false;
  const next = nodes.map((n) => {
    if (n.children.length) {
      const r = swapInList(n.children, id, dir);
      if (r !== n.children) { changed = true; return { ...n, children: r }; }
    }
    return n;
  });
  return changed ? next : nodes;
}

interface Persisted {
  theme: Theme;
  editorFont: Font;
  editorFontSize: number;
  lineHeight: number;
  contentWidth: number;
  typewriter: boolean;
  spellcheck: boolean;
  reduceMotion: boolean;
  uiScale: number;
  accent: string;
  customBg: string;
  customFg: string;
  customSurface: string;
  customBorder: string;
  customEditorBg: string;
  customSelection: string;
  customCaret: string;
  customHeadingColor: string;
  appBg: string;
  appBgOpacity: number;
  appBgBlur: number;
  bgPattern: BgPattern;
  bgPatternOpacity: number;
  glassOpacity: number;
  uiFont: string;
  headingFont: string;
  monoFont: string;
  uiRadius: UiRadius;
  uiShadow: UiShadow;
  uiBorderStyle: UiBorderStyle;
  scrollbarStyle: ScrollbarStyle;
  editorPageStyle: EditorPageStyle;
  editorParagraphIndent: boolean;
  editorLetterSpacing: number;
  editorParagraphSpacing: number;
  editorTextAlign: EditorTextAlign;
  editorPaddingX: number;
  animationSpeed: AnimationSpeed;
  contrastBoost: boolean;
  crystalGlass: boolean;
  crystalGlassStrength: number;
  crystalGlassTint: CrystalGlassTint;
  cursorGlow: boolean;
  cursorGlowIntensity: number;
  cursorEffect: CursorEffectType;
  cursorSkin: string;
  customCursorDataUrl: string;
  customCursorHotspotX: number;
  customCursorHotspotY: number;
  customCursorWidth: number;
  customCursorHeight: number;
  customCursorAnimated: boolean;
  sidebarPosition: SidebarPosition;
  showStatusBar: boolean;
  showBreadcrumbs: boolean;
  showQuickActions: boolean;
  showWordGoalInBar: boolean;
  customCss: string;
  sidebarWidth: number;
  inspectorWidth: number;
  showViewLabels: boolean;
  density: UiDensity;
  defaultDocType: string;
  defaultStatus: string;
  analysisCreative: boolean;
  analysisScripted: boolean;
  analysisLanguage: 'ru' | 'en' | 'auto';
  useGrammarEngine: boolean;
  showReadability: boolean;
  showComplexity: boolean;
  showProductivity: boolean;
  corkColumns: number;
  corkShowSynopsis: boolean;
  corkShowStatus: boolean;
  corkCardSize: 'sm' | 'md' | 'lg';
  outlineShowWords: boolean;
  outlineShowSynopsis: boolean;
  timelineDefaultArc: string;
  timelineSortAsc: boolean;
  mindGrid: boolean;
  mindColor: string;
  mindNodeWidth: number;
  searchCase: boolean;
  searchRegex: boolean;
  searchWhole: boolean;
  focusDefaultMode: 'Pomodoro' | 'Time' | 'Words';
  focusMinutes: number;
  focusWords: number;
  exportFormat: string;
  exportFont: string;
  exportPageSize: string;
  exportLineSpacing: number;
  exportMargin: number;
  expToc: boolean;
  expChapterNewPage: boolean;
  expPageNumbers: boolean;
  expSceneSeparator: string;
  expIndent: boolean;
  autosave: boolean;
  autosaveSeconds: number;
  backups: boolean;
  language: Language;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  aiTemperature: number;
  aiMaxTokens: number;
  aiSystem: string;
  design: UiDesign;
  cpuLimit: number;
  ramLimit: number;
  gpuLimit: number;
  batteryLimit: number;
  homeBlockOrder: 'templates-first' | 'projects-first';
  showSplash: boolean;
  splashAutoDisabled: boolean;
  languageChosen: boolean;
  tutorialCompleted: boolean;
  showTutorialButton: boolean;
  showAcademyInProject: boolean;
}

const STORAGE_KEY = 'ketharune.settings';
const DEFAULT_AI_SYSTEM: Record<string, string> = {
  ru: 'Ты — опытный литературный редактор и соавтор. Помогаешь писателю создавать тексты любых жанров, отвечаешь на русском.',
  en: 'You are an experienced literary editor and co-author. You help the writer create texts of any genre, responding in English.',
  es: 'Eres un editor literario y coautor experimentado. Ayudas al escritor a crear textos de cualquier género y respondes en español.',
  fr: 'Vous êtes un éditeur littéraire et co-auteur expérimenté. Vous aidez l’écrivain à créer des textes de tout genre et répondez en français.',
  de: 'Du bist ein erfahrener Literaturlektor und Co-Autor. Du hilfst beim Schreiben von Texten aller Genres und antwortest auf Deutsch.',
  pt: 'Você é um editor literário e coautor experiente. Ajuda o escritor a criar textos de qualquer gênero e responde em português.',
  it: 'Sei un editor letterario e coautore esperto. Aiuti lo scrittore a creare testi di ogni genere e rispondi in italiano.',
  ar: 'أنت محرر أدبي ومؤلف مشارك خبير. تساعد الكاتب على إنشاء نصوص من جميع الأنواع وتجيب باللغة العربية.',
  hi: 'आप एक अनुभवी साहित्यिक संपादक और सह-लेखक हैं। आप लेखक को किसी भी विधा में लेखन करने में सहायता करते हैं और हिंदी में उत्तर देते हैं।',
  id: 'Anda adalah editor sastra dan rekan penulis berpengalaman. Anda membantu penulis membuat teks dari berbagai genre dan menjawab dalam bahasa Indonesia.',
  tr: 'Deneyimli bir edebiyat editörü ve ortak yazarsın. Yazarın her türde metin oluşturmasına yardımcı olursun ve Türkçe yanıt verirsin.',
  vi: 'Bạn là biên tập viên văn học và đồng tác giả giàu kinh nghiệm. Bạn giúp người viết sáng tác mọi thể loại và trả lời bằng tiếng Việt.',
  ja: 'あなたは経験豊富な文学編集者兼共同執筆者です。あらゆるジャンルのテキスト作成を作家に支援し、日本語で回答します。',
  zh: '你是一位经验丰富的文学编辑和共同作者。帮助作家创作任何类型的文本，用中文回答。',
  ko: '당신은 경험 많은 문학 편집자이자 공동 작가입니다. 작가가 모든 장르의 텍스트를 만들 수 있도록 돕고, 한국어로 답변합니다.',
  hy: 'Դուք փորձառու գրական խմբագիր և համահեղինակ եք։ Օգնում եք գրողին ստեղծել ցանկացած ժանրի տեքստեր և պատասխանում եք հայերեն։',
  kk: 'Сіз тәжірибелі әдеби редактор және тең авторсыз. Жазушыға кез келген жанрдағы мәтіндер жазуға көмектесесіз және қазақ тілінде жауап бересіз.',
  uk: 'Ви — досвідчений літературний редактор і співавтор. Допомагаєте письменнику створювати тексти будь-яких жанрів і відповідаєте українською.',
  be: 'Вы — вопытны літаратурны рэдактар і суаўтар. Дапамагаеце пісьменніку ствараць тэксты любых жанраў і адказваеце па-беларуску.',
  uz: 'Siz tajribali adabiy muharrir va hammuallifsiz. Yozuvchiga har qanday janrdagi matnlarni yaratishda yordam berasiz va oʻzbek tilida javob berasiz.',
  az: 'Siz təcrübəli ədəbi redaktor və həmmüəllifsiniz. Yazıçıya istənilən janrda mətnlər yaratmağa kömək edirsiniz və Azərbaycan dilində cavab verirsiniz.',
  ky: 'Сиз тажрыйбалуу адабий редактор жана авторлошсуз. Жазуучуга бардык жанрдагы тексттерди жазууга жардам бересиз жана кыргыз тилинде жооп бересиз.',
  tg: 'Шумо муҳаррири ботаҷрибаи адабӣ ва ҳаммуаллиф ҳастед. Ба нависанда дар эҷоди матнҳои ҳар жанр кӯмак мерасонед ва ба забони тоҷикӣ ҷавоб медиҳед.',
  tk: 'Siz tejribeli edebi redaktor we bilelikdäki awtorsyňyz. Ýazyja islendik žanrda tekst döretmäge kömek edýärsiňiz we türkmen dilinde jogap berýärsiňiz.',
  ro: 'Ești un editor literar și coautor cu experiență. Ajuți scriitorul să creeze texte de orice gen și răspunzi în limba română.',
  ka: 'თქვენ ხართ გამოცდილი ლიტერატურული რედაქტორი და თანაავტორი. ეხმარებით მწერალს ნებისმიერი ჟანრის ტექსტების შექმნაში და პასუხობთ ქართულად.',
};

function defaultAiSystem(lang: string): string {
  return DEFAULT_AI_SYSTEM[lang] ?? DEFAULT_AI_SYSTEM.ru;
}

const KNOWN_DEFAULT_AI_SYSTEMS = new Set(Object.values(DEFAULT_AI_SYSTEM));
const DEFAULT_PROJECT_TITLE = 'Новый проект';


function normalizeProjectTitle(title: string): string {
  return title;
}

const defaults: Persisted = {
  theme: 'dark',
  editorFont: 'serif',
  editorFontSize: 18,
  lineHeight: 1.8,
  contentWidth: 0,
  typewriter: false,
  spellcheck: true,
  reduceMotion: false,
  uiScale: 1,
  accent: '#d97706',
  customBg: '',
  customFg: '',
  customSurface: '',
  customBorder: '',
  customEditorBg: '',
  customSelection: '',
  customCaret: '',
  customHeadingColor: '',
  appBg: '',
  appBgOpacity: 0.86,
  appBgBlur: 0,
  bgPattern: 'none',
  bgPatternOpacity: 0.12,
  glassOpacity: 1,
  uiFont: 'auto',
  headingFont: 'auto',
  monoFont: 'auto',
  uiRadius: 'soft',
  uiShadow: 'subtle',
  uiBorderStyle: 'subtle',
  scrollbarStyle: 'normal',
  editorPageStyle: 'seamless',
  editorParagraphIndent: false,
  editorLetterSpacing: 0,
  editorParagraphSpacing: 1,
  editorTextAlign: 'left',
  editorPaddingX: 32,
  animationSpeed: 'normal',
  contrastBoost: false,
  crystalGlass: false,
  crystalGlassStrength: 0.72,
  crystalGlassTint: 'auto',
  cursorGlow: true,
  cursorGlowIntensity: 28,
  cursorEffect: 'glow',
  cursorSkin: 'system',
  customCursorDataUrl: '',
  customCursorHotspotX: 0,
  customCursorHotspotY: 0,
  customCursorWidth: 32,
  customCursorHeight: 32,
  customCursorAnimated: false,
  sidebarPosition: 'left',
  showStatusBar: true,
  showBreadcrumbs: true,
  showQuickActions: true,
  showWordGoalInBar: true,
  customCss: '',
  sidebarWidth: 256,
  inspectorWidth: 320,
  showViewLabels: true,
  density: 'comfortable',
  defaultDocType: 'prose',
  defaultStatus: 'idea',
  analysisCreative: true,
  analysisScripted: false,
  analysisLanguage: 'ru',
  useGrammarEngine: true,
  showReadability: true,
  showComplexity: true,
  showProductivity: true,
  corkColumns: 0,
  corkShowSynopsis: true,
  corkShowStatus: true,
  corkCardSize: 'md',
  outlineShowWords: true,
  outlineShowSynopsis: true,
  timelineDefaultArc: 'three_act',
  timelineSortAsc: true,
  mindGrid: true,
  mindColor: '#d97706',
  mindNodeWidth: 140,
  searchCase: false,
  searchRegex: false,
  searchWhole: false,
  focusDefaultMode: 'Pomodoro',
  focusMinutes: 25,
  focusWords: 500,
  exportFormat: 'txt',
  exportFont: 'Times New Roman',
  exportPageSize: 'a4',
  exportLineSpacing: 1.5,
  exportMargin: 25,
  expToc: true,
  expChapterNewPage: true,
  expPageNumbers: true,
  expSceneSeparator: '* * *',
  expIndent: true,
  autosave: true,
  autosaveSeconds: 30,
  backups: true,
  language: 'ru',
  aiBaseUrl: 'https://api.openai.com/v1',
  aiApiKey: '',
  aiModel: 'gpt-4o-mini',
  aiTemperature: 0.8,
  aiMaxTokens: 1024,
  aiSystem: defaultAiSystem('ru'),
  design: 'current',
  cpuLimit: 50,
  ramLimit: 50,
  gpuLimit: 50,
  batteryLimit: 50,
  homeBlockOrder: 'templates-first',
  showSplash: false,
  splashAutoDisabled: true,
  languageChosen: false,
  tutorialCompleted: false,
  showTutorialButton: true,
  showAcademyInProject: false,
};

function loadPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaults };
    const rawParsed = JSON.parse(raw) as Record<string, unknown>;
    const merged = { ...defaults, ...rawParsed } as Persisted;
    if (typeof rawParsed.useGrammarEngine !== 'boolean' && typeof rawParsed.useLanguageTool === 'boolean') {
      merged.useGrammarEngine = rawParsed.useLanguageTool;
    }
    merged.defaultDocType = safeDocType(merged.defaultDocType);
    merged.defaultStatus = safeStatus(merged.defaultStatus);
    if (KNOWN_DEFAULT_AI_SYSTEMS.has(merged.aiSystem)) {
      merged.aiSystem = defaultAiSystem(merged.language || 'ru');
    }
    const legacyRed = (merged.customBg || '').toLowerCase() === '#ff0000';
    const appearance = repairLegacyAppearance(merged);
    merged.accent = appearance.accent;
    merged.uiScale = appearance.uiScale;
    merged.customBg = appearance.customBg || '';
    merged.customFg = appearance.customFg || '';
    merged.customSurface = appearance.customSurface || '';
    merged.customBorder = appearance.customBorder || '';
    merged.customEditorBg = appearance.customEditorBg || '';
    merged.customSelection = appearance.customSelection || '';
    merged.customCaret = appearance.customCaret || '';
    merged.customHeadingColor = appearance.customHeadingColor || '';
    merged.appBgOpacity = appearance.appBgOpacity ?? 0.86;
    merged.appBgBlur = appearance.appBgBlur ?? 0;
    merged.bgPattern = appearance.bgPattern || 'none';
    merged.bgPatternOpacity = appearance.bgPatternOpacity ?? 0.12;
    merged.glassOpacity = appearance.glassOpacity ?? 1;
    merged.uiFont = appearance.uiFont || 'auto';
    merged.headingFont = appearance.headingFont || 'auto';
    merged.monoFont = appearance.monoFont || 'auto';
    merged.uiRadius = appearance.uiRadius || 'soft';
    merged.uiShadow = appearance.uiShadow || 'subtle';
    merged.uiBorderStyle = appearance.uiBorderStyle || 'subtle';
    merged.scrollbarStyle = appearance.scrollbarStyle || 'normal';
    merged.editorPageStyle = appearance.editorPageStyle || 'seamless';
    merged.editorParagraphIndent = Boolean(appearance.editorParagraphIndent);
    merged.editorLetterSpacing = appearance.editorLetterSpacing ?? 0;
    merged.editorParagraphSpacing = appearance.editorParagraphSpacing ?? 1;
    merged.editorTextAlign = appearance.editorTextAlign || 'left';
    merged.editorPaddingX = appearance.editorPaddingX ?? 32;
    merged.animationSpeed = appearance.animationSpeed || 'normal';
    merged.contrastBoost = Boolean(appearance.contrastBoost);
    merged.crystalGlass = Boolean(appearance.crystalGlass);
    merged.crystalGlassStrength = appearance.crystalGlassStrength ?? 0.72;
    merged.crystalGlassTint = appearance.crystalGlassTint || 'auto';
    merged.cursorGlow = appearance.cursorGlow !== false;
    merged.cursorGlowIntensity = appearance.cursorGlowIntensity ?? (merged.cursorGlow ? 28 : 0);
    merged.cursorEffect = appearance.cursorEffect || (merged.cursorGlowIntensity > 0 ? 'glow' : 'none');
    merged.cursorSkin = appearance.cursorSkin || 'system';
    merged.customCursorDataUrl = appearance.customCursorDataUrl || '';
    merged.customCursorHotspotX = appearance.customCursorHotspotX ?? 0;
    merged.customCursorHotspotY = appearance.customCursorHotspotY ?? 0;
    merged.customCursorWidth = appearance.customCursorWidth ?? 32;
    merged.customCursorHeight = appearance.customCursorHeight ?? 32;
    merged.customCursorAnimated = Boolean(appearance.customCursorAnimated && merged.customCursorDataUrl);
    merged.customCss = appearance.customCss || '';
    if (merged.sidebarPosition !== 'left' && merged.sidebarPosition !== 'right') merged.sidebarPosition = 'left';
    if (!['compact', 'comfortable', 'spacious'].includes(merged.density)) merged.density = 'comfortable';
    merged.showStatusBar = merged.showStatusBar !== false;
    merged.showBreadcrumbs = merged.showBreadcrumbs !== false;
    merged.showQuickActions = merged.showQuickActions !== false;
    merged.showWordGoalInBar = merged.showWordGoalInBar !== false;
    merged.showAcademyInProject = merged.showAcademyInProject === true;
    if (legacyRed) merged.theme = 'dark';
    merged.appBg = typeof merged.appBg === 'string' && merged.appBg.startsWith('data:image/') && merged.appBg.length < 4 * 1024 * 1024 ? merged.appBg : '';
    if (merged.theme !== 'light' && merged.theme !== 'sepia') merged.theme = 'dark';
    if (!LANGUAGES.some((l) => l.id === merged.language)) merged.language = 'ru';
    if (!isValidDesign(merged.design)) merged.design = 'current';
    merged.cpuLimit = typeof merged.cpuLimit === 'number' && merged.cpuLimit >= 10 && merged.cpuLimit <= 100 ? merged.cpuLimit : 50;
    merged.ramLimit = typeof merged.ramLimit === 'number' && merged.ramLimit >= 10 && merged.ramLimit <= 100 ? merged.ramLimit : 50;
    merged.gpuLimit = typeof merged.gpuLimit === 'number' && merged.gpuLimit >= 10 && merged.gpuLimit <= 100 ? merged.gpuLimit : 50;
    merged.batteryLimit = typeof merged.batteryLimit === 'number' && merged.batteryLimit >= 10 && merged.batteryLimit <= 100 ? merged.batteryLimit : 50;
    if (merged.homeBlockOrder !== 'templates-first' && merged.homeBlockOrder !== 'projects-first') merged.homeBlockOrder = 'templates-first';
    if (!merged.splashAutoDisabled) {
      merged.showSplash = false;
      merged.splashAutoDisabled = true;
    }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch { /* ignore quota */ }
    return merged;
  } catch {
    return { ...defaults };
  }
}

export interface OpenProjectSession {
  project: Project;
  currentNodeId: string | null;
  openTabIds: string[];
  view: ViewMode;
  dirtyVersion: number;
  savedVersion: number;
  isDirty: boolean;
  sessionStartWords: number;
  lastSavedAt: number | null;
  navHistory: string[];
  navHistoryIndex: number;
  splitDocId: string | null;
}

interface AppState extends Persisted {
  // Projects
  projects: ProjectSummary[];
  openProjects: OpenProjectSession[];
  currentProject: Project | null;
  currentNode: Node | null;
  dirtyVersion: number;
  savedVersion: number;
  isDirty: boolean;
  isSaving: boolean;
  isImporting: boolean;
  binderStructureVersion: number;
  lastSavedAt: number | null;
  sessionStartWords: number;
  focusSessionVersion: number;
  notifyFocusSessionSaved: () => void;

  // UI State
  sidebarVisible: boolean;
  inspectorVisible: boolean;
  focusMode: boolean;
  scratchpadOpen: boolean;
  settingsOpen: boolean;
  standaloneAcademyOpen: boolean;
  playerPinned: boolean;
  openTabIds: string[];
  view: ViewMode;
  tutorialOpen: boolean;
  tutorialDemoMode: boolean;
  tutorialPrevState: { project: Project | null; node: Node | null; view: ViewMode } | null;
  aiConnection: AiConnectionState;

  // Actions
  checkAiConnection: (opts?: { autoConnectOllama?: boolean; silent?: boolean }) => Promise<AiConnectionState>;
  startTutorial: () => void;
  closeTutorial: (markCompleted?: boolean) => void;
  loadProjects: () => Promise<void>;
  loadProject: (id: string) => Promise<void>;
  saveProject: () => Promise<void>;
  createProject: () => Promise<void>;
  createProjectFromTemplate: (templateId: string) => Promise<void>;
  importMarkdownVault: () => Promise<void>;
  importManuscriptArchive: () => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  hideToMainMenu: () => void;
  goToMainMenu: () => void;
  openStandaloneAcademy: () => void;
  closeStandaloneAcademy: () => void;
  activateOpenProject: (id: string) => void;
  closeOpenProject: (id?: string) => Promise<void>;
  closeAllOpenProjects: () => Promise<void>;
  closeProject: () => Promise<void>;

  selectNode: (node: Node) => void;
  navHistory: string[];
  navHistoryIndex: number;
  goBackNode: () => void;
  goForwardNode: () => void;
  editorSelection: { words: number; chars: number; text: string } | null;
  setEditorSelection: (sel: { words: number; chars: number; text: string } | null) => void;
  splitDocId: string | null;
  setSplitDocId: (id: string | null) => void;
  insertIntoActiveDoc: (snippet: string) => void;
  pendingJump: { nodeId: string; start: number; end: number } | null;
  jumpTo: (nodeId: string, start: number, end: number) => void;
  clearJump: () => void;
  updateNode: (nodeId: string, updates: Partial<Node>) => void;
  deleteNode: (nodeId: string) => void;
  togglePin: (nodeId: string) => void;
  duplicateNode: (nodeId: string) => void;
  importFilesToBinder: (parentId: string | null, pathsOrFiles: string[] | File[]) => Promise<number>;
  createTypedFileInBinder: (parentId: string | null, fileName: string, initialText?: string) => Promise<Node | null>;
  createArtboardInBinder: (
    parentId: string | null,
    name: string,
    opts?: {
      width?: number;
      height?: number;
      bgMode?: 'transparent' | 'white' | 'black' | 'custom';
      bgColor?: string;
      exportFormat?: 'png' | 'jpeg' | 'webp';
      exportQuality?: number;
    },
  ) => Node | null;
  emptyTrash: () => void;
  toggleScratchpad: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  toggleSettings: () => void;
  setPlayerPinned: (pinned: boolean) => void;
  togglePlayerPinned: () => void;
  openDocTab: (id: string) => void;
  closeDocTab: (id: string) => void;
  splitNodeAtOffset: (nodeId: string, offset: number, newTitle?: string) => Node | null;
  openOrCreateDailyNote: () => Node | null;
  updateProject: (updates: Partial<Project>) => void;
  addCustomLabel: (name: string, color: string) => CustomLabel | null;
  updateCustomLabel: (id: string, updates: { name?: string; color?: string }) => void;
  deleteCustomLabel: (id: string) => void;
  addCardLink: (sourceId: string, targetId: string, label?: string, kind?: CardLinkKind) => CardLink | null;
  updateCardLink: (linkId: string, updates: { label?: string; kind?: CardLinkKind; sourceId?: string; targetId?: string }) => void;
  removeCardLink: (linkId: string) => void;
  addChild: (parentId: string | null, node: Node) => void;
  addChildren: (nodes: Node[]) => void;
  moveNode: (dragId: string, targetId: string, placement?: 'before' | 'after') => void;
  swapSibling: (id: string, dir: -1 | 1) => void;
  reparent: (dragId: string, targetId: string) => void;
  moveToRoot: (dragId: string) => void;

  setTheme: (theme: Theme) => void;
  toggleSidebar: () => void;
  toggleInspector: () => void;
  toggleFocusMode: () => void;
  setView: (view: ViewMode) => void;
  toggleTypewriter: () => void;

  setEditorFont: (font: Font) => void;
  setEditorFontSize: (size: number) => void;

  setDesign: (design: UiDesign) => void;
  setHomeBlockOrder: (order: 'templates-first' | 'projects-first') => void;

  updateSettings: (updates: Partial<Persisted>) => void;
  resetSettings: () => void;
}

function findNode(list: Node[], id: string): Node | null {
  return documentTreeManager.findById(list, id);
}

function containsId(list: Node[], id: string): boolean {
  return documentTreeManager.containsId(list, id);
}

const isTauriRuntime = () => appConfig.isTauriRuntime();

export const useStore = create<AppState>((set, get) => {
  const persisted = loadPersisted();
  let saveInFlight: Promise<void> | null = null;
  let saveAgainRequested = false;
  let aiCheckInFlight: Promise<AiConnectionState> | null = null;

  const markDirty = (state: AppState) => {
    const dirtyVersion = state.dirtyVersion + 1;
    return { dirtyVersion, isDirty: dirtyVersion > state.savedVersion };
  };

  const persist = () => {
    const s = get();
    const data: Persisted = {
      theme: s.theme, editorFont: s.editorFont, editorFontSize: s.editorFontSize,
      lineHeight: s.lineHeight, contentWidth: s.contentWidth, typewriter: s.typewriter,
      spellcheck: s.spellcheck, reduceMotion: s.reduceMotion, uiScale: s.uiScale,
      accent: s.accent, customBg: s.customBg, customFg: s.customFg,
      customSurface: s.customSurface, customBorder: s.customBorder,
      customEditorBg: s.customEditorBg, customSelection: s.customSelection,
      customCaret: s.customCaret, customHeadingColor: s.customHeadingColor,
      appBg: s.appBg, appBgOpacity: s.appBgOpacity, appBgBlur: s.appBgBlur,
      bgPattern: s.bgPattern, bgPatternOpacity: s.bgPatternOpacity, glassOpacity: s.glassOpacity,
      uiFont: s.uiFont, headingFont: s.headingFont, monoFont: s.monoFont, uiRadius: s.uiRadius, uiShadow: s.uiShadow,
      uiBorderStyle: s.uiBorderStyle, scrollbarStyle: s.scrollbarStyle,
      editorPageStyle: s.editorPageStyle, editorParagraphIndent: s.editorParagraphIndent,
      editorLetterSpacing: s.editorLetterSpacing, editorParagraphSpacing: s.editorParagraphSpacing,
      editorTextAlign: s.editorTextAlign, editorPaddingX: s.editorPaddingX,
      animationSpeed: s.animationSpeed, contrastBoost: s.contrastBoost,
      crystalGlass: s.crystalGlass, crystalGlassStrength: s.crystalGlassStrength, crystalGlassTint: s.crystalGlassTint, cursorGlow: s.cursorGlow,
      cursorGlowIntensity: s.cursorGlowIntensity, cursorEffect: s.cursorEffect, cursorSkin: s.cursorSkin,
      customCursorDataUrl: s.customCursorDataUrl, customCursorHotspotX: s.customCursorHotspotX, customCursorHotspotY: s.customCursorHotspotY,
      customCursorWidth: s.customCursorWidth, customCursorHeight: s.customCursorHeight, customCursorAnimated: s.customCursorAnimated,
      sidebarPosition: s.sidebarPosition,
      showStatusBar: s.showStatusBar, showBreadcrumbs: s.showBreadcrumbs,
      showQuickActions: s.showQuickActions, showWordGoalInBar: s.showWordGoalInBar,
      customCss: s.customCss,
      sidebarWidth: s.sidebarWidth, inspectorWidth: s.inspectorWidth,
      showViewLabels: s.showViewLabels, density: s.density,
      defaultDocType: s.defaultDocType, defaultStatus: s.defaultStatus,
      analysisCreative: s.analysisCreative, analysisScripted: s.analysisScripted,
      analysisLanguage: s.analysisLanguage, useGrammarEngine: s.useGrammarEngine, showReadability: s.showReadability,
      showComplexity: s.showComplexity, showProductivity: s.showProductivity,
      corkColumns: s.corkColumns, corkShowSynopsis: s.corkShowSynopsis,
      corkShowStatus: s.corkShowStatus, corkCardSize: s.corkCardSize,
      outlineShowWords: s.outlineShowWords, outlineShowSynopsis: s.outlineShowSynopsis,
      timelineDefaultArc: s.timelineDefaultArc, timelineSortAsc: s.timelineSortAsc,
      mindGrid: s.mindGrid, mindColor: s.mindColor, mindNodeWidth: s.mindNodeWidth,
      searchCase: s.searchCase, searchRegex: s.searchRegex, searchWhole: s.searchWhole,
      focusDefaultMode: s.focusDefaultMode, focusMinutes: s.focusMinutes, focusWords: s.focusWords,
      exportFormat: s.exportFormat, exportFont: s.exportFont, exportPageSize: s.exportPageSize,
      exportLineSpacing: s.exportLineSpacing, exportMargin: s.exportMargin,
      expToc: s.expToc, expChapterNewPage: s.expChapterNewPage,
      expPageNumbers: s.expPageNumbers, expSceneSeparator: s.expSceneSeparator,
      expIndent: s.expIndent, autosave: s.autosave, autosaveSeconds: s.autosaveSeconds,
      backups: s.backups, language: s.language,
      aiBaseUrl: s.aiBaseUrl, aiApiKey: s.aiApiKey, aiModel: s.aiModel,
      aiTemperature: s.aiTemperature, aiMaxTokens: s.aiMaxTokens, aiSystem: s.aiSystem,
      design: s.design,
      cpuLimit: s.cpuLimit, ramLimit: s.ramLimit, gpuLimit: s.gpuLimit, batteryLimit: s.batteryLimit,
      homeBlockOrder: s.homeBlockOrder,
      showSplash: s.showSplash,
      splashAutoDisabled: s.splashAutoDisabled,
      languageChosen: s.languageChosen,
      tutorialCompleted: s.tutorialCompleted,
      showTutorialButton: s.showTutorialButton,
      showAcademyInProject: s.showAcademyInProject,
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* ignore */ }
    document.documentElement.dataset.design = s.design;
    applyAppearance({
      accent: s.accent,
      customBg: s.customBg,
      customFg: s.customFg,
      customSurface: s.customSurface,
      customBorder: s.customBorder,
      customEditorBg: s.customEditorBg,
      customSelection: s.customSelection,
      customCaret: s.customCaret,
      customHeadingColor: s.customHeadingColor,
      appBg: s.appBg,
      appBgOpacity: s.appBgOpacity,
      appBgBlur: s.appBgBlur,
      bgPattern: s.bgPattern,
      bgPatternOpacity: s.bgPatternOpacity,
      glassOpacity: s.glassOpacity,
      uiScale: s.uiScale,
      uiFont: s.uiFont,
      headingFont: s.headingFont,
      monoFont: s.monoFont,
      uiRadius: s.uiRadius,
      uiShadow: s.uiShadow,
      uiBorderStyle: s.uiBorderStyle,
      scrollbarStyle: s.scrollbarStyle,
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
      customCursorDataUrl: s.customCursorDataUrl,
      customCursorHotspotX: s.customCursorHotspotX,
      customCursorHotspotY: s.customCursorHotspotY,
      customCursorWidth: s.customCursorWidth,
      customCursorHeight: s.customCursorHeight,
      customCursorAnimated: s.customCursorAnimated,
      customCss: s.customCss,
    });
  };

  const snapshotCurrentIntoOpen = (s: AppState): OpenProjectSession[] => {
    if (!s.currentProject || s.tutorialDemoMode) return s.openProjects;
    const snap: OpenProjectSession = {
      project: s.currentProject,
      currentNodeId: s.currentNode?.id ?? null,
      openTabIds: s.openTabIds,
      view: s.view,
      dirtyVersion: s.dirtyVersion,
      savedVersion: s.savedVersion,
      isDirty: s.isDirty,
      sessionStartWords: s.sessionStartWords,
      lastSavedAt: s.lastSavedAt,
      navHistory: s.navHistory,
      navHistoryIndex: s.navHistoryIndex,
      splitDocId: s.splitDocId,
    };
    const idx = s.openProjects.findIndex((p) => p.project.id === snap.project.id);
    if (idx >= 0) {
      const next = [...s.openProjects];
      next[idx] = snap;
      return next;
    }
    return [...s.openProjects, snap];
  };

  const makeSessionForProject = (project: Project, first: Node | null, words: number, now: number): OpenProjectSession => ({
    project,
    currentNodeId: first?.id ?? null,
    openTabIds: first ? [first.id] : [],
    view: 'editor',
    dirtyVersion: 0,
    savedVersion: 0,
    isDirty: false,
    sessionStartWords: words,
    lastSavedAt: now,
    navHistory: first ? [first.id] : [],
    navHistoryIndex: first ? 0 : -1,
    splitDocId: null,
  });

  const upsertOpenSession = (list: OpenProjectSession[], session: OpenProjectSession): OpenProjectSession[] => {
    const idx = list.findIndex((p) => p.project.id === session.project.id);
    if (idx >= 0) {
      const next = [...list];
      next[idx] = session;
      return next;
    }
    return [...list, session];
  };

  return {
    // Projects
    projects: [],
    openProjects: [],
    currentProject: null,
    currentNode: null,
    dirtyVersion: 0,
    savedVersion: 0,
    isDirty: false,
    isSaving: false,
    isImporting: false,
    binderStructureVersion: 0,
    lastSavedAt: null,
    sessionStartWords: 0,
    focusSessionVersion: 0,
    notifyFocusSessionSaved: () => set((s) => ({ focusSessionVersion: s.focusSessionVersion + 1 })),
    navHistory: [],
    navHistoryIndex: -1,
    editorSelection: null,
    splitDocId: null,

    // Persisted settings
    ...persisted,

    // UI State
    sidebarVisible: true,
    inspectorVisible: true,
    focusMode: false,
    scratchpadOpen: false,
    settingsOpen: false,
    standaloneAcademyOpen: false,
    playerPinned: false,
    openTabIds: [],
    aiConnection: { ...INITIAL_AI_CONNECTION },

    checkAiConnection: async (opts) => {
      if (aiCheckInFlight) return aiCheckInFlight;
      const autoConnectOllama = opts?.autoConnectOllama ?? true;
      const silent = opts?.silent ?? false;

      const task = (async (): Promise<AiConnectionState> => {
        const prev = get().aiConnection;
        if (!silent) {
          set({ aiConnection: { ...prev, status: 'checking' } });
        }

        let local = { running: false, models: [] as string[] };
        try {
          local = await aiLocalStatus();
        } catch {
          local = { running: false, models: [] };
        }

        let autoConnected = false;
        if (autoConnectOllama && local.running && local.models.length > 0) {
          const st = get();
          if (canAutoConnectOllama(st)) {
            const best = pickBestOllamaModel(st.aiModel, local.models);
            if (best) {
              const wasOllamaSameModel = isOllamaUrl(st.aiBaseUrl) && st.aiModel === best;
              if (!wasOllamaSameModel) {
                get().updateSettings({
                  aiBaseUrl: 'http://127.0.0.1:11434/v1',
                  aiModel: best,
                  aiApiKey: '',
                });
                autoConnected = true;
              }
            }
          }
        } else if (autoConnectOllama && local.running && local.models.length === 0) {
          const st = get();
          if (canAutoConnectOllama(st) && !isOllamaUrl(st.aiBaseUrl)) {
            // Ollama is running without models yet; keep user informed clearly.
            const nextState: AiConnectionState = {
              status: 'ollama_no_models',
              provider: 'ollama',
              model: st.aiModel,
              latencyMs: 0,
              detail: 'Ollama запущена, но модели ещё не установлены.',
              localRunning: true,
              localModels: [],
              autoConnected: false,
              checkedAt: Date.now(),
            };
            set({ aiConnection: nextState });
            return nextState;
          }
        }

        const latest = get();
        try {
          const res = await aiTestConnection(buildConfig(latest));
          // Sync resolved Ollama tag (e.g. qwen3 -> qwen3:latest) back into settings cleanly
          if (res.ok && res.provider === 'ollama' && res.model && res.model !== latest.aiModel) {
            get().updateSettings({ aiModel: res.model });
          }
          const nextState: AiConnectionState = {
            status: res.ok ? 'connected' : (res.status || 'error'),
            provider: res.provider,
            model: res.model || latest.aiModel,
            latencyMs: res.latencyMs,
            detail: res.detail,
            localRunning: local.running,
            localModels: local.models.length > 0 ? local.models : (res.provider === 'ollama' ? res.models : []),
            autoConnected: autoConnected || (res.ok && prev.autoConnected && prev.status !== 'connected'),
            checkedAt: Date.now(),
          };
          set({ aiConnection: nextState });
          return nextState;
        } catch (e) {
          const nextState: AiConnectionState = {
            status: 'error',
            provider: isOllamaUrl(latest.aiBaseUrl) ? 'ollama' : 'cloud',
            model: latest.aiModel,
            latencyMs: 0,
            detail: String(e),
            localRunning: local.running,
            localModels: local.models,
            autoConnected: false,
            checkedAt: Date.now(),
          };
          set({ aiConnection: nextState });
          return nextState;
        }
      })();

      aiCheckInFlight = task;
      try {
        return await task;
      } finally {
        if (aiCheckInFlight === task) aiCheckInFlight = null;
      }
    },
    view: 'editor',
    pendingJump: null,
    tutorialOpen: false,
    tutorialDemoMode: false,
    tutorialPrevState: null,

  // Actions
  startTutorial: () => {
    const st = get();
    if (st.tutorialOpen) return;
    const prev = { project: st.currentProject, node: st.currentNode, view: st.view };
    if (!st.currentProject) {
      const demo = createTutorialDemoProject(st.language);
      set({
        tutorialOpen: true,
        tutorialDemoMode: true,
        tutorialPrevState: prev,
        currentProject: demo,
        currentNode: firstDocument(demo.binder),
        dirtyVersion: 0,
        savedVersion: 0,
        isDirty: false,
        isSaving: false,
        view: 'editor',
        sidebarVisible: true,
        inspectorVisible: true,
        focusMode: false,
      });
    } else {
      set({
        tutorialOpen: true,
        tutorialDemoMode: false,
        tutorialPrevState: prev,
        view: 'editor',
        sidebarVisible: true,
        inspectorVisible: true,
        focusMode: false,
      });
    }
  },

  closeTutorial: (markCompleted = true) => {
    const st = get();
    if (!st.tutorialOpen) return;
    const prev = st.tutorialPrevState;
    if (st.tutorialDemoMode) {
      set({
        tutorialOpen: false,
        tutorialDemoMode: false,
        tutorialPrevState: null,
        currentProject: prev?.project ?? null,
        currentNode: prev?.node ?? null,
        view: prev?.view ?? 'editor',
        dirtyVersion: 0,
        savedVersion: 0,
        isDirty: false,
        isSaving: false,
      });
    } else {
      set({
        tutorialOpen: false,
        tutorialDemoMode: false,
        tutorialPrevState: null,
        view: prev?.view ?? 'editor',
      });
    }
    if (markCompleted) {
      set({ tutorialCompleted: true });
      persist();
    }
  },
  loadProjects: async () => {
    if (!isTauriRuntime()) return;
    try {
      const projects = await invoke<ProjectSummary[]>('list_projects');
      set({ projects: projects.map((p) => ({ ...p, title: normalizeProjectTitle(p.title) })) });
    } catch (error) {
      console.error('Failed to load projects:', error);
    }
  },
  
  loadProject: async (id: string) => {
    const existing = get().openProjects.find((p) => p.project.id === id);
    if (existing) {
      get().activateOpenProject(id);
      return;
    }
    try {
      const project = await invoke<Project>('load_project', { id });
      const title = normalizeProjectTitle(project.title);
      const loaded = title === project.title
        ? project
        : await invoke<Project>('save_project', { project: { ...project, title } }).catch(() => ({ ...project, title }));
      set((s) => {
        const preserved = snapshotCurrentIntoOpen(s);
        const first = firstDocument(loaded.binder);
        const now = Date.now();
        const words = projectWordCount(loaded.binder);
        const nextOpen = upsertOpenSession(preserved, makeSessionForProject(loaded, first, words, now));
        return {
          openProjects: nextOpen,
          currentProject: loaded,
          currentNode: first,
          openTabIds: first ? [first.id] : [],
          view: 'editor',
          navHistory: first ? [first.id] : [],
          navHistoryIndex: first ? 0 : -1,
          editorSelection: null,
          splitDocId: null,
          sessionStartWords: words,
          dirtyVersion: 0,
          savedVersion: 0,
          isDirty: false,
          isSaving: false,
          binderStructureVersion: s.binderStructureVersion + 1,
          lastSavedAt: now,
        };
      });
      // Warm incremental hardware-CRC32C Rust Project Index in the background
      if (rustBridge.isAvailable()) {
        const idxDocs = RustComputeBridge.serializeDocsForIndex(flattenDocuments(loaded.binder));
        void rustBridge.syncProjectIndex(loaded.id, idxDocs);
      }
    } catch (error) {
      console.error('Failed to load project:', error);
    }
  },
  
  saveProject: async () => {
    if (get().tutorialDemoMode) return;
    if (!isTauriRuntime()) {
      set((s) => ({ savedVersion: s.dirtyVersion, isDirty: false, isSaving: false, lastSavedAt: Date.now() }));
      return;
    }
    if (saveInFlight) {
      saveAgainRequested = true;
      await saveInFlight;
      return;
    }

    const runSave = async () => {
      await waitForPendingArtboardFlushes();
      do {
        saveAgainRequested = false;
        const { currentProject, dirtyVersion } = get();
        if (!currentProject) break;
        const projectId = currentProject.id;
        set({ isSaving: true });
        try {
          const project: Project = { ...currentProject, binder: sanitizeNodes(currentProject.binder) };
          const saved = await invoke<{ created: string; modified: string }>('save_project_fast', { project })
            .catch(() => invoke<Project>('save_project', { project }));
          // Keep incremental hardware-CRC32C Rust Project Index synchronized on save (reuses unchanged docs in O(1))
          if (rustBridge.isAvailable()) {
            const idxDocs = RustComputeBridge.serializeDocsForIndex(flattenDocuments(project.binder));
            void rustBridge.syncProjectIndex(project.id, idxDocs);
          }
          const savedWords = projectWordCount(project.binder);
          set((s) => {
            const summaryEntry: ProjectSummary = {
              id: project.id,
              title: project.title,
              author: project.author,
              workKind: project.workKind,
              modified: saved.modified,
              words: savedWords,
              wordGoal: project.wordGoal,
            };
            const existingIdx = s.projects.findIndex((p) => p.id === project.id);
            const nextProjects = existingIdx >= 0
              ? [summaryEntry, ...s.projects.filter((p) => p.id !== project.id)]
              : [summaryEntry, ...s.projects];
            if (!s.currentProject || s.currentProject.id !== projectId) {
              return { isSaving: false, projects: nextProjects };
            }
            const nextSavedVersion = Math.max(s.savedVersion, dirtyVersion);
            return {
              projects: nextProjects,
              currentProject: {
                ...s.currentProject,
                created: saved.created,
                modified: saved.modified,
              },
              savedVersion: nextSavedVersion,
              isDirty: s.dirtyVersion > nextSavedVersion,
              isSaving: false,
              lastSavedAt: Date.now(),
            };
          });
        } catch (error) {
          console.error('Failed to save project:', error);
          set({ isSaving: false });
          break;
        }
      } while (saveAgainRequested || (get().currentProject && get().dirtyVersion > get().savedVersion));
    };

    saveInFlight = runSave().finally(() => {
      saveInFlight = null;
    });
    await saveInFlight;
  },

  hideToMainMenu: () => {
    if (get().tutorialDemoMode) {
      get().closeTutorial(false);
      return;
    }
    set((s) => {
      const openProjects = snapshotCurrentIntoOpen(s);
      return {
        openProjects,
        currentProject: null,
        currentNode: null,
        view: 'editor',
        sessionStartWords: 0,
        navHistory: [],
        navHistoryIndex: -1,
        editorSelection: null,
        splitDocId: null,
        openTabIds: [],
        dirtyVersion: 0,
        savedVersion: 0,
        isDirty: false,
        isSaving: false,
        lastSavedAt: null,
      };
    });
    void get().loadProjects();
  },

  openStandaloneAcademy: () => set({ standaloneAcademyOpen: true, settingsOpen: false }),
  closeStandaloneAcademy: () => set({ standaloneAcademyOpen: false }),
  goToMainMenu: () => {
    const st = get();
    if (st.settingsOpen) set({ settingsOpen: false });
    if (st.standaloneAcademyOpen) set({ standaloneAcademyOpen: false });
    if (st.currentProject) {
      get().hideToMainMenu();
    }
  },

  activateOpenProject: (id: string) => {
    const st = get();
    if (st.standaloneAcademyOpen || st.settingsOpen) {
      set({ standaloneAcademyOpen: false, settingsOpen: false });
    }
    if (st.currentProject?.id === id) return;
    if (st.tutorialDemoMode) {
      get().closeTutorial(false);
    }
    set((s) => {
      const preserved = snapshotCurrentIntoOpen(s);
      const target = preserved.find((p) => p.project.id === id);
      if (!target) return {};
      const node = (target.currentNodeId && findNode(target.project.binder, target.currentNodeId)) || firstDocument(target.project.binder);
      return {
        openProjects: preserved,
        currentProject: target.project,
        currentNode: node,
        openTabIds: target.openTabIds.length > 0 ? target.openTabIds : (node ? [node.id] : []),
        view: target.view,
        dirtyVersion: target.dirtyVersion,
        savedVersion: target.savedVersion,
        isDirty: target.isDirty,
        isSaving: false,
        sessionStartWords: target.sessionStartWords,
        lastSavedAt: target.lastSavedAt,
        navHistory: target.navHistory,
        navHistoryIndex: target.navHistoryIndex,
        splitDocId: target.splitDocId,
        editorSelection: null,
        binderStructureVersion: s.binderStructureVersion + 1,
      };
    });
  },

  closeOpenProject: async (id?: string) => {
    if (get().tutorialDemoMode && (!id || get().currentProject?.id === id)) {
      get().closeTutorial(false);
      return;
    }
    const targetId = id ?? get().currentProject?.id;
    if (!targetId) return;

    const isActive = get().currentProject?.id === targetId;
    if (isActive) {
      try {
        if (get().isDirty || saveInFlight) {
          await get().saveProject();
        }
      } catch (error) {
        console.error('Failed to save before close:', error);
      }
    } else {
      const bg = get().openProjects.find((p) => p.project.id === targetId);
      if (bg && bg.isDirty && isTauriRuntime()) {
        try {
          const sanitized: Project = { ...bg.project, binder: sanitizeNodes(bg.project.binder) };
          await invoke('save_project_fast', { project: sanitized })
            .catch(() => invoke<Project>('save_project', { project: sanitized }));
        } catch (error) {
          console.error('Failed to save background project before close:', error);
        }
      }
    }

    set((s) => {
      const remaining = s.openProjects.filter((p) => p.project.id !== targetId);
      if (s.currentProject?.id !== targetId) {
        return { openProjects: remaining };
      }
      if (remaining.length > 0) {
        const nextSess = remaining[remaining.length - 1];
        const node = (nextSess.currentNodeId && findNode(nextSess.project.binder, nextSess.currentNodeId)) || firstDocument(nextSess.project.binder);
        return {
          openProjects: remaining,
          currentProject: nextSess.project,
          currentNode: node,
          openTabIds: nextSess.openTabIds.length > 0 ? nextSess.openTabIds : (node ? [node.id] : []),
          view: nextSess.view,
          dirtyVersion: nextSess.dirtyVersion,
          savedVersion: nextSess.savedVersion,
          isDirty: nextSess.isDirty,
          isSaving: false,
          sessionStartWords: nextSess.sessionStartWords,
          lastSavedAt: nextSess.lastSavedAt,
          navHistory: nextSess.navHistory,
          navHistoryIndex: nextSess.navHistoryIndex,
          splitDocId: nextSess.splitDocId,
          editorSelection: null,
          binderStructureVersion: s.binderStructureVersion + 1,
        };
      }
      return {
        openProjects: [],
        currentProject: null,
        currentNode: null,
        view: 'editor',
        sessionStartWords: 0,
        navHistory: [],
        navHistoryIndex: -1,
        editorSelection: null,
        splitDocId: null,
        openTabIds: [],
        dirtyVersion: 0,
        savedVersion: 0,
        isDirty: false,
        isSaving: false,
        lastSavedAt: null,
      };
    });
    await get().loadProjects();
  },

  closeAllOpenProjects: async () => {
    const ids = Array.from(new Set([
      ...(get().currentProject && !get().tutorialDemoMode ? [get().currentProject!.id] : []),
      ...get().openProjects.map((p) => p.project.id),
    ]));
    for (const pid of ids) {
      await get().closeOpenProject(pid);
    }
  },

  closeProject: async () => {
    await get().closeOpenProject();
  },

  createProject: async () => {
    if (!isTauriRuntime()) {
      const demo = createTutorialDemoProject(get().language);
      const count = get().openProjects.length + (get().currentProject && !get().openProjects.some((p) => p.project.id === get().currentProject?.id) ? 1 : 0);
      if (count > 0) {
        demo.id = `demo-${Date.now().toString(36)}-${count + 1}`;
        demo.title = `${demo.title} #${count + 1}`;
      }
      const first = firstDocument(demo.binder);
      const now = Date.now();
      const words = projectWordCount(demo.binder);
      set((s) => {
        const preserved = snapshotCurrentIntoOpen(s);
        const nextOpen = upsertOpenSession(preserved, makeSessionForProject(demo, first, words, now));
        const summaryEntry: ProjectSummary = {
          id: demo.id,
          title: demo.title,
          author: demo.author,
          workKind: demo.workKind,
          modified: demo.modified,
          words,
          wordGoal: demo.wordGoal,
        };
        const nextProjects = [summaryEntry, ...s.projects.filter((p) => p.id !== demo.id)];
        return {
          projects: nextProjects,
          openProjects: nextOpen,
          currentProject: demo,
          currentNode: first,
          openTabIds: first ? [first.id] : [],
          view: 'editor',
          navHistory: first ? [first.id] : [],
          navHistoryIndex: first ? 0 : -1,
          editorSelection: null,
          splitDocId: null,
          sessionStartWords: words,
          dirtyVersion: 0,
          savedVersion: 0,
          isDirty: false,
          isSaving: false,
          binderStructureVersion: s.binderStructureVersion + 1,
          lastSavedAt: now,
        };
      });
      return;
    }
    try {
      const project = await invoke<Project>('create_blank_project', { title: DEFAULT_PROJECT_TITLE });
      if (!project.id) project.id = `proj${Date.now().toString(36)}`;
      if (!project.title) project.title = DEFAULT_PROJECT_TITLE;
      const saved = await invoke<Project>('save_project', { project });
      set((s) => {
        const preserved = snapshotCurrentIntoOpen(s);
        const first = firstDocument(saved.binder);
        const now = Date.now();
        const words = projectWordCount(saved.binder);
        const nextOpen = upsertOpenSession(preserved, makeSessionForProject(saved, first, words, now));
        return {
          openProjects: nextOpen,
          currentProject: saved,
          currentNode: first,
          openTabIds: first ? [first.id] : [],
          view: 'editor',
          navHistory: first ? [first.id] : [],
          navHistoryIndex: first ? 0 : -1,
          editorSelection: null,
          splitDocId: null,
          sessionStartWords: words,
          dirtyVersion: 0,
          savedVersion: 0,
          isDirty: false,
          isSaving: false,
          binderStructureVersion: s.binderStructureVersion + 1,
          lastSavedAt: now,
        };
      });
      await get().loadProjects();
    } catch (error) {
      console.error('Failed to create project:', error);
    }
  },

  createProjectFromTemplate: async (templateId: string) => {
    try {
      let project: Project;
      const templates = await invoke<any[]>('list_project_templates');
      const template = templates.find((item) => item.id === templateId);
      if (template) {
        const localized = localizeTemplate(get().language, template);
        project = await invoke<Project>('create_project_from_template_data', { template: localized });
      } else {
        project = await invoke<Project>('create_project_from_template', { templateId });
      }
      if (!project.id) project.id = `proj${Date.now().toString(36)}`;
      if (!project.title) project.title = DEFAULT_PROJECT_TITLE;
      const saved = await invoke<Project>('save_project', { project });
      set((s) => {
        const preserved = snapshotCurrentIntoOpen(s);
        const first = firstDocument(saved.binder);
        const now = Date.now();
        const words = projectWordCount(saved.binder);
        const nextOpen = upsertOpenSession(preserved, makeSessionForProject(saved, first, words, now));
        return {
          openProjects: nextOpen,
          currentProject: saved,
          currentNode: first,
          openTabIds: first ? [first.id] : [],
          view: 'editor',
          navHistory: first ? [first.id] : [],
          navHistoryIndex: first ? 0 : -1,
          editorSelection: null,
          splitDocId: null,
          sessionStartWords: words,
          dirtyVersion: 0,
          savedVersion: 0,
          isDirty: false,
          isSaving: false,
          binderStructureVersion: s.binderStructureVersion + 1,
          lastSavedAt: now,
        };
      });
      await get().loadProjects();
    } catch (error) {
      console.error('Failed to create project from template:', error);
    }
  },

  importMarkdownVault: async () => {
    try {
      const dir = await open({ directory: true, multiple: false });
      if (!dir || typeof dir !== 'string') return;
      set({ isImporting: true });
      const project = await invoke<Project>('import_markdown_vault', { dir });
      if (!project.id) project.id = `proj${Date.now().toString(36)}`;
      project.title = normalizeProjectTitle(project.title);
      set((s) => {
        const preserved = snapshotCurrentIntoOpen(s);
        const first = firstDocument(project.binder);
        const now = Date.now();
        const words = projectWordCount(project.binder);
        const nextOpen = upsertOpenSession(preserved, makeSessionForProject(project, first, words, now));
        return {
          openProjects: nextOpen,
          currentProject: project,
          currentNode: first,
          openTabIds: first ? [first.id] : [],
          view: 'editor',
          navHistory: first ? [first.id] : [],
          navHistoryIndex: first ? 0 : -1,
          editorSelection: null,
          splitDocId: null,
          sessionStartWords: words,
          dirtyVersion: 0,
          savedVersion: 0,
          isDirty: false,
          isSaving: false,
          isImporting: false,
          binderStructureVersion: s.binderStructureVersion + 1,
          lastSavedAt: now,
        };
      });
      void get().loadProjects();
    } catch (error) {
      set({ isImporting: false });
      console.error('Failed to import markdown folder:', error);
      void showAlert(t(get().language, 'Не удалось импортировать папку Markdown: {error}', { error: trBackend(get().language, String(error)) }));
    }
  },

  importManuscriptArchive: async () => {
    try {
      const path = await open({ multiple: false, filters: [{ name: 'Archive', extensions: ['scriv', 'zip'] }] });
      if (!path || typeof path !== 'string') return;
      set({ isImporting: true });
      const project = await invoke<Project>('import_manuscript_archive', { path });
      if (!project.id) project.id = `proj${Date.now().toString(36)}`;
      project.title = normalizeProjectTitle(project.title);
      set((s) => {
        const preserved = snapshotCurrentIntoOpen(s);
        const first = firstDocument(project.binder);
        const now = Date.now();
        const words = projectWordCount(project.binder);
        const nextOpen = upsertOpenSession(preserved, makeSessionForProject(project, first, words, now));
        return {
          openProjects: nextOpen,
          currentProject: project,
          currentNode: first,
          openTabIds: first ? [first.id] : [],
          view: 'editor',
          navHistory: first ? [first.id] : [],
          navHistoryIndex: first ? 0 : -1,
          editorSelection: null,
          splitDocId: null,
          sessionStartWords: words,
          dirtyVersion: 0,
          savedVersion: 0,
          isDirty: false,
          isSaving: false,
          isImporting: false,
          binderStructureVersion: s.binderStructureVersion + 1,
          lastSavedAt: now,
        };
      });
      void get().loadProjects();
    } catch (error) {
      set({ isImporting: false });
      console.error('Failed to import manuscript archive:', error);
      void showAlert(t(get().language, 'Не удалось импортировать архив рукописи: {error}', { error: trBackend(get().language, String(error)) }));
    }
  },

  deleteProject: async (id: string) => {
    try {
      if (isTauriRuntime()) {
        await invoke('delete_project', { id });
      }
      await get().loadProjects();

      set((s) => {
        const remainingOpen = s.openProjects.filter((p) => p.project.id !== id);
        const nextProjects = s.projects.filter((p) => p.id !== id);
        if (s.currentProject?.id !== id) {
          return { projects: nextProjects, openProjects: remainingOpen };
        }
        return {
          projects: nextProjects,
          openProjects: remainingOpen,
          currentProject: null,
          currentNode: null,
          sessionStartWords: 0,
          dirtyVersion: 0,
          savedVersion: 0,
          isDirty: false,
          isSaving: false,
          lastSavedAt: null,
        };
      });
    } catch (error) {
      console.error('Failed to delete project:', error);
    }
  },
  
  selectNode: (node: Node) => {
    set((s) => {
      const nextTabs =
        node.kind === 'document'
          ? (s.openTabIds.includes(node.id)
              ? s.openTabIds
              : [...s.openTabIds, node.id].slice(-12))
          : s.openTabIds;
      const currId = s.navHistory[s.navHistoryIndex];
      if (currId === node.id) return { currentNode: node, editorSelection: null, openTabIds: nextTabs };
      const trimmed = s.navHistory.slice(0, s.navHistoryIndex + 1);
      const nextHist = [...trimmed, node.id].slice(-40);
      return {
        currentNode: node,
        editorSelection: null,
        openTabIds: nextTabs,
        navHistory: nextHist,
        navHistoryIndex: nextHist.length - 1,
      };
    });
  },

  goBackNode: () => {
    const { navHistory, navHistoryIndex, currentProject } = get();
    if (!currentProject || navHistoryIndex <= 0) return;
    const nextIdx = navHistoryIndex - 1;
    const target = findNode(currentProject.binder, navHistory[nextIdx]);
    if (target) {
      set({ currentNode: target, navHistoryIndex: nextIdx, editorSelection: null, view: 'editor' });
    }
  },

  goForwardNode: () => {
    const { navHistory, navHistoryIndex, currentProject } = get();
    if (!currentProject || navHistoryIndex >= navHistory.length - 1) return;
    const nextIdx = navHistoryIndex + 1;
    const target = findNode(currentProject.binder, navHistory[nextIdx]);
    if (target) {
      set({ currentNode: target, navHistoryIndex: nextIdx, editorSelection: null, view: 'editor' });
    }
  },

  setEditorSelection: (sel) => set({ editorSelection: sel }),

  setSplitDocId: (id) => set({ splitDocId: id }),

  insertIntoActiveDoc: (snippet: string) => {
    const { currentNode, currentProject, updateNode } = get();
    let target = currentNode && currentNode.kind === 'document' ? currentNode : null;
    if (!target && currentProject) target = firstDocument(currentProject.binder);
    if (!target || target.kind !== 'document') return;
    const sep = target.content && !target.content.endsWith('\n') && !target.content.endsWith(' ') ? ' ' : '';
    updateNode(target.id, { content: `${target.content}${sep}${snippet}` });
    set({ currentNode: findNode(get().currentProject?.binder ?? [], target.id) ?? target, view: 'editor' });
  },

  jumpTo: (nodeId: string, start: number, end: number) => {
    const { currentProject } = get();
    if (!currentProject) return;
    const node = findNode(currentProject.binder, nodeId);
    set({ pendingJump: { nodeId, start, end }, view: 'editor', currentNode: node || get().currentNode });
    appEventBus.emit('node:selected', { nodeId });
  },

  clearJump: () => set({ pendingJump: null }),
  
  updateNode: (nodeId: string, updates: Partial<Node>) => {
    set((s) => {
      if (!s.currentProject) return s;
      const updatedBinder = updateNodeTree(s.currentProject.binder, nodeId, updates);
      if (updatedBinder === s.currentProject.binder) return s;
      const updatedCurrentNode = !s.currentNode
        ? null
        : s.currentNode.id === nodeId
          ? {
              ...s.currentNode,
              ...updates,
              ...(s.currentNode.title.startsWith('\u200B') && updates.title !== undefined
                ? { title: updates.title.startsWith('\u200B') ? updates.title.slice(1) : updates.title }
                : {}),
            }
          : s.currentNode.kind === 'folder' || s.currentNode.children.length > 0
            ? (findNode(updatedBinder, s.currentNode.id) ?? s.currentNode)
            : s.currentNode;
      const isStructural = updates.title !== undefined || updates.tags !== undefined || updates.status !== undefined || updates.label !== undefined || updates.docType !== undefined || updates.children !== undefined;
      return {
        currentProject: { ...s.currentProject, binder: updatedBinder },
        currentNode: updatedCurrentNode,
        ...(isStructural ? { binderStructureVersion: s.binderStructureVersion + 1 } : {}),
        ...markDirty(s),
      };
    });
  },
  
  deleteNode: (nodeId: string) => {
    set((s) => {
      if (!s.currentProject) return s;
      const { list: nextBinder, removed } = extractNode(s.currentProject.binder, nodeId);
      if (!removed) return s;
      const cur = s.currentNode;
      const curWasDeleted = !!cur && (cur.id === nodeId || containsId(removed.children, cur.id));
      const pins = s.currentProject.pins || [];
      const nextPins = pins.filter((pid) => pid !== nodeId && !containsId(removed.children, pid));
      const nextTabs = s.openTabIds.filter((tid) => tid !== nodeId && !containsId(removed.children, tid));
      const prevCardLinks = s.currentProject.cardLinks || [];
      const nextCardLinks = prevCardLinks.filter(
        (lnk) =>
          lnk.sourceId !== nodeId &&
          lnk.targetId !== nodeId &&
          !containsId(removed.children, lnk.sourceId) &&
          !containsId(removed.children, lnk.targetId),
      );
      return {
        currentProject: {
          ...s.currentProject,
          binder: nextBinder,
          trash: [...s.currentProject.trash, removed],
          pins: nextPins,
          cardLinks: nextCardLinks,
        },
        currentNode: curWasDeleted ? firstDocument(nextBinder) : cur,
        openTabIds: nextTabs,
        binderStructureVersion: s.binderStructureVersion + 1,
        ...markDirty(s),
      };
    });
  },

  togglePin: (nodeId: string) => {
    set((s) => {
      if (!s.currentProject) return s;
      const pins = s.currentProject.pins || [];
      const nextPins = pins.includes(nodeId) ? pins.filter((id) => id !== nodeId) : [...pins, nodeId];
      return {
        currentProject: { ...s.currentProject, pins: nextPins },
        ...markDirty(s),
      };
    });
  },

  duplicateNode: (nodeId: string) => {
    set((s) => {
      if (!s.currentProject) return s;
      const cloneSubtree = (node: Node, isRootClone: boolean): Node => {
        const suffix = Math.random().toString(36).slice(2, 7);
        return {
          ...node,
          id: `node-${Date.now().toString(36)}-${suffix}`,
          title: isRootClone ? t(s.language, '{title} (копия)', { title: displayTitleStr(node.title, s.language) }) : node.title,
          tags: [...node.tags],
          comments: node.comments.map((c) => ({ ...c })),
          snapshots: node.snapshots.map((sn) => ({ ...sn })),
          children: node.children.map((ch) => cloneSubtree(ch, false)),
        };
      };
      let created: Node | null = null;
      const insertAfter = (list: Node[]): Node[] => {
        const idx = list.findIndex((n) => n.id === nodeId);
        if (idx >= 0) {
          created = cloneSubtree(list[idx], true);
          const next = [...list];
          next.splice(idx + 1, 0, created);
          return next;
        }
        let changed = false;
        const mapped = list.map((n) => {
          if (!n.children.length) return n;
          const nextChildren = insertAfter(n.children);
          if (nextChildren !== n.children) {
            changed = true;
            return { ...n, children: nextChildren };
          }
          return n;
        });
        return changed ? mapped : list;
      };
      const nextBinder = insertAfter(s.currentProject.binder);
      if (!created) return s;
      const nextCur = (created as Node).kind === 'document' ? created : s.currentNode;
      return {
        currentProject: { ...s.currentProject, binder: nextBinder },
        currentNode: nextCur,
        binderStructureVersion: s.binderStructureVersion + 1,
        ...markDirty(s),
      };
    });
  },

  importFilesToBinder: async (parentId: string | null, pathsOrFiles: string[] | File[]) => {
    const project = get().currentProject;
    if (!project || pathsOrFiles.length === 0) return 0;
    try {
      type ImportedPayload = {
        title: string;
        fileExt: string;
        mimeType: string;
        mediaKind: string;
        fileSize: number;
        content: string;
        assetPath: string;
      };
      let imported: ImportedPayload[] = [];
      if (typeof pathsOrFiles[0] === 'string') {
        imported = await invoke<ImportedPayload[]>('import_project_asset_files', {
          projectId: project.id,
          paths: pathsOrFiles as string[],
        });
      } else {
        for (const file of pathsOrFiles as File[]) {
          const ext = extractExtFromFileName(file.name);
          if (isTextCodeExtension(ext) && file.size <= 8 * 1024 * 1024) {
            const text = await file.text();
            const info = classifyExtension(ext);
            imported.push({
              title: file.name.replace(/\.[^.]+$/, '') || file.name,
              fileExt: ext,
              mimeType: file.type || info.mimeType,
              mediaKind: info.mediaKind,
              fileSize: file.size,
              content: text,
              assetPath: '',
            });
          } else {
            const buf = await file.arrayBuffer();
            const b64 = arrayBufferToBase64(buf);
            try {
              const res = await invoke<ImportedPayload>('import_project_asset_bytes', {
                projectId: project.id,
                fileName: file.name,
                base64Data: b64,
              });
              imported.push(res);
            } catch {
              const info = classifyExtension(ext);
              const mime = file.type || info.mimeType || 'application/octet-stream';
              imported.push({
                title: file.name.replace(/\.[^.]+$/, '') || file.name,
                fileExt: ext,
                mimeType: mime,
                mediaKind: info.mediaKind,
                fileSize: file.size,
                content: '',
                assetPath: `data:${mime};base64,${b64}`,
              });
            }
          }
        }
      }
      if (imported.length === 0) return 0;
      const newNodes: Node[] = imported.map((it, idx) => ({
        id: `file_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        title: it.title || 'Без названия',
        kind: 'document',
        docType: it.fileExt === 'md' || it.fileExt === 'markdown' ? 'markdown' : it.fileExt === 'fountain' ? 'screenplay' : 'prose',
        status: 'idea',
        label: 'none',
        synopsis: '',
        notes: '',
        content: it.content || '',
        tags: [],
        comments: [],
        snapshots: [],
        children: [],
        wordTarget: 0,
        include: it.mediaKind === 'text' && (it.fileExt === 'md' || it.fileExt === 'txt' || it.fileExt === 'fountain' || !it.fileExt),
        origin: '',
        fileExt: it.fileExt,
        mimeType: it.mimeType,
        mediaKind: (it.mediaKind || 'binary') as Node['mediaKind'],
        fileSize: it.fileSize,
        assetPath: it.assetPath || undefined,
      }));
      for (const node of newNodes) {
        get().addChild(parentId, node);
      }
      get().selectNode(newNodes[0]);
      return newNodes.length;
    } catch (error) {
      console.error('Failed to import files:', error);
      void showAlert(trBackend(get().language, String(error)));
      return 0;
    }
  },

  createTypedFileInBinder: async (parentId: string | null, fileName: string, initialText = '') => {
    const project = get().currentProject;
    if (!project) return null;
    const cleanName = fileName.trim();
    if (!cleanName) return null;
    try {
      type CreatedPayload = {
        title: string;
        fileExt: string;
        mimeType: string;
        mediaKind: string;
        fileSize: number;
        content: string;
        assetPath: string;
      };
      let created: CreatedPayload;
      try {
        created = await invoke<CreatedPayload>('create_project_file', {
          projectId: project.id,
          fileName: cleanName,
          initialText,
        });
      } catch (ipcErr) {
        const ext = extractExtFromFileName(cleanName);
        if (!isTextCodeExtension(ext)) throw ipcErr;
        const info = classifyExtension(ext);
        created = {
          title: ext ? cleanName.slice(0, -(ext.length + 1)) || cleanName : cleanName,
          fileExt: ext,
          mimeType: info.mimeType,
          mediaKind: info.mediaKind,
          fileSize: new TextEncoder().encode(initialText).byteLength,
          content: initialText,
          assetPath: '',
        };
      }
      const newNode: Node = {
        id: `file_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: created.title || 'Без названия',
        kind: 'document',
        docType: created.fileExt === 'md' || created.fileExt === 'markdown' ? 'markdown' : created.fileExt === 'fountain' ? 'screenplay' : 'prose',
        status: safeStatus(get().defaultStatus),
        label: 'none',
        synopsis: '',
        notes: '',
        content: created.content || '',
        tags: [],
        comments: [],
        snapshots: [],
        children: [],
        wordTarget: 0,
        include: created.mediaKind === 'text' && (created.fileExt === 'md' || created.fileExt === 'txt' || created.fileExt === 'fountain' || !created.fileExt),
        origin: '',
        fileExt: created.fileExt,
        mimeType: created.mimeType,
        mediaKind: (created.mediaKind || 'binary') as Node['mediaKind'],
        fileSize: created.fileSize,
        assetPath: created.assetPath || undefined,
      };
      get().addChild(parentId, newNode);
      get().selectNode(newNode);
      set({ view: 'editor' });
      return newNode;
    } catch (error) {
      console.error('Failed to create file:', error);
      void showAlert(trBackend(get().language, String(error)));
      return null;
    }
  },

  createArtboardInBinder: (parentId, name, opts) => {
    const project = get().currentProject;
    if (!project) return null;
    const cleanName = name.trim() || 'Новый графический холст';
    const layerId = `layer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const width = Math.max(32, Math.min(4096, Math.round(opts?.width ?? 1280)));
    const height = Math.max(32, Math.min(4096, Math.round(opts?.height ?? 720)));
    const bgMode = opts?.bgMode ?? 'white';
    const bgColor = opts?.bgColor ?? '#ffffff';
    const exportFormat = opts?.exportFormat ?? 'png';
    const exportQuality = Math.max(10, Math.min(100, Math.round(opts?.exportQuality ?? 92)));
    const initialDoc = {
      version: 1,
      width,
      height,
      bgMode,
      bgColor,
      exportFormat,
      exportQuality,
      activeLayerId: layerId,
      layers: [
        {
          id: layerId,
          name: 'Слой 1',
          visible: true,
          opacity: 1,
          blendMode: 'source-over',
          locked: false,
          x: 0,
          y: 0,
          width,
          height,
          dataUrl: '',
        },
      ],
    };
    const newNode: Node = {
      id: `art_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanName,
      kind: 'document',
      docType: 'prose',
      status: safeStatus(get().defaultStatus),
      label: 'none',
      synopsis: `${width} × ${height} px`,
      notes: '',
      content: JSON.stringify(initialDoc),
      tags: [],
      comments: [],
      snapshots: [],
      children: [],
      wordTarget: 0,
      include: false,
      origin: '',
      fileExt: '',
      mimeType: 'application/x-ketharune-artboard',
      mediaKind: 'artboard',
    };
    get().addChild(parentId, newNode);
    get().selectNode(newNode);
    set({ view: 'editor' });
    return newNode;
  },

  emptyTrash: () => {
    const cur = get().currentProject;
    if (cur && cur.trash.length > 0) {
      const collectAssets = (list: Node[]): string[] => {
        const out: string[] = [];
        for (const n of list) {
          if (n.assetPath) out.push(n.assetPath);
          if (n.children.length) out.push(...collectAssets(n.children));
        }
        return out;
      };
      const assets = collectAssets(cur.trash);
      for (const assetPath of assets) {
        void invoke('delete_project_asset', { projectId: cur.id, assetPath }).catch(() => {});
      }
    }
    set((s) => {
      if (!s.currentProject || s.currentProject.trash.length === 0) return s;
      return {
        currentProject: { ...s.currentProject, trash: [] },
        ...markDirty(s),
      };
    });
  },

  toggleScratchpad: () => set((s) => ({ scratchpadOpen: !s.scratchpadOpen })),
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  toggleSettings: () => set((s) => ({ settingsOpen: !s.settingsOpen })),
  setPlayerPinned: (pinned: boolean) => set({ playerPinned: pinned }),
  togglePlayerPinned: () => set((s) => ({ playerPinned: !s.playerPinned })),
  openDocTab: (id: string) => {
    const st = get();
    if (!st.currentProject) return;
    const target = findNode(st.currentProject.binder, id);
    if (target) {
      st.selectNode(target);
      set({ view: 'editor' });
    }
  },
  closeDocTab: (id: string) => {
    set((s) => {
      const idx = s.openTabIds.indexOf(id);
      if (idx < 0) return s;
      const nextTabs = s.openTabIds.filter((tid) => tid !== id);
      let nextNode = s.currentNode;
      if (s.currentNode?.id === id && s.currentProject) {
        const fallbackId = nextTabs[Math.min(idx, nextTabs.length - 1)];
        nextNode = fallbackId ? findNode(s.currentProject.binder, fallbackId) : firstDocument(s.currentProject.binder);
      }
      return { openTabIds: nextTabs, currentNode: nextNode };
    });
  },
  splitNodeAtOffset: (nodeId: string, offset: number, newTitle?: string) => {
    const st = get();
    if (!st.currentProject) return null;
    const orig = findNode(st.currentProject.binder, nodeId);
    if (!orig || orig.kind !== 'document') return null;
    const safeOffset = Math.max(0, Math.min(orig.content.length, offset));
    const head = orig.content.slice(0, safeOffset).trimEnd();
    const tail = orig.content.slice(safeOffset).trimStart();
    const part2: Node = {
      id: `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: (newTitle && newTitle.trim()) || `${orig.title} (2)`,
      kind: 'document',
      docType: orig.docType,
      status: orig.status,
      label: orig.label,
      synopsis: '',
      notes: '',
      content: tail,
      tags: [...orig.tags],
      comments: [],
      snapshots: [],
      children: [],
      wordTarget: orig.wordTarget,
      include: orig.include,
      origin: '',
    };
    const insertAfterInTree = (list: Node[]): Node[] => {
      const out: Node[] = [];
      for (const n of list) {
        if (n.id === nodeId) {
          out.push({ ...n, content: head });
          out.push(part2);
        } else if (n.children.length > 0) {
          out.push({ ...n, children: insertAfterInTree(n.children) });
        } else {
          out.push(n);
        }
      }
      return out;
    };
    set((s) => {
      if (!s.currentProject) return s;
      const nextBinder = insertAfterInTree(s.currentProject.binder);
      const nextTabs = s.openTabIds.includes(part2.id)
        ? s.openTabIds
        : [...s.openTabIds, part2.id].slice(-12);
      return {
        currentProject: { ...s.currentProject, binder: nextBinder },
        currentNode: part2,
        openTabIds: nextTabs,
        binderStructureVersion: s.binderStructureVersion + 1,
        ...markDirty(s),
      };
    });
    return part2;
  },
  openOrCreateDailyNote: () => {
    const st = get();
    if (!st.currentProject) return null;
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const dateKey = `${yyyy}-${mm}-${dd}`;
    const isRu = st.language === 'ru';
    const folderName = isRu ? 'Дневник' : 'Daily Notes';
    const binder = st.currentProject.binder;

    let dailyFolder = binder.find(
      (n) => n.kind === 'folder' && (n.title === 'Дневник' || n.title === 'Daily Notes'),
    );
    const existingDoc = dailyFolder?.children.find(
      (n) => n.kind === 'document' && n.title === dateKey,
    );
    if (existingDoc) {
      st.selectNode(existingDoc);
      set({ view: 'editor' });
      return existingDoc;
    }

    const template = isRu
      ? `# ${dateKey}\n\n## Цели на сегодня\n- [ ] \n\n## Журнал сцен и мыслей\n\n\n## Идеи и заметки\n> [!tip] Идея дня\n> \n\n## Итог дня\n`
      : `# ${dateKey}\n\n## Goals for today\n- [ ] \n\n## Scene log & thoughts\n\n\n## Ideas & notes\n> [!tip] Idea of the day\n> \n\n## Daily reflection\n`;

    const newDoc: Node = {
      id: `daily-${dateKey}-${Math.random().toString(36).slice(2, 5)}`,
      title: dateKey,
      kind: 'document',
      docType: 'markdown',
      status: 'draft',
      label: 'blue',
      synopsis: '',
      notes: '',
      content: template,
      tags: [isRu ? 'дневник' : 'daily'],
      comments: [],
      snapshots: [],
      children: [],
      wordTarget: st.currentProject.dailyGoal || 500,
      include: false,
      origin: '',
    };

    if (!dailyFolder) {
      dailyFolder = {
        id: `folder-daily-${Math.random().toString(36).slice(2, 6)}`,
        title: folderName,
        kind: 'folder',
        docType: 'markdown',
        status: 'plan',
        label: 'blue',
        synopsis: '',
        notes: '',
        content: '',
        tags: [],
        comments: [],
        snapshots: [],
        children: [newDoc],
        wordTarget: 0,
        include: false,
        origin: '',
      };
      set((s) => {
        if (!s.currentProject) return s;
        const nextTabs = [...s.openTabIds.filter((tid) => tid !== newDoc.id), newDoc.id].slice(-12);
        return {
          currentProject: {
            ...s.currentProject,
            binder: [...s.currentProject.binder, dailyFolder!],
          },
          currentNode: newDoc,
          openTabIds: nextTabs,
          view: 'editor',
          binderStructureVersion: s.binderStructureVersion + 1,
          ...markDirty(s),
        };
      });
    } else {
      const targetFolderId = dailyFolder.id;
      set((s) => {
        if (!s.currentProject) return s;
        const nextBinder = s.currentProject.binder.map((n) =>
          n.id === targetFolderId ? { ...n, children: [...n.children, newDoc] } : n,
        );
        const nextTabs = [...s.openTabIds.filter((tid) => tid !== newDoc.id), newDoc.id].slice(-12);
        return {
          currentProject: { ...s.currentProject, binder: nextBinder },
          currentNode: newDoc,
          openTabIds: nextTabs,
          view: 'editor',
          binderStructureVersion: s.binderStructureVersion + 1,
          ...markDirty(s),
        };
      });
    }
    return newDoc;
  },

  updateProject: (updates: Partial<Project>) => {
    set((s) => {
      if (!s.currentProject) return s;
      const next = { ...s.currentProject, ...updates };
      let nextNode = s.currentNode;
      if (s.currentNode && updates.binder) {
        nextNode = findNode(next.binder, s.currentNode.id) ?? firstDocument(next.binder);
      }
      return {
        currentProject: next,
        currentNode: nextNode,
        ...(updates.binder ? { binderStructureVersion: s.binderStructureVersion + 1 } : {}),
        ...markDirty(s),
      };
    });
  },

  addCustomLabel: (name: string, color: string) => {
    const trimmed = name.trim().slice(0, 48);
    if (!trimmed) return null;
    const proj = get().currentProject;
    if (!proj) return null;
    const created: CustomLabel = {
      id: uid('lbl'),
      name: trimmed,
      color: sanitizeHexColor(color),
    };
    set((s) => {
      if (!s.currentProject) return s;
      const existing = s.currentProject.customLabels || [];
      return {
        currentProject: {
          ...s.currentProject,
          customLabels: [...existing, created],
        },
        ...markDirty(s),
      };
    });
    return created;
  },

  updateCustomLabel: (id: string, updates: { name?: string; color?: string }) => {
    set((s) => {
      if (!s.currentProject) return s;
      const existing = s.currentProject.customLabels || [];
      const next = existing.map((lbl) => {
        if (lbl.id !== id) return lbl;
        const nextName = updates.name !== undefined ? updates.name.trim().slice(0, 48) || lbl.name : lbl.name;
        const nextColor = updates.color !== undefined ? sanitizeHexColor(updates.color, lbl.color) : lbl.color;
        return { ...lbl, name: nextName, color: nextColor };
      });
      return {
        currentProject: { ...s.currentProject, customLabels: next },
        ...markDirty(s),
      };
    });
  },

  deleteCustomLabel: (id: string) => {
    set((s) => {
      if (!s.currentProject) return s;
      const nextLabels = (s.currentProject.customLabels || []).filter((lbl) => lbl.id !== id);
      const resetTree = (nodes: Node[]): Node[] =>
        nodes.map((n) => {
          const nextCh = n.children.length > 0 ? resetTree(n.children) : n.children;
          if (n.label === id || nextCh !== n.children) {
            return { ...n, label: n.label === id ? 'none' : n.label, children: nextCh };
          }
          return n;
        });
      const nextBinder = resetTree(s.currentProject.binder);
      const nextCur =
        s.currentNode && s.currentNode.label === id
          ? { ...s.currentNode, label: 'none' as const }
          : s.currentNode;
      return {
        currentProject: {
          ...s.currentProject,
          customLabels: nextLabels,
          binder: nextBinder,
        },
        currentNode: nextCur,
        ...markDirty(s),
      };
    });
  },

  addCardLink: (sourceId: string, targetId: string, label = '', kind: CardLinkKind = 'oneToMany') => {
    if (!sourceId || !targetId || sourceId === targetId) return null;
    const proj = get().currentProject;
    if (!proj) return null;
    const existing = proj.cardLinks || [];
    const dup = existing.find((l) => l.sourceId === sourceId && l.targetId === targetId);
    if (dup) {
      if (dup.kind !== kind || (label.trim() && dup.label !== label.trim())) {
        get().updateCardLink(dup.id, { kind, ...(label.trim() ? { label: label.trim() } : {}) });
      }
      return dup;
    }
    const created: CardLink = {
      id: uid('clnk'),
      sourceId,
      targetId,
      label: label.trim().slice(0, 64),
      kind,
    };
    set((s) => {
      if (!s.currentProject) return s;
      const curLinks = s.currentProject.cardLinks || [];
      if (curLinks.some((l) => l.sourceId === sourceId && l.targetId === targetId)) return s;
      return {
        currentProject: {
          ...s.currentProject,
          cardLinks: [...curLinks, created],
        },
        ...markDirty(s),
      };
    });
    return created;
  },

  updateCardLink: (linkId: string, updates: { label?: string; kind?: CardLinkKind; sourceId?: string; targetId?: string }) => {
    set((s) => {
      if (!s.currentProject) return s;
      const curLinks = s.currentProject.cardLinks || [];
      const next = curLinks.map((l) => {
        if (l.id !== linkId) return l;
        return {
          ...l,
          ...(updates.label !== undefined ? { label: updates.label.trim().slice(0, 64) } : {}),
          ...(updates.kind !== undefined ? { kind: updates.kind } : {}),
          ...(updates.sourceId !== undefined ? { sourceId: updates.sourceId } : {}),
          ...(updates.targetId !== undefined ? { targetId: updates.targetId } : {}),
        };
      });
      return {
        currentProject: { ...s.currentProject, cardLinks: next },
        ...markDirty(s),
      };
    });
  },

  removeCardLink: (linkId: string) => {
    set((s) => {
      if (!s.currentProject) return s;
      const curLinks = s.currentProject.cardLinks || [];
      return {
        currentProject: {
          ...s.currentProject,
          cardLinks: curLinks.filter((l) => l.id !== linkId),
        },
        ...markDirty(s),
      };
    });
  },

  addChild: (parentId: string | null, node: Node) => {
    set((s) => {
      if (!s.currentProject) return s;
      let targetParentId = parentId;
      // Не вкладывать документ в документ — добавлять на корневой уровень
      if (targetParentId !== null) {
        const parent = findNode(s.currentProject.binder, targetParentId);
        if (parent && parent.kind === 'document') {
          targetParentId = null;
        }
      }
      if (targetParentId === null) {
        return {
          currentProject: { ...s.currentProject, binder: [...s.currentProject.binder, node] },
          binderStructureVersion: s.binderStructureVersion + 1,
          ...markDirty(s),
        };
      }
      const insert = (nodes: Node[]): Node[] =>
        nodes.map((n) => {
          if (n.id === targetParentId) return { ...n, children: [...n.children, node] };
          if (n.children.length) {
            const nextChildren = insert(n.children);
            return nextChildren !== n.children ? { ...n, children: nextChildren } : n;
          }
          return n;
        });
      return {
        currentProject: { ...s.currentProject, binder: insert(s.currentProject.binder) },
        binderStructureVersion: s.binderStructureVersion + 1,
        ...markDirty(s),
      };
    });
  },

  addChildren: (nodes) => {
    set((s) => {
      if (!s.currentProject || nodes.length === 0) return s;
      return {
        currentProject: { ...s.currentProject, binder: [...s.currentProject.binder, ...nodes] },
        binderStructureVersion: s.binderStructureVersion + 1,
        ...markDirty(s),
      };
    });
  },

  moveNode: (dragId: string, targetId: string, placement: 'before' | 'after' = 'after') => {
    set((s) => {
      if (!s.currentProject || dragId === targetId) return s;
      if (!findNode(s.currentProject.binder, targetId)) return s;
      if (containsId(findNode(s.currentProject.binder, dragId)?.children ?? [], targetId)) return s;
      const { list, removed } = extractNode(s.currentProject.binder, dragId);
      if (!removed) return s;
      const insertAtTarget = (nodes: Node[]): Node[] => {
        const idx = nodes.findIndex((n) => n.id === targetId);
        if (idx >= 0) {
          const copy = [...nodes];
          copy.splice(placement === 'before' ? idx : idx + 1, 0, removed as Node);
          return copy;
        }
        return nodes.map((n) => (n.children.length ? { ...n, children: insertAtTarget(n.children) } : n));
      };
      const next = insertAtTarget(list);
      if (!findNode(next, dragId)) next.push(removed as Node);
      return { currentProject: { ...s.currentProject, binder: next }, binderStructureVersion: s.binderStructureVersion + 1, ...markDirty(s) };
    });
  },

  swapSibling: (id: string, dir: -1 | 1) => {
    set((s) => {
      if (!s.currentProject) return s;
      const binder = swapInList(s.currentProject.binder, id, dir);
      if (binder === s.currentProject.binder) return s;
      return { currentProject: { ...s.currentProject, binder }, binderStructureVersion: s.binderStructureVersion + 1, ...markDirty(s) };
    });
  },

  reparent: (dragId: string, targetId: string) => {
    set((s) => {
      if (!s.currentProject || dragId === targetId) return s;
      const dragNode = findNode(s.currentProject.binder, dragId);
      const targetNode = findNode(s.currentProject.binder, targetId);
      if (!dragNode || !targetNode) return s;
      // Нельзя вложить документ в документ, папку в документ
      if (targetNode.kind === 'document') return s;
      if (containsId(dragNode.children ?? [], targetId)) return s;
      const { list, removed } = extractNode(s.currentProject.binder, dragId);
      if (!removed) return s;
      const insertInto = (nodes: Node[]): Node[] =>
        nodes.map((n) => {
          if (n.id === targetId) return { ...n, children: [...n.children, removed as Node] };
          if (n.children.length) return { ...n, children: insertInto(n.children) };
          return n;
        });
      const next = insertInto(list);
      if (!findNode(next, dragId)) next.push(removed as Node);
      return { currentProject: { ...s.currentProject, binder: next }, binderStructureVersion: s.binderStructureVersion + 1, ...markDirty(s) };
    });
  },

  moveToRoot: (dragId: string) => {
    set((s) => {
      if (!s.currentProject) return s;
      const { list, removed } = extractNode(s.currentProject.binder, dragId);
      if (!removed) return s;
      return { currentProject: { ...s.currentProject, binder: [...list, removed] }, binderStructureVersion: s.binderStructureVersion + 1, ...markDirty(s) };
    });
  },

  setTheme: (theme) => {
    set({ theme });
    document.documentElement.classList.remove('dark', 'sepia');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (theme === 'sepia') {
      document.documentElement.classList.add('sepia');
    }
    persist();
  },
  
  toggleSidebar: () => set(state => ({ sidebarVisible: !state.sidebarVisible })),
  toggleInspector: () => set(state => ({ inspectorVisible: !state.inspectorVisible })),
  toggleFocusMode: () => set(state => ({ focusMode: !state.focusMode })),
  setView: (view) => {
    if (view === 'academy' && !get().showAcademyInProject) return;
    set({ view });
  },
  toggleTypewriter: () => { set(state => ({ typewriter: !state.typewriter })); persist(); },
  
  setEditorFont: (font) => { set({ editorFont: font }); persist(); },
  setEditorFontSize: (size) => { set({ editorFontSize: size }); persist(); },

  setDesign: (design: UiDesign) => {
    set({ design });
    document.documentElement.dataset.design = design;
    persist();
  },

  setHomeBlockOrder: (order: 'templates-first' | 'projects-first') => {
    set({ homeBlockOrder: order });
    persist();
  },

  updateSettings: (updates) => {
    set((s) => {
      const next = { ...updates };
      if (next.defaultDocType) next.defaultDocType = safeDocType(next.defaultDocType);
      if (next.defaultStatus) next.defaultStatus = safeStatus(next.defaultStatus);
      if (next.language && KNOWN_DEFAULT_AI_SYSTEMS.has(s.aiSystem)) {
        next.aiSystem = defaultAiSystem(next.language);
      }
      const nextView = next.showAcademyInProject === false && s.view === 'academy' ? 'editor' : s.view;
      return { ...s, ...next, view: nextView };
    });
    persist();
  },
  resetSettings: () => {
    set((s) => ({ ...defaults, view: s.view === 'academy' ? 'editor' : s.view }));
    persist();
  },
  };
});
