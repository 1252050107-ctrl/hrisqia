import type { PayrollSlipRecord } from '../types/hris';
import {
  buildPayrollPdfFilename,
  calculatePayrollBreakdown,
  formatPayrollPeriodLabel,
  formatRupiah,
} from '../utils/hrisLogic';
import { generatePayrollSlipPdfBase64 } from '../utils/payrollPdf';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export class GmailUnauthorizedError extends Error {
  needsScopeConsent: boolean;

  constructor(
    message: string = 'Sesi akses Gmail belum aktif atau perlu izin kirim email.',
    needsScopeConsent: boolean = false
  ) {
    super(message);
    this.name = 'GmailUnauthorizedError';
    this.needsScopeConsent = needsScopeConsent;
  }
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function toBase64Url(base64: string): string {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function wrapBase64Lines(base64: string, lineLength: number = 76): string {
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += lineLength) {
    chunks.push(base64.slice(i, i + lineLength));
  }
  return chunks.join('\r\n');
}

function encodeMimeSubjectUtf8(subject: string): string {
  // Use RFC 2047 UTF-8 Base64 encoding whenever non-ASCII characters may appear
  if (/^[\x20-\x7E]*$/.test(subject)) {
    return subject.replace(/[\r\n]+/g, ' ').trim();
  }
  return `=?UTF-8?B?${utf8ToBase64(subject.replace(/[\r\n]+/g, ' ').trim())}?=`;
}

export interface MimePdfEmailInput {
  to: string;
  fromName?: string;
  fromEmail?: string;
  subject: string;
  bodyText: string;
  pdfFilename: string;
  pdfBase64: string;
}

export function buildPayrollEmailSubject(slip: PayrollSlipRecord): string {
  const periodLabel = formatPayrollPeriodLabel(slip.periode);
  return `Slip Gaji ${periodLabel} — ${slip.namaKaryawan} (${slip.divisi})`;
}

export function buildPayrollEmailBody(slip: PayrollSlipRecord): string {
  const periodLabel = formatPayrollPeriodLabel(slip.periode);
  const bd = calculatePayrollBreakdown(slip);
  const lines = [
    `Halo ${slip.namaKaryawan},`,
    '',
    `Terlampir adalah file PDF resmi ${slip.kategoriSlip} periode ${periodLabel}.`,
    '',
    'Ringkasan Gaji:',
    `- Posisi / Divisi: ${slip.posisi} (${slip.divisi})`,
    `- Gaji Pokok (${slip.hariMasuk}/${slip.hariStandar || 26} hari): ${formatRupiah(slip.gajiPokokProrate)}`,
  ];

  if (slip.trainingNominal > 0) {
    lines.push(
      `- Training (${slip.trainingHari} hari): ${formatRupiah(slip.trainingNominal)}`
    );
  }
  if (slip.offInNominal > 0) {
    lines.push(
      `- Off In (${slip.offInHari} hari): ${formatRupiah(slip.offInNominal)}`
    );
  }
  if (slip.lemburNominal > 0) {
    lines.push(
      `- Lembur (${slip.lemburJam} jam): ${formatRupiah(slip.lemburNominal)}`
    );
  }
  if (bd.totalInsentifDanBonus > 0) {
    lines.push(
      `- Insentif & Bonus: ${formatRupiah(bd.totalInsentifDanBonus)}`
    );
  }
  if (bd.totalPotongan > 0) {
    lines.push(`- Potongan / Kasbon: -${formatRupiah(bd.totalPotongan)}`);
  }
  if (slip.sisaKasbon > 0) {
    lines.push(`- Sisa Kasbon Berjalan: ${formatRupiah(slip.sisaKasbon)}`);
  }

  lines.push(`- TOTAL DITERIMA: ${formatRupiah(slip.totalDiterima)}`);
  lines.push('');
  lines.push('Silakan unduh dan simpan lampiran PDF untuk arsip pribadi Anda.');
  lines.push('');
  lines.push('Hormat kami,');
  lines.push('Tim HRD — Application HRQIA');
  return lines.join('\n');
}

export function encodeMimeEmailWithPdfAttachment(
  input: MimePdfEmailInput
): { raw: string; mimePreview: string } {
  const boundary = 'HRQIA_PDF_BOUNDARY_948271';
  const cleanTo = input.to.replace(/[\r\n]+/g, '').trim();
  const safeFilename = input.pdfFilename.replace(/["\r\n]/g, '');

  const headers: string[] = [];
  if (input.fromEmail) {
    const cleanFromEmail = input.fromEmail.replace(/[\r\n]+/g, '').trim();
    const cleanFromName = (input.fromName || 'HRD Application HRQIA')
      .replace(/["\r\n]/g, '')
      .trim();
    headers.push(`From: "${cleanFromName}" <${cleanFromEmail}>`);
  }
  headers.push(`To: ${cleanTo}`);
  headers.push(`Subject: ${encodeMimeSubjectUtf8(input.subject)}`);
  headers.push('MIME-Version: 1.0');
  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);

  const textPart = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64Lines(utf8ToBase64(input.bodyText)),
  ].join('\r\n');

  const pdfPart = [
    `--${boundary}`,
    `Content-Type: application/pdf; name="${safeFilename}"`,
    `Content-Disposition: attachment; filename="${safeFilename}"`,
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64Lines(input.pdfBase64),
    `--${boundary}--`,
  ].join('\r\n');

  const mimeMessage = `${headers.join('\r\n')}\r\n\r\n${textPart}\r\n\r\n${pdfPart}\r\n`;
  const raw = toBase64Url(utf8ToBase64(mimeMessage));
  return { raw, mimePreview: mimeMessage };
}

export async function sendPayrollSlipEmail(params: {
  slip: PayrollSlipRecord;
  toEmail: string;
  subject: string;
  bodyText: string;
  accessToken: string;
  senderName?: string | null;
  senderEmail?: string | null;
}): Promise<{ id: string; filename: string }> {
  const filename = buildPayrollPdfFilename(params.slip);
  const pdfBase64 = generatePayrollSlipPdfBase64(params.slip);

  const { raw } = encodeMimeEmailWithPdfAttachment({
    to: params.toEmail,
    fromName: params.senderName || 'HRD Application HRQIA',
    fromEmail: params.senderEmail || undefined,
    subject: params.subject,
    bodyText: params.bodyText,
    pdfFilename: filename,
    pdfBase64,
  });

  const response = await fetch(`${GMAIL_API_BASE}/messages/send`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (response.status === 401) {
    throw new GmailUnauthorizedError(
      'Sesi login Google Anda telah berakhir. Silakan masuk ulang untuk mengirim email.',
      false
    );
  }

  if (response.status === 403) {
    const errText = await response.text().catch(() => '');
    const isScopeIssue =
      errText.toLowerCase().includes('insufficient') ||
      errText.toLowerCase().includes('scope') ||
      errText.toLowerCase().includes('permission');
    throw new GmailUnauthorizedError(
      isScopeIssue
        ? 'Izin kirim email Gmail (gmail.send) belum diberikan pada sesi login Anda. Klik Hubungkan Ulang Izin Gmail untuk mengaktifkannya.'
        : 'Akses Gmail API ditolak (403). Pastikan izin kirim Gmail diaktifkan saat Sign in with Google.',
      true
    );
  }

  if (!response.ok) {
    const errJson = (await response.json().catch(() => null)) as
      | { error?: { message?: string } }
      | null;
    throw new Error(
      errJson?.error?.message ||
        `Gagal mengirim email slip gaji via Gmail (HTTP ${response.status}).`
    );
  }

  const data = (await response.json()) as { id?: string };
  return { id: data.id || 'sent', filename };
}
