import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AccentPreset,
  CueMarkState,
  ImportDiffSummary,
  ImportPayload,
  SyncPreferences,
} from '../types/cuemark';
import {
  buildExtensionZipBlob,
  getExtensionFiles,
  triggerFileDownload,
  type ExtensionBrowser,
} from '../utils/extensionBuilder';
import { buildExportJson, parseAndDiffImport } from '../utils/storage';
import { formatRelativeTime } from '../utils/urlAndTime';

const ACCENT_PRESETS: { id: AccentPreset; label: string; hex: string }[] = [
  { id: 'amber', label: 'Amber', hex: '#E8A317' },
  { id: 'sky', label: 'Sky', hex: '#38BDF8' },
  { id: 'emerald', label: 'Emerald', hex: '#34D399' },
  { id: 'rose', label: 'Rose', hex: '#F472B6' },
];

interface SyncExportViewProps {
  state: CueMarkState;
  onUpdatePreferences: (patch: Partial<SyncPreferences>) => void;
  onExportCompleted: () => void;
  onApplyImport: (payload: ImportPayload, mode: 'merge' | 'replace') => void;
  onResetEmpty: () => void;
  onRestoreSamples: () => void;
  onCopy: (text: string, label: string) => void;
}

export function SyncExportView({
  state,
  onUpdatePreferences,
  onExportCompleted,
  onApplyImport,
  onResetEmpty,
  onRestoreSamples,
  onCopy,
}: SyncExportViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pasteText, setPasteText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingDiff, setPendingDiff] = useState<ImportDiffSummary | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const [extEdition, setExtEdition] = useState<'simple' | 'pro'>('pro');
  const [extBrowser, setExtBrowser] = useState<ExtensionBrowser>(() =>
    typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent) ? 'firefox' : 'chrome'
  );
  const extFiles = useMemo(() => getExtensionFiles(extEdition, extBrowser), [extEdition, extBrowser]);
  const [selectedFile, setSelectedFile] = useState('manifest.json');
  const activeExtFile = extFiles.find((f) => f.name === selectedFile) ?? extFiles[0];

  const handleDownloadBackup = () => {
    const json = buildExportJson(state);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      new Blob([json], { type: 'application/json' }),
      `continuetab-backup-${dateStamp}.json`
    );
    onExportCompleted();
  };

  const handleCopyBackup = () => {
    onCopy(buildExportJson(state), 'Copied full JSON backup to clipboard');
    onExportCompleted();
  };

  const runPreview = (rawText: string) => {
    setImportError(null);
    const { diff, error } = parseAndDiffImport(rawText, state);
    if (error || !diff) {
      setPendingDiff(null);
      setImportError(error ?? 'Unable to parse backup file.');
      return;
    }
    setPendingDiff(diff);
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPasteText(text);
    runPreview(text);
    e.target.value = '';
  };

  const handleCommitImport = (mode: 'merge' | 'replace') => {
    if (!pendingDiff) return;
    onApplyImport(pendingDiff.payload, mode);
    setPendingDiff(null);
    setPasteText('');
    setImportError(null);
  };

  const handleDownloadExtensionZip = async () => {
    const blob = await buildExtensionZipBlob(extEdition, extBrowser);
    const suffix = extBrowser === 'firefox' ? '-firefox' : '';
    triggerFileDownload(blob, `continuetab-${extEdition}${suffix}-extension.zip`);
  };

  const handleDownloadSingleFile = () => {
    triggerFileDownload(
      new Blob([activeExtFile.content], { type: 'text/plain;charset=utf-8' }),
      activeExtFile.name
    );
  };

  return (
    <div className="space-y-10">
      <div className="space-y-1.5">
        <h1 className="text-[24px] font-semibold tracking-tight text-[#EEF0F4]">
          Sync & browser extension
        </h1>
        <p className="text-[13px] text-[#9AA3B2]">
          Zero-cost local sync using portable JSON backups, plus a ready-to-load Manifest V3 extension.
        </p>
      </div>

      {/* Section 1: Cross-Device JSON Sync */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Export Card */}
        <div className="rounded-lg border border-[#242934] bg-[#13161C] p-6 space-y-5 flex flex-col">
          <div className="space-y-1">
            <h2 className="text-[16px] font-semibold text-[#EEF0F4]">Export local backup</h2>
            <p className="text-[13px] text-[#9AA3B2]">
              Download your timelines, notes, collections, and snapshots as one lightweight JSON file to move between devices.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 py-3 border-y border-[#242934] text-[12px]">
            <div>
              <div className="text-[#6B7382]">Timelines</div>
              <div className="font-mono text-[18px] font-semibold tabular-nums text-[#EEF0F4] mt-0.5">
                {state.items.length}
              </div>
            </div>
            <div>
              <div className="text-[#6B7382]">Snapshots</div>
              <div className="font-mono text-[18px] font-semibold tabular-nums text-[#EEF0F4] mt-0.5">
                {state.snapshots.length}
              </div>
            </div>
            <div>
              <div className="text-[#6B7382]">Last export</div>
              <div className="text-[13px] font-medium text-[#EEF0F4] mt-1.5">
                {formatRelativeTime(state.preferences.lastExportAt)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E8A317] text-[#0C0E12] text-[13px] font-semibold hover:bg-[#F2B431] transition-colors"
            >
              <Download className="w-4 h-4" />
              Download JSON
            </button>
            <button
              type="button"
              onClick={handleCopyBackup}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[#242934] bg-[#1A1E26] text-[13px] font-medium text-[#EEF0F4] hover:bg-[#242934] transition-colors"
            >
              <Copy className="w-4 h-4 text-[#9AA3B2]" />
              Copy JSON
            </button>
          </div>

          <div className="mt-auto pt-4 border-t border-[#242934] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onRestoreSamples}
              className="inline-flex items-center gap-1.5 text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Load starter examples
            </button>

            {confirmClear ? (
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#EF4444]">Clear all local data?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetEmpty();
                    setConfirmClear(false);
                  }}
                  className="px-2.5 py-1 rounded bg-[#EF4444] text-white text-[12px] font-medium hover:bg-[#DC2626]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 text-[12px] text-[#9AA3B2] hover:text-[#EF4444] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear local storage
              </button>
            )}
          </div>
        </div>

        {/* Import Card */}
        <div className="rounded-lg border border-[#242934] bg-[#13161C] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold text-[#EEF0F4]">Import & merge backup</h2>
              <p className="text-[13px] text-[#9AA3B2]">
                Upload a JSON file from another device or paste it below. Merging always keeps the newest timestamp and combines notes.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFilePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#242934] bg-[#1A1E26] text-[12px] font-medium text-[#EEF0F4] hover:bg-[#242934] whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Choose file
            </button>
          </div>

          <textarea
            value={pasteText}
            onChange={(e) => {
              setPasteText(e.target.value);
              if (importError) setImportError(null);
            }}
            placeholder='Paste exported JSON here (e.g. {"version": 1, "items": [...]})'
            rows={4}
            className="w-full px-3 py-2 rounded-md bg-[#0C0E12] border border-[#242934] font-mono text-[12px] text-[#EEF0F4] placeholder-[#6B7382] focus:border-[#E8A317] outline-none resize-none"
          />

          {importError && <p className="text-[12px] text-[#EF4444]">{importError}</p>}

          {!pendingDiff ? (
            <button
              type="button"
              onClick={() => runPreview(pasteText)}
              disabled={!pasteText.trim()}
              className="px-4 py-2 rounded-md border border-[#242934] bg-[#1A1E26] text-[13px] font-medium text-[#EEF0F4] hover:border-[#E8A317]/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Preview import changes
            </button>
          ) : (
            <div className="rounded-md bg-[#0C0E12] border border-[#242934] p-4 space-y-3">
              <div className="flex items-center gap-2 text-[12px] font-medium text-[#22C55E]">
                <Check className="w-4 h-4" />
                Backup valid — review before applying
              </div>
              <div className="text-[12px] text-[#9AA3B2] font-mono tabular-nums space-y-1">
                <div>{pendingDiff.newItems} new timelines</div>
                <div>{pendingDiff.updatedNewer} newer timestamps to update</div>
                <div>{pendingDiff.unchangedOrOlder} older or unchanged (notes merged)</div>
                <div>{pendingDiff.newSnapshots} new snapshots · {pendingDiff.newCollections} new collections</div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCommitImport('merge')}
                  className="px-3.5 py-1.5 rounded-md bg-[#E8A317] text-[#0C0E12] text-[12px] font-semibold hover:bg-[#F2B431] transition-colors"
                >
                  Merge (keep latest)
                </button>
                <button
                  type="button"
                  onClick={() => handleCommitImport('replace')}
                  className="px-3.5 py-1.5 rounded-md border border-[#EF4444]/40 text-[#EF4444] text-[12px] font-medium hover:bg-[#EF4444]/10 transition-colors"
                >
                  Replace all
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDiff(null)}
                  className="px-2.5 py-1.5 text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 1b: Appearance & OneTab Behavior */}
      <section className="rounded-lg border border-[#242934] bg-[#13161C] p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-[16px] font-semibold text-[#EEF0F4]">Appearance &amp; OneTab behavior</h2>
          <p className="text-[13px] text-[#9AA3B2]">
            Customize accent color, list density, and how saved snapshots behave when restored.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="text-[12px] font-medium text-[#9AA3B2]">Accent color</div>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_PRESETS.map((preset) => {
                const active = state.preferences.accentColor === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdatePreferences({ accentColor: preset.id })}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-[12px] font-medium transition-colors ${
                      active
                        ? 'border-[#EEF0F4]/60 bg-[#1A1E26] text-[#EEF0F4]'
                        : 'border-[#242934] bg-[#0C0E12] text-[#9AA3B2] hover:text-[#EEF0F4]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: preset.hex }}
                    />
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 space-y-2">
              <div className="text-[12px] font-medium text-[#9AA3B2]">Row density</div>
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#0C0E12] border border-[#242934]">
                {(['comfortable', 'compact'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdatePreferences({ density: mode })}
                    className={`px-3 py-1 rounded text-[12px] font-medium capitalize transition-colors ${
                      state.preferences.density === mode
                        ? 'bg-[#1A1E26] text-[#EEF0F4]'
                        : 'text-[#9AA3B2] hover:text-[#EEF0F4]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 text-[13px] text-[#EEF0F4]">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={state.preferences.showDomain}
                onChange={(e) => onUpdatePreferences({ showDomain: e.target.checked })}
                className="accent-[#E8A317] w-4 h-4"
              />
              <span>Show website domain on list rows</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={state.preferences.showProgressBar}
                onChange={(e) => onUpdatePreferences({ showProgressBar: e.target.checked })}
                className="accent-[#E8A317] w-4 h-4"
              />
              <span>Show playback progress bars</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={state.preferences.keepGroupOnRestore}
                onChange={(e) => onUpdatePreferences({ keepGroupOnRestore: e.target.checked })}
                className="accent-[#E8A317] w-4 h-4"
              />
              <span>Keep snapshot group after clicking Restore all</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={state.preferences.autoDedupe}
                onChange={(e) => onUpdatePreferences({ autoDedupe: e.target.checked })}
                className="accent-[#E8A317] w-4 h-4"
              />
              <span>Automatically prevent duplicate URLs when saving</span>
            </label>
          </div>
        </div>
      </section>

      {/* Section 2: Simple vs Pro Edition Overview */}
      <section className="rounded-lg border border-[#242934] bg-[#13161C] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#242934]">
          <h2 className="text-[16px] font-semibold text-[#EEF0F4]">Two editions, one codebase</h2>
          <p className="text-[13px] text-[#9AA3B2] mt-0.5">
            Keep ContinueTab Simple free as a single pinned tab like OneTab, and reserve Pro Studio for flagship power features.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#242934] text-[13px]">
          <div className="p-6 space-y-2.5">
            <div className="font-semibold text-[#EEF0F4]">ContinueTab Simple — Free</div>
            <p className="text-[#9AA3B2] text-[12px]">One pinned tab in Chrome, Edge, Brave, or Firefox — zero clutter.</p>
            <ul className="space-y-1.5 text-[12px] text-[#9AA3B2] pt-1">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#22C55E]" />Opens &amp; focuses a single pinned tab like OneTab</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#22C55E]" />Save open media tabs or Save &amp; close to free RAM</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#22C55E]" />Smart timestamp links for YouTube, Vimeo, Twitch &amp; HTML5</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#22C55E]" />Local storage &amp; JSON export/import</li>
            </ul>
          </div>
          <div className="p-6 space-y-2.5">
            <div className="font-semibold text-[#E8A317]">ContinueTab Pro — Flagship Studio</div>
            <p className="text-[#9AA3B2] text-[12px]">For learners, editors, and power users managing dozens of sessions.</p>
            <ul className="space-y-1.5 text-[12px] text-[#9AA3B2] pt-1">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#E8A317]" />Auto-save interval tracking (5s / 10s / 30s)</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#E8A317]" />Collections, tags, pinned timestamp notes &amp; Markdown export</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#E8A317]" />OneTab-style batch session snapshots &amp; restore</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#6B7382]" />Ready to pair with cloud sync accounts later</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Section 3: Downloadable Manifest V3 Browser Extension */}
      <section className="rounded-lg border border-[#242934] bg-[#13161C] overflow-hidden">
        <div className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#242934]">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-[18px] font-semibold text-[#EEF0F4]">
                Manifest V3 browser extension
              </h2>
              <div
                role="group"
                aria-label="Choose extension bundle edition"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#0C0E12] border border-[#242934]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExtEdition('simple');
                    setSelectedFile('manifest.json');
                  }}
                  className={`px-3 py-1 rounded text-[12px] font-medium transition-colors ${
                    extEdition === 'simple'
                      ? 'bg-[#1A1E26] text-[#EEF0F4]'
                      : 'text-[#9AA3B2] hover:text-[#EEF0F4]'
                  }`}
                >
                  Simple
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExtEdition('pro');
                    setSelectedFile('manifest.json');
                  }}
                  className={`px-3 py-1 rounded text-[12px] font-medium transition-colors ${
                    extEdition === 'pro'
                      ? 'bg-[#1A1E26] text-[#E8A317]'
                      : 'text-[#9AA3B2] hover:text-[#EEF0F4]'
                  }`}
                >
                  Pro
                </button>
              </div>
              <div
                role="group"
                aria-label="Choose target browser"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#0C0E12] border border-[#242934]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExtBrowser('chrome');
                    setSelectedFile('manifest.json');
                  }}
                  className={`px-3 py-1 rounded text-[12px] font-medium transition-colors ${
                    extBrowser === 'chrome'
                      ? 'bg-[#1A1E26] text-[#EEF0F4]'
                      : 'text-[#9AA3B2] hover:text-[#EEF0F4]'
                  }`}
                >
                  Chrome / Edge / Brave
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExtBrowser('firefox');
                    setSelectedFile('manifest.json');
                  }}
                  className={`px-3 py-1 rounded text-[12px] font-medium transition-colors ${
                    extBrowser === 'firefox'
                      ? 'bg-[#1A1E26] text-[#E8A317]'
                      : 'text-[#9AA3B2] hover:text-[#EEF0F4]'
                  }`}
                >
                  Firefox
                </button>
              </div>
            </div>
            <p className="text-[13px] text-[#9AA3B2]">
              {extEdition === 'simple'
                ? 'Clicks open or focus ONE pinned tabs.html tab like OneTab. Save open media tabs or Save & close to declutter — zero background polling, bundled PNG icons & store docs.'
                : 'Full MV3 studio extension with 10s local auto-tracking, quick popup, bundled PNG icons, strict CSP & store listing docs.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadExtensionZip}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#E8A317] text-[#0C0E12] text-[13px] font-semibold hover:bg-[#F2B431] transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <FileArchive className="w-4 h-4" />
            Download {extEdition === 'simple' ? 'Simple' : 'Pro'} for {extBrowser === 'firefox' ? 'Firefox' : 'Chrome'} (.zip)
          </button>
        </div>

        <div className="px-6 py-4 bg-[#0C0E12]/50 border-b border-[#242934] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[12px]">
          <div>
            <div className="font-mono text-[#E8A317]">01. Download</div>
            <p className="text-[#9AA3B2] mt-0.5">
              {extBrowser === 'firefox'
                ? 'manifest.json is now at the ZIP root — no extra re-zipping needed.'
                : 'Unzip the folder anywhere permanent on your computer.'}
            </p>
          </div>
          <div>
            <div className="font-mono text-[#E8A317]">02. Extensions</div>
            <p className="text-[#9AA3B2] mt-0.5">
              {extBrowser === 'firefox'
                ? 'Open about:debugging#/runtime/this-firefox.'
                : 'Open chrome://extensions or edge://extensions.'}
            </p>
          </div>
          <div>
            <div className="font-mono text-[#E8A317]">
              {extBrowser === 'firefox' ? '03. Load Temporary' : '03. Load unpacked'}
            </div>
            <p className="text-[#9AA3B2] mt-0.5">
              {extBrowser === 'firefox'
                ? 'Click "Load Temporary Add-on…" and select the .zip (or manifest.json).'
                : 'Enable Developer Mode and pick the extracted folder.'}
            </p>
          </div>
          <div>
            <div className="font-mono text-[#E8A317]">04. Store ready</div>
            <p className="text-[#9AA3B2] mt-0.5">
              {extBrowser === 'firefox'
                ? 'Includes gecko ID, data_collection_permissions & AMO docs.'
                : 'Includes PNG icons, CSP, PRIVACY.md & STORE_LISTING.md.'}
            </p>
          </div>
        </div>

        {/* Store Compliance Summary */}
        <div className="px-6 py-3.5 border-b border-[#242934] flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-[#9AA3B2]">
          <span className="text-[#EEF0F4] font-medium">
            {extBrowser === 'firefox' ? 'Firefox Add-ons (AMO) checks:' : 'Chrome Web Store checks:'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
            {extBrowser === 'firefox' ? 'MV3 event page (background.scripts)' : 'MV3 service worker'}
          </span>
          {extBrowser === 'firefox' && (
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#22C55E]" />
              gecko.id &amp; data_collection_permissions: none
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
            Minimal permissions (tabs, storage, activeTab, contextMenus)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
            Bundled 16 / 48 / 128px PNG icons
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
            Strict CSP &amp; zero remote code
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
            Privacy policy template included
          </span>
        </div>

        {/* File Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr]">
          <div className="border-b lg:border-b-0 lg:border-r border-[#242934] p-2 space-y-0.5">
            {extFiles.map((file) => {
              const active = file.name === activeExtFile.name;
              return (
                <button
                  key={file.name}
                  type="button"
                  onClick={() => setSelectedFile(file.name)}
                  className={`w-full text-left px-3 py-2 rounded-md text-[12px] font-mono transition-colors ${
                    active
                      ? 'bg-[#1A1E26] text-[#E8A317]'
                      : 'text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]/60'
                  }`}
                >
                  {file.name}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#242934]">
              <div className="min-w-0">
                <span className="font-mono text-[12px] text-[#EEF0F4]">{activeExtFile.name}</span>
                <span className="hidden sm:inline text-[#6B7382] mx-2">·</span>
                <span className="hidden sm:inline text-[12px] text-[#9AA3B2]">
                  {activeExtFile.description}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onCopy(activeExtFile.content, `Copied ${activeExtFile.name}`)}
                  className="px-2.5 py-1 rounded text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]"
                >
                  Copy
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSingleFile}
                  className="px-2.5 py-1 rounded text-[12px] text-[#9AA3B2] hover:text-[#EEF0F4] hover:bg-[#1A1E26]"
                >
                  Download
                </button>
              </div>
            </div>
            <pre className="p-4 bg-[#0C0E12] text-[12px] font-mono text-[#9AA3B2] overflow-x-auto max-h-[300px] leading-relaxed">
              <code>{activeExtFile.content}</code>
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
