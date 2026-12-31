/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppWindow, Check, Download, Layers, Link2, Menu, X } from 'lucide-react';
import { AddTabModal, type NewTabInput } from './components/AddTabModal';
import { DetailDrawer } from './components/DetailDrawer';
import { LibraryView } from './components/LibraryView';
import { LiveTrackerView } from './components/LiveTrackerView';
import { PopupPreviewModal } from './components/PopupPreviewModal';
import { Sidebar } from './components/Sidebar';
import { SimpleView } from './components/SimpleView';
import { SnapshotsView } from './components/SnapshotsView';
import { SyncExportView } from './components/SyncExportView';
import { buildExtensionZipBlob, triggerFileDownload } from './utils/extensionBuilder';
import type {
  AccentPreset,
  ActiveTab,
  AutoSaveInterval,
  CueMarkState,
  ImportPayload,
  NavView,
  SyncPreferences,
  TabSnapshot,
  TimelineItem,
} from './types/cuemark';
import {
  applyImportMerge,
  createEmptyState,
  createSampleState,
  loadState,
  saveState,
} from './utils/storage';
import {
  copyToClipboard,
  createId,
  detectPlatform,
  formatTime,
  normalizeUrlKey,
  parseShareHashPayload,
} from './utils/urlAndTime';

const ACCENT_HEX: Record<AccentPreset, { base: string; hover: string }> = {
  amber: { base: '#E8A317', hover: '#F2B431' },
  sky: { base: '#38BDF8', hover: '#7DD3FC' },
  emerald: { base: '#34D399', hover: '#6EE7B7' },
  rose: { base: '#F472B6', hover: '#F9A8D4' },
};

const VIEW_LABELS: Record<NavView, string> = {
  tracker: 'Live Tracker',
  snapshots: 'Snapshots',
  library: 'All Timelines',
  sync: 'Sync & Extension',
};

function upsertTimelineFromTab(items: TimelineItem[], tab: ActiveTab, now: string): TimelineItem[] {
  const key = normalizeUrlKey(tab.url);
  const idx = items.findIndex((it) => normalizeUrlKey(it.url) === key);
  const completed = tab.duration > 0 && tab.currentTime >= tab.duration * 0.95;

  if (idx >= 0) {
    const existing = items[idx];
    const next = [...items];
    next[idx] = {
      ...existing,
      title: tab.title || existing.title,
      currentTime: Math.floor(tab.currentTime),
      duration: Math.max(existing.duration, tab.duration),
      completed: existing.completed || completed,
      collectionId: tab.collectionId ?? existing.collectionId,
      tags: Array.from(new Set([...existing.tags, ...tab.tags])),
      updatedAt: now,
    };
    return next;
  }

  return [
    {
      id: createId('item'),
      title: tab.title,
      url: tab.url,
      platform: tab.platform,
      currentTime: Math.floor(tab.currentTime),
      duration: tab.duration,
      completed,
      collectionId: tab.collectionId,
      tags: tab.tags,
      notes: [],
      createdAt: now,
      updatedAt: now,
    },
    ...items,
  ];
}

export default function App() {
  const [edition, setEdition] = useState<'simple' | 'pro'>(() => {
    try {
      return window.localStorage.getItem('pausetab_edition_v1') === 'pro' ? 'pro' : 'simple';
    } catch {
      return 'simple';
    }
  });
  const [state, setState] = useState<CueMarkState>(() => loadState());
  const [activeView, setActiveView] = useState<NavView>('tracker');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [countdown, setCountdown] = useState<number>(() => {
    const initial = loadState().preferences.autoSaveInterval;
    return initial > 0 ? initial : 10;
  });
  const [incomingShareItem, setIncomingShareItem] = useState<TimelineItem | null>(null);
  const [toast, setToast] = useState<{ message: string; id: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast({ message, id: Date.now() });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  }, []);

  // Persist to localStorage on state changes
  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    try {
      window.localStorage.setItem('pausetab_edition_v1', edition);
    } catch {
      // ignore storage errors
    }
  }, [edition]);

  // Sync user-selected accent color to CSS custom properties
  useEffect(() => {
    const preset = ACCENT_HEX[state.preferences.accentColor] ?? ACCENT_HEX.amber;
    document.documentElement.style.setProperty('--cue-accent', preset.base);
    document.documentElement.style.setProperty('--cue-accent-hover', preset.hover);
  }, [state.preferences.accentColor]);

  // Detect portable CueMark share hash link (#import=...) on mount
  useEffect(() => {
    const parsed = parseShareHashPayload(window.location.hash);
    if (parsed) {
      setIncomingShareItem(parsed);
    }
  }, []);

  // Escape closes drawers and modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedItemId(null);
        setPopupOpen(false);
        setAddModalOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Keep countdown reset when interval preference changes
  const intervalPref = state.preferences.autoSaveInterval;
  useEffect(() => {
    setCountdown(intervalPref > 0 ? intervalPref : 0);
  }, [intervalPref]);

  // 1-second ticker for playing active simulator tabs + auto-save countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((prev) => {
        const hasPlaying = prev.activeTabs.some((t) => t.isPlaying && t.currentTime < t.duration);
        if (!hasPlaying) return prev;
        return {
          ...prev,
          activeTabs: prev.activeTabs.map((t) => {
            if (!t.isPlaying) return t;
            const nextTime = Math.min(t.duration, t.currentTime + 1);
            return {
              ...t,
              currentTime: nextTime,
              isPlaying: nextTime < t.duration,
            };
          }),
        };
      });

      if (intervalPref > 0) {
        setCountdown((prevCount) => {
          if (prevCount <= 1) {
            // Trigger silent auto-save for dirty auto-tracked tabs
            setState((prev) => {
              const dirty = prev.activeTabs.filter(
                (t) =>
                  t.autoTrack &&
                  (t.lastSavedTime === null || Math.abs(Math.floor(t.currentTime) - t.lastSavedTime) >= 1)
              );
              if (dirty.length === 0) return prev;
              const now = new Date().toISOString();
              let nextItems = prev.items;
              for (const tab of dirty) {
                nextItems = upsertTimelineFromTab(nextItems, tab, now);
              }
              const dirtyIds = new Set(dirty.map((d) => d.id));
              return {
                ...prev,
                items: nextItems,
                activeTabs: prev.activeTabs.map((t) =>
                  dirtyIds.has(t.id)
                    ? { ...t, lastSavedTime: Math.floor(t.currentTime), lastSavedAt: now }
                    : t
                ),
                preferences: {
                  ...prev.preferences,
                  lastAutoSaveAt: now,
                },
              };
            });
            return intervalPref;
          }
          return prevCount - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [intervalPref]);

  const handleCopy = useCallback(
    async (text: string, label: string) => {
      const ok = await copyToClipboard(text);
      showToast(ok ? label : 'Could not access clipboard');
    },
    [showToast]
  );

  // Derived sidebar counts & tags
  const counts = useMemo(() => {
    const byCollection: Record<string, number> = {};
    for (const item of state.items) {
      if (item.collectionId) {
        byCollection[item.collectionId] = (byCollection[item.collectionId] ?? 0) + 1;
      }
    }
    return {
      activeTabs: state.activeTabs.length,
      snapshots: state.snapshots.length,
      items: state.items.length,
      byCollection,
    };
  }, [state.activeTabs.length, state.snapshots.length, state.items]);

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of state.items) {
      for (const tag of it.tags) {
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [state.items]);

  const selectedItem = useMemo(
    () => state.items.find((it) => it.id === selectedItemId) ?? null,
    [state.items, selectedItemId]
  );

  // Active tab handlers
  const handleTogglePlay = (tabId: string) => {
    setState((prev) => ({
      ...prev,
      activeTabs: prev.activeTabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              isPlaying: !t.isPlaying,
              currentTime: !t.isPlaying && t.currentTime >= t.duration ? 0 : t.currentTime,
            }
          : t
      ),
    }));
  };

  const handleScrubTab = (tabId: string, seconds: number) => {
    setState((prev) => ({
      ...prev,
      activeTabs: prev.activeTabs.map((t) =>
        t.id === tabId ? { ...t, currentTime: Math.max(0, Math.min(t.duration, seconds)) } : t
      ),
    }));
  };

  const handleToggleAutoTrack = (tabId: string) => {
    setState((prev) => ({
      ...prev,
      activeTabs: prev.activeTabs.map((t) =>
        t.id === tabId ? { ...t, autoTrack: !t.autoTrack } : t
      ),
    }));
  };

  const handleSaveSingleTab = (tabId: string) => {
    const tab = state.activeTabs.find((t) => t.id === tabId);
    if (!tab) return;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      items: upsertTimelineFromTab(prev.items, tab, now),
      activeTabs: prev.activeTabs.map((t) =>
        t.id === tabId
          ? { ...t, lastSavedTime: Math.floor(t.currentTime), lastSavedAt: now }
          : t
      ),
      preferences: { ...prev.preferences, lastAutoSaveAt: now },
    }));
    showToast(`Saved at ${formatTime(tab.currentTime)}`);
  };

  const handleSaveAllSnapshot = () => {
    if (state.activeTabs.length === 0) {
      showToast('No open tabs to snapshot');
      return;
    }
    const now = new Date().toISOString();
    const label = new Date().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    setState((prev) => {
      let nextItems = prev.items;
      const entries = prev.activeTabs.map((tab) => {
        nextItems = upsertTimelineFromTab(nextItems, tab, now);
        const match = nextItems.find((it) => normalizeUrlKey(it.url) === normalizeUrlKey(tab.url));
        return {
          itemId: match?.id ?? createId('item'),
          title: tab.title,
          url: tab.url,
          platform: tab.platform,
          currentTime: Math.floor(tab.currentTime),
          duration: tab.duration,
          tags: tab.tags,
          noteCount: match?.notes.length ?? 0,
        };
      });

      const snapshot: TabSnapshot = {
        id: createId('snap'),
        name: `Session · ${label}`,
        createdAt: now,
        collapsed: false,
        entries,
      };

      const shouldClear = prev.preferences.clearDeckOnSnapshot;
      return {
        ...prev,
        items: nextItems,
        snapshots: [snapshot, ...prev.snapshots],
        activeTabs: shouldClear
          ? []
          : prev.activeTabs.map((t) => ({
              ...t,
              lastSavedTime: Math.floor(t.currentTime),
              lastSavedAt: now,
            })),
        preferences: { ...prev.preferences, lastAutoSaveAt: now },
      };
    });

    showToast(
      `Captured ${state.activeTabs.length} ${state.activeTabs.length === 1 ? 'tab' : 'tabs'} into snapshot`
    );
    if (state.preferences.clearDeckOnSnapshot) {
      setActiveView('snapshots');
    }
  };

  const handleRemoveTab = (tabId: string) => {
    setState((prev) => ({
      ...prev,
      activeTabs: prev.activeTabs.filter((t) => t.id !== tabId),
    }));
  };

  // Add tab / timeline modal submit
  const handleAddMedia = (input: NewTabInput) => {
    const now = new Date().toISOString();
    const platform = detectPlatform(input.url);
    const key = normalizeUrlKey(input.url);

    setState((prev) => {
      const existingIdx = prev.items.findIndex((it) => normalizeUrlKey(it.url) === key);
      let nextItems = [...prev.items];

      if (existingIdx >= 0) {
        const ex = nextItems[existingIdx];
        const nextNotes = input.initialNote
          ? [
              ...ex.notes,
              {
                id: createId('note'),
                timeSeconds: input.currentTime,
                text: input.initialNote,
                createdAt: now,
              },
            ]
          : ex.notes;
        nextItems[existingIdx] = {
          ...ex,
          title: input.title || ex.title,
          currentTime: input.currentTime,
          duration: input.duration,
          completed: input.currentTime >= input.duration * 0.95,
          collectionId: input.collectionId ?? ex.collectionId,
          tags: Array.from(new Set([...ex.tags, ...input.tags])),
          notes: nextNotes,
          updatedAt: now,
        };
      } else {
        nextItems = [
          {
            id: createId('item'),
            title: input.title,
            url: input.url,
            platform,
            currentTime: input.currentTime,
            duration: input.duration,
            completed: input.currentTime >= input.duration * 0.95,
            collectionId: input.collectionId,
            tags: input.tags,
            notes: input.initialNote
              ? [
                  {
                    id: createId('note'),
                    timeSeconds: input.currentTime,
                    text: input.initialNote,
                    createdAt: now,
                  },
                ]
              : [],
            createdAt: now,
            updatedAt: now,
          },
          ...nextItems,
        ];
      }

      let nextActiveTabs = prev.activeTabs;
      if (input.addToActiveDeck) {
        const existingTabIdx = prev.activeTabs.findIndex((t) => normalizeUrlKey(t.url) === key);
        const newTab: ActiveTab = {
          id: existingTabIdx >= 0 ? prev.activeTabs[existingTabIdx].id : createId('tab'),
          title: input.title,
          url: input.url,
          platform,
          currentTime: input.currentTime,
          duration: input.duration,
          isPlaying: false,
          autoTrack: true,
          collectionId: input.collectionId,
          tags: input.tags,
          lastSavedTime: input.currentTime,
          lastSavedAt: now,
        };
        if (existingTabIdx >= 0) {
          nextActiveTabs = [...prev.activeTabs];
          nextActiveTabs[existingTabIdx] = newTab;
        } else {
          nextActiveTabs = [newTab, ...prev.activeTabs];
        }
      }

      return {
        ...prev,
        items: nextItems,
        activeTabs: nextActiveTabs,
        preferences: { ...prev.preferences, lastAutoSaveAt: now },
      };
    });

    showToast(`Saved "${input.title}" at ${formatTime(input.currentTime)}`);
  };

  // Inspect item by URL (creates item if not yet saved)
  const handleInspectByUrl = (url: string) => {
    const key = normalizeUrlKey(url);
    const existing = state.items.find((it) => normalizeUrlKey(it.url) === key);
    if (existing) {
      setSelectedItemId(existing.id);
      return;
    }
    const active = state.activeTabs.find((t) => normalizeUrlKey(t.url) === key);
    if (active) {
      const now = new Date().toISOString();
      const newItemId = createId('item');
      setState((prev) => ({
        ...prev,
        items: [
          {
            id: newItemId,
            title: active.title,
            url: active.url,
            platform: active.platform,
            currentTime: Math.floor(active.currentTime),
            duration: active.duration,
            completed: active.currentTime >= active.duration * 0.95,
            collectionId: active.collectionId,
            tags: active.tags,
            notes: [],
            createdAt: now,
            updatedAt: now,
          },
          ...prev.items,
        ],
      }));
      setSelectedItemId(newItemId);
    }
  };

  // Item CRUD
  const handleUpdateItem = (itemId: string, patch: Partial<TimelineItem>) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const target = prev.items.find((i) => i.id === itemId);
      const nextItems = prev.items.map((it) =>
        it.id === itemId ? { ...it, ...patch, updatedAt: now } : it
      );

      // Sync position updates back into matching active tab if present
      let nextActiveTabs = prev.activeTabs;
      if (target && (patch.currentTime !== undefined || patch.title !== undefined || patch.duration !== undefined)) {
        const key = normalizeUrlKey(target.url);
        nextActiveTabs = prev.activeTabs.map((t) =>
          normalizeUrlKey(t.url) === key
            ? {
                ...t,
                title: patch.title ?? t.title,
                currentTime: patch.currentTime ?? t.currentTime,
                duration: patch.duration ?? t.duration,
                lastSavedTime: Math.floor(patch.currentTime ?? t.currentTime),
                lastSavedAt: now,
              }
            : t
        );
      }

      return { ...prev, items: nextItems, activeTabs: nextActiveTabs };
    });
  };

  const handleToggleComplete = (itemId: string) => {
    const item = state.items.find((i) => i.id === itemId);
    if (!item) return;
    handleUpdateItem(itemId, { completed: !item.completed });
  };

  const handleDeleteItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== itemId),
    }));
    showToast('Deleted timeline');
  };

  const handleAddNote = (itemId: string, timeSeconds: number, text: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              notes: [
                ...it.notes,
                { id: createId('note'), timeSeconds: Math.floor(timeSeconds), text, createdAt: now },
              ],
              updatedAt: now,
            }
          : it
      ),
    }));
    showToast(`Pinned note at ${formatTime(timeSeconds)}`);
  };

  const handleDeleteNote = (itemId: string, noteId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              notes: it.notes.filter((n) => n.id !== noteId),
              updatedAt: new Date().toISOString(),
            }
          : it
      ),
    }));
  };

  // Collection CRUD
  const handleAddCollection = (name: string, color = '#E8A317') => {
    const col = { id: createId('col'), name, color, starred: false };
    setState((prev) => ({ ...prev, collections: [...prev.collections, col] }));
    showToast(`Created folder "${name}"`);
  };

  const handleToggleStarCollection = (collectionId: string) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.map((c) =>
        c.id === collectionId ? { ...c, starred: !c.starred } : c
      ),
    }));
  };

  const handleDeleteCollection = (collectionId: string) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.filter((c) => c.id !== collectionId),
      items: prev.items.map((it) =>
        it.collectionId === collectionId ? { ...it, collectionId: null } : it
      ),
    }));
    if (selectedCollectionId === collectionId) setSelectedCollectionId(null);
    showToast('Removed folder');
  };

  const handleToggleStarItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.id === itemId ? { ...it, starred: !it.starred } : it
      ),
    }));
  };

  const handleAssignCollection = (itemId: string, collectionId: string | null) => {
    handleUpdateItem(itemId, { collectionId });
  };

  const handleRemoveDuplicates = () => {
    let removed = 0;
    setState((prev) => {
      const byKey = new Map<string, TimelineItem>();
      for (const item of prev.items) {
        const key = normalizeUrlKey(item.url);
        const existing = byKey.get(key);
        if (!existing) {
          byKey.set(key, item);
          continue;
        }
        removed += 1;
        const newer =
          new Date(item.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()
            ? item
            : existing;
        const older = newer === item ? existing : item;
        const noteKeys = new Set(newer.notes.map((n) => `${n.timeSeconds}|${n.text}`));
        const mergedNotes = [
          ...newer.notes,
          ...older.notes.filter((n) => !noteKeys.has(`${n.timeSeconds}|${n.text}`)),
        ];
        byKey.set(key, {
          ...newer,
          starred: Boolean(newer.starred || older.starred),
          tags: Array.from(new Set([...newer.tags, ...older.tags])),
          notes: mergedNotes,
        });
      }
      if (removed === 0) return prev;
      return { ...prev, items: Array.from(byKey.values()) };
    });
    showToast(removed > 0 ? `Removed ${removed} duplicate ${removed === 1 ? 'entry' : 'entries'}` : 'No duplicates found');
  };

  const handleUpdatePreferences = (patch: Partial<SyncPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  };

  // Snapshot handlers
  const handleToggleCollapseSnapshot = (snapshotId: string) => {
    setState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.map((s) =>
        s.id === snapshotId ? { ...s, collapsed: !s.collapsed } : s
      ),
    }));
  };

  const handleRenameSnapshot = (snapshotId: string, name: string) => {
    setState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.map((s) => (s.id === snapshotId ? { ...s, name } : s)),
    }));
  };

  const handleToggleStarSnapshot = (snapshotId: string) => {
    setState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.map((s) =>
        s.id === snapshotId ? { ...s, starred: !s.starred } : s
      ),
    }));
  };

  const handleToggleLockSnapshot = (snapshotId: string) => {
    setState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.map((s) =>
        s.id === snapshotId ? { ...s, locked: !s.locked } : s
      ),
    }));
  };

  const handleRemoveSnapshotDuplicates = (snapshotId: string) => {
    let removed = 0;
    setState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.map((s) => {
        if (s.id !== snapshotId || s.locked) return s;
        const seen = new Set<string>();
        const deduped = s.entries.filter((e) => {
          const k = normalizeUrlKey(e.url);
          if (seen.has(k)) {
            removed += 1;
            return false;
          }
          seen.add(k);
          return true;
        });
        return { ...s, entries: deduped };
      }),
    }));
    showToast(removed > 0 ? `Removed ${removed} duplicate ${removed === 1 ? 'tab' : 'tabs'}` : 'No duplicates found');
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    const snap = state.snapshots.find((s) => s.id === snapshotId);
    if (!snap) return;
    setState((prev) => {
      const existingKeys = new Set(prev.activeTabs.map((t) => normalizeUrlKey(t.url)));
      const restored: ActiveTab[] = [];
      for (const entry of snap.entries) {
        const key = normalizeUrlKey(entry.url);
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          restored.push({
            id: createId('tab'),
            title: entry.title,
            url: entry.url,
            platform: entry.platform,
            currentTime: entry.currentTime,
            duration: entry.duration,
            isPlaying: false,
            autoTrack: true,
            collectionId: null,
            tags: entry.tags,
            lastSavedTime: entry.currentTime,
            lastSavedAt: snap.createdAt,
          });
        }
      }
      const removeAfter = !snap.locked && !prev.preferences.keepGroupOnRestore;
      return {
        ...prev,
        activeTabs: [...restored, ...prev.activeTabs],
        snapshots: removeAfter
          ? prev.snapshots.filter((s) => s.id !== snapshotId)
          : prev.snapshots,
      };
    });
    setActiveView('tracker');
    showToast(`Restored "${snap.name}" to Live Tracker`);
  };

  const handleDeleteSnapshot = (snapshotId: string) => {
    const target = state.snapshots.find((s) => s.id === snapshotId);
    if (target?.locked) {
      showToast('Unlock snapshot before deleting');
      return;
    }
    setState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.filter((s) => s.id !== snapshotId),
    }));
    showToast('Deleted snapshot');
  };

  const handleRemoveSnapshotEntry = (snapshotId: string, index: number) => {
    setState((prev) => ({
      ...prev,
      snapshots: prev.snapshots
        .map((s) =>
          s.id === snapshotId && !s.locked
            ? { ...s, entries: s.entries.filter((_, idx) => idx !== index) }
            : s
        )
        .filter((s) => s.entries.length > 0),
    }));
  };

  // Sync handlers
  const handleApplyImport = (payload: ImportPayload, mode: 'merge' | 'replace') => {
    setState((prev) => applyImportMerge(prev, payload, mode));
    showToast(mode === 'merge' ? 'Merged backup (latest timestamps kept)' : 'Replaced workspace with backup');
  };

  const handleAcceptShareImport = () => {
    if (!incomingShareItem) return;
    setState((prev) =>
      applyImportMerge(prev, { version: 1, items: [incomingShareItem] }, 'merge')
    );
    setIncomingShareItem(null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setActiveView('library');
    showToast(`Imported "${incomingShareItem.title}" at ${formatTime(incomingShareItem.currentTime)}`);
  };

  const handleDismissShareImport = () => {
    setIncomingShareItem(null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  };

  const handleQuickSimpleSave = (
    url: string,
    title: string,
    timeSeconds: number,
    collectionId: string | null = null
  ) => {
    handleAddMedia({
      title,
      url,
      currentTime: timeSeconds,
      duration: Math.max(2700, timeSeconds + 600),
      collectionId,
      tags: [],
      addToActiveDeck: false,
    });
  };

  const isFirefoxBrowser =
    typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent);

  const handleDownloadHeaderExtension = async () => {
    const target = isFirefoxBrowser ? 'firefox' : 'chrome';
    const blob = await buildExtensionZipBlob('simple', target);
    const filename =
      target === 'firefox'
        ? 'continuetab-simple-firefox-extension.zip'
        : 'continuetab-simple-extension.zip';
    triggerFileDownload(blob, filename);
    showToast(
      target === 'firefox'
        ? 'Downloaded Firefox MV3 add-on (background.scripts)'
        : 'Downloaded Chrome MV3 extension (.zip)'
    );
  };

  const editionSwitch = (
    <div
      role="group"
      aria-label="Switch between Simple and Pro editions"
      className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#13161C] border border-[#242934] shrink-0"
    >
      <button
        type="button"
        onClick={() => setEdition('simple')}
        className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
          edition === 'simple'
            ? 'bg-[#1A1E26] text-[#EEF0F4]'
            : 'text-[#6B7382] hover:text-[#EEF0F4]'
        }`}
      >
        Simple
      </button>
      <button
        type="button"
        onClick={() => setEdition('pro')}
        className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
          edition === 'pro'
            ? 'bg-[#1A1E26] text-[#E8A317]'
            : 'text-[#6B7382] hover:text-[#EEF0F4]'
        }`}
      >
        Pro
      </button>
    </div>
  );

  if (edition === 'simple') {
    return (
      <div className="min-h-screen flex flex-col bg-[#0C0E12] text-[#EEF0F4]">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-[#242934] bg-[#0C0E12]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
              <rect x="2" y="3" width="20" height="18" rx="4" fill="#1A1E26" stroke="#323948" strokeWidth="1.5" />
              <rect x="6.5" y="7" width="2.75" height="10" rx="1" fill="#E8A317" />
              <path d="M11.5 7.5L18 12L11.5 16.5V7.5Z" fill="#EEF0F4" />
            </svg>
            <span className="font-display text-[15px] font-semibold tracking-tight text-[#EEF0F4]">
              ContinueTab
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {editionSwitch}
            <button
              type="button"
              onClick={handleDownloadHeaderExtension}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#242934] bg-[#13161C] text-[12px] font-medium text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#E8A317]" />
              {isFirefoxBrowser ? 'Get for Firefox' : 'Get for Chrome'}
            </button>
          </div>
        </header>

        {incomingShareItem && (
          <div className="w-full max-w-[680px] mx-auto px-4 sm:px-6 pt-5">
            <div className="rounded-lg border border-[#E8A317]/40 bg-[#13161C] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Link2 className="w-4 h-4 text-[#E8A317] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#EEF0F4] truncate">
                    Shared link: {incomingShareItem.title}
                  </p>
                  <p className="text-[12px] text-[#9AA3B2] font-mono tabular-nums">
                    {formatTime(incomingShareItem.currentTime)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleAcceptShareImport}
                  className="px-3 py-1.5 rounded-md bg-[#E8A317] text-[#0C0E12] text-[12px] font-semibold hover:bg-[#F2B431]"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={handleDismissShareImport}
                  aria-label="Dismiss shared link"
                  className="p-1.5 rounded text-[#6B7382] hover:text-[#EEF0F4]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1">
          <SimpleView
            state={state}
            activeTabs={state.activeTabs}
            onQuickSave={handleQuickSimpleSave}
            onSaveAllTabs={handleSaveAllSnapshot}
            onDeleteItem={handleDeleteItem}
            onUpdateTime={(id, sec) => handleUpdateItem(id, { currentTime: sec })}
            onToggleStarItem={handleToggleStarItem}
            onAssignCollection={handleAssignCollection}
            onAddCollection={handleAddCollection}
            onDeleteCollection={handleDeleteCollection}
            onToggleStarCollection={handleToggleStarCollection}
            onRemoveDuplicates={handleRemoveDuplicates}
            onUpdatePreferences={handleUpdatePreferences}
            onCopy={(text, label) => handleCopy(text, label)}
            onNotify={showToast}
            onImportMerge={(payload) => handleApplyImport(payload, 'merge')}
            onExported={() => {
              setState((prev) => ({
                ...prev,
                preferences: { ...prev.preferences, lastExportAt: new Date().toISOString() },
              }));
              showToast('Exported JSON backup');
            }}
            onSwitchToPro={() => setEdition('pro')}
          />
        </main>

        {toast && (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-[60] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1E26] border border-[#323948] text-[13px] font-medium text-[#EEF0F4] shadow-xl"
          >
            <Check className="w-4 h-4 text-[#E8A317]" />
            <span>{toast.message}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#0C0E12] text-[#EEF0F4]">
      <Sidebar
        activeView={activeView}
        selectedCollectionId={selectedCollectionId}
        selectedTag={selectedTag}
        collections={state.collections}
        allTags={allTags}
        counts={counts}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectView={setActiveView}
        onSelectCollection={setSelectedCollectionId}
        onSelectTag={setSelectedTag}
        onAddCollection={handleAddCollection}
        onDeleteCollection={handleDeleteCollection}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, edition switch + compact actions on right */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-8 border-b border-[#242934] bg-[#0C0E12]/90 backdrop-blur-md flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-md text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-[13px] min-w-0 whitespace-nowrap">
              <span className="text-[#6B7382] hidden sm:inline">ContinueTab Pro</span>
              <span className="text-[#6B7382] hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-[#EEF0F4] truncate">
                {VIEW_LABELS[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {editionSwitch}
            <button
              type="button"
              onClick={() => setPopupOpen(true)}
              aria-label="Open extension popup preview"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#242934] bg-[#13161C] text-[12px] font-medium text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors whitespace-nowrap shrink-0"
            >
              <AppWindow className="w-3.5 h-3.5 text-[#9AA3B2]" />
              <span className="hidden md:inline">Popup preview</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAllSnapshot}
              disabled={state.activeTabs.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#E8A317] text-[#0C0E12] text-[12px] font-semibold hover:bg-[#F2B431] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Save all tabs</span>
              <span className="sm:hidden">Save</span>
            </button>
          </div>
        </header>

        {/* Incoming share link import banner */}
        {incomingShareItem && (
          <div className="mx-4 sm:mx-8 mt-5 rounded-lg border border-[#E8A317]/40 bg-[#13161C] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Link2 className="w-4 h-4 text-[#E8A317] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#EEF0F4] truncate">
                  Shared timeline ready to import: {incomingShareItem.title}
                </p>
                <p className="text-[12px] text-[#9AA3B2] font-mono tabular-nums">
                  {formatTime(incomingShareItem.currentTime)} / {formatTime(incomingShareItem.duration)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleAcceptShareImport}
                className="px-3 py-1.5 rounded-md bg-[#E8A317] text-[#0C0E12] text-[12px] font-semibold hover:bg-[#F2B431]"
              >
                Import timeline
              </button>
              <button
                type="button"
                onClick={handleDismissShareImport}
                aria-label="Dismiss shared timeline"
                className="p-1.5 rounded text-[#6B7382] hover:text-[#EEF0F4]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 py-8">
          {activeView === 'tracker' && (
            <LiveTrackerView
              activeTabs={state.activeTabs}
              savedItems={state.items}
              autoSaveInterval={state.preferences.autoSaveInterval}
              countdownSeconds={countdown}
              clearDeckOnSnapshot={state.preferences.clearDeckOnSnapshot}
              lastAutoSaveAt={state.preferences.lastAutoSaveAt}
              onChangeInterval={(val: AutoSaveInterval) =>
                setState((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, autoSaveInterval: val },
                }))
              }
              onToggleClearOnSnapshot={(val) =>
                setState((prev) => ({
                  ...prev,
                  preferences: { ...prev.preferences, clearDeckOnSnapshot: val },
                }))
              }
              onTogglePlay={handleTogglePlay}
              onScrubTab={handleScrubTab}
              onToggleAutoTrack={handleToggleAutoTrack}
              onSaveSingleTab={handleSaveSingleTab}
              onSaveAllSnapshot={handleSaveAllSnapshot}
              onRemoveTab={handleRemoveTab}
              onCopyLink={(url, label) => handleCopy(url, label ?? 'Copied resume link')}
              onOpenAddTab={() => setAddModalOpen(true)}
              onInspectByUrl={handleInspectByUrl}
            />
          )}

          {activeView === 'snapshots' && (
            <SnapshotsView
              snapshots={state.snapshots}
              keepGroupOnRestore={state.preferences.keepGroupOnRestore}
              onToggleCollapse={handleToggleCollapseSnapshot}
              onRenameSnapshot={handleRenameSnapshot}
              onToggleStarSnapshot={handleToggleStarSnapshot}
              onToggleLockSnapshot={handleToggleLockSnapshot}
              onRemoveSnapshotDuplicates={handleRemoveSnapshotDuplicates}
              onRestoreSnapshot={handleRestoreSnapshot}
              onDeleteSnapshot={handleDeleteSnapshot}
              onRemoveEntry={handleRemoveSnapshotEntry}
              onCopyLinks={(text, label) => handleCopy(text, label)}
              onInspectByUrl={handleInspectByUrl}
              onGoToTracker={() => setActiveView('tracker')}
            />
          )}

          {activeView === 'library' && (
            <LibraryView
              items={state.items}
              collections={state.collections}
              selectedCollectionId={selectedCollectionId}
              selectedTag={selectedTag}
              onClearScopeFilters={() => {
                setSelectedCollectionId(null);
                setSelectedTag(null);
              }}
              onSelectItem={(id) => setSelectedItemId(id)}
              onToggleComplete={handleToggleComplete}
              onDeleteItem={handleDeleteItem}
              onCopyLink={(url, label) => handleCopy(url, label)}
              onOpenAddItem={() => setAddModalOpen(true)}
            />
          )}

          {activeView === 'sync' && (
            <SyncExportView
              state={state}
              onUpdatePreferences={handleUpdatePreferences}
              onExportCompleted={() => {
                setState((prev) => ({
                  ...prev,
                  preferences: {
                    ...prev.preferences,
                    lastExportAt: new Date().toISOString(),
                  },
                }));
                showToast('Exported JSON backup');
              }}
              onApplyImport={handleApplyImport}
              onResetEmpty={() => {
                setState(createEmptyState());
                setSelectedCollectionId(null);
                setSelectedTag(null);
                setSelectedItemId(null);
                showToast('Cleared local browser storage');
              }}
              onRestoreSamples={() => {
                setState(createSampleState());
                setSelectedCollectionId(null);
                setSelectedTag(null);
                showToast('Loaded starter examples');
              }}
              onCopy={(text, label) => handleCopy(text, label)}
            />
          )}
        </main>
      </div>

      {/* Overlays */}
      <DetailDrawer
        item={selectedItem}
        collections={state.collections}
        onClose={() => setSelectedItemId(null)}
        onUpdateItem={handleUpdateItem}
        onDeleteItem={handleDeleteItem}
        onAddNote={handleAddNote}
        onDeleteNote={handleDeleteNote}
        onCopy={(text, label) => handleCopy(text, label)}
      />

      <PopupPreviewModal
        open={popupOpen}
        items={state.items}
        activeTabs={state.activeTabs}
        onClose={() => setPopupOpen(false)}
        onSaveTopTab={() => {
          if (state.activeTabs[0]) handleSaveSingleTab(state.activeTabs[0].id);
        }}
        onSaveAllTabs={handleSaveAllSnapshot}
        onCopyLink={(url, label) => handleCopy(url, label)}
        onOpenExport={() => setActiveView('sync')}
      />

      <AddTabModal
        open={addModalOpen}
        collections={state.collections}
        defaultAddToDeck={activeView === 'tracker'}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleAddMedia}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[60] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1E26] border border-[#323948] text-[13px] font-medium text-[#EEF0F4] shadow-xl"
        >
          <Check className="w-4 h-4 text-[#E8A317]" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
