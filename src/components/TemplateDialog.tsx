import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { X, Trash2, FileText, Folder, Save } from 'lucide-react';
import type { DocType, NodeKind, WorkKind } from '../types';
import { useStore } from '../store/useStore';
import { t as tr, trBackend } from '../i18n';
import { workKindLabels } from './ProjectSettingsDialog';

interface TemplateNode {
  title: string;
  kind: NodeKind;
  docType: DocType;
  synopsis: string;
  children: TemplateNode[];
  wordTarget: number;
  tags: string[];
  status: 'idea';
  label: 'none';
}

interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  workKind: WorkKind;
  structure: TemplateNode[];
  characters: unknown[];
  places: unknown[];
}

interface Props {
  onClose: () => void;
  onSaved: () => void;
}

const WORK_KINDS: Array<{ id: WorkKind; label: string }> = [
  { id: 'novel', label: 'Роман' },
  { id: 'novella', label: 'Повесть' },
  { id: 'shortStory', label: 'Рассказ' },
  { id: 'miniature', label: 'Миниатюра' },
  { id: 'drabble', label: 'Драббл' },
  { id: 'flash', label: 'Флеш-фикшн' },
  { id: 'essay', label: 'Эссе' },
  { id: 'poem', label: 'Стихотворение' },
  { id: 'prosePoem', label: 'Верлибр' },
  { id: 'graphicNovel', label: 'Графический роман' },
  { id: 'comic', label: 'Комикс' },
  { id: 'stagePlay', label: 'Пьеса' },
  { id: 'screenplay', label: 'Сценарий' },
  { id: 'series', label: 'Сериал' },
  { id: 'gameScript', label: 'Сценарий игры' },
  { id: 'visualNovel', label: 'Визуальная новелла' },
  { id: 'nonfiction', label: 'Нон-фикшн' },
  { id: 'biography', label: 'Биография' },
  { id: 'memoir', label: 'Мемуары' },
  { id: 'travel', label: 'Тревел-книга' },
  { id: 'podcast', label: 'Подкаст' },
  { id: 'longread', label: 'Лонгрид' },
  { id: 'newsletter', label: 'Рассылка' },
  { id: 'other', label: 'Другое' },
];

const DOC_TYPES: Array<{ id: DocType; label: string }> = [
  { id: 'prose', label: 'Проза' },
  { id: 'poem', label: 'Поэзия' },
  { id: 'prosePoem', label: 'Верлибр' },
  { id: 'screenplay', label: 'Сценарий' },
  { id: 'stage', label: 'Пьеса' },
  { id: 'comic', label: 'Комикс' },
  { id: 'game', label: 'Игра' },
  { id: 'podcast', label: 'Подкаст' },
  { id: 'essay', label: 'Эссе' },
  { id: 'letter', label: 'Письмо' },
  { id: 'markdown', label: 'Markdown' },
];

function newNode(kind: NodeKind): TemplateNode {
  return {
    title: '',
    kind,
    docType: 'prose',
    synopsis: '',
    children: [],
    wordTarget: 0,
    tags: [],
    status: 'idea',
    label: 'none',
  };
}

export function TemplateDialog({ onClose, onSaved }: Props) {
  const lang = useStore((s) => s.language);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workKind, setWorkKind] = useState<WorkKind>('novel');
  const [nodes, setNodes] = useState<TemplateNode[]>([newNode('document')]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const updateNode = (index: number, patch: Partial<TemplateNode>) => {
    setNodes((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const save = async () => {
    if (!name.trim()) {
      setError(tr(lang, 'Введите название шаблона'));
      return;
    }
    if (nodes.length === 0 || nodes.some((node) => !node.title.trim())) {
      setError(tr(lang, 'Заполните названия всех элементов структуры'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const template: ProjectTemplate = {
        id: '',
        name: name.trim(),
        description: description.trim(),
        workKind,
        structure: nodes.map((node) => ({ ...node, title: node.title.trim(), synopsis: node.synopsis.trim() })),
        characters: [],
        places: [],
      };
      await invoke('create_project_template', { template });
      onSaved();
      onClose();
    } catch (e) {
      setError(tr(lang, 'Ошибка: {error}', { error: trBackend(lang, String(e)) }));
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <div className="keth-modal bg-paper dark:bg-dark-bg w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-border-light dark:border-dark-border flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">{tr(lang, 'Создать шаблон')}</h2>
            <p className="text-xs text-ink-secondary dark:text-dark-text-secondary mt-1">{tr(lang, 'Свой шаблон появится в списке на главной.')}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-paper-elevated dark:hover:bg-dark-elevated rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-auto custom-scrollbar space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block">
              <div className="text-xs font-medium mb-1">{tr(lang, 'Название')}</div>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className="input w-full" placeholder={tr(lang, 'Мой шаблон')} />
            </label>
            <label className="block">
              <div className="text-xs font-medium mb-1">{tr(lang, 'Тип работы')}</div>
              <select value={workKind} onChange={(e) => setWorkKind(e.target.value as WorkKind)} className="input w-full">
                {WORK_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{tr(lang, workKindLabels[kind.id])}</option>)}
              </select>
            </label>
          </div>

          <label className="block">
            <div className="text-xs font-medium mb-1">{tr(lang, 'Описание')}</div>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="input w-full h-20 resize-none" placeholder={tr(lang, 'Кратко о структуре и назначении')} />
          </label>

          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-semibold">{tr(lang, 'Структура')}</div>
              <div className="flex gap-2">
                <button onClick={() => setNodes((items) => [...items, newNode('document')])} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10 flex items-center gap-1">
                  <FileText className="w-3 h-3" /> {tr(lang, 'Добавить документ')}
                </button>
                <button onClick={() => setNodes((items) => [...items, newNode('folder')])} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10 flex items-center gap-1">
                  <Folder className="w-3 h-3" /> {tr(lang, 'Добавить папку')}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {nodes.map((node, index) => (
                <div key={index} className="card p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    {node.kind === 'folder' ? <Folder className="w-4 h-4 text-accent" /> : <FileText className="w-4 h-4 text-accent" />}
                    <input value={node.title} onChange={(e) => updateNode(index, { title: e.target.value })} className="input flex-1" placeholder={node.kind === 'folder' ? tr(lang, 'Название папки') : tr(lang, 'Название документа')} />
                    <button onClick={() => setNodes((items) => items.filter((_, i) => i !== index))} className="p-2 rounded-lg hover:bg-red-500/10 text-red-500">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-[1fr_120px] gap-2">
                    <input value={node.synopsis} onChange={(e) => updateNode(index, { synopsis: e.target.value })} className="input text-sm" placeholder={tr(lang, 'Синопсис / что должно быть в этой части')} />
                    <input type="number" min={0} value={node.wordTarget} onChange={(e) => updateNode(index, { wordTarget: Math.max(0, Number(e.target.value) || 0) })} className="input text-sm" placeholder={tr(lang, 'Слов')} />
                  </div>
                  {node.kind === 'document' && (
                    <select value={node.docType} onChange={(e) => updateNode(index, { docType: e.target.value as DocType })} className="input text-sm">
                      {DOC_TYPES.map((type) => <option key={type.id} value={type.id}>{tr(lang, type.label)}</option>)}
                    </select>
                  )}
                </div>
              ))}
              {nodes.length === 0 && <div className="text-sm text-ink-tertiary py-3">{tr(lang, 'Добавьте первый элемент структуры.')}</div>}
            </div>
          </div>

          {error && <div className="text-sm text-red-500">{error}</div>}
        </div>

        <div className="p-6 border-t border-border-light dark:border-dark-border flex justify-end gap-2">
          <button onClick={onClose} className="btn btn-secondary">{tr(lang, 'Отмена')}</button>
          <button onClick={save} disabled={saving} className="btn btn-primary flex items-center gap-2">
            <Save className="w-4 h-4" /> {saving ? tr(lang, 'Сохранение...') : tr(lang, 'Сохранить шаблон')}
          </button>
        </div>
      </div>
    </div>
  );
}