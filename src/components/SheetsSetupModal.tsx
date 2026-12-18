import { useState, type FormEvent } from 'react';
import { ExternalLink, FilePlus2, FileSpreadsheet, Link2, Sparkles, X } from 'lucide-react';
import { extractSpreadsheetId } from '../utils/hrisLogic';

interface SheetsSetupModalProps {
  open: boolean;
  canClose: boolean;
  currentSpreadsheetId: string | null;
  currentSpreadsheetTitle: string | null;
  isBusy: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onCreateNewSpreadsheet: (title: string, includeStarterData: boolean) => void;
  onConnectExistingSpreadsheet: (spreadsheetId: string) => void;
  onDisconnectSpreadsheet: () => void;
}

export function SheetsSetupModal({
  open,
  canClose,
  currentSpreadsheetId,
  currentSpreadsheetTitle,
  isBusy,
  errorMessage,
  onClose,
  onCreateNewSpreadsheet,
  onConnectExistingSpreadsheet,
  onDisconnectSpreadsheet,
}: SheetsSetupModalProps) {
  const [newSheetTitle, setNewSheetTitle] = useState(
    'Application HRQIA - Database & Laporan'
  );
  const [includeStarter, setIncludeStarter] = useState(true);
  const [existingInput, setExistingInput] = useState(currentSpreadsheetId ?? '');
  const [localError, setLocalError] = useState('');

  if (!open) return null;

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newSheetTitle.trim();
    if (!cleaned) {
      setLocalError('Nama spreadsheet baru wajib diisi.');
      return;
    }
    setLocalError('');
    onCreateNewSpreadsheet(cleaned, includeStarter);
  };

  const handleConnectSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedId = extractSpreadsheetId(existingInput);
    if (!parsedId) {
      setLocalError(
        'Masukkan link Google Sheets lengkap atau ID spreadsheet yang valid.'
      );
      return;
    }
    setLocalError('');
    onConnectExistingSpreadsheet(parsedId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-setup-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl border border-[#2C3140] bg-[#141720] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#242834] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E5C158]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="sheets-setup-title"
                className="font-display text-base font-semibold text-white"
              >
                Hubungkan Google Spreadsheet
              </h3>
              <p className="text-xs text-slate-400">
                Sinkronisasi real time antara Application HRQIA dan Google Sheets Anda
              </p>
            </div>
          </div>

          {canClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pengaturan spreadsheet"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {currentSpreadsheetId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-300">
                  Spreadsheet Terhubung Saat Ini
                </p>
                <p className="mt-0.5 truncate text-sm font-medium text-white">
                  {currentSpreadsheetTitle || currentSpreadsheetId}
                </p>
                <p className="mt-0.5 truncate font-mono-num text-[11px] text-slate-400">
                  ID: {currentSpreadsheetId}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(currentSpreadsheetId)}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3140] bg-[#141720] px-3 py-1.5 text-xs font-medium text-[#F3D578] hover:border-[#D4AF37]/50"
                >
                  <span>Buka Sheet</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={onDisconnectSpreadsheet}
                  disabled={isBusy}
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
                >
                  Putuskan
                </button>
              </div>
            </div>
          )}

          {(localError || errorMessage) && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300"
            >
              {localError || errorMessage}
            </div>
          )}

          {/* Option 1: Create New HRQIA Spreadsheet */}
          <form
            onSubmit={handleCreateSubmit}
            className="rounded-xl border border-[#242834] bg-[#0E1015] p-5"
          >
            <div className="flex items-center gap-2 text-[#E5C158]">
              <FilePlus2 className="h-4 w-4" />
              <h4 className="font-display text-sm font-semibold text-white">
                Opsi 1: Buat Spreadsheet Baru Otomatis
              </h4>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Membuat file Google Sheets baru berisi 6 tab terstruktur (Karyawan, Keuangan, Absensi, Catatan_HRD, Omset_Cabang, Pengaturan).
            </p>

            <div className="mt-3.5">
              <label
                htmlFor="new-sheet-title"
                className="block text-xs font-medium text-slate-300"
              >
                Nama Google Spreadsheet
              </label>
              <input
                id="new-sheet-title"
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#2C3140] bg-[#141720] px-3 py-2 text-sm text-slate-100 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#242834] bg-[#141720] p-3 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={includeStarter}
                onChange={(e) => setIncludeStarter(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#2C3140] accent-[#D4AF37]"
              />
              <span>
                <strong className="inline-flex items-center gap-1 text-[#F3D578]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Sertakan Data Awal HRQIA
                </strong>{' '}
                (contoh karyawan Konveksi/Aa Mart/Berkah Mart, Petty Cash, dan omset harian 7 hari terakhir agar grafik langsung siap digunakan).
              </span>
            </label>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0A0B0E] hover:bg-[#E5C158] disabled:opacity-60"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Buat &amp; Hubungkan Spreadsheet</span>
              </button>
            </div>
          </form>

          {/* Option 2: Connect Existing Spreadsheet */}
          <form
            onSubmit={handleConnectSubmit}
            className="rounded-xl border border-[#242834] bg-[#0E1015] p-5"
          >
            <div className="flex items-center gap-2 text-[#E5C158]">
              <Link2 className="h-4 w-4" />
              <h4 className="font-display text-sm font-semibold text-white">
                Opsi 2: Hubungkan Spreadsheet yang Sudah Ada
              </h4>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Tempel link Google Sheets atau Spreadsheet ID Anda. Tab yang belum ada akan disiapkan setelah konfirmasi Anda.
            </p>

            <div className="mt-3.5">
              <label
                htmlFor="existing-sheet-id"
                className="block text-xs font-medium text-slate-300"
              >
                Link atau ID Google Spreadsheet
              </label>
              <input
                id="existing-sheet-id"
                type="text"
                value={existingInput}
                onChange={(e) => setExistingInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs.../edit"
                className="mt-1.5 w-full rounded-lg border border-[#2C3140] bg-[#141720] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-4 py-2 text-xs font-semibold text-[#F3D578] hover:bg-[#D4AF37]/15 disabled:opacity-60"
              >
                <Link2 className="h-4 w-4" />
                <span>Hubungkan Spreadsheet Ini</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
