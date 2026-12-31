import type {
  ActiveTab,
  Collection,
  CueMarkState,
  ImportDiffSummary,
  ImportPayload,
  TabSnapshot,
  TimelineItem,
} from '../types/cuemark';
import { createId, detectPlatform, normalizeUrlKey, stripTimestampFromUrl, validateUrl } from './urlAndTime';

export const STORAGE_KEY = 'cuemark_state_v1';

function minutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60 * 1000).toISOString();
}

export function createSampleState(): CueMarkState {
  const collections: Collection[] = [
    { id: 'col_courses', name: 'Courses & Lectures', description: 'Long-form study videos and workshops', color: '#E8A317', starred: true },
    { id: 'col_docs', name: 'Documentaries', description: 'Films, essays, and deep dives', color: '#38BDF8', starred: false },
    { id: 'col_audio', name: 'Podcasts & Sets', description: 'Long listening sessions and live mixes', color: '#34D399', starred: false },
  ];

  const items: TimelineItem[] = [
    {
      id: 'item_yt_arch',
      title: 'Building Offline-First Web Apps — Full Systems Talk',
      url: 'https://www.youtube.com/watch?v=offline-first-systems',
      platform: 'youtube',
      currentTime: 2652, // 44:12
      duration: 5110, // 01:25:10
      completed: false,
      collectionId: 'col_courses',
      tags: ['architecture', 'local-first'],
      notes: [
        {
          id: 'n_1',
          timeSeconds: 854,
          text: 'CRDT vs last-write-wins timestamp conflict rules',
          createdAt: minutesAgo(95),
        },
        {
          id: 'n_2',
          timeSeconds: 2640,
          text: 'Paused before IndexedDB quota eviction strategies',
          createdAt: minutesAgo(14),
        },
      ],
      updatedAt: minutesAgo(14),
      createdAt: minutesAgo(260),
    },
    {
      id: 'item_vimeo_color',
      title: 'Color Grading Night Scenes in Resolve — Studio Session',
      url: 'https://vimeo.com/904182734',
      platform: 'vimeo',
      currentTime: 1128, // 18:48
      duration: 2490, // 41:30
      completed: false,
      collectionId: 'col_docs',
      tags: ['cinema', 'editing'],
      notes: [
        {
          id: 'n_3',
          timeSeconds: 615,
          text: 'Halation curve settings for practical streetlamps',
          createdAt: minutesAgo(120),
        },
      ],
      updatedAt: minutesAgo(42),
      createdAt: minutesAgo(400),
    },
    {
      id: 'item_spotify_design',
      title: 'Episode 148 — Designing Calm, High-Density Software',
      url: 'https://open.spotify.com/episode/calm-density-148',
      platform: 'spotify',
      currentTime: 3425, // 57:05
      duration: 4680, // 01:18:00
      completed: false,
      collectionId: 'col_audio',
      tags: ['design', 'commute'],
      notes: [
        {
          id: 'n_4',
          timeSeconds: 1890,
          text: 'Great quote on keyboard-first workflows vs menus',
          createdAt: minutesAgo(210),
        },
      ],
      updatedAt: minutesAgo(130),
      createdAt: minutesAgo(620),
    },
    {
      id: 'item_twitch_synth',
      title: 'Modular Ambient Live Patch & Recording Breakdown',
      url: 'https://www.twitch.tv/videos/2184930124',
      platform: 'twitch',
      currentTime: 5834, // 01:37:14
      duration: 9420, // 02:37:00
      completed: false,
      collectionId: 'col_audio',
      tags: ['audio', 'synth'],
      notes: [],
      updatedAt: minutesAgo(310),
      createdAt: minutesAgo(890),
    },
    {
      id: 'item_sc_tape',
      title: 'Late Night Dub & Tape Echo Archive Mix 04',
      url: 'https://soundcloud.com/studio-archives/dub-tape-mix-04',
      platform: 'soundcloud',
      currentTime: 3600,
      duration: 3640,
      completed: true,
      collectionId: 'col_audio',
      tags: ['focus', 'mix'],
      notes: [
        {
          id: 'n_5',
          timeSeconds: 2145,
          text: 'Track transition at 35:45 for studio playlist',
          createdAt: minutesAgo(1500),
        },
      ],
      updatedAt: minutesAgo(1440),
      createdAt: minutesAgo(2200),
    },
    {
      id: 'item_web_lecture',
      title: 'MIT OpenCourseWare — Audio Signal Processing Lab 06',
      url: 'https://ocw.mit.edu/courses/signal-processing/lecture-06.mp4',
      platform: 'web',
      currentTime: 1604, // 26:44
      duration: 3320, // 55:20
      completed: false,
      collectionId: 'col_courses',
      tags: ['dsp', 'lecture'],
      notes: [],
      updatedAt: minutesAgo(58),
      createdAt: minutesAgo(740),
    },
  ];

  const activeTabs: ActiveTab[] = [
    {
      id: 'tab_1',
      title: items[0].title,
      url: items[0].url,
      platform: items[0].platform,
      currentTime: items[0].currentTime,
      duration: items[0].duration,
      isPlaying: true,
      autoTrack: true,
      collectionId: items[0].collectionId,
      tags: items[0].tags,
      lastSavedTime: items[0].currentTime,
      lastSavedAt: items[0].updatedAt,
    },
    {
      id: 'tab_2',
      title: items[1].title,
      url: items[1].url,
      platform: items[1].platform,
      currentTime: items[1].currentTime,
      duration: items[1].duration,
      isPlaying: false,
      autoTrack: true,
      collectionId: items[1].collectionId,
      tags: items[1].tags,
      lastSavedTime: items[1].currentTime,
      lastSavedAt: items[1].updatedAt,
    },
    {
      id: 'tab_3',
      title: items[2].title,
      url: items[2].url,
      platform: items[2].platform,
      currentTime: items[2].currentTime,
      duration: items[2].duration,
      isPlaying: false,
      autoTrack: true,
      collectionId: items[2].collectionId,
      tags: items[2].tags,
      lastSavedTime: items[2].currentTime,
      lastSavedAt: items[2].updatedAt,
    },
  ];

  const snapshots: TabSnapshot[] = [
    {
      id: 'snap_evening',
      name: 'Evening Watch Queue',
      createdAt: minutesAgo(55),
      collapsed: false,
      entries: [
        {
          itemId: items[1].id,
          title: items[1].title,
          url: items[1].url,
          platform: items[1].platform,
          currentTime: items[1].currentTime,
          duration: items[1].duration,
          tags: items[1].tags,
          noteCount: items[1].notes.length,
        },
        {
          itemId: items[3].id,
          title: items[3].title,
          url: items[3].url,
          platform: items[3].platform,
          currentTime: items[3].currentTime,
          duration: items[3].duration,
          tags: items[3].tags,
          noteCount: items[3].notes.length,
        },
      ],
    },
    {
      id: 'snap_study',
      name: 'Weekend Study Session',
      createdAt: minutesAgo(1400),
      collapsed: false,
      entries: [
        {
          itemId: items[0].id,
          title: items[0].title,
          url: items[0].url,
          platform: items[0].platform,
          currentTime: 854,
          duration: items[0].duration,
          tags: items[0].tags,
          noteCount: 1,
        },
        {
          itemId: items[5].id,
          title: items[5].title,
          url: items[5].url,
          platform: items[5].platform,
          currentTime: items[5].currentTime,
          duration: items[5].duration,
          tags: items[5].tags,
          noteCount: 0,
        },
      ],
    },
  ];

  return {
    version: 1,
    collections,
    items,
    snapshots,
    activeTabs,
    preferences: {
      autoSaveInterval: 10,
      clearDeckOnSnapshot: false,
      lastExportAt: null,
      lastAutoSaveAt: minutesAgo(14),
      accentColor: 'amber',
      density: 'comfortable',
      simpleLayout: 'list',
      showDomain: true,
      showProgressBar: true,
      keepGroupOnRestore: true,
      autoDedupe: true,
    },
    hasSampleData: true,
  };
}

export function createEmptyState(): CueMarkState {
  return {
    version: 1,
    collections: [],
    items: [],
    snapshots: [],
    activeTabs: [],
    preferences: {
      autoSaveInterval: 10,
      clearDeckOnSnapshot: false,
      lastExportAt: null,
      lastAutoSaveAt: null,
      accentColor: 'amber',
      density: 'comfortable',
      simpleLayout: 'list',
      showDomain: true,
      showProgressBar: true,
      keepGroupOnRestore: true,
      autoDedupe: true,
    },
    hasSampleData: false,
  };
}

export function loadState(): CueMarkState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSampleState();
    const parsed = JSON.parse(raw) as Partial<CueMarkState>;
    if (!parsed || typeof parsed !== 'object') return createSampleState();
    const rawAccent = parsed.preferences?.accentColor;
    const accentColor =
      rawAccent === 'sky' || rawAccent === 'emerald' || rawAccent === 'rose' || rawAccent === 'amber'
        ? rawAccent
        : 'amber';
    return {
      version: 1,
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      items: Array.isArray(parsed.items) ? parsed.items : [],
      snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [],
      activeTabs: Array.isArray(parsed.activeTabs) ? parsed.activeTabs : [],
      preferences: {
        autoSaveInterval: [0, 5, 10, 30].includes(Number(parsed.preferences?.autoSaveInterval))
          ? (Number(parsed.preferences?.autoSaveInterval) as 0 | 5 | 10 | 30)
          : 10,
        clearDeckOnSnapshot: Boolean(parsed.preferences?.clearDeckOnSnapshot),
        lastExportAt: parsed.preferences?.lastExportAt ?? null,
        lastAutoSaveAt: parsed.preferences?.lastAutoSaveAt ?? null,
        accentColor,
        density: parsed.preferences?.density === 'compact' ? 'compact' : 'comfortable',
        simpleLayout: parsed.preferences?.simpleLayout === 'folders' ? 'folders' : 'list',
        showDomain: parsed.preferences?.showDomain ?? true,
        showProgressBar: parsed.preferences?.showProgressBar ?? true,
        keepGroupOnRestore: parsed.preferences?.keepGroupOnRestore ?? true,
        autoDedupe: parsed.preferences?.autoDedupe ?? true,
      },
      hasSampleData: Boolean(parsed.hasSampleData),
    };
  } catch {
    return createSampleState();
  }
}

export function saveState(state: CueMarkState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function buildExportJson(state: CueMarkState): string {
  const payload = {
    version: 1,
    app: 'ContinueTab',
    exportedAt: new Date().toISOString(),
    collections: state.collections,
    items: state.items,
    snapshots: state.snapshots,
  };
  return JSON.stringify(payload, null, 2);
}

/** Validates an imported JSON string and computes a merge preview diff against current state. */
export function parseAndDiffImport(
  jsonText: string,
  current: CueMarkState
): { diff?: ImportDiffSummary; error?: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { error: 'Invalid JSON syntax. Check for missing quotes or commas.' };
  }

  if (!raw || typeof raw !== 'object') {
    return { error: 'Backup file must be a JSON object.' };
  }

  const obj = raw as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items : null;
  if (!rawItems && !Array.isArray(obj.snapshots)) {
    return { error: 'No "items" or "snapshots" array found in this JSON file.' };
  }

  const normalizedItems: TimelineItem[] = [];
  for (const entry of rawItems ?? []) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const urlCheck = validateUrl(String(rec.url ?? ''));
    if (!urlCheck.valid) continue;
    const cleanUrl = stripTimestampFromUrl(urlCheck.normalized);
    const now = new Date().toISOString();
    const duration = Math.max(1, Number(rec.duration) || 3600);
    const currentTime = Math.max(0, Math.min(duration, Number(rec.currentTime) || 0));
    normalizedItems.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : createId('item'),
      title: String(rec.title || cleanUrl).slice(0, 200),
      url: cleanUrl,
      platform: detectPlatform(cleanUrl),
      currentTime,
      duration,
      completed: Boolean(rec.completed ?? currentTime >= duration * 0.95),
      collectionId: typeof rec.collectionId === 'string' ? rec.collectionId : null,
      tags: Array.isArray(rec.tags)
        ? rec.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim())
        : [],
      notes: Array.isArray(rec.notes)
        ? rec.notes
            .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object' && typeof n.text === 'string'))
            .map((n) => ({
              id: typeof n.id === 'string' ? n.id : createId('note'),
              timeSeconds: Math.max(0, Number(n.timeSeconds) || 0),
              text: String(n.text).slice(0, 300),
              createdAt: typeof n.createdAt === 'string' ? n.createdAt : now,
            }))
        : [],
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : now,
      createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : now,
    });
  }

  const normalizedCollections: Collection[] = Array.isArray(obj.collections)
    ? obj.collections
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && typeof c.name === 'string'))
        .map((c) => ({
          id: typeof c.id === 'string' ? c.id : createId('col'),
          name: String(c.name).trim().slice(0, 80),
          description: typeof c.description === 'string' ? c.description.slice(0, 160) : undefined,
        }))
        .filter((c) => c.name.length > 0)
    : [];

  const normalizedSnapshots: TabSnapshot[] = Array.isArray(obj.snapshots)
    ? obj.snapshots
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object' && Array.isArray(s.entries)))
        .map((s) => ({
          id: typeof s.id === 'string' ? s.id : createId('snap'),
          name: String(s.name || 'Imported Snapshot').slice(0, 120),
          createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
          collapsed: false,
          entries: (s.entries as Record<string, unknown>[])
            .filter((e) => Boolean(e && typeof e === 'object' && typeof e.url === 'string'))
            .map((e) => {
              const urlClean = stripTimestampFromUrl(String(e.url));
              return {
                itemId: typeof e.itemId === 'string' ? e.itemId : createId('item'),
                title: String(e.title || urlClean),
                url: urlClean,
                platform: detectPlatform(urlClean),
                currentTime: Math.max(0, Number(e.currentTime) || 0),
                duration: Math.max(1, Number(e.duration) || 3600),
                tags: Array.isArray(e.tags) ? e.tags.filter((t): t is string => typeof t === 'string') : [],
                noteCount: Math.max(0, Number(e.noteCount) || 0),
              };
            }),
        }))
    : [];

  const existingByKey = new Map<string, TimelineItem>();
  for (const item of current.items) {
    existingByKey.set(normalizeUrlKey(item.url), item);
  }

  let newItems = 0;
  let updatedNewer = 0;
  let unchangedOrOlder = 0;

  for (const inc of normalizedItems) {
    const existing = existingByKey.get(normalizeUrlKey(inc.url));
    if (!existing) {
      newItems += 1;
    } else if (new Date(inc.updatedAt).getTime() > new Date(existing.updatedAt).getTime()) {
      updatedNewer += 1;
    } else {
      unchangedOrOlder += 1;
    }
  }

  const existingSnapIds = new Set(current.snapshots.map((s) => s.id));
  const newSnapshots = normalizedSnapshots.filter((s) => !existingSnapIds.has(s.id)).length;

  const existingColIds = new Set(current.collections.map((c) => c.id));
  const newCollections = normalizedCollections.filter((c) => !existingColIds.has(c.id)).length;

  const payload: ImportPayload = {
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
    collections: normalizedCollections,
    items: normalizedItems,
    snapshots: normalizedSnapshots,
  };

  return {
    diff: {
      newItems,
      updatedNewer,
      unchangedOrOlder,
      newSnapshots,
      newCollections,
      totalIncomingItems: normalizedItems.length,
      payload,
    },
  };
}

export function applyImportMerge(
  current: CueMarkState,
  payload: ImportPayload,
  mode: 'merge' | 'replace'
): CueMarkState {
  if (mode === 'replace') {
    return {
      ...current,
      collections: payload.collections ?? [],
      items: payload.items ?? [],
      snapshots: payload.snapshots ?? [],
      hasSampleData: false,
    };
  }

  // Merge collections by id or case-insensitive name
  const mergedCollections = [...current.collections];
  const colIdMap = new Map<string, string>();
  for (const col of payload.collections ?? []) {
    const byId = mergedCollections.find((c) => c.id === col.id);
    const byName = mergedCollections.find((c) => c.name.toLowerCase() === col.name.toLowerCase());
    if (byId) {
      colIdMap.set(col.id, byId.id);
    } else if (byName) {
      colIdMap.set(col.id, byName.id);
    } else {
      mergedCollections.push(col);
      colIdMap.set(col.id, col.id);
    }
  }

  // Merge items by normalized URL, keeping newer timestamp and unioning notes/tags
  const mergedItems = [...current.items];
  const indexByKey = new Map<string, number>();
  mergedItems.forEach((it, idx) => indexByKey.set(normalizeUrlKey(it.url), idx));

  for (const inc of payload.items ?? []) {
    const key = normalizeUrlKey(inc.url);
    const mappedCollection = inc.collectionId ? colIdMap.get(inc.collectionId) ?? inc.collectionId : null;
    const existingIdx = indexByKey.get(key);

    if (existingIdx === undefined) {
      mergedItems.push({ ...inc, collectionId: mappedCollection });
      indexByKey.set(key, mergedItems.length - 1);
    } else {
      const existing = mergedItems[existingIdx];
      const incIsNewer = new Date(inc.updatedAt).getTime() > new Date(existing.updatedAt).getTime();

      const tagSet = new Set([...existing.tags, ...inc.tags]);
      const noteKeySet = new Set(existing.notes.map((n) => `${Math.floor(n.timeSeconds)}:${n.text.trim()}`));
      const combinedNotes = [...existing.notes];
      for (const note of inc.notes) {
        const nk = `${Math.floor(note.timeSeconds)}:${note.text.trim()}`;
        if (!noteKeySet.has(nk)) {
          combinedNotes.push(note);
          noteKeySet.add(nk);
        }
      }
      combinedNotes.sort((a, b) => a.timeSeconds - b.timeSeconds);

      mergedItems[existingIdx] = incIsNewer
        ? {
            ...existing,
            title: inc.title,
            currentTime: inc.currentTime,
            duration: Math.max(existing.duration, inc.duration),
            completed: inc.completed,
            collectionId: mappedCollection ?? existing.collectionId,
            tags: Array.from(tagSet),
            notes: combinedNotes,
            updatedAt: inc.updatedAt,
          }
        : {
            ...existing,
            duration: Math.max(existing.duration, inc.duration),
            tags: Array.from(tagSet),
            notes: combinedNotes,
          };
    }
  }

  // Merge snapshots by id
  const snapIds = new Set(current.snapshots.map((s) => s.id));
  const mergedSnapshots = [...current.snapshots];
  for (const snap of payload.snapshots ?? []) {
    if (!snapIds.has(snap.id)) {
      mergedSnapshots.push(snap);
      snapIds.add(snap.id);
    }
  }
  mergedSnapshots.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return {
    ...current,
    collections: mergedCollections,
    items: mergedItems,
    snapshots: mergedSnapshots,
    hasSampleData: false,
  };
}
