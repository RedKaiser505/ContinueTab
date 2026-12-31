import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Collection, PlatformType, TimelineItem } from '../types/cuemark';
import {
  buildResumeUrl,
  formatRelativeTime,
  formatTime,
  getDomainLabel,
  getProgressPercent,
  PLATFORM_LABELS,
} from '../utils/urlAndTime';
import { PlatformIcon } from './PlatformIcon';

interface LibraryViewProps {
  items: TimelineItem[];
  collections: Collection[];
  selectedCollectionId: string | null;
  selectedTag: string | null;
  onClearScopeFilters: () => void;
  onSelectItem: (itemId: string) => void;
  onToggleComplete: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onCopyLink: (url: string, label: string) => void;
  onOpenAddItem: () => void;
}

type StatusFilter = 'all' | 'in_progress' | 'completed';
type SortOption = 'updated' | 'progress' | 'title';

export function LibraryView({
  items,
  collections,
  selectedCollectionId,
  selectedTag,
  onClearScopeFilters,
  onSelectItem,
  onToggleComplete,
  onDeleteItem,
  onCopyLink,
  onOpenAddItem,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [platform, setPlatform] = useState<PlatformType | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('updated');

  const collectionMap = useMemo(() => {
    const map = new Map<string, string>();
    collections.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [collections]);

  const activeHeading = selectedCollectionId
    ? collectionMap.get(selectedCollectionId) ?? 'Collection'
    : selectedTag
      ? `Tag: ${selectedTag}`
      : 'All timelines';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((it) => {
        if (selectedCollectionId && it.collectionId !== selectedCollectionId) return false;
        if (selectedTag && !it.tags.includes(selectedTag)) return false;
        if (status === 'in_progress' && it.completed) return false;
        if (status === 'completed' && !it.completed) return false;
        if (platform !== 'all' && it.platform !== platform) return false;
        if (!q) return true;
        const haystack = [
          it.title,
          it.url,
          it.tags.join(' '),
          it.notes.map((n) => n.text).join(' '),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'progress') {
          return (
            getProgressPercent(b.currentTime, b.duration) -
            getProgressPercent(a.currentTime, a.duration)
          );
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [items, search, status, platform, sortBy, selectedCollectionId, selectedTag]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-semibold tracking-tight text-[#EEF0F4]">
              {activeHeading}
            </h1>
            {(selectedCollectionId || selectedTag) && (
              <button
                type="button"
                onClick={onClearScopeFilters}
                className="text-[12px] text-[#E8A317] hover:underline whitespace-nowrap"
              >
                Show all
              </button>
            )}
          </div>
          <p className="text-[13px] text-[#9AA3B2]">
            <span className="font-mono tabular-nums">{filtered.length}</span> shown ·{' '}
            <span className="font-mono tabular-nums">{items.filter((i) => !i.completed).length}</span> in progress
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddItem}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E8A317] text-[#0C0E12] text-[13px] font-semibold hover:bg-[#F2B431] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add timeline
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#6B7382] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles, URLs, tags, or notes..."
            className="w-full pl-9 pr-3 py-2 rounded-md bg-[#13161C] border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status segmented control */}
          <div
            role="group"
            aria-label="Filter by completion status"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#13161C] border border-[#242934]"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'in_progress', label: 'In progress' },
                { id: 'completed', label: 'Completed' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatus(opt.id)}
                className={`px-3 py-1.5 rounded text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  status === opt.id
                    ? 'bg-[#1A1E26] text-[#EEF0F4]'
                    : 'text-[#9AA3B2] hover:text-[#EEF0F4]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as PlatformType | 'all')}
            aria-label="Filter by platform"
            className="px-3 py-2 rounded-md bg-[#13161C] border border-[#242934] text-[12px] text-[#EEF0F4] outline-none focus:border-[#E8A317]"
          >
            <option value="all">All platforms</option>
            {(Object.keys(PLATFORM_LABELS) as PlatformType[]).map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABELS[p]}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort timelines"
            className="px-3 py-2 rounded-md bg-[#13161C] border border-[#242934] text-[12px] text-[#EEF0F4] outline-none focus:border-[#E8A317]"
          >
            <option value="updated">Sort: Recently updated</option>
            <option value="progress">Sort: Highest progress</option>
            <option value="title">Sort: Title A–Z</option>
          </select>
        </div>
      </div>

      {/* High-density Table */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#242934] bg-[#13161C]/60 px-6 py-14 text-center">
          <p className="text-[14px] font-medium text-[#EEF0F4]">No timelines match these filters</p>
          <p className="mt-1 text-[13px] text-[#9AA3B2]">
            Try clearing your search or status filter, or save a new media URL.
          </p>
        </div>
      ) : (
        <div className="border-y border-[#242934] divide-y divide-[#242934]/80 overflow-x-auto">
          <div className="hidden md:grid grid-cols-[minmax(0,2.2fr)_140px_150px_90px_112px] gap-4 px-3 py-2.5 text-[12px] font-medium text-[#6B7382]">
            <span>Title & details</span>
            <span>Progress</span>
            <span className="text-right">Timestamp</span>
            <span className="text-right">Updated</span>
            <span className="text-right">Actions</span>
          </div>

          {filtered.map((item) => {
            const pct = getProgressPercent(item.currentTime, item.duration);
            const resumeUrl = buildResumeUrl(item.url, item.currentTime, item.platform);
            const colName = item.collectionId ? collectionMap.get(item.collectionId) : null;

            return (
              <div
                key={item.id}
                className="group grid grid-cols-1 md:grid-cols-[minmax(0,2.2fr)_140px_150px_90px_112px] gap-3 md:gap-4 items-center px-3 py-3 hover:bg-[#13161C] transition-colors"
              >
                {/* Title + unboxed middot metadata */}
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onToggleComplete(item.id)}
                    aria-label={item.completed ? `Mark ${item.title} in progress` : `Mark ${item.title} completed`}
                    className={`mt-0.5 shrink-0 transition-colors ${
                      item.completed ? 'text-[#22C55E]' : 'text-[#6B7382] hover:text-[#EEF0F4]'
                    }`}
                  >
                    {item.completed ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectItem(item.id)}
                      className={`text-left text-[13px] font-medium truncate block w-full transition-colors ${
                        item.completed
                          ? 'text-[#9AA3B2] hover:text-[#EEF0F4]'
                          : 'text-[#EEF0F4] hover:text-[#E8A317]'
                      }`}
                    >
                      {item.title}
                    </button>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[#6B7382]">
                      <span className="inline-flex items-center gap-1 text-[#9AA3B2]">
                        <PlatformIcon platform={item.platform} className="w-3 h-3 text-[#6B7382]" />
                        {getDomainLabel(item.url)}
                      </span>
                      {colName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{colName}</span>
                        </>
                      )}
                      {item.notes.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.notes.length} {item.notes.length === 1 ? 'note' : 'notes'}
                          </span>
                        </>
                      )}
                      {item.tags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[180px]">{item.tags.join(', ')}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="flex items-center gap-2.5 pl-7 md:pl-0">
                  <div className="flex-1 h-1 rounded-full bg-[#1A1E26] overflow-hidden">
                    <div
                      className={`h-full ${item.completed ? 'bg-[#22C55E]' : 'bg-[#E8A317]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#9AA3B2] w-8 text-right">
                    {pct}%
                  </span>
                </div>

                {/* Timestamp */}
                <div className="font-mono text-[12px] tabular-nums text-[#EEF0F4] md:text-right pl-7 md:pl-0 whitespace-nowrap">
                  {formatTime(item.currentTime)}
                  <span className="text-[#6B7382]"> / {formatTime(item.duration)}</span>
                </div>

                {/* Updated */}
                <div className="text-[12px] text-[#6B7382] md:text-right hidden md:block whitespace-nowrap">
                  {formatRelativeTime(item.updatedAt)}
                </div>

                {/* Row actions */}
                <div className="flex items-center md:justify-end gap-1 pl-7 md:pl-0">
                  <button
                    type="button"
                    onClick={() => onCopyLink(resumeUrl, `Copied resume link at ${formatTime(item.currentTime)}`)}
                    title="Copy resume link"
                    aria-label={`Copy resume link for ${item.title}`}
                    className="p-1.5 rounded text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Resume playback"
                    aria-label={`Resume ${item.title} at ${formatTime(item.currentTime)}`}
                    className="p-1.5 rounded text-[#9AA3B2] hover:text-[#E8A317] hover:bg-[#1A1E26] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    title="Delete timeline"
                    aria-label={`Delete ${item.title}`}
                    className="p-1.5 rounded text-[#6B7382] hover:text-[#EF4444] hover:bg-[#1A1E26] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
