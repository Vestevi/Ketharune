import type { ViewMode } from '../types/index.ts';
import type { UiDesign } from '../utils/theme.ts';

export type WorkspaceViewGroup = 'write' | 'world' | 'tools';

export interface WorkspaceViewDescriptor {
  readonly id: ViewMode;
  readonly labelKey: string;
  readonly shortLabelKey: string;
  readonly group: WorkspaceViewGroup;
  readonly order: number;
  readonly optionalSettingKey?: 'showAcademyInProject';
}

export interface DesignDescriptor {
  readonly id: UiDesign;
  readonly labelKey: string;
  readonly subtitleKey: string;
  readonly keywords: readonly string[];
  readonly railPosition: 'top' | 'left' | 'bottom' | 'right';
}

export interface CommandEntry<TCtx = unknown> {
  readonly id: string;
  readonly category: string;
  readonly label: string;
  readonly keywords: readonly string[];
  readonly isEnabled?: (ctx: TCtx) => boolean;
  readonly execute: (ctx: TCtx) => void;
}

export interface CommandProvider<TCtx = unknown> {
  readonly id: string;
  getCommands(ctx: TCtx): CommandEntry<TCtx>[];
}

/**
 * Open/Closed OOP registry for workspace views.
 * Adding a new section to Ketharune only requires calling `workspaceViewRegistry.register(...)`.
 */
export class WorkspaceViewRegistry {
  private readonly items = new Map<ViewMode, WorkspaceViewDescriptor>();

  constructor(initial: readonly WorkspaceViewDescriptor[] = []) {
    for (const item of initial) {
      this.register(item);
    }
  }

  register(descriptor: WorkspaceViewDescriptor): this {
    this.items.set(descriptor.id, descriptor);
    return this;
  }

  unregister(id: ViewMode): boolean {
    return this.items.delete(id);
  }

  get(id: ViewMode): WorkspaceViewDescriptor | undefined {
    return this.items.get(id);
  }

  listAll(): WorkspaceViewDescriptor[] {
    return Array.from(this.items.values()).sort((a, b) => a.order - b.order);
  }

  listVisible(options: { showAcademyInProject?: boolean } = {}): WorkspaceViewDescriptor[] {
    return this.listAll().filter((v) => {
      if (v.optionalSettingKey === 'showAcademyInProject') {
        return Boolean(options.showAcademyInProject);
      }
      return true;
    });
  }

  listByGroup(group: WorkspaceViewGroup, options?: { showAcademyInProject?: boolean }): WorkspaceViewDescriptor[] {
    return this.listVisible(options).filter((v) => v.group === group);
  }
}

/**
 * Open/Closed OOP registry for UI shell designs.
 */
export class DesignRegistry {
  private readonly designs = new Map<UiDesign, DesignDescriptor>();

  constructor(initial: readonly DesignDescriptor[] = []) {
    for (const d of initial) {
      this.register(d);
    }
  }

  register(descriptor: DesignDescriptor): this {
    this.designs.set(descriptor.id, descriptor);
    return this;
  }

  get(id: UiDesign): DesignDescriptor | undefined {
    return this.designs.get(id);
  }

  listAll(): DesignDescriptor[] {
    return Array.from(this.designs.values());
  }

  nextDesign(current: UiDesign): UiDesign {
    const all = this.listAll();
    if (all.length === 0) return current;
    const idx = all.findIndex((d) => d.id === current);
    return all[(idx + 1) % all.length].id;
  }
}

/**
 * Extensible Command Palette registry following the Strategy / Provider pattern.
 */
export class CommandRegistry<TCtx = unknown> {
  private readonly providers = new Map<string, CommandProvider<TCtx>>();

  registerProvider(provider: CommandProvider<TCtx>): this {
    this.providers.set(provider.id, provider);
    return this;
  }

  unregisterProvider(id: string): boolean {
    return this.providers.delete(id);
  }

  resolve(ctx: TCtx): CommandEntry<TCtx>[] {
    const out: CommandEntry<TCtx>[] = [];
    for (const provider of this.providers.values()) {
      for (const cmd of provider.getCommands(ctx)) {
        if (!cmd.isEnabled || cmd.isEnabled(ctx)) {
          out.push(cmd);
        }
      }
    }
    return out;
  }

  search(ctx: TCtx, query: string): CommandEntry<TCtx>[] {
    const q = query.trim().toLowerCase();
    const all = this.resolve(ctx);
    if (!q) return all;
    return all.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.category.toLowerCase().includes(q) ||
        cmd.keywords.some((kw) => kw.toLowerCase().includes(q)),
    );
  }
}

export const workspaceViewRegistry = new WorkspaceViewRegistry([
  { id: 'editor', labelKey: 'Редактор', shortLabelKey: 'Письмо', group: 'write', order: 10 },
  { id: 'corkboard', labelKey: 'Карточки', shortLabelKey: 'Карточки', group: 'write', order: 20 },
  { id: 'outline', labelKey: 'Структура', shortLabelKey: 'План', group: 'write', order: 30 },
  { id: 'timeline', labelKey: 'Таймлайн', shortLabelKey: 'Время', group: 'write', order: 40 },
  { id: 'research', labelKey: 'Исследования', shortLabelKey: 'Мир', group: 'world', order: 50 },
  { id: 'mindmap', labelKey: 'Интеллект-карта', shortLabelKey: 'Карта', group: 'world', order: 60 },
  { id: 'graph', labelKey: 'Граф', shortLabelKey: 'Граф', group: 'world', order: 70 },
  { id: 'analytics', labelKey: 'Аналитика', shortLabelKey: 'Анализ', group: 'tools', order: 80 },
  { id: 'ai', labelKey: 'ИИ-соавтор', shortLabelKey: 'ИИ', group: 'tools', order: 90 },
  { id: 'database', labelKey: 'База данных', shortLabelKey: 'База', group: 'tools', order: 100 },
  {
    id: 'academy',
    labelKey: 'Академия письма',
    shortLabelKey: 'Академия',
    group: 'tools',
    order: 110,
    optionalSettingKey: 'showAcademyInProject',
  },
]);

export const designRegistry = new DesignRegistry([
  {
    id: 'current',
    labelKey: 'Классический',
    subtitleKey: 'Полный интерфейс с меню',
    keywords: ['classic', 'классический'],
    railPosition: 'top',
  },
  {
    id: 'new',
    labelKey: 'Минимализм',
    subtitleKey: 'Левая панель и парящие листы',
    keywords: ['minimal', 'минимализм'],
    railPosition: 'left',
  },
  {
    id: 'studio',
    labelKey: 'Книжная студия',
    subtitleKey: 'Нижний док и книжный макет',
    keywords: ['book', 'studio', 'книжная', 'студия'],
    railPosition: 'bottom',
  },
  {
    id: 'zen',
    labelKey: 'Дзен-фокус',
    subtitleKey: 'Верхние капсулы и максимум холста',
    keywords: ['zen', 'дзен', 'фокус'],
    railPosition: 'top',
  },
  {
    id: 'cyber',
    labelKey: 'Неон-студия',
    subtitleKey: 'Правая панель и кокпит-режим',
    keywords: ['cyber', 'neon', 'неон', 'кокпит'],
    railPosition: 'right',
  },
]);

export const commandRegistry = new CommandRegistry();
