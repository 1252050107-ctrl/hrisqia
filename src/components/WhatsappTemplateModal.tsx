import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  MessageCircle,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import type { PayrollSlipRecord } from '../types/hris';
import {
  buildSlipWhatsAppMessage,
  DEFAULT_WA_PAYROLL_TEMPLATE,
  formatPayrollPeriodLabel,
  PAYROLL_WA_TEMPLATE_PLACEHOLDERS,
  PAYROLL_WA_TEMPLATE_PRESETS,
} from '../utils/hrisLogic';

interface WhatsappTemplateModalProps {
  open: boolean;
  currentTemplate: string;
  sampleSlips: PayrollSlipRecord[];
  onClose: () => void;
  onSaveTemplate: (nextTemplate: string) => void;
}

const FALLBACK_PREVIEW_SLIP: PayrollSlipRecord = {
  id: 'PREVIEW-SLIP',
  periode: '2026-11',
  kategoriSlip: 'Slip Gaji Grosir',
  namaKaryawan: 'ALIFA NURAINI AZMI',
  posisi: 'KASIR GROSIR',
  divisi: 'Aa Mart',
  targetOmset: 930_000_000,
  achievementTotal: 1_020_199_726,
  achievementPersen: 110,
  targetPesanan: 14_550,
  jumlahPesanan: 12_721,
  pesananPersen: 87,
  achievementHarianFullLabel: '',
  gajiPokokBulanan: 1_800_000,
  hariStandar: 26,
  hariMasuk: 25,
  gajiPokokProrate: 1_730_769,
  trainingHari: 0,
  trainingNominal: 0,
  trainingIncludedInTotal: true,
  offInHari: 0,
  offInNominal: 0,
  offInIncludedInTotal: true,
  lemburTarifPerJam: 9_000,
  lemburJam: 54,
  lemburNominal: 486_000,
  insentifLeader: 0,
  insentifKehadiran: 0,
  tunjanganKasir: 0,
  bonusAchievementTarget: 350_000,
  bonusPesananBase: 446_400,
  bonusPesanan: 49_600,
  bonusWhatsappBase: 0,
  bonusWhatsappPersen: 0,
  bonusWhatsapp: 0,
  bonusPerforma: 200_000,
  tunjanganMasaKerjaLabel: '4 Bulan',
  tunjanganMasaKerjaNominal: 250_000,
  bonusAdminNominal: 0,
  bonusKinerjaLain: 0,
  totalKasbon: 0,
  potonganKasbon: 0,
  sisaKasbon: 0,
  potonganLainNominal: 0,
  potonganLainKeterangan: '',
  totalDiterima: 3_066_369,
  catatan: 'Bonus target tercapai',
};

export function WhatsappTemplateModal({
  open,
  currentTemplate,
  sampleSlips,
  onClose,
  onSaveTemplate,
}: WhatsappTemplateModalProps) {
  const [draft, setDraft] = useState(currentTemplate || DEFAULT_WA_PAYROLL_TEMPLATE);
  const [previewSlipId, setPreviewSlipId] = useState<string>('');
  const [copiedPreview, setCopiedPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(
      currentTemplate && currentTemplate.trim().length > 0
        ? currentTemplate
        : DEFAULT_WA_PAYROLL_TEMPLATE
    );
    setPreviewSlipId(sampleSlips[0]?.id ?? '');
    setCopiedPreview(false);
  }, [open, currentTemplate, sampleSlips]);

  const previewSlip = useMemo(() => {
    if (sampleSlips.length === 0) return FALLBACK_PREVIEW_SLIP;
    return sampleSlips.find((s) => s.id === previewSlipId) ?? sampleSlips[0];
  }, [sampleSlips, previewSlipId]);

  const renderedPreview = useMemo(
    () => buildSlipWhatsAppMessage(previewSlip, draft),
    [previewSlip, draft]
  );

  if (!open) return null;

  const handleInsertPlaceholder = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => `${prev}${prev.endsWith('\n') || prev.length === 0 ? '' : ' '}${token}`);
      return;
    }

    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const nextValue = `${draft.slice(0, start)}${token}${draft.slice(end)}`;
    setDraft(nextValue);

    window.requestAnimationFrame(() => {
      el.focus();
      const nextCursor = start + token.length;
      el.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(renderedPreview);
      setCopiedPreview(true);
      window.setTimeout(() => setCopiedPreview(false), 1800);
    } catch {
      // ignore clipboard errors quietly
    }
  };

  const normalizedDraft = draft.replace(/\r\n/g, '\n').trim();

  return (
    <div
      className="fixed inset-0 z-[65] flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Template Pesan WhatsApp Slip Gaji"
    >
      <div className="my-6 w-full max-w-4xl overflow-hidden rounded-2xl border border-[#2C3140] bg-[#12151E] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#242834] bg-[#0E1017] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/12 text-emerald-400">
              <MessageCircle className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#F3D578]">
                Pengaturan Template Pesan WhatsApp
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Sesuaikan format rekap nominal gaji otomatis agar HRD bisa mengirim ke WhatsApp karyawan lebih cepat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan template WhatsApp"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-xs">
          {/* Quick Presets */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 font-semibold text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-[#E5C158]" />
              <span>Pilih Gaya Template Cepat</span>
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {PAYROLL_WA_TEMPLATE_PRESETS.map((preset) => {
                const isActive =
                  normalizedDraft === preset.template.replace(/\r\n/g, '\n').trim();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDraft(preset.template)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      isActive
                        ? 'border-emerald-500/60 bg-emerald-500/12'
                        : 'border-[#242834] bg-[#0E1015] hover:border-[#D4AF37]/40'
                    }`}
                  >
                    <p
                      className={`font-semibold ${
                        isActive ? 'text-emerald-300' : 'text-white'
                      }`}
                    >
                      {preset.label}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Two-column Editor + Live Preview */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left: Editor & Placeholder Chips */}
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="wa-template-editor"
                    className="font-semibold text-slate-200"
                  >
                    Isi Template Pesan Otomatis
                  </label>
                  <button
                    type="button"
                    onClick={() => setDraft(DEFAULT_WA_PAYROLL_TEMPLATE)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-[#F3D578]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset Default</span>
                  </button>
                </div>
                <textarea
                  ref={textareaRef}
                  id="wa-template-editor"
                  rows={10}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Tulis format pesan WhatsApp dengan variabel seperti {{nama}} dan {{total_diterima}}..."
                  className="w-full rounded-xl border border-[#2A2F3D] bg-[#0E1015] px-3.5 py-2.5 font-mono-num text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                  Klik variabel di bawah untuk menyisipkan otomatis ke posisi kursor:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PAYROLL_WA_TEMPLATE_PLACEHOLDERS.map((item) => (
                    <button
                      key={item.token}
                      type="button"
                      onClick={() => handleInsertPlaceholder(item.token)}
                      title={`Sisipkan ${item.token} (${item.label})`}
                      className="rounded-md border border-[#2C3140] bg-[#161923] px-2 py-1 text-[11px] text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-emerald-300"
                    >
                      <span className="font-mono-num font-semibold text-[#F3D578]">
                        {item.token}
                      </span>{' '}
                      <span className="text-slate-400">· {item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Live Preview */}
            <div className="flex flex-col rounded-xl border border-[#242834] bg-[#0E1015] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#1E222E] pb-2.5">
                <div>
                  <p className="font-semibold text-emerald-300">
                    Pratinjau Pesan WhatsApp
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Otomatis mengisi nominal dari data slip karyawan
                  </p>
                </div>

                {sampleSlips.length > 0 && (
                  <select
                    aria-label="Pilih contoh karyawan untuk pratinjau template"
                    value={previewSlip.id}
                    onChange={(e) => setPreviewSlipId(e.target.value)}
                    className="max-w-[200px] rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1 text-[11px] text-slate-200 focus:border-[#D4AF37] focus:outline-none"
                  >
                    {sampleSlips.slice(0, 30).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.namaKaryawan} ({formatPayrollPeriodLabel(s.periode)})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex-1 rounded-xl border border-emerald-500/20 bg-[#0B1D17] p-3.5">
                <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-emerald-50">
                  {renderedPreview}
                </pre>
              </div>

              <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>Panjang pesan: {renderedPreview.length} karakter</span>
                <button
                  type="button"
                  onClick={() => void handleCopyPreview()}
                  className="inline-flex items-center gap-1 font-medium text-[#F3D578] hover:underline"
                >
                  {copiedPreview ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedPreview ? 'Tersalin!' : 'Salin Contoh Pesan'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#242834] pt-4">
            <p className="text-[11px] text-slate-400">
              Template ini akan tersimpan di Google Sheets tab{' '}
              <span className="font-mono-num text-[#F3D578]">Pengaturan</span> dan
              langsung dipakai setiap kali Anda menekan tombol <strong>WA</strong> atau{' '}
              <strong>Kirim</strong>.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#2C3140] bg-[#181C28] px-4 py-2 font-medium text-slate-300 hover:text-white"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveTemplate(
                    normalizedDraft.length > 0
                      ? draft.replace(/\r\n/g, '\n')
                      : DEFAULT_WA_PAYROLL_TEMPLATE
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-[#0A0B0E] transition-colors hover:bg-emerald-400"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Simpan Template ke Sheets</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
