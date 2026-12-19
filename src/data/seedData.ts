import type {
  AttendanceRecord,
  BranchRevenueRecord,
  BranchTargetMap,
  Employee,
  HrNote,
  Transaction,
} from '../types/hris';
import { evaluateAttendance } from '../utils/hrisLogic';
export { createInitialApplicants } from './applicantSeed';
export { createInitialPayrollSlips } from './payrollSeed';

function offsetMonthDate(monthsAgo: number, day: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
  const maxDays = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(
    day,
    Math.min(
      maxDays,
      now.getMonth() === target.getMonth() && now.getFullYear() === target.getFullYear()
        ? Math.max(1, now.getDate())
        : maxDays
    )
  );
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(safeDay).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialEmployees(): Employee[] {
  return [
    {
      id: 'EMP-001',
      nama: 'Andi Wijaya',
      posisi: 'Finance & Accounting',
      jabatan: 'Finance & Tax Specialist',
      jabatanShift: 'Finance & Tax Specialist · Finance & Accounting',
      cabang: 'Konveksi',
      penempatan: 'Unit Keuangan Pusat',
      email: 'andi.wijaya@hrqia.co.id',
      tanggalLahir: '1994-05-18',
      tanggalBergabung: '2023-03-01',
      masaKontrakMulai: '2026-01-01',
      masaKontrakSelesai: '2027-06-30',
      statusAktif: 'Aktif',
      nilaiKinerja: 92,
    },
    {
      id: 'EMP-002',
      nama: 'Siti Nurhaliza',
      posisi: 'Human Capital',
      jabatan: 'People Operations Lead',
      jabatanShift: 'People Operations Lead · Human Capital',
      cabang: 'Aa Mart',
      penempatan: 'Operasional Toko Aa Mart',
      email: 'siti.nurhaliza@hrqia.co.id',
      tanggalLahir: '1992-09-12',
      tanggalBergabung: '2022-01-15',
      masaKontrakMulai: '2025-07-01',
      masaKontrakSelesai: '2027-12-31',
      statusAktif: 'Aktif',
      nilaiKinerja: 95,
    },
    {
      id: 'EMP-003',
      nama: 'Budi Santoso',
      posisi: 'Operations',
      jabatan: 'Supervisor Operasional',
      jabatanShift: 'Supervisor Operasional · Operations',
      cabang: 'Konveksi',
      penempatan: 'Lini Produksi Konveksi',
      email: 'budi.santoso@hrqia.co.id',
      tanggalLahir: '1991-11-04',
      tanggalBergabung: '2023-08-10',
      masaKontrakMulai: '2026-02-01',
      masaKontrakSelesai: '2027-02-01',
      statusAktif: 'Aktif',
      nilaiKinerja: 82,
    },
    {
      id: 'EMP-004',
      nama: 'Dewi Lestari',
      posisi: 'Marketing & Brand',
      jabatan: 'Digital Marketing Specialist',
      jabatanShift: 'Digital Marketing Specialist · Marketing & Brand',
      cabang: 'Berkah Mart',
      penempatan: 'Pemasaran & Promo Berkah Mart',
      email: 'dewi.lestari@hrqia.co.id',
      tanggalLahir: '1996-02-27',
      tanggalBergabung: '2024-04-01',
      masaKontrakMulai: '2026-04-01',
      masaKontrakSelesai: '2027-03-31',
      statusAktif: 'Aktif',
      nilaiKinerja: 88,
    },
    {
      id: 'EMP-005',
      nama: 'Rizky Pratama',
      posisi: 'Technology & Infra',
      jabatan: 'IT Support Engineer',
      jabatanShift: 'IT Support Engineer · Technology & Infra',
      cabang: 'Aa Mart',
      penempatan: 'Sistem Kasir & POS Aa Mart',
      email: 'rizky.pratama@hrqia.co.id',
      tanggalLahir: '1997-07-09',
      tanggalBergabung: '2024-09-15',
      masaKontrakMulai: '2026-03-15',
      masaKontrakSelesai: '2027-01-15',
      statusAktif: 'Aktif',
      nilaiKinerja: 74,
    },
    {
      id: 'EMP-006',
      nama: 'Nadia Kusuma',
      posisi: 'General Affairs',
      jabatan: 'Admin General Affair',
      jabatanShift: 'Admin General Affair · General Affairs',
      cabang: 'Berkah Mart',
      penempatan: 'Administrasi Toko Berkah Mart',
      email: 'nadia.kusuma@hrqia.co.id',
      tanggalLahir: '1998-12-03',
      tanggalBergabung: '2025-02-01',
      masaKontrakMulai: '2026-02-01',
      masaKontrakSelesai: '2027-01-10',
      statusAktif: 'Aktif',
      nilaiKinerja: 68,
    },
    {
      id: 'EMP-007',
      nama: 'Fajar Hidayat',
      posisi: 'Supply Chain',
      jabatan: 'Staff Logistik & Kurir',
      jabatanShift: 'Staff Logistik & Kurir · Supply Chain',
      cabang: 'Konveksi',
      penempatan: 'Gudang Bahan Konveksi',
      email: 'fajar.hidayat@hrqia.co.id',
      tanggalLahir: '1995-03-21',
      tanggalBergabung: '2023-11-01',
      masaKontrakMulai: '2025-11-01',
      masaKontrakSelesai: '2026-10-31',
      statusAktif: 'Nonaktif',
      nilaiKinerja: 76,
    },
  ];
}

export function createInitialTransactions(): Transaction[] {
  return [
    {
      id: 'TX-1001',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(3, 2),
      jenis: 'Pemasukan',
      kategori: 'Top Up Kas',
      nominal: 8500000,
      keterangan: 'Pengisian saldo awal Petty Cash Q3/Q4',
    },
    {
      id: 'TX-1002',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(3, 14),
      jenis: 'Pengeluaran',
      kategori: 'ATK & Perlengkapan',
      nominal: 1450000,
      keterangan: 'Pembelian kertas A4, tinta printer, dan map arsip HRD',
    },
    {
      id: 'TX-1003',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(3, 22),
      jenis: 'Pengeluaran',
      kategori: 'Konsumsi Rapat',
      nominal: 980000,
      keterangan: 'Konsumsi Townhall & evaluasi bulanan tim',
    },
    {
      id: 'TX-1004',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(2, 3),
      jenis: 'Pemasukan',
      kategori: 'Top Up Kas',
      nominal: 6000000,
      keterangan: 'Alokasi anggaran operasional HRD & GA',
    },
    {
      id: 'TX-1005',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(2, 11),
      jenis: 'Pengeluaran',
      kategori: 'Transport & Kurir',
      nominal: 1120000,
      keterangan: 'Pengiriman kontrak kerja & dokumen legalitas',
    },
    {
      id: 'TX-1006',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(2, 24),
      jenis: 'Pengeluaran',
      kategori: 'Maintenance Kantor',
      nominal: 2350000,
      keterangan: 'Servis berkala 4 unit AC ruang operasional',
    },
    {
      id: 'TX-1007',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(1, 2),
      jenis: 'Pemasukan',
      kategori: 'Top Up Kas',
      nominal: 7500000,
      keterangan: 'Replenish Petty Cash bulanan dari Finance Pusat',
    },
    {
      id: 'TX-1008',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(1, 9),
      jenis: 'Pengeluaran',
      kategori: 'Rekrutmen & Onboarding',
      nominal: 1850000,
      keterangan: 'Welcome kit karyawan baru & biaya psikotes',
    },
    {
      id: 'TX-1009',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(1, 18),
      jenis: 'Pengeluaran',
      kategori: 'Konsumsi Rapat',
      nominal: 1240000,
      keterangan: 'Jamuan wawancara kandidat & rapat manajerial',
    },
    {
      id: 'TX-1010',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(0, 1),
      jenis: 'Pemasukan',
      kategori: 'Top Up Kas',
      nominal: 6500000,
      keterangan: 'Pengisian Petty Cash bulan berjalan',
    },
    {
      id: 'TX-1011',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(0, 4),
      jenis: 'Pengeluaran',
      kategori: 'ATK & Perlengkapan',
      nominal: 875000,
      keterangan: 'Stok alat tulis, ID card holder, dan materai',
    },
    {
      id: 'TX-1012',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(0, 7),
      jenis: 'Pengeluaran',
      kategori: 'Kesehatan & P3K',
      nominal: 640000,
      keterangan: 'Restock kotak P3K dan vitamin tim operasional',
    },
    {
      id: 'TX-1013',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(0, 10),
      jenis: 'Pengeluaran',
      kategori: 'Transport & Kurir',
      nominal: 425000,
      keterangan: 'Reimburse transportasi kunjungan dinas klien',
    },
    {
      id: 'TX-1014',
      dompet: 'Petty Cash',
      tanggal: offsetMonthDate(0, 12),
      jenis: 'Pengeluaran',
      kategori: 'Konsumsi Rapat',
      nominal: 790000,
      keterangan: 'Snack & makan siang pelatihan internal SOP',
    },
    {
      id: 'TX-2001',
      dompet: 'Uang Denda',
      tanggal: offsetMonthDate(1, 15),
      jenis: 'Pemasukan',
      kategori: 'Denda Keterlambatan',
      nominal: 450000,
      keterangan: 'Akumulasi denda keterlambatan shift bulan lalu',
    },
    {
      id: 'TX-2002',
      dompet: 'Uang Denda',
      tanggal: offsetMonthDate(1, 25),
      jenis: 'Pengeluaran',
      kategori: 'Konsumsi Tim',
      nominal: 250000,
      keterangan: 'Traktir makan siang bersama tim dari kas denda',
    },
    {
      id: 'TX-2003',
      dompet: 'Uang Denda',
      tanggal: offsetMonthDate(0, 8),
      jenis: 'Pemasukan',
      kategori: 'Denda SOP / Seragam',
      nominal: 325000,
      keterangan: 'Setoran denda kedisiplinan karyawan periode berjalan',
    },
    {
      id: 'TX-3001',
      dompet: 'Uang Shodaqoh',
      tanggal: offsetMonthDate(1, 5),
      jenis: 'Pemasukan',
      kategori: 'Infaq / Shodaqoh Karyawan',
      nominal: 1200000,
      keterangan: 'Kotak shodaqoh Jumat & infaq sukarela tim HRQIA',
    },
    {
      id: 'TX-3002',
      dompet: 'Uang Shodaqoh',
      tanggal: offsetMonthDate(1, 20),
      jenis: 'Pengeluaran',
      kategori: 'Bantuan Sosial & Yatim',
      nominal: 750000,
      keterangan: 'Penyaluran santunan anak yatim sekitar toko Aa Mart',
    },
    {
      id: 'TX-3003',
      dompet: 'Uang Shodaqoh',
      tanggal: offsetMonthDate(0, 6),
      jenis: 'Pemasukan',
      kategori: 'Shodaqoh Perusahaan',
      nominal: 1000000,
      keterangan: 'Alokasi dana shodaqoh rutin bulanan manajemen',
    },
  ];
}
export function createInitialNotes(): HrNote[] {
  return [
    {
      id: 'NOTE-01',
      employeeId: 'EMP-001',
      tanggal: offsetMonthDate(0, 3),
      jenis: 'Apresiasi',
      isiCatatan: 'Menyelesaikan rekonsiliasi pajak dan laporan kas sebelum tenggat waktu.',
    },
    {
      id: 'NOTE-02',
      employeeId: 'EMP-002',
      tanggal: offsetMonthDate(0, 5),
      jenis: 'Apresiasi',
      isiCatatan: 'Inisiatif menyusun modul onboarding digital untuk karyawan baru.',
    },
    {
      id: 'NOTE-03',
      employeeId: 'EMP-003',
      tanggal: offsetMonthDate(0, 6),
      jenis: 'Evaluasi',
      isiCatatan: 'Perlu peningkatan koordinasi handover shift pagi ke tim logistik.',
    },
    {
      id: 'NOTE-04',
      employeeId: 'EMP-004',
      tanggal: offsetMonthDate(0, 8),
      jenis: 'Apresiasi',
      isiCatatan: 'Kampanye employer branding melampaui target pelamar berkualitas sebesar 25%.',
    },
    {
      id: 'NOTE-05',
      employeeId: 'EMP-005',
      tanggal: offsetMonthDate(0, 4),
      jenis: 'Peringatan',
      isiCatatan: 'Terlambat hadir dua kali berturut-turut tanpa konfirmasi awal ke supervisor.',
    },
    {
      id: 'NOTE-06',
      employeeId: 'EMP-005',
      tanggal: offsetMonthDate(0, 9),
      jenis: 'Izin',
      isiCatatan: 'Izin setengah hari untuk pengurusan perpanjangan dokumen kendaraan.',
    },
    {
      id: 'NOTE-07',
      employeeId: 'EMP-006',
      tanggal: offsetMonthDate(0, 7),
      jenis: 'Peringatan',
      isiCatatan: 'Keterlambatan berulang dan kelengkapan arsip vendor belum diperbarui.',
    },
    {
      id: 'NOTE-08',
      employeeId: 'EMP-006',
      tanggal: offsetMonthDate(0, 11),
      jenis: 'Evaluasi',
      isiCatatan: 'Coaching 1-on-1 terkait manajemen waktu dan prioritas harian.',
    },
  ];
}

export function createInitialAttendance(employees: Employee[]): AttendanceRecord[] {
  const rawSamples: Array<{ empId: string; day: number; masuk: string; pulang: string }> = [
    { empId: 'EMP-001', day: 2, masuk: '07:52', pulang: '17:05' },
    { empId: 'EMP-001', day: 3, masuk: '07:58', pulang: '17:10' },
    { empId: 'EMP-001', day: 4, masuk: '07:50', pulang: '17:00' },
    { empId: 'EMP-002', day: 2, masuk: '07:45', pulang: '17:15' },
    { empId: 'EMP-002', day: 3, masuk: '07:55', pulang: '17:05' },
    { empId: 'EMP-002', day: 4, masuk: '07:59', pulang: '17:02' },
    { empId: 'EMP-003', day: 2, masuk: '07:56', pulang: '17:10' },
    { empId: 'EMP-003', day: 3, masuk: '08:14', pulang: '17:15' },
    { empId: 'EMP-003', day: 4, masuk: '07:54', pulang: '17:05' },
    { empId: 'EMP-004', day: 2, masuk: '08:22', pulang: '17:30' },
    { empId: 'EMP-004', day: 3, masuk: '08:28', pulang: '17:35' },
    { empId: 'EMP-004', day: 4, masuk: '08:42', pulang: '17:40' },
    { empId: 'EMP-005', day: 2, masuk: '08:25', pulang: '17:10' },
    { empId: 'EMP-005', day: 3, masuk: '08:32', pulang: '17:15' },
    { empId: 'EMP-005', day: 4, masuk: '07:57', pulang: '17:05' },
    { empId: 'EMP-006', day: 2, masuk: '08:18', pulang: '17:00' },
    { empId: 'EMP-006', day: 3, masuk: '08:35', pulang: '17:10' },
    { empId: 'EMP-006', day: 4, masuk: '08:22', pulang: '17:05' },
  ];

  return rawSamples.map((sample, idx) => {
    const emp = employees.find((e) => e.id === sample.empId)!;
    const standardTime = emp.jamMasukStandar || '08:00';
    const { status, telatMenit } = evaluateAttendance(sample.masuk, standardTime);
    return {
      id: `ATT-SEED-${idx + 1}`,
      employeeId: emp.id,
      nama: emp.nama,
      tanggal: offsetMonthDate(0, sample.day),
      jamMasuk: sample.masuk,
      jamPulang: sample.pulang,
      jamMasukStandar: standardTime,
      status,
      telatMenit,
    };
  });
}

export const DEFAULT_BRANCH_TARGETS: BranchTargetMap = {
  'Aa Mart': 150000000,
  'Berkah Mart': 125000000,
};

export function createInitialBranchRevenues(): BranchRevenueRecord[] {
  const days = [1, 2, 3, 4, 5, 6, 7];
  const aaMartValues = [4850000, 5240000, 4690000, 6120000, 5780000, 7150000, 6420000];
  const berkahMartValues = [3920000, 4310000, 4050000, 5180000, 4890000, 5950000, 5410000];

  const records: BranchRevenueRecord[] = [];
  days.forEach((day, idx) => {
    const tanggal = offsetMonthDate(0, day);
    records.push({
      id: `OMSET-AA-${day}`,
      cabang: 'Aa Mart',
      tanggal,
      omset: aaMartValues[idx] ?? 5000000,
      catatan: idx === 5 ? 'Akhir pekan ramai promo sembako' : 'Penjualan kasir harian Shift Pagi & Sore',
    });
    records.push({
      id: `OMSET-BM-${day}`,
      cabang: 'Berkah Mart',
      tanggal,
      omset: berkahMartValues[idx] ?? 4200000,
      catatan: idx === 5 ? 'Borongan stok grosir mitra warung' : 'Penjualan toko grosir & eceran harian',
    });
  });

  return records;
}

