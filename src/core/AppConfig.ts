declare const __APP_VERSION__: string | undefined;

export interface AppMetadata {
  readonly name: string;
  readonly version: string;
  readonly author: string;
  readonly license: string;
  readonly repositoryUrl: string;
  readonly defaultTheme: 'dark' | 'light' | 'sepia';
  readonly defaultLanguage: 'ru';
}

/**
 * Single Source of Truth for application identity, version, and runtime environment.
 * Version is injected from package.json at build time via Vite `define.__APP_VERSION__`.
 */
export class AppConfig implements AppMetadata {
  private static _instance: AppConfig | null = null;

  readonly name = 'Ketharune';
  readonly version: string;
  readonly author = 'Vestevi';
  readonly license = 'GPL-3.0-only';
  readonly repositoryUrl = 'https://github.com/Vestevi/Ketharune';
  readonly defaultTheme = 'dark' as const;
  readonly defaultLanguage = 'ru' as const;

  private constructor(versionOverride?: string) {
    const injected =
      typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim().length > 0
        ? __APP_VERSION__.trim()
        : '0.3.0';
    this.version = versionOverride?.trim() || injected;
  }

  static get instance(): AppConfig {
    if (!AppConfig._instance) {
      AppConfig._instance = new AppConfig();
    }
    return AppConfig._instance;
  }

  /** Creates an isolated config instance (useful in unit tests or version tooling). */
  static create(versionOverride?: string): AppConfig {
    return new AppConfig(versionOverride);
  }

  /** e.g. "v0.3.0" */
  get versionTag(): string {
    return `v${this.version}`;
  }

  /** e.g. "Ketharune v0.3.0" */
  get fullTitle(): string {
    return `${this.name} ${this.versionTag}`;
  }

  /** e.g. "KETHARUNE//0.3.0" */
  get cyberBanner(): string {
    return `${this.name.toUpperCase()}//${this.version}`;
  }

  /** Localization key for Welcome screen footer matching current version. */
  get welcomeFooterKey(): string {
    return `Версия ${this.version} · Open Source · Бесплатно · Данные хранятся локально`;
  }

  /** Detects whether the app is running inside the native Tauri Rust shell. */
  isTauriRuntime(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.__TAURI_INTERNALS__ || w.__TAURI__);
  }

  /** Detects whether the app is running in a headless/pure browser preview. */
  isBrowserPreview(): boolean {
    return typeof window !== 'undefined' && !this.isTauriRuntime();
  }
}

export const appConfig = AppConfig.instance;
