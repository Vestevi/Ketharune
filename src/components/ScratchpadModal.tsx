import { useState } from 'react';
import { StickyNote, X, Trash2, Copy, Check, ArrowRightToLine } from 'lucide-react';
import { useStore } from '../store/useStore';
import { countWords } from '../utils/nodes';
import { t } from '../i18n';
import { showConfirm } from '../utils/dialog';

export function ScratchpadModal() {
  const open = useStore((s) => s.scratchpadOpen);
  const toggleScratchpad = useStore((s) => s.toggleScratchpad);
  const project = useStore((s) => s.currentProject);
  const currentNode = useStore((s) => s.currentNode);
  const updateProject = useStore((s) => s.updateProject);
  const updateNode = useStore((s) => s.updateNode);
  const lang = useStore((s) => s.language);
  const [copied, setCopied] = useState(false);

  if (!open || !project) return null;

  const text = project.scratch || '';
  const words = countWords(text);
  const chars = text.length;

  const copyAll = () => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const appendToCurrentDoc = () => {
    if (!currentNode || currentNode.kind !== 'document' || !text.trim()) return;
    const sep = currentNode.content && !currentNode.content.endsWith('\n') ? '\n\n' : currentNode.content ? '\n' : '';
    updateNode(currentNode.id, { content: `${currentNode.content}${sep}${text.trim()}\n` });
    toggleScratchpad();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) toggleScratchpad(); }}
    >
      <div className="keth-modal w-full max-w-xl bg-paper-surface dark:bg-dark-surface flex flex-col overflow-hidden">
        <div className="keth-modal-header px-4 py-3 border-b border-border-light dark:border-dark-border flex items-center gap-2">
          <StickyNote className="w-4 h-4 text-accent dark:text-dark-accent" />
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold truncate">{t(lang, 'Быстрый блокнот')}</h2>
            <p className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
              {t(lang, 'Черновые идеи, фрагменты и заметки для этого проекта')} · Ctrl+Shift+N
            </p>
          </div>
          <button
            onClick={toggleScratchpad}
            className="p-1.5 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated text-ink-tertiary"
            title={t(lang, 'Закрыть')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4">
          <textarea
            autoFocus
            value={text}
            onChange={(e) => updateProject({ scratch: e.target.value })}
            placeholder={t(lang, 'Запишите мысль, сцену, цитату или деталь мира...')}
            rows={12}
            className="w-full rounded-lg border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg p-3 text-sm leading-relaxed outline-none focus:border-accent dark:focus:border-dark-accent resize-y custom-scrollbar"
          />
        </div>

        <div className="px-4 py-2.5 border-t border-border-light dark:border-dark-border bg-paper-elevated/40 dark:bg-dark-elevated/40 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs text-ink-tertiary dark:text-dark-text-tertiary">
            {words} {t(lang, 'сл.')} · {chars} {t(lang, 'симв.')}
          </span>
          <div className="flex items-center gap-1.5">
            {text.length > 0 && (
              <button
                onClick={async () => {
                  if (await showConfirm(t(lang, 'Очистить весь текст блокнота?'), undefined, { danger: true, confirmLabel: t(lang, 'Очистить') })) {
                    updateProject({ scratch: '' });
                  }
                }}
                className="px-2.5 py-1 rounded text-xs text-red-500 hover:bg-red-500/10 flex items-center gap-1"
                title={t(lang, 'Очистить блокнот')}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t(lang, 'Очистить')}
              </button>
            )}
            <button
              onClick={copyAll}
              disabled={!text}
              className="px-2.5 py-1 rounded text-xs hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-40 flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t(lang, 'Скопировано') : t(lang, 'Копировать')}
            </button>
            {currentNode && currentNode.kind === 'document' && (
              <button
                onClick={appendToCurrentDoc}
                disabled={!text.trim()}
                className="px-2.5 py-1 rounded text-xs bg-accent text-white hover:opacity-90 disabled:opacity-40 flex items-center gap-1"
              >
                <ArrowRightToLine className="w-3.5 h-3.5" />
                {t(lang, 'В текущий документ')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
