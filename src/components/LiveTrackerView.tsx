import {
  BookmarkPlus,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ActiveTab, AutoSaveInterval, TimelineItem } from '../types/cuemark';
import {
  buildResumeUrl,
  formatDurationCompact,
  formatRelativeTime,
  formatTime,
  getDomainLabel,
  getProgressPercent,
  normalizeUrlKey,
  PLATFORM_LABELS,
} from '../utils/urlAndTime';
import { PlatformIcon } from './PlatformIcon';

interface LiveTrackerViewProps {
  activeTabs: ActiveTab[];
  savedItems: TimelineItem[];
  autoSaveInterval: AutoSaveInterval;
  countdownSeconds: number;
  clearDeckOnSnapshot: boolean;
  lastAutoSaveAt: string | null;
  onChangeInterval: (interval: AutoSaveInterval) => void;
  onToggleClearOnSnapshot: (value: boolean) => void;
  onTogglePlay: (tabId: string) => void;
  onScrubTab: (tabId: string, seconds: number) => void;
  onToggleAutoTrack: (tabId: string) => void;
  onSaveSingleTab: (tabId: string) => void;
  onSaveAllSnapshot: () => void;
  onRemoveTab: (tabId: string) => void;
  onCopyLink: (url: string, label?: string) => void;
  onOpenAddTab: () => void;
  onInspectByUrl: (url: string) => void;
}

const INTERVAL_OPTIONS: { value: AutoSaveInterval; label: string }[] = [
  { value: 0, label: 'Manual' },
  { value: 5, label: '5s' },
  { value: 10, label: '10s' },
  { value: 30, label: '30s' },
];

export function LiveTrackerView({
  activeTabs,
  savedItems,
  autoSaveInterval,
  countdownSeconds,
  clearDeckOnSnapshot,
  lastAutoSaveAt,
  onChangeInterval,
  onToggleClearOnSnapshot,
  onTogglePlay,
  onScrubTab,
  onToggleAutoTrack,
  onSaveSingleTab,
  onSaveAllSnapshot,
  onRemoveTab,
  onCopyLink,
  onOpenAddTab,
  onInspectByUrl,
}: LiveTrackerViewProps) {
  const playingCount = activeTabs.filter((t) => t.isPlaying).length;
  const totalRemaining = activeTabs.reduce((acc, t) => acc + Math.max(0, t.duration - t.currentTime), 0);
  const sweepPercent =
    autoSaveInterval > 0
      ? Math.min(100, Math.max(0, ((autoSaveInterval - countdownSeconds) / autoSaveInterval) * 100))
      : 0;

  return (
    <div className="space-y-8">
      {/* Intro & Controls Strip */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-[24px] font-semibold tracking-tight text-[#EEF0F4]">
              Active media tabs
            </h1>
            <p className="text-[13px] text-[#9AA3B2]">
              {activeTabs.length} open · {playingCount} playing ·{' '}
              <span className="font-mono tabular-nums">{formatDurationCompact(totalRemaining)}</span> remaining
              {lastAutoSaveAt ? (
                <>
                  {' '}
                  · Last saved <span className="text-[#EEF0F4]">{formatRelativeTime(lastAutoSaveAt)}</span>
                </>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenAddTab}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[#242934] bg-[#13161C] text-[13px] font-medium text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-[#9AA3B2]" />
              Add tab
            </button>
            <button
              type="button"
              onClick={onSaveAllSnapshot}
              disabled={activeTabs.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E8A317] text-[#0C0E12] text-[13px] font-semibold hover:bg-[#F2B431] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-4 h-4" />
              Capture snapshot
            </button>
          </div>
        </div>

        {/* Auto-save control bar */}
        <div className="rounded-lg bg-[#13161C] border border-[#242934] overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[13px] font-medium text-[#EEF0F4]">Auto-save interval</span>
              <div
                role="group"
                aria-label="Auto-save interval"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#0C0E12] border border-[#242934]"
              >
                {INTERVAL_OPTIONS.map((opt) => {
                  const active = autoSaveInterval === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeInterval(opt.value)}
                      className={`px-3 py-1 rounded text-[12px] font-medium font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#1A1E26] text-[#E8A317]'
                          : 'text-[#9AA3B2] hover:text-[#EEF0F4]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {autoSaveInterval > 0 ? (
                <span className="text-[12px] font-mono tabular-nums text-[#6B7382]">
                  Next save in {countdownSeconds}s
                </span>
              ) : (
                <span className="text-[12px] text-[#6B7382]">Manual save only</span>
              )}
            </div>

            <label className="inline-flex items-center gap-2.5 text-[12px] text-[#9AA3B2] cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={clearDeckOnSnapshot}
                onChange={(e) => onToggleClearOnSnapshot(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-[#E8A317] bg-[#0C0E12] border-[#323948]"
              />
              <span>Clear tabs on snapshot (OneTab mode)</span>
            </label>
          </div>
          {/* Linear auto-save sweep bar */}
          <div className="h-[2px] w-full bg-[#1A1E26]">
            <div
              className="h-full bg-[#E8A317]/80 transition-all duration-700 ease-linear"
              style={{ width: `${sweepPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Active Tabs List */}
      {activeTabs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#242934] bg-[#13161C]/60 px-6 py-16 text-center">
          <p className="text-[15px] font-medium text-[#EEF0F4]">No active media tabs open</p>
          <p className="mt-1.5 text-[13px] text-[#9AA3B2] max-w-md mx-auto">
            Add a video, podcast, or lecture URL to simulate live auto-tracking, or restore a saved snapshot back into this deck.
          </p>
          <button
            type="button"
            onClick={onOpenAddTab}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E8A317] text-[#0C0E12] text-[13px] font-semibold hover:bg-[#F2B431] transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add media tab
          </button>
        </div>
      ) : (
        <section className="divide-y divide-[#242934] border-y border-[#242934]">
          {activeTabs.map((tab) => {
            const pct = getProgressPercent(tab.currentTime, tab.duration);
            const resumeUrl = buildResumeUrl(tab.url, tab.currentTime, tab.platform);
            const matchingItem = savedItems.find((it) => normalizeUrlKey(it.url) === normalizeUrlKey(tab.url));
            const noteCount = matchingItem?.notes.length ?? 0;

            return (
              <article
                key={tab.id}
                className="py-5 px-1 sm:px-2 hover:bg-[#13161C]/60 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* Left: Play control + Title/metadata */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onTogglePlay(tab.id)}
                      aria-label={tab.isPlaying ? `Pause ${tab.title}` : `Play ${tab.title}`}
                      className={`mt-0.5 w-9 h-9 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        tab.isPlaying
                          ? 'bg-[#E8A317] border-[#E8A317] text-[#0C0E12]'
                          : 'bg-[#13161C] border-[#242934] text-[#EEF0F4] hover:bg-[#1A1E26]'
                      }`}
                    >
                      {tab.isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <button
                        type="button"
                        onClick={() => onInspectByUrl(tab.url)}
                        className="text-left text-[15px] font-medium text-[#EEF0F4] hover:text-[#E8A317] transition-colors truncate block w-full"
                      >
                        {tab.title}
                      </button>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#9AA3B2]">
                        <span className="inline-flex items-center gap-1.5 text-[#9AA3B2]">
                          <PlatformIcon platform={tab.platform} className="w-3.5 h-3.5 text-[#6B7382]" />
                          {PLATFORM_LABELS[tab.platform]}
                        </span>
                        <span className="text-[#6B7382]" aria-hidden="true">·</span>
                        <span className="truncate max-w-[200px]">{getDomainLabel(tab.url)}</span>
                        {noteCount > 0 && (
                          <>
                            <span className="text-[#6B7382]" aria-hidden="true">·</span>
                            <span>
                              {noteCount} {noteCount === 1 ? 'note' : 'notes'}
                            </span>
                          </>
                        )}
                        {tab.lastSavedAt && (
                          <>
                            <span className="text-[#6B7382]" aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[#22C55E]">
                              <Check className="w-3 h-3" />
                              Saved {formatRelativeTime(tab.lastSavedAt)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-1.5 shrink-0 pl-12 lg:pl-0">
                    <button
                      type="button"
                      onClick={() => onToggleAutoTrack(tab.id)}
                      className={`px-2.5 py-1.5 rounded-md text-[12px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        tab.autoTrack
                          ? 'border-[#242934] bg-[#1A1E26] text-[#EEF0F4]'
                          : 'border-[#242934] bg-transparent text-[#6B7382] hover:text-[#9AA3B2]'
                      }`}
                    >
                      {tab.autoTrack ? 'Auto on' : 'Auto off'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSaveSingleTab(tab.id)}
                      title="Save current timestamp"
                      aria-label={`Save ${tab.title}`}
                      className="p-2 rounded-md text-[#9AA3B2] hover:text-[#E8A317] hover:bg-[#1A1E26] transition-colors"
                    >
                      <BookmarkPlus className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onCopyLink(resumeUrl, `Copied resume link at ${formatTime(tab.currentTime)}`)}
                      title="Copy timestamp resume link"
                      aria-label={`Copy resume link for ${tab.title}`}
                      className="p-2 rounded-md text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
                    >
                      <Copy className="w-4 h-4" />
                    </button>

                    <a
                      href={resumeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open at exact timestamp"
                      aria-label={`Open ${tab.title} at ${formatTime(tab.currentTime)}`}
                      className="p-2 rounded-md text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>

                    <button
                      type="button"
                      onClick={() => onRemoveTab(tab.id)}
                      title="Close simulated tab"
                      aria-label={`Close ${tab.title}`}
                      className="p-2 rounded-md text-[#6B7382] hover:text-[#EF4444] hover:bg-[#1A1E26] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Scrubber bar row */}
                <div className="mt-4 pl-12 flex items-center gap-4">
                  <div className="relative flex-1 flex items-center">
                    <div className="relative w-full h-1 bg-[#1A1E26] rounded-full overflow-hidden pointer-events-none">
                      <div
                        className="h-full bg-[#E8A317]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {/* Cue note ticks */}
                    {matchingItem?.notes.map((note) => {
                      const pos = getProgressPercent(note.timeSeconds, tab.duration);
                      return (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => onScrubTab(tab.id, note.timeSeconds)}
                          title={`Jump to note at ${formatTime(note.timeSeconds)}: ${note.text}`}
                          style={{ left: `${pos}%` }}
                          className="absolute -translate-x-1/2 w-1.5 h-3 bg-[#EEF0F4]/80 hover:bg-[#E8A317] rounded-xs transition-colors z-10"
                          aria-label={`Jump to note at ${formatTime(note.timeSeconds)}`}
                        />
                      );
                    })}
                    <input
                      type="range"
                      min={0}
                      max={tab.duration}
                      step={1}
                      value={Math.min(tab.duration, Math.floor(tab.currentTime))}
                      onChange={(e) => onScrubTab(tab.id, Number(e.target.value))}
                      aria-label={`Seek timeline for ${tab.title}`}
                      className="cue-scrubber absolute inset-0 w-full h-5 -top-2 z-20"
                    />
                  </div>

                  <div className="font-mono text-[12px] tabular-nums text-[#9AA3B2] whitespace-nowrap shrink-0 flex items-center gap-2">
                    <span className="text-[#EEF0F4]">{formatTime(tab.currentTime)}</span>
                    <span className="text-[#6B7382]">/</span>
                    <span>{formatTime(tab.duration)}</span>
                    <span className="text-[#6B7382] w-9 text-right">{pct}%</span>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
