export type NavSection =
  | 'dashboard'
  | 'keuangan'
  | 'karyawan'
  | 'rekrutmen'
  | 'absensi'
  | 'slipgaji'
  | 'performa';

export type TransactionType = 'Pemasukan' | 'Pengeluaran';

export const FINANCE_WALLETS = ['Petty Cash', 'Uang Denda', 'Uang Shodaqoh'] as const;

export type FinanceWallet = (typeof FINANCE_WALLETS)[number];

export interface Transaction {
  id: string;
  dompet?: FinanceWallet;
  tanggal: string; // YYYY-MM-DD
  jenis: TransactionType;
  kategori: string;
  nominal: number;
  keterangan: string;
}

export const BRANCH_NAMES = ['Konveksi', 'Aa Mart', 'Berkah Mart'] as const;

export type BranchName = (typeof BRANCH_NAMES)[number];

export const RETAIL_BRANCHES = ['Aa Mart', 'Berkah Mart'] as const;

export type RetailBranchName = (typeof RETAIL_BRANCHES)[number];

export interface BranchRevenueRecord {
  id: string;
  cabang: RetailBranchName;
  tanggal: string; // YYYY-MM-DD
  omset: number;
  catatan: string;
}

export type BranchTargetMap = Record<RetailBranchName, number>;

export interface BranchRevenueSummary {
  cabang: RetailBranchName;
  targetOmset: number;
  totalAkumulasi: number;
  omsetHariIni: number;
  omsetTerbaru: number;
  tanggalTerbaru: string;
  persentaseTarget: number;
  selisihTarget: number;
  rataRataHarian: number;
  jumlahHariTercatat: number;
}

export type EmployeeStatus = 'Aktif' | 'Nonaktif';

export interface Employee {
  id: string; // e.g., EMP-001
  nama: string;
  posisi: string;
  jabatan: string;
  jabatanShift: string; // Backward-compatible combined display / shift label
  cabang: BranchName;
  penempatan: string;
  email: string;
  noTelp?: string;
  tanggalLahir: string; // YYYY-MM-DD
  tanggalBergabung: string; // YYYY-MM-DD
  masaKontrakMulai: string; // YYYY-MM-DD
  masaKontrakSelesai: string; // YYYY-MM-DD
  foto?: string; // Data URL (resized base64)
  jamMasukStandar?: string; // Optional backward-compat; managed by Absensi module
  statusAktif: EmployeeStatus;
  nilaiKinerja: number; // 1-100 editable by HRD
}

export type NoteType = 'Apresiasi' | 'Peringatan' | 'Evaluasi' | 'Izin';

export interface HrNote {
  id: string;
  employeeId: string;
  tanggal: string; // YYYY-MM-DD
  jenis: NoteType;
  isiCatatan: string;
}

export type AttendanceStatus = 'Tepat Waktu' | 'Telat';

export type AttendanceShift = 'Standar' | 'Shift Pagi' | 'Shift Middle' | 'Shift Siang';

export interface AttendanceRecord {
  id: string;
  employeeId?: string;
  nama: string;
  tanggal: string; // YYYY-MM-DD
  jamMasuk: string; // HH:mm
  jamPulang: string; // HH:mm
  jamMasukStandar: string; // HH:mm
  shift?: AttendanceShift;
  status: AttendanceStatus;
  telatMenit: number;
}

export type EffectivenessBadge = 'Sangat Efektif' | 'Cukup' | 'Perlu Evaluasi';

export interface PerformanceBreakdown {
  employee: Employee;
  attendanceCount: number;
  lateCount: number;
  totalLateMinutes: number;
  disciplineScore: number; // 0-100 (40%)
  performanceScore: number; // 1-100 (40%)
  attitudeScore: number; // 0-100 (20%)
  totalScore: number; // 0-100
  badge: EffectivenessBadge;
  appreciationCount: number;
  warningCount: number;
  evaluationCount: number;
  leaveCount: number;
}

export type ApplicantStage =
  | 'Screening CV'
  | 'Interview Online'
  | 'Interview Offline';

export type ApplicantDecision = 'Deal' | 'Not Deal' | 'Proses Seleksi';

export type ApplicantEmploymentStatus =
  | 'Aktif'
  | 'Sudah Keluar'
  | 'Tidak Sesuai Kriteria'
  | 'Menunggu';

export interface ApplicantRecord {
  id: string;
  tanggal: string; // YYYY-MM-DD
  namaPelamar: string;
  noTelp: string;
  melamarVia: string;
  alamat: string;
  posisiDilamar: string;
  kebutuhan: BranchName;
  tahapSeleksi: ApplicantStage;
  hasilSeleksi: ApplicantDecision;
  alasanCatatan: string;
  statusKaryawan: ApplicantEmploymentStatus;
}

export const PAYROLL_CATEGORIES = [
  'Slip Gaji Grosir',
  'Slip Gaji Produksi',
  'Slip Gaji Packing',
  'Slip Gaji Admin Marketing',
  'Slip Gaji Admin Sosmed',
] as const;

export type PayrollSlipCategory = (typeof PAYROLL_CATEGORIES)[number];

export const PAYROLL_DIVISIONS = [
  'Aa Mart',
  'Berkah Mart',
  'Konveksi',
  'Marketing & Sosmed',
  'Packing',
] as const;

export type PayrollDivision = (typeof PAYROLL_DIVISIONS)[number];

export interface CustomPayrollBonusItem {
  id: string;
  nama: string;
  keterangan?: string;
  nominal: number;
}

export interface PayrollSlipRecord {
  id: string;
  periode: string; // YYYY-MM (e.g., 2026-11)
  kategoriSlip: PayrollSlipCategory;
  namaKaryawan: string;
  posisi: string;
  divisi: PayrollDivision;

  // Target & achievement metadata (shown on Grosir & Admin Marketing slips)
  targetOmset: number;
  achievementTotal: number;
  achievementPersen: number;
  targetPesanan: number;
  jumlahPesanan: number;
  pesananPersen: number;
  achievementHarianFullLabel: string;

  // Gaji pokok & kehadiran
  gajiPokokBulanan: number;
  hariStandar: number; // default 26
  hariMasuk: number;
  gajiPokokProrate: number;
  trainingHari: number;
  trainingNominal: number;
  trainingIncludedInTotal: boolean;
  offInHari: number;
  offInNominal: number;
  offInIncludedInTotal: boolean;

  // Lembur
  lemburTarifPerJam: number;
  lemburJam: number;
  lemburNominal: number;

  // Tunjangan, insentif & bonus
  insentifLeader: number;
  insentifKehadiran: number;
  tunjanganKasir: number;
  bonusAchievementTarget: number;
  bonusPesananBase: number;
  bonusPesanan: number;
  bonusWhatsappBase: number;
  bonusWhatsappPersen: number;
  bonusWhatsapp: number;
  bonusPerforma: number;
  tunjanganMasaKerjaLabel: string;
  tunjanganMasaKerjaNominal: number;
  bonusAdminNominal: number;
  bonusKinerjaLain: number;
  customBonuses?: CustomPayrollBonusItem[];

  // Potongan & kasbon
  totalKasbon: number;
  potonganKasbon: number;
  sisaKasbon: number;
  potonganLainNominal: number;
  potonganLainKeterangan: string;

  // Ringkasan total diterima
  totalDiterima: number;
  catatan: string;

  // Kontak penerima slip (untuk kirim otomatis PDF ke Email / WhatsApp)
  emailPenerima?: string;
  noWaPenerima?: string;
}

export interface HrisDataset {
  employees: Employee[];
  transactions: Transaction[];
  notes: HrNote[];
  attendance: AttendanceRecord[];
  attendanceStandardTime: string;
  branchRevenues: BranchRevenueRecord[];
  branchTargets: BranchTargetMap;
  applicants: ApplicantRecord[];
  payrollSlips: PayrollSlipRecord[];
  payrollWaTemplate?: string;
  payrollBonusPresets?: string[];
}

