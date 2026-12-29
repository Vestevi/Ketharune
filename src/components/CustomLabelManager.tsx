import { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Plus, Tag, Trash2, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { t } from '../i18n';
import { CUSTOM_LABEL_PALETTE, sanitizeHexColor } from '../utils/customLabels';
import type { CustomLabel } from '../types';

interface CustomLabelManagerProps {
  /** Called right after a new custom label is created (e.g. auto-select it in filter or assign to node) */
  onCreated?: (label: CustomLabel) => void;
  /** Compact button style (icon + "+") vs labeled pill ("+ Метка") */
  compact?: boolean;
  /** Alignment of dropdown popover */
  align?: 'left' | 'right';
}

export function CustomLabelManager({ onCreated, compact = false, align = 'left' }: CustomLabelManagerProps) {
  const customLabels = useStore((s) => s.currentProject?.customLabels ?? []);
  const addCustomLabel = useStore((s) => s.addCustomLabel);
  const updateCustomLabel = useStore((s) => s.updateCustomLabel);
  const deleteCustomLabel = useStore((s) => s.deleteCustomLabel);
  const lang = useStore((s) => s.language);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(CUSTOM_LABEL_PALETTE[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#ec4899');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setEditingId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setEditingId(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleCreate = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const created = addCustomLabel(trimmed, color);
    if (created) {
      setName('');
      const nextColorIdx = (customLabels.length + 1) % CUSTOM_LABEL_PALETTE.length;
      setColor(CUSTOM_LABEL_PALETTE[nextColorIdx]);
      onCreated?.(created);
    }
  };

  const startEdit = (lbl: CustomLabel) => {
    setEditingId(lbl.id);
    setEditName(lbl.name);
    setEditColor(sanitizeHexColor(lbl.color));
  };

  const commitEdit = () => {
    if (!editingId) return;
    if (editName.trim()) {
      updateCustomLabel(editingId, { name: editName.trim(), color: editColor });
    }
    setEditingId(null);
  };

  return (
    <div ref={rootRef} className="relative inline-flex" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={t(lang, 'Создать или настроить свои метки')}
        className={
          compact
            ? 'w-8 h-8 rounded-lg border border-dashed border-border-light dark:border-dark-border hover:border-accent text-ink-secondary hover:text-accent dark:hover:text-dark-accent flex items-center justify-center transition-colors'
            : 'px-2 py-1 rounded-md border border-border-light dark:border-dark-border hover:border-accent/60 bg-paper dark:bg-dark-bg text-xs text-ink-secondary hover:text-ink dark:hover:text-dark-text flex items-center gap-1 transition-colors'
        }
      >
        <Plus className="w-3.5 h-3.5" />
        {!compact && <span>{t(lang, 'Своя метка')}</span>}
      </button>

      {open && (
        <div
          className={`keth-popover absolute top-full mt-1.5 z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface shadow-2xl p-3 space-y-3 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Tag className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'Свои метки проекта')}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setEditingId(null);
              }}
              className="p-0.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Create form */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <label
                className="w-7 h-7 rounded-lg shrink-0 border border-border-light dark:border-dark-border cursor-pointer overflow-hidden flex items-center justify-center"
                style={{ backgroundColor: color }}
                title={t(lang, 'Выбрать произвольный цвет')}
              >
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
              </label>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreate();
                  }
                }}
                placeholder={t(lang, 'Название метки...')}
                className="input text-xs py-1 flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleCreate}
                disabled={!name.trim()}
                className="px-2.5 py-1 rounded-md text-xs font-medium bg-accent text-white dark:bg-dark-accent dark:text-dark-bg disabled:opacity-40 shrink-0"
              >
                {t(lang, 'Создать')}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_LABEL_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  className={`w-5 h-5 rounded-full transition-transform ${
                    color.toLowerCase() === hex.toLowerCase()
                      ? 'scale-110 ring-2 ring-offset-1 ring-accent dark:ring-dark-accent'
                      : 'opacity-80 hover:opacity-100 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
            </div>
          </div>

          {/* Existing custom labels */}
          <div className="border-t border-border-light/70 dark:border-dark-border/70 pt-2 space-y-1 max-h-44 overflow-y-auto custom-scrollbar">
            {customLabels.length === 0 ? (
              <div className="text-[11px] text-ink-tertiary text-center py-2">
                {t(lang, 'Своих меток пока нет. Создайте первую выше.')}
              </div>
            ) : (
              customLabels.map((lbl) => {
                const isEditing = editingId === lbl.id;
                return (
                  <div
                    key={lbl.id}
                    className="flex items-center gap-1.5 px-1.5 py-1 rounded-lg hover:bg-paper-elevated/70 dark:hover:bg-dark-elevated/70 text-xs"
                  >
                    {isEditing ? (
                      <>
                        <label
                          className="w-5 h-5 rounded-full shrink-0 cursor-pointer border border-border-light dark:border-dark-border overflow-hidden"
                          style={{ backgroundColor: editColor }}
                        >
                          <input
                            type="color"
                            value={editColor}
                            onChange={(e) => setEditColor(e.target.value)}
                            className="opacity-0 w-full h-full cursor-pointer"
                          />
                        </label>
                        <input
                          autoFocus
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="input text-xs py-0.5 px-1.5 flex-1 min-w-0"
                        />
                        <button
                          type="button"
                          onClick={commitEdit}
                          className="p-1 rounded text-emerald-600 hover:bg-emerald-500/10"
                          title={t(lang, 'Сохранить')}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: sanitizeHexColor(lbl.color) }}
                        />
                        <span className="flex-1 truncate" data-i18n-ignore>
                          {lbl.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEdit(lbl)}
                          className="p-1 rounded text-ink-tertiary hover:text-ink dark:hover:text-dark-text"
                          title={t(lang, 'Редактировать')}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCustomLabel(lbl.id)}
                          className="p-1 rounded text-ink-tertiary hover:text-red-500"
                          title={t(lang, 'Удалить')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
