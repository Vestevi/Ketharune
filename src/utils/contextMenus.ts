import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Columns,
  Copy,
  Download,
  Edit3,
  FilePlus,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Link2,
  Palette,
  Pin,
  PinOff,
  Tag,
  Trash2,
} from 'lucide-react';
import type { Label, Node, Status } from '../types';
import type { Language } from '../i18n';
import { t } from '../i18n';
import { statusLabel } from './labels';
import { displayTitle } from './nodes';
import { copyTextToClipboard, type ContextMenuItem } from '../core/ContextMenuManager';
import { useStore } from '../store/useStore';
import { getAllProjectLabels } from './customLabels';

export const STATUS_OPTIONS: Array<{ id: Status; color: string }> = [
  { id: 'idea', color: '#9ca3af' },
  { id: 'plan', color: '#3b82f6' },
  { id: 'draft', color: '#f59e0b' },
  { id: 'revision', color: '#a855f7' },
  { id: 'done', color: '#22c55e' },
];

export const LABEL_OPTIONS: Array<{ id: Label; label: string; color: string }> = [
  { id: 'none', label: 'Без метки', color: '#71717a' },
  { id: 'red', label: 'Красный', color: '#ef4444' },
  { id: 'orange', label: 'Оранжевый', color: '#f97316' },
  { id: 'gold', label: 'Золотой', color: '#eab308' },
  { id: 'green', label: 'Зелёный', color: '#22c55e' },
  { id: 'blue', label: 'Синий', color: '#3b82f6' },
  { id: 'violet', label: 'Фиолетовый', color: '#a855f7' },
];

export function buildStatusSubmenu(
  lang: Language,
  currentStatus: Status,
  onChange: (status: Status) => void,
): ContextMenuItem[] {
  return STATUS_OPTIONS.map((s) => ({
    id: `status-${s.id}`,
    label: statusLabel(lang, s.id),
    colorDot: s.color,
    checked: currentStatus === s.id,
    onSelect: () => onChange(s.id),
  }));
}

export function buildLabelSubmenu(
  lang: Language,
  currentLabel: Label,
  onChange: (label: Label) => void,
): ContextMenuItem[] {
  const customLabels = useStore.getState().currentProject?.customLabels;
  const all = getAllProjectLabels(customLabels, lang, true);
  return all.map((l) => ({
    id: `label-${l.id}`,
    label: l.id === 'none' ? t(lang, 'Без метки') : l.name,
    colorDot: l.color,
    checked: currentLabel === l.id,
    onSelect: () => onChange(l.id),
  }));
}

export interface NodeContextMenuCallbacks {
  onRename?: (node: Node) => void;
  onExport?: (node: Node) => void;
  onCreateDocInside?: (parentId: string) => void;
  onCreateFolderInside?: (parentId: string) => void;
  onCreateArtboardInside?: (parentId: string) => void;
  onCreateCanvasInside?: (parentId: string) => void;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
  showMoveUpDown?: boolean;
}

/**
 * Builds a comprehensive, context-accurate right-click menu for any Ketharune Binder/Card/Outline/Database node.
 */
export function buildNodeContextMenu(
  node: Node,
  lang: Language,
  cbs: NodeContextMenuCallbacks = {},
): ContextMenuItem[] {
  const st = useStore.getState();
  const isPinned = (st.currentProject?.pins ?? []).includes(node.id);
  const title = displayTitle(node, lang);
  const isFolder = node.kind === 'folder';
  const items: ContextMenuItem[] = [];

  if (!isFolder) {
    items.push(
      {
        id: 'node-open',
        label: t(lang, 'Открыть в редакторе'),
        icon: FolderOpen,
        onSelect: () => {
          st.selectNode(node);
          st.setView('editor');
        },
      },
      {
        id: 'node-open-split',
        label: t(lang, 'Открыть рядом (сплит)'),
        icon: Columns,
        onSelect: () => {
          st.setSplitDocId(node.id);
          st.setView('editor');
        },
      },
    );
  } else {
    items.push(
      {
        id: 'folder-new-doc',
        label: t(lang, 'Новый документ внутри'),
        icon: FilePlus,
        onSelect: () => cbs.onCreateDocInside?.(node.id),
      },
      {
        id: 'folder-new-folder',
        label: t(lang, 'Новая папка внутри'),
        icon: FolderPlus,
        onSelect: () => cbs.onCreateFolderInside?.(node.id),
      },
      {
        id: 'folder-new-artboard',
        label: t(lang, 'Новый графический холст'),
        icon: Palette,
        onSelect: () => cbs.onCreateArtboardInside?.(node.id),
      },
      {
        id: 'folder-new-canvas',
        label: t(lang, 'Новый бесконечный холст'),
        icon: LayoutGrid,
        onSelect: () => cbs.onCreateCanvasInside?.(node.id),
      },
    );
  }

  items.push({ type: 'separator' });

  if (cbs.onRename) {
    items.push({
      id: 'node-rename',
      label: t(lang, 'Переименовать'),
      icon: Edit3,
      shortcut: 'F2',
      onSelect: () => cbs.onRename?.(node),
    });
  }

  items.push(
    {
      id: 'node-duplicate',
      label: t(lang, 'Дублировать'),
      icon: Copy,
      onSelect: () => st.duplicateNode(node.id),
    },
    {
      id: 'node-pin',
      label: isPinned ? t(lang, 'Открепить') : t(lang, 'Закрепить в избранном'),
      icon: isPinned ? PinOff : Pin,
      onSelect: () => st.togglePin(node.id),
    },
    { type: 'separator' },
    {
      id: 'node-status-sub',
      label: t(lang, 'Статус'),
      icon: CheckCircle2,
      submenu: buildStatusSubmenu(lang, node.status, (status) => st.updateNode(node.id, { status })),
    },
    {
      id: 'node-label-sub',
      label: t(lang, 'Метка цвета'),
      icon: Tag,
      submenu: buildLabelSubmenu(lang, node.label, (label) => st.updateNode(node.id, { label })),
    },
  );

  if (!isFolder) {
    items.push({
      id: 'node-include',
      label: t(lang, 'Включать при экспорте'),
      checked: node.include,
      onSelect: () => st.updateNode(node.id, { include: !node.include }),
    });
  }

  if (cbs.showMoveUpDown !== false) {
    items.push(
      { type: 'separator' },
      {
        id: 'node-move-up',
        label: t(lang, 'Переместить выше'),
        icon: ArrowUp,
        onSelect: () => st.swapSibling(node.id, -1),
      },
      {
        id: 'node-move-down',
        label: t(lang, 'Переместить ниже'),
        icon: ArrowDown,
        onSelect: () => st.swapSibling(node.id, 1),
      },
    );
  }

  items.push(
    { type: 'separator' },
    {
      id: 'node-copy-wikilink',
      label: t(lang, 'Копировать [[ссылку]]'),
      icon: Link2,
      onSelect: () => { void copyTextToClipboard(`[[${title}]]`); },
    },
    {
      id: 'node-copy-title',
      label: t(lang, 'Копировать название'),
      icon: Copy,
      onSelect: () => { void copyTextToClipboard(title); },
    },
  );

  if (cbs.onExport && !isFolder) {
    items.push({
      id: 'node-export',
      label: t(lang, 'Экспортировать документ'),
      icon: Download,
      onSelect: () => cbs.onExport?.(node),
    });
  }

  if (isFolder && (cbs.onExpandAll || cbs.onCollapseAll)) {
    items.push({ type: 'separator' });
    if (cbs.onExpandAll) {
      items.push({
        id: 'folder-expand-all',
        label: t(lang, 'Развернуть все папки'),
        onSelect: cbs.onExpandAll,
      });
    }
    if (cbs.onCollapseAll) {
      items.push({
        id: 'folder-collapse-all',
        label: t(lang, 'Свернуть все папки'),
        onSelect: cbs.onCollapseAll,
      });
    }
  }

  items.push(
    { type: 'separator' },
    {
      id: 'node-delete',
      label: t(lang, 'Удалить в корзину'),
      icon: Trash2,
      danger: true,
      onSelect: () => st.deleteNode(node.id),
    },
  );

  return items;
}
