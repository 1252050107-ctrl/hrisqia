import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRANCH_NAMES,
  type BranchRevenueRecord,
  type Employee,
  type HrNote,
  type HrisDataset,
  type Transaction,
} from '../types/hris';
import {
  buildApplicantsFromRows,
  buildAttendanceFromRows,
  buildPayrollPdfFilename,
  buildSlipComponentLines,
  buildSlipWhatsAppMessage,
  buildSlipWhatsAppUrl,
  calculateBranchRevenueSummary,
  calculateDailyRevenueSeries,
  calculateEmployeePerformance,
  calculateMonthlyComparison,
  calculatePayrollBreakdown,
  calculatePettyCashSummary,
  calculateRankedDaysByDate,
  calculateRankedDaysByWeekday,
  DEFAULT_PAYROLL_BONUS_PRESETS,
  evaluateAttendance,
  extractSpreadsheetId,
  filterApplicants,
  filterAttendanceRecords,
  filterPayrollSlips,
  formatCountComma,
  formatLateDuration,
  formatRupiahAmountOnly,
  getAchievementOmzetTierLabel,
  getContractSummary,
  getEffectivenessBadge,
  getIndonesianDayName,
  getMasaKerjaTierLabel,
  getPesananTierLabel,
  isRetailBranch,
  isRetailGrosirSlip,
  isValidEmailAddress,
  normalizeAttendanceShift,
  normalizeDateRangeBounds,
  normalizeExcelDate,
  normalizeExcelTime,
  normalizePayrollBonusPresets,
  normalizeWhatsAppNumber,
  parseCustomPayrollBonuses,
  parseIndonesianDateText,
  parseTimeToMinutes,
  PAYROLL_WA_TEMPLATE_PLACEHOLDERS,
  PAYROLL_WA_TEMPLATE_PRESETS,
  resolveGrosirDailyFullLabel,
  resolveShiftStandardTime,
  resolveSlipContact,
  sanitizeCustomPayrollBonuses,
  summarizeBranches,
  summarizeEmployeeAttendanceAccumulation,
  summarizePayrollStats,
  summarizeRecruitmentStats,
} from './hrisLogic';
import { createInitialPayrollSlips } from '../data/payrollSeed';
import { generatePayrollSlipPdfBase64, generatePayrollSlipPdfBytes } from './payrollPdf';
import {
  buildPayrollEmailBody,
  buildPayrollEmailSubject,
  encodeMimeEmailWithPdfAttachment,
} from '../services/googleGmail';
import {
  computeDatasetFingerprint,
  parseDatasetFromSheetRows,
  serializeAllTabs,
  SHEET_TABS,
} from './sheetsMapper';

function makeEmployee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: 'EMP-001',
    nama: 'Budi Santoso',
    posisi: 'Operations',
    jabatan: 'Staff Gudang',
    jabatanShift: 'Staff Gudang · Operations',
    cabang: 'Konveksi',
    penempatan: 'Lini Produksi',
    email: 'budi@hrqia.co.id',
    tanggalLahir: '1994-05-10',
    tanggalBergabung: '2024-01-01',
    masaKontrakMulai: '2026-01-01',
    masaKontrakSelesai: '2027-01-01',
    statusAktif: 'Aktif',
    nilaiKinerja: 85,
    ...overrides,
  };
}

test('BRANCH_NAMES includes Konveksi, Aa Mart, and Berkah Mart', () => {
  assert.deepEqual([...BRANCH_NAMES], ['Konveksi', 'Aa Mart', 'Berkah Mart']);
  assert.equal(isRetailBranch('Konveksi'), false);
  assert.equal(isRetailBranch('Aa Mart'), true);
  assert.equal(isRetailBranch('Berkah Mart'), true);
});

test('parseTimeToMinutes handles standard and dot-separated times', () => {
  assert.equal(parseTimeToMinutes('08:00'), 480);
  assert.equal(parseTimeToMinutes('8:15'), 495);
  assert.equal(parseTimeToMinutes('09.30'), 570);
  assert.equal(parseTimeToMinutes('invalid'), null);
});

test('normalizeExcelDate & normalizeExcelTime parse serial numbers and strings', () => {
  assert.equal(normalizeExcelDate('2026-12-16'), '2026-12-16');
  assert.equal(normalizeExcelDate('16/12/2026'), '2026-12-16');
  assert.equal(normalizeExcelTime(1 / 3), '08:00');
  assert.equal(normalizeExcelTime('8:5'), '08:05');
});

test('evaluateAttendance detects Tepat Waktu vs Telat and calculates late minutes', () => {
  assert.deepEqual(evaluateAttendance('07:55', '08:00'), {
    status: 'Tepat Waktu',
    telatMenit: 0,
  });
  assert.deepEqual(evaluateAttendance('08:00', '08:00'), {
    status: 'Tepat Waktu',
    telatMenit: 0,
  });
  assert.deepEqual(evaluateAttendance('08:27', '08:00'), {
    status: 'Telat',
    telatMenit: 27,
  });
});

test('buildAttendanceFromRows evaluates against attendance standard time and skips malformed rows', () => {
  const employees: Employee[] = [makeEmployee()];
  const { records, skippedCount } = buildAttendanceFromRows(
    [
      { Nama: 'Budi Santoso', Tanggal: '2026-12-10', Jam_Masuk: '08:50', Jam_Pulang: '17:00' },
      { Nama: 'Budi Santoso', Tanggal: '2026-12-11', Jam_Masuk: '09:18', Jam_Pulang: '17:10' },
      { Nama: '', Tanggal: '2026-12-11', Jam_Masuk: '08:00', Jam_Pulang: '17:00' },
    ],
    employees,
    'ATT',
    '09:00'
  );

  assert.equal(skippedCount, 1);
  assert.equal(records.length, 2);
  assert.equal(records[0].status, 'Tepat Waktu');
  assert.equal(records[0].telatMenit, 0);
  assert.equal(records[1].status, 'Telat');
  assert.equal(records[1].telatMenit, 18);
});

test('calculatePettyCashSummary and monthly comparison compute totals accurately', () => {
  const txs: Transaction[] = [
    { id: '1', tanggal: '2026-11-10', jenis: 'Pemasukan', kategori: 'Top Up', nominal: 5000000, keterangan: 'Saldo awal' },
    { id: '2', tanggal: '2026-12-02', jenis: 'Pemasukan', kategori: 'Top Up', nominal: 3000000, keterangan: 'Tambah kas' },
    { id: '3', tanggal: '2026-12-05', jenis: 'Pengeluaran', kategori: 'ATK', nominal: 750000, keterangan: 'Kertas & Tinta' },
  ];

  const summary = calculatePettyCashSummary(txs, '2026-12');
  assert.equal(summary.totalPemasukan, 8000000);
  assert.equal(summary.totalPengeluaran, 750000);
  assert.equal(summary.saldo, 7250000);
  assert.equal(summary.pemasukanBulanIni, 3000000);
  assert.equal(summary.pengeluaranBulanIni, 750000);

  const monthly = calculateMonthlyComparison(txs, 6);
  assert.equal(monthly.length, 2);
  assert.equal(monthly[0].monthKey, '2026-11');
  assert.equal(monthly[1].pengeluaran, 750000);
});

test('calculateEmployeePerformance applies 40% discipline, 40% output, 20% attitude weights', () => {
  const emp = makeEmployee({
    id: 'EMP-002',
    nama: 'Siti Rahma',
    nilaiKinerja: 90,
  });

  const notes: HrNote[] = [
    { id: 'N1', employeeId: 'EMP-002', tanggal: '2026-12-03', jenis: 'Apresiasi', isiCatatan: 'Menyelesaikan rekrutmen cepat' },
  ];

  const attendance = [
    {
      id: 'A1',
      employeeId: 'EMP-002',
      nama: 'Siti Rahma',
      tanggal: '2026-12-01',
      jamMasuk: '07:55',
      jamPulang: '17:00',
      jamMasukStandar: '08:00',
      status: 'Tepat Waktu' as const,
      telatMenit: 0,
    },
  ];

  const result = calculateEmployeePerformance(emp, attendance, notes);
  assert.equal(result.disciplineScore, 100);
  assert.equal(result.performanceScore, 90);
  assert.equal(result.attitudeScore, 90);
  assert.equal(result.totalScore, 94);
  assert.equal(result.badge, 'Sangat Efektif');

  assert.equal(getEffectivenessBadge(85), 'Sangat Efektif');
  assert.equal(getEffectivenessBadge(75), 'Cukup');
  assert.equal(getEffectivenessBadge(69), 'Perlu Evaluasi');
});

test('getContractSummary identifies active, expiring soon, and expired contracts', () => {
  const ref = new Date(2026, 11, 16);
  assert.equal(getContractSummary('2026-01-01', '2026-12-01', ref).isExpired, true);
  assert.equal(getContractSummary('2026-01-01', '2027-01-10', ref).isExpiringSoon, true);
  assert.equal(getContractSummary('2026-01-01', '2027-06-30', ref).isExpiringSoon, false);
});

test('summarizeBranches aggregates employees and average score across all 3 branches', () => {
  const emps: Employee[] = [
    makeEmployee({ id: 'E1', nama: 'A', cabang: 'Konveksi', nilaiKinerja: 90, statusAktif: 'Aktif' }),
    makeEmployee({ id: 'E2', nama: 'B', cabang: 'Aa Mart', nilaiKinerja: 80, statusAktif: 'Aktif' }),
    makeEmployee({ id: 'E3', nama: 'C', cabang: 'Berkah Mart', nilaiKinerja: 70, statusAktif: 'Nonaktif' }),
  ];
  const perfs = emps.map((e) => calculateEmployeePerformance(e, [], []));
  const summary = summarizeBranches(perfs);
  assert.equal(summary.length, 3);
  assert.equal(summary[0].cabang, 'Konveksi');
  assert.equal(summary[0].totalEmployees, 1);
  assert.equal(summary[1].cabang, 'Aa Mart');
  assert.equal(summary[1].activeEmployees, 1);
  assert.equal(summary[2].cabang, 'Berkah Mart');
  assert.equal(summary[2].activeEmployees, 0);
});

test('calculateBranchRevenueSummary and calculateDailyRevenueSeries compute daily, target, and cumulative metrics for Aa Mart and Berkah Mart', () => {
  const revenues: BranchRevenueRecord[] = [
    { id: 'R1', cabang: 'Aa Mart', tanggal: '2026-12-14', omset: 4000000, catatan: 'Shift 1' },
    { id: 'R2', cabang: 'Aa Mart', tanggal: '2026-12-15', omset: 3500000, catatan: 'Shift 1' },
    { id: 'R3', cabang: 'Aa Mart', tanggal: '2026-12-15', omset: 2500000, catatan: 'Shift 2' },
    { id: 'R4', cabang: 'Berkah Mart', tanggal: '2026-12-15', omset: 5000000, catatan: 'Grosir' },
  ];

  const aaSummary = calculateBranchRevenueSummary('Aa Mart', revenues, 20000000, '2026-12-15');
  assert.equal(aaSummary.totalAkumulasi, 10000000);
  assert.equal(aaSummary.omsetHariIni, 6000000);
  assert.equal(aaSummary.omsetTerbaru, 6000000);
  assert.equal(aaSummary.tanggalTerbaru, '2026-12-15');
  assert.equal(aaSummary.persentaseTarget, 50);
  assert.equal(aaSummary.selisihTarget, 10000000);
  assert.equal(aaSummary.jumlahHariTercatat, 2);
  assert.equal(aaSummary.rataRataHarian, 5000000);

  const series = calculateDailyRevenueSeries('Aa Mart', revenues);
  assert.equal(series.length, 2);
  assert.equal(series[0].omset, 4000000);
  assert.equal(series[0].akumulasi, 4000000);
  assert.equal(series[1].omset, 6000000);
  assert.equal(series[1].akumulasi, 10000000);
});

test('extractSpreadsheetId parses full Google Sheets URLs and raw IDs safely', () => {
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetId('short'), null);
});

test('sheetsMapper serializes and parses full HRIS dataset cleanly round-trip', () => {
  const seededSlips = createInitialPayrollSlips().slice(0, 3);
  seededSlips[0] = {
    ...seededSlips[0],
    emailPenerima: 'abdan@hrqia.co.id',
    noWaPenerima: '081234567890',
  };

  const dataset: HrisDataset = {
    employees: [
      makeEmployee({
        id: 'EMP-001',
        nama: 'Andi',
        cabang: 'Aa Mart',
        noTelp: '081111222333',
        nilaiKinerja: 91,
      }),
    ],
    transactions: [
      { id: 'TX-1', tanggal: '2026-12-10', jenis: 'Pemasukan', kategori: 'Top Up', nominal: 5000000, keterangan: 'Modal Kas' },
    ],
    notes: [
      { id: 'N-1', employeeId: 'EMP-001', tanggal: '2026-12-11', jenis: 'Apresiasi', isiCatatan: 'Rapi' },
    ],
    attendance: [
      { id: 'A-1', employeeId: 'EMP-001', nama: 'Andi', tanggal: '2026-12-12', jamMasuk: '07:55', jamPulang: '17:00', jamMasukStandar: '08:00', status: 'Tepat Waktu', telatMenit: 0 },
    ],
    attendanceStandardTime: '08:15',
    branchRevenues: [
      { id: 'OM-1', cabang: 'Berkah Mart', tanggal: '2026-12-15', omset: 7250000, catatan: 'Penjualan harian' },
    ],
    branchTargets: {
      'Aa Mart': 150000000,
      'Berkah Mart': 125000000,
    },
    applicants: [
      {
        id: 'PEL-1',
        tanggal: '2026-11-03',
        namaPelamar: 'Muhammad Ramadhoni',
        noTelp: '089667149050',
        melamarVia: 'WhatsApp',
        alamat: 'Baros - Cimahi',
        posisiDilamar: 'Staff Gudang',
        kebutuhan: 'Aa Mart',
        tahapSeleksi: 'Interview Offline',
        hasilSeleksi: 'Deal',
        alasanCatatan: 'Sudah memulai training',
        statusKaryawan: 'Aktif',
      },
    ],
    payrollSlips: seededSlips,
    payrollWaTemplate: 'Halo {{nama}}, gaji {{periode}} cair sebesar *{{total_diterima}}*.\nTerima kasih.',
  };

  const tabs = serializeAllTabs(dataset);
  assert.equal(tabs[SHEET_TABS.omset].length, 2);
  assert.equal(tabs[SHEET_TABS.slipGaji].length, 4);
  const parsed = parseDatasetFromSheetRows(tabs);

  assert.equal(parsed.attendanceStandardTime, '08:15');
  assert.equal(parsed.branchTargets['Aa Mart'], 150000000);
  assert.equal(parsed.branchTargets['Berkah Mart'], 125000000);
  assert.equal(parsed.branchRevenues.length, 1);
  assert.equal(parsed.branchRevenues[0].cabang, 'Berkah Mart');
  assert.equal(parsed.branchRevenues[0].omset, 7250000);
  assert.equal(parsed.employees[0].cabang, 'Aa Mart');
  assert.equal(parsed.employees[0].noTelp, '081111222333');
  assert.equal(parsed.payrollSlips.length, 3);
  assert.equal(parsed.payrollSlips[0].totalDiterima, 5340964);
  assert.equal(parsed.payrollSlips[0].emailPenerima, 'abdan@hrqia.co.id');
  assert.equal(parsed.payrollSlips[0].noWaPenerima, '081234567890');
  assert.equal(
    parsed.payrollWaTemplate,
    'Halo {{nama}}, gaji {{periode}} cair sebesar *{{total_diterima}}*.\nTerima kasih.'
  );
  assert.equal(computeDatasetFingerprint(parsed), computeDatasetFingerprint(dataset));
});

test('getIndonesianDayName, calculateRankedDaysByDate, and calculateRankedDaysByWeekday sort from busiest (teramai) to quietest (tersepi)', () => {
  // 2026-12-12 = Sabtu, 2026-12-13 = Minggu, 2026-12-14 = Senin, 2026-12-19 = Sabtu
  assert.equal(getIndonesianDayName('2026-12-12'), 'Sabtu');
  assert.equal(getIndonesianDayName('2026-12-13'), 'Minggu');
  assert.equal(getIndonesianDayName('2026-12-14'), 'Senin');

  const revenues: BranchRevenueRecord[] = [
    { id: '1', cabang: 'Aa Mart', tanggal: '2026-12-14', omset: 3200000, catatan: 'Senin' },
    { id: '2', cabang: 'Aa Mart', tanggal: '2026-12-12', omset: 7500000, catatan: 'Sabtu 1' },
    { id: '3', cabang: 'Aa Mart', tanggal: '2026-12-13', omset: 5100000, catatan: 'Minggu' },
    { id: '4', cabang: 'Aa Mart', tanggal: '2026-12-19', omset: 6500000, catatan: 'Sabtu 2' },
    { id: '5', cabang: 'Berkah Mart', tanggal: '2026-12-14', omset: 9900000, catatan: 'Cabang lain' },
  ];

  const byDate = calculateRankedDaysByDate('Aa Mart', revenues);
  assert.equal(byDate.length, 4);
  assert.equal(byDate[0].rank, 1);
  assert.equal(byDate[0].tanggal, '2026-12-12');
  assert.equal(byDate[0].omset, 7500000);
  assert.equal(byDate[1].tanggal, '2026-12-19');
  assert.equal(byDate[2].tanggal, '2026-12-13');
  assert.equal(byDate[3].tanggal, '2026-12-14');
  assert.equal(byDate[3].omset, 3200000);

  const byWeekday = calculateRankedDaysByWeekday('Aa Mart', revenues);
  assert.equal(byWeekday.length, 3);
  assert.equal(byWeekday[0].dayName, 'Sabtu');
  assert.equal(byWeekday[0].dayCount, 2);
  assert.equal(byWeekday[0].averageOmset, 7000000);
  assert.equal(byWeekday[1].dayName, 'Minggu');
  assert.equal(byWeekday[2].dayName, 'Senin');
});

test('Aa Mart shift schedule evaluates Shift Pagi (07:30), Shift Middle (10:00), and Shift Siang (12:00) accurately', () => {
  assert.equal(normalizeAttendanceShift('Shift Pagi'), 'Shift Pagi');
  assert.equal(normalizeAttendanceShift('Shift Midle'), 'Shift Middle');
  assert.equal(normalizeAttendanceShift('Shift Siang'), 'Shift Siang');

  assert.equal(resolveShiftStandardTime('Shift Pagi', '08:00'), '07:30');
  assert.equal(resolveShiftStandardTime('Shift Middle', '08:00'), '10:00');
  assert.equal(resolveShiftStandardTime('Shift Siang', '08:00'), '12:00');
  assert.equal(resolveShiftStandardTime('Standar', '08:00'), '08:00');

  // Shift Pagi: 07:30 exact is Tepat Waktu, 07:31 is Telat
  assert.deepEqual(evaluateAttendance('07:30', resolveShiftStandardTime('Shift Pagi')), {
    status: 'Tepat Waktu',
    telatMenit: 0,
  });
  assert.deepEqual(evaluateAttendance('07:31', resolveShiftStandardTime('Shift Pagi')), {
    status: 'Telat',
    telatMenit: 1,
  });

  // Shift Middle: 10:00 exact is Tepat Waktu, 10:15 is Telat +15
  assert.deepEqual(evaluateAttendance('10:00', resolveShiftStandardTime('Shift Middle')), {
    status: 'Tepat Waktu',
    telatMenit: 0,
  });
  assert.deepEqual(evaluateAttendance('10:15', resolveShiftStandardTime('Shift Middle')), {
    status: 'Telat',
    telatMenit: 15,
  });

  // Shift Siang: 11:55 is Tepat Waktu, 12:10 is Telat +10
  assert.deepEqual(evaluateAttendance('11:55', resolveShiftStandardTime('Shift Siang')), {
    status: 'Tepat Waktu',
    telatMenit: 0,
  });
  assert.deepEqual(evaluateAttendance('12:10', resolveShiftStandardTime('Shift Siang')), {
    status: 'Telat',
    telatMenit: 10,
  });

  // Excel import with Shift column
  const { records } = buildAttendanceFromRows(
    [
      { Nama: 'Siti Nurhaliza', Tanggal: '2026-12-16', Jam_Masuk: '09:55', Jam_Pulang: '18:00', Shift: 'Shift Middle' },
      { Nama: 'Siti Nurhaliza', Tanggal: '2026-12-17', Jam_Masuk: '12:05', Jam_Pulang: '21:00', Shift: 'Shift Siang' },
    ],
    [makeEmployee({ id: 'EMP-002', nama: 'Siti Nurhaliza', cabang: 'Aa Mart' })],
    'ATT',
    '08:00'
  );
  assert.equal(records[0].shift, 'Shift Middle');
  assert.equal(records[0].jamMasukStandar, '10:00');
  assert.equal(records[0].status, 'Tepat Waktu');
  assert.equal(records[1].shift, 'Shift Siang');
  assert.equal(records[1].jamMasukStandar, '12:00');
  assert.equal(records[1].status, 'Telat');
  assert.equal(records[1].telatMenit, 5);
});

test('filterAttendanceRecords and summarizeEmployeeAttendanceAccumulation compute per-date-range lateness totals accurately', () => {
  const employees: Employee[] = [
    makeEmployee({ id: 'EMP-001', nama: 'Andi Wijaya', cabang: 'Aa Mart' }),
    makeEmployee({ id: 'EMP-002', nama: 'Siti Nurhaliza', cabang: 'Aa Mart' }),
    makeEmployee({ id: 'EMP-003', nama: 'Rudi Hartono', cabang: 'Konveksi' }),
  ];

  const attendance = [
    { id: 'A1', employeeId: 'EMP-001', nama: 'Andi Wijaya', tanggal: '2026-12-01', jamMasuk: '07:45', jamPulang: '16:00', jamMasukStandar: '07:30', shift: 'Shift Pagi' as const, status: 'Telat' as const, telatMenit: 15 },
    { id: 'A2', employeeId: 'EMP-001', nama: 'Andi Wijaya', tanggal: '2026-12-05', jamMasuk: '07:50', jamPulang: '16:00', jamMasukStandar: '07:30', shift: 'Shift Pagi' as const, status: 'Telat' as const, telatMenit: 20 },
    { id: 'A3', employeeId: 'EMP-001', nama: 'Andi Wijaya', tanggal: '2026-12-12', jamMasuk: '08:10', jamPulang: '16:00', jamMasukStandar: '07:30', shift: 'Shift Pagi' as const, status: 'Telat' as const, telatMenit: 40 },
    { id: 'A4', employeeId: 'EMP-002', nama: 'Siti Nurhaliza', tanggal: '2026-12-05', jamMasuk: '09:55', jamPulang: '18:00', jamMasukStandar: '10:00', shift: 'Shift Middle' as const, status: 'Tepat Waktu' as const, telatMenit: 0 },
    { id: 'A5', employeeId: 'EMP-002', nama: 'Siti Nurhaliza', tanggal: '2026-12-08', jamMasuk: '10:12', jamPulang: '18:00', jamMasukStandar: '10:00', shift: 'Shift Middle' as const, status: 'Telat' as const, telatMenit: 12 },
    { id: 'A6', employeeId: 'EMP-003', nama: 'Rudi Hartono', tanggal: '2026-12-06', jamMasuk: '08:30', jamPulang: '17:00', jamMasukStandar: '08:00', shift: 'Standar' as const, status: 'Telat' as const, telatMenit: 30 },
  ];

  // Reversed date bounds normalize cleanly
  assert.deepEqual(normalizeDateRangeBounds('2026-12-10', '2026-12-01'), {
    minDate: '2026-12-01',
    maxDate: '2026-12-10',
  });

  // Filter range 2026-12-01 .. 2026-12-10 across Aa Mart only
  const rangeFiltered = filterAttendanceRecords(attendance, employees, {
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    branchFilter: 'Aa Mart',
  });
  assert.equal(rangeFiltered.length, 4); // excludes A3 (Dec 12) and A6 (Konveksi)

  const summary = summarizeEmployeeAttendanceAccumulation(rangeFiltered, employees);
  assert.equal(summary.length, 2);
  // Andi first (35 min total across 2 late days)
  assert.equal(summary[0].nama, 'Andi Wijaya');
  assert.equal(summary[0].totalRecords, 2);
  assert.equal(summary[0].lateCount, 2);
  assert.equal(summary[0].totalLateMinutes, 35);
  assert.equal(summary[0].averageLateMinutes, 18);

  // Siti second (1 onTime, 1 late, 12 min total)
  assert.equal(summary[1].nama, 'Siti Nurhaliza');
  assert.equal(summary[1].totalRecords, 2);
  assert.equal(summary[1].onTimeCount, 1);
  assert.equal(summary[1].lateCount, 1);
  assert.equal(summary[1].totalLateMinutes, 12);

  assert.equal(formatLateDuration(0), '0 menit');
  assert.equal(formatLateDuration(35), '35 menit');
  assert.equal(formatLateDuration(75), '1 jam 15 mnt (75 mnt)');
});

test('parseIndonesianDateText, buildApplicantsFromRows, and summarizeRecruitmentStats compute interview, deal, and retention metrics accurately', () => {
  assert.equal(parseIndonesianDateText('Selasa, 03 November 2026'), '2026-11-03');
  assert.equal(parseIndonesianDateText('Kamis, 10 Desember 2026'), '2026-12-10');

  const { records, skippedCount } = buildApplicantsFromRows([
    {
      'Tanggal & Hari': 'Selasa, 03 November 2026',
      'Nama Pelamar': 'Muhammad Ramadhoni',
      'No. Telp': '089667149050',
      'Melamar Via': 'WhatsApp',
      Alamat: 'Cimahi',
      'Posisi yang Dilamar': 'Staff Gudang',
      Kebutuhan: 'Aa Mart',
      'Tahap Seleksi': 'Interview Offline',
      'Deal / Not Deal': 'Deal',
      'Alasan / Catatan': 'Aktif bekerja',
      'Status Karyawan': 'Aktif',
    },
    {
      'Tanggal & Hari': 'Minggu, 08 November 2026',
      'Nama Pelamar': 'Khayla Kirana',
      'No. Telp': '083169696586',
      'Melamar Via': 'WhatsApp',
      Alamat: 'Bandung',
      'Posisi yang Dilamar': 'Kasir',
      Kebutuhan: 'Aa Mart',
      'Tahap Seleksi': 'Interview Offline',
      'Deal / Not Deal': 'Deal',
      'Alasan / Catatan': 'Tiba-tiba resign',
      'Status Karyawan': 'Sudah Keluar',
    },
    {
      'Tanggal & Hari': 'Sabtu, 07 November 2026',
      'Nama Pelamar': 'Novi Indriani',
      'No. Telp': '082320580231',
      'Melamar Via': 'WhatsApp',
      Alamat: 'Tasikmalaya',
      'Posisi yang Dilamar': 'Kasir',
      Kebutuhan: 'Aa Mart',
      'Tahap Seleksi': 'Screening CV',
      'Deal / Not Deal': 'Not Deal',
      'Alasan / Catatan': 'Posisi terisi',
      'Status Karyawan': 'Tidak Sesuai Kriteria',
    },
    {
      'Tanggal & Hari': 'Jumat, 11 Desember 2026',
      'Nama Pelamar': 'Titi Tia',
      'No. Telp': '082115256384',
      'Melamar Via': 'GLINTS',
      Alamat: 'Bandung',
      'Posisi yang Dilamar': 'Operator Produksi',
      Kebutuhan: 'Konveksi',
      'Tahap Seleksi': 'Interview Online',
      'Deal / Not Deal': 'Proses Seleksi',
      'Alasan / Catatan': 'Sudah interview',
      'Status Karyawan': '',
    },
    {
      'Tanggal & Hari': '',
      'Nama Pelamar': '#REF!',
    },
    {
      'Tanggal & Hari': '',
      'Nama Pelamar': '',
    },
  ]);

  assert.equal(records.length, 4);
  assert.equal(skippedCount, 2);

  const summary = summarizeRecruitmentStats(records);
  assert.equal(summary.totalPelamar, 4);
  assert.equal(summary.totalInterview, 3); // 2 Offline + 1 Online (excludes Screening CV)
  assert.equal(summary.screeningCv, 1);
  assert.equal(summary.totalDeal, 2);
  assert.equal(summary.totalNotDeal, 1);
  assert.equal(summary.totalProses, 1);
  assert.equal(summary.totalAktif, 1);
  assert.equal(summary.totalSudahKeluar, 1);
  assert.equal(summary.retentionRate, 50); // 1 active out of (1 active + 1 exited)

  const interviewedOnly = filterApplicants(records, { stageFilter: 'Interviewed' });
  assert.equal(interviewedOnly.length, 3);
});

test('all 26 November 2026 seeded salary slips match the exact PDF TOTAL DI TERIMA amounts', () => {
  const slips = createInitialPayrollSlips();
  assert.equal(slips.length, 26);

  const expectedTotals: Record<string, number> = {
    'ABDAN SALIM': 5340964,
    'MAYSHAROH': 5206348,
    'IFAN SHOLEHUDIN MALIK': 2423077,
    'ANGGUN AULIYA ZAHRA': 2275000,
    'EKY RAMADHAN': 1559231,
    'RAFLI FAUZI': 3845846,
    'NANANG KOSWARA': 2143000,
    'FAIQ AHMAD FAQIH': 2308000,
    'AHMAD MAMIK SHOLIHIN': 1825000,
    'FITRI HANIFAH': 1580000,
    'DYANDRA FADIA PUTRI': 889385,
    'WULAN': 713846,
    'ANDINI FAUZIAH': 683692,
    'WINDY HERAWATI': 3820731,
    'SANDI INSANI': 3549831,
    'KATRIN INDRI APRIANI': 3400831,
    'ALIFA NURAINI AZMI': 3066369,
    'WINA WIDIANTI': 2825000,
    'MUHAMMAD MAULANA MANSYUR': 2665100,
    'RESI': 2549715,
    'MUHAMMAD RAMADHONI': 1973662,
    'LUQMAN': 944977,
    'SUSI SUSILAWATI': 877831,
    'DINI ANTIYANI': 3041710,
    'DEKA RAHMAN MAULANA': 2939710,
    'ANISA SABILLAH': 2718095,
  };

  for (const slip of slips) {
    const bd = calculatePayrollBreakdown(slip);
    assert.equal(
      slip.totalDiterima,
      expectedTotals[slip.namaKaryawan],
      `Expected exact total for ${slip.namaKaryawan}`
    );
    assert.equal(
      bd.totalDiterima,
      expectedTotals[slip.namaKaryawan],
      `Expected breakdown total for ${slip.namaKaryawan}`
    );
  }

  const aaMartSlips = filterPayrollSlips(slips, { divisiFilter: 'Aa Mart' });
  assert.equal(aaMartSlips.length, 10);

  const berkahSlips = filterPayrollSlips(slips, { divisiFilter: 'Berkah Mart' });
  assert.equal(berkahSlips.length, 3);

  const stats = summarizePayrollStats(slips);
  assert.equal(stats.totalSlips, 26);
  assert.equal(stats.totalPotongan, 323077); // 100k Eky + 200k Nanang + 23.077 Dyandra
  assert.equal(stats.totalSisaKasbon, 200000); // Nanang remaining kasbon
});

test('payroll contact resolution, WhatsApp URL builder, PDF generator, and Gmail MIME PDF attachment encoding work end-to-end', () => {
  assert.equal(normalizeWhatsAppNumber('0896-6714-9050'), '6289667149050');
  assert.equal(normalizeWhatsAppNumber('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizeWhatsAppNumber('81399990000'), '6281399990000');
  assert.equal(isValidEmailAddress('hr@alifa.co.id'), true);
  assert.equal(isValidEmailAddress('invalid-email'), false);

  const slips = createInitialPayrollSlips();
  const abdanSlip = slips.find((s) => s.namaKaryawan === 'ABDAN SALIM')!;
  const alifaSlip = slips.find((s) => s.namaKaryawan === 'ALIFA NURAINI AZMI')!;
  const ramadhoniSlip = slips.find((s) => s.namaKaryawan === 'MUHAMMAD RAMADHONI')!;

  assert.equal(
    buildPayrollPdfFilename(abdanSlip),
    'Slip_Gaji_ABDAN_SALIM_2026-11.pdf'
  );

  // Contact resolution priority: slip > employees > applicants
  const employees = [
    makeEmployee({
      id: 'EMP-10',
      nama: 'Alifa Nuraini Azmi',
      email: 'alifa@hrqia.co.id',
      noTelp: '081200009999',
    }),
  ];
  const applicants = [
    {
      id: 'PEL-1',
      tanggal: '2026-11-03',
      namaPelamar: 'Muhammad Ramadhoni',
      noTelp: '089667149050',
      melamarVia: 'WhatsApp',
      alamat: 'Cimahi',
      posisiDilamar: 'Staff Gudang',
      kebutuhan: 'Aa Mart' as const,
      tahapSeleksi: 'Interview Offline' as const,
      hasilSeleksi: 'Deal' as const,
      alasanCatatan: 'Aktif',
      statusKaryawan: 'Aktif' as const,
    },
  ];

  const resolvedFromEmp = resolveSlipContact(alifaSlip, employees, applicants);
  assert.equal(resolvedFromEmp.email, 'alifa@hrqia.co.id');
  assert.equal(resolvedFromEmp.noTelp, '081200009999');
  assert.equal(resolvedFromEmp.emailSource, 'karyawan');
  assert.equal(resolvedFromEmp.waSource, 'karyawan');

  const resolvedFromApplicant = resolveSlipContact(ramadhoniSlip, employees, applicants);
  assert.equal(resolvedFromApplicant.noTelp, '089667149050');
  assert.equal(resolvedFromApplicant.waSource, 'pelamar');

  const waUrl = buildSlipWhatsAppUrl(ramadhoniSlip, resolvedFromApplicant.noTelp);
  assert.ok(waUrl && waUrl.startsWith('https://wa.me/6289667149050?text='));
  const waMsg = buildSlipWhatsAppMessage(ramadhoniSlip);
  assert.ok(waMsg.includes('MUHAMMAD RAMADHONI'));
  assert.ok(waMsg.includes('1.973.662'));

  // PDF binary output validation across multiple slip types
  for (const sampleSlip of [abdanSlip, alifaSlip, ramadhoniSlip]) {
    const bytes = generatePayrollSlipPdfBytes(sampleSlip);
    assert.ok(bytes.length > 1000, `Expected substantial PDF output for ${sampleSlip.namaKaryawan}`);
    const header = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
    assert.equal(header, '%PDF-');
    const pdfText = Buffer.from(bytes).toString('latin1');
    assert.ok(pdfText.includes('/Subtype /Image'), 'Generated PDF must embed the ALIFA logo image');
    assert.ok(
      pdfText.includes('/Width 190') && pdfText.includes('/Height 90'),
      'Embedded PDF logo should preserve 190x90 dimensions'
    );
  }

  // Gmail MIME message with PDF attachment
  const pdfFilename = buildPayrollPdfFilename(abdanSlip);
  const pdfBase64 = generatePayrollSlipPdfBase64(abdanSlip);
  const { raw, mimePreview } = encodeMimeEmailWithPdfAttachment({
    to: 'abdan@hrqia.co.id',
    fromName: 'HRD Application HRQIA',
    fromEmail: 'hrd@hrqia.co.id',
    subject: buildPayrollEmailSubject(abdanSlip),
    bodyText: buildPayrollEmailBody(abdanSlip),
    pdfFilename,
    pdfBase64,
  });

  assert.ok(!raw.includes('+') && !raw.includes('/') && !raw.includes('='), 'MIME raw must be base64url safe');
  assert.ok(mimePreview.includes('To: abdan@hrqia.co.id'));
  assert.ok(mimePreview.includes(`Content-Type: application/pdf; name="${pdfFilename}"`));
  assert.ok(mimePreview.includes(`Content-Disposition: attachment; filename="${pdfFilename}"`));
});

test('custom WhatsApp payroll message templates & presets render employee placeholders and quick URLs cleanly', () => {
  const slips = createInitialPayrollSlips();
  const alifaSlip = slips.find((s) => s.namaKaryawan === 'ALIFA NURAINI AZMI')!;

  assert.equal(PAYROLL_WA_TEMPLATE_PRESETS.length, 3);
  assert.ok(PAYROLL_WA_TEMPLATE_PLACEHOLDERS.some((p) => p.token === '{{total_diterima}}'));

  const customTpl =
    'Yth. {{nama}} ({{posisi}} - {{divisi}}), gaji {{periode}}: GP {{gaji_pokok}}, Lembur {{lembur}}, Bonus {{insentif_bonus}}, Potongan {{potongan}}, Total *{{total_diterima}}*. PDF: {{nama_file_pdf}}';
  const rendered = buildSlipWhatsAppMessage(alifaSlip, customTpl);

  assert.ok(rendered.includes('ALIFA NURAINI AZMI (KASIR GROSIR - Aa Mart)'));
  assert.ok(rendered.includes('November 2026'));
  assert.ok(rendered.includes('1.730.769'));
  assert.ok(rendered.includes('486.000 (54 jam)'));
  assert.ok(rendered.includes('849.600'));
  assert.ok(rendered.includes('Total *Rp\u00a03.066.369*') || rendered.includes('3.066.369'));
  assert.ok(rendered.includes('Slip_Gaji_ALIFA_NURAINI_AZMI_2026-11.pdf'));

  // Preset 2 (Rekap Ringkas Cepat) renders without unresolved tokens
  const preset2 = buildSlipWhatsAppMessage(alifaSlip, PAYROLL_WA_TEMPLATE_PRESETS[1].template);
  assert.ok(!preset2.includes('{{') && !preset2.includes('}}'));
  assert.ok(preset2.includes('Rekap gaji') || preset2.includes('rekap gaji'));

  // Custom template flows into WhatsApp wa.me URL
  const quickUrl = buildSlipWhatsAppUrl(alifaSlip, '081234567890', customTpl);
  assert.ok(quickUrl && quickUrl.startsWith('https://wa.me/6281234567890?text='));
  const decoded = decodeURIComponent(quickUrl!.split('?text=')[1]);
  assert.equal(decoded, rendered);
});

test('Aa Mart and Berkah Mart Grosir slip helpers format counters, tier labels, and retail PDFs accurately', () => {
  const slips = createInitialPayrollSlips();
  const resiSlip = slips.find((s) => s.namaKaryawan === 'RESI')!;
  const alifaSlip = slips.find((s) => s.namaKaryawan === 'ALIFA NURAINI AZMI')!;
  const katrinSlip = slips.find((s) => s.namaKaryawan === 'KATRIN INDRI APRIANI')!;
  const luqmanSlip = slips.find((s) => s.namaKaryawan === 'LUQMAN')!;
  const diniSlip = slips.find((s) => s.namaKaryawan === 'DINI ANTIYANI')!;
  const dekaSlip = slips.find((s) => s.namaKaryawan === 'DEKA RAHMAN MAULANA')!;
  const anisaSlip = slips.find((s) => s.namaKaryawan === 'ANISA SABILLAH')!;
  const abdanSlip = slips.find((s) => s.namaKaryawan === 'ABDAN SALIM')!;

  assert.equal(isRetailGrosirSlip(resiSlip), true);
  assert.equal(isRetailGrosirSlip(anisaSlip), true);
  assert.equal(isRetailGrosirSlip(abdanSlip), false);

  assert.equal(formatRupiahAmountOnly(1_569_231), '1.569.231');
  assert.equal(formatCountComma(14_550), '14,550');
  assert.equal(formatCountComma(12_721), '12,721');

  assert.equal(getAchievementOmzetTierLabel(110), '10%>Omzet');
  assert.equal(getAchievementOmzetTierLabel(101), '> Omzet');
  assert.equal(getAchievementOmzetTierLabel(85), '< Omzet');

  assert.equal(getPesananTierLabel(105), '100%+');
  assert.equal(getPesananTierLabel(87), '75-99%');
  assert.equal(getPesananTierLabel(62), '50-74%');
  assert.equal(getPesananTierLabel(30), '< 50%');

  assert.equal(getMasaKerjaTierLabel('1 Tahun 4 Bulan', 400_000), '1 - 2 Tahun');
  assert.equal(getMasaKerjaTierLabel('7 Bulan', 150_000), '6-1 Tahun');
  assert.equal(getMasaKerjaTierLabel('4 Bulan', 250_000), '3 - 6 Bulan');
  assert.equal(getMasaKerjaTierLabel('1 Bulan', 0), '');

  // RESI (Aa Mart, 1 Bulan tenure with nominal 0) shows "1 BULAN" in Harian Full row;
  // ANISA (Berkah Mart) shows achievementHarianFullLabel ("16 HARI").
  assert.equal(resolveGrosirDailyFullLabel(resiSlip), '1 BULAN');
  assert.equal(resolveGrosirDailyFullLabel(anisaSlip), '16 HARI');
  assert.equal(resolveGrosirDailyFullLabel(alifaSlip), '');

  for (const sample of [resiSlip, alifaSlip, katrinSlip, luqmanSlip, diniSlip, dekaSlip, anisaSlip]) {
    const bytes = generatePayrollSlipPdfBytes(sample);
    assert.ok(bytes.length > 1500, `Expected valid PDF output for ${sample.namaKaryawan}`);
    const header = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
    assert.equal(header, '%PDF-');
  }
});

test('custom named payroll bonuses & editable bonus presets integrate across totals, WhatsApp lines, Sheets sync, and PDFs', () => {
  // 1. Sanitization & JSON parsing
  const sanitized = sanitizeCustomPayrollBonuses([
    { id: 'b1', nama: '  Bonus Kerajinan  ', keterangan: '100% Hadir', nominal: 150000 },
    { id: 'b2', nama: '', keterangan: '', nominal: 0 }, // filtered out
    { id: 'b3', nama: 'Insentif Stock Opname', nominal: -5000 }, // clamped to 0
  ]);
  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].nama, 'Bonus Kerajinan');
  assert.equal(sanitized[0].nominal, 150000);
  assert.equal(sanitized[1].nominal, 0);

  assert.deepEqual(parseCustomPayrollBonuses('not-valid-json'), []);
  const parsedFromJson = parseCustomPayrollBonuses(JSON.stringify(sanitized));
  assert.equal(parsedFromJson.length, 2);
  assert.equal(parsedFromJson[0].keterangan, '100% Hadir');

  // 2. Preset normalization (uppercase & deduplicated)
  assert.deepEqual(
    normalizePayrollBonusPresets(['  bonus kerajinan ', 'BONUS KERAJINAN', 'Bonus Kebersihan', '']),
    ['BONUS KERAJINAN', 'BONUS KEBERSIHAN']
  );
  assert.deepEqual(
    normalizePayrollBonusPresets(undefined, true),
    [...DEFAULT_PAYROLL_BONUS_PRESETS]
  );

  // 3. Breakdown & WhatsApp component lines
  const baseGrosir = createInitialPayrollSlips().find((s) => s.namaKaryawan === 'ALIFA NURAINI AZMI')!;
  const customBonuses = [
    { id: 'CB-1', nama: 'BONUS KERAJINAN', keterangan: 'Tanpa Telat', nominal: 150000 },
    { id: 'CB-2', nama: 'BONUS KEBERSIHAN', nominal: 75000 },
  ];
  const updatedGrosir = {
    ...baseGrosir,
    customBonuses,
  };
  const updatedBd = calculatePayrollBreakdown(updatedGrosir);
  assert.equal(updatedBd.subtotalBonus, 849600 + 225000);
  assert.equal(updatedBd.totalDiterima, 3066369 + 225000);

  const slipWithTotal = {
    ...updatedGrosir,
    totalDiterima: updatedBd.totalDiterima,
  };
  const lines = buildSlipComponentLines(slipWithTotal);
  assert.ok(lines.includes('BONUS KERAJINAN (Tanpa Telat)'));
  assert.ok(lines.includes('BONUS KEBERSIHAN'));
  assert.ok(lines.includes('150.000'));

  // 4. Sheets serialization & parsing round-trip with customBonuses & custom payrollBonusPresets
  const baseNonGrosir = createInitialPayrollSlips().find((s) => s.namaKaryawan === 'AHMAD MAMIK SHOLIHIN')!;
  const nonGrosirUpdatedBd = calculatePayrollBreakdown({
    ...baseNonGrosir,
    customBonuses: [{ id: 'CB-3', nama: 'BONUS TARGET SHIFT', keterangan: 'Q4', nominal: 120000 }],
  });
  const nonGrosirWithBonus = {
    ...baseNonGrosir,
    customBonuses: [{ id: 'CB-3', nama: 'BONUS TARGET SHIFT', keterangan: 'Q4', nominal: 120000 }],
    totalDiterima: nonGrosirUpdatedBd.totalDiterima,
  };

  const editedPresets = ['BONUS KERAJINAN', 'BONUS TARGET HARIAN', 'TUNJANGAN KEAMANAN'];
  const dataset: HrisDataset = {
    employees: [makeEmployee()],
    transactions: [],
    notes: [],
    attendance: [],
    attendanceStandardTime: '08:00',
    branchRevenues: [],
    branchTargets: { 'Aa Mart': 100000000, 'Berkah Mart': 100000000 },
    applicants: [],
    payrollSlips: [slipWithTotal, nonGrosirWithBonus],
    payrollWaTemplate: 'Halo {{nama}}',
    payrollBonusPresets: editedPresets,
  };

  const tabs = serializeAllTabs(dataset);
  const parsed = parseDatasetFromSheetRows(tabs);
  assert.deepEqual(parsed.payrollBonusPresets, editedPresets);
  assert.equal(parsed.payrollSlips[0].customBonuses?.length, 2);
  assert.equal(parsed.payrollSlips[0].customBonuses?.[0].nama, 'BONUS KERAJINAN');
  assert.equal(parsed.payrollSlips[0].customBonuses?.[0].nominal, 150000);
  assert.equal(parsed.payrollSlips[1].customBonuses?.[0].nama, 'BONUS TARGET SHIFT');
  assert.equal(computeDatasetFingerprint(parsed), computeDatasetFingerprint(dataset));

  // 5. PDF bytes validity for both Grosir and Non-Grosir slips with custom bonuses
  for (const sample of [slipWithTotal, nonGrosirWithBonus]) {
    const bytes = generatePayrollSlipPdfBytes(sample);
    assert.ok(bytes.length > 1500);
    assert.equal(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]), '%PDF-');
  }
});
