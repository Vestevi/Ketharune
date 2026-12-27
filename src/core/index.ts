export { AppConfig, appConfig, type AppMetadata } from './AppConfig.ts';
export { TypedEventBus, appEventBus, type AppEventMap, type Unsubscribe } from './EventBus.ts';
export {
  WorkspaceViewRegistry,
  DesignRegistry,
  CommandRegistry,
  workspaceViewRegistry,
  designRegistry,
  commandRegistry,
  type WorkspaceViewDescriptor,
  type WorkspaceViewGroup,
  type DesignDescriptor,
  type CommandEntry,
  type CommandProvider,
} from './FeatureRegistry.ts';
export { DocumentTreeManager, documentTreeManager, type TreeIndex } from './DocumentTreeManager.ts';
export { PerformanceMonitor, performanceMonitor, type PerfSample, type PerfSummary } from './PerformanceMonitor.ts';
export {
  RustComputeBridge,
  rustBridge,
  type NativeProjectMetrics,
  type NativeDocLinks,
  type NativeGraphLinksBatch,
} from './RustBridge.ts';
export {
  ContextMenuManager,
  contextMenuManager,
  computeContextMenuPosition,
  computeSubmenuPosition,
  sanitizeContextMenuItems,
  copyTextToClipboard,
  readTextFromClipboard,
  replaceSelectionInEditable,
  type ContextMenuItem,
  type ContextMenuActionItem,
  type ContextMenuSeparator,
  type ContextMenuHeader,
  type ContextMenuState,
} from './ContextMenuManager.ts';
