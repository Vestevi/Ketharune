import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronRight,
  Clipboard,
  ClipboardCopy,
  Command,
  Copy,
  FilePlus,
  FolderPlus,
  Home,
  Maximize2,
  Palette,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Scissors,
  Search,
  Settings,
  Sparkles,
  TextSelect,
  Undo2,
  ExternalLink,
  Link2,
  BookOpen,
} from 'lucide-react';
import {
  computeContextMenuPosition,
  computeSubmenuPosition,
  contextMenuManager,
  copyTextToClipboard,
  readTextFromClipboard,
  replaceSelectionInEditable,
  type ContextMenuActionItem,
  type ContextMenuItem,
  type ContextMenuState,
} from '../core/ContextMenuManager';
import { useStore } from '../store/useStore';
import { t } from '../i18n';
import { markDefaultTitle, safeDocType, safeStatus, uid } from '../utils/nodes';

function isEditableInput(el: HTMLElement | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return !(el as HTMLTextAreaElement).disabled;
  if (el.tagName === 'INPUT') {
    const inp = el as HTMLInputElement;
    const textTypes = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number', '']);
    return textTypes.has(inp.type) && !inp.disabled;
  }
  return false;
}

export function ContextMenuHost() {
  const [state, setState] = useState<ContextMenuState>(() => contextMenuManager.getState());
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number }>({
    left: 0,
    top: 0,
    maxHeight: 560,
  });
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [openSubId, setOpenSubId] = useState<string | null>(null);
  const [subPos, setSubPos] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const subMenuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => contextMenuManager.subscribe(setState), []);

  // Reset navigation state whenever a new menu opens
  useEffect(() => {
    setActiveIdx(-1);
    setOpenSubId(null);
    setSubPos(null);
  }, [state.version]);

  // Measure and clamp primary menu inside viewport bounds (use offsetWidth/offsetHeight so CSS scale entrance never under-measures)
  useLayoutEffect(() => {
    if (!state.open || !menuRef.current) return;
    const el = menuRef.current;
    const next = computeContextMenuPosition(
      state.x,
      state.y,
      el.offsetWidth || 236,
      el.offsetHeight || 260,
      window.innerWidth,
      window.innerHeight,
    );
    setPos(next);
  }, [state.open, state.x, state.y, state.version]);

  const hasSubPos = subPos !== null;

  // Measure & clamp open submenu cleanly using its ACTUAL untransformed DOM layout height (auto-flips left & shifts up cleanly)
  useLayoutEffect(() => {
    if (!openSubId || !menuRef.current) {
      setSubPos(null);
      return;
    }
    const triggerEl = itemRefs.current.get(openSubId);
    if (!triggerEl) return;
    const parentRect = menuRef.current.getBoundingClientRect();
    const itemRect = triggerEl.getBoundingClientRect();
    const subEl = subMenuRef.current;
    const estH = subEl && subEl.offsetHeight > 20 ? subEl.offsetHeight : 280;
    const estW = subEl && subEl.offsetWidth > 40 ? subEl.offsetWidth : 220;
    const next = computeSubmenuPosition(
      parentRect.right,
      parentRect.left,
      itemRect.top,
      estW,
      estH,
      window.innerWidth,
      window.innerHeight,
    );
    setSubPos((prev) =>
      prev && prev.left === next.left && prev.top === next.top && prev.maxHeight === next.maxHeight
        ? prev
        : { left: next.left, top: next.top, maxHeight: next.maxHeight },
    );
  }, [openSubId, pos.left, pos.top, hasSubPos]);

  const executeItem = useCallback((item: ContextMenuActionItem) => {
    if (item.disabled) return;
    if (item.submenu && item.submenu.length > 0) {
      setOpenSubId((cur) => (cur === item.id ? null : item.id));
      return;
    }
    contextMenuManager.close();
    try {
      item.onSelect?.();
    } catch {
      // keep UI resilient
    }
  }, []);

  // Global dismissal + keyboard navigation when menu is open
  useEffect(() => {
    if (!state.open) return;

    const onPointerDown = (e: MouseEvent | PointerEvent) => {
      const target = e.target as Node | null;
      if (target && (menuRef.current?.contains(target) || subMenuRef.current?.contains(target))) {
        return;
      }
      contextMenuManager.close();
    };
    const onBlur = () => contextMenuManager.close();
    const onResize = () => contextMenuManager.close();
    const onWheel = (e: WheelEvent) => {
      const target = e.target as Node | null;
      if (target && (menuRef.current?.contains(target) || subMenuRef.current?.contains(target))) {
        return;
      }
      contextMenuManager.close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (openSubId) {
          setOpenSubId(null);
        } else {
          contextMenuManager.close();
        }
        return;
      }
      const actionItems = state.items
        .map((it, idx) => ({ it, idx }))
        .filter((x): x is { it: ContextMenuActionItem; idx: number } =>
          x.it.type !== 'separator' && x.it.type !== 'header' && !x.it.disabled,
        );
      if (actionItems.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const curPos = actionItems.findIndex((x) => x.idx === activeIdx);
        const next = actionItems[(curPos + 1) % actionItems.length];
        setActiveIdx(next.idx);
        setOpenSubId(null);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const curPos = actionItems.findIndex((x) => x.idx === activeIdx);
        const next = actionItems[(curPos - 1 + actionItems.length) % actionItems.length];
        setActiveIdx(next.idx);
        setOpenSubId(null);
      } else if (e.key === 'ArrowRight') {
        const cur = state.items[activeIdx];
        if (cur && cur.type !== 'separator' && cur.type !== 'header' && cur.submenu?.length) {
          e.preventDefault();
          setOpenSubId(cur.id);
        }
      } else if (e.key === 'ArrowLeft' && openSubId) {
        e.preventDefault();
        setOpenSubId(null);
      } else if (e.key === 'Enter') {
        const cur = state.items[activeIdx];
        if (cur && cur.type !== 'separator' && cur.type !== 'header') {
          e.preventDefault();
          executeItem(cur);
        }
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    window.addEventListener('wheel', onWheel, { passive: true, capture: true });
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [state.open, state.items, activeIdx, openSubId, executeItem]);

  // Global intelligent right-click fallback resolver:
  // Any component calling `contextMenuManager.openFromEvent(e, ...)` stops propagation and calls preventDefault().
  // Everything else falls cleanly here so the native OS/WebView2 menu NEVER interrupts Ketharune's design!
  useEffect(() => {
    const onGlobalContextMenu = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target && (menuRef.current?.contains(target) || subMenuRef.current?.contains(target))) {
        e.preventDefault();
        return;
      }

      e.preventDefault();
      const st = useStore.getState();
      const lang = st.language;
      const items: ContextMenuItem[] = [];
      let title: string | undefined;

      // 1. Editable input / textarea fallback
      const editable = target?.closest('input, textarea') as HTMLElement | null;
      if (isEditableInput(editable)) {
        const isReadOnly = editable.readOnly;
        const start = editable.selectionStart ?? 0;
        const end = editable.selectionEnd ?? 0;
        const selected = editable.value.slice(start, end);
        const hasSelection = selected.length > 0;
        title = t(lang, 'Поле ввода');

        if (!isReadOnly) {
          items.push(
            {
              id: 'edit-undo',
              label: t(lang, 'Отменить'),
              icon: Undo2,
              shortcut: 'Ctrl+Z',
              onSelect: () => {
                editable.focus();
                try { document.execCommand('undo'); } catch { /* ignore */ }
              },
            },
            {
              id: 'edit-redo',
              label: t(lang, 'Повторить'),
              icon: Redo2,
              shortcut: 'Ctrl+Shift+Z',
              onSelect: () => {
                editable.focus();
                try { document.execCommand('redo'); } catch { /* ignore */ }
              },
            },
            { type: 'separator' },
            {
              id: 'edit-cut',
              label: t(lang, 'Вырезать'),
              icon: Scissors,
              shortcut: 'Ctrl+X',
              disabled: !hasSelection,
              onSelect: () => {
                void copyTextToClipboard(selected);
                replaceSelectionInEditable(editable, '');
              },
            },
          );
        }
        items.push({
          id: 'edit-copy',
          label: t(lang, 'Копировать'),
          icon: Copy,
          shortcut: 'Ctrl+C',
          disabled: !hasSelection,
          onSelect: () => { void copyTextToClipboard(selected); },
        });
        if (!isReadOnly) {
          items.push({
            id: 'edit-paste',
            label: t(lang, 'Вставить'),
            icon: Clipboard,
            shortcut: 'Ctrl+V',
            onSelect: () => {
              void readTextFromClipboard().then((clip) => {
                if (clip) replaceSelectionInEditable(editable, clip);
              });
            },
          });
        }
        items.push(
          { type: 'separator' },
          {
            id: 'edit-select-all',
            label: t(lang, 'Выделить всё'),
            icon: TextSelect,
            shortcut: 'Ctrl+A',
            disabled: editable.value.length === 0,
            onSelect: () => {
              editable.focus();
              editable.select();
            },
          },
        );
        contextMenuManager.open(e.clientX, e.clientY, items, { title });
        return;
      }

      // 2. Link element
      const linkEl = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (linkEl && linkEl.href) {
        items.push(
          {
            id: 'link-open',
            label: t(lang, 'Открыть ссылку'),
            icon: ExternalLink,
            onSelect: () => { window.open(linkEl.href, '_blank', 'noopener,noreferrer'); },
          },
          {
            id: 'link-copy',
            label: t(lang, 'Копировать ссылку'),
            icon: Link2,
            onSelect: () => { void copyTextToClipboard(linkEl.href); },
          },
          { type: 'separator' },
        );
      }

      // 3. Selected text anywhere on screen (Reader, AI, Academy, Analytics, etc.)
      const selText = window.getSelection?.()?.toString().trim() || '';
      if (selText) {
        items.push(
          {
            id: 'sel-copy',
            label: t(lang, 'Копировать выделенное'),
            icon: ClipboardCopy,
            shortcut: 'Ctrl+C',
            onSelect: () => { void copyTextToClipboard(selText); },
          },
        );
        if (st.currentProject) {
          items.push({
            id: 'sel-to-note',
            label: t(lang, 'Создать заметку из выделенного'),
            icon: FilePlus,
            onSelect: () => {
              const titleGuess = selText.split(/\r?\n/)[0].slice(0, 48).trim() || t(lang, 'Новая заметка');
              const node = {
                id: uid(),
                kind: 'document' as const,
                title: titleGuess,
                docType: safeDocType(st.defaultDocType),
                status: safeStatus(st.defaultStatus),
                synopsis: '',
                content: selText,
                tags: [],
                label: 'none' as const,
                wordTarget: 0,
                include: true,
                origin: '',
                notes: '',
                comments: [],
                snapshots: [],
                children: [],
                fileExt: 'md',
                mediaKind: 'text' as const,
              };
              st.addChild(null, node);
              st.selectNode(node);
            },
          });
        }
        items.push({ type: 'separator' });
      }

      // 4. Contextual workspace or WelcomeScreen actions
      if (st.currentProject) {
        title = st.currentProject.title || 'Ketharune';
        items.push(
          {
            id: 'ws-new-doc',
            label: t(lang, 'Новый документ'),
            icon: FilePlus,
            onSelect: () => {
              const node = {
                id: uid(),
                kind: 'document' as const,
                title: markDefaultTitle(t(lang, 'Новый документ')),
                docType: safeDocType(st.defaultDocType),
                status: safeStatus(st.defaultStatus),
                synopsis: '',
                content: '',
                tags: [],
                label: 'none' as const,
                wordTarget: 0,
                include: true,
                origin: '',
                notes: '',
                comments: [],
                snapshots: [],
                children: [],
                fileExt: 'md',
                mediaKind: 'text' as const,
              };
              st.addChild(null, node);
              st.selectNode(node);
            },
          },
          {
            id: 'ws-new-folder',
            label: t(lang, 'Новая папка'),
            icon: FolderPlus,
            onSelect: () => {
              const node = {
                id: uid(),
                kind: 'folder' as const,
                title: markDefaultTitle(t(lang, 'Новая папка')),
                docType: safeDocType(st.defaultDocType),
                status: safeStatus(st.defaultStatus),
                synopsis: '',
                content: '',
                tags: [],
                label: 'none' as const,
                wordTarget: 0,
                include: true,
                origin: '',
                notes: '',
                comments: [],
                snapshots: [],
                children: [],
              };
              st.addChild(null, node);
            },
          },
          {
            id: 'ws-new-artboard',
            label: t(lang, 'Новый графический холст'),
            icon: Palette,
            onSelect: () => {
              st.createArtboardInBinder(null, t(lang, 'Новый графический холст'), { width: 1280, height: 720, bgMode: 'white', bgColor: '#ffffff', exportFormat: 'png', exportQuality: 92 });
            },
          },
          { type: 'separator' },
          {
            id: 'ws-save',
            label: t(lang, 'Сохранить проект'),
            icon: Save,
            shortcut: 'Ctrl+S',
            onSelect: () => { void st.saveProject(); },
          },
          {
            id: 'ws-search',
            label: t(lang, 'Поиск по проекту'),
            icon: Search,
            shortcut: 'Ctrl+Shift+F',
            onSelect: () => {
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, shiftKey: true, bubbles: true }));
            },
          },
          {
            id: 'ws-cmd',
            label: t(lang, 'Палитра команд'),
            icon: Command,
            shortcut: 'Ctrl+K',
            onSelect: () => {
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true }));
            },
          },
          { type: 'separator' },
          {
            id: 'ws-sidebar',
            label: st.sidebarVisible ? t(lang, 'Скрыть боковую панель') : t(lang, 'Показать боковую панель'),
            icon: PanelLeft,
            onSelect: () => st.toggleSidebar(),
          },
          {
            id: 'ws-inspector',
            label: st.inspectorVisible ? t(lang, 'Скрыть инспектор') : t(lang, 'Показать инспектор'),
            icon: PanelRight,
            onSelect: () => st.toggleInspector(),
          },
          {
            id: 'ws-focus',
            label: st.focusMode ? t(lang, 'Выйти из режима фокуса') : t(lang, 'Режим фокуса'),
            icon: Maximize2,
            shortcut: 'F11',
            onSelect: () => st.toggleFocusMode(),
          },
          {
            id: 'ws-crystal',
            label: 'Crystal Glass',
            icon: Sparkles,
            checked: st.crystalGlass,
            onSelect: () => st.updateSettings({ crystalGlass: !st.crystalGlass }),
          },
          { type: 'separator' },
          {
            id: 'ws-settings',
            label: t(lang, 'Настройки'),
            icon: Settings,
            shortcut: 'Ctrl+,',
            onSelect: () => st.openSettings(),
          },
          {
            id: 'ws-home',
            label: t(lang, 'Главное меню'),
            icon: Home,
            onSelect: () => st.hideToMainMenu(),
          },
        );
      } else {
        title = 'Ketharune';
        items.push(
          {
            id: 'home-new-project',
            label: t(lang, 'Новый проект'),
            icon: FilePlus,
            onSelect: () => { void st.createProject(); },
          },
          {
            id: 'home-academy',
            label: t(lang, 'Академия письма'),
            icon: BookOpen,
            onSelect: () => st.openStandaloneAcademy(),
          },
          { type: 'separator' },
          {
            id: 'home-crystal',
            label: 'Crystal Glass',
            icon: Sparkles,
            checked: st.crystalGlass,
            onSelect: () => st.updateSettings({ crystalGlass: !st.crystalGlass }),
          },
          {
            id: 'home-settings',
            label: t(lang, 'Настройки'),
            icon: Settings,
            shortcut: 'Ctrl+,',
            onSelect: () => st.openSettings(),
          },
        );
      }

      contextMenuManager.open(e.clientX, e.clientY, items, { title });
    };

    window.addEventListener('contextmenu', onGlobalContextMenu, false);
    return () => window.removeEventListener('contextmenu', onGlobalContextMenu, false);
  }, []);

  if (!state.open || state.items.length === 0) return null;

  const activeSubParent = openSubId
    ? (state.items.find(
        (it): it is ContextMenuActionItem =>
          it.type !== 'separator' && it.type !== 'header' && it.id === openSubId && Boolean(it.submenu?.length),
      ) ?? null)
    : null;

  const renderItemRow = (item: ContextMenuItem, idx: number, isSub = false) => {
    if (item.type === 'separator') {
      return (
        <div
          key={item.id || `sep-${idx}`}
          role="separator"
          className="my-1 mx-2 h-px bg-border-light/80 dark:bg-white/10"
        />
      );
    }
    if (item.type === 'header') {
      return (
        <div
          key={item.id || `hdr-${idx}`}
          className="px-2.5 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-tertiary dark:text-dark-text-secondary/75 select-none"
        >
          {item.label}
        </div>
      );
    }

    const Icon = item.icon;
    const hasSub = Boolean(item.submenu && item.submenu.length > 0);
    const isHighlighted = !isSub && (activeIdx === idx || openSubId === item.id);

    return (
      <button
        key={item.id}
        ref={(el) => {
          if (!isSub) {
            if (el) itemRefs.current.set(item.id, el);
            else itemRefs.current.delete(item.id);
          }
        }}
        type="button"
        role="menuitem"
        disabled={item.disabled}
        onMouseEnter={() => {
          if (!isSub) {
            setActiveIdx(idx);
            setOpenSubId(hasSub && !item.disabled ? item.id : null);
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          executeItem(item);
        }}
        className={`keth-context-item w-full flex items-center gap-2.5 px-2.5 py-1.5 text-left text-[12.5px] leading-tight rounded-lg transition-colors select-none ${
          item.disabled
            ? 'opacity-40 cursor-not-allowed'
            : item.danger
              ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/12 focus:bg-rose-500/12'
              : isHighlighted
                ? 'bg-accent/14 text-accent dark:text-amber-300'
                : 'text-ink dark:text-dark-text hover:bg-accent/12 hover:text-accent dark:hover:text-amber-300'
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {item.colorDot ? (
            <span
              className="w-2.5 h-2.5 rounded-full ring-1 ring-black/20 dark:ring-white/25"
              style={{ backgroundColor: item.colorDot }}
            />
          ) : item.checked !== undefined ? (
            item.checked ? (
              <Check className="w-3.5 h-3.5 text-accent" />
            ) : Icon ? (
              <Icon className="w-3.5 h-3.5 opacity-60" />
            ) : null
          ) : Icon ? (
            <Icon className="w-3.5 h-3.5 opacity-80" />
          ) : null}
        </span>

        <span className="flex-1 truncate font-medium">{item.label}</span>

        {item.shortcut && !hasSub && (
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/8 text-ink-tertiary dark:text-dark-text-secondary shrink-0">
            {item.shortcut}
          </kbd>
        )}
        {hasSub && <ChevronRight className="w-3.5 h-3.5 opacity-65 shrink-0" />}
      </button>
    );
  };

  return createPortal(
    <>
      <div
        ref={menuRef}
        role="menu"
        data-keth-context-menu="true"
        onContextMenu={(e) => e.preventDefault()}
        style={{
          left: pos.left,
          top: pos.top,
          maxHeight: pos.maxHeight,
        }}
        className="keth-context-menu keth-popover fixed z-[10090] min-w-[224px] max-w-[300px] overflow-y-auto custom-scrollbar p-1.5 rounded-xl border border-border-light dark:border-dark-border bg-paper dark:bg-dark-surface backdrop-blur-xl shadow-[0_18px_48px_-12px_rgba(0,0,0,0.48)]"
      >
        {(state.title || state.subtitle) && (
          <div className="px-2.5 pt-1 pb-1.5 mb-1 border-b border-border-light/70 dark:border-white/10">
            {state.title && (
              <div className="text-[11px] font-semibold text-ink dark:text-dark-text truncate">
                {state.title}
              </div>
            )}
            {state.subtitle && (
              <div className="text-[10px] text-ink-tertiary dark:text-dark-text-secondary truncate">
                {state.subtitle}
              </div>
            )}
          </div>
        )}
        {state.items.map((item, idx) => renderItemRow(item, idx, false))}
      </div>

      {activeSubParent?.submenu && (
        <div
          ref={subMenuRef}
          role="menu"
          data-keth-context-submenu="true"
          onContextMenu={(e) => e.preventDefault()}
          style={{
            left: subPos ? subPos.left : -9999,
            top: subPos ? subPos.top : -9999,
            maxHeight: subPos ? subPos.maxHeight : 480,
            visibility: subPos ? 'visible' : 'hidden',
          }}
          className="keth-context-menu keth-popover fixed z-[10091] min-w-[204px] max-w-[270px] overflow-y-auto custom-scrollbar p-1.5 rounded-xl border border-border-light dark:border-dark-border bg-paper dark:bg-dark-surface backdrop-blur-xl shadow-[0_18px_48px_-12px_rgba(0,0,0,0.52)]"
        >
          {activeSubParent.submenu.map((subItem, sIdx) => renderItemRow(subItem, sIdx, true))}
        </div>
      )}
    </>,
    document.body,
  );
}
