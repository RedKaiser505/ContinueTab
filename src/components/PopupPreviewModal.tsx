import { useMemo, useState } from 'react';
import { Copy, ExternalLink, Layers, Save, Search, X } from 'lucide-react';
import type { ActiveTab, TimelineItem } from '../types/cuemark';
import {
  buildResumeUrl,
  formatTime,
  getDomainLabel,
  getProgressPercent,
} from '../utils/urlAndTime';
import { PlatformIcon } from './PlatformIcon';

interface PopupPreviewModalProps {
  open: boolean;
  items: TimelineItem[];
  activeTabs: ActiveTab[];
  onClose: () => void;
  onSaveTopTab: () => void;
  onSaveAllTabs: () => void;
  onCopyLink: (url: string, label: string) => void;
  onOpenExport: () => void;
}

export function PopupPreviewModal({
  open,
  items,
  activeTabs,
  onClose,
  onSaveTopTab,
  onSaveAllTabs,
  onCopyLink,
  onOpenExport,
}: PopupPreviewModalProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...items]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .filter((it) => !q || `${it.title} ${it.url} ${it.tags.join(' ')}`.toLowerCase().includes(q))
      .slice(0, 8);
  }, [items, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end pt-16 pr-4 sm:pr-6">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Extension popup preview"
        className="relative z-10 w-[380px] max-w-[calc(100vw-2rem)] rounded-xl border border-[#323948] bg-[#0C0E12] shadow-2xl overflow-hidden flex flex-col max-h-[560px]"
      >
        {/* Extension Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#13161C] border-b border-[#242934]">
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <rect x="2" y="3" width="20" height="18" rx="4" fill="#1A1E26" stroke="#323948" strokeWidth="1.5" />
              <rect x="6.5" y="7" width="2.75" height="10" rx="1" fill="#E8A317" />
              <path d="M11.5 7.5L18 12L11.5 16.5V7.5Z" fill="#EEF0F4" />
            </svg>
            <span className="font-display text-[13px] font-semibold text-[#EEF0F4]">ContinueTab</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSaveTopTab}
              disabled={activeTabs.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1A1E26] border border-[#242934] text-[12px] font-medium text-[#EEF0F4] hover:bg-[#242934] disabled:opacity-40 whitespace-nowrap"
            >
              <Save className="w-3 h-3" />
              Save tab
            </button>
            <button
              type="button"
              onClick={onSaveAllTabs}
              disabled={activeTabs.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#E8A317] text-[#0C0E12] text-[12px] font-semibold hover:bg-[#F2B431] disabled:opacity-40 whitespace-nowrap"
            >
              <Layers className="w-3 h-3" />
              Save all
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup preview"
              className="p-1 ml-0.5 rounded text-[#6B7382] hover:text-[#EEF0F4]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mini Search */}
        <div className="px-3.5 py-2.5 border-b border-[#242934]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6B7382] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Quick resume search..."
              autoFocus
              className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#13161C] border border-[#242934] text-[12px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#242934]/60">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-[12px] text-[#6B7382]">
              No matching timelines found.
            </div>
          ) : (
            filtered.map((item) => {
              const pct = getProgressPercent(item.currentTime, item.duration);
              const resumeUrl = buildResumeUrl(item.url, item.currentTime, item.platform);
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 hover:bg-[#13161C] transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={resumeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[13px] font-medium text-[#EEF0F4] hover:text-[#E8A317] truncate flex-1"
                    >
                      {item.title}
                    </a>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onCopyLink(resumeUrl, `Copied at ${formatTime(item.currentTime)}`)}
                        aria-label={`Copy link for ${item.title}`}
                        className="p-1 rounded text-[#6B7382] hover:text-[#EEF0F4]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${item.title}`}
                        className="p-1 rounded text-[#6B7382] hover:text-[#E8A317]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#9AA3B2]">
                    <span className="inline-flex items-center gap-1.5">
                      <PlatformIcon platform={item.platform} className="w-3 h-3 text-[#6B7382]" />
                      {getDomainLabel(item.url)}
                    </span>
                    <span className="font-mono tabular-nums text-[#EEF0F4]">
                      {formatTime(item.currentTime)}
                      <span className="text-[#6B7382]"> / {formatTime(item.duration)}</span>
                    </span>
                  </div>

                  <div className="h-[3px] rounded-full bg-[#1A1E26] overflow-hidden">
                    <div
                      className={`h-full ${item.completed ? 'bg-[#22C55E]' : 'bg-[#E8A317]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Popup Footer */}
        <div className="px-4 py-2.5 bg-[#13161C] border-t border-[#242934] flex items-center justify-between text-[12px]">
          <span className="text-[#6B7382]">{activeTabs.length} open tabs in preview</span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenExport();
            }}
            className="text-[#E8A317] hover:underline font-medium"
          >
            Download extension
          </button>
        </div>
      </div>
    </div>
  );
}
