// Core types matching Rust backend

export type WorkKind =
  | 'novel' | 'novella' | 'shortStory' | 'miniature' | 'drabble' | 'flash'
  | 'essay' | 'poem' | 'prosePoem' | 'graphicNovel' | 'comic'
  | 'stagePlay' | 'screenplay' | 'series' | 'gameScript' | 'visualNovel'
  | 'nonfiction' | 'biography' | 'memoir' | 'travel'
  | 'podcast' | 'longread' | 'newsletter' | 'other';

export type NodeKind = 'folder' | 'document';

export type ViewMode =
  | 'editor'
  | 'corkboard'
  | 'outline'
  | 'timeline'
  | 'research'
  | 'mindmap'
  | 'graph'
  | 'analytics'
  | 'ai'
  | 'database'
  | 'academy';

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  system: string;
}

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LocalStatus {
  running: boolean;
  models: string[];
}

export type AiConnectionStatus =
  | 'idle'
  | 'checking'
  | 'connected'
  | 'ollama_no_models'
  | 'model_missing'
  | 'auth_error'
  | 'not_configured'
  | 'unreachable'
  | 'error';

export interface AiConnectionCheck {
  ok: boolean;
  status: AiConnectionStatus;
  provider: 'ollama' | 'local' | 'cloud' | string;
  model: string;
  latencyMs: number;
  models: string[];
  detail: string;
}

export type DocType =
  | 'prose' | 'poem' | 'prosePoem' | 'screenplay' | 'stage'
  | 'comic' | 'game' | 'podcast' | 'essay' | 'letter' | 'markdown';

export type Status = 'idea' | 'plan' | 'draft' | 'revision' | 'done';

export type BuiltinLabel = 'none' | 'red' | 'orange' | 'gold' | 'green' | 'blue' | 'violet';
export type Label = BuiltinLabel | (string & {});

export interface CustomLabel {
  id: string;
  name: string;
  color: string;
}

export type CardLinkKind = 'oneToOne' | 'oneToMany' | 'manyToOne' | 'manyToMany';

export interface CardLink {
  id: string;
  sourceId: string;
  targetId: string;
  label?: string;
  kind?: CardLinkKind;
}

export type CiteStyle = 'authorYear' | 'numeric';

export interface MarginNote {
  id: string;
  quote: string;
  body: string;
  resolved: boolean;
}

export interface Snapshot {
  id: string;
  label: string;
  content: string;
  created: string;
}

export type MediaKind = 'text' | 'code' | 'image' | 'artboard' | 'audio' | 'video' | 'pdf' | 'binary';

export interface Node {
  id: string;
  title: string;
  kind: NodeKind;
  docType: DocType;
  status: Status;
  label: Label;
  synopsis: string;
  notes: string;
  content: string;
  tags: string[];
  comments: MarginNote[];
  snapshots: Snapshot[];
  children: Node[];
  wordTarget: number;
  include: boolean;
  origin: string;
  fileExt?: string;
  mimeType?: string;
  assetPath?: string;
  fileSize?: number;
  mediaKind?: MediaKind;
}

export interface Character {
  id: string;
  name: string;
  role: string;
  pronouns: string;
  goal: string;
  need: string;
  flaw: string;
  fear: string;
  arc: string;
  appearance: string;
  voice: string;
  backstory: string;
  relations: string;
  notes: string;
  color: string;
}

export interface Place {
  id: string;
  name: string;
  atmosphere: string;
  purpose: string;
  description: string;
  notes: string;
}

export interface Artifact {
  id: string;
  name: string;
  kind: string;
  significance: string;
  description: string;
}

export interface Source {
  id: string;
  citekey: string;
  kind: string;
  authors: string;
  year: string;
  title: string;
  container: string;
  publisher: string;
  place: string;
  url: string;
  accessed: string;
  abstractText: string;
  excerpt: string;
  tags: string[];
}

export interface Beat {
  id: string;
  title: string;
  summary: string;
  act: number;
  storyDate: string;
  linkedId: string;
}

export interface Plotline {
  id: string;
  title: string;
  color: string;
  beats: Beat[];
}

export interface MindNode {
  id: string;
  parentId: string;
  text: string;
  x: number;
  y: number;
  color: string;
  docId?: string;
}

export interface GraphPoint {
  x: number;
  y: number;
  z?: number;
}

export interface Project {
  id: string;
  title: string;
  author: string;
  subtitle: string;
  workKind: WorkKind;
  premise: string;
  conflict: string;
  theme: string;
  epigraph: string;
  structure: string;
  sceneBreak: string;
  citeStyle: CiteStyle;
  wordGoal: number;
  dailyGoal: number;
  binder: Node[];
  trash: Node[];
  pins: string[];
  characters: Character[];
  places: Place[];
  artifacts: Artifact[];
  sources: Source[];
  plotlines: Plotline[];
  mind: MindNode[];
  scratch: string;
  aiCustomContext?: string;
  aiStrictRules?: string;
  graphPositions?: Record<string, GraphPoint>;
  graphLinkMode?: 'full' | 'vault';
  customLabels?: CustomLabel[];
  cardLinks?: CardLink[];
  created: string;
  modified: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  author: string;
  workKind: WorkKind;
  modified: string;
  words: number;
  wordGoal: number;
}

export interface StyleIssue {
  start: number;
  end: number;
  severity: 'grammar' | 'style' | 'note';
  rule: string;
  message: string;
  suggestion: string;
}

export interface WordStat {
  word: string;
  count: number;
}

export interface StyleReport {
  score: number;
  grade: string;
  rhythm: string;
  words: number;
  chars: number;
  sentences: number;
  avgSentence: number;
  avgWord: number;
  stopRatio: number;
  readingMinutes: number;
  language: string;
  issues: StyleIssue[];
  repeats: WordStat[];
}

export interface ReadabilityMetrics {
  fleschReadingEase: number;
  fleschKincaidGrade: number;
  gunningFog: number;
  smogIndex: number;
  colemanLiau: number;
  automatedReadability: number;
  daleChall: number;
  linsearWrite: number;
  interpretation: string;
}

export interface FocusSession {
  id: string;
  projectId?: string;
  started: string;
  ended: string | null;
  wordsStart: number;
  wordsEnd: number;
  documentId: string;
  goalType: 'time' | 'words' | 'pomodoro' | 'Time' | 'Words' | 'Pomodoro';
  goalValue: number;
  distractions: number;
}

export interface WritingStreak {
  currentDays: number;
  longestDays: number;
  lastWriteDate: string;
  totalSessions: number;
}
