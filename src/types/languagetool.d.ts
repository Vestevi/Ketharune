declare module '@valueerror/ltjs-core' {
  export interface LTReplacement { value: string }
  export interface LTMatch {
    message: string;
    shortMessage?: string;
    replacements?: LTReplacement[];
    offset: number;
    length: number;
    sentence?: string;
    context?: { text: string; offset: number; length: number };
    rule: { id: string; category?: { id?: string; name?: string } };
    contextForSureMatch?: number;
  }
  export interface LTResult { matches: LTMatch[] }
  export function check(text: string, options?: { language?: string }): Promise<LTResult>;
  export function preloadResources(options?: {
    entries?: Array<{ url: string; name: string } | string>;
    directories?: Record<string, string[]>;
    concurrency?: number;
    hunspellWasm?: boolean | Uint8Array;
  }): Promise<void>;
}

declare module '@valueerror/ltjs-lang-ru';