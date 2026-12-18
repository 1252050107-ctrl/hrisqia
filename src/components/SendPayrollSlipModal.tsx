import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Mail,
  MessageCircle,
  RotateCcw,
  Save,
  Send,
  Settings2,
  Share2,
  X,
} from 'lucide-react';
import type {
  ApplicantRecord,
  Employee,
  PayrollSlipRecord,
} from '../types/hris';
import {
  buildPayrollPdfFilename,
  buildSlipWhatsAppMessage,
  buildSlipWhatsAppUrl,
  formatPayrollPeriodLabel,
  formatRupiah,
  isValidEmailAddress,
  normalizeWhatsAppNumber,
  resolveSlipContact,
} from '../utils/hrisLogic';
import {
  createPayrollSlipPdfFile,
  downloadPayrollPdf,
} from '../utils/payrollPdf';
import {
  buildPayrollEmailBody,
  buildPayrollEmailSubject,
} from '../services/googleGmail';

export interface SendSlipEmailPayload {
  slip: PayrollSlipRecord;
  toEmail: string;
  subject: string;
  bodyText: string;
  updatedEmail?: string;
  updatedWa?: string;
}

interface SendPayrollSlipModalProps {
  slip: PayrollSlipRecord | null;
  employees: Employee[];
  applicants: ApplicantRecord[];
  waTemplate?: string;
  initialChannel?: 'email' | 'whatsapp';
  sentEmailInfo?: { to: string; sentAt: string } | null;
  onClose: () => void;
  onRequestSendEmail: (payload: SendSlipEmailPayload) => void;
  onSaveContact: (
    slip: PayrollSlipRecord,
    emailPenerima: string,
    noWaPenerima: string
  ) => void;
  onOpenWaTemplateSettings?: () => void;
  onMarkWaSent?: (slipId: string) => void;
}

export function SendPayrollSlipModal({
  slip,
  employees,
  applicants,
  waTemplate,
  initialChannel = 'email',
  sentEmailInfo,
  onClose,
  onRequestSendEmail,
  onSaveContact,
  onOpenWaTemplateSettings,
  onMarkWaSent,
}: SendPayrollSlipModalProps) {
  const [activeChannel, setActiveChannel] = useState<'email' | 'whatsapp'>(initialChannel);
  const [toEmail, setToEmail] = useState('');
  const [noWa, setNoWa] = useState('');
  const [subject, setSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [copiedWa, setCopiedWa] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  const resolvedContact = useMemo(() => {
    if (!slip) {
      return {
        email: '',
        noTelp: '',
        emailSource: 'none' as const,
        waSource: 'none' as const,
      };
    }
    return resolveSlipContact(slip, employees, applicants);
  }, [slip, employees, applicants]);

  useEffect(() => {
    if (!slip) return;
    setActiveChannel(initialChannel);
    setToEmail(resolvedContact.email);
    setNoWa(resolvedContact.noTelp);
    setSubject(buildPayrollEmailSubject(slip));
    setEmailBody(buildPayrollEmailBody(slip));
    setWaMessage(buildSlipWhatsAppMessage(slip, waTemplate));
    setCopiedWa(false);
    setPdfNotice(null);
    setShareError(null);
  }, [slip, initialChannel, waTemplate, resolvedContact.email, resolvedContact.noTelp]);

  if (!slip) return null;

  const pdfFilename = buildPayrollPdfFilename(slip);
  const emailValid = isValidEmailAddress(toEmail);
  const normalizedWa = normalizeWhatsAppNumber(noWa);
  const waValid = normalizedWa.length >= 8;
  const templatedWaMessage = buildSlipWhatsAppMessage(slip, waTemplate);
  const waUrl = waValid
    ? `https://wa.me/${normalizedWa}?text=${encodeURIComponent(waMessage)}`
    : buildSlipWhatsAppUrl(slip, noWa, waTemplate);

  const canWebSharePdf =
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    typeof navigator.share === 'function';

  const contactModified =
    toEmail.trim() !== (slip.emailPenerima ?? '').trim() ||
    noWa.trim() !== (slip.noWaPenerima ?? '').trim();

  const handleDownloadPdf = () => {
    const savedName = downloadPayrollPdf(slip);
    setPdfNotice(`File ${savedName} berhasil diunduh ke perangkat Anda.`);
  };

  const handleSharePdfDirect = async () => {
    setShareError(null);
    try {
      const pdfFile = createPayrollSlipPdfFile(slip);
      if (navigator.canShare?.({ files: [pdfFile] })) {
        await navigator.share({
          title: buildPayrollEmailSubject(slip),
          text: waMessage,
          files: [pdfFile],
        });
        return;
      }
      downloadPayrollPdf(slip);
      setPdfNotice(
        `Perangkat ini mengunduh ${pdfFilename}. Silakan lampirkan file tersebut di WhatsApp.`
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setShareError(
        'Browser ini belum mendukung lampiran langsung via Web Share. Gunakan tombol Unduh PDF & Buka WhatsApp.'
      );
    }
  };

  const handleCopyWaText = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      setShareError('Gagal menyalin teks pesan.');
    }
  };

  const sourceLabel = (src: 'slip' | 'karyawan' | 'pelamar' | 'none') => {
    if (src === 'slip') return 'Tersimpan di Slip';
    if (src === 'karyawan') return 'Dari Master Karyawan';
    if (src === 'pelamar') return 'Dari Data Pelamar';
    return 'Belum terdata';
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Kirim Slip Gaji ${slip.namaKaryawan}`}
    >
      <div className="my-6 w-full max-w-2xl overflow-hidden rounded-2xl border border-[#2C3140] bg-[#12151E] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#242834] bg-[#0E1017] px-6 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#F3D578]">
              Kirim File PDF Slip Gaji · {slip.namaKaryawan}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {slip.kategoriSlip} · {formatPayrollPeriodLabel(slip.periode)} · Total{' '}
              <span className="font-mono-num font-semibold text-white">
                {formatRupiah(slip.totalDiterima)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog kirim slip gaji"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-xs">
          {/* PDF Attachment Preview Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/30 bg-[#0E1015] px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F3D578]">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-mono-num font-semibold text-white">
                  {pdfFilename}
                </p>
                <p className="text-[11px] text-slate-400">
                  Lampiran PDF otomatis format A4 resmi ALIFA
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/12 px-3 py-1.5 font-semibold text-[#F3D578] transition-colors hover:bg-[#D4AF37]/20"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh File PDF</span>
            </button>
          </div>

          {pdfNotice && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-emerald-300">
              {pdfNotice}
            </div>
          )}

          {sentEmailInfo && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-emerald-200">
              Slip ini sudah dikirim ke Email <strong>{sentEmailInfo.to}</strong> pada{' '}
              {sentEmailInfo.sentAt}.
            </div>
          )}

          {/* Recipient Contacts */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#242834] bg-[#0E1015] p-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="send-email-input" className="font-medium text-slate-300">
                  Email Karyawan
                </label>
                <span className="text-[10px] text-[#E5C158]">
                  {sourceLabel(resolvedContact.emailSource)}
                </span>
              </div>
              <input
                id="send-email-input"
                type="email"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                placeholder="nama.karyawan@email.com"
                className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-3 py-2 text-white placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="send-wa-input" className="font-medium text-slate-300">
                  Nomor WhatsApp
                </label>
                <span className="text-[10px] text-[#E5C158]">
                  {sourceLabel(resolvedContact.waSource)}
                </span>
              </div>
              <input
                id="send-wa-input"
                type="tel"
                value={noWa}
                onChange={(e) => setNoWa(e.target.value)}
                placeholder="08xxxxxxxxxx / 628xxxxxxxxxx"
                className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-3 py-2 font-mono-num text-white placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            {contactModified && (toEmail.trim() || noWa.trim()) && (
              <div className="flex items-center justify-between gap-2 border-t border-[#242834] pt-2.5 sm:col-span-2">
                <p className="text-[11px] text-slate-400">
                  Simpan perubahan kontak ke slip ini agar tersinkron ke Google Sheets?
                </p>
                <button
                  type="button"
                  onClick={() => onSaveContact(slip, toEmail.trim(), noWa.trim())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3140] bg-[#181C28] px-3 py-1.5 text-[11px] font-medium text-[#F3D578] hover:border-[#D4AF37]/40"
                >
                  <Save className="h-3 w-3" />
                  <span>Simpan Kontak ke Sheets</span>
                </button>
              </div>
            )}
          </div>

          {/* Delivery Channel Switcher */}
          <div
            role="tablist"
            aria-label="Pilih saluran kirim slip gaji"
            className="grid grid-cols-2 gap-2 rounded-xl border border-[#242834] bg-[#0E1015] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeChannel === 'email'}
              onClick={() => setActiveChannel('email')}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 font-semibold transition-colors ${
                activeChannel === 'email'
                  ? 'bg-[#D4AF37] text-[#0A0B0E]'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Otomatis via Email (Gmail)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeChannel === 'whatsapp'}
              onClick={() => setActiveChannel('whatsapp')}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 font-semibold transition-colors ${
                activeChannel === 'whatsapp'
                  ? 'bg-emerald-500 text-[#0A0B0E]'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Kirim ke WhatsApp + PDF</span>
            </button>
          </div>

          {activeChannel === 'email' ? (
            <div className="space-y-3">
              <div>
                <label htmlFor="send-email-subject" className="mb-1 block font-medium text-slate-300">
                  Subjek Email
                </label>
                <input
                  id="send-email-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="send-email-body" className="mb-1 block font-medium text-slate-300">
                  Isi Pesan Email (Lampiran PDF otomatis ikut terkirim)
                </label>
                <textarea
                  id="send-email-body"
                  rows={7}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-slate-200 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-400">
                  Dikirim melalui akun Gmail Anda dengan lampiran <strong>{pdfFilename}</strong>.
                </p>
                <button
                  type="button"
                  disabled={!emailValid}
                  onClick={() =>
                    onRequestSendEmail({
                      slip,
                      toEmail: toEmail.trim(),
                      subject: subject.trim() || buildPayrollEmailSubject(slip),
                      bodyText: emailBody,
                      updatedEmail:
                        toEmail.trim() !== (slip.emailPenerima ?? '').trim()
                          ? toEmail.trim()
                          : undefined,
                      updatedWa:
                        noWa.trim() !== (slip.noWaPenerima ?? '').trim()
                          ? noWa.trim()
                          : undefined,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Kirim PDF ke Email</span>
                </button>
              </div>
              {!emailValid && (
                <p className="text-[11px] text-amber-300">
                  Masukkan alamat email karyawan yang valid terlebih dahulu untuk mengirim via Gmail.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="send-wa-body" className="font-medium text-slate-300">
                    Pesan Ringkasan WhatsApp (Template Otomatis)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    {waMessage !== templatedWaMessage && (
                      <button
                        type="button"
                        onClick={() => setWaMessage(templatedWaMessage)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-[#F3D578]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Terapkan Ulang Template</span>
                      </button>
                    )}
                    {onOpenWaTemplateSettings && (
                      <button
                        type="button"
                        onClick={onOpenWaTemplateSettings}
                        className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:underline"
                      >
                        <Settings2 className="h-3 w-3" />
                        <span>Atur Template WA</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyWaText()}
                      className="inline-flex items-center gap-1 text-[11px] text-[#F3D578] hover:underline"
                    >
                      {copiedWa ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedWa ? 'Tersalin!' : 'Salin Teks'}</span>
                    </button>
                  </div>
                </div>
                <textarea
                  id="send-wa-body"
                  rows={8}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {shareError && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  {shareError}
                </p>
              )}

              <div className="rounded-lg border border-[#242834] bg-[#0E1015] px-3.5 py-2.5 text-[11px] text-slate-300">
                Saat Anda menekan tombol <strong>Unduh PDF &amp; Buka WhatsApp</strong>, file{' '}
                <strong className="text-[#F3D578]">{pdfFilename}</strong> otomatis diunduh dan chat
                WhatsApp karyawan terbuka dengan rincian gaji siap kirim. Tinggal seret/lampirkan
                file PDF yang baru terunduh ke chat tersebut.
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {canWebSharePdf && (
                  <button
                    type="button"
                    onClick={() => void handleSharePdfDirect()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share PDF Langsung</span>
                  </button>
                )}

                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      const savedName = downloadPayrollPdf(slip);
                      onMarkWaSent?.(slip.id);
                      setPdfNotice(
                        `File ${savedName} terunduh & chat WhatsApp +62${normalizedWa.replace(/^62/, '')} dibuka.`
                      );
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-[#0A0B0E] transition-colors hover:bg-emerald-400"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Unduh PDF &amp; Buka WhatsApp</span>
                  </a>
                ) : (
                  <span className="text-[11px] text-amber-300">
                    Masukkan nomor WhatsApp karyawan (mis. 0812xxxx) agar link chat WhatsApp aktif.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
