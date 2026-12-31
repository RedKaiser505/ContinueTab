import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Folder,
  FolderPlus,
  Layers,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AccentPreset,
  ActiveTab,
  Collection,
  CueMarkState,
  ImportPayload,
  SyncPreferences,
  TimelineItem,
} from '../types/cuemark';
import { buildExtensionZipBlob, triggerFileDownload } from '../utils/extensionBuilder';
import { buildExportJson, parseAndDiffImport } from '../utils/storage';
import {
  buildResumeUrl,
  extractTimestampFromUrl,
  formatTime,
  getDomainLabel,
  getProgressPercent,
  parseTimeInput,
  stripTimestampFromUrl,
  validateUrl,
} from '../utils/urlAndTime';
import { PlatformIcon } from './PlatformIcon';

const FOLDER_COLORS = ['#E8A317', '#38BDF8', '#34D399', '#F472B6', '#A78BFA', '#FB923C'];

const ACCENT_OPTIONS: { id: AccentPreset; label: string; hex: string }[] = [
  { id: 'amber', label: 'Amber', hex: '#E8A317' },
  { id: 'sky', label: 'Sky', hex: '#38BDF8' },
  { id: 'emerald', label: 'Emerald', hex: '#34D399' },
  { id: 'rose', label: 'Rose', hex: '#F472B6' },
];

interface SimpleViewProps {
  state: CueMarkState;
  activeTabs: ActiveTab[];
  onQuickSave: (url: string, title: string, timeSeconds: number, collectionId: string | null) => void;
  onSaveAllTabs: () => void;
  onDeleteItem: (itemId: string) => void;
  onUpdateTime: (itemId: string, seconds: number) => void;
  onToggleStarItem: (itemId: string) => void;
  onAssignCollection: (itemId: string, collectionId: string | null) => void;
  onAddCollection: (name: string, color: string) => void;
  onDeleteCollection: (collectionId: string) => void;
  onToggleStarCollection: (collectionId: string) => void;
  onRemoveDuplicates: () => void;
  onUpdatePreferences: (patch: Partial<SyncPreferences>) => void;
  onCopy: (text: string, label: string) => void;
  onNotify?: (message: string) => void;
  onImportMerge: (payload: ImportPayload) => void;
  onExported: () => void;
  onSwitchToPro: () => void;
}

export function SimpleView({
  state,
  activeTabs,
  onQuickSave,
  onSaveAllTabs,
  onDeleteItem,
  onUpdateTime,
  onToggleStarItem,
  onAssignCollection,
  onAddCollection,
  onDeleteCollection,
  onToggleStarCollection,
  onRemoveDuplicates,
  onUpdatePreferences,
  onCopy,
  onNotify,
  onImportMerge,
  onExported,
  onSwitchToPro,
}: SimpleViewProps) {
  const { preferences, collections } = state;
  const accentHex = ACCENT_OPTIONS.find((a) => a.id === preferences.accentColor)?.hex ?? '#E8A317';

  const [urlInput, setUrlInput] = useState('');
  const [timeInput, setTimeInput] = useState('');
  const [targetFolderId, setTargetFolderId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterFolder, setFilterFolder] = useState<string>('all'); // 'all' | 'starred' | 'unfiled' | col.id
  const [showCustomize, setShowCustomize] = useState(false);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[0]);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTimeValue, setEditTimeValue] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.items]
      .sort((a, b) => {
        if (Boolean(b.starred) !== Boolean(a.starred)) return b.starred ? 1 : -1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      })
      .filter((it) => {
        if (filterFolder === 'starred' && !it.starred) return false;
        if (filterFolder === 'unfiled' && it.collectionId) return false;
        if (
          filterFolder !== 'all' &&
          filterFolder !== 'starred' &&
          filterFolder !== 'unfiled' &&
          it.collectionId !== filterFolder
        ) {
          return false;
        }
        if (!q) return true;
        return `${it.title} ${it.url} ${it.tags.join(' ')}`.toLowerCase().includes(q);
      });
  }, [state.items, search, filterFolder]);

  const groupedByFolder = useMemo(() => {
    const groups: { key: string; name: string; color: string; collection?: Collection; items: TimelineItem[] }[] = [];
    const sortedCols = [...collections].sort((a, b) => {
      if (Boolean(b.starred) !== Boolean(a.starred)) return b.starred ? 1 : -1;
      return a.name.localeCompare(b.name);
    });

    for (const col of sortedCols) {
      const colItems = filteredItems.filter((it) => it.collectionId === col.id);
      if (colItems.length > 0 || filterFolder === col.id || (!search.trim() && filterFolder === 'all')) {
        groups.push({
          key: col.id,
          name: col.name,
          color: col.color || '#E8A317',
          collection: col,
          items: colItems,
        });
      }
    }

    const unfiled = filteredItems.filter(
      (it) => !it.collectionId || !collections.some((c) => c.id === it.collectionId)
    );
    if (unfiled.length > 0) {
      groups.push({
        key: 'unfiled',
        name: 'Unfiled',
        color: '#6B7382',
        items: unfiled,
      });
    }
    return groups;
  }, [collections, filteredItems, filterFolder, search]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateUrl(urlInput);
    if (!check.valid) {
      setError(check.error ?? 'Paste a valid link.');
      return;
    }
    setError(null);
    const extracted = extractTimestampFromUrl(check.normalized);
    const manual = timeInput.trim() ? parseTimeInput(timeInput) : null;
    const seconds = manual ?? extracted ?? 0;
    const clean = stripTimestampFromUrl(check.normalized);
    const assignedCol =
      targetFolderId ||
      (filterFolder !== 'all' && filterFolder !== 'starred' && filterFolder !== 'unfiled'
        ? filterFolder
        : null);

    onQuickSave(clean, getDomainLabel(clean), seconds, assignedCol);
    setUrlInput('');
    setTimeInput('');
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    onAddCollection(name, newFolderColor);
    setNewFolderName('');
    setShowNewFolder(false);
  };

  const handleExport = () => {
    const json = buildExportJson(state);
    triggerFileDownload(new Blob([json], { type: 'application/json' }), 'continuetab-backup.json');
    onExported();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = '';
    const { diff, error: parseErr } = parseAndDiffImport(text, state);
    if (parseErr || !diff) {
      setError(parseErr ?? 'Could not read JSON file.');
      return;
    }
    onImportMerge(diff.payload);
    setError(null);
  };

  const handleDownloadSimpleExt = async () => {
    const blob = await buildExtensionZipBlob('simple');
    triggerFileDownload(blob, 'continuetab-simple-extension.zip');
  };

  const commitInlineTime = (item: TimelineItem) => {
    const parsed = parseTimeInput(editTimeValue);
    if (parsed !== null) {
      onUpdateTime(item.id, Math.max(0, Math.min(item.duration, parsed)));
    }
    setEditingId(null);
  };

  const rowPad = preferences.density === 'compact' ? 'py-2' : 'py-3.5';

  const renderItemRow = (item: TimelineItem) => {
    const pct = getProgressPercent(item.currentTime, item.duration);
    const resumeUrl = buildResumeUrl(item.url, item.currentTime, item.platform);
    const isEditing = editingId === item.id;

    return (
      <li key={item.id} className={`group ${rowPad} space-y-1.5`}>
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onToggleStarItem(item.id)}
              aria-label={item.starred ? `Unstar ${item.title}` : `Star ${item.title}`}
              className={`mt-0.5 shrink-0 transition-colors ${
                item.starred ? 'text-[#E8A317]' : 'text-[#6B7382]/60 hover:text-[#EEF0F4]'
              }`}
              style={item.starred ? { color: accentHex } : undefined}
            >
              <Star className={`w-3.5 h-3.5 ${item.starred ? 'fill-current' : ''}`} />
            </button>

            <PlatformIcon
              platform={item.platform}
              className="w-4 h-4 text-[#6B7382] mt-0.5 shrink-0"
            />

            <div className="min-w-0 flex-1">
              <a
                href={resumeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[14px] font-medium text-[#EEF0F4] hover:text-[#E8A317] transition-colors truncate block"
              >
                {item.title}
              </a>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#6B7382]">
                {preferences.showDomain && (
                  <>
                    <span>{getDomainLabel(item.url)}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitInlineTime(item);
                    }}
                    className="inline-flex items-center"
                  >
                    <input
                      type="text"
                      value={editTimeValue}
                      onChange={(e) => setEditTimeValue(e.target.value)}
                      onBlur={() => commitInlineTime(item)}
                      autoFocus
                      className="w-20 px-1.5 py-0.5 rounded bg-[#0C0E12] border border-[#E8A317] font-mono text-[11px] tabular-nums text-[#EEF0F4] outline-none"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(item.id);
                      setEditTimeValue(formatTime(item.currentTime));
                    }}
                    title="Click to edit timestamp"
                    className="font-mono tabular-nums hover:underline"
                    style={{ color: accentHex }}
                  >
                    {formatTime(item.currentTime)}
                  </button>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{pct}%</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {collections.length > 0 && (
              <select
                value={item.collectionId ?? ''}
                onChange={(e) => onAssignCollection(item.id, e.target.value || null)}
                aria-label={`Move ${item.title} to folder`}
                className="hidden sm:block max-w-[110px] px-1.5 py-1 rounded bg-transparent border border-transparent hover:border-[#242934] focus:border-[#242934] focus:bg-[#13161C] text-[11px] text-[#6B7382] hover:text-[#EEF0F4] outline-none truncate"
              >
                <option value="">Unfiled</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => onCopy(resumeUrl, `Copied link at ${formatTime(item.currentTime)}`)}
              aria-label={`Copy resume link for ${item.title}`}
              className="p-1.5 rounded text-[#6B7382] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <a
              href={resumeUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Resume ${item.title}`}
              className="p-1.5 rounded text-[#9AA3B2] hover:text-[#E8A317] hover:bg-[#1A1E26] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => onDeleteItem(item.id)}
              aria-label={`Delete ${item.title}`}
              className="p-1.5 rounded text-[#6B7382] hover:text-[#EF4444] hover:bg-[#1A1E26] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {preferences.showProgressBar && (
          <div className="ml-6 h-[2px] rounded-full bg-[#1A1E26] overflow-hidden">
            <div
              className="h-full"
              style={{
                width: `${pct}%`,
                backgroundColor: item.completed ? '#22C55E' : accentHex,
              }}
            />
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="w-full max-w-[780px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
      {/* Intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-[28px] sm:text-[30px] font-semibold tracking-tight text-[#EEF0F4] leading-tight">
            OneTab for where you paused.
          </h1>
          <p className="text-[13px] text-[#9AA3B2]">
            Lives in one pinned tab. Organize by folder, star favorites, and continue in one click.
          </p>
        </div>

        {/* View Layout & Customize */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Switch list or folder view"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#13161C] border border-[#242934]"
          >
            <button
              type="button"
              onClick={() => onUpdatePreferences({ simpleLayout: 'list' })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[12px] font-medium transition-colors whitespace-nowrap ${
                preferences.simpleLayout === 'list'
                  ? 'bg-[#1A1E26] text-[#EEF0F4]'
                  : 'text-[#6B7382] hover:text-[#EEF0F4]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ simpleLayout: 'folders' })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[12px] font-medium transition-colors whitespace-nowrap ${
                preferences.simpleLayout === 'folders'
                  ? 'bg-[#1A1E26] text-[#EEF0F4]'
                  : 'text-[#6B7382] hover:text-[#EEF0F4]'
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              Folders
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCustomize((p) => !p)}
            aria-label="Customize layout and preferences"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium transition-colors whitespace-nowrap ${
              showCustomize
                ? 'border-[#323948] bg-[#1A1E26] text-[#EEF0F4]'
                : 'border-[#242934] bg-[#13161C] text-[#9AA3B2] hover:text-[#EEF0F4]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Customize
          </button>
        </div>
      </div>

      {/* Collapsible Customization Panel */}
      {showCustomize && (
        <div className="rounded-lg border border-[#242934] bg-[#13161C] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-[12px]">
          <div className="space-y-2">
            <span className="text-[#6B7382] font-medium block">Accent color</span>
            <div className="flex items-center gap-2">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePreferences({ accentColor: opt.id })}
                  title={opt.label}
                  aria-label={`Set accent color to ${opt.label}`}
                  className={`w-6 h-6 rounded-full border-2 transition-transform ${
                    preferences.accentColor === opt.id
                      ? 'border-[#EEF0F4] scale-110'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: opt.hex }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[#6B7382] font-medium block">Row density</span>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded bg-[#0C0E12] border border-[#242934]">
              {(['comfortable', 'compact'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onUpdatePreferences({ density: d })}
                  className={`px-2.5 py-1 rounded capitalize transition-colors ${
                    preferences.density === d
                      ? 'bg-[#1A1E26] text-[#EEF0F4] font-medium'
                      : 'text-[#6B7382] hover:text-[#EEF0F4]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[#6B7382] font-medium block">Display &amp; OneTab rules</span>
            <label className="flex items-center gap-2 text-[#9AA3B2] cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.showDomain}
                onChange={(e) => onUpdatePreferences({ showDomain: e.target.checked })}
                className="accent-[#E8A317]"
              />
              Show domain names
            </label>
            <label className="flex items-center gap-2 text-[#9AA3B2] cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.showProgressBar}
                onChange={(e) => onUpdatePreferences({ showProgressBar: e.target.checked })}
                className="accent-[#E8A317]"
              />
              Show progress bars
            </label>
            <label className="flex items-center gap-2 text-[#9AA3B2] cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.keepGroupOnRestore}
                onChange={(e) => onUpdatePreferences({ keepGroupOnRestore: e.target.checked })}
                className="accent-[#E8A317]"
              />
              Keep items when restoring
            </label>
            <label className="flex items-center gap-2 text-[#9AA3B2] cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.autoDedupe}
                onChange={(e) => onUpdatePreferences({ autoDedupe: e.target.checked })}
                className="accent-[#E8A317]"
              />
              Skip duplicate URLs on save
            </label>
            <label className="flex items-center gap-2 text-[#9AA3B2] cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.clearDeckOnSnapshot}
                onChange={(e) => onUpdatePreferences({ clearDeckOnSnapshot: e.target.checked })}
                className="accent-[#E8A317]"
              />
              Close open tabs after saving
            </label>
          </div>
        </div>
      )}

      {/* Quick Save Form */}
      <form onSubmit={handleQuickAdd} className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste a video or audio URL..."
            className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#13161C] border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={timeInput}
              onChange={(e) => setTimeInput(e.target.value)}
              placeholder="12:30"
              aria-label="Timestamp (optional)"
              className="w-20 px-2.5 py-2.5 rounded-lg bg-[#13161C] border border-[#242934] font-mono text-[13px] tabular-nums text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
            />
            {collections.length > 0 && (
              <select
                value={targetFolderId}
                onChange={(e) => setTargetFolderId(e.target.value)}
                aria-label="Save into folder"
                className="hidden sm:block px-2.5 py-2.5 rounded-lg bg-[#13161C] border border-[#242934] text-[12px] text-[#9AA3B2] focus:border-[#E8A317] outline-none"
              >
                <option value="">No folder</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-[#0C0E12] text-[13px] font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentHex }}
            >
              <Plus className="w-4 h-4" />
              Save
            </button>
          </div>
        </div>
        {error && <p className="text-[12px] text-[#EF4444]">{error}</p>}

        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6B7382]">
          <span>
            {state.items.length} saved · {collections.length} folders
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onRemoveDuplicates}
              className="hover:text-[#EEF0F4] transition-colors"
            >
              Remove duplicates
            </button>
            {activeTabs.length > 0 && (
              <button
                type="button"
                onClick={onSaveAllTabs}
                className="inline-flex items-center gap-1.5 font-medium hover:underline"
                style={{ color: accentHex }}
              >
                <Layers className="w-3.5 h-3.5" />
                Save open tabs ({activeTabs.length})
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Folder / Category Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'all', label: 'All', count: state.items.length },
          { id: 'starred', label: 'Starred', count: state.items.filter((i) => i.starred).length },
        ].map((tab) => {
          const active = filterFolder === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterFolder(tab.id)}
              className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1A1E26] text-[#EEF0F4]'
                  : 'text-[#6B7382] hover:text-[#EEF0F4] hover:bg-[#13161C]'
              }`}
            >
              {tab.label}
              <span className="ml-1.5 font-mono text-[11px] tabular-nums opacity-70">
                {tab.count}
              </span>
            </button>
          );
        })}

        {collections.map((col) => {
          const active = filterFolder === col.id;
          const count = state.items.filter((i) => i.collectionId === col.id).length;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setFilterFolder(active ? 'all' : col.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1A1E26] text-[#EEF0F4]'
                  : 'text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#13161C]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: col.color || '#E8A317' }}
              />
              {col.name}
              <span className="font-mono text-[11px] tabular-nums text-[#6B7382]">{count}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setShowNewFolder((p) => !p)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] text-[#6B7382] hover:text-[#EEF0F4] hover:bg-[#13161C] transition-colors whitespace-nowrap"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          New folder
        </button>
      </div>

      {showNewFolder && (
        <form
          onSubmit={handleCreateFolder}
          className="flex flex-wrap items-center gap-2.5 p-3 rounded-lg bg-[#13161C] border border-[#242934]"
        >
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Folder name (e.g. Tutorials, Music, Watch Later)"
            autoFocus
            className="flex-1 min-w-[180px] px-3 py-1.5 rounded-md bg-[#0C0E12] border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
          />
          <div className="flex items-center gap-1.5">
            {FOLDER_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewFolderColor(hex)}
                aria-label={`Folder color ${hex}`}
                className={`w-5 h-5 rounded-full border-2 ${
                  newFolderColor === hex ? 'border-[#EEF0F4]' : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md text-[#0C0E12] text-[12px] font-semibold"
            style={{ backgroundColor: accentHex }}
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => setShowNewFolder(false)}
            className="px-2 py-1.5 text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4]"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Search */}
      {state.items.length > 3 && (
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B7382] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved titles, URLs, or tags..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-transparent border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
          />
        </div>
      )}

      {/* Main Content: List View or Folder View */}
      {filteredItems.length === 0 && preferences.simpleLayout === 'list' ? (
        <div className="py-14 text-center border-y border-[#242934]">
          <p className="text-[14px] text-[#9AA3B2]">No items match this view.</p>
          <p className="text-[12px] text-[#6B7382] mt-1">
            Paste a link above or switch back to All folders.
          </p>
        </div>
      ) : preferences.simpleLayout === 'folders' ? (
        <div className="space-y-4">
          {groupedByFolder.map((group) => {
            const collapsed = Boolean(collapsedFolders[group.key]);
            const colUrls = group.items
              .map((it) => buildResumeUrl(it.url, it.currentTime, it.platform))
              .join('\n');

            return (
              <section
                key={group.key}
                className="rounded-lg border border-[#242934] bg-[#13161C]/70 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#242934]/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedFolders((prev) => ({
                          ...prev,
                          [group.key]: !prev[group.key],
                        }))
                      }
                      aria-label={collapsed ? `Expand ${group.name}` : `Collapse ${group.name}`}
                      className="text-[#6B7382] hover:text-[#EEF0F4]"
                    >
                      {collapsed ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: group.color }}
                    />
                    <h2 className="text-[13px] font-semibold text-[#EEF0F4] truncate">
                      {group.name}
                    </h2>
                    <span className="font-mono text-[11px] tabular-nums text-[#6B7382]">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {group.collection && (
                      <button
                        type="button"
                        onClick={() => onToggleStarCollection(group.collection!.id)}
                        aria-label={`Star folder ${group.name}`}
                        className={`p-1 rounded transition-colors ${
                          group.collection.starred
                            ? 'text-[#E8A317]'
                            : 'text-[#6B7382] hover:text-[#EEF0F4]'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${group.collection.starred ? 'fill-current' : ''}`}
                        />
                      </button>
                    )}
                    {group.items.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onCopy(colUrls, `Copied ${group.items.length} links from ${group.name}`)}
                        className="px-2 py-1 rounded text-[11px] text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]"
                      >
                        Copy all
                      </button>
                    )}
                    {group.collection && (
                      <button
                        type="button"
                        onClick={() => {
                          if (filterFolder === group.collection!.id) setFilterFolder('all');
                          onDeleteCollection(group.collection!.id);
                        }}
                        aria-label={`Delete folder ${group.name}`}
                        className="p-1 rounded text-[#6B7382] hover:text-[#EF4444]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {!collapsed && (
                  <div className="px-4">
                    {group.items.length === 0 ? (
                      <p className="py-5 text-[12px] text-[#6B7382]">
                        Empty folder — move any saved link here using its folder selector.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#242934]/70">
                        {group.items.map(renderItemRow)}
                      </ul>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <ul className="divide-y divide-[#242934] border-y border-[#242934]">
          {filteredItems.map(renderItemRow)}
        </ul>
      )}

      {/* Quiet bottom utility bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-3 text-[12px] text-[#9AA3B2]">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={handleDownloadSimpleExt}
            className="inline-flex items-center gap-1.5 text-[#EEF0F4] hover:text-[#E8A317] transition-colors font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            Chrome ext (.zip)
          </button>
          <button
            type="button"
            onClick={async () => {
              const blob = await buildExtensionZipBlob('simple', 'firefox');
              triggerFileDownload(blob, 'continuetab-simple-firefox-extension.zip');
              onNotify?.('Downloaded Firefox MV3 add-on (.zip)');
            }}
            className="inline-flex items-center gap-1.5 text-[#EEF0F4] hover:text-[#E8A317] transition-colors font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            Firefox (.zip)
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="hover:text-[#EEF0F4] transition-colors"
          >
            Export JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 hover:text-[#EEF0F4] transition-colors"
          >
            <Upload className="w-3 h-3" />
            Import
          </button>
        </div>

        <button
          type="button"
          onClick={onSwitchToPro}
          className="inline-flex items-center gap-1 text-[#9AA3B2] hover:text-[#E8A317] transition-colors"
        >
          Open Pro Studio
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
