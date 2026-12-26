import { X, Keyboard } from 'lucide-react';
import { useStore } from '../store/useStore';
import { t } from '../i18n';

const GROUPS: Array<{ title: string; items: Array<{ keys: string; desc: string }> }> = [
  {
    title: 'Навигация и файлы',
    items: [
      { keys: 'Ctrl + S', desc: 'Сохранить проект' },
      { keys: 'Ctrl + K', desc: 'Палитра команд и быстрый переход к документу' },
      { keys: 'Ctrl + O', desc: 'Быстрый переключатель заметок и создание новой' },
      { keys: 'Ctrl + Shift + F', desc: 'Поиск и замена по всему проекту' },
      { keys: 'Ctrl + Shift + N', desc: 'Открыть быстрый блокнот' },
      { keys: 'Ctrl + ,', desc: 'Открыть настройки из любого раздела' },
      { keys: 'Alt + ← / →', desc: 'Назад / вперёд по истории документов' },
      { keys: 'Ctrl + /', desc: 'Справка горячих клавиш' },
    ],
  },
  {
    title: 'Редактор и форматирование',
    items: [
      { keys: 'Ctrl + Z / Ctrl + Shift + Z', desc: 'Отменить / вернуть действие (везде)' },
      { keys: 'Ctrl + F / Ctrl + H', desc: 'Поиск / Замена в текущем документе' },
      { keys: 'Ctrl + B / Ctrl + I', desc: 'Жирный / Курсив' },
      { keys: 'Ctrl + U / Ctrl + Shift + X', desc: 'Выделение (==) / Зачёркнутый (~~)' },
      { keys: 'Ctrl + E / Ctrl + `', desc: 'Строчный код (`)' },
      { keys: 'Ctrl + 0..6', desc: 'Уровень заголовка (H1–H6 / обычный)' },
      { keys: 'Ctrl + L / Ctrl + Shift + Q', desc: 'Чек-лист (- [ ]) / Цитата (>)' },
      { keys: 'Ctrl + D / Ctrl + Shift + D', desc: 'Выделить слово / Дублировать строку' },
      { keys: 'Ctrl + Shift + K', desc: 'Удалить текущую строку' },
      { keys: 'Alt + ↑ / ↓', desc: 'Переместить строку выше / ниже' },
      { keys: 'Ctrl + Enter / Shift+Enter', desc: 'Новая строка ниже / выше' },
      { keys: 'Tab / Shift + Tab', desc: 'Отступ / убрать отступ у строк' },
      { keys: '[[', desc: 'Автодополнение вики-ссылок на любой документ' },
      { keys: '/', desc: 'Слэш-команды и вставка блоков' },
      { keys: 'F11 / Esc', desc: 'Войти / выйти из режима фокуса' },
    ],
  },
  {
    title: 'Дерево и Интеллект-карта',
    items: [
      { keys: 'F2 / Двойной клик', desc: 'Переименовать документ или узел на месте' },
      { keys: 'Tab / Enter', desc: 'Добавить дочерний / соседний узел на карте' },
      { keys: 'Ctrl + Z / Ctrl + Y', desc: 'Отменить / вернуть действие на карте' },
      { keys: 'Delete', desc: 'Удалить выбранный узел' },
    ],
  },
  {
    title: 'Граф и SQL-студия',
    items: [
      { keys: 'Ctrl + Enter', desc: 'Выполнить SQL-запрос в консоли' },
      { keys: 'Колесо мыши / ЛКМ', desc: 'Масштаб и вращение 2D/3D-графа и 3D-планеты' },
      { keys: 'Shift + ЛКМ', desc: 'Сдвиг камеры в 3D-режиме графа' },
    ],
  },
];

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  const lang = useStore((s) => s.language);
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[70] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      style={{ top: 'var(--titlebar-h, 0px)' }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="keth-modal-header px-5 py-3.5 border-b border-border-light dark:border-dark-border flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Keyboard className="w-4 h-4 text-accent dark:text-dark-accent" />
            <span>{t(lang, 'Горячие клавиши')}</span>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-paper-elevated dark:hover:bg-dark-elevated">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {GROUPS.map((g) => (
            <div key={g.title} className="p-3.5 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface dark:bg-dark-surface space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wide text-accent dark:text-dark-accent">
                {t(lang, g.title)}
              </div>
              <div className="space-y-2">
                {g.items.map((it) => (
                  <div key={it.keys} className="flex items-start justify-between gap-2 text-xs">
                    <span className="text-ink-secondary dark:text-dark-text-secondary leading-snug">{t(lang, it.desc)}</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated border border-border-light dark:border-dark-border font-mono text-[10px] shrink-0 whitespace-nowrap">
                      {it.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
