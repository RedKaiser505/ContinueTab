import { useState } from 'react';
import {
  Activity,
  Bookmark,
  FolderPlus,
  Layers,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { Collection, NavView } from '../types/cuemark';

interface SidebarProps {
  activeView: NavView;
  selectedCollectionId: string | null;
  selectedTag: string | null;
  collections: Collection[];
  allTags: { tag: string; count: number }[];
  counts: {
    activeTabs: number;
    snapshots: number;
    items: number;
    byCollection: Record<string, number>;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectView: (view: NavView) => void;
  onSelectCollection: (collectionId: string | null) => void;
  onSelectTag: (tag: string | null) => void;
  onAddCollection: (name: string) => void;
  onDeleteCollection: (collectionId: string) => void;
}

export function Sidebar({
  activeView,
  selectedCollectionId,
  selectedTag,
  collections,
  allTags,
  counts,
  mobileOpen,
  onCloseMobile,
  onSelectView,
  onSelectCollection,
  onSelectTag,
  onAddCollection,
  onDeleteCollection,
}: SidebarProps) {
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [newColName, setNewColName] = useState('');

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;
    onAddCollection(trimmed);
    setNewColName('');
    setCreatingCollection(false);
  };

  const navItems: { id: NavView; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'tracker', label: 'Live Tracker', icon: <Activity className="w-4 h-4" />, count: counts.activeTabs },
    { id: 'snapshots', label: 'Snapshots', icon: <Layers className="w-4 h-4" />, count: counts.snapshots },
    { id: 'library', label: 'All Timelines', icon: <Bookmark className="w-4 h-4" />, count: counts.items },
    { id: 'sync', label: 'Sync & Extension', icon: <RefreshCw className="w-4 h-4" /> },
  ];

  const content = (
    <div className="flex h-full flex-col bg-[#13161C] border-r border-[#242934] select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between h-14 px-5 border-b border-[#242934] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('tracker');
            onSelectCollection(null);
            onSelectTag(null);
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
            <rect x="2" y="3" width="20" height="18" rx="4" fill="#1A1E26" stroke="#323948" strokeWidth="1.5" />
            <rect x="6.5" y="7" width="2.75" height="10" rx="1" fill="#E8A317" />
            <path d="M11.5 7.5L18 12L11.5 16.5V7.5Z" fill="#EEF0F4" />
          </svg>
          <span className="font-display text-[15px] font-semibold tracking-tight text-[#EEF0F4]">
            ContinueTab
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Nav */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <nav aria-label="Primary workspace navigation" className="space-y-0.5">
          {navItems.map((item) => {
            const isActive =
              activeView === item.id &&
              (item.id !== 'library' || (!selectedCollectionId && !selectedTag));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  if (item.id !== 'library') {
                    onSelectCollection(null);
                    onSelectTag(null);
                  } else {
                    onSelectCollection(null);
                    onSelectTag(null);
                  }
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1A1E26] text-[#EEF0F4]'
                    : 'text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]/60'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <span className={isActive ? 'text-[#E8A317]' : 'text-[#6B7382]'}>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="font-mono text-[11px] tabular-nums text-[#6B7382]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Collections */}
        <div>
          <div className="flex items-center justify-between px-3 mb-1.5">
            <span className="text-[12px] font-medium text-[#6B7382]">Collections</span>
            <button
              type="button"
              onClick={() => setCreatingCollection((prev) => !prev)}
              aria-label="New collection"
              className="p-1 rounded text-[#6B7382] hover:text-[#EEF0F4] hover:bg-[#1A1E26] transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {creatingCollection && (
            <form onSubmit={handleCreateSubmit} className="px-2 mb-2">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Collection name"
                autoFocus
                className="w-full px-2.5 py-1.5 rounded-md bg-[#0C0E12] border border-[#242934] text-[12px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none"
              />
              <div className="flex items-center gap-2 mt-1.5">
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-[#E8A317] text-[#0C0E12] text-[11px] font-semibold hover:bg-[#F2B431] transition-colors"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingCollection(false);
                    setNewColName('');
                  }}
                  className="px-2 py-1 text-[11px] text-[#9AA3B2] hover:text-[#EEF0F4]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {collections.length === 0 ? (
              <p className="px-3 py-1.5 text-[12px] text-[#6B7382]">No collections yet</p>
            ) : (
              collections.map((col) => {
                const isActive = activeView === 'library' && selectedCollectionId === col.id;
                const count = counts.byCollection[col.id] ?? 0;
                return (
                  <div
                    key={col.id}
                    className={`group flex items-center justify-between rounded-md transition-colors ${
                      isActive
                        ? 'bg-[#1A1E26] text-[#EEF0F4]'
                        : 'text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectView('library');
                        onSelectCollection(col.id);
                        onSelectTag(null);
                        onCloseMobile();
                      }}
                      className="flex-1 flex items-center justify-between gap-2 px-3 py-1.5 text-left text-[13px] truncate"
                    >
                      <span className="truncate">{col.name}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[#6B7382] group-hover:hidden">
                        {count}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCollection(col.id)}
                      aria-label={`Delete collection ${col.name}`}
                      className="hidden group-hover:flex p-1.5 mr-1 text-[#6B7382] hover:text-[#EF4444] transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Tags */}
        {allTags.length > 0 && (
          <div>
            <div className="px-3 mb-1.5">
              <span className="text-[12px] font-medium text-[#6B7382]">Tags</span>
            </div>
            <div className="space-y-0.5">
              {allTags.slice(0, 12).map(({ tag, count }) => {
                const isActive = activeView === 'library' && selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      onSelectView('library');
                      onSelectTag(isActive ? null : tag);
                      onSelectCollection(null);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-md text-[12px] transition-colors ${
                      isActive
                        ? 'bg-[#1A1E26] text-[#E8A317] font-medium'
                        : 'text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]/60'
                    }`}
                  >
                    <span className="truncate">{tag}</span>
                    <span className="font-mono text-[11px] tabular-nums text-[#6B7382]">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Subtle footer note */}
      <div className="px-5 py-3.5 border-t border-[#242934] shrink-0">
        <p className="text-[12px] text-[#6B7382] leading-snug">
          Stored locally in your browser. Export JSON anytime to sync across devices.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0">{content}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
