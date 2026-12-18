import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';

export interface ConfirmSyncRequest {
  title: string;
  description: string;
  detailsHeading?: string;
  affectedDetails: string[];
  confirmLabel: string;
  busyLabel?: string;
  tone?: 'gold' | 'danger';
  onConfirm: () => Promise<void> | void;
}

interface ConfirmSyncModalProps {
  request: ConfirmSyncRequest | null;
  isBusy: boolean;
  onCancel: () => void;
}

export function ConfirmSyncModal({
  request,
  isBusy,
  onCancel,
}: ConfirmSyncModalProps) {
  if (!request) return null;

  const isDanger = request.tone === 'danger';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-sync-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#2C3140] bg-[#141720] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#242834] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                isDanger
                  ? 'border-red-500/40 bg-red-500/10 text-red-400'
                  : 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E5C158]'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
            </div>
            <h3
              id="confirm-sync-title"
              className="font-display text-base font-semibold text-white"
            >
              {request.title}
            </h3>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            aria-label="Tutup dialog konfirmasi"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 px-5 py-4 text-sm">
          <p className="leading-relaxed text-slate-300">{request.description}</p>

          {request.affectedDetails.length > 0 && (
            <div className="rounded-lg border border-[#242834] bg-[#0D0F14] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {request.detailsHeading ?? 'Rincian Perubahan Spreadsheet'}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                {request.affectedDetails.map((detail, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E5C158]" />
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#242834] px-5 py-3.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="rounded-lg border border-[#2C3140] bg-[#1A1E29] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/5 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void request.onConfirm()}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
              isDanger
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-[#D4AF37] text-[#0A0B0E] hover:bg-[#E5C158]'
            }`}
          >
            {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>
              {isBusy ? request.busyLabel ?? 'Menyinkronkan...' : request.confirmLabel}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
