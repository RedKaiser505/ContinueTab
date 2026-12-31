import { useState } from 'react';
import { X } from 'lucide-react';
import type { Collection } from '../types/cuemark';
import {
  extractTimestampFromUrl,
  formatTime,
  parseTimeInput,
  stripTimestampFromUrl,
  validateUrl,
} from '../utils/urlAndTime';

export interface NewTabInput {
  title: string;
  url: string;
  currentTime: number;
  duration: number;
  collectionId: string | null;
  tags: string[];
  initialNote?: string;
  addToActiveDeck: boolean;
}

interface AddTabModalProps {
  open: boolean;
  collections: Collection[];
  defaultAddToDeck: boolean;
  onClose: () => void;
  onSubmit: (data: NewTabInput) => void;
}

export function AddTabModal({
  open,
  collections,
  defaultAddToDeck,
  onClose,
  onSubmit,
}: AddTabModalProps) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [currentTimeStr, setCurrentTimeStr] = useState('00:00');
  const [durationStr, setDurationStr] = useState('45:00');
  const [collectionId, setCollectionId] = useState('');
  const [tagsStr, setTagsStr] = useState('');
  const [note, setNote] = useState('');
  const [addToDeck, setAddToDeck] = useState(defaultAddToDeck);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleUrlBlur = () => {
    const check = validateUrl(url);
    if (!check.valid) return;
    const extracted = extractTimestampFromUrl(check.normalized);
    if (extracted !== null && extracted > 0) {
      setCurrentTimeStr(formatTime(extracted));
    }
    if (!title.trim()) {
      try {
        const u = new URL(check.normalized);
        setTitle(u.hostname.replace(/^www\./, '') + u.pathname.slice(0, 32));
      } catch {
        // leave empty
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateUrl(url);
    if (!check.valid) {
      setError(check.error ?? 'Enter a valid URL.');
      return;
    }

    const duration = parseTimeInput(durationStr) ?? 2700;
    const currentRaw = parseTimeInput(currentTimeStr) ?? 0;
    const safeDuration = Math.max(30, duration);
    const safeCurrent = Math.max(0, Math.min(safeDuration, currentRaw));
    const cleanUrl = stripTimestampFromUrl(check.normalized);

    const tags = Array.from(
      new Set(
        tagsStr
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      )
    );

    onSubmit({
      title: title.trim() || cleanUrl,
      url: cleanUrl,
      currentTime: safeCurrent,
      duration: safeDuration,
      collectionId: collectionId || null,
      tags,
      initialNote: note.trim() || undefined,
      addToActiveDeck: addToDeck,
    });

    setUrl('');
    setTitle('');
    setCurrentTimeStr('00:00');
    setDurationStr('45:00');
    setCollectionId('');
    setTagsStr('');
    setNote('');
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add media timeline"
        className="relative z-10 w-full max-w-[480px] rounded-xl border border-[#242934] bg-[#13161C] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#242934]">
          <h2 className="text-[16px] font-semibold text-[#EEF0F4]">Add media timeline</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-[12px] text-[#9AA3B2] mb-1">Media URL</label>
            <input
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError(null);
              }}
              onBlur={handleUrlBlur}
              placeholder="https://www.youtube.com/watch?v=...&t=120s"
              autoFocus
              className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] text-[13px] font-mono text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
            />
            {error && <p className="mt-1 text-[12px] text-[#EF4444]">{error}</p>}
          </div>

          <div>
            <label className="block text-[12px] text-[#9AA3B2] mb-1">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Lecture, film, or podcast title"
              className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-[#9AA3B2] mb-1">Current time</label>
              <input
                type="text"
                value={currentTimeStr}
                onChange={(e) => setCurrentTimeStr(e.target.value)}
                placeholder="12:30"
                className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] font-mono text-[13px] tabular-nums text-[#EEF0F4] focus:border-[#E8A317] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#9AA3B2] mb-1">Duration</label>
              <input
                type="text"
                value={durationStr}
                onChange={(e) => setDurationStr(e.target.value)}
                placeholder="01:15:00"
                className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] font-mono text-[13px] tabular-nums text-[#EEF0F4] focus:border-[#E8A317] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-[#9AA3B2] mb-1">Collection</label>
              <select
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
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
              <label className="block text-[12px] text-[#9AA3B2] mb-1">Tags</label>
              <input
                type="text"
                value={tagsStr}
                onChange={(e) => setTagsStr(e.target.value)}
                placeholder="study, audio"
                className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] text-[#9AA3B2] mb-1">Timestamp note (optional)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Where you left off or key takeaway..."
              className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] text-[13px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-[12px] text-[#9AA3B2] cursor-pointer">
            <input
              type="checkbox"
              checked={addToDeck}
              onChange={(e) => setAddToDeck(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-[#E8A317]"
            />
            <span>Also open in Live Tracker deck</span>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md text-[13px] text-[#9AA3B2] hover:text-[#EEF0F4] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-[#E8A317] text-[#0C0E12] text-[13px] font-semibold hover:bg-[#F2B431] transition-colors"
            >
              Save timeline
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
