import type { ViewMode } from '../types';

export interface WorkspaceSnapshot {
  id: string;
  name: string;
  builtin?: boolean;
  view: ViewMode;
  sidebarVisible: boolean;
  inspectorVisible: boolean;
  focusMode: boolean;
  splitDocId?: string | null;
  createdAt?: number;
}

export const BUILTIN_WORKSPACES: WorkspaceSnapshot[] = [
  {
    id: 'ws-writing',
    name: 'Чистое письмо',
    builtin: true,
    view: 'editor',
    sidebarVisible: true,
    inspectorVisible: false,
    focusMode: false,
    splitDocId: null,
  },
  {
    id: 'ws-research-graph',
    name: 'Исследование и Граф',
    builtin: true,
    view: 'graph',
    sidebarVisible: true,
    inspectorVisible: false,
    focusMode: false,
    splitDocId: null,
  },
  {
    id: 'ws-editing',
    name: 'Редактура и Свойства',
    builtin: true,
    view: 'editor',
    sidebarVisible: true,
    inspectorVisible: true,
    focusMode: false,
  },
  {
    id: 'ws-board',
    name: 'Структура и Карточки',
    builtin: true,
    view: 'corkboard',
    sidebarVisible: true,
    inspectorVisible: true,
    focusMode: false,
  },
];

const WS_PREFIX = 'ketharune.workspaces.v1.';

export function loadSavedWorkspaces(projectId: string | null | undefined): WorkspaceSnapshot[] {
  if (!projectId || typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(`${WS_PREFIX}${projectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (w): w is WorkspaceSnapshot =>
        Boolean(w && typeof w.id === 'string' && typeof w.name === 'string' && typeof w.view === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveCustomWorkspaces(projectId: string | null | undefined, list: WorkspaceSnapshot[]): void {
  if (!projectId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const clean = list.filter((w) => !w.builtin).slice(0, 24);
    window.localStorage.setItem(`${WS_PREFIX}${projectId}`, JSON.stringify(clean));
  } catch {
    // ignore storage quota
  }
}
