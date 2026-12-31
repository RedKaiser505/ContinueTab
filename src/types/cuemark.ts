export type PlatformType =
  | 'youtube'
  | 'vimeo'
  | 'twitch'
  | 'spotify'
  | 'soundcloud'
  | 'dailymotion'
  | 'web';

export type NavView = 'tracker' | 'snapshots' | 'library' | 'sync';

export type AutoSaveInterval = 0 | 5 | 10 | 30;

export type AccentPreset = 'amber' | 'sky' | 'emerald' | 'rose';
export type ViewDensity = 'comfortable' | 'compact';
export type SimpleLayout = 'list' | 'folders';

export interface TimestampNote {
  id: string;
  timeSeconds: number;
  text: string;
  createdAt: string;
}

export interface TimelineItem {
  id: string;
  title: string;
  url: string;
  platform: PlatformType;
  currentTime: number;
  duration: number;
  completed: boolean;
  starred?: boolean;
  collectionId: string | null;
  tags: string[];
  notes: TimestampNote[];
  updatedAt: string;
  createdAt: string;
}

export interface SnapshotEntry {
  itemId: string;
  title: string;
  url: string;
  platform: PlatformType;
  currentTime: number;
  duration: number;
  tags: string[];
  noteCount: number;
}

export interface TabSnapshot {
  id: string;
  name: string;
  createdAt: string;
  entries: SnapshotEntry[];
  collapsed?: boolean;
  locked?: boolean;
  starred?: boolean;
  collectionId?: string | null;
}

export interface Collection {
  id: string;
  name: string;
  description?: string;
  color?: string;
  starred?: boolean;
}

export interface ActiveTab {
  id: string;
  title: string;
  url: string;
  platform: PlatformType;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  autoTrack: boolean;
  collectionId: string | null;
  tags: string[];
  lastSavedTime: number | null;
  lastSavedAt: string | null;
}

export interface SyncPreferences {
  autoSaveInterval: AutoSaveInterval;
  clearDeckOnSnapshot: boolean;
  lastExportAt: string | null;
  lastAutoSaveAt: string | null;
  accentColor: AccentPreset;
  density: ViewDensity;
  simpleLayout: SimpleLayout;
  showDomain: boolean;
  showProgressBar: boolean;
  keepGroupOnRestore: boolean;
  autoDedupe: boolean;
}

export interface CueMarkState {
  version: 1;
  collections: Collection[];
  items: TimelineItem[];
  snapshots: TabSnapshot[];
  activeTabs: ActiveTab[];
  preferences: SyncPreferences;
  hasSampleData: boolean;
}

export interface ImportPayload {
  version: number;
  exportedAt?: string;
  collections?: Collection[];
  items?: TimelineItem[];
  snapshots?: TabSnapshot[];
}

export interface ImportDiffSummary {
  newItems: number;
  updatedNewer: number;
  unchangedOrOlder: number;
  newSnapshots: number;
  newCollections: number;
  totalIncomingItems: number;
  payload: ImportPayload;
}
