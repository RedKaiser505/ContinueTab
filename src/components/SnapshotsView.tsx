import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Layers,
  Lock,
  Pencil,
  RotateCcw,
  Star,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { TabSnapshot } from '../types/cuemark';
import {
  buildResumeUrl,
  formatDurationCompact,
  formatRelativeTime,
  formatTime,
  getDomainLabel,
  getProgressPercent,
  normalizeUrlKey,
} from '../utils/urlAndTime';
import { PlatformIcon } from './PlatformIcon';

type SnapshotSort = 'starred' | 'newest' | 'name' | 'size';

interface SnapshotsViewProps {
  snapshots: TabSnapshot[];
  keepGroupOnRestore?: boolean;
  onToggleCollapse: (snapshotId: string) => void;
  onRenameSnapshot: (snapshotId: string, name: string) => void;
  onToggleStarSnapshot: (snapshotId: string) => void;
  onToggleLockSnapshot: (snapshotId: string) => void;
  onRemoveSnapshotDuplicates: (snapshotId: string) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onRemoveEntry: (snapshotId: string, index: number) => void;
  onCopyLinks: (text: string, label: string) => void;
  onInspectByUrl: (url: string) => void;
  onGoToTracker: () => void;
}

export function SnapshotsView({
  snapshots,
  keepGroupOnRestore = true,
  onToggleCollapse,
  onRenameSnapshot,
  onToggleStarSnapshot,
  onToggleLockSnapshot,
  onRemoveSnapshotDuplicates,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onRemoveEntry,
  onCopyLinks,
  onInspectByUrl,
  onGoToTracker,
}: SnapshotsViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [sortBy, setSortBy] = useState<SnapshotSort>('starred');

  const sortedSnapshots = useMemo(() => {
    const copy = [...snapshots];
    copy.sort((a, b) => {
      if (sortBy === 'starred') {
        if (Boolean(b.starred) !== Boolean(a.starred)) return b.starred ? 1 : -1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'size') {
        return b.entries.length - a.entries.length;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return copy;
  }, [snapshots, sortBy]);

  const countDuplicates = (snap: TabSnapshot) => {
    const seen = new Set<string>();
    let dups = 0;
    for (const e of snap.entries) {
      const k = normalizeUrlKey(e.url);
      if (seen.has(k)) dups += 1;
      else seen.add(k);
    }
    return dups;
  };

  const beginRename = (snap: TabSnapshot) => {
    setEditingId(snap.id);
    setDraftName(snap.name);
  };

  const commitRename = (snapId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameSnapshot(snapId, trimmed);
    }
    setEditingId(null);
  };

  const buildPlainLinks = (snap: TabSnapshot) =>
    snap.entries
      .map((e) => `${buildResumeUrl(e.url, e.currentTime, e.platform)}`)
      .join('\n');

  const buildMarkdownList = (snap: TabSnapshot) => {
    const lines = snap.entries.map(
      (e) =>
        `- [${e.title}](${buildResumeUrl(e.url, e.currentTime, e.platform)}) — \`${formatTime(e.currentTime)} / ${formatTime(e.duration)}\``
    );
    return `### ${snap.name}\n\n${lines.join('\n')}`;
  };

  const totalTabs = snapshots.reduce((acc, s) => acc + s.entries.length, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-[24px] font-semibold tracking-tight text-[#EEF0F4]">
            Batch snapshots
          </h1>
          <p className="text-[13px] text-[#9AA3B2]">
            {snapshots.length} {snapshots.length === 1 ? 'snapshot' : 'snapshots'} ·{' '}
            <span className="font-mono tabular-nums">{totalTabs}</span> captured tabs
            {!keepGroupOnRestore ? ' · Removes unlocked group on restore' : ''}
          </p>
        </div>

        {snapshots.length > 1 && (
          <label className="inline-flex items-center gap-2 text-[12px] text-[#9AA3B2] shrink-0">
            <span>Sort</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SnapshotSort)}
              className="px-2.5 py-1.5 rounded-md bg-[#13161C] border border-[#242934] text-[12px] text-[#EEF0F4] outline-none focus:border-[#E8A317]"
            >
              <option value="starred">Starred first</option>
              <option value="newest">Newest</option>
              <option value="name">Name A–Z</option>
              <option value="size">Most tabs</option>
            </select>
          </label>
        )}
      </div>

      {sortedSnapshots.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#242934] bg-[#13161C]/60 px-6 py-16 text-center">
          <p className="text-[15px] font-medium text-[#EEF0F4]">No snapshots saved yet</p>
          <p className="mt-1.5 text-[13px] text-[#9AA3B2] max-w-md mx-auto">
            Capture all open media tabs at once from the Live Tracker to store a OneTab-style session you can resume anytime.
          </p>
          <button
            type="button"
            onClick={onGoToTracker}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E8A317] text-[#0C0E12] text-[13px] font-semibold hover:bg-[#F2B431] transition-colors"
          >
            <Layers className="w-4 h-4" />
            Go to Live Tracker
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {sortedSnapshots.map((snap) => {
            const remaining = snap.entries.reduce(
              (acc, e) => acc + Math.max(0, e.duration - e.currentTime),
              0
            );
            const dupCount = countDuplicates(snap);
            const isEditing = editingId === snap.id;
            const isLocked = Boolean(snap.locked);

            return (
              <section
                key={snap.id}
                className="rounded-lg border border-[#242934] bg-[#13161C] overflow-hidden"
              >
                {/* Snapshot Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-3.5 border-b border-[#242934]">
                  <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleCollapse(snap.id)}
                      aria-label={snap.collapsed ? `Expand ${snap.name}` : `Collapse ${snap.name}`}
                      className="p-1 rounded text-[#6B7382] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors shrink-0"
                    >
                      {snap.collapsed ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    <div className="min-w-0">
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename(snap.id);
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onBlur={() => commitRename(snap.id)}
                            autoFocus
                            className="px-2 py-0.5 rounded bg-[#0C0E12] border border-[#E8A317] text-[14px] font-medium text-[#EEF0F4] outline-none"
                          />
                        </form>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <h2 className="text-[15px] font-semibold text-[#EEF0F4] truncate">
                            {snap.name}
                          </h2>
                          <button
                            type="button"
                            onClick={() => beginRename(snap)}
                            aria-label={`Rename ${snap.name}`}
                            className="p-1 rounded text-[#6B7382] hover:text-[#EEF0F4] transition-colors shrink-0"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <p className="text-[12px] text-[#9AA3B2] mt-0.5">
                        {snap.entries.length} {snap.entries.length === 1 ? 'tab' : 'tabs'} · Captured{' '}
                        {formatRelativeTime(snap.createdAt)} ·{' '}
                        <span className="font-mono tabular-nums">{formatDurationCompact(remaining)}</span> remaining
                        {isLocked ? ' · Locked' : ''}
                      </p>
                    </div>
                  </div>

                  {/* Header Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 pl-8 md:pl-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreSnapshot(snap.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1A1E26] border border-[#242934] text-[12px] font-medium text-[#EEF0F4] hover:border-[#E8A317]/60 hover:text-[#E8A317] transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore all
                    </button>
                    {dupCount > 0 && !isLocked && (
                      <button
                        type="button"
                        onClick={() => onRemoveSnapshotDuplicates(snap.id)}
                        className="px-2.5 py-1.5 rounded-md text-[12px] text-[#E8A317] hover:bg-[#1A1E26] transition-colors whitespace-nowrap shrink-0"
                      >
                        Remove {dupCount} {dupCount === 1 ? 'dup' : 'dups'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onCopyLinks(buildPlainLinks(snap), `Copied ${snap.entries.length} resume links`)
                      }
                      className="px-2.5 py-1.5 rounded-md text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors whitespace-nowrap shrink-0"
                    >
                      Copy URLs
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onCopyLinks(buildMarkdownList(snap), 'Copied snapshot as Markdown')
                      }
                      className="px-2.5 py-1.5 rounded-md text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors whitespace-nowrap shrink-0"
                    >
                      Copy Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleStarSnapshot(snap.id)}
                      aria-label={snap.starred ? `Unstar ${snap.name}` : `Star ${snap.name}`}
                      className={`p-1.5 rounded-md transition-colors shrink-0 ${
                        snap.starred
                          ? 'text-[#E8A317] bg-[#1A1E26]'
                          : 'text-[#6B7382] hover:text-[#EEF0F4] hover:bg-[#1A1E26]'
                      }`}
                    >
                      <Star className="w-4 h-4" fill={snap.starred ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLockSnapshot(snap.id)}
                      aria-label={isLocked ? `Unlock ${snap.name}` : `Lock ${snap.name}`}
                      title={isLocked ? 'Unlock snapshot to allow deleting' : 'Lock snapshot to prevent accidental delete'}
                      className={`p-1.5 rounded-md transition-colors shrink-0 ${
                        isLocked
                          ? 'text-[#EEF0F4] bg-[#1A1E26]'
                          : 'text-[#6B7382] hover:text-[#EEF0F4] hover:bg-[#1A1E26]'
                      }`}
                    >
                      {isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => onDeleteSnapshot(snap.id)}
                      aria-label={`Delete snapshot ${snap.name}`}
                      title={isLocked ? 'Unlock snapshot before deleting' : 'Delete snapshot'}
                      className="p-1.5 rounded-md text-[#6B7382] hover:text-[#EF4444] hover:bg-[#1A1E26] disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-[#6B7382] transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Snapshot Entries */}
                {!snap.collapsed && (
                  <div className="divide-y divide-[#242934]/70">
                    {snap.entries.map((entry, idx) => {
                      const pct = getProgressPercent(entry.currentTime, entry.duration);
                      const resumeUrl = buildResumeUrl(entry.url, entry.currentTime, entry.platform);
                      return (
                        <div
                          key={`${snap.id}-${idx}`}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 hover:bg-[#1A1E26]/50 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <PlatformIcon
                              platform={entry.platform}
                              className="w-4 h-4 text-[#6B7382] shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => onInspectByUrl(entry.url)}
                                className="text-left text-[13px] font-medium text-[#EEF0F4] hover:text-[#E8A317] transition-colors truncate block w-full"
                              >
                                {entry.title}
                              </button>
                              <div className="text-[12px] text-[#6B7382] flex items-center gap-2">
                                <span className="truncate">{getDomainLabel(entry.url)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{pct}%</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 pl-7 sm:pl-0 shrink-0">
                            <div className="w-20 h-1 rounded-full bg-[#0C0E12] overflow-hidden hidden md:block">
                              <div
                                className="h-full bg-[#E8A317]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[12px] tabular-nums text-[#EEF0F4] whitespace-nowrap">
                              {formatTime(entry.currentTime)}
                              <span className="text-[#6B7382]"> / {formatTime(entry.duration)}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onCopyLinks(resumeUrl, `Copied link at ${formatTime(entry.currentTime)}`)
                              }
                              aria-label={`Copy resume link for ${entry.title}`}
                              className="p-1.5 rounded text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={resumeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Resume ${entry.title}`}
                              className="p-1.5 rounded text-[#9AA3B2] hover:text-[#E8A317] hover:bg-[#1A1E26] transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => onRemoveEntry(snap.id, idx)}
                              aria-label={`Remove ${entry.title} from snapshot`}
                              title={isLocked ? 'Unlock snapshot before removing items' : 'Remove item'}
                              className="p-1.5 rounded text-[#6B7382] hover:text-[#EF4444] hover:bg-[#1A1E26] disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-[#6B7382] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

