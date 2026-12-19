import * as XLSX from 'xlsx';
import {
  RETAIL_BRANCHES,
  type ApplicantRecord,
  type AttendanceRecord,
  type BranchRevenueRecord,
  type BranchRevenueSummary,
  type Employee,
  type HrisDataset,
  type PayrollSlipRecord,
  type PerformanceBreakdown,
  type RetailBranchName,
  type Transaction,
} from '../types/hris';
import {
  buildApplicantsFromRows,
  buildAttendanceFromRows,
  calculateBranchRevenueSummary,
  calculatePayrollBreakdown,
  calculatePettyCashSummary,
  calculateWalletSummaries,
  formatIndonesianLongDate,
  formatLateDuration,
  formatPayrollPeriodLabel,
  getCurrentMonthKey,
  normalizeFinanceWallet,
  getMonthKeyFromDateStr,
  summarizePayrollStats,
  summarizeRecruitmentStats,
  type EmployeeAttendanceAccumulation,
  type RecruitmentSummary,
} from './hrisLogic';

export function exportTransactionsToExcel(
  transactions: Transaction[],
  walletLabel: string = 'Semua Dompet'
): void {
  const sorted = [...transactions].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const runningByWallet = new Map<string, number>();

  const rows = sorted.map((tx) => {
    const dompet = normalizeFinanceWallet(tx.dompet);
    const prev = runningByWallet.get(dompet) ?? 0;
    const next = prev + (tx.jenis === 'Pemasukan' ? tx.nominal : -tx.nominal);
    runningByWallet.set(dompet, next);
    return {
      'ID Transaksi': tx.id,
      Dompet: dompet,
      Tanggal: tx.tanggal,
      Jenis: tx.jenis === 'Pemasukan' ? 'Debit (Masuk)' : 'Kredit (Keluar)',
      Kategori: tx.kategori,
      'Debit / Masuk (Rp)': tx.jenis === 'Pemasukan' ? tx.nominal : 0,
      'Kredit / Keluar (Rp)': tx.jenis === 'Pengeluaran' ? tx.nominal : 0,
      'Saldo Berjalan Dompet (Rp)': next,
      Keterangan: tx.keterangan,
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 24 },
    { wch: 18 },
    { wch: 18 },
    { wch: 24 },
    { wch: 42 },
  ];

  const safeWallet = walletLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Keuangan_Dompet');
  XLSX.writeFile(workbook, `Laporan_Keuangan_${safeWallet}_HRQIA_${getCurrentMonthKey()}.xlsx`);
}

export function downloadAttendanceTemplateExcel(employees: Employee[]): void {
  const today = new Date().toISOString().slice(0, 10);
  const activeEmployees = employees.filter((e) => e.statusAktif === 'Aktif');
  const sampleList = activeEmployees.length > 0 ? activeEmployees.slice(0, 4) : [
    { nama: 'Andi Wijaya', jamMasukStandar: '08:00' },
    { nama: 'Siti Nurhaliza', jamMasukStandar: '08:00' },
  ];

  const rows = sampleList.map((emp, index) => ({
    Nama: emp.nama,
    Tanggal: today,
    Jam_Masuk: index === 1 ? '08:15' : '07:55',
    Jam_Pulang: '17:00',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Absensi');
  XLSX.writeFile(workbook, 'Template_Absensi_HRQIA.xlsx');
}

export async function parseAttendanceExcelFile(
  file: File,
  employees: Employee[],
  standardTime: string = '08:00'
): Promise<{ records: AttendanceRecord[]; skippedCount: number }> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File Excel tidak memiliki worksheet yang dapat dibaca.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  if (rawRows.length === 0) {
    throw new Error('File tidak berisi baris data absensi.');
  }

  return buildAttendanceFromRows(rawRows, employees, 'ATT', standardTime);
}

export function exportAttendanceReportToExcel(
  records: AttendanceRecord[],
  accumulations: EmployeeAttendanceAccumulation[],
  periodLabel: string
): void {
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || getCurrentMonthKey();

  const summaryRows =
    accumulations.length > 0
      ? accumulations.map((item, idx) => ({
          Peringkat: idx + 1,
          'ID Karyawan': item.employeeId ?? '-',
          Nama: item.nama,
          Cabang: item.cabang,
          Periode: periodLabel,
          'Total Hadir (Hari)': item.totalRecords,
          'Tepat Waktu (Hari)': item.onTimeCount,
          'Jumlah Telat (Hari)': item.lateCount,
          'Total Akumulasi Telat (Menit)': item.totalLateMinutes,
          'Durasi Akumulasi': formatLateDuration(item.totalLateMinutes),
          'Rata-rata Telat / Kejadian (Menit)': item.averageLateMinutes,
        }))
      : [{ Info: `Belum ada data absensi pada periode ${periodLabel}` }];

  const sheetAccumulation = XLSX.utils.json_to_sheet(summaryRows);
  sheetAccumulation['!cols'] = [
    { wch: 10 },
    { wch: 14 },
    { wch: 24 },
    { wch: 16 },
    { wch: 26 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 26 },
    { wch: 24 },
    { wch: 28 },
  ];

  const logRows =
    records.length > 0
      ? records.map((r) => ({
          ID: r.id,
          Nama: r.nama,
          Tanggal: r.tanggal,
          Shift: r.shift ?? 'Standar',
          'Jam Standar': r.jamMasukStandar,
          'Jam Masuk': r.jamMasuk,
          'Jam Pulang': r.jamPulang,
          Status: r.status,
          'Telat (Menit)': r.telatMenit,
        }))
      : [{ Info: `Belum ada log absensi pada periode ${periodLabel}` }];

  const sheetLogs = XLSX.utils.json_to_sheet(logRows);
  sheetLogs['!cols'] = [
    { wch: 16 },
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheetAccumulation, 'Akumulasi_Telat');
  XLSX.utils.book_append_sheet(workbook, sheetLogs, 'Log_Absensi');
  XLSX.writeFile(workbook, `Rekap_Absensi_HRQIA_${safePeriod}.xlsx`);
}

export function downloadApplicantsTemplateExcel(): void {
  const sampleRows = [
    {
      No: 1,
      'Tanggal & Hari': 'Selasa, 03 November 2026',
      'Nama Pelamar': 'Contoh Pelamar',
      'No. Telp': '089612345678',
      'Melamar Via': 'GLINTS',
      Alamat: 'Bandung, Jawa Barat',
      'Posisi yang Dilamar': 'Kasir',
      Kebutuhan: 'Aa Mart',
      'Tahap Seleksi': 'Interview Offline',
      'Deal / Not Deal': 'Deal',
      'Alasan / Catatan': 'Sudah mulai training',
      'Status Karyawan': 'Aktif',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 26 },
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 32 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 34 },
    { wch: 22 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Pelamar');
  XLSX.writeFile(workbook, 'Template_Rekap_Pelamar_HRQIA.xlsx');
}

export async function parseApplicantsFile(
  file: File
): Promise<{ records: ApplicantRecord[]; skippedCount: number }> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File tidak memiliki worksheet atau tabel yang dapat dibaca.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  if (matrix.length === 0) {
    throw new Error('File tidak berisi baris data pelamar.');
  }

  // Locate header row automatically (supports CSV/XLSX with title lines before column headers)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const rowCells = (matrix[i] ?? []).map((c) => String(c ?? '').trim().toLowerCase());
    if (
      rowCells.some((c) => c.includes('nama pelamar') || c === 'nama_pelamar' || c === 'nama') &&
      rowCells.some((c) => c.includes('tahap') || c.includes('posisi') || c.includes('kebutuhan'))
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = (matrix[headerRowIdx] ?? []).map((h, idx) => {
    const text = String(h ?? '').trim();
    return text || `Col_${idx}`;
  });

  const dataRows = matrix.slice(headerRowIdx + 1).map((row) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = row?.[idx] ?? '';
    });
    return obj;
  });

  return buildApplicantsFromRows(dataRows, 'PEL');
}

export function exportApplicantsToExcel(
  applicants: ApplicantRecord[],
  summary: RecruitmentSummary,
  periodLabel: string
): void {
  const summaryRows = [
    { Metrik: 'Periode Rekap', Jumlah: periodLabel, Keterangan: 'Application HRQIA' },
    { Metrik: 'Total Pelamar Terdata', Jumlah: summary.totalPelamar, Keterangan: 'Semua pelamar masuk' },
    { Metrik: 'Total Di-Interview', Jumlah: summary.totalInterview, Keterangan: `${summary.interviewOnline} Online · ${summary.interviewOffline} Offline (${summary.interviewRate}% dari pelamar)` },
    { Metrik: 'Lolos Seleksi (Deal)', Jumlah: summary.totalDeal, Keterangan: `${summary.interviewToDealRate}% konversi dari interview` },
    { Metrik: 'Masih Bertahan (Aktif)', Jumlah: summary.totalAktif, Keterangan: `Retention rate ${summary.retentionRate}%` },
    { Metrik: 'Sudah Keluar (Resign/Berhenti)', Jumlah: summary.totalSudahKeluar, Keterangan: `${summary.totalNotDeal} Not Deal · ${summary.totalProses} Proses Seleksi` },
  ];
  const sheetSummary = XLSX.utils.json_to_sheet(summaryRows);
  sheetSummary['!cols'] = [{ wch: 32 }, { wch: 24 }, { wch: 46 }];

  const rows =
    applicants.length > 0
      ? applicants.map((a, idx) => ({
          No: idx + 1,
          'Tanggal & Hari': formatIndonesianLongDate(a.tanggal),
          'Nama Pelamar': a.namaPelamar,
          'No. Telp': a.noTelp,
          'Melamar Via': a.melamarVia,
          Alamat: a.alamat,
          'Posisi yang Dilamar': a.posisiDilamar,
          Kebutuhan: a.kebutuhan,
          'Tahap Seleksi': a.tahapSeleksi,
          'Deal / Not Deal': a.hasilSeleksi,
          'Alasan / Catatan': a.alasanCatatan,
          'Status Karyawan': a.statusKaryawan,
        }))
      : [{ Info: `Belum ada data pelamar pada periode ${periodLabel}` }];

  const sheetData = XLSX.utils.json_to_sheet(rows);
  sheetData['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 26 },
    { wch: 16 },
    { wch: 14 },
    { wch: 36 },
    { wch: 22 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 40 },
    { wch: 22 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheetSummary, 'Ringkasan_Rekrutmen');
  XLSX.utils.book_append_sheet(workbook, sheetData, 'Data_Pelamar');
  XLSX.writeFile(workbook, `Rekap_Pelamar_HRQIA_${getCurrentMonthKey()}.xlsx`);
}

export function exportPayrollToExcel(
  slips: PayrollSlipRecord[],
  periodLabel: string
): void {
  const stats = summarizePayrollStats(slips);
  const safePeriod =
    periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || getCurrentMonthKey();

  const summaryRows = [
    { Metrik: 'Periode', Nilai: periodLabel, Keterangan: 'Application HRQIA Payroll' },
    { Metrik: 'Total Slip Gaji', Nilai: stats.totalSlips, Keterangan: 'Karyawan terdaftar pada slip' },
    { Metrik: 'Total Gaji Pokok (Prorate)', Nilai: stats.totalGajiPokok, Keterangan: 'Rp' },
    { Metrik: 'Total Lembur', Nilai: stats.totalLembur, Keterangan: 'Rp' },
    { Metrik: 'Total Insentif & Bonus', Nilai: stats.totalInsentifDanBonus, Keterangan: 'Rp' },
    { Metrik: 'Total Potongan / Kasbon', Nilai: stats.totalPotongan, Keterangan: `Sisa kasbon Rp ${stats.totalSisaKasbon.toLocaleString('id-ID')}` },
    { Metrik: 'Total Pengeluaran Gaji Diterima', Nilai: stats.totalDisbursed, Keterangan: `Rata-rata Rp ${stats.averageGaji.toLocaleString('id-ID')}` },
  ];
  const sheetSummary = XLSX.utils.json_to_sheet(summaryRows);
  sheetSummary['!cols'] = [{ wch: 34 }, { wch: 20 }, { wch: 44 }];

  const detailRows =
    slips.length > 0
      ? slips.map((s, idx) => {
          const bd = calculatePayrollBreakdown(s);
          return {
            No: idx + 1,
            Periode: formatPayrollPeriodLabel(s.periode),
            'Kategori Slip': s.kategoriSlip,
            Divisi: s.divisi,
            'Nama Karyawan': s.namaKaryawan,
            'Posisi / Jabatan': s.posisi,
            'Gaji Pokok (26 Hr)': s.gajiPokokBulanan,
            'Masuk (Hr)': s.hariMasuk,
            'Gaji Pokok Prorate': s.gajiPokokProrate,
            'Off In (Rp)': s.offInNominal,
            'Training (Rp)': s.trainingNominal,
            'Lembur (Rp)': s.lemburNominal,
            'Insentif (Leader/Hadir/Kasir)': bd.subtotalInsentif,
            'Total Bonus': bd.subtotalBonus,
            'Potongan / Kasbon': bd.totalPotongan,
            'Sisa Kasbon': s.sisaKasbon,
            'Total Diterima (Rp)': s.totalDiterima,
            Catatan: s.catatan || s.potonganLainKeterangan || '-',
          };
        })
      : [{ Info: `Belum ada data slip gaji pada periode ${periodLabel}` }];

  const sheetData = XLSX.utils.json_to_sheet(detailRows);
  sheetData['!cols'] = [
    { wch: 6 }, { wch: 16 }, { wch: 24 }, { wch: 18 }, { wch: 26 }, { wch: 22 },
    { wch: 18 }, { wch: 12 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
    { wch: 22 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 20 }, { wch: 36 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheetSummary, 'Ringkasan_Gaji');
  XLSX.utils.book_append_sheet(workbook, sheetData, 'Rekap_Slip_Gaji');
  XLSX.writeFile(workbook, `Rekap_Slip_Gaji_HRQIA_${safePeriod}.xlsx`);
}

export function exportPerformanceToExcel(breakdowns: PerformanceBreakdown[]): void {
  const rows = breakdowns.map((item, idx) => ({
    Peringkat: idx + 1,
    'ID Karyawan': item.employee.id,
    Nama: item.employee.nama,
    Cabang: item.employee.cabang,
    Posisi: item.employee.posisi,
    Jabatan: item.employee.jabatan,
    Penempatan: item.employee.penempatan,
    'Skor Kedisiplinan (40%)': item.disciplineScore,
    'Nilai Kinerja (40%)': item.performanceScore,
    'Skor Sikap HRD (20%)': item.attitudeScore,
    'Total Skor Efektivitas': item.totalScore,
    Status: item.badge,
    'Jumlah Telat': item.lateCount,
    'Total Menit Telat': item.totalLateMinutes,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 10 },
    { wch: 14 },
    { wch: 22 },
    { wch: 20 },
    { wch: 24 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 20 },
    { wch: 22 },
    { wch: 18 },
    { wch: 14 },
    { wch: 18 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Performa Efektivitas');
  XLSX.writeFile(workbook, `Laporan_Performa_HRQIA_${getCurrentMonthKey()}.xlsx`);
}

export function exportBranchRevenueToExcel(
  cabang: RetailBranchName,
  revenues: BranchRevenueRecord[],
  summary: BranchRevenueSummary
): void {
  const sorted = revenues
    .filter((r) => r.cabang === cabang)
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

  let runningAccumulation = 0;
  const rows = sorted.map((item) => {
    runningAccumulation += item.omset;
    return {
      ID: item.id,
      Cabang: item.cabang,
      Tanggal: item.tanggal,
      'Omset Harian (Rp)': item.omset,
      'Akumulasi Berjalan (Rp)': runningAccumulation,
      'Target Omset (Rp)': summary.targetOmset,
      'Pencapaian (%)':
        summary.targetOmset > 0
          ? Number(((runningAccumulation / summary.targetOmset) * 100).toFixed(1))
          : 0,
      Catatan: item.catatan,
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(
    rows.length > 0
      ? rows
      : [
          {
            ID: '-',
            Cabang: cabang,
            Tanggal: '-',
            'Omset Harian (Rp)': 0,
            'Akumulasi Berjalan (Rp)': 0,
            'Target Omset (Rp)': summary.targetOmset,
            'Pencapaian (%)': 0,
            Catatan: 'Belum ada data omset harian',
          },
        ]
  );
  worksheet['!cols'] = [
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 20 },
    { wch: 24 },
    { wch: 20 },
    { wch: 16 },
    { wch: 36 },
  ];

  const workbook = XLSX.utils.book_new();
  const safeName = cabang.replace(/\s+/g, '_');
  XLSX.utils.book_append_sheet(workbook, worksheet, `Omset_${safeName}`);
  XLSX.writeFile(workbook, `Laporan_Omset_${safeName}_HRQIA_${getCurrentMonthKey()}.xlsx`);
}

export function exportFullReportToExcel(
  dataset: HrisDataset,
  performances: PerformanceBreakdown[]
): void {
  const currentMonth = getCurrentMonthKey();
  const financeSummary = calculatePettyCashSummary(dataset.transactions, currentMonth);
  const walletSummary = calculateWalletSummaries(dataset.transactions, currentMonth);
  const pettyCashWallet = walletSummary.wallets.find((w) => w.dompet === 'Petty Cash');
  const dendaWallet = walletSummary.wallets.find((w) => w.dompet === 'Uang Denda');
  const shodaqohWallet = walletSummary.wallets.find((w) => w.dompet === 'Uang Shodaqoh');
  const activeEmployees = dataset.employees.filter((e) => e.statusAktif === 'Aktif').length;
  const lateThisMonth = dataset.attendance.filter(
    (a) => getMonthKeyFromDateStr(a.tanggal) === currentMonth && a.status === 'Telat'
  ).length;

  const aaSummary = calculateBranchRevenueSummary(
    'Aa Mart',
    dataset.branchRevenues,
    dataset.branchTargets['Aa Mart'] ?? 0
  );
  const berkahSummary = calculateBranchRevenueSummary(
    'Berkah Mart',
    dataset.branchRevenues,
    dataset.branchTargets['Berkah Mart'] ?? 0
  );

  // 1. Ringkasan Eksekutif
  const executiveRows = [
    { Indikator: 'Periode Laporan', Nilai: currentMonth, Keterangan: 'Application HRQIA' },
    { Indikator: 'Total Saldo Gabungan 3 Dompet (Rp)', Nilai: walletSummary.totalSaldo, Keterangan: `Debit Rp ${walletSummary.totalDebit.toLocaleString('id-ID')} · Kredit Rp ${walletSummary.totalKredit.toLocaleString('id-ID')}` },
    { Indikator: 'Saldo Dompet Petty Cash (Rp)', Nilai: pettyCashWallet?.saldo ?? 0, Keterangan: `Debit Rp ${(pettyCashWallet?.totalDebit ?? 0).toLocaleString('id-ID')} · Kredit Rp ${(pettyCashWallet?.totalKredit ?? 0).toLocaleString('id-ID')}` },
    { Indikator: 'Saldo Dompet Uang Denda (Rp)', Nilai: dendaWallet?.saldo ?? 0, Keterangan: `Debit Rp ${(dendaWallet?.totalDebit ?? 0).toLocaleString('id-ID')} · Kredit Rp ${(dendaWallet?.totalKredit ?? 0).toLocaleString('id-ID')}` },
    { Indikator: 'Saldo Dompet Uang Shodaqoh (Rp)', Nilai: shodaqohWallet?.saldo ?? 0, Keterangan: `Debit Rp ${(shodaqohWallet?.totalDebit ?? 0).toLocaleString('id-ID')} · Kredit Rp ${(shodaqohWallet?.totalKredit ?? 0).toLocaleString('id-ID')}` },
    { Indikator: 'Pengeluaran Bulan Ini Semua Dompet (Rp)', Nilai: financeSummary.pengeluaranBulanIni, Keterangan: `Pemasukan Bulan Ini Rp ${financeSummary.pemasukanBulanIni.toLocaleString('id-ID')}` },
    { Indikator: 'Total Karyawan Terdaftar', Nilai: dataset.employees.length, Keterangan: `${activeEmployees} Aktif` },
    { Indikator: 'Keterlambatan Bulan Ini', Nilai: lateThisMonth, Keterangan: `Jam Standar ${dataset.attendanceStandardTime}` },
    { Indikator: 'Aa Mart — Total Akumulasi Omset (Rp)', Nilai: aaSummary.totalAkumulasi, Keterangan: `Target Rp ${aaSummary.targetOmset.toLocaleString('id-ID')} (${aaSummary.persentaseTarget}%)` },
    { Indikator: 'Berkah Mart — Total Akumulasi Omset (Rp)', Nilai: berkahSummary.totalAkumulasi, Keterangan: `Target Rp ${berkahSummary.targetOmset.toLocaleString('id-ID')} (${berkahSummary.persentaseTarget}%)` },
  ];
  const sheetSummary = XLSX.utils.json_to_sheet(executiveRows);
  sheetSummary['!cols'] = [{ wch: 38 }, { wch: 22 }, { wch: 46 }];

  // 2. Master Karyawan
  const empRows = dataset.employees.map((e) => ({
    ID: e.id,
    Nama: e.nama,
    Cabang: e.cabang,
    Posisi: e.posisi,
    Jabatan: e.jabatan,
    Penempatan: e.penempatan,
    Email: e.email,
    'Tanggal Lahir': e.tanggalLahir,
    'Tanggal Bergabung': e.tanggalBergabung,
    'Kontrak Mulai': e.masaKontrakMulai,
    'Kontrak Selesai': e.masaKontrakSelesai,
    Status: e.statusAktif,
    'Nilai Kinerja': e.nilaiKinerja,
  }));
  const sheetEmployees = XLSX.utils.json_to_sheet(
    empRows.length > 0 ? empRows : [{ Info: 'Belum ada data karyawan' }]
  );
  sheetEmployees['!cols'] = [
    { wch: 12 }, { wch: 22 }, { wch: 15 }, { wch: 20 }, { wch: 24 }, { wch: 24 },
    { wch: 26 }, { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 14 },
  ];

  // 3. Omset Cabang (Aa Mart & Berkah Mart)
  const runningByBranch: Record<RetailBranchName, number> = {
    'Aa Mart': 0,
    'Berkah Mart': 0,
  };
  const omsetSorted = [...dataset.branchRevenues].sort((a, b) =>
    a.tanggal.localeCompare(b.tanggal)
  );
  const omsetRows = omsetSorted.map((r) => {
    runningByBranch[r.cabang] = (runningByBranch[r.cabang] ?? 0) + r.omset;
    const target = dataset.branchTargets[r.cabang] ?? 0;
    return {
      ID: r.id,
      Cabang: r.cabang,
      Tanggal: r.tanggal,
      'Omset Harian (Rp)': r.omset,
      'Akumulasi Cabang (Rp)': runningByBranch[r.cabang],
      'Target Omset Cabang (Rp)': target,
      'Pencapaian Target (%)':
        target > 0 ? Number(((runningByBranch[r.cabang] / target) * 100).toFixed(1)) : 0,
      Catatan: r.catatan,
    };
  });
  // Append summary rows per retail branch
  RETAIL_BRANCHES.forEach((branch) => {
    const s = branch === 'Aa Mart' ? aaSummary : berkahSummary;
    omsetRows.push({
      ID: 'RINGKASAN',
      Cabang: branch,
      Tanggal: s.tanggalTerbaru || '-',
      'Omset Harian (Rp)': s.omsetTerbaru,
      'Akumulasi Cabang (Rp)': s.totalAkumulasi,
      'Target Omset Cabang (Rp)': s.targetOmset,
      'Pencapaian Target (%)': s.persentaseTarget,
      Catatan: `Total ${s.jumlahHariTercatat} hari tercatat · Rata-rata Rp ${s.rataRataHarian.toLocaleString('id-ID')}/hari`,
    });
  });
  const sheetOmset = XLSX.utils.json_to_sheet(omsetRows);
  sheetOmset['!cols'] = [
    { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 20 }, { wch: 22 }, { wch: 24 }, { wch: 20 }, { wch: 38 },
  ];

  // 4. Keuangan Petty Cash
const runningByWallet = new Map<string, number>();
  const txRows = [...dataset.transactions]
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
    .map((tx) => {
      const dompet = normalizeFinanceWallet(tx.dompet);
      const prev = runningByWallet.get(dompet) ?? 0;
      const next = prev + (tx.jenis === 'Pemasukan' ? tx.nominal : -tx.nominal);
      runningByWallet.set(dompet, next);
      return {
        ID: tx.id,
        Dompet: dompet,
        Tanggal: tx.tanggal,
        Jenis: tx.jenis === 'Pemasukan' ? 'Debit (Masuk)' : 'Kredit (Keluar)',
        Kategori: tx.kategori,
        'Debit / Masuk (Rp)': tx.jenis === 'Pemasukan' ? tx.nominal : 0,
        'Kredit / Keluar (Rp)': tx.jenis === 'Pengeluaran' ? tx.nominal : 0,
        'Saldo Berjalan Dompet (Rp)': next,
        Keterangan: tx.keterangan,
      };
    });
  const sheetFinance = XLSX.utils.json_to_sheet(
    txRows.length > 0 ? txRows : [{ Info: 'Belum ada transaksi keuangan' }]
  );
  sheetFinance['!cols'] = [
    { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 22 }, { wch: 18 }, { wch: 18 }, { wch: 24 }, { wch: 40 },
  ];

  // 5. Absensi
  const attRows = [...dataset.attendance]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .map((a) => ({
      ID: a.id,
      Nama: a.nama,
      Tanggal: a.tanggal,
      Shift: a.shift ?? 'Standar',
      'Jam Masuk': a.jamMasuk,
      'Jam Pulang': a.jamPulang,
      'Jam Standar': a.jamMasukStandar,
      Status: a.status,
      'Telat (Menit)': a.telatMenit,
    }));
  const sheetAttendance = XLSX.utils.json_to_sheet(
    attRows.length > 0 ? attRows : [{ Info: 'Belum ada data absensi' }]
  );
  sheetAttendance['!cols'] = [
    { wch: 14 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 14 },
  ];

  // 6. Performa & Efektivitas
  const perfRows = [...performances]
    .sort((a, b) => b.totalScore - a.totalScore)
    .map((p, idx) => ({
      Peringkat: idx + 1,
      ID: p.employee.id,
      Nama: p.employee.nama,
      Cabang: p.employee.cabang,
      'Kedisiplinan (40%)': p.disciplineScore,
      'Nilai Kinerja (40%)': p.performanceScore,
      'Sikap HRD (20%)': p.attitudeScore,
      'Total Skor': p.totalScore,
      Status: p.badge,
      'Jumlah Telat': p.lateCount,
    }));
  const sheetPerf = XLSX.utils.json_to_sheet(
    perfRows.length > 0 ? perfRows : [{ Info: 'Belum ada data performa' }]
  );
  sheetPerf['!cols'] = [
    { wch: 10 }, { wch: 12 }, { wch: 22 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 14 },
  ];

  // 7. Catatan HRD
  const noteRows = [...dataset.notes]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .map((n) => {
      const emp = dataset.employees.find((e) => e.id === n.employeeId);
      return {
        ID: n.id,
        'ID Karyawan': n.employeeId,
        'Nama Karyawan': emp?.nama ?? '-',
        Tanggal: n.tanggal,
        Jenis: n.jenis,
        'Isi Catatan': n.isiCatatan,
      };
    });
  const sheetNotes = XLSX.utils.json_to_sheet(
    noteRows.length > 0 ? noteRows : [{ Info: 'Belum ada catatan HRD' }]
  );
  sheetNotes['!cols'] = [
    { wch: 14 }, { wch: 14 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 48 },
  ];

  const recruitmentSummary = summarizeRecruitmentStats(dataset.applicants ?? []);

  // 8. Rekap Pelamar & Rekrutmen HRD
  const pelamarRows = [...(dataset.applicants ?? [])]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .map((a, idx) => ({
      No: idx + 1,
      Tanggal: a.tanggal,
      'Nama Pelamar': a.namaPelamar,
      'No. Telp': a.noTelp,
      'Melamar Via': a.melamarVia,
      'Posisi yang Dilamar': a.posisiDilamar,
      Kebutuhan: a.kebutuhan,
      'Tahap Seleksi': a.tahapSeleksi,
      'Deal / Not Deal': a.hasilSeleksi,
      'Status Karyawan': a.statusKaryawan,
      'Alasan / Catatan': a.alasanCatatan,
    }));
  const sheetPelamar = XLSX.utils.json_to_sheet(
    pelamarRows.length > 0
      ? pelamarRows
      : [{ Info: `Belum ada data pelamar (${recruitmentSummary.totalPelamar} tercatat)` }]
  );
  sheetPelamar['!cols'] = [
    { wch: 6 }, { wch: 14 }, { wch: 24 }, { wch: 16 }, { wch: 14 }, { wch: 20 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 22 }, { wch: 38 },
  ];

  const payrollSummary = summarizePayrollStats(dataset.payrollSlips ?? []);

  // 9. Slip Gaji Karyawan
  const slipRows = (dataset.payrollSlips ?? []).map((s, idx) => {
    const bd = calculatePayrollBreakdown(s);
    return {
      No: idx + 1,
      Periode: formatPayrollPeriodLabel(s.periode),
      Kategori: s.kategoriSlip,
      Divisi: s.divisi,
      'Nama Karyawan': s.namaKaryawan,
      Posisi: s.posisi,
      'Gaji Pokok Prorate (Rp)': s.gajiPokokProrate,
      'Lembur (Rp)': s.lemburNominal,
      'Insentif & Bonus (Rp)': bd.totalInsentifDanBonus,
      'Potongan (Rp)': bd.totalPotongan,
      'Total Diterima (Rp)': s.totalDiterima,
    };
  });
  const sheetSlipGaji = XLSX.utils.json_to_sheet(
    slipRows.length > 0
      ? slipRows
      : [{ Info: `Belum ada data slip gaji (${payrollSummary.totalSlips} slip)` }]
  );
  sheetSlipGaji['!cols'] = [
    { wch: 6 }, { wch: 16 }, { wch: 24 }, { wch: 18 }, { wch: 24 }, { wch: 20 },
    { wch: 20 }, { wch: 16 }, { wch: 20 }, { wch: 16 }, { wch: 20 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheetSummary, 'Ringkasan_Eksekutif');
  XLSX.utils.book_append_sheet(workbook, sheetEmployees, 'Master_Karyawan');
  XLSX.utils.book_append_sheet(workbook, sheetOmset, 'Omset_Cabang');
  XLSX.utils.book_append_sheet(workbook, sheetFinance, 'Keuangan_Petty_Cash');
  XLSX.utils.book_append_sheet(workbook, sheetAttendance, 'Absensi');
  XLSX.utils.book_append_sheet(workbook, sheetPerf, 'Performa_Efektivitas');
  XLSX.utils.book_append_sheet(workbook, sheetNotes, 'Catatan_HRD');
  XLSX.utils.book_append_sheet(workbook, sheetPelamar, 'Rekap_Pelamar');
  XLSX.utils.book_append_sheet(workbook, sheetSlipGaji, 'Slip_Gaji');

  XLSX.writeFile(workbook, `Laporan_Lengkap_HRQIA_${currentMonth}.xlsx`);
}

