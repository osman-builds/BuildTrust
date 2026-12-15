import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  FileText,
  MapPin,
  RefreshCw,
  Scale,
  Trash2,
  UploadCloud,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  EvidenceFile,
  Milestone,
  OfflineEvidenceItem,
  ProjectDetailBundle,
  UserRole,
} from '../types';
import { api } from '../lib/api';
import {
  copyToClipboard,
  formatBytes,
  formatDateTime,
  newIdempotencyKey,
  shortHash,
} from '../lib/format';
import { enqueueOfflineEvidence, removeQueuedEvidence } from '../lib/offlineQueue';

interface EvidenceVaultTabProps {
  bundle: ProjectDetailBundle;
  userId: number;
  userRole: UserRole;
  initialMilestoneId?: number | null;
  autoFocusCamera?: boolean;
  onCameraFocused?: () => void;
  effectiveOnline: boolean;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: () => void;
  queuedItems: OfflineEvidenceItem[];
  isSyncing: boolean;
  onRefreshQueue: () => Promise<void>;
  onTriggerSync: () => Promise<void>;
  onRefreshProject: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

const COMPRESS_THRESHOLD_BYTES = 1.5 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1920;

async function compressLargeImageIfNeeded(file: File): Promise<{ file: File; compressed: boolean }> {
  const isCompressibleImage =
    file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp';
  if (!isCompressibleImage || file.size <= COMPRESS_THRESHOLD_BYTES) {
    return { file, compressed: false };
  }

  try {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = imgUrl;
      });

      const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return { file, compressed: false };
      ctx.drawImage(img, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.82)
      );
      if (!blob || blob.size >= file.size) {
        return { file, compressed: false };
      }

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'site-photo';
      const compressedFile = new File([blob], `${baseName}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
      return { file: compressedFile, compressed: true };
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  } catch {
    return { file, compressed: false };
  }
}

interface OfflineQueuePanelProps {
  queuedItems: OfflineEvidenceItem[];
  isSyncing: boolean;
  effectiveOnline: boolean;
  onRemoveQueued: (id: string) => void;
  onTriggerSync: () => void;
}

const OfflineQueuePanel: React.FC<OfflineQueuePanelProps> = ({
  queuedItems,
  isSyncing,
  effectiveOnline,
  onRemoveQueued,
  onTriggerSync,
}) => (
  <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 lg:col-span-4 flex flex-col justify-between">
    <div>
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <h3 className="text-sm font-semibold text-slate-900">Saved on Device</h3>
        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          {queuedItems.length}
        </span>
      </div>

      {queuedItems.length === 0 ? (
        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          All site photos are up to date. Photos captured while offline are stored here and
          uploaded automatically once reconnected.
        </p>
      ) : (
        <div className="mt-3 space-y-2.5 max-h-56 overflow-y-auto pr-1">
          {queuedItems.map((q) => (
            <div
              key={q.id}
              className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-slate-900">{q.fileName}</div>
                <div className="text-[11px] text-slate-600 truncate">{q.milestoneTitle}</div>
                <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                  {formatBytes(q.sizeBytes)}
                </div>
                {q.lastError && <div className="mt-1 text-[11px] text-red-600">{q.lastError}</div>}
              </div>
              <button
                type="button"
                onClick={() => onRemoveQueued(q.id)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                aria-label={`Remove saved photo ${q.fileName}`}
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>

    {queuedItems.length > 0 && (
      <div className="mt-4 pt-3 border-t border-slate-100">
        <button
          type="button"
          disabled={isSyncing || !effectiveOnline}
          onClick={onTriggerSync}
          className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
            strokeWidth={1.75}
          />
          Upload Now ({queuedItems.length})
        </button>
      </div>
    )}
  </section>
);

interface EvidenceGalleryCardProps {
  ev: EvidenceFile;
  stageNumber: number;
  isCopied: boolean;
  onOpenLightbox: (ev: EvidenceFile) => void;
  onCopyId: (ev: EvidenceFile) => void;
}

const EvidenceGalleryCard: React.FC<EvidenceGalleryCardProps> = ({
  ev,
  stageNumber,
  isCopied,
  onOpenLightbox,
  onCopyId,
}) => {
  const isPdf = ev.mime_type === 'application/pdf';
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition hover:border-slate-300">
      <div className="aspect-4/3 bg-slate-100 overflow-hidden">
        {isPdf ? (
          <div className="flex h-full flex-col items-center justify-center p-4 text-slate-600">
            <FileText className="h-10 w-10 text-slate-400" strokeWidth={1.5} />
            <span className="mt-2 text-xs font-semibold text-slate-700 truncate max-w-full">
              {ev.original_name}
            </span>
            <a
              href={ev.signed_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Download PDF
            </a>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onOpenLightbox(ev)}
            aria-label={`Inspect ${ev.original_name}`}
            className="block h-full w-full cursor-zoom-in border-0 bg-transparent p-0"
          >
            <img
              src={ev.signed_url}
              alt={ev.original_name}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="font-medium tabular-nums">Stage {stageNumber}</span>
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
              <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
              Verified Original
            </span>
          </div>

          <h4 className="mt-1 truncate text-sm font-semibold text-slate-900">{ev.original_name}</h4>
          {ev.gps_note && <p className="mt-1 text-xs text-slate-500 truncate">{ev.gps_note}</p>}
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
          <span className="truncate tabular-nums">
            {formatDateTime(ev.captured_at || ev.created_at)}
          </span>
          <button
            type="button"
            onClick={() => onCopyId(ev)}
            title={ev.sha256_hash}
            aria-label={`Copy Certificate ID for ${ev.original_name}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            {isCopied ? (
              <Check className="h-3 w-3 text-emerald-600" strokeWidth={2} />
            ) : (
              <Copy className="h-3 w-3" strokeWidth={1.75} />
            )}
            Copy ID
          </button>
        </div>
      </div>
    </article>
  );
};

interface EvidenceLightboxProps {
  item: EvidenceFile;
  onClose: () => void;
  onCopyId: (ev: EvidenceFile) => void;
}

const EvidenceLightbox: React.FC<EvidenceLightboxProps> = ({ item, onClose, onCopyId }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
    <button
      type="button"
      aria-label="Close site upload preview"
      onClick={onClose}
      className="fixed inset-0 cursor-default border-0 bg-slate-950/85 p-0 backdrop-blur-sm"
    />
    <dialog
      open
      aria-modal="true"
      aria-labelledby="lightbox-title"
      className="relative z-10 m-0 flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-y-auto rounded-2xl border-0 bg-slate-950 p-0 text-left text-white shadow-2xl ring-1 ring-white/15"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5 text-white shrink-0">
        <div className="min-w-0">
          <div id="lightbox-title" className="truncate text-sm font-semibold">
            {item.original_name}
          </div>
          <div className="text-xs text-slate-400">
            {item.gps_note || 'Verified Original Site Record'}
          </div>
        </div>
        <button
          type="button"
          aria-label="Close photo preview"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" strokeWidth={1.75} />
        </button>
      </div>
      <div className="bg-black flex items-center justify-center max-h-[70dvh]">
        <img
          src={item.signed_url}
          alt={item.original_name}
          className="max-h-[70dvh] w-auto object-contain"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 px-5 py-3 text-xs text-slate-300 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-slate-400">Certificate ID:</span>
          <span className="font-mono text-[11px] text-emerald-400 truncate tabular-nums">
            {shortHash(item.sha256_hash, 16, 12)}
          </span>
          <button
            type="button"
            onClick={() => onCopyId(item)}
            className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-white/20"
          >
            Copy ID
          </button>
        </div>
        <span className="tabular-nums text-slate-400">
          {formatDateTime(item.captured_at || item.created_at)}
        </span>
      </div>
    </dialog>
  </div>
);

function pickPreferredUploadMilestoneId(
  uploadableMilestones: Milestone[],
  initialMilestoneId?: number | null
): number | null {
  if (initialMilestoneId && uploadableMilestones.some((m) => m.id === initialMilestoneId)) {
    return initialMilestoneId;
  }
  return (
    uploadableMilestones.find((m) => m.status === 'in_progress')?.id ??
    uploadableMilestones[0]?.id ??
    null
  );
}

function getUploadSubmitIcon(uploading: boolean, effectiveOnline: boolean): React.ReactNode {
  if (uploading) {
    return (
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
    );
  }
  return effectiveOnline ? (
    <Camera className="h-4 w-4" strokeWidth={1.75} />
  ) : (
    <CloudOff className="h-4 w-4" strokeWidth={1.75} />
  );
}

interface UploadSubmissionContext {
  userId: number;
  projectId: number;
  milestoneId: number;
  milestoneTitle: string;
  selectedFile: File;
  gpsNote: string;
  effectiveOnline: boolean;
  onRefreshQueue: () => Promise<void>;
  onRefreshProject: () => Promise<void>;
  onClearInput: () => void;
  onNotify: EvidenceVaultTabProps['onNotify'];
}

async function queuePreparedEvidence(
  ctx: UploadSubmissionContext,
  preparedFile: File,
  capturedAt: string,
  idempotencyKey: string,
  detail: string
): Promise<void> {
  await enqueueOfflineEvidence({
    userId: ctx.userId,
    projectId: ctx.projectId,
    milestoneId: ctx.milestoneId,
    milestoneTitle: ctx.milestoneTitle,
    file: preparedFile,
    gpsNote: ctx.gpsNote.trim(),
    capturedAt,
    idempotencyKey,
  });
  await ctx.onRefreshQueue();
  ctx.onClearInput();
  ctx.onNotify('warning', 'Saved on Device', detail);
}

async function uploadPreparedEvidenceOnline(
  ctx: UploadSubmissionContext,
  preparedFile: File,
  capturedAt: string,
  idempotencyKey: string
): Promise<void> {
  try {
    await api.uploadEvidence({
      milestoneId: ctx.milestoneId,
      file: preparedFile,
      gpsNote: ctx.gpsNote.trim(),
      capturedAt,
      idempotencyKey,
    });
    ctx.onNotify('success', 'Site Photo Added', 'Verified original saved to your project timeline.');
    ctx.onClearInput();
    await ctx.onRefreshProject();
  } catch (err) {
    if (err instanceof TypeError || !navigator.onLine) {
      await queuePreparedEvidence(
        ctx,
        preparedFile,
        capturedAt,
        idempotencyKey,
        'Connection dropped. Your photo will upload automatically once back online.'
      );
      return;
    }
    throw err;
  }
}

interface EvidenceUploadSectionProps {
  milestones: Milestone[];
  uploadableMilestones: Milestone[];
  selectedMilestoneId: number | null;
  onSelectMilestoneId: (id: number | null) => void;
  gpsNote: string;
  onChangeGpsNote: (val: string) => void;
  onDetectLocation: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  selectedFile: File | null;
  previewUrl: string | null;
  onSelectFile: (file: File | null) => void;
  onClearFile: () => void;
  uploading: boolean;
  uploadError: string | null;
  effectiveOnline: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

const EvidenceUploadSection: React.FC<EvidenceUploadSectionProps> = ({
  milestones,
  uploadableMilestones,
  selectedMilestoneId,
  onSelectMilestoneId,
  gpsNote,
  onChangeGpsNote,
  onDetectLocation,
  fileInputRef,
  selectedFile,
  previewUrl,
  onSelectFile,
  onClearFile,
  uploading,
  uploadError,
  effectiveOnline,
  onSubmit,
}) => (
  <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 lg:col-span-8">
    <h3 className="text-sm font-semibold text-slate-900">Add Site Photo or Document</h3>
    <p className="mt-0.5 text-xs text-slate-500">
      JPEG, PNG, WebP, or PDF up to 5 MB · Saves automatically on device if offline
    </p>

    {uploadError && (
      <div
        role="alert"
        className="mt-3.5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
      >
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
        <span>{uploadError}</span>
      </div>
    )}

    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="evidence-milestone-select"
            className="block text-xs font-semibold text-slate-700"
          >
            Milestone Stage
          </label>
          <select
            id="evidence-milestone-select"
            disabled={uploadableMilestones.length === 0}
            value={selectedMilestoneId ?? ''}
            onChange={(e) => onSelectMilestoneId(e.target.value ? Number(e.target.value) : null)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-emerald-500 disabled:bg-slate-100 disabled:text-slate-500"
          >
            {uploadableMilestones.length === 0 ? (
              <option value="">No open stages available</option>
            ) : (
              milestones.map((m) => (
                <option key={m.id} value={m.id} disabled={m.status === 'released'}>
                  Stage {m.sequence_no} · {m.title}
                  {m.status === 'released' ? ' (completed)' : ''}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="evidence-gps-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Location Note
            </label>
            <button
              type="button"
              onClick={onDetectLocation}
              className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Use current location
            </button>
          </div>
          <div className="relative mt-1">
            <MapPin
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              strokeWidth={1.75}
            />
            <input
              id="evidence-gps-input"
              type="text"
              value={gpsNote}
              onChange={(e) => onChangeGpsNote(e.target.value)}
              placeholder="Room, floor, or site note"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-4 text-center transition hover:border-emerald-400">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          capture="environment"
          onChange={(e) => onSelectFile(e.target.files?.[0] ?? null)}
          className="sr-only"
          id="site-proof-file-input"
        />
        {selectedFile ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-left">
            <div className="flex items-center gap-3 min-w-0">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Selected upload preview"
                  className="h-14 w-14 rounded-lg object-cover ring-1 ring-slate-200"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-slate-200 text-slate-600">
                  <FileText className="h-6 w-6" strokeWidth={1.75} />
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {selectedFile.name}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {formatBytes(selectedFile.size)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearFile}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Replace
            </button>
          </div>
        ) : (
          <label
            htmlFor="site-proof-file-input"
            className="flex cursor-pointer flex-col items-center justify-center py-2.5"
          >
            <UploadCloud className="h-7 w-7 text-slate-400" strokeWidth={1.75} />
            <span className="mt-2 text-xs font-semibold text-slate-800">
              Take a site photo or select a file
            </span>
            <span className="mt-0.5 text-[11px] text-slate-500">
              Works on mobile cameras even with weak site reception
            </span>
          </label>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={uploading || !selectedFile || !selectedMilestoneId}
          className={`inline-flex min-h-[40px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-50 ${
            effectiveOnline
              ? 'bg-emerald-600 hover:bg-emerald-700'
              : 'bg-amber-600 hover:bg-amber-700'
          }`}
        >
          {getUploadSubmitIcon(uploading, effectiveOnline)}
          {effectiveOnline ? 'Upload Photo' : 'Save on Device'}
        </button>
      </div>
    </form>
  </section>
);

interface EvidenceGallerySectionProps {
  milestones: Milestone[];
  evidence: EvidenceFile[];
  filterMilestoneId: number | 'all';
  onFilterChange: (id: number | 'all') => void;
  copiedId: number | null;
  onOpenLightbox: (ev: EvidenceFile) => void;
  onCopyId: (ev: EvidenceFile) => void;
}

const EvidenceGallerySection: React.FC<EvidenceGallerySectionProps> = ({
  milestones,
  evidence,
  filterMilestoneId,
  onFilterChange,
  copiedId,
  onOpenLightbox,
  onCopyId,
}) => (
  <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-sm font-semibold text-slate-900 tabular-nums">
        Project Gallery ({evidence.length})
      </h3>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onFilterChange('all')}
          className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
            filterMilestoneId === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          All Stages
        </button>
        {milestones.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onFilterChange(m.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition tabular-nums ${
              filterMilestoneId === m.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Stage {m.sequence_no}
          </button>
        ))}
      </div>
    </div>

    {evidence.length === 0 ? (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
        No site photos uploaded for this stage yet.
      </div>
    ) : (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {evidence.map((ev) => {
          const milestone = milestones.find((m) => m.id === ev.milestone_id);
          const stageNumber =
            milestone?.sequence_no ?? ev.milestone_sequence_no ?? ev.milestone_id;
          return (
            <EvidenceGalleryCard
              key={ev.id}
              ev={ev}
              stageNumber={stageNumber}
              isCopied={copiedId === ev.id}
              onOpenLightbox={onOpenLightbox}
              onCopyId={onCopyId}
            />
          );
        })}
      </div>
    )}
  </section>
);

function resolveNextSelectedMilestone(
  prev: number | null,
  uploadableMilestones: Milestone[]
): number | null {
  if (prev && uploadableMilestones.some((m) => m.id === prev)) return prev;
  return pickPreferredUploadMilestoneId(uploadableMilestones);
}

function resolveNextFilterMilestone(
  prev: number | 'all',
  milestones: Milestone[]
): number | 'all' {
  return prev !== 'all' && milestones.some((m) => m.id === prev) ? prev : 'all';
}

async function copyEvidenceCertificate(
  ev: EvidenceFile,
  onCopied: (id: number) => void,
  onNotify: EvidenceVaultTabProps['onNotify']
): Promise<void> {
  const ok = await copyToClipboard(ev.sha256_hash);
  if (!ok) {
    onNotify('warning', 'Clipboard Unavailable', `Certificate ID: ${ev.sha256_hash}`);
    return;
  }
  onCopied(ev.id);
  onNotify('info', 'Certificate ID Copied', shortHash(ev.sha256_hash, 14, 10));
}

function detectSiteLocation(
  onLocation: (note: string) => void,
  onNotify: EvidenceVaultTabProps['onNotify']
): void {
  if (!navigator.geolocation) {
    onNotify('warning', 'Location Unavailable', 'Enter your room or site location manually.');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude.toFixed(5);
      const lng = pos.coords.longitude.toFixed(5);
      onLocation(`${lat}, ${lng} — Site Location Verified`);
      onNotify('success', 'Location Captured', `${lat}, ${lng}`);
    },
    () => onNotify('info', 'Location Permission Declined', 'Using default site note.'),
    { timeout: 6000 }
  );
}

async function submitEvidenceUpload(ctx: UploadSubmissionContext): Promise<void> {
  const capturedAt = new Date().toISOString();
  const idempotencyKey = newIdempotencyKey();
  const { file: preparedFile, compressed } = await compressLargeImageIfNeeded(ctx.selectedFile);
  if (compressed) {
    ctx.onNotify(
      'info',
      'Photo Optimized',
      `Resized to ${formatBytes(preparedFile.size)} for fast upload.`
    );
  }

  if (!ctx.effectiveOnline) {
    await queuePreparedEvidence(
      ctx,
      preparedFile,
      capturedAt,
      idempotencyKey,
      `${preparedFile.name} will upload automatically when your connection returns.`
    );
    return;
  }
  await uploadPreparedEvidenceOnline(ctx, preparedFile, capturedAt, idempotencyKey);
}

export const EvidenceVaultTab: React.FC<EvidenceVaultTabProps> = ({
  bundle,
  userId,
  userRole,
  initialMilestoneId,
  autoFocusCamera,
  onCameraFocused,
  effectiveOnline,
  simulatedOffline,
  onToggleSimulatedOffline,
  queuedItems,
  isSyncing,
  onRefreshQueue,
  onTriggerSync,
  onRefreshProject,
  onNotify,
}) => {
  const uploadableMilestones = bundle.milestones.filter((m) => m.status !== 'released');

  const [selectedMilestoneId, setSelectedMilestoneId] = useState<number | null>(() =>
    pickPreferredUploadMilestoneId(uploadableMilestones, initialMilestoneId)
  );
  const [filterMilestoneId, setFilterMilestoneId] = useState<number | 'all'>(
    initialMilestoneId ?? 'all'
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [gpsNote, setGpsNote] = useState('Site Ref: Unit 42, Kilimani District — Level 1');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [lightboxItem, setLightboxItem] = useState<EvidenceFile | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedMilestoneId((prev) => resolveNextSelectedMilestone(prev, uploadableMilestones));
    setFilterMilestoneId((prev) => resolveNextFilterMilestone(prev, bundle.milestones));
    setUploadError(null);
  }, [bundle.project.id, bundle.milestones]);

  useEffect(() => {
    if (!initialMilestoneId || !bundle.milestones.some((m) => m.id === initialMilestoneId)) return;
    setFilterMilestoneId(initialMilestoneId);
    if (uploadableMilestones.some((m) => m.id === initialMilestoneId)) {
      setSelectedMilestoneId(initialMilestoneId);
    }
  }, [initialMilestoneId, bundle.milestones]);

  useEffect(() => {
    if (!autoFocusCamera || !fileInputRef.current) return;
    fileInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    onCameraFocused?.();
  }, [autoFocusCamera, onCameraFocused]);

  useEffect(() => {
    if (!selectedFile?.type.startsWith('image/')) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  const handleCopyCertificateId = (ev: EvidenceFile) => {
    void copyEvidenceCertificate(
      ev,
      (id) => {
        setCopiedId(id);
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
      },
      onNotify
    );
  };

  const handleDetectLocation = () => detectSiteLocation(setGpsNote, onNotify);

  const clearSelectedInput = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    if (!selectedMilestoneId) {
      const msg = 'No open milestone available for photo uploads.';
      setUploadError(msg);
      onNotify('warning', 'Cannot Upload Photo', msg);
      return;
    }
    if (!selectedFile) {
      const msg = 'Take a photo or choose a JPEG, PNG, WebP, or PDF file first.';
      setUploadError(msg);
      onNotify('warning', 'Select a File', msg);
      return;
    }

    const milestone = bundle.milestones.find((m) => m.id === selectedMilestoneId);
    const milestoneTitle = milestone
      ? `Stage ${milestone.sequence_no} · ${milestone.title}`
      : `Stage #${selectedMilestoneId}`;

    setUploading(true);
    try {
      await submitEvidenceUpload({
        userId,
        projectId: bundle.project.id,
        milestoneId: selectedMilestoneId,
        milestoneTitle,
        selectedFile,
        gpsNote,
        effectiveOnline,
        onRefreshQueue,
        onRefreshProject,
        onClearInput: clearSelectedInput,
        onNotify,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'This file type is not supported.';
      setUploadError(msg);
      onNotify('error', 'Upload Declined', msg);
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveQueued = async (id: string) => {
    await removeQueuedEvidence(id);
    await onRefreshQueue();
    onNotify('info', 'Removed Saved Photo', 'Discarded pending upload from this device.');
  };

  const filteredEvidence =
    filterMilestoneId === 'all'
      ? bundle.evidence
      : bundle.evidence.filter((e) => e.milestone_id === filterMilestoneId);
  const canUpload = userRole === 'contractor' || userRole === 'client';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">Site Photos &amp; Proofs</h2>
          <p className="text-xs text-slate-500">
            Dated, verified original photos and inspection reports from your property
          </p>
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={onToggleSimulatedOffline}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              simulatedOffline
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <WifiOff className="h-3.5 w-3.5" strokeWidth={1.75} />
            {simulatedOffline ? 'Offline Site Mode: On' : 'Test Offline Mode'}
          </button>
        )}
      </div>

      {/* Upload Panel + Saved on Device Queue */}
      {!canUpload ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 flex items-start gap-3">
          <Scale className="h-5 w-5 text-slate-600 shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Independent Review View</h3>
            <p className="mt-1 text-xs text-slate-500">
              Inspect verified original photos and completion documents below. Click any photo to
              view full resolution and its Certificate ID.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <EvidenceUploadSection
            milestones={bundle.milestones}
            uploadableMilestones={uploadableMilestones}
            selectedMilestoneId={selectedMilestoneId}
            onSelectMilestoneId={setSelectedMilestoneId}
            gpsNote={gpsNote}
            onChangeGpsNote={setGpsNote}
            onDetectLocation={handleDetectLocation}
            fileInputRef={fileInputRef}
            selectedFile={selectedFile}
            previewUrl={previewUrl}
            onSelectFile={(file) => {
              setUploadError(null);
              setSelectedFile(file);
            }}
            onClearFile={() => {
              clearSelectedInput();
              setUploadError(null);
            }}
            uploading={uploading}
            uploadError={uploadError}
            effectiveOnline={effectiveOnline}
            onSubmit={handleUploadSubmit}
          />

          <OfflineQueuePanel
            queuedItems={queuedItems}
            isSyncing={isSyncing}
            effectiveOnline={effectiveOnline}
            onRemoveQueued={(id) => {
              void handleRemoveQueued(id);
            }}
            onTriggerSync={() => {
              void onTriggerSync();
            }}
          />
        </div>
      )}

      {/* Clean Photo Gallery — Borderless Rounded Photography, Quiet Captions Underneath */}
      <EvidenceGallerySection
        milestones={bundle.milestones}
        evidence={filteredEvidence}
        filterMilestoneId={filterMilestoneId}
        onFilterChange={setFilterMilestoneId}
        copiedId={copiedId}
        onOpenLightbox={setLightboxItem}
        onCopyId={(item) => {
          void handleCopyCertificateId(item);
        }}
      />

      {lightboxItem && (
        <EvidenceLightbox
          item={lightboxItem}
          onClose={() => setLightboxItem(null)}
          onCopyId={(item) => {
            void handleCopyCertificateId(item);
          }}
        />
      )}
    </div>
  );
};
