import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Link2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Collection, TimelineItem } from '../types/cuemark';
import {
  buildResumeUrl,
  buildShareHashLink,
  detectPlatform,
  formatTime,
  getProgressPercent,
  parseTimeInput,
  PLATFORM_LABELS,
  stripTimestampFromUrl,
  validateUrl,
} from '../utils/urlAndTime';
import { PlatformIcon } from './PlatformIcon';

interface DetailDrawerProps {
  item: TimelineItem | null;
  collections: Collection[];
  onClose: () => void;
  onUpdateItem: (itemId: string, patch: Partial<TimelineItem>) => void;
  onDeleteItem: (itemId: string) => void;
  onAddNote: (itemId: string, timeSeconds: number, text: string) => void;
  onDeleteNote: (itemId: string, noteId: string) => void;
  onCopy: (text: string, label: string) => void;
}

export function DetailDrawer({
  item,
  collections,
  onClose,
  onUpdateItem,
  onDeleteItem,
  onAddNote,
  onDeleteNote,
  onCopy,
}: DetailDrawerProps) {
  const [titleDraft, setTitleDraft] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [timeDraft, setTimeDraft] = useState('');
  const [durationDraft, setDurationDraft] = useState('');
  const [tagsDraft, setTagsDraft] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteTimeDraft, setNoteTimeDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!item) return;
    setTitleDraft(item.title);
    setUrlDraft(item.url);
    setUrlError(null);
    setTimeDraft(formatTime(item.currentTime));
    setDurationDraft(formatTime(item.duration));
    setTagsDraft(item.tags.join(', '));
    setNoteTimeDraft(formatTime(item.currentTime));
    setNoteText('');
    setConfirmDelete(false);
  }, [item]);

  if (!item) return null;

  const pct = getProgressPercent(item.currentTime, item.duration);
  const resumeUrl = buildResumeUrl(item.url, item.currentTime, item.platform);
  const shareLink = buildShareHashLink(item);

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== item.title) {
      onUpdateItem(item.id, { title: trimmed });
    }
  };

  const commitUrl = () => {
    const check = validateUrl(urlDraft);
    if (!check.valid) {
      setUrlError(check.error ?? 'Invalid URL');
      return;
    }
    setUrlError(null);
    const clean = stripTimestampFromUrl(check.normalized);
    if (clean !== item.url) {
      onUpdateItem(item.id, { url: clean, platform: detectPlatform(clean) });
    }
  };

  const commitTime = () => {
    const parsed = parseTimeInput(timeDraft);
    if (parsed === null) {
      setTimeDraft(formatTime(item.currentTime));
      return;
    }
    const clamped = Math.max(0, Math.min(item.duration, parsed));
    setTimeDraft(formatTime(clamped));
    setNoteTimeDraft(formatTime(clamped));
    onUpdateItem(item.id, {
      currentTime: clamped,
      completed: clamped >= item.duration * 0.95,
    });
  };

  const commitDuration = () => {
    const parsed = parseTimeInput(durationDraft);
    if (parsed === null || parsed < 10) {
      setDurationDraft(formatTime(item.duration));
      return;
    }
    const clampedTime = Math.min(item.currentTime, parsed);
    setDurationDraft(formatTime(parsed));
    setTimeDraft(formatTime(clampedTime));
    onUpdateItem(item.id, { duration: parsed, currentTime: clampedTime });
  };

  const commitTags = () => {
    const parsed = tagsDraft
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);
    const unique = Array.from(new Set(parsed));
    onUpdateItem(item.id, { tags: unique });
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteText.trim();
    if (!trimmed) return;
    const parsed = parseTimeInput(noteTimeDraft);
    const seconds = parsed !== null ? Math.max(0, Math.min(item.duration, parsed)) : item.currentTime;
    onAddNote(item.id, seconds, trimmed);
    setNoteText('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Timeline details"
        className="relative z-10 w-full max-w-[460px] h-full bg-[#13161C] border-l border-[#242934] flex flex-col"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-5 h-14 border-b border-[#242934] shrink-0">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[#9AA3B2]">
            <PlatformIcon platform={item.platform} className="w-4 h-4 text-[#E8A317]" />
            <span>{PLATFORM_LABELS[item.platform]}</span>
            <span className="text-[#6B7382]" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#EEF0F4]">{pct}%</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateItem(item.id, { completed: !item.completed })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                item.completed
                  ? 'bg-[#22C55E]/15 text-[#22C55E]'
                  : 'bg-[#1A1E26] text-[#9AA3B2] hover:text-[#EEF0F4]'
              }`}
            >
              {item.completed ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Circle className="w-3.5 h-3.5" />
              )}
              {item.completed ? 'Completed' : 'Mark done'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="p-1.5 rounded-md text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Title & URL */}
          <div className="space-y-3">
            <div>
              <label className="block text-[12px] text-[#6B7382] mb-1">Title</label>
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] text-[14px] font-medium text-[#EEF0F4] focus:border-[#E8A317] outline-none"
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#6B7382] mb-1">Base URL</label>
              <input
                type="url"
                value={urlDraft}
                onChange={(e) => {
                  setUrlDraft(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                onBlur={commitUrl}
                className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] text-[12px] font-mono text-[#9AA3B2] focus:border-[#E8A317] focus:text-[#EEF0F4] outline-none"
              />
              {urlError && <p className="mt-1 text-[12px] text-[#EF4444]">{urlError}</p>}
            </div>
          </div>

          {/* Interactive Timeline Scrubber */}
          <div className="space-y-3 pt-4 border-t border-[#242934]">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#EEF0F4]">Playback position</span>
              <span className="font-mono text-[12px] tabular-nums text-[#E8A317]">
                {formatTime(item.currentTime)} / {formatTime(item.duration)}
              </span>
            </div>

            <div className="relative flex items-center h-6">
              <div className="relative w-full h-1.5 bg-[#0C0E12] rounded-full overflow-hidden pointer-events-none">
                <div className="h-full bg-[#E8A317]" style={{ width: `${pct}%` }} />
              </div>
              {item.notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onUpdateItem(item.id, { currentTime: n.timeSeconds });
                    setTimeDraft(formatTime(n.timeSeconds));
                    setNoteTimeDraft(formatTime(n.timeSeconds));
                  }}
                  title={`${formatTime(n.timeSeconds)} — ${n.text}`}
                  style={{ left: `${getProgressPercent(n.timeSeconds, item.duration)}%` }}
                  className="absolute -translate-x-1/2 w-1.5 h-3.5 bg-[#EEF0F4] hover:bg-[#E8A317] rounded-xs z-10"
                  aria-label={`Jump to note at ${formatTime(n.timeSeconds)}`}
                />
              ))}
              <input
                type="range"
                min={0}
                max={item.duration}
                value={Math.min(item.duration, Math.floor(item.currentTime))}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setTimeDraft(formatTime(val));
                  setNoteTimeDraft(formatTime(val));
                  onUpdateItem(item.id, {
                    currentTime: val,
                    completed: val >= item.duration * 0.95,
                  });
                }}
                aria-label="Adjust playback timestamp"
                className="cue-scrubber absolute inset-0 w-full z-20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] text-[#6B7382] mb-1">Current time</label>
                <input
                  type="text"
                  value={timeDraft}
                  onChange={(e) => setTimeDraft(e.target.value)}
                  onBlur={commitTime}
                  onKeyDown={(e) => e.key === 'Enter' && commitTime()}
                  placeholder="MM:SS or HH:MM:SS"
                  className="w-full px-3 py-1.5 rounded-md bg-[#0C0E12] border border-[#242934] font-mono text-[13px] tabular-nums text-[#EEF0F4] focus:border-[#E8A317] outline-none"
                />
              </div>
              <div>
                <label className="block text-[12px] text-[#6B7382] mb-1">Total duration</label>
                <input
                  type="text"
                  value={durationDraft}
                  onChange={(e) => setDurationDraft(e.target.value)}
                  onBlur={commitDuration}
                  onKeyDown={(e) => e.key === 'Enter' && commitDuration()}
                  placeholder="HH:MM:SS"
                  className="w-full px-3 py-1.5 rounded-md bg-[#0C0E12] border border-[#242934] font-mono text-[13px] tabular-nums text-[#EEF0F4] focus:border-[#E8A317] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Shareable Resume Links */}
          <div className="space-y-3 pt-4 border-t border-[#242934]">
            <span className="block text-[12px] font-medium text-[#EEF0F4]">Resume & share links</span>

            <div className="rounded-md bg-[#0C0E12] border border-[#242934] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-[#9AA3B2]">Direct timestamp URL</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onCopy(resumeUrl, `Copied direct resume link (${formatTime(item.currentTime)})`)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[12px] text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                  <a
                    href={resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[12px] text-[#E8A317] hover:bg-[#1A1E26] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open
                  </a>
                </div>
              </div>
              <p className="font-mono text-[11px] text-[#6B7382] break-all leading-relaxed">
                {resumeUrl}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onCopy(shareLink, 'Copied portable ContinueTab handoff link')}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-md border border-[#242934] bg-[#1A1E26] text-[12px] font-medium text-[#EEF0F4] hover:border-[#E8A317]/60 transition-colors"
            >
              <Link2 className="w-3.5 h-3.5 text-[#E8A317]" />
              Copy ContinueTab cross-device handoff link
            </button>
          </div>

          {/* Organization */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#242934]">
            <div>
              <label className="block text-[12px] text-[#6B7382] mb-1">Collection</label>
              <select
                value={item.collectionId ?? ''}
                onChange={(e) =>
                  onUpdateItem(item.id, { collectionId: e.target.value || null })
                }
                className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] text-[13px] text-[#EEF0F4] focus:border-[#E8A317] outline-none"
              >
                <option value="">None</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] text-[#6B7382] mb-1">Tags (comma separated)</label>
              <input
                type="text"
                value={tagsDraft}
                onChange={(e) => setTagsDraft(e.target.value)}
                onBlur={commitTags}
                placeholder="design, lecture"
                className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
              />
            </div>
          </div>

          {/* Timestamp Notes */}
          <div className="space-y-3 pt-4 border-t border-[#242934]">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#EEF0F4]">
                Timestamp notes ({item.notes.length})
              </span>
            </div>

            <form onSubmit={handleNoteSubmit} className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteTimeDraft}
                  onChange={(e) => setNoteTimeDraft(e.target.value)}
                  aria-label="Note timestamp"
                  className="w-24 px-2.5 py-1.5 rounded-md bg-[#0C0E12] border border-[#242934] font-mono text-[12px] tabular-nums text-[#E8A317] focus:border-[#E8A317] outline-none shrink-0"
                />
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Pin a note at this moment..."
                  className="flex-1 px-3 py-1.5 rounded-md bg-[#0C0E12] border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
                />
                <button
                  type="submit"
                  aria-label="Add timestamp note"
                  className="px-3 py-1.5 rounded-md bg-[#E8A317] text-[#0C0E12] text-[12px] font-semibold hover:bg-[#F2B431] transition-colors shrink-0 inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Pin
                </button>
              </div>
            </form>

            {item.notes.length === 0 ? (
              <p className="text-[12px] text-[#6B7382] py-2">
                No cue notes pinned yet. Add notes above to mark chapters or quotes.
              </p>
            ) : (
              <ul className="divide-y divide-[#242934]">
                {[...item.notes]
                  .sort((a, b) => a.timeSeconds - b.timeSeconds)
                  .map((note) => {
                    const noteUrl = buildResumeUrl(item.url, note.timeSeconds, item.platform);
                    return (
                      <li key={note.id} className="py-2.5 flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateItem(item.id, { currentTime: note.timeSeconds });
                            setTimeDraft(formatTime(note.timeSeconds));
                            setNoteTimeDraft(formatTime(note.timeSeconds));
                          }}
                          className="font-mono text-[12px] tabular-nums text-[#E8A317] hover:underline shrink-0 pt-0.5"
                          title="Jump scrubber to this timestamp"
                        >
                          {formatTime(note.timeSeconds)}
                        </button>
                        <p className="flex-1 text-[13px] text-[#EEF0F4] leading-snug">
                          {note.text}
                        </p>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onCopy(noteUrl, `Copied link at ${formatTime(note.timeSeconds)}`)
                            }
                            aria-label="Copy link at note timestamp"
                            className="p-1 rounded text-[#6B7382] hover:text-[#EEF0F4]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteNote(item.id, note.id)}
                            aria-label="Delete note"
                            className="p-1 rounded text-[#6B7382] hover:text-[#EF4444]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#242934] flex items-center justify-between shrink-0 bg-[#0C0E12]/60">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-[#EF4444]">Delete this timeline?</span>
              <button
                type="button"
                onClick={() => {
                  onDeleteItem(item.id);
                  onClose();
                }}
                className="px-2.5 py-1 rounded bg-[#EF4444] text-white text-[12px] font-medium hover:bg-[#DC2626]"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1 text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 text-[12px] text-[#9AA3B2] hover:text-[#EF4444] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete timeline
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md bg-[#1A1E26] text-[12px] font-medium text-[#EEF0F4] hover:bg-[#242934] transition-colors"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
