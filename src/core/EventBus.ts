export type Unsubscribe = () => void;

export interface AppEventMap {
  'project:opened': { projectId: string; nodeCount: number };
  'project:saved': { projectId: string; durationMs: number };
  'project:closed': { projectId: string };
  'node:selected': { nodeId: string };
  'node:updated': { nodeId: string; structural: boolean };
  'view:changed': { view: string };
  'design:changed': { design: string };
  'perf:recorded': { name: string; durationMs: number };
}

type Listener<T> = (payload: T) => void;

/**
 * Strongly typed publish/subscribe event bus with per-listener error isolation.
 * Keeps UI modules, stores, and background services cleanly decoupled.
 */
export class TypedEventBus<Events extends object = AppEventMap> {
  private readonly listeners = new Map<keyof Events, Set<Listener<unknown>>>();

  on<K extends keyof Events>(event: K, listener: Listener<Events[K]>): Unsubscribe {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    bucket.add(listener as Listener<unknown>);
    return () => this.off(event, listener);
  }

  once<K extends keyof Events>(event: K, listener: Listener<Events[K]>): Unsubscribe {
    const wrapper: Listener<Events[K]> = (payload) => {
      this.off(event, wrapper);
      listener(payload);
    };
    return this.on(event, wrapper);
  }

  off<K extends keyof Events>(event: K, listener: Listener<Events[K]>): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    bucket.delete(listener as Listener<unknown>);
    if (bucket.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket || bucket.size === 0) return;
    for (const listener of Array.from(bucket)) {
      try {
        listener(payload);
      } catch (err) {
        console.error(`[EventBus] listener error on "${String(event)}":`, err);
      }
    }
  }

  listenerCount<K extends keyof Events>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const appEventBus = new TypedEventBus<AppEventMap>();
