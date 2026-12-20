import { useState } from 'react';
import { useStore } from '../store/useStore';
import { LANGUAGES, loadUiLocale, t, type Language } from '../i18n';

export function LanguagePicker({ onDone }: { onDone: () => void }) {
  const language = useStore((s) => s.language);
  const updateSettings = useStore((s) => s.updateSettings);
  const [selected, setSelected] = useState<Language>(language);
  const [, setLocaleTick] = useState(0);

  const pick = (id: Language) => {
    setSelected(id);
    void loadUiLocale(id).then(() => setLocaleTick((n) => n + 1));
  };

  const confirm = () => {
    void loadUiLocale(selected);
    updateSettings({ language: selected, languageChosen: true });
    onDone();
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-paper dark:bg-dark-bg rounded-2xl shadow-2xl p-6 w-[440px] max-w-[94vw] max-h-[86vh] flex flex-col border border-border-light dark:border-dark-border">
        <h2 className="text-lg font-bold mb-4 text-center">{t(selected, 'Выберите язык интерфейса')}</h2>
        <div className="grid grid-cols-2 gap-2 mb-5 overflow-y-auto custom-scrollbar pr-1">
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              onClick={() => pick(l.id)}
              className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors ${
                selected === l.id
                  ? 'border-accent bg-accent/10 text-accent dark:text-dark-accent font-semibold'
                  : 'border-border-light dark:border-dark-border hover:border-accent/50'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <button
          onClick={confirm}
          className="w-full py-2.5 rounded-lg bg-accent text-white font-medium hover:bg-accent/90 transition-colors shrink-0"
        >
          OK
        </button>
      </div>
    </div>
  );
}
