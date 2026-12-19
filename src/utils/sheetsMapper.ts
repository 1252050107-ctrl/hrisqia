import type {
  ApplicantRecord,
  AttendanceRecord,
  BranchName,
  BranchRevenueRecord,
  BranchTargetMap,
  Employee,
  EmployeeStatus,
  HrNote,
  HrisDataset,
  NoteType,
  PayrollSlipRecord,
  RetailBranchName,
  Transaction,
  TransactionType,
} from '../types/hris';
import {
  calculatePayrollBreakdown,
  DEFAULT_PAYROLL_BONUS_PRESETS,
  DEFAULT_WA_PAYROLL_TEMPLATE,
  evaluateAttendance,
  normalizeApplicantBranch,
  normalizeApplicantDecision,
  normalizeApplicantStage,
  normalizeApplicantStatus,
  normalizeAttendanceShift,
  normalizeExcelDate,
  normalizeExcelTime,
  normalizePayrollBonusPresets,
  normalizePayrollCategory,
  normalizePayrollDivision,
  parseCustomPayrollBonuses,
  parseIndonesianDateText,
  resolveShiftStandardTime,
  sanitizeCustomPayrollBonuses,
  normalizeFinanceWallet,
} from './hrisLogic';
import { normalizeBranchName } from './storage';

export const SHEET_TABS = {
  karyawan: 'Karyawan',
  keuangan: 'Keuangan',
  absensi: 'Absensi',
  catatan: 'Catatan_HRD',
  omset: 'Omset_Cabang',
  pelamar: 'Pelamar',
  slipGaji: 'Slip_Gaji',
  pengaturan: 'Pengaturan',
} as const;

export const ALL_SHEET_TAB_NAMES = [
  SHEET_TABS.karyawan,
  SHEET_TABS.keuangan,
  SHEET_TABS.absensi,
  SHEET_TABS.catatan,
  SHEET_TABS.omset,
  SHEET_TABS.pelamar,
  SHEET_TABS.slipGaji,
  SHEET_TABS.pengaturan,
] as const;

export type SheetTabName = (typeof ALL_SHEET_TAB_NAMES)[number];
export type SheetCellValue = string | number;

const HEADERS: Record<SheetTabName, string[]> = {
  [SHEET_TABS.karyawan]: [
    'ID',
    'Nama',
    'Posisi',
    'Jabatan',
    'Cabang',
    'Penempatan',
    'Email',
    'Tanggal_Lahir',
    'Tanggal_Bergabung',
    'Kontrak_Mulai',
    'Kontrak_Selesai',
    'Status_Aktif',
    'Nilai_Kinerja',
    'Foto',
    'No_WA',
  ],
  [SHEET_TABS.keuangan]: [
    'ID',
    'Tanggal',
    'Jenis',
    'Kategori',
    'Nominal',
    'Keterangan',
    'Dompet',
  ],
  [SHEET_TABS.absensi]: [
    'ID',
    'ID_Karyawan',
    'Nama',
    'Tanggal',
    'Jam_Masuk',
    'Jam_Pulang',
    'Jam_Standar',
    'Status',
    'Telat_Menit',
    'Shift',
  ],
  [SHEET_TABS.catatan]: [
    'ID',
    'ID_Karyawan',
    'Tanggal',
    'Jenis',
    'Isi_Catatan',
  ],
  [SHEET_TABS.omset]: [
    'ID',
    'Cabang',
    'Tanggal',
    'Omset',
    'Catatan',
  ],
  [SHEET_TABS.pelamar]: [
    'ID',
    'Tanggal',
    'Nama_Pelamar',
    'No_Telp',
    'Melamar_Via',
    'Alamat',
    'Posisi_Dilamar',
    'Kebutuhan_Cabang',
    'Tahap_Seleksi',
    'Hasil_Seleksi',
    'Alasan_Catatan',
    'Status_Karyawan',
  ],
  [SHEET_TABS.slipGaji]: [
    'ID',
    'Periode',
    'Kategori_Slip',
    'Nama_Karyawan',
    'Posisi',
    'Divisi',
    'Target_Omset',
    'Achievement_Total',
    'Achievement_Persen',
    'Target_Pesanan',
    'Jumlah_Pesanan',
    'Pesanan_Persen',
    'Achievement_Harian_Full',
    'Gaji_Pokok_Bulanan',
    'Hari_Standar',
    'Hari_Masuk',
    'Gaji_Pokok_Prorate',
    'Training_Hari',
    'Training_Nominal',
    'Training_Masuk_Total',
    'Off_In_Hari',
    'Off_In_Nominal',
    'Off_In_Masuk_Total',
    'Lembur_Tarif_Jam',
    'Lembur_Jam',
    'Lembur_Nominal',
    'Insentif_Leader',
    'Insentif_Kehadiran',
    'Tunjangan_Kasir',
    'Bonus_Achievement_Target',
    'Bonus_Pesanan_Base',
    'Bonus_Pesanan',
    'Bonus_WA_Base',
    'Bonus_WA_Persen',
    'Bonus_WA',
    'Bonus_Performa',
    'Masa_Kerja_Label',
    'Tunjangan_Masa_Kerja',
    'Bonus_Admin',
    'Bonus_Kinerja_Lain',
    'Total_Kasbon',
    'Potongan_Kasbon',
    'Sisa_Kasbon',
    'Potongan_Lain',
    'Ket_Potongan_Lain',
    'Total_Diterima',
    'Catatan',
    'Email_Penerima',
    'No_WA_Penerima',
    'Bonus_Tambahan_JSON',
  ],
  [SHEET_TABS.pengaturan]: ['Kunci', 'Nilai'],
};

function parseNumericCell(raw: unknown, fallback: number = 0): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  const str = String(raw ?? '').trim();
  if (!str) return fallback;
  // Strip currency labels ("Rp", spaces) and Indonesian thousand separators if present
  const cleaned = str
    .replace(/rp/gi, '')
    .replace(/\s+/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(/,(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeRetailBranch(raw: unknown): RetailBranchName {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'berkah mart' || s === 'berkahmart') return 'Berkah Mart';
  return 'Aa Mart';
}

function normalizeTxType(raw: unknown): TransactionType {
  return String(raw ?? '').trim().toLowerCase() === 'pemasukan'
    ? 'Pemasukan'
    : 'Pengeluaran';
}

function normalizeEmpStatus(raw: unknown): EmployeeStatus {
  return String(raw ?? '').trim().toLowerCase() === 'nonaktif'
    ? 'Nonaktif'
    : 'Aktif';
}

function normalizeNoteType(raw: unknown): NoteType {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'peringatan') return 'Peringatan';
  if (s === 'evaluasi') return 'Evaluasi';
  if (s === 'izin') return 'Izin';
  return 'Apresiasi';
}

function safeFotoCell(foto?: string): string {
  if (!foto) return '';
  // Google Sheets single cell limit is 50,000 chars
  return foto.length <= 45000 ? foto : '';
}

export function serializeTabValues(
  tabName: SheetTabName,
  dataset: HrisDataset
): SheetCellValue[][] {
  switch (tabName) {
    case SHEET_TABS.karyawan:
      return [
        HEADERS[SHEET_TABS.karyawan],
        ...dataset.employees.map((e) => [
          e.id,
          e.nama,
          e.posisi,
          e.jabatan,
          e.cabang,
          e.penempatan,
          e.email,
          e.tanggalLahir,
          e.tanggalBergabung,
          e.masaKontrakMulai,
          e.masaKontrakSelesai,
          e.statusAktif,
          Math.round(e.nilaiKinerja),
          safeFotoCell(e.foto),
          e.noTelp ?? '',
        ]),
      ];

    case SHEET_TABS.keuangan:
      return [
        HEADERS[SHEET_TABS.keuangan],
        ...dataset.transactions.map((t) => [
          t.id,
          t.tanggal,
          t.jenis,
          t.kategori,
          Math.round(t.nominal),
          t.keterangan,
          normalizeFinanceWallet(t.dompet),
        ]),
      ];

    case SHEET_TABS.absensi:
      return [
        HEADERS[SHEET_TABS.absensi],
        ...dataset.attendance.map((a) => [
          a.id,
          a.employeeId ?? '',
          a.nama,
          a.tanggal,
          a.jamMasuk,
          a.jamPulang,
          a.jamMasukStandar,
          a.status,
          Math.round(a.telatMenit),
          a.shift ?? 'Standar',
        ]),
      ];

    case SHEET_TABS.catatan:
      return [
        HEADERS[SHEET_TABS.catatan],
        ...dataset.notes.map((n) => [
          n.id,
          n.employeeId,
          n.tanggal,
          n.jenis,
          n.isiCatatan,
        ]),
      ];

    case SHEET_TABS.omset:
      return [
        HEADERS[SHEET_TABS.omset],
        ...dataset.branchRevenues.map((r) => [
          r.id,
          r.cabang,
          r.tanggal,
          Math.round(r.omset),
          r.catatan,
        ]),
      ];

    case SHEET_TABS.pelamar:
      return [
        HEADERS[SHEET_TABS.pelamar],
        ...dataset.applicants.map((a) => [
          a.id,
          a.tanggal,
          a.namaPelamar,
          a.noTelp,
          a.melamarVia,
          a.alamat,
          a.posisiDilamar,
          a.kebutuhan,
          a.tahapSeleksi,
          a.hasilSeleksi,
          a.alasanCatatan,
          a.statusKaryawan,
        ]),
      ];

    case SHEET_TABS.slipGaji:
      return [
        HEADERS[SHEET_TABS.slipGaji],
        ...(dataset.payrollSlips ?? []).map((s) => [
          s.id,
          s.periode,
          s.kategoriSlip,
          s.namaKaryawan,
          s.posisi,
          s.divisi,
          Math.round(s.targetOmset),
          Math.round(s.achievementTotal),
          s.achievementPersen,
          Math.round(s.targetPesanan),
          Math.round(s.jumlahPesanan),
          s.pesananPersen,
          s.achievementHarianFullLabel,
          Math.round(s.gajiPokokBulanan),
          Math.round(s.hariStandar),
          s.hariMasuk,
          Math.round(s.gajiPokokProrate),
          s.trainingHari,
          Math.round(s.trainingNominal),
          s.trainingIncludedInTotal ? 'YA' : 'TIDAK',
          s.offInHari,
          Math.round(s.offInNominal),
          s.offInIncludedInTotal ? 'YA' : 'TIDAK',
          Math.round(s.lemburTarifPerJam),
          s.lemburJam,
          Math.round(s.lemburNominal),
          Math.round(s.insentifLeader),
          Math.round(s.insentifKehadiran),
          Math.round(s.tunjanganKasir),
          Math.round(s.bonusAchievementTarget),
          Math.round(s.bonusPesananBase),
          Math.round(s.bonusPesanan),
          Math.round(s.bonusWhatsappBase),
          s.bonusWhatsappPersen,
          Math.round(s.bonusWhatsapp),
          Math.round(s.bonusPerforma),
          s.tunjanganMasaKerjaLabel,
          Math.round(s.tunjanganMasaKerjaNominal),
          Math.round(s.bonusAdminNominal),
          Math.round(s.bonusKinerjaLain),
          Math.round(s.totalKasbon),
          Math.round(s.potonganKasbon),
          Math.round(s.sisaKasbon),
          Math.round(s.potonganLainNominal),
          s.potonganLainKeterangan,
          Math.round(s.totalDiterima),
          s.catatan,
          s.emailPenerima ?? '',
          s.noWaPenerima ?? '',
          (() => {
            const cleanBonuses = sanitizeCustomPayrollBonuses(s.customBonuses);
            return cleanBonuses.length > 0 ? JSON.stringify(cleanBonuses) : '';
          })(),
        ]),
      ];

    case SHEET_TABS.pengaturan:
      return [
        HEADERS[SHEET_TABS.pengaturan],
        ['jam_masuk_standar', dataset.attendanceStandardTime || '08:00'],
        ['target_omset_aa_mart', Math.round(dataset.branchTargets['Aa Mart'] ?? 0)],
        ['target_omset_berkah_mart', Math.round(dataset.branchTargets['Berkah Mart'] ?? 0)],
        ['wa_template_slip_gaji', dataset.payrollWaTemplate || DEFAULT_WA_PAYROLL_TEMPLATE],
        [
          'daftar_nama_bonus_slip_gaji',
          JSON.stringify(
            dataset.payrollBonusPresets !== undefined
              ? normalizePayrollBonusPresets(dataset.payrollBonusPresets, false)
              : [...DEFAULT_PAYROLL_BONUS_PRESETS]
          ),
        ],
      ];
  }
}

export function serializeAllTabs(
  dataset: HrisDataset
): Record<SheetTabName, SheetCellValue[][]> {
  return {
    [SHEET_TABS.karyawan]: serializeTabValues(SHEET_TABS.karyawan, dataset),
    [SHEET_TABS.keuangan]: serializeTabValues(SHEET_TABS.keuangan, dataset),
    [SHEET_TABS.absensi]: serializeTabValues(SHEET_TABS.absensi, dataset),
    [SHEET_TABS.catatan]: serializeTabValues(SHEET_TABS.catatan, dataset),
    [SHEET_TABS.omset]: serializeTabValues(SHEET_TABS.omset, dataset),
    [SHEET_TABS.pelamar]: serializeTabValues(SHEET_TABS.pelamar, dataset),
    [SHEET_TABS.slipGaji]: serializeTabValues(SHEET_TABS.slipGaji, dataset),
    [SHEET_TABS.pengaturan]: serializeTabValues(SHEET_TABS.pengaturan, dataset),
  };
}

export function parseDatasetFromSheetRows(
  rawTabs: Partial<Record<SheetTabName, unknown[][]>>,
  existingPhotosByEmployeeId: Record<string, string> = {}
): HrisDataset {
  // 1. Parse Pengaturan first so standard time & targets are available
  let attendanceStandardTime = '08:00';
  let payrollWaTemplate = DEFAULT_WA_PAYROLL_TEMPLATE;
  let payrollBonusPresets: string[] = [...DEFAULT_PAYROLL_BONUS_PRESETS];
  const branchTargets: BranchTargetMap = {
    'Aa Mart': 0,
    'Berkah Mart': 0,
  };

  const settingsRows = (rawTabs[SHEET_TABS.pengaturan] ?? []).slice(1);
  for (const row of settingsRows) {
    const key = String(row?.[0] ?? '').trim().toLowerCase();
    const val = row?.[1];
    if (key === 'jam_masuk_standar') {
      const normalized = normalizeExcelTime(val);
      if (normalized && /^\d{2}:\d{2}$/.test(normalized)) {
        attendanceStandardTime = normalized;
      }
    } else if (key === 'target_omset_aa_mart') {
      branchTargets['Aa Mart'] = Math.max(0, Math.round(parseNumericCell(val, 0)));
    } else if (key === 'target_omset_berkah_mart') {
      branchTargets['Berkah Mart'] = Math.max(0, Math.round(parseNumericCell(val, 0)));
    } else if (key === 'wa_template_slip_gaji') {
      const tpl = String(val ?? '').replace(/\r\n/g, '\n');
      if (tpl.trim()) {
        payrollWaTemplate = tpl;
      }
    } else if (key === 'daftar_nama_bonus_slip_gaji') {
      payrollBonusPresets = normalizePayrollBonusPresets(val, false);
    }
  }

  // 2. Parse Karyawan
  const empRows = (rawTabs[SHEET_TABS.karyawan] ?? []).slice(1);
  const employees: Employee[] = [];
  empRows.forEach((row, idx) => {
    const nama = String(row?.[1] ?? '').trim();
    if (!nama) return;
    const id = String(row?.[0] ?? '').trim() || `EMP-${String(idx + 1).padStart(3, '0')}`;
    const posisi = String(row?.[2] ?? '').trim() || 'Operasional';
    const jabatan = String(row?.[3] ?? '').trim() || 'Staff';
    const cabang: BranchName = normalizeBranchName(String(row?.[4] ?? ''));
    const penempatan = String(row?.[5] ?? '').trim() || cabang;
    const email = String(row?.[6] ?? '').trim() || '-';
    const tanggalLahir = normalizeExcelDate(row?.[7] ?? '');
    const tanggalBergabung = normalizeExcelDate(row?.[8] ?? '');
    const masaKontrakMulai = normalizeExcelDate(row?.[9] ?? '');
    const masaKontrakSelesai = normalizeExcelDate(row?.[10] ?? '');
    const statusAktif = normalizeEmpStatus(row?.[11]);
    const nilaiKinerja = Math.max(
      1,
      Math.min(100, Math.round(parseNumericCell(row?.[12], 80)))
    );
    const sheetFoto = String(row?.[13] ?? '').trim();
    const foto = sheetFoto || existingPhotosByEmployeeId[id] || undefined;
    const noTelp = String(row?.[14] ?? '').trim() || undefined;

    employees.push({
      id,
      nama,
      posisi,
      jabatan,
      jabatanShift: `${jabatan} · ${posisi}`,
      cabang,
      penempatan,
      email,
      noTelp,
      tanggalLahir,
      tanggalBergabung,
      masaKontrakMulai,
      masaKontrakSelesai,
      statusAktif,
      nilaiKinerja,
      foto,
    });
  });

  // 3. Parse Keuangan
  const txRows = (rawTabs[SHEET_TABS.keuangan] ?? []).slice(1);
  const transactions: Transaction[] = [];
  txRows.forEach((row, idx) => {
    const tanggal = normalizeExcelDate(row?.[1] ?? '');
    const nominal = Math.max(0, Math.round(parseNumericCell(row?.[4], 0)));
    const keterangan = String(row?.[5] ?? '').trim();
    if (!tanggal && !keterangan && nominal === 0) return;

   transactions.push({
      id: String(row?.[0] ?? '').trim() || `TX-SHEET-${idx + 1}`,
      dompet: normalizeFinanceWallet(row?.[6]),
      tanggal: tanggal || new Date().toISOString().slice(0, 10),
      jenis: normalizeTxType(row?.[2]),
      kategori: String(row?.[3] ?? '').trim() || 'Lainnya',
      nominal,
      keterangan: keterangan || '-',
    });
  });

  // 4. Parse Absensi
  const attRows = (rawTabs[SHEET_TABS.absensi] ?? []).slice(1);
  const attendance: AttendanceRecord[] = [];
  attRows.forEach((row, idx) => {
    const nama = String(row?.[2] ?? '').trim();
    if (!nama) return;
    const tanggal = normalizeExcelDate(row?.[3] ?? '');
    const jamMasuk = normalizeExcelTime(row?.[4] ?? '') || '08:00';
    const jamPulang = normalizeExcelTime(row?.[5] ?? '') || '-';
    const shift = normalizeAttendanceShift(row?.[9]);
    const jamMasukStandar =
      normalizeExcelTime(row?.[6] ?? '') ||
      resolveShiftStandardTime(shift, attendanceStandardTime);
    const evaluated = evaluateAttendance(jamMasuk, jamMasukStandar);
    const matchedEmp = employees.find(
      (e) =>
        e.id === String(row?.[1] ?? '').trim() ||
        e.nama.trim().toLowerCase() === nama.toLowerCase()
    );

    attendance.push({
      id: String(row?.[0] ?? '').trim() || `ATT-SHEET-${idx + 1}`,
      employeeId: matchedEmp?.id || (String(row?.[1] ?? '').trim() || undefined),
      nama: matchedEmp?.nama ?? nama,
      tanggal: tanggal || new Date().toISOString().slice(0, 10),
      jamMasuk,
      jamPulang,
      jamMasukStandar,
      shift,
      status: evaluated.status,
      telatMenit: evaluated.telatMenit,
    });
  });

  // 5. Parse Catatan HRD
  const noteRows = (rawTabs[SHEET_TABS.catatan] ?? []).slice(1);
  const notes: HrNote[] = [];
  noteRows.forEach((row, idx) => {
    const employeeId = String(row?.[1] ?? '').trim();
    const isiCatatan = String(row?.[4] ?? '').trim();
    if (!employeeId || !isiCatatan) return;

    notes.push({
      id: String(row?.[0] ?? '').trim() || `NOTE-SHEET-${idx + 1}`,
      employeeId,
      tanggal: normalizeExcelDate(row?.[2] ?? '') || new Date().toISOString().slice(0, 10),
      jenis: normalizeNoteType(row?.[3]),
      isiCatatan,
    });
  });

  // 6. Parse Omset Cabang (Aa Mart & Berkah Mart)
  const omsetRows = (rawTabs[SHEET_TABS.omset] ?? []).slice(1);
  const branchRevenues: BranchRevenueRecord[] = [];
  omsetRows.forEach((row, idx) => {
    const tanggal = normalizeExcelDate(row?.[2] ?? '');
    const omset = Math.max(0, Math.round(parseNumericCell(row?.[3], 0)));
    if (!tanggal && omset === 0) return;

    branchRevenues.push({
      id: String(row?.[0] ?? '').trim() || `OMSET-SHEET-${idx + 1}`,
      cabang: normalizeRetailBranch(row?.[1]),
      tanggal: tanggal || new Date().toISOString().slice(0, 10),
      omset,
      catatan: String(row?.[4] ?? '').trim() || '-',
    });
  });

  // 7. Parse Pelamar / Rekrutmen
  const pelamarRows = (rawTabs[SHEET_TABS.pelamar] ?? []).slice(1);
  const applicants: ApplicantRecord[] = [];
  pelamarRows.forEach((row, idx) => {
    const namaPelamar = String(row?.[2] ?? '').trim();
    if (!namaPelamar || namaPelamar === '#REF!') return;
    const hasilSeleksi = normalizeApplicantDecision(row?.[9]);

    applicants.push({
      id: String(row?.[0] ?? '').trim() || `PEL-SHEET-${idx + 1}`,
      tanggal:
        parseIndonesianDateText(row?.[1]) || new Date().toISOString().slice(0, 10),
      namaPelamar,
      noTelp: String(row?.[3] ?? '').trim(),
      melamarVia: String(row?.[4] ?? '').trim() || 'Lainnya',
      alamat: String(row?.[5] ?? '').trim() || '-',
      posisiDilamar: String(row?.[6] ?? '').trim() || 'Staff',
      kebutuhan: normalizeApplicantBranch(row?.[7]),
      tahapSeleksi: normalizeApplicantStage(row?.[8]),
      hasilSeleksi,
      alasanCatatan: String(row?.[10] ?? '').trim(),
      statusKaryawan: normalizeApplicantStatus(row?.[11], hasilSeleksi),
    });
  });

  // 8. Parse Slip Gaji
  const slipRows = (rawTabs[SHEET_TABS.slipGaji] ?? []).slice(1);
  const payrollSlips: PayrollSlipRecord[] = [];
  slipRows.forEach((row, idx) => {
    const namaKaryawan = String(row?.[3] ?? '').trim();
    if (!namaKaryawan) return;

    const customBonuses = parseCustomPayrollBonuses(row?.[49]);

    const slipBase: PayrollSlipRecord = {
      id: String(row?.[0] ?? '').trim() || `SLIP-SHEET-${idx + 1}`,
      periode: String(row?.[1] ?? '').trim() || '2026-11',
      kategoriSlip: normalizePayrollCategory(row?.[2]),
      namaKaryawan,
      posisi: String(row?.[4] ?? '').trim() || 'Staff',
      divisi: normalizePayrollDivision(row?.[5]),
      targetOmset: Math.round(parseNumericCell(row?.[6], 0)),
      achievementTotal: Math.round(parseNumericCell(row?.[7], 0)),
      achievementPersen: parseNumericCell(row?.[8], 0),
      targetPesanan: Math.round(parseNumericCell(row?.[9], 0)),
      jumlahPesanan: Math.round(parseNumericCell(row?.[10], 0)),
      pesananPersen: parseNumericCell(row?.[11], 0),
      achievementHarianFullLabel: String(row?.[12] ?? '').trim(),
      gajiPokokBulanan: Math.round(parseNumericCell(row?.[13], 0)),
      hariStandar: Math.max(1, Math.round(parseNumericCell(row?.[14], 26))),
      hariMasuk: parseNumericCell(row?.[15], 0),
      gajiPokokProrate: Math.round(parseNumericCell(row?.[16], 0)),
      trainingHari: parseNumericCell(row?.[17], 0),
      trainingNominal: Math.round(parseNumericCell(row?.[18], 0)),
      trainingIncludedInTotal: String(row?.[19] ?? 'YA').trim().toUpperCase() !== 'TIDAK',
      offInHari: parseNumericCell(row?.[20], 0),
      offInNominal: Math.round(parseNumericCell(row?.[21], 0)),
      offInIncludedInTotal: String(row?.[22] ?? 'YA').trim().toUpperCase() !== 'TIDAK',
      lemburTarifPerJam: Math.round(parseNumericCell(row?.[23], 0)),
      lemburJam: parseNumericCell(row?.[24], 0),
      lemburNominal: Math.round(parseNumericCell(row?.[25], 0)),
      insentifLeader: Math.round(parseNumericCell(row?.[26], 0)),
      insentifKehadiran: Math.round(parseNumericCell(row?.[27], 0)),
      tunjanganKasir: Math.round(parseNumericCell(row?.[28], 0)),
      bonusAchievementTarget: Math.round(parseNumericCell(row?.[29], 0)),
      bonusPesananBase: Math.round(parseNumericCell(row?.[30], 0)),
      bonusPesanan: Math.round(parseNumericCell(row?.[31], 0)),
      bonusWhatsappBase: Math.round(parseNumericCell(row?.[32], 0)),
      bonusWhatsappPersen: parseNumericCell(row?.[33], 0),
      bonusWhatsapp: Math.round(parseNumericCell(row?.[34], 0)),
      bonusPerforma: Math.round(parseNumericCell(row?.[35], 0)),
      tunjanganMasaKerjaLabel: String(row?.[36] ?? '').trim(),
      tunjanganMasaKerjaNominal: Math.round(parseNumericCell(row?.[37], 0)),
      bonusAdminNominal: Math.round(parseNumericCell(row?.[38], 0)),
      bonusKinerjaLain: Math.round(parseNumericCell(row?.[39], 0)),
      customBonuses: customBonuses.length > 0 ? customBonuses : undefined,
      totalKasbon: Math.round(parseNumericCell(row?.[40], 0)),
      potonganKasbon: Math.round(parseNumericCell(row?.[41], 0)),
      sisaKasbon: Math.round(parseNumericCell(row?.[42], 0)),
      potonganLainNominal: Math.round(parseNumericCell(row?.[43], 0)),
      potonganLainKeterangan: String(row?.[44] ?? '').trim(),
      totalDiterima: Math.round(parseNumericCell(row?.[45], 0)),
      catatan: String(row?.[46] ?? '').trim(),
      emailPenerima: String(row?.[47] ?? '').trim() || undefined,
      noWaPenerima: String(row?.[48] ?? '').trim() || undefined,
    };

    if (slipBase.totalDiterima === 0) {
      slipBase.totalDiterima = calculatePayrollBreakdown(slipBase).totalDiterima;
    }

    payrollSlips.push(slipBase);
  });

  return {
    employees,
    transactions,
    notes,
    attendance,
    attendanceStandardTime,
    branchRevenues,
    branchTargets,
    applicants,
    payrollSlips,
    payrollWaTemplate,
    payrollBonusPresets,
  };
}

export function computeDatasetFingerprint(dataset: HrisDataset): string {
  return JSON.stringify({
    employees: dataset.employees.map((e) => ({
      id: e.id,
      nama: e.nama,
      posisi: e.posisi,
      jabatan: e.jabatan,
      jabatanShift: e.jabatanShift,
      cabang: e.cabang,
      penempatan: e.penempatan,
      email: e.email,
      noTelp: e.noTelp ?? '',
      tanggalLahir: e.tanggalLahir,
      tanggalBergabung: e.tanggalBergabung,
      masaKontrakMulai: e.masaKontrakMulai,
      masaKontrakSelesai: e.masaKontrakSelesai,
      statusAktif: e.statusAktif,
      nilaiKinerja: e.nilaiKinerja,
      foto: e.foto ? e.foto.slice(0, 64) : '',
    })),
    transactions: dataset.transactions.map((t) => ({
      id: t.id,
      dompet: normalizeFinanceWallet(t.dompet),
      tanggal: t.tanggal,
      jenis: t.jenis,
      kategori: t.kategori,
      nominal: t.nominal,
      keterangan: t.keterangan,
    })),
    notes: dataset.notes,
    attendance: dataset.attendance.map((a) => ({
      id: a.id,
      employeeId: a.employeeId,
      nama: a.nama,
      tanggal: a.tanggal,
      jamMasuk: a.jamMasuk,
      jamPulang: a.jamPulang,
      jamMasukStandar: a.jamMasukStandar,
      shift: a.shift ?? 'Standar',
      status: a.status,
      telatMenit: a.telatMenit,
    })),
    attendanceStandardTime: dataset.attendanceStandardTime,
    branchRevenues: dataset.branchRevenues,
    branchTargets: dataset.branchTargets,
    applicants: (dataset.applicants ?? []).map((a) => ({
      id: a.id,
      tanggal: a.tanggal,
      namaPelamar: a.namaPelamar,
      noTelp: a.noTelp,
      melamarVia: a.melamarVia,
      alamat: a.alamat,
      posisiDilamar: a.posisiDilamar,
      kebutuhan: a.kebutuhan,
      tahapSeleksi: a.tahapSeleksi,
      hasilSeleksi: a.hasilSeleksi,
      alasanCatatan: a.alasanCatatan,
      statusKaryawan: a.statusKaryawan,
    })),
    payrollSlips: (dataset.payrollSlips ?? []).map((s) => ({
      id: s.id,
      periode: s.periode,
      kategoriSlip: s.kategoriSlip,
      namaKaryawan: s.namaKaryawan,
      posisi: s.posisi,
      divisi: s.divisi,
      gajiPokokBulanan: s.gajiPokokBulanan,
      hariMasuk: s.hariMasuk,
      gajiPokokProrate: s.gajiPokokProrate,
      trainingNominal: s.trainingNominal,
      trainingIncludedInTotal: s.trainingIncludedInTotal,
      offInNominal: s.offInNominal,
      offInIncludedInTotal: s.offInIncludedInTotal,
      lemburNominal: s.lemburNominal,
      insentifLeader: s.insentifLeader,
      insentifKehadiran: s.insentifKehadiran,
      tunjanganKasir: s.tunjanganKasir,
      bonusAchievementTarget: s.bonusAchievementTarget,
      bonusPesanan: s.bonusPesanan,
      bonusWhatsapp: s.bonusWhatsapp,
      bonusPerforma: s.bonusPerforma,
      tunjanganMasaKerjaNominal: s.tunjanganMasaKerjaNominal,
      bonusAdminNominal: s.bonusAdminNominal,
      bonusKinerjaLain: s.bonusKinerjaLain,
      customBonuses: sanitizeCustomPayrollBonuses(s.customBonuses),
      potonganKasbon: s.potonganKasbon,
      sisaKasbon: s.sisaKasbon,
      potonganLainNominal: s.potonganLainNominal,
      totalDiterima: s.totalDiterima,
      catatan: s.catatan,
      emailPenerima: s.emailPenerima ?? '',
      noWaPenerima: s.noWaPenerima ?? '',
    })),
    payrollWaTemplate: (dataset.payrollWaTemplate ?? DEFAULT_WA_PAYROLL_TEMPLATE).replace(
      /\r\n/g,
      '\n'
    ),
    payrollBonusPresets:
      dataset.payrollBonusPresets !== undefined
        ? normalizePayrollBonusPresets(dataset.payrollBonusPresets, false)
        : [...DEFAULT_PAYROLL_BONUS_PRESETS],
  });
}
