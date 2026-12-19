import {
  BRANCH_NAMES,
  PAYROLL_CATEGORIES,
  PAYROLL_DIVISIONS,
  RETAIL_BRANCHES,
  type ApplicantDecision,
  type ApplicantEmploymentStatus,
  type ApplicantRecord,
  type ApplicantStage,
  type AttendanceRecord,
  type AttendanceShift,
  type AttendanceStatus,
  type BranchName,
  type BranchRevenueRecord,
  type BranchRevenueSummary,
  type CustomPayrollBonusItem,
  type EffectivenessBadge,
  type Employee,
  type HrNote,
  type PayrollDivision,
  type PayrollSlipCategory,
  type PayrollSlipRecord,
  type PerformanceBreakdown,
  type RetailBranchName,
  type Transaction,
  FINANCE_WALLETS,
  type FinanceWallet,
} from '../types/hris';

export const AA_MART_SHIFT_SCHEDULE: Record<
  Exclude<AttendanceShift, 'Standar'>,
  string
> = {
  'Shift Pagi': '07:30',
  'Shift Middle': '10:00',
  'Shift Siang': '12:00',
};

export function normalizeAttendanceShift(raw?: unknown): AttendanceShift {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('pagi')) return 'Shift Pagi';
  if (s.includes('middle') || s.includes('midle')) return 'Shift Middle';
  if (s.includes('siang')) return 'Shift Siang';
  return 'Standar';
}

export function resolveShiftStandardTime(
  shift: AttendanceShift,
  defaultStandardTime: string = '08:00'
): string {
  if (shift === 'Standar') {
    return defaultStandardTime || '08:00';
  }
  return AA_MART_SHIFT_SCHEDULE[shift];
}

export interface BranchSummary {
  cabang: BranchName;
  totalEmployees: number;
  activeEmployees: number;
  averageScore: number;
}

export function summarizeBranches(performances: PerformanceBreakdown[]): BranchSummary[] {
  return BRANCH_NAMES.map((cabang) => {
    const members = performances.filter((p) => p.employee.cabang === cabang);
    const activeMembers = members.filter((p) => p.employee.statusAktif === 'Aktif');
    const avg =
      members.length > 0
        ? Math.round(members.reduce((sum, m) => sum + m.totalScore, 0) / members.length)
        : 0;
    return {
      cabang,
      totalEmployees: members.length,
      activeEmployees: activeMembers.length,
      averageScore: avg,
    };
  });
}

export function getMonthKeyFromDateStr(dateStr: string): string {
  if (!dateStr || dateStr.length < 7) return '';
  return dateStr.slice(0, 7);
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  if (monthIdx < 0 || monthIdx > 11 || !yearStr) return monthKey;
  return `${monthNames[monthIdx]} ${yearStr}`;
}

export function formatRupiah(value: number): string {
  const absVal = Math.abs(Math.round(value));
  const formatted = new Intl.NumberFormat('id-ID').format(absVal);
  return value < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function formatDateId(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const mIdx = Number(m) - 1;
  if (mIdx < 0 || mIdx > 11) return dateStr;
  return `${Number(d)} ${months[mIdx]} ${y}`;
}

export function parseTimeToMinutes(timeInput: string): number | null {
  if (!timeInput) return null;
  const cleaned = String(timeInput).trim().replace('.', ':');
  const match = cleaned.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

export function normalizeExcelTime(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && Number.isFinite(val)) {
    const fraction = val % 1;
    const totalMinutes = Math.round(fraction * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${String(val.getHours()).padStart(2, '0')}:${String(val.getMinutes()).padStart(2, '0')}`;
  }
  const str = String(val).trim().replace('.', ':');
  const match = str.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?/);
  if (match) {
    const h = Math.min(23, Math.max(0, Number(match[1])));
    const m = Math.min(59, Math.max(0, Number(match[2])));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return str;
}

export function normalizeExcelDate(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && Number.isFinite(val)) {
    const utcDays = Math.floor(val - 25569);
    const date = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(date.getTime())) {
      const y = date.getUTCFullYear();
      const m = String(date.getUTCMonth() + 1).padStart(2, '0');
      const d = String(date.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(val).trim();
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${String(Number(isoMatch[2])).padStart(2, '0')}-${String(Number(isoMatch[3])).padStart(2, '0')}`;
  }
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${String(Number(dmyMatch[2])).padStart(2, '0')}-${String(Number(dmyMatch[1])).padStart(2, '0')}`;
  }
  return str;
}

export function evaluateAttendance(
  jamMasuk: string,
  jamMasukStandar: string = '08:00'
): { status: AttendanceStatus; telatMenit: number } {
  const masukMins = parseTimeToMinutes(jamMasuk);
  const standarMins = parseTimeToMinutes(jamMasukStandar) ?? 8 * 60;
  if (masukMins === null) {
    return { status: 'Tepat Waktu', telatMenit: 0 };
  }
  if (masukMins > standarMins) {
    return {
      status: 'Telat',
      telatMenit: masukMins - standarMins,
    };
  }
  return { status: 'Tepat Waktu', telatMenit: 0 };
}

export function buildAttendanceFromRows(
  rows: Array<Record<string, unknown>>,
  employees: Employee[],
  idPrefix: string = 'ATT',
  defaultStandardTime: string = '08:00'
): { records: AttendanceRecord[]; skippedCount: number } {
  const records: AttendanceRecord[] = [];
  let skippedCount = 0;

  rows.forEach((rawRow, idx) => {
    const normalizedKeys: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawRow)) {
      normalizedKeys[key.trim().toLowerCase().replace(/\s+/g, '_')] = value;
    }

    const namaRaw = normalizedKeys['nama'] ?? normalizedKeys['name'] ?? normalizedKeys['karyawan'];
    const tanggalRaw = normalizedKeys['tanggal'] ?? normalizedKeys['date'];
    const jamMasukRaw = normalizedKeys['jam_masuk'] ?? normalizedKeys['jammasuk'] ?? normalizedKeys['masuk'];
    const jamPulangRaw = normalizedKeys['jam_pulang'] ?? normalizedKeys['jampulang'] ?? normalizedKeys['pulang'];
    const shiftRaw = normalizedKeys['shift'];

    const nama = String(namaRaw ?? '').trim();
    const tanggal = normalizeExcelDate(tanggalRaw);
    const jamMasuk = normalizeExcelTime(jamMasukRaw);
    const jamPulang = normalizeExcelTime(jamPulangRaw) || '-';
    const shift = normalizeAttendanceShift(shiftRaw);

    if (!nama || !tanggal || !jamMasuk || parseTimeToMinutes(jamMasuk) === null) {
      skippedCount += 1;
      return;
    }

    const matchedEmployee = employees.find(
      (emp) => emp.nama.trim().toLowerCase() === nama.toLowerCase()
    );
    const baseStandard = defaultStandardTime || matchedEmployee?.jamMasukStandar || '08:00';
    const jamMasukStandar = resolveShiftStandardTime(shift, baseStandard);
    const { status, telatMenit } = evaluateAttendance(jamMasuk, jamMasukStandar);

    records.push({
      id: `${idPrefix}-${Date.now()}-${idx}`,
      employeeId: matchedEmployee?.id,
      nama: matchedEmployee ? matchedEmployee.nama : nama,
      tanggal,
      jamMasuk,
      jamPulang,
      jamMasukStandar,
      shift,
      status,
      telatMenit,
    });
  });

  return { records, skippedCount };
}

export function normalizeFinanceWallet(raw?: unknown): FinanceWallet {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 'Petty Cash';
  if (s.includes('denda')) return 'Uang Denda';
  if (s.includes('shodaqoh') || s.includes('sedekah') || s.includes('shadaqah') || s.includes('infaq')) {
    return 'Uang Shodaqoh';
  }
  return 'Petty Cash';
}

export const DEFAULT_WALLET_CATEGORIES: Record<
  FinanceWallet,
  { Pemasukan: string[]; Pengeluaran: string[] }
> = {
  'Petty Cash': {
    Pemasukan: ['Top Up Kas', 'Reimburse Pusat', 'Penyesuaian Saldo'],
    Pengeluaran: [
      'ATK & Perlengkapan',
      'Konsumsi Rapat',
      'Transport & Kurir',
      'Rekrutmen & Onboarding',
      'Maintenance Kantor',
      'Kesehatan & P3K',
      'Penyesuaian Saldo',
      'Lainnya',
    ],
  },
  'Uang Denda': {
    Pemasukan: ['Denda Keterlambatan', 'Denda SOP / Seragam', 'Denda Kebersihan', 'Penyesuaian Saldo'],
    Pengeluaran: ['Konsumsi Tim', 'Apresiasi Karyawan', 'Kegiatan Kebersamaan', 'Penyesuaian Saldo', 'Lainnya'],
  },
  'Uang Shodaqoh': {
    Pemasukan: ['Infaq / Shodaqoh Karyawan', 'Shodaqoh Perusahaan', 'Donasi Masuk', 'Penyesuaian Saldo'],
    Pengeluaran: ['Santunan Karyawan / Keluarga', 'Bantuan Sosial & Yatim', 'Kegiatan Keagamaan', 'Penyesuaian Saldo', 'Lainnya'],
  },
};

export function parseRupiahInput(raw: string | number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
  }
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

export function formatRupiahInput(raw: string | number): string {
  const num = parseRupiahInput(raw);
  if (num <= 0) return '';
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(num);
}

export interface WalletSummaryItem {
  dompet: FinanceWallet;
  totalDebit: number; // Uang Masuk / Bertambah (+)
  totalKredit: number; // Uang Keluar / Dipakai (-)
  saldo: number;
  debitBulanIni: number;
  kreditBulanIni: number;
  transactionCount: number;
}

export function calculateWalletSummaries(
  transactions: Transaction[],
  targetMonth: string = getCurrentMonthKey()
): {
  wallets: WalletSummaryItem[];
  totalSaldo: number;
  totalDebit: number;
  totalKredit: number;
} {
  const map = new Map<FinanceWallet, WalletSummaryItem>();
  FINANCE_WALLETS.forEach((wallet) => {
    map.set(wallet, {
      dompet: wallet,
      totalDebit: 0,
      totalKredit: 0,
      saldo: 0,
      debitBulanIni: 0,
      kreditBulanIni: 0,
      transactionCount: 0,
    });
  });

  for (const tx of transactions) {
    const wallet = normalizeFinanceWallet(tx.dompet);
    const entry = map.get(wallet)!;
    const nominal = Math.max(0, Math.round(Number(tx.nominal) || 0));
    const txMonth = getMonthKeyFromDateStr(tx.tanggal);
    entry.transactionCount += 1;

    if (tx.jenis === 'Pemasukan') {
      entry.totalDebit += nominal;
      if (txMonth === targetMonth) {
        entry.debitBulanIni += nominal;
      }
    } else {
      entry.totalKredit += nominal;
      if (txMonth === targetMonth) {
        entry.kreditBulanIni += nominal;
      }
    }
    entry.saldo = entry.totalDebit - entry.totalKredit;
  }

  const wallets = FINANCE_WALLETS.map((w) => map.get(w)!);
  const totalDebit = wallets.reduce((acc, w) => acc + w.totalDebit, 0);
  const totalKredit = wallets.reduce((acc, w) => acc + w.totalKredit, 0);

  return {
    wallets,
    totalSaldo: totalDebit - totalKredit,
    totalDebit,
    totalKredit,
  };
}

export function calculatePettyCashSummary(
  transactions: Transaction[],
  targetMonth: string = getCurrentMonthKey(),
  walletFilter: 'all' | FinanceWallet = 'all'
) {
  let totalPemasukan = 0;
  let totalPengeluaran = 0;
  let pemasukanBulanIni = 0;
  let pengeluaranBulanIni = 0;

  for (const tx of transactions) {
    if (walletFilter !== 'all' && normalizeFinanceWallet(tx.dompet) !== walletFilter) {
      continue;
    }
    const nominal = Number(tx.nominal) || 0;
    const txMonth = getMonthKeyFromDateStr(tx.tanggal);
    if (tx.jenis === 'Pemasukan') {
      totalPemasukan += nominal;
      if (txMonth === targetMonth) {
        pemasukanBulanIni += nominal;
      }
    } else {
      totalPengeluaran += nominal;
      if (txMonth === targetMonth) {
        pengeluaranBulanIni += nominal;
      }
    }
  }

  return {
    totalPemasukan,
    totalPengeluaran,
    saldo: totalPemasukan - totalPengeluaran,
    pemasukanBulanIni,
    pengeluaranBulanIni,
  };
}

export function calculateMonthlyComparison(
  transactions: Transaction[],
  maxMonths: number = 6,
  walletFilter: 'all' | FinanceWallet = 'all'
): Array<{ monthKey: string; label: string; pemasukan: number; pengeluaran: number }> {
  const map = new Map<string, { pemasukan: number; pengeluaran: number }>();

  for (const tx of transactions) {
    if (walletFilter !== 'all' && normalizeFinanceWallet(tx.dompet) !== walletFilter) {
      continue;
    }
    const key = getMonthKeyFromDateStr(tx.tanggal);
    if (!key) continue;
    const current = map.get(key) ?? { pemasukan: 0, pengeluaran: 0 };
    if (tx.jenis === 'Pemasukan') {
      current.pemasukan += Number(tx.nominal) || 0;
    } else {
      current.pengeluaran += Number(tx.nominal) || 0;
    }
    map.set(key, current);
  }

  const sortedKeys = Array.from(map.keys()).sort();
  const slicedKeys = sortedKeys.slice(-maxMonths);

  return slicedKeys.map((key) => {
    const entry = map.get(key)!;
    return {
      monthKey: key,
      label: formatMonthLabel(key),
      pemasukan: entry.pemasukan,
      pengeluaran: entry.pengeluaran,
    };
  });
}

export type FinanceChartGranularity = 'daily' | 'monthly' | 'yearly';

export interface FinanceChartPoint {
  key: string;
  label: string;
  debit: number;
  kredit: number;
  net: number;
}

export interface FinanceCategoryExpenseItem {
  kategori: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface FinanceChartAnalytics {
  points: FinanceChartPoint[];
  totalDebit: number;
  totalKredit: number;
  netBalance: number;
  peakExpensePeriod: { key: string; label: string; amount: number } | null;
  peakIncomePeriod: { key: string; label: string; amount: number } | null;
  topExpenseCategories: FinanceCategoryExpenseItem[];
  topExpenseItems: Array<{
    id: string;
    dompet: FinanceWallet;
    tanggal: string;
    kategori: string;
    keterangan: string;
    nominal: number;
  }>;
}

export function calculateFinanceChartSeries(
  transactions: Transaction[],
  granularity: FinanceChartGranularity,
  options: {
    walletFilter?: 'all' | FinanceWallet;
    selectedMonth?: string;
    selectedYear?: string;
  } = {}
): FinanceChartAnalytics {
  const { walletFilter = 'all', selectedMonth = 'all', selectedYear = 'all' } = options;

  const scoped = transactions.filter((tx) => {
    if (walletFilter !== 'all' && normalizeFinanceWallet(tx.dompet) !== walletFilter) {
      return false;
    }
    if (granularity === 'daily' && selectedMonth !== 'all') {
      return getMonthKeyFromDateStr(tx.tanggal) === selectedMonth;
    }
    if (granularity === 'monthly' && selectedYear !== 'all') {
      return tx.tanggal.slice(0, 4) === selectedYear;
    }
    return true;
  });

  const periodMap = new Map<string, { debit: number; kredit: number }>();
  const categoryMap = new Map<string, { amount: number; count: number }>();
  const expenseItems: FinanceChartAnalytics['topExpenseItems'] = [];
  let totalDebit = 0;
  let totalKredit = 0;

  for (const tx of scoped) {
    const nominal = Math.max(0, Math.round(Number(tx.nominal) || 0));
    const key =
      granularity === 'daily'
        ? tx.tanggal.slice(0, 10)
        : granularity === 'monthly'
          ? getMonthKeyFromDateStr(tx.tanggal)
          : tx.tanggal.slice(0, 4);

    if (!key) continue;

    const entry = periodMap.get(key) ?? { debit: 0, kredit: 0 };
    if (tx.jenis === 'Pemasukan') {
      entry.debit += nominal;
      totalDebit += nominal;
    } else {
      entry.kredit += nominal;
      totalKredit += nominal;

      const catKey = (tx.kategori || 'Lainnya').trim() || 'Lainnya';
      const catEntry = categoryMap.get(catKey) ?? { amount: 0, count: 0 };
      catEntry.amount += nominal;
      catEntry.count += 1;
      categoryMap.set(catKey, catEntry);

      expenseItems.push({
        id: tx.id,
        dompet: normalizeFinanceWallet(tx.dompet),
        tanggal: tx.tanggal,
        kategori: catKey,
        keterangan: tx.keterangan,
        nominal,
      });
    }
    periodMap.set(key, entry);
  }

  const formatPeriodLabel = (key: string): string => {
    if (granularity === 'daily') return formatDateId(key);
    if (granularity === 'monthly') return formatMonthLabel(key);
    return `Tahun ${key}`;
  };

  const points: FinanceChartPoint[] = Array.from(periodMap.keys())
    .sort()
    .map((key) => {
      const entry = periodMap.get(key)!;
      return {
        key,
        label: formatPeriodLabel(key),
        debit: entry.debit,
        kredit: entry.kredit,
        net: entry.debit - entry.kredit,
      };
    });

  let peakExpensePeriod: FinanceChartAnalytics['peakExpensePeriod'] = null;
  let peakIncomePeriod: FinanceChartAnalytics['peakIncomePeriod'] = null;

  for (const pt of points) {
    if (pt.kredit > 0 && (!peakExpensePeriod || pt.kredit > peakExpensePeriod.amount)) {
      peakExpensePeriod = { key: pt.key, label: pt.label, amount: pt.kredit };
    }
    if (pt.debit > 0 && (!peakIncomePeriod || pt.debit > peakIncomePeriod.amount)) {
      peakIncomePeriod = { key: pt.key, label: pt.label, amount: pt.debit };
    }
  }

  const topExpenseCategories: FinanceCategoryExpenseItem[] = Array.from(categoryMap.entries())
    .map(([kategori, stats]) => ({
      kategori,
      amount: stats.amount,
      count: stats.count,
      percentage: totalKredit > 0 ? Math.round((stats.amount / totalKredit) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const topExpenseItems = [...expenseItems]
    .sort((a, b) => b.nominal - a.nominal)
    .slice(0, 5);

  return {
    points,
    totalDebit,
    totalKredit,
    netBalance: totalDebit - totalKredit,
    peakExpensePeriod,
    peakIncomePeriod,
    topExpenseCategories,
    topExpenseItems,
  };
}

export function getEffectivenessBadge(score: number): EffectivenessBadge {
  if (score >= 85) return 'Sangat Efektif';
  if (score >= 70) return 'Cukup';
  return 'Perlu Evaluasi';
}

export function calculateEmployeePerformance(
  employee: Employee,
  attendanceRecords: AttendanceRecord[],
  hrNotes: HrNote[]
): PerformanceBreakdown {
  const empAttendance = attendanceRecords.filter(
    (rec) =>
      (rec.employeeId && rec.employeeId === employee.id) ||
      rec.nama.trim().toLowerCase() === employee.nama.trim().toLowerCase()
  );

  const lateRecords = empAttendance.filter((rec) => rec.status === 'Telat');
  const lateCount = lateRecords.length;
  const totalLateMinutes = lateRecords.reduce((acc, rec) => acc + (rec.telatMenit || 0), 0);

  const disciplinePenalty = lateCount * 12 + Math.floor(totalLateMinutes / 20);
  const disciplineScore = Math.max(0, Math.min(100, 100 - disciplinePenalty));

  const rawPerf = Number.isFinite(employee.nilaiKinerja) ? employee.nilaiKinerja : 75;
  const performanceScore = Math.max(1, Math.min(100, Math.round(rawPerf)));

  const empNotes = hrNotes.filter((n) => n.employeeId === employee.id);
  const appreciationCount = empNotes.filter((n) => n.jenis === 'Apresiasi').length;
  const warningCount = empNotes.filter((n) => n.jenis === 'Peringatan').length;
  const evaluationCount = empNotes.filter((n) => n.jenis === 'Evaluasi').length;
  const leaveCount = empNotes.filter((n) => n.jenis === 'Izin').length;

  const rawAttitude = 80 + appreciationCount * 10 - warningCount * 18;
  const attitudeScore = Math.max(0, Math.min(100, rawAttitude));

  const totalScore = Math.round(
    disciplineScore * 0.4 + performanceScore * 0.4 + attitudeScore * 0.2
  );

  return {
    employee,
    attendanceCount: empAttendance.length,
    lateCount,
    totalLateMinutes,
    disciplineScore,
    performanceScore,
    attitudeScore,
    totalScore,
    badge: getEffectivenessBadge(totalScore),
    appreciationCount,
    warningCount,
    evaluationCount,
    leaveCount,
  };
}

export function getContractSummary(
  startDate: string,
  endDate: string,
  refDate: Date = new Date()
): { label: string; isExpiringSoon: boolean; isExpired: boolean } {
  if (!endDate) {
    return { label: 'Kontrak Tetap / Belum Diatur', isExpiringSoon: false, isExpired: false };
  }
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(end.getTime())) {
    return { label: `${startDate || '-'} s/d ${endDate}`, isExpiringSoon: false, isExpired: false };
  }
  const todayMidnight = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const diffDays = Math.ceil((end.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { label: `Berakhir ${Math.abs(diffDays)} hari lalu`, isExpiringSoon: false, isExpired: true };
  }
  if (diffDays <= 45) {
    return { label: `Tersisa ${diffDays} hari`, isExpiringSoon: true, isExpired: false };
  }
  return { label: `Aktif · Tersisa ${diffDays} hari`, isExpiringSoon: false, isExpired: false };
}

export function isRetailBranch(cabang: BranchName): cabang is RetailBranchName {
  return (RETAIL_BRANCHES as readonly string[]).includes(cabang);
}

export function calculateBranchRevenueSummary(
  cabang: RetailBranchName,
  revenues: BranchRevenueRecord[],
  targetOmset: number,
  todayDateStr: string = new Date().toISOString().slice(0, 10)
): BranchRevenueSummary {
  const safeTarget = Math.max(0, Number(targetOmset) || 0);
  const branchEntries = revenues.filter((r) => r.cabang === cabang);

  let totalAkumulasi = 0;
  let omsetHariIni = 0;
  const dailyTotals = new Map<string, number>();

  for (const item of branchEntries) {
    const amount = Math.max(0, Number(item.omset) || 0);
    totalAkumulasi += amount;
    if (item.tanggal === todayDateStr) {
      omsetHariIni += amount;
    }
    if (item.tanggal) {
      dailyTotals.set(item.tanggal, (dailyTotals.get(item.tanggal) ?? 0) + amount);
    }
  }

  const sortedDates = Array.from(dailyTotals.keys()).sort();
  const tanggalTerbaru = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : '';
  const omsetTerbaru = tanggalTerbaru ? dailyTotals.get(tanggalTerbaru) ?? 0 : 0;
  const jumlahHariTercatat = sortedDates.length;
  const rataRataHarian =
    jumlahHariTercatat > 0 ? Math.round(totalAkumulasi / jumlahHariTercatat) : 0;

  const persentaseTarget =
    safeTarget > 0 ? Math.round((totalAkumulasi / safeTarget) * 1000) / 10 : 0;
  const selisihTarget = safeTarget - totalAkumulasi;

  return {
    cabang,
    targetOmset: safeTarget,
    totalAkumulasi,
    omsetHariIni,
    omsetTerbaru,
    tanggalTerbaru,
    persentaseTarget,
    selisihTarget,
    rataRataHarian,
    jumlahHariTercatat,
  };
}

export function calculateDailyRevenueSeries(
  cabang: RetailBranchName,
  revenues: BranchRevenueRecord[],
  maxDays: number = 14
): Array<{ tanggal: string; label: string; omset: number; akumulasi: number }> {
  const dailyMap = new Map<string, number>();
  for (const item of revenues) {
    if (item.cabang !== cabang || !item.tanggal) continue;
    dailyMap.set(item.tanggal, (dailyMap.get(item.tanggal) ?? 0) + (Number(item.omset) || 0));
  }

  const sortedDates = Array.from(dailyMap.keys()).sort();
  let runningTotal = 0;
  const allPoints = sortedDates.map((tanggal) => {
    const omset = dailyMap.get(tanggal) ?? 0;
    runningTotal += omset;
    return {
      tanggal,
      label: formatDateId(tanggal).slice(0, 6),
      omset,
      akumulasi: runningTotal,
    };
  });

  return allPoints.slice(-maxDays);
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{10,120})/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

const INDONESIAN_DAY_NAMES = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export function getIndonesianDayName(dateStr: string): string {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '-';
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const localDate = new Date(year, month, day);
  if (Number.isNaN(localDate.getTime())) return '-';
  return INDONESIAN_DAY_NAMES[localDate.getDay()] ?? '-';
}

export interface RankedDateRevenue {
  rank: number;
  tanggal: string;
  dayName: string;
  label: string;
  omset: number;
}

export function calculateRankedDaysByDate(
  cabang: RetailBranchName,
  revenues: BranchRevenueRecord[],
  maxDays: number = 14
): RankedDateRevenue[] {
  const dailyMap = new Map<string, number>();
  for (const item of revenues) {
    if (item.cabang !== cabang || !item.tanggal) continue;
    dailyMap.set(
      item.tanggal,
      (dailyMap.get(item.tanggal) ?? 0) + Math.max(0, Number(item.omset) || 0)
    );
  }

  const sorted = Array.from(dailyMap.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return b[0].localeCompare(a[0]);
    })
    .slice(0, maxDays);

  return sorted.map(([tanggal, omset], idx) => {
    const dayName = getIndonesianDayName(tanggal);
    const shortDate = formatDateId(tanggal).replace(/\s+\d{4}$/, '');
    return {
      rank: idx + 1,
      tanggal,
      dayName,
      label: `#${idx + 1} · ${dayName}, ${shortDate}`,
      omset,
    };
  });
}

export interface RankedWeekdayRevenue {
  rank: number;
  dayName: string;
  label: string;
  averageOmset: number;
  totalOmset: number;
  dayCount: number;
}

export function calculateRankedDaysByWeekday(
  cabang: RetailBranchName,
  revenues: BranchRevenueRecord[]
): RankedWeekdayRevenue[] {
  const dailyMap = new Map<string, number>();
  for (const item of revenues) {
    if (item.cabang !== cabang || !item.tanggal) continue;
    dailyMap.set(
      item.tanggal,
      (dailyMap.get(item.tanggal) ?? 0) + Math.max(0, Number(item.omset) || 0)
    );
  }

  const weekdayAgg = new Map<string, { totalOmset: number; dayCount: number }>();
  for (const [tanggal, omset] of dailyMap.entries()) {
    const dayName = getIndonesianDayName(tanggal);
    if (dayName === '-') continue;
    const prev = weekdayAgg.get(dayName) ?? { totalOmset: 0, dayCount: 0 };
    weekdayAgg.set(dayName, {
      totalOmset: prev.totalOmset + omset,
      dayCount: prev.dayCount + 1,
    });
  }

  const sorted = Array.from(weekdayAgg.entries())
    .map(([dayName, stats]) => ({
      dayName,
      averageOmset: Math.round(stats.totalOmset / stats.dayCount),
      totalOmset: stats.totalOmset,
      dayCount: stats.dayCount,
    }))
    .sort((a, b) => {
      if (b.averageOmset !== a.averageOmset) return b.averageOmset - a.averageOmset;
      return b.totalOmset - a.totalOmset;
    });

  return sorted.map((item, idx) => ({
    rank: idx + 1,
    dayName: item.dayName,
    label: `#${idx + 1} · ${item.dayName} (${item.dayCount} hr)`,
    averageOmset: item.averageOmset,
    totalOmset: item.totalOmset,
    dayCount: item.dayCount,
  }));
}

export interface AttendanceFilterOptions {
  startDate?: string;
  endDate?: string;
  monthFilter?: string;
  statusFilter?: 'all' | AttendanceStatus;
  branchFilter?: 'all' | BranchName;
  searchQuery?: string;
}

export function normalizeDateRangeBounds(
  startDate?: string,
  endDate?: string
): { minDate: string; maxDate: string } {
  const start = (startDate ?? '').trim();
  const end = (endDate ?? '').trim();
  if (start && end && start > end) {
    return { minDate: end, maxDate: start };
  }
  return { minDate: start, maxDate: end };
}

export function filterAttendanceRecords(
  records: AttendanceRecord[],
  employees: Employee[],
  options: AttendanceFilterOptions = {}
): AttendanceRecord[] {
  const {
    startDate = '',
    endDate = '',
    monthFilter = 'all',
    statusFilter = 'all',
    branchFilter = 'all',
    searchQuery = '',
  } = options;

  const { minDate, maxDate } = normalizeDateRangeBounds(startDate, endDate);
  const q = searchQuery.trim().toLowerCase();

  const empById = new Map<string, Employee>();
  const empByName = new Map<string, Employee>();
  for (const emp of employees) {
    empById.set(emp.id, emp);
    empByName.set(emp.nama.trim().toLowerCase(), emp);
  }

  return [...records]
    .filter((rec) => {
      if (minDate && rec.tanggal < minDate) {
        return false;
      }
      if (maxDate && rec.tanggal > maxDate) {
        return false;
      }
      if (monthFilter !== 'all' && getMonthKeyFromDateStr(rec.tanggal) !== monthFilter) {
        return false;
      }
      if (statusFilter !== 'all' && rec.status !== statusFilter) {
        return false;
      }
      const matchedEmp =
        (rec.employeeId ? empById.get(rec.employeeId) : undefined) ??
        empByName.get(rec.nama.trim().toLowerCase());
      if (branchFilter !== 'all' && matchedEmp?.cabang !== branchFilter) {
        return false;
      }
      if (q && !rec.nama.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateDiff = b.tanggal.localeCompare(a.tanggal);
      if (dateDiff !== 0) return dateDiff;
      return a.nama.localeCompare(b.nama, 'id');
    });
}

export interface EmployeeAttendanceAccumulation {
  key: string;
  employeeId?: string;
  nama: string;
  cabang: BranchName | '-';
  totalRecords: number;
  onTimeCount: number;
  lateCount: number;
  totalLateMinutes: number;
  averageLateMinutes: number;
  lastAttendanceDate: string;
}

export function summarizeEmployeeAttendanceAccumulation(
  records: AttendanceRecord[],
  employees: Employee[]
): EmployeeAttendanceAccumulation[] {
  const empById = new Map<string, Employee>();
  const empByName = new Map<string, Employee>();
  for (const emp of employees) {
    empById.set(emp.id, emp);
    empByName.set(emp.nama.trim().toLowerCase(), emp);
  }

  const grouped = new Map<string, EmployeeAttendanceAccumulation>();

  for (const rec of records) {
    const matchedEmp =
      (rec.employeeId ? empById.get(rec.employeeId) : undefined) ??
      empByName.get(rec.nama.trim().toLowerCase());

    const key = matchedEmp?.id ?? `name:${rec.nama.trim().toLowerCase()}`;
    const existing = grouped.get(key);
    const isLate = rec.status === 'Telat';
    const lateMinutes = isLate ? Math.max(0, Number(rec.telatMenit) || 0) : 0;

    if (!existing) {
      grouped.set(key, {
        key,
        employeeId: matchedEmp?.id ?? rec.employeeId,
        nama: matchedEmp?.nama ?? rec.nama,
        cabang: matchedEmp?.cabang ?? '-',
        totalRecords: 1,
        onTimeCount: isLate ? 0 : 1,
        lateCount: isLate ? 1 : 0,
        totalLateMinutes: lateMinutes,
        averageLateMinutes: lateMinutes,
        lastAttendanceDate: rec.tanggal,
      });
    } else {
      existing.totalRecords += 1;
      if (isLate) {
        existing.lateCount += 1;
        existing.totalLateMinutes += lateMinutes;
      } else {
        existing.onTimeCount += 1;
      }
      if (rec.tanggal > existing.lastAttendanceDate) {
        existing.lastAttendanceDate = rec.tanggal;
      }
    }
  }

  return Array.from(grouped.values())
    .map((item) => ({
      ...item,
      averageLateMinutes:
        item.lateCount > 0 ? Math.round(item.totalLateMinutes / item.lateCount) : 0,
    }))
    .sort((a, b) => {
      if (b.totalLateMinutes !== a.totalLateMinutes) {
        return b.totalLateMinutes - a.totalLateMinutes;
      }
      if (b.lateCount !== a.lateCount) {
        return b.lateCount - a.lateCount;
      }
      return a.nama.localeCompare(b.nama, 'id');
    });
}

export function formatLateDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0 menit';
  if (safe < 60) return `${safe} menit`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins > 0 ? `${hours} jam ${mins} mnt (${safe} mnt)` : `${hours} jam (${safe} mnt)`;
}

const INDONESIAN_MONTH_MAP: Record<string, string> = {
  januari: '01',
  jan: '01',
  februari: '02',
  feb: '02',
  maret: '03',
  mar: '03',
  april: '04',
  apr: '04',
  mei: '05',
  may: '05',
  juni: '06',
  jun: '06',
  juli: '07',
  jul: '07',
  agustus: '08',
  agu: '08',
  agt: '08',
  aug: '08',
  september: '09',
  sep: '09',
  oktober: '10',
  okt: '10',
  oct: '10',
  november: '11',
  nov: '11',
  desember: '12',
  des: '12',
  dec: '12',
};

export function parseIndonesianDateText(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' || raw instanceof Date) {
    return normalizeExcelDate(raw);
  }
  const str = String(raw).trim();
  if (!str) return '';

  const basic = normalizeExcelDate(str);
  if (/^\d{4}-\d{2}-\d{2}$/.test(basic)) {
    return basic;
  }

  // Matches e.g. "Selasa, 03 November 2026" or "03 November 2026"
  const idMatch = str.match(/(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/);
  if (idMatch) {
    const day = String(Number(idMatch[1])).padStart(2, '0');
    const monthCode = INDONESIAN_MONTH_MAP[idMatch[2].toLowerCase()];
    const year = idMatch[3];
    if (monthCode) {
      return `${year}-${monthCode}-${day}`;
    }
  }
  return '';
}

export function formatIndonesianLongDate(dateStr: string): string {
  if (!dateStr) return '-';
  const dayName = getIndonesianDayName(dateStr);
  const formatted = formatDateId(dateStr);
  return dayName !== '-' ? `${dayName}, ${formatted}` : formatted;
}

export function normalizeApplicantStage(raw: unknown): ApplicantStage {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('offline')) return 'Interview Offline';
  if (s.includes('online')) return 'Interview Online';
  if (s.includes('interview')) return 'Interview Offline';
  return 'Screening CV';
}

export function normalizeApplicantDecision(raw: unknown): ApplicantDecision {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'deal') return 'Deal';
  if (s.includes('not deal') || s === 'notdeal' || s === 'tidak lolos') return 'Not Deal';
  return 'Proses Seleksi';
}

export function normalizeApplicantStatus(
  raw: unknown,
  decision: ApplicantDecision = 'Proses Seleksi'
): ApplicantEmploymentStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'aktif') return 'Aktif';
  if (s.includes('keluar') || s.includes('resign')) return 'Sudah Keluar';
  if (s.includes('tidak sesuai') || s.includes('kriteria')) return 'Tidak Sesuai Kriteria';
  if (decision === 'Not Deal') return 'Tidak Sesuai Kriteria';
  return 'Menunggu';
}

export function normalizeApplicantBranch(raw: unknown): BranchName {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('berkah')) return 'Berkah Mart';
  if (s.includes('konveksi') || s.includes('konevksi')) return 'Konveksi';
  return 'Aa Mart';
}

export function isInterviewStage(stage: ApplicantStage): boolean {
  return stage === 'Interview Online' || stage === 'Interview Offline';
}

export function buildApplicantsFromRows(
  rows: Array<Record<string, unknown>>,
  idPrefix: string = 'PEL'
): { records: ApplicantRecord[]; skippedCount: number } {
  const records: ApplicantRecord[] = [];
  let skippedCount = 0;

  rows.forEach((rawRow, idx) => {
    const norm: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawRow)) {
      const cleanedKey = key
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      norm[cleanedKey] = value;
    }

    const namaPelamar = String(
      norm['nama_pelamar'] ?? norm['nama'] ?? norm['pelamar'] ?? ''
    ).trim();

    if (!namaPelamar || namaPelamar === '#REF!') {
      skippedCount += 1;
      return;
    }

    const tanggalRaw =
      norm['tanggal_hari'] ?? norm['tanggal'] ?? norm['date'] ?? '';
    const tanggal =
      parseIndonesianDateText(tanggalRaw) || new Date().toISOString().slice(0, 10);
    const noTelp = String(norm['no_telp'] ?? norm['telp'] ?? norm['no_hp'] ?? '').trim();
    const melamarVia = String(norm['melamar_via'] ?? norm['sumber'] ?? 'Lainnya').trim() || 'Lainnya';
    const alamat = String(norm['alamat'] ?? '').trim() || '-';
    const posisiDilamar =
      String(norm['posisi_yang_dilamar'] ?? norm['posisi_dilamar'] ?? norm['posisi'] ?? '').trim() ||
      'Staff';
    const kebutuhan = normalizeApplicantBranch(norm['kebutuhan'] ?? norm['kebutuhan_cabang'] ?? norm['cabang']);
    const tahapSeleksi = normalizeApplicantStage(norm['tahap_seleksi']);
    const hasilSeleksi = normalizeApplicantDecision(
      norm['deal_not_deal'] ?? norm['hasil_seleksi'] ?? norm['keputusan']
    );
    const alasanCatatan = String(norm['alasan_catatan'] ?? norm['catatan'] ?? '').trim();
    const statusKaryawan = normalizeApplicantStatus(
      norm['status_karyawan'] ?? norm['status'],
      hasilSeleksi
    );

    records.push({
      id: `${idPrefix}-${Date.now()}-${idx + 1}`,
      tanggal,
      namaPelamar,
      noTelp,
      melamarVia,
      alamat,
      posisiDilamar,
      kebutuhan,
      tahapSeleksi,
      hasilSeleksi,
      alasanCatatan,
      statusKaryawan,
    });
  });

  return { records, skippedCount };
}

export interface ApplicantFilterOptions {
  startDate?: string;
  endDate?: string;
  branchFilter?: 'all' | BranchName;
  stageFilter?: 'all' | ApplicantStage | 'Interviewed';
  decisionFilter?: 'all' | ApplicantDecision;
  statusFilter?: 'all' | ApplicantEmploymentStatus;
  searchQuery?: string;
}

export function filterApplicants(
  applicants: ApplicantRecord[],
  options: ApplicantFilterOptions = {}
): ApplicantRecord[] {
  const {
    startDate = '',
    endDate = '',
    branchFilter = 'all',
    stageFilter = 'all',
    decisionFilter = 'all',
    statusFilter = 'all',
    searchQuery = '',
  } = options;

  const { minDate, maxDate } = normalizeDateRangeBounds(startDate, endDate);
  const q = searchQuery.trim().toLowerCase();

  return [...applicants]
    .filter((item) => {
      if (minDate && item.tanggal < minDate) return false;
      if (maxDate && item.tanggal > maxDate) return false;
      if (branchFilter !== 'all' && item.kebutuhan !== branchFilter) return false;
      if (stageFilter === 'Interviewed' && !isInterviewStage(item.tahapSeleksi)) return false;
      if (
        stageFilter !== 'all' &&
        stageFilter !== 'Interviewed' &&
        item.tahapSeleksi !== stageFilter
      ) {
        return false;
      }
      if (decisionFilter !== 'all' && item.hasilSeleksi !== decisionFilter) return false;
      if (statusFilter !== 'all' && item.statusKaryawan !== statusFilter) return false;
      if (
        q &&
        !item.namaPelamar.toLowerCase().includes(q) &&
        !item.posisiDilamar.toLowerCase().includes(q) &&
        !item.melamarVia.toLowerCase().includes(q) &&
        !item.alasanCatatan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateDiff = b.tanggal.localeCompare(a.tanggal);
      if (dateDiff !== 0) return dateDiff;
      return a.namaPelamar.localeCompare(b.namaPelamar, 'id');
    });
}

export interface RecruitmentSummary {
  totalPelamar: number;
  totalInterview: number;
  interviewOnline: number;
  interviewOffline: number;
  screeningCv: number;
  totalDeal: number;
  totalNotDeal: number;
  totalProses: number;
  totalAktif: number;
  totalSudahKeluar: number;
  interviewRate: number;
  interviewToDealRate: number;
  retentionRate: number;
  byBranch: Array<{
    cabang: BranchName;
    totalPelamar: number;
    totalInterview: number;
    totalDeal: number;
    totalAktif: number;
    totalSudahKeluar: number;
  }>;
  byChannel: Array<{
    channel: string;
    totalPelamar: number;
    totalInterview: number;
    totalDeal: number;
    totalAktif: number;
  }>;
}

export function summarizeRecruitmentStats(
  applicants: ApplicantRecord[]
): RecruitmentSummary {
  const totalPelamar = applicants.length;
  let interviewOnline = 0;
  let interviewOffline = 0;
  let screeningCv = 0;
  let totalDeal = 0;
  let totalNotDeal = 0;
  let totalProses = 0;
  let totalAktif = 0;
  let totalSudahKeluar = 0;

  const branchMap = new Map<
    BranchName,
    {
      totalPelamar: number;
      totalInterview: number;
      totalDeal: number;
      totalAktif: number;
      totalSudahKeluar: number;
    }
  >();
  BRANCH_NAMES.forEach((b) =>
    branchMap.set(b, {
      totalPelamar: 0,
      totalInterview: 0,
      totalDeal: 0,
      totalAktif: 0,
      totalSudahKeluar: 0,
    })
  );

  const channelMap = new Map<
    string,
    {
      totalPelamar: number;
      totalInterview: number;
      totalDeal: number;
      totalAktif: number;
    }
  >();

  for (const a of applicants) {
    const interviewed = isInterviewStage(a.tahapSeleksi);
    if (a.tahapSeleksi === 'Interview Online') interviewOnline += 1;
    else if (a.tahapSeleksi === 'Interview Offline') interviewOffline += 1;
    else screeningCv += 1;

    if (a.hasilSeleksi === 'Deal') totalDeal += 1;
    else if (a.hasilSeleksi === 'Not Deal') totalNotDeal += 1;
    else totalProses += 1;

    if (a.statusKaryawan === 'Aktif') totalAktif += 1;
    else if (a.statusKaryawan === 'Sudah Keluar') totalSudahKeluar += 1;

    const bStats = branchMap.get(a.kebutuhan)!;
    bStats.totalPelamar += 1;
    if (interviewed) bStats.totalInterview += 1;
    if (a.hasilSeleksi === 'Deal') bStats.totalDeal += 1;
    if (a.statusKaryawan === 'Aktif') bStats.totalAktif += 1;
    if (a.statusKaryawan === 'Sudah Keluar') bStats.totalSudahKeluar += 1;

    const channelKey = (a.melamarVia || 'Lainnya').trim().toUpperCase();
    const cStats = channelMap.get(channelKey) ?? {
      totalPelamar: 0,
      totalInterview: 0,
      totalDeal: 0,
      totalAktif: 0,
    };
    cStats.totalPelamar += 1;
    if (interviewed) cStats.totalInterview += 1;
    if (a.hasilSeleksi === 'Deal') cStats.totalDeal += 1;
    if (a.statusKaryawan === 'Aktif') cStats.totalAktif += 1;
    channelMap.set(channelKey, cStats);
  }

  const totalInterview = interviewOnline + interviewOffline;
  const interviewRate =
    totalPelamar > 0 ? Math.round((totalInterview / totalPelamar) * 1000) / 10 : 0;
  const interviewToDealRate =
    totalInterview > 0 ? Math.round((totalDeal / totalInterview) * 1000) / 10 : 0;
  const onboardedDenominator = totalAktif + totalSudahKeluar;
  const retentionRate =
    onboardedDenominator > 0
      ? Math.round((totalAktif / onboardedDenominator) * 1000) / 10
      : 0;

  return {
    totalPelamar,
    totalInterview,
    interviewOnline,
    interviewOffline,
    screeningCv,
    totalDeal,
    totalNotDeal,
    totalProses,
    totalAktif,
    totalSudahKeluar,
    interviewRate,
    interviewToDealRate,
    retentionRate,
    byBranch: BRANCH_NAMES.map((cabang) => ({
      cabang,
      ...branchMap.get(cabang)!,
    })),
    byChannel: Array.from(channelMap.entries())
      .map(([channel, stats]) => ({ channel, ...stats }))
      .sort((a, b) => b.totalPelamar - a.totalPelamar),
  };
}

export function normalizePayrollCategory(raw: unknown): PayrollSlipCategory {
  const s = String(raw ?? '').trim().toLowerCase();
  for (const cat of PAYROLL_CATEGORIES) {
    if (s === cat.toLowerCase()) return cat;
  }
  if (s.includes('produksi')) return 'Slip Gaji Produksi';
  if (s.includes('packing')) return 'Slip Gaji Packing';
  if (s.includes('marketing')) return 'Slip Gaji Admin Marketing';
  if (s.includes('sosmed')) return 'Slip Gaji Admin Sosmed';
  return 'Slip Gaji Grosir';
}

export function normalizePayrollDivision(raw: unknown): PayrollDivision {
  const s = String(raw ?? '').trim().toLowerCase();
  for (const div of PAYROLL_DIVISIONS) {
    if (s === div.toLowerCase()) return div;
  }
  if (s.includes('berkah')) return 'Berkah Mart';
  if (s.includes('konveksi') || s.includes('produksi')) return 'Konveksi';
  if (s.includes('marketing') || s.includes('sosmed')) return 'Marketing & Sosmed';
  if (s.includes('packing')) return 'Packing';
  return 'Aa Mart';
}

export function formatPayrollPeriodLabel(periode: string): string {
  const trimmed = (periode || '').trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (!match) return trimmed || '-';
  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return trimmed;
  return `${monthNames[monthIdx]} ${match[1]}`;
}

export function isRetailGrosirSlip(
  slip: Pick<PayrollSlipRecord, 'kategoriSlip' | 'divisi'>
): boolean {
  return (
    slip.kategoriSlip === 'Slip Gaji Grosir' ||
    slip.divisi === 'Aa Mart' ||
    slip.divisi === 'Berkah Mart'
  );
}

export function formatRupiahAmountOnly(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.round(Number(amount) || 0));
}

export function formatCountComma(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(Number(amount) || 0));
}

export function getAchievementOmzetTierLabel(achievementPersen: number): string {
  if (achievementPersen >= 110) return '10%>Omzet';
  if (achievementPersen >= 100) return '> Omzet';
  if (achievementPersen > 0) return '< Omzet';
  return '';
}

export function getPesananTierLabel(pesananPersen: number): string {
  if (pesananPersen >= 100) return '100%+';
  if (pesananPersen >= 75) return '75-99%';
  if (pesananPersen >= 50) return '50-74%';
  if (pesananPersen > 0) return '< 50%';
  return '';
}

export function getMasaKerjaTierLabel(label: string, nominal: number): string {
  const cleaned = (label || '').trim().toLowerCase();
  if (nominal <= 0 || !cleaned) return '';

  const yearMatch = cleaned.match(/(\d+)\s*tahun/);
  const monthMatch = cleaned.match(/(\d+)\s*bulan/);
  const totalMonths =
    (yearMatch ? Number(yearMatch[1]) * 12 : 0) +
    (monthMatch ? Number(monthMatch[1]) : 0);

  if (totalMonths >= 12) return '1 - 2 Tahun';
  if (totalMonths >= 6) return '6-1 Tahun';
  if (totalMonths >= 3) return '3 - 6 Bulan';
  return '';
}

export function resolveGrosirDailyFullLabel(
  slip: Pick<
    PayrollSlipRecord,
    'divisi' | 'achievementHarianFullLabel' | 'tunjanganMasaKerjaLabel' | 'tunjanganMasaKerjaNominal'
  >
): string {
  if (slip.divisi === 'Berkah Mart') {
    return slip.achievementHarianFullLabel || '';
  }
  if (
    slip.tunjanganMasaKerjaNominal <= 0 &&
    /1\s*bulan/i.test(slip.tunjanganMasaKerjaLabel || '')
  ) {
    return '1 BULAN';
  }
  return '';
}

export const DEFAULT_PAYROLL_BONUS_PRESETS = [
  'BONUS KERAJINAN',
  'BONUS KEBERSIHAN',
  'INSENTIF STOCK OPNAME',
] as const;

export function sanitizeCustomPayrollBonuses(
  items?: CustomPayrollBonusItem[]
): CustomPayrollBonusItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item, idx) => ({
      id: String(item?.id ?? `BNS-${idx + 1}`).trim() || `BNS-${idx + 1}`,
      nama: String(item?.nama ?? '').trim(),
      keterangan: String(item?.keterangan ?? '').trim() || undefined,
      nominal: Math.max(0, Math.round(Number(item?.nominal) || 0)),
    }))
    .filter((item) => item.nama.length > 0 || item.nominal > 0);
}

export function parseCustomPayrollBonuses(raw: unknown): CustomPayrollBonusItem[] {
  if (Array.isArray(raw)) {
    return sanitizeCustomPayrollBonuses(raw as CustomPayrollBonusItem[]);
  }
  const str = String(raw ?? '').trim();
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed)
      ? sanitizeCustomPayrollBonuses(parsed as CustomPayrollBonusItem[])
      : [];
  } catch {
    return [];
  }
}

export function normalizePayrollBonusPresets(
  raw: unknown,
  fallbackToDefault: boolean = false
): string[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = raw.split(',').map((s) => s.trim());
    }
  } else if (fallbackToDefault) {
    return [...DEFAULT_PAYROLL_BONUS_PRESETS];
  }

  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of list) {
    const cleaned = String(item ?? '').trim().toUpperCase();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    normalized.push(cleaned);
  }
  return normalized;
}

export interface PayrollBreakdownTotals {
  subtotalUtama: number;
  subtotalInsentif: number;
  subtotalBonus: number;
  totalInsentifDanBonus: number;
  totalPotongan: number;
  totalDiterima: number;
}

export function calculatePayrollBreakdown(
  slip: Pick<
    PayrollSlipRecord,
    | 'gajiPokokProrate'
    | 'trainingNominal'
    | 'trainingIncludedInTotal'
    | 'offInNominal'
    | 'offInIncludedInTotal'
    | 'lemburNominal'
    | 'insentifLeader'
    | 'insentifKehadiran'
    | 'tunjanganKasir'
    | 'bonusAchievementTarget'
    | 'bonusPesanan'
    | 'bonusWhatsapp'
    | 'bonusPerforma'
    | 'tunjanganMasaKerjaNominal'
    | 'bonusAdminNominal'
    | 'bonusKinerjaLain'
    | 'customBonuses'
    | 'potonganKasbon'
    | 'potonganLainNominal'
  >
): PayrollBreakdownTotals {
  const gp = Math.round(Number(slip.gajiPokokProrate) || 0);
  const trainingPart = slip.trainingIncludedInTotal
    ? Math.round(Number(slip.trainingNominal) || 0)
    : 0;
  const offInPart = slip.offInIncludedInTotal
    ? Math.round(Number(slip.offInNominal) || 0)
    : 0;
  const lembur = Math.round(Number(slip.lemburNominal) || 0);

  const subtotalUtama = gp + trainingPart + offInPart + lembur;

  const subtotalInsentif =
    Math.round(Number(slip.insentifLeader) || 0) +
    Math.round(Number(slip.insentifKehadiran) || 0) +
    Math.round(Number(slip.tunjanganKasir) || 0);

  const customBonusTotal = (slip.customBonuses ?? []).reduce(
    (sum, item) => sum + Math.max(0, Math.round(Number(item?.nominal) || 0)),
    0
  );

  const subtotalBonus =
    Math.round(Number(slip.bonusAchievementTarget) || 0) +
    Math.round(Number(slip.bonusPesanan) || 0) +
    Math.round(Number(slip.bonusWhatsapp) || 0) +
    Math.round(Number(slip.bonusPerforma) || 0) +
    Math.round(Number(slip.tunjanganMasaKerjaNominal) || 0) +
    Math.round(Number(slip.bonusAdminNominal) || 0) +
    Math.round(Number(slip.bonusKinerjaLain) || 0) +
    customBonusTotal;

  const totalInsentifDanBonus = subtotalInsentif + subtotalBonus;
  const totalPotongan =
    Math.round(Number(slip.potonganKasbon) || 0) +
    Math.round(Number(slip.potonganLainNominal) || 0);

  const totalDiterima = subtotalUtama + totalInsentifDanBonus - totalPotongan;

  return {
    subtotalUtama,
    subtotalInsentif,
    subtotalBonus,
    totalInsentifDanBonus,
    totalPotongan,
    totalDiterima,
  };
}

export interface PayrollFilterOptions {
  periodeFilter?: 'all' | string;
  divisiFilter?: 'all' | PayrollDivision;
  kategoriFilter?: 'all' | PayrollSlipCategory;
  searchQuery?: string;
}

export function filterPayrollSlips(
  slips: PayrollSlipRecord[],
  options: PayrollFilterOptions = {}
): PayrollSlipRecord[] {
  const {
    periodeFilter = 'all',
    divisiFilter = 'all',
    kategoriFilter = 'all',
    searchQuery = '',
  } = options;
  const q = searchQuery.trim().toLowerCase();

  return [...slips]
    .filter((s) => {
      if (periodeFilter !== 'all' && s.periode !== periodeFilter) return false;
      if (divisiFilter !== 'all' && s.divisi !== divisiFilter) return false;
      if (kategoriFilter !== 'all' && s.kategoriSlip !== kategoriFilter) return false;
      if (
        q &&
        !s.namaKaryawan.toLowerCase().includes(q) &&
        !s.posisi.toLowerCase().includes(q) &&
        !s.divisi.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const pDiff = b.periode.localeCompare(a.periode);
      if (pDiff !== 0) return pDiff;
      const dDiff = b.totalDiterima - a.totalDiterima;
      if (dDiff !== 0) return dDiff;
      return a.namaKaryawan.localeCompare(b.namaKaryawan, 'id');
    });
}

export interface PayrollDivisionSummary {
  divisi: PayrollDivision;
  slipCount: number;
  totalGaji: number;
  totalLembur: number;
  totalBonus: number;
  totalPotongan: number;
}

export interface PayrollStatsSummary {
  totalSlips: number;
  totalDisbursed: number;
  totalGajiPokok: number;
  totalLembur: number;
  totalInsentifDanBonus: number;
  totalPotongan: number;
  totalSisaKasbon: number;
  averageGaji: number;
  byDivision: PayrollDivisionSummary[];
}

export function summarizePayrollStats(
  slips: PayrollSlipRecord[]
): PayrollStatsSummary {
  const divisionMap = new Map<PayrollDivision, PayrollDivisionSummary>();
  PAYROLL_DIVISIONS.forEach((div) =>
    divisionMap.set(div, {
      divisi: div,
      slipCount: 0,
      totalGaji: 0,
      totalLembur: 0,
      totalBonus: 0,
      totalPotongan: 0,
    })
  );

  let totalDisbursed = 0;
  let totalGajiPokok = 0;
  let totalLembur = 0;
  let totalInsentifDanBonus = 0;
  let totalPotongan = 0;
  let totalSisaKasbon = 0;

  for (const s of slips) {
    const bd = calculatePayrollBreakdown(s);
    const total = Number(s.totalDiterima) || bd.totalDiterima;

    totalDisbursed += total;
    totalGajiPokok += Math.round(Number(s.gajiPokokProrate) || 0);
    totalLembur += Math.round(Number(s.lemburNominal) || 0);
    totalInsentifDanBonus += bd.totalInsentifDanBonus;
    totalPotongan += bd.totalPotongan;
    totalSisaKasbon += Math.round(Number(s.sisaKasbon) || 0);

    const divEntry = divisionMap.get(s.divisi);
    if (divEntry) {
      divEntry.slipCount += 1;
      divEntry.totalGaji += total;
      divEntry.totalLembur += Math.round(Number(s.lemburNominal) || 0);
      divEntry.totalBonus += bd.totalInsentifDanBonus;
      divEntry.totalPotongan += bd.totalPotongan;
    }
  }

  const totalSlips = slips.length;
  return {
    totalSlips,
    totalDisbursed,
    totalGajiPokok,
    totalLembur,
    totalInsentifDanBonus,
    totalPotongan,
    totalSisaKasbon,
    averageGaji: totalSlips > 0 ? Math.round(totalDisbursed / totalSlips) : 0,
    byDivision: PAYROLL_DIVISIONS.map((div) => divisionMap.get(div)!),
  };
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = String(raw ?? '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildPayrollPdfFilename(
  slip: Pick<PayrollSlipRecord, 'namaKaryawan' | 'periode'>
): string {
  const cleanName = (slip.namaKaryawan || 'KARYAWAN')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const cleanPeriod = (slip.periode || 'PERIODE')
    .trim()
    .replace(/[^0-9A-Za-z-]+/g, '_');
  return `Slip_Gaji_${cleanName || 'KARYAWAN'}_${cleanPeriod || 'PERIODE'}.pdf`;
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function normalizePersonNameKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ');
}

function findBestNameMatch<T>(
  targetName: string,
  items: T[],
  getName: (item: T) => string
): T | undefined {
  const target = normalizePersonNameKey(targetName);
  if (!target) return undefined;

  const exact = items.find((item) => normalizePersonNameKey(getName(item)) === target);
  if (exact) return exact;

  // Fallback: match when one full name contains the other (minimum 4 chars to avoid false positives)
  return items.find((item) => {
    const candidate = normalizePersonNameKey(getName(item));
    if (candidate.length < 4 || target.length < 4) return false;
    return candidate.includes(target) || target.includes(candidate);
  });
}

export interface ResolvedSlipContact {
  email: string;
  noTelp: string;
  emailSource: 'slip' | 'karyawan' | 'none';
  waSource: 'slip' | 'karyawan' | 'pelamar' | 'none';
}

export function resolveSlipContact(
  slip: Pick<PayrollSlipRecord, 'namaKaryawan' | 'emailPenerima' | 'noWaPenerima'>,
  employees: Employee[],
  applicants: ApplicantRecord[] = []
): ResolvedSlipContact {
  const matchedEmp = findBestNameMatch(slip.namaKaryawan, employees, (e) => e.nama);
  const matchedApp = findBestNameMatch(slip.namaKaryawan, applicants, (a) => a.namaPelamar);

  const slipEmail = (slip.emailPenerima ?? '').trim();
  const empEmail =
    matchedEmp?.email && matchedEmp.email !== '-' ? matchedEmp.email.trim() : '';

  const email = slipEmail || empEmail;
  const emailSource: ResolvedSlipContact['emailSource'] = slipEmail
    ? 'slip'
    : empEmail
      ? 'karyawan'
      : 'none';

  const slipWa = (slip.noWaPenerima ?? '').trim();
  const empWa = (matchedEmp?.noTelp ?? '').trim();
  const appWa = (matchedApp?.noTelp ?? '').trim();

  const noTelp = slipWa || empWa || appWa;
  const waSource: ResolvedSlipContact['waSource'] = slipWa
    ? 'slip'
    : empWa
      ? 'karyawan'
      : appWa
        ? 'pelamar'
        : 'none';

  return {
    email,
    noTelp,
    emailSource,
    waSource,
  };
}

export const DEFAULT_WA_PAYROLL_TEMPLATE = [
  'Halo *{{nama}}*,',
  'Berikut rincian *{{kategori_slip}}* periode *{{periode}}* ({{divisi}}):',
  '',
  '{{rincian_komponen}}',
  '',
  '*TOTAL DITERIMA: {{total_diterima}}*',
  '',
  'File PDF resmi ({{nama_file_pdf}}) terlampir bersama pesan ini. Terima kasih atas kerja kerasnya.',
].join('\n');

export interface PayrollWaTemplatePreset {
  id: string;
  label: string;
  description: string;
  template: string;
}

export const PAYROLL_WA_TEMPLATE_PRESETS: PayrollWaTemplatePreset[] = [
  {
    id: 'lengkap-pdf',
    label: 'Rekap Lengkap + PDF',
    description: 'Menampilkan seluruh komponen gaji, bonus, potongan, total & info lampiran PDF.',
    template: DEFAULT_WA_PAYROLL_TEMPLATE,
  },
  {
    id: 'ringkas-cepat',
    label: 'Rekap Ringkas Cepat',
    description: 'Format padat satu layar untuk kirim cepat nominal pokok, lembur, bonus & total.',
    template: [
      'Halo *{{nama}}* ({{divisi}} · {{posisi}}),',
      'Berikut rekap gaji periode *{{periode}}*:',
      '• Gaji Pokok ({{hari_masuk}}): {{gaji_pokok}}',
      '• Lembur: {{lembur}}',
      '• Insentif & Bonus: {{insentif_bonus}}',
      '• Potongan / Kasbon: {{potongan}}',
      '',
      '*TOTAL DITERIMA: {{total_diterima}}*',
      '',
      'Jika ada pertanyaan mengenai rincian gaji silakan hubungi HRD. Terima kasih.',
    ].join('\n'),
  },
  {
    id: 'nominal-apresiasi',
    label: 'Nominal Bersih + Apresiasi',
    description: 'Pesan singkat & hangat berfokus pada total gaji bersih dan apresiasi kinerja.',
    template: [
      'Terima kasih atas dedikasinya, *{{nama}}*!',
      'Slip *{{kategori_slip}}* periode *{{periode}}* ({{divisi}}) sudah diterbitkan dengan total nominal diterima:',
      '',
      '*{{total_diterima}}*',
      '',
      'Lampiran resmi: {{nama_file_pdf}}',
      'Sukses selalu bersama tim HRQIA.',
    ].join('\n'),
  },
];

export const PAYROLL_WA_TEMPLATE_PLACEHOLDERS = [
  { token: '{{nama}}', label: 'Nama Karyawan' },
  { token: '{{periode}}', label: 'Periode Bulan' },
  { token: '{{posisi}}', label: 'Posisi' },
  { token: '{{divisi}}', label: 'Divisi / Cabang' },
  { token: '{{kategori_slip}}', label: 'Kategori Slip' },
  { token: '{{hari_masuk}}', label: 'Hari Masuk' },
  { token: '{{gaji_pokok}}', label: 'Gaji Pokok' },
  { token: '{{lembur}}', label: 'Nominal Lembur' },
  { token: '{{insentif_bonus}}', label: 'Insentif & Bonus' },
  { token: '{{potongan}}', label: 'Total Potongan' },
  { token: '{{sisa_kasbon}}', label: 'Sisa Kasbon' },
  { token: '{{rincian_komponen}}', label: 'Blok Rincian Lengkap' },
  { token: '{{total_diterima}}', label: 'Total Diterima' },
  { token: '{{catatan}}', label: 'Catatan Slip' },
  { token: '{{nama_file_pdf}}', label: 'Nama File PDF' },
] as const;

export function buildSlipComponentLines(slip: PayrollSlipRecord): string {
  const bd = calculatePayrollBreakdown(slip);
  const lines = [
    `• Posisi: ${slip.posisi}`,
    `• Gaji Pokok (${slip.hariMasuk}/${slip.hariStandar || 26} hari): ${formatRupiah(slip.gajiPokokProrate)}`,
  ];

  if (slip.trainingNominal > 0) {
    lines.push(`• Training (${slip.trainingHari} hari): ${formatRupiah(slip.trainingNominal)}`);
  }
  if (slip.offInNominal > 0) {
    lines.push(`• Off In (${slip.offInHari} hari): ${formatRupiah(slip.offInNominal)}`);
  }
  if (slip.lemburNominal > 0) {
    lines.push(`• Lembur (${slip.lemburJam} jam): ${formatRupiah(slip.lemburNominal)}`);
  }
  if (bd.totalInsentifDanBonus > 0) {
    lines.push(`• Total Insentif & Bonus: ${formatRupiah(bd.totalInsentifDanBonus)}`);
  }
  for (const bonus of sanitizeCustomPayrollBonuses(slip.customBonuses)) {
    if (bonus.nominal > 0) {
      const note = bonus.keterangan ? ` (${bonus.keterangan})` : '';
      lines.push(`  - ${bonus.nama}${note}: ${formatRupiah(bonus.nominal)}`);
    }
  }
  if (bd.totalPotongan > 0) {
    lines.push(`• Total Potongan / Kasbon: -${formatRupiah(bd.totalPotongan)}`);
  }
  if (slip.sisaKasbon > 0) {
    lines.push(`• Sisa Kasbon Berjalan: ${formatRupiah(slip.sisaKasbon)}`);
  }

  return lines.join('\n');
}

export function buildSlipWhatsAppMessage(
  slip: PayrollSlipRecord,
  customTemplate?: string
): string {
  const bd = calculatePayrollBreakdown(slip);
  const periodeLabel = formatPayrollPeriodLabel(slip.periode);
  const template =
    customTemplate && customTemplate.trim().length > 0
      ? customTemplate.replace(/\r\n/g, '\n')
      : DEFAULT_WA_PAYROLL_TEMPLATE;

  const replacements: Record<string, string> = {
    nama: slip.namaKaryawan,
    kategori_slip: slip.kategoriSlip,
    periode: periodeLabel,
    divisi: slip.divisi,
    posisi: slip.posisi,
    hari_masuk: `${slip.hariMasuk}/${slip.hariStandar || 26} hari`,
    gaji_pokok: formatRupiah(slip.gajiPokokProrate),
    lembur:
      slip.lemburNominal > 0
        ? `${formatRupiah(slip.lemburNominal)} (${slip.lemburJam} jam)`
        : 'Rp 0',
    insentif_bonus: formatRupiah(bd.totalInsentifDanBonus),
    potongan: bd.totalPotongan > 0 ? `-${formatRupiah(bd.totalPotongan)}` : 'Rp 0',
    sisa_kasbon: formatRupiah(slip.sisaKasbon),
    rincian_komponen: buildSlipComponentLines(slip),
    total_diterima: formatRupiah(slip.totalDiterima),
    catatan: (slip.catatan || '-').trim(),
    nama_file_pdf: buildPayrollPdfFilename(slip),
  };

  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    return key in replacements ? replacements[key] : match;
  });
}

export function buildSlipWhatsAppUrl(
  slip: PayrollSlipRecord,
  rawPhone: string,
  customTemplate?: string
): string | null {
  const waNumber = normalizeWhatsAppNumber(rawPhone);
  if (waNumber.length < 8) return null;
  const text = buildSlipWhatsAppMessage(slip, customTemplate);
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
}
