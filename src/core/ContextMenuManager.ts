import type { ComponentType } from 'react';

export interface ContextMenuActionItem {
  type?: 'item';
  id: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  colorDot?: string;
  onSelect?: () => void;
  submenu?: ContextMenuItem[];
}

export interface ContextMenuSeparator {
  type: 'separator';
  id?: string;
}

export interface ContextMenuHeader {
  type: 'header';
  id?: string;
  label: string;
}

export type ContextMenuItem =
  | ContextMenuActionItem
  | ContextMenuSeparator
  | ContextMenuHeader;

export interface ContextMenuState {
  open: boolean;
  x: number;
  y: number;
  title?: string;
  subtitle?: string;
  items: ContextMenuItem[];
  version: number;
}

export interface MenuRectPosition {
  left: number;
  top: number;
  maxHeight: number;
}

export interface SubmenuRectPosition {
  left: number;
  top: number;
  maxHeight: number;
  flippedX: boolean;
}

const EDGE_MARGIN = 10;

/**
 * Pure viewport-clamping geometry for the primary context menu so it NEVER clips outside any screen edge.
 */
export function computeContextMenuPosition(
  anchorX: number,
  anchorY: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = EDGE_MARGIN,
): MenuRectPosition {
  const safeW = Math.max(120, viewportWidth);
  const safeH = Math.max(120, viewportHeight);
  const maxHeight = Math.max(140, safeH - margin * 2);
  const clampedH = Math.min(menuHeight, maxHeight);

  let left = anchorX;
  if (left + menuWidth > safeW - margin) {
    left = anchorX - menuWidth;
  }
  left = Math.max(margin, Math.min(left, safeW - menuWidth - margin));

  let top = anchorY;
  if (top + clampedH > safeH - margin) {
    top = anchorY - clampedH;
  }
  top = Math.max(margin, Math.min(top, safeH - clampedH - margin));

  return {
    left: Math.round(left),
    top: Math.round(top),
    maxHeight: Math.round(maxHeight),
  };
}

/**
 * Pure positioning helper for nested submenus: opens to the right of parent item, or flips left if near right edge.
 */
export function computeSubmenuPosition(
  parentRight: number,
  parentLeft: number,
  itemTop: number,
  subWidth: number,
  subHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = EDGE_MARGIN,
): SubmenuRectPosition {
  const maxHeight = Math.max(120, viewportHeight - margin * 2);
  const clampedH = Math.min(subHeight, maxHeight);

  let flippedX = false;
  let left = parentRight - 4;
  if (left + subWidth > viewportWidth - margin) {
    const candidateLeft = parentLeft - subWidth + 4;
    if (candidateLeft >= margin) {
      left = candidateLeft;
      flippedX = true;
    } else {
      left = Math.max(margin, viewportWidth - subWidth - margin);
    }
  }

  let top = itemTop - 4;
  if (top + clampedH > viewportHeight - margin) {
    top = Math.max(margin, viewportHeight - clampedH - margin);
  }
  top = Math.max(margin, top);

  return {
    left: Math.round(left),
    top: Math.round(top),
    maxHeight: Math.round(maxHeight),
    flippedX,
  };
}

/**
 * Removes redundant leading/trailing/consecutive separators and empty headers.
 */
export function sanitizeContextMenuItems(raw: ContextMenuItem[]): ContextMenuItem[] {
  const out: ContextMenuItem[] = [];
  for (const item of raw) {
    if (item.type === 'separator') {
      const prev = out[out.length - 1];
      if (!prev || prev.type === 'separator' || prev.type === 'header') continue;
      out.push(item);
      continue;
    }
    if (item.type === 'header') {
      if (!item.label.trim()) continue;
      out.push(item);
      continue;
    }
    if (item.submenu) {
      const sub = sanitizeContextMenuItems(item.submenu);
      if (sub.length === 0) continue;
      out.push({ ...item, submenu: sub });
      continue;
    }
    out.push(item);
  }
  while (out.length > 0 && (out[out.length - 1].type === 'separator' || out[out.length - 1].type === 'header')) {
    out.pop();
  }
  return out;
}

type Listener = (state: ContextMenuState) => void;

/**
 * Centralized OOP manager for Ketharune's app-wide themed right-click context menus.
 */
export class ContextMenuManager {
  private state: ContextMenuState = {
    open: false,
    x: 0,
    y: 0,
    items: [],
    version: 0,
  };

  private readonly listeners = new Set<Listener>();

  getState(): ContextMenuState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  open(
    x: number,
    y: number,
    items: ContextMenuItem[],
    meta?: { title?: string; subtitle?: string },
  ): void {
    const clean = sanitizeContextMenuItems(items);
    if (clean.length === 0) {
      this.close();
      return;
    }
    this.state = {
      open: true,
      x,
      y,
      title: meta?.title,
      subtitle: meta?.subtitle,
      items: clean,
      version: this.state.version + 1,
    };
    this.emit();
  }

  /**
   * Convenience wrapper for React/DOM `onContextMenu` handlers:
   * prevents native browser menu, stops propagation, and opens the themed menu at pointer coordinates.
   */
  openFromEvent(
    e: { preventDefault: () => void; stopPropagation: () => void; clientX: number; clientY: number },
    items: ContextMenuItem[],
    meta?: { title?: string; subtitle?: string },
  ): void {
    e.preventDefault();
    e.stopPropagation();
    this.open(e.clientX, e.clientY, items, meta);
  }

  close(): void {
    if (!this.state.open) return;
    this.state = {
      ...this.state,
      open: false,
      items: [],
      version: this.state.version + 1,
    };
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}

export const contextMenuManager = new ContextMenuManager();

/**
 * Helper to copy text cleanly to clipboard (Clipboard API with textarea fallback for sandboxed WebViews).
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export async function readTextFromClipboard(): Promise<string> {
  try {
    if (navigator.clipboard?.readText) {
      return await navigator.clipboard.readText();
    }
  } catch {
    // ignore permission errors
  }
  return '';
}

/**
 * Replaces the active selection inside an HTMLInputElement / HTMLTextAreaElement while firing native
 * React-compatible input events so controlled state and browser Undo history remain synchronized.
 */
export function replaceSelectionInEditable(
  el: HTMLInputElement | HTMLTextAreaElement,
  replacement: string,
): void {
  el.focus();
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  try {
    if (typeof document.execCommand === 'function') {
      el.setSelectionRange(start, end);
      if (document.execCommand('insertText', false, replacement)) {
        return;
      }
    }
  } catch {
    // fall back to native setter below
  }
  const proto = el instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : HTMLInputElement.prototype;
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  const nextVal = el.value.slice(0, start) + replacement + el.value.slice(end);
  if (desc?.set) {
    desc.set.call(el, nextVal);
  } else {
    el.value = nextVal;
  }
  const caret = start + replacement.length;
  el.setSelectionRange(caret, caret);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
