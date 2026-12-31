import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crosshair,
  MousePointer2,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { t } from '../i18n';
import {
  CURSOR_EFFECT_OPTIONS,
  CURSOR_MAX_PX,
  CURSOR_MIN_PX,
  CURSOR_SKINS,
  inspectCustomCursorFile,
  svgToCursorDataUrl,
  type CursorSkinCategory,
} from '../utils/cursorLibrary';

const SKIN_CATEGORIES: ReadonlyArray<{ id: 'all' | CursorSkinCategory; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'writer', label: 'Писательские' },
  { id: 'minimal', label: 'Минимал и стекло' },
  { id: 'gem', label: 'Самоцветы' },
  { id: 'creative', label: 'Творческие и неон' },
];

export function CursorSettingsSection() {
  const lang = useStore((s) => s.language);
  const accent = useStore((s) => s.accent);
  const cursorGlow = useStore((s) => s.cursorGlow);
  const cursorGlowIntensity = useStore((s) => s.cursorGlowIntensity);
  const cursorEffect = useStore((s) => s.cursorEffect);
  const cursorSkin = useStore((s) => s.cursorSkin);
  const customCursorDataUrl = useStore((s) => s.customCursorDataUrl);
  const customCursorHotspotX = useStore((s) => s.customCursorHotspotX);
  const customCursorHotspotY = useStore((s) => s.customCursorHotspotY);
  const customCursorWidth = useStore((s) => s.customCursorWidth);
  const customCursorHeight = useStore((s) => s.customCursorHeight);
  const customCursorAnimated = useStore((s) => s.customCursorAnimated);
  const updateSettings = useStore((s) => s.updateSettings);

  const [category, setCategory] = useState<'all' | CursorSkinCategory>('all');
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [uploadOk, setUploadOk] = useState<string | null>(null);
  const [testClicks, setTestClicks] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveIntensity = cursorGlow ? cursorGlowIntensity : 0;

  const filteredSkins = category === 'all'
    ? CURSOR_SKINS
    : CURSOR_SKINS.filter((sk) => sk.category === category);

  const handleIntensityChange = (val: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(val)));
    updateSettings({
      cursorGlowIntensity: clamped,
      cursorGlow: clamped > 0,
      ...(clamped > 0 && cursorEffect === 'none' ? { cursorEffect: 'glow' } : {}),
    });
  };

  const handleFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setUploadErr(null);
    setUploadOk(null);
    const res = await inspectCustomCursorFile(file);
    if (!res.ok) {
      setUploadErr(t(lang, res.message, res.params));
      return;
    }
    const { dataUrl, width, height, isAnimatedGif } = res.cursor;
    updateSettings({
      cursorSkin: 'custom',
      customCursorDataUrl: dataUrl,
      customCursorWidth: width,
      customCursorHeight: height,
      customCursorHotspotX: 0,
      customCursorHotspotY: 0,
      customCursorAnimated: isAnimatedGif,
    });
    setUploadOk(
      isAnimatedGif
        ? t(lang, 'Анимированный GIF-курсор загружен ({w}×{h} px). Настройте точку клика ниже.', { w: width, h: height })
        : t(lang, 'Курсор успешно загружен ({w}×{h} px). Настройте точку клика ниже.', { w: width, h: height }),
    );
  };

  const handleHotspotPick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const hx = Math.max(0, Math.min(customCursorWidth, Math.round(rx * customCursorWidth)));
    const hy = Math.max(0, Math.min(customCursorHeight, Math.round(ry * customCursorHeight)));
    updateSettings({ customCursorHotspotX: hx, customCursorHotspotY: hy });
  };

  return (
    <div data-cursor-settings="true" className="py-3 border-b border-border-light dark:border-dark-border space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center shrink-0 mt-0.5">
            <MousePointer2 className="w-4 h-4 text-accent dark:text-dark-accent" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold">{t(lang, 'Курсор и эффекты вокруг курсора')}</div>
            <div className="text-xs text-ink-secondary dark:text-dark-text-secondary">
              {t(lang, 'Точная настройка яркости свечения 0–100%, выбор визуальных эффектов, готовые стили курсора и безопасная загрузка собственного курсора')}
            </div>
          </div>
        </div>
        {(cursorSkin !== 'system' || cursorEffect !== 'glow' || effectiveIntensity !== 28) && (
          <button
            type="button"
            onClick={() => {
              setUploadErr(null);
              setUploadOk(null);
              updateSettings({
                cursorGlow: true,
                cursorGlowIntensity: 28,
                cursorEffect: 'glow',
                cursorSkin: 'system',
              });
            }}
            className="text-[11px] px-2 py-1 rounded-md border border-border-light dark:border-dark-border hover:border-accent flex items-center gap-1 text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t(lang, 'Сбросить курсор')}</span>
          </button>
        )}
      </div>

      {/* 1. Glow / Effect Intensity Slider 0% - 100% */}
      <div className="p-3 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
              <span>{t(lang, 'Уровень свечения вокруг курсора')}</span>
            </div>
            <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
              {t(lang, '0% — полностью выключено · 25–40% — аккуратное мягкое свечение · 100% — максимальная яркость')}
            </div>
          </div>
          <span
            data-cursor-glow-pct="true"
            className="text-xs font-mono font-bold tabular-nums px-2 py-0.5 rounded-md bg-accent/12 text-accent dark:text-dark-accent"
          >
            {effectiveIntensity}%
          </span>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="range"
            aria-label={t(lang, 'Уровень свечения вокруг курсора')}
            data-cursor-glow-slider="true"
            min={0}
            max={100}
            step={1}
            value={effectiveIntensity}
            onChange={(e) => handleIntensityChange(Number(e.target.value))}
            className="flex-1 accent-accent"
          />
          <div className="flex items-center gap-1 shrink-0">
            {[0, 25, 50, 75, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => handleIntensityChange(pct)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums border transition-colors ${
                  effectiveIntensity === pct
                    ? 'bg-accent text-white border-accent font-semibold'
                    : 'border-border-light dark:border-dark-border hover:border-accent/50 text-ink-secondary dark:text-dark-text-secondary'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Cursor Effect Picker (8 modes) */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold">{t(lang, 'Эффект вокруг курсора')}</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {CURSOR_EFFECT_OPTIONS.map((eff) => {
            const active = (effectiveIntensity === 0 ? 'none' : cursorEffect) === eff.id;
            return (
              <button
                key={eff.id}
                type="button"
                data-cursor-effect-btn={eff.id}
                onClick={() => {
                  if (eff.id === 'none') {
                    updateSettings({ cursorEffect: 'none', cursorGlow: false, cursorGlowIntensity: 0 });
                  } else {
                    updateSettings({
                      cursorEffect: eff.id,
                      cursorGlow: true,
                      cursorGlowIntensity: effectiveIntensity > 0 ? effectiveIntensity : 35,
                    });
                  }
                }}
                className={`p-2 rounded-lg border text-left transition-all ${
                  active
                    ? 'border-accent bg-accent/12 text-accent dark:text-dark-accent ring-1 ring-accent/35'
                    : 'border-border-light dark:border-dark-border bg-paper-surface/50 dark:bg-dark-surface/50 hover:border-accent/50'
                }`}
              >
                <div className="text-[11px] font-semibold truncate">{t(lang, eff.label)}</div>
                <div className="text-[10px] text-ink-tertiary dark:text-dark-text-tertiary line-clamp-2 leading-tight mt-0.5">
                  {t(lang, eff.desc)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Built-in Cursor Skins Gallery (29 curated legally-clean options) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs font-semibold">
            {t(lang, 'Внешний вид курсора')} ({CURSOR_SKINS.length + 1})
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {SKIN_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                  category === cat.id
                    ? 'bg-accent text-white'
                    : 'bg-paper-elevated dark:bg-dark-elevated text-ink-secondary dark:text-dark-text-secondary hover:text-ink dark:hover:text-dark-text'
                }`}
              >
                {t(lang, cat.label)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-1.5 max-h-60 overflow-y-auto custom-scrollbar pr-1">
          {/* System default option */}
          {category === 'all' && (
            <button
              type="button"
              data-cursor-skin-btn="system"
              onClick={() => updateSettings({ cursorSkin: 'system' })}
              className={`flex flex-col items-center gap-1 p-2 rounded-lg border text-center transition-all ${
                cursorSkin === 'system'
                  ? 'border-accent bg-accent/12 text-accent dark:text-dark-accent ring-1 ring-accent/35'
                  : 'border-border-light dark:border-dark-border bg-paper-surface/50 dark:bg-dark-surface/50 hover:border-accent/50'
              }`}
            >
              <div className="w-8 h-8 rounded-md bg-paper-elevated/80 dark:bg-dark-elevated/80 border border-border-light/60 dark:border-dark-border/60 flex items-center justify-center">
                <MousePointer2 className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-medium leading-tight line-clamp-1">{t(lang, 'Системный')}</span>
            </button>
          )}

          {filteredSkins.map((sk) => {
            const active = cursorSkin === sk.id;
            const previewUrl = svgToCursorDataUrl(sk.buildSvg(accent));
            return (
              <button
                key={sk.id}
                type="button"
                data-cursor-skin-btn={sk.id}
                onClick={() => updateSettings({ cursorSkin: sk.id })}
                title={t(lang, sk.name)}
                className={`flex flex-col items-center gap-1 p-2 rounded-lg border text-center transition-all ${
                  active
                    ? 'border-accent bg-accent/12 text-accent dark:text-dark-accent ring-1 ring-accent/35'
                    : 'border-border-light dark:border-dark-border bg-paper-surface/50 dark:bg-dark-surface/50 hover:border-accent/50'
                }`}
              >
                <div className="w-8 h-8 rounded-md bg-paper-elevated/80 dark:bg-dark-elevated/80 border border-border-light/60 dark:border-dark-border/60 flex items-center justify-center">
                  <img src={previewUrl} alt="" width={24} height={24} className="w-6 h-6 object-contain pointer-events-none" />
                </div>
                <span className="text-[10px] font-medium leading-tight line-clamp-1">{t(lang, sk.name)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Step-by-step Guided Custom Cursor Uploader with Strict Size Validation */}
      <div className="p-3 rounded-xl border border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs font-semibold">{t(lang, 'Загрузить свой внешний вид курсора')}</div>
          {customCursorDataUrl && (
            <button
              type="button"
              onClick={() => {
                setUploadErr(null);
                setUploadOk(null);
                updateSettings({
                  cursorSkin: cursorSkin === 'custom' ? 'system' : cursorSkin,
                  customCursorDataUrl: '',
                  customCursorAnimated: false,
                  customCursorHotspotX: 0,
                  customCursorHotspotY: 0,
                });
              }}
              className="text-[11px] px-2 py-0.5 rounded text-red-500 hover:bg-red-500/10 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>{t(lang, 'Удалить свой курсор')}</span>
            </button>
          )}
        </div>

        {/* Clear numbered step-by-step instructions */}
        <ol className="space-y-1.5 text-[11px] text-ink-secondary dark:text-dark-text-secondary">
          <li className="flex items-start gap-2">
            <span className="w-4 h-4 rounded-full bg-accent/15 text-accent dark:text-dark-accent text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
            <span>
              <strong className="text-ink dark:text-dark-text">{t(lang, 'Подготовьте файл:')}</strong>{' '}
              {t(lang, 'PNG, SVG, WebP, GIF, ICO или CUR размером от {min}×{min} до {max}×{max} px (до 512 КБ, лучше с прозрачным фоном). Картинки больше {max}×{max} px (например, 1920×1080) отклоняются автоматически, чтобы курсор не перекрывал интерфейс.', { min: CURSOR_MIN_PX, max: CURSOR_MAX_PX })}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-4 h-4 rounded-full bg-accent/15 text-accent dark:text-dark-accent text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
            <span>
              <strong className="text-ink dark:text-dark-text">{t(lang, 'Загрузите изображение:')}</strong>{' '}
              {t(lang, 'нажмите кнопку ниже и выберите файл. Приложение автоматически проверит формат, вес и разрешение в пикселях.')}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-4 h-4 rounded-full bg-accent/15 text-accent dark:text-dark-accent text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
            <span>
              <strong className="text-ink dark:text-dark-text">{t(lang, 'Укажите точку клика (Hotspot):')}</strong>{' '}
              {t(lang, 'кликните по увеличенному предпросмотру, чтобы задать точное остриё нажатия (например, кончик стрелки или центр прицела).')}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-4 h-4 rounded-full bg-accent/15 text-accent dark:text-dark-accent text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">4</span>
            <span>
              <strong className="text-ink dark:text-dark-text">{t(lang, 'Проверьте и пользуйтесь:')}</strong>{' '}
              {t(lang, 'протестируйте курсор в зоне проверки справа — изменения сохраняются и применяются сразу.')}
            </span>
          </li>
        </ol>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={fileInputRef}
            data-custom-cursor-input="true"
            type="file"
            accept=".png,.svg,.webp,.gif,.ico,.cur,image/png,image/svg+xml,image/webp,image/gif,image/x-icon"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleFileSelected(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t(lang, 'Выбрать файл курсора (16–64 px)')}</span>
          </button>
          {customCursorDataUrl && cursorSkin !== 'custom' && (
            <button
              type="button"
              onClick={() => updateSettings({ cursorSkin: 'custom' })}
              className="btn btn-secondary text-xs px-3 py-1.5"
            >
              {t(lang, 'Применить загруженный курсор')}
            </button>
          )}
        </div>

        {uploadErr && (
          <div
            data-custom-cursor-error="true"
            className="p-2.5 rounded-lg border border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{uploadErr}</span>
          </div>
        )}

        {uploadOk && (
          <div
            data-custom-cursor-ok="true"
            className="p-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{uploadOk}</span>
          </div>
        )}

        {/* Step 3 & 4: Interactive Hotspot Picker + Live Test Pad */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {customCursorDataUrl ? (
            <div className="p-2.5 rounded-lg border border-border-light dark:border-dark-border bg-paper/70 dark:bg-dark-bg/70 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold flex items-center gap-1">
                  <Crosshair className="w-3.5 h-3.5 text-accent dark:text-dark-accent" />
                  {t(lang, 'Точка клика (Hotspot)')}
                </span>
                <span className="font-mono text-[10px] text-ink-tertiary tabular-nums">
                  X:{customCursorHotspotX} Y:{customCursorHotspotY} ({customCursorWidth}×{customCursorHeight}{customCursorAnimated ? ' GIF' : ''})
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div
                  onClick={handleHotspotPick}
                  title={t(lang, 'Нажмите, чтобы задать точку клика')}
                  className="relative w-24 h-24 rounded-lg border border-border-light dark:border-dark-border overflow-hidden cursor-crosshair shrink-0"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.16) 75%)',
                    backgroundSize: '12px 12px',
                    backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                  }}
                >
                  <img
                    src={customCursorDataUrl}
                    alt=""
                    className="w-full h-full object-contain pointer-events-none select-none"
                  />
                  <span
                    className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full border-2 border-red-500 bg-white/70 pointer-events-none shadow"
                    style={{
                      left: `${(customCursorHotspotX / Math.max(1, customCursorWidth)) * 100}%`,
                      top: `${(customCursorHotspotY / Math.max(1, customCursorHeight)) * 100}%`,
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={() => updateSettings({ customCursorHotspotX: 0, customCursorHotspotY: 0 })}
                    className="px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent text-left"
                  >
                    {t(lang, 'Верхний левый угол')} (0, 0)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({
                      customCursorHotspotX: Math.round(customCursorWidth / 2),
                      customCursorHotspotY: Math.round(customCursorHeight / 2),
                    })}
                    className="px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent text-left"
                  >
                    {t(lang, 'Центр')} ({Math.round(customCursorWidth / 2)}, {Math.round(customCursorHeight / 2)})
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({
                      customCursorHotspotX: 2,
                      customCursorHotspotY: Math.max(0, customCursorHeight - 2),
                    })}
                    className="px-2 py-1 rounded border border-border-light dark:border-dark-border hover:border-accent text-left"
                  >
                    {t(lang, 'Кончик пера (снизу слева)')}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-lg border border-dashed border-border-light dark:border-dark-border flex items-center justify-center text-[11px] text-ink-tertiary text-center">
              {t(lang, 'После загрузки файла здесь появится сетка выбора точки клика (Hotspot)')}
            </div>
          )}

          {/* Step 4: Live Interactive Test Zone */}
          <button
            type="button"
            onClick={() => setTestClicks((c) => c + 1)}
            className="p-3 rounded-lg border border-border-light dark:border-dark-border bg-paper/70 dark:bg-dark-bg/70 hover:border-accent transition-colors text-center flex flex-col items-center justify-center gap-1"
          >
            <span className="text-xs font-semibold">{t(lang, 'Зона проверки курсора')}</span>
            <span className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">
              {t(lang, 'Поводите и кликните здесь, чтобы проверить курсор и эффект')}
            </span>
            {testClicks > 0 && (
              <span className="text-[10px] font-mono text-accent dark:text-dark-accent">
                {t(lang, 'Кликов: {n}', { n: testClicks })}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
