import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  Clock,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Store,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BRANCH_NAMES,
  type AttendanceRecord,
  type BranchName,
  type BranchRevenueRecord,
  type BranchTargetMap,
  type Employee,
  type EmployeeStatus,
  type HrNote,
  type NoteType,
  type PerformanceBreakdown,
  type RetailBranchName,
} from '../types/hris';
import {
  calculateBranchRevenueSummary,
  formatDateId,
  formatRupiah,
  getContractSummary,
  isRetailBranch,
  summarizeBranches,
} from '../utils/hrisLogic';
import { getInitials, resizeImageFileToDataUrl } from '../utils/imageUtils';
import { BranchRevenuePanel } from './BranchRevenuePanel';

interface EmployeesViewProps {
  employees: Employee[];
  notes: HrNote[];
  attendance: AttendanceRecord[];
  performances: PerformanceBreakdown[];
  branchRevenues: BranchRevenueRecord[];
  branchTargets: BranchTargetMap;
  onSaveEmployee: (emp: Employee, isEdit: boolean) => void;
  onDeleteEmployee: (id: string) => void;
  onAddNote: (note: Omit<HrNote, 'id'>) => void;
  onDeleteNote: (id: string) => void;
  onUpdatePerformanceScore: (employeeId: string, score: number) => void;
  onAddBranchRevenue: (record: Omit<BranchRevenueRecord, 'id'>) => void;
  onDeleteBranchRevenue: (id: string) => void;
  onUpdateBranchTarget: (cabang: RetailBranchName, newTarget: number) => void;
}

type MasterSubTab = 'karyawan' | 'cabang';

const BRANCH_META: Record<
  BranchName,
  { number: string; category: string; description: string }
> = {
  Konveksi: {
    number: 'Cabang 01',
    category: 'Produksi & Garment',
    description: 'Unit produksi konveksi, jahit, QC, serta distribusi barang jadi.',
  },
  'Aa Mart': {
    number: 'Cabang 02',
    category: 'Retail & Minimarket',
    description: 'Unit usaha retail harian, kasir POS, dan operasional minimarket.',
  },
  'Berkah Mart': {
    number: 'Cabang 03',
    category: 'Retail & Grosir',
    description: 'Unit usaha toko grosir, stok barang, dan layanan pelanggan.',
  },
};

export function EmployeesView({
  employees,
  notes,
  attendance,
  performances,
  branchRevenues,
  branchTargets,
  onSaveEmployee,
  onDeleteEmployee,
  onAddNote,
  onDeleteNote,
  onUpdatePerformanceScore,
  onAddBranchRevenue,
  onDeleteBranchRevenue,
  onUpdateBranchTarget,
}: EmployeesViewProps) {
  const [subTab, setSubTab] = useState<MasterSubTab>('karyawan');
  const [selectedBranch, setSelectedBranch] = useState<BranchName>('Konveksi');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EmployeeStatus>('all');
  const [branchFilter, setBranchFilter] = useState<'all' | BranchName>('all');

  // Employee form modal state (Master Data — no jamMasukStandar)
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [empId, setEmpId] = useState('');
  const [empNama, setEmpNama] = useState('');
  const [empCabang, setEmpCabang] = useState<BranchName>('Konveksi');
  const [empPosisi, setEmpPosisi] = useState('');
  const [empJabatan, setEmpJabatan] = useState('');
  const [empPenempatan, setEmpPenempatan] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empNoTelp, setEmpNoTelp] = useState('');
  const [empTanggalLahir, setEmpTanggalLahir] = useState('');
  const [empTanggalBergabung, setEmpTanggalBergabung] = useState('');
  const [empKontrakMulai, setEmpKontrakMulai] = useState('');
  const [empKontrakSelesai, setEmpKontrakSelesai] = useState('');
  const [empStatus, setEmpStatus] = useState<EmployeeStatus>('Aktif');
  const [empFoto, setEmpFoto] = useState<string | undefined>(undefined);
  const [empError, setEmpError] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Employee detail + performance modal (opened on clicking employee name)
  const [detailEmpId, setDetailEmpId] = useState<string | null>(null);

  // HRD Notes modal state
  const [noteTargetEmpId, setNoteTargetEmpId] = useState<string | null>(null);
  const [noteTanggal, setNoteTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [noteJenis, setNoteJenis] = useState<NoteType>('Apresiasi');
  const [noteIsi, setNoteIsi] = useState('');
  const [noteError, setNoteError] = useState('');

  const branchSummaries = useMemo(
    () => summarizeBranches(performances),
    [performances]
  );

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      if (statusFilter !== 'all' && emp.statusAktif !== statusFilter) return false;
      if (branchFilter !== 'all' && emp.cabang !== branchFilter) return false;
      if (
        q &&
        !emp.nama.toLowerCase().includes(q) &&
        !emp.id.toLowerCase().includes(q) &&
        !emp.jabatan.toLowerCase().includes(q) &&
        !emp.posisi.toLowerCase().includes(q) &&
        !emp.cabang.toLowerCase().includes(q) &&
        !emp.penempatan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [employees, searchQuery, statusFilter, branchFilter]);

  const branchEmployees = useMemo(
    () => employees.filter((emp) => emp.cabang === selectedBranch),
    [employees, selectedBranch]
  );

  const detailBreakdown = useMemo(() => {
    if (!detailEmpId) return null;
    return performances.find((p) => p.employee.id === detailEmpId) ?? null;
  }, [performances, detailEmpId]);

  const detailAttendance = useMemo(() => {
    if (!detailBreakdown) return [];
    const emp = detailBreakdown.employee;
    return attendance
      .filter(
        (rec) =>
          (rec.employeeId && rec.employeeId === emp.id) ||
          rec.nama.trim().toLowerCase() === emp.nama.trim().toLowerCase()
      )
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .slice(0, 5);
  }, [attendance, detailBreakdown]);

  const detailNotes = useMemo(() => {
    if (!detailEmpId) return [];
    return notes
      .filter((n) => n.employeeId === detailEmpId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .slice(0, 4);
  }, [notes, detailEmpId]);

  const noteTargetEmployee = useMemo(
    () => employees.find((e) => e.id === noteTargetEmpId) ?? null,
    [employees, noteTargetEmpId]
  );

  const targetEmployeeNotes = useMemo(() => {
    if (!noteTargetEmpId) return [];
    return notes
      .filter((n) => n.employeeId === noteTargetEmpId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [notes, noteTargetEmpId]);

  const openAddEmployeeModal = (defaultBranch?: BranchName) => {
    const nextNum = employees.length + 1;
    const today = new Date().toISOString().slice(0, 10);
    const nextYear = new Date(new Date().setFullYear(new Date().getFullYear() + 1))
      .toISOString()
      .slice(0, 10);

    setEditingId(null);
    setEmpId(`EMP-${String(nextNum).padStart(3, '0')}`);
    setEmpNama('');
    setEmpCabang(defaultBranch ?? 'Konveksi');
    setEmpPosisi('');
    setEmpJabatan('');
    setEmpPenempatan('');
    setEmpEmail('');
    setEmpNoTelp('');
    setEmpTanggalLahir('');
    setEmpTanggalBergabung(today);
    setEmpKontrakMulai(today);
    setEmpKontrakSelesai(nextYear);
    setEmpStatus('Aktif');
    setEmpFoto(undefined);
    setEmpError('');
    setEmpModalOpen(true);
  };

  const openEditEmployeeModal = (emp: Employee) => {
    setEditingId(emp.id);
    setEmpId(emp.id);
    setEmpNama(emp.nama);
    setEmpCabang(emp.cabang);
    setEmpPosisi(emp.posisi);
    setEmpJabatan(emp.jabatan);
    setEmpPenempatan(emp.penempatan);
    setEmpEmail(emp.email);
    setEmpNoTelp(emp.noTelp ?? '');
    setEmpTanggalLahir(emp.tanggalLahir);
    setEmpTanggalBergabung(emp.tanggalBergabung);
    setEmpKontrakMulai(emp.masaKontrakMulai);
    setEmpKontrakSelesai(emp.masaKontrakSelesai);
    setEmpStatus(emp.statusAktif);
    setEmpFoto(emp.foto);
    setEmpError('');
    setEmpModalOpen(true);
  };

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setEmpError('File foto harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 256);
      setEmpFoto(dataUrl);
      setEmpError('');
    } catch (err) {
      setEmpError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  };

  const handleEmployeeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedId = empId.trim();
    const trimmedNama = empNama.trim();
    const trimmedPosisi = empPosisi.trim();
    const trimmedJabatan = empJabatan.trim();
    const trimmedPenempatan = empPenempatan.trim();
    const trimmedEmail = empEmail.trim();

    if (
      !trimmedId ||
      !trimmedNama ||
      !trimmedPosisi ||
      !trimmedJabatan ||
      !trimmedPenempatan ||
      !trimmedEmail ||
      !empTanggalLahir ||
      !empTanggalBergabung ||
      !empKontrakMulai ||
      !empKontrakSelesai
    ) {
      setEmpError('Semua kolom profil dan tanggal kontrak karyawan wajib diisi.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmpError('Format alamat email tidak valid.');
      return;
    }

    if (empKontrakSelesai < empKontrakMulai) {
      setEmpError('Tanggal berakhir kontrak tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    if (!editingId && employees.some((item) => item.id.toLowerCase() === trimmedId.toLowerCase())) {
      setEmpError(`ID Karyawan ${trimmedId} sudah digunakan.`);
      return;
    }

    const existing = editingId ? employees.find((item) => item.id === editingId) : undefined;
    onSaveEmployee(
      {
        id: trimmedId,
        nama: trimmedNama,
        posisi: trimmedPosisi,
        jabatan: trimmedJabatan,
        jabatanShift: `${trimmedJabatan} · ${trimmedPosisi}`,
        cabang: empCabang,
        penempatan: trimmedPenempatan,
        email: trimmedEmail,
        noTelp: empNoTelp.trim() || undefined,
        tanggalLahir: empTanggalLahir,
        tanggalBergabung: empTanggalBergabung,
        masaKontrakMulai: empKontrakMulai,
        masaKontrakSelesai: empKontrakSelesai,
        foto: empFoto,
        statusAktif: empStatus,
        nilaiKinerja: existing?.nilaiKinerja ?? 80,
      },
      Boolean(editingId)
    );
    setEmpModalOpen(false);
  };

  const handleNoteSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!noteTargetEmpId) return;
    if (!noteTanggal) {
      setNoteError('Tanggal catatan wajib diisi.');
      return;
    }
    if (!noteIsi.trim()) {
      setNoteError('Isi catatan HRD tidak boleh kosong.');
      return;
    }

    setNoteError('');
    onAddNote({
      employeeId: noteTargetEmpId,
      tanggal: noteTanggal,
      jenis: noteJenis,
      isiCatatan: noteIsi.trim(),
    });
    setNoteIsi('');
  };

  const inputClass =
    'mt-1.5 w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20';

  const renderEmployeeRows = (list: Employee[], emptyMessage: string) => {
    if (list.length === 0) {
      return (
        <tr>
          <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
            {emptyMessage}
          </td>
        </tr>
      );
    }

    return list.map((emp) => {
      const empNotes = notes.filter((n) => n.employeeId === emp.id);
      const appreciationCnt = empNotes.filter((n) => n.jenis === 'Apresiasi').length;
      const warningCnt = empNotes.filter((n) => n.jenis === 'Peringatan').length;
      const contract = getContractSummary(emp.masaKontrakMulai, emp.masaKontrakSelesai);

      return (
        <tr key={emp.id} className="hover:bg-white/[0.02]">
          <td className="py-3.5 pr-3">
            <div className="flex items-center gap-2.5">
              {emp.foto ? (
                <img
                  src={emp.foto}
                  alt={`Foto ${emp.nama}`}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded-full border border-[#D4AF37]/40 object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/30 bg-[#1B1F2A] font-display text-xs font-bold text-[#E5C158]">
                  {getInitials(emp.nama)}
                </div>
              )}
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setDetailEmpId(emp.id)}
                  aria-label={`Lihat profil dan performa ${emp.nama}`}
                  className="text-left font-semibold text-[#F3D578] underline-offset-4 hover:text-[#FFE596] hover:underline"
                >
                  {emp.nama}
                </button>
                <p className="mt-0.5 max-w-[190px] truncate font-mono-num text-[11px] text-slate-400">
                  {emp.id} · {emp.email}
                </p>
              </div>
            </div>
          </td>

          <td className="px-2.5 py-3.5">
            <p className="font-medium text-slate-200">{emp.jabatan}</p>
            <p className="text-xs text-slate-400">{emp.posisi}</p>
          </td>

          <td className="px-2.5 py-3.5">
            <p className="font-medium text-[#E5C158]">{emp.cabang}</p>
            <p className="max-w-[165px] text-xs text-slate-400">{emp.penempatan}</p>
          </td>

          <td className="px-2.5 py-3.5">
            <p className="font-mono-num text-xs text-slate-200 whitespace-nowrap">
              {formatDateId(emp.masaKontrakMulai)} – {formatDateId(emp.masaKontrakSelesai)}
            </p>
            <p
              className={`mt-0.5 text-[11px] ${
                contract.isExpired
                  ? 'text-red-400'
                  : contract.isExpiringSoon
                    ? 'text-amber-300'
                    : 'text-slate-400'
              }`}
            >
              {contract.label}
            </p>
          </td>

          <td className="px-2.5 py-3.5 whitespace-nowrap">
            <span
              className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${
                emp.statusAktif === 'Aktif'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-600/50 bg-slate-700/30 text-slate-300'
              }`}
            >
              {emp.statusAktif}
            </span>
          </td>

          <td className="px-2.5 py-3.5 text-xs text-slate-400 whitespace-nowrap">
            {empNotes.length === 0 ? (
              <span className="text-slate-500">Belum ada catatan</span>
            ) : (
              <span>
                {empNotes.length} catatan
                {appreciationCnt > 0 ? ` · ${appreciationCnt} apresiasi` : ''}
                {warningCnt > 0 ? ` · ${warningCnt} peringatan` : ''}
              </span>
            )}
          </td>

          <td className="py-3.5 pl-2.5 text-right whitespace-nowrap">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setNoteTargetEmpId(emp.id);
                  setNoteError('');
                }}
                aria-label={`Catatan HRD ${emp.nama}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3140] bg-[#1A1E29] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#D4AF37]/40 hover:text-[#F3D578]"
              >
                <FileText className="h-3.5 w-3.5 text-[#E5C158]" />
                <span>Catatan HRD</span>
              </button>
              <button
                type="button"
                onClick={() => openEditEmployeeModal(emp)}
                aria-label={`Edit karyawan ${emp.nama}`}
                className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteEmployee(emp.id)}
                aria-label={`Hapus karyawan ${emp.nama}`}
                className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-red-500/15 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </td>
        </tr>
      );
    });
  };

  return (
    <div className="space-y-6">
      {/* Master Data Sub-Menu Switcher: Data Karyawan vs Data Cabang */}
      <div
        role="tablist"
        aria-label="Pilihan Master Data"
        className="inline-flex rounded-xl border border-[#242834] bg-[#141720] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'karyawan'}
          onClick={() => setSubTab('karyawan')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            subTab === 'karyawan'
              ? 'bg-[#D4AF37] font-semibold text-[#0A0B0E]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Data Karyawan ({employees.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'cabang'}
          onClick={() => setSubTab('cabang')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            subTab === 'cabang'
              ? 'bg-[#D4AF37] font-semibold text-[#0A0B0E]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Data Cabang ({BRANCH_NAMES.length})</span>
        </button>
      </div>

      {subTab === 'karyawan' ? (
        /* Data Karyawan View */
        <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Data Karyawan
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Klik nama karyawan untuk melihat detail profil lengkap dan performa kerjanya secara langsung.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap xl:shrink-0">
              <div className="relative min-w-[160px] flex-1 sm:w-44 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  aria-label="Cari karyawan"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, cabang..."
                  className="w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20"
                />
              </div>

              <select
                aria-label="Filter cabang karyawan"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value as 'all' | BranchName)}
                className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-200 focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="all">Semua Cabang</option>
                {BRANCH_NAMES.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter status karyawan"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | EmployeeStatus)}
                className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-200 focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="all">Semua Status</option>
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>

              <button
                type="button"
                onClick={() => openAddEmployeeModal()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158] whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-4 w-4" />
                <span>Tambah Karyawan</span>
              </button>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[800px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
                  <th className="py-3 pr-3">Karyawan</th>
                  <th className="px-2.5 py-3">Posisi & Jabatan</th>
                  <th className="px-2.5 py-3">Cabang & Penempatan</th>
                  <th className="px-2.5 py-3">Masa Kontrak</th>
                  <th className="px-2.5 py-3">Status</th>
                  <th className="px-2.5 py-3">Catatan HRD</th>
                  <th className="py-3 pl-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E222D]">
                {renderEmployeeRows(filteredEmployees, 'Tidak ada data karyawan yang sesuai.')}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* Data Cabang View: 1. Konveksi, 2. Aa Mart, 3. Berkah Mart */
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {branchSummaries.map((branch) => {
              const meta = BRANCH_META[branch.cabang];
              const isSelected = selectedBranch === branch.cabang;
              const retailSummary = isRetailBranch(branch.cabang)
                ? calculateBranchRevenueSummary(
                    branch.cabang,
                    branchRevenues,
                    branchTargets[branch.cabang] ?? 0
                  )
                : null;

              return (
                <button
                  key={branch.cabang}
                  type="button"
                  onClick={() => setSelectedBranch(branch.cabang)}
                  aria-pressed={isSelected}
                  className={`flex flex-col justify-between rounded-xl border p-5 text-left transition-colors ${
                    isSelected
                      ? 'border-[#D4AF37] bg-[#171A24]'
                      : 'border-[#242834] bg-[#141720] hover:border-[#D4AF37]/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] font-semibold text-[#E5C158]">
                        {meta.number}
                      </span>
                      <Store
                        className={`h-4 w-4 ${
                          isSelected ? 'text-[#E5C158]' : 'text-slate-400'
                        }`}
                      />
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold text-white">
                      {branch.cabang}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-[#E5C158]/90">
                      {meta.category}
                    </p>
                    <p className="mt-2 text-xs text-slate-400">{meta.description}</p>

                    {retailSummary && (
                      <div className="mt-3 rounded-lg border border-[#242834] bg-[#0D0F14] px-3 py-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Akumulasi Omset</span>
                          <span className="font-mono-num font-semibold text-[#F3D578]">
                            {formatRupiah(retailSummary.totalAkumulasi)}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500">
                            Target {formatRupiah(retailSummary.targetOmset)}
                          </span>
                          <span className="font-mono-num text-emerald-300">
                            {retailSummary.persentaseTarget}%
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#242834] pt-3 text-xs">
                    <span className="font-mono-num text-slate-200">
                      <strong className="text-white">{branch.activeEmployees}</strong> Aktif ·{' '}
                      {branch.totalEmployees} Total
                    </span>
                    <span className="font-mono-num font-semibold text-[#E5C158]">
                      Skor {branch.averageScore}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {isRetailBranch(selectedBranch) && (
            <BranchRevenuePanel
              cabang={selectedBranch}
              revenues={branchRevenues}
              targetOmset={branchTargets[selectedBranch] ?? 0}
              onAddRevenue={onAddBranchRevenue}
              onDeleteRevenue={onDeleteBranchRevenue}
              onUpdateTarget={onUpdateBranchTarget}
            />
          )}

          <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
            <div className="flex flex-col gap-3 border-b border-[#242834] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Daftar Karyawan Cabang {selectedBranch}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {BRANCH_META[selectedBranch].number} · {BRANCH_META[selectedBranch].category} · Menampilkan {branchEmployees.length} karyawan
                </p>
              </div>

              <button
                type="button"
                onClick={() => openAddEmployeeModal(selectedBranch)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158] whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-4 w-4" />
                <span>Tambah ke {selectedBranch}</span>
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[800px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
                    <th className="py-3 pr-3">Karyawan</th>
                    <th className="px-2.5 py-3">Posisi & Jabatan</th>
                    <th className="px-2.5 py-3">Cabang & Penempatan</th>
                    <th className="px-2.5 py-3">Masa Kontrak</th>
                    <th className="px-2.5 py-3">Status</th>
                    <th className="px-2.5 py-3">Catatan HRD</th>
                    <th className="py-3 pl-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E222D]">
                  {renderEmployeeRows(
                    branchEmployees,
                    `Belum ada karyawan di cabang ${selectedBranch}.`
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Employee Profile & Performance Modal (Triggered by clicking Employee Name) */}
      {detailBreakdown && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-emp-title"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-[#2C3140] bg-[#141720] shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#242834] px-6 py-5">
              <div className="flex items-center gap-4">
                {detailBreakdown.employee.foto ? (
                  <img
                    src={detailBreakdown.employee.foto}
                    alt={`Foto ${detailBreakdown.employee.nama}`}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 shrink-0 rounded-full border-2 border-[#D4AF37]/60 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#D4AF37]/50 bg-[#1B1F2A] font-display text-lg font-bold text-[#E5C158]">
                    {getInitials(detailBreakdown.employee.nama)}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3
                      id="detail-emp-title"
                      className="font-display text-xl font-bold text-white"
                    >
                      {detailBreakdown.employee.nama}
                    </h3>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                        detailBreakdown.employee.statusAktif === 'Aktif'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-600/50 bg-slate-700/30 text-slate-300'
                      }`}
                    >
                      {detailBreakdown.employee.statusAktif}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#E5C158]">
                    {detailBreakdown.employee.jabatan} · {detailBreakdown.employee.posisi}
                  </p>
                  <p className="mt-0.5 font-mono-num text-xs text-slate-400">
                    {detailBreakdown.employee.id} · Cabang {detailBreakdown.employee.cabang}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailEmpId(null)}
                aria-label="Tutup detail profil karyawan"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {/* Live Performance Summary */}
              <div className="rounded-xl border border-[#D4AF37]/30 bg-[#0E1015] p-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242834] pb-4">
                  <div className="flex items-center gap-2.5">
                    <Award className="h-5 w-5 text-[#E5C158]" />
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        Performa & Skor Efektivitas Kerja
                      </h4>
                      <p className="text-xs text-slate-400">
                        40% Kedisiplinan · 40% Nilai Kinerja · 20% Sikap HRD
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span
                        data-testid="detail-total-score"
                        className="font-mono-num text-3xl font-bold text-[#E5C158]"
                      >
                        {detailBreakdown.totalScore}
                      </span>
                      <span className="ml-1 text-xs text-slate-400">/ 100</span>
                    </div>
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                        detailBreakdown.badge === 'Sangat Efektif'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : detailBreakdown.badge === 'Cukup'
                            ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                            : 'border-red-500/30 bg-red-500/10 text-red-300'
                      }`}
                    >
                      {detailBreakdown.badge}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-[#242834] bg-[#141720] p-3.5">
                    <p className="text-xs text-slate-400">Kedisiplinan (40%)</p>
                    <p className="mt-1 font-mono-num text-xl font-bold text-white">
                      {detailBreakdown.disciplineScore}
                    </p>
                    <p className="mt-1 text-xs text-slate-400 tabular-nums">
                      {detailBreakdown.lateCount}x telat ({detailBreakdown.totalLateMinutes} mnt) · {detailBreakdown.attendanceCount} hadir
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#242834] bg-[#141720] p-3.5">
                    <p className="text-xs text-slate-400">Nilai Kinerja / Output (40%)</p>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        aria-label={`Ubah nilai kinerja ${detailBreakdown.employee.nama}`}
                        value={detailBreakdown.performanceScore}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isNaN(val)) {
                            onUpdatePerformanceScore(
                              detailBreakdown.employee.id,
                              Math.max(1, Math.min(100, val))
                            );
                          }
                        }}
                        className="w-20 rounded-md border border-[#2C3140] bg-[#0D0F14] px-2 py-1 font-mono-num text-base font-bold text-[#E5C158] focus:border-[#D4AF37] focus:outline-none"
                      />
                      <span className="text-xs text-slate-400">/ 100 (Edit HRD)</span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#242834] bg-[#141720] p-3.5">
                    <p className="text-xs text-slate-400">Catatan Sikap HRD (20%)</p>
                    <p className="mt-1 font-mono-num text-xl font-bold text-white">
                      {detailBreakdown.attitudeScore}
                    </p>
                    <p className="mt-1 text-xs text-slate-400 tabular-nums">
                      {detailBreakdown.appreciationCount} apresiasi · {detailBreakdown.warningCount} peringatan
                    </p>
                  </div>
                </div>
              </div>

              {/* Profile Details Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-lg border border-[#242834] bg-[#0E1015] p-3.5">
                  <Briefcase className="h-4 w-4 shrink-0 text-[#E5C158]" />
                  <div>
                    <p className="text-[11px] text-slate-400">Posisi & Jabatan</p>
                    <p className="text-sm font-medium text-slate-100">
                      {detailBreakdown.employee.posisi} — {detailBreakdown.employee.jabatan}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-lg border border-[#242834] bg-[#0E1015] p-3.5">
                  <MapPin className="h-4 w-4 shrink-0 text-[#E5C158]" />
                  <div>
                    <p className="text-[11px] text-slate-400">Cabang & Penempatan</p>
                    <p className="text-sm font-medium text-slate-100">
                      {detailBreakdown.employee.cabang} — {detailBreakdown.employee.penempatan}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-lg border border-[#242834] bg-[#0E1015] p-3.5">
                  <Mail className="h-4 w-4 shrink-0 text-[#E5C158]" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">Email</p>
                    <p className="truncate text-sm font-medium text-slate-100">
                      {detailBreakdown.employee.email}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-lg border border-[#242834] bg-[#0E1015] p-3.5">
                  <Phone className="h-4 w-4 shrink-0 text-[#E5C158]" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">Nomor WhatsApp</p>
                    <p className="truncate font-mono-num text-sm font-medium text-slate-100">
                      {detailBreakdown.employee.noTelp || 'Belum diisi'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-lg border border-[#242834] bg-[#0E1015] p-3.5">
                  <Calendar className="h-4 w-4 shrink-0 text-[#E5C158]" />
                  <div>
                    <p className="text-[11px] text-slate-400">Tanggal Lahir & Bergabung</p>
                    <p className="text-sm font-medium text-slate-100">
                      Lahir {formatDateId(detailBreakdown.employee.tanggalLahir)} · Gabung{' '}
                      {formatDateId(detailBreakdown.employee.tanggalBergabung)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-lg border border-[#242834] bg-[#0E1015] p-3.5 sm:col-span-2">
                  <Clock className="h-4 w-4 shrink-0 text-[#E5C158]" />
                  <div>
                    <p className="text-[11px] text-slate-400">Masa Kontrak Kerja</p>
                    <p className="text-sm font-medium text-slate-100">
                      {formatDateId(detailBreakdown.employee.masaKontrakMulai)} s/d{' '}
                      {formatDateId(detailBreakdown.employee.masaKontrakSelesai)}{' '}
                      <span className="ml-2 text-xs text-[#E5C158]">
                        ({getContractSummary(
                          detailBreakdown.employee.masaKontrakMulai,
                          detailBreakdown.employee.masaKontrakSelesai
                        ).label})
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Recent Attendance & HR Notes */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-[#242834] bg-[#0E1015] p-4">
                  <h5 className="text-xs font-semibold text-slate-300">
                    Riwayat Absensi Terbaru
                  </h5>
                  <div className="mt-3 space-y-2">
                    {detailAttendance.length === 0 ? (
                      <p className="text-xs text-slate-500">Belum ada data absensi.</p>
                    ) : (
                      detailAttendance.map((rec) => (
                        <div
                          key={rec.id}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="font-mono-num text-slate-300">
                            {formatDateId(rec.tanggal)} · {rec.jamMasuk}
                          </span>
                          <span
                            className={
                              rec.status === 'Tepat Waktu'
                                ? 'text-emerald-300'
                                : 'text-red-400'
                            }
                          >
                            {rec.status === 'Tepat Waktu'
                              ? 'Tepat Waktu'
                              : `Telat +${rec.telatMenit} mnt`}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-[#242834] bg-[#0E1015] p-4">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-semibold text-slate-300">
                      Catatan HRD Terbaru
                    </h5>
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = detailBreakdown.employee.id;
                        setDetailEmpId(null);
                        setNoteTargetEmpId(targetId);
                      }}
                      className="text-xs font-medium text-[#E5C158] hover:underline"
                    >
                      Kelola Catatan
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {detailNotes.length === 0 ? (
                      <p className="text-xs text-slate-500">Belum ada catatan HRD.</p>
                    ) : (
                      detailNotes.map((n) => (
                        <div key={n.id} className="text-xs">
                          <span className="font-semibold text-slate-200">{n.jenis}</span>
                          <span className="mx-1.5 text-slate-500">·</span>
                          <span className="text-slate-400">{formatDateId(n.tanggal)}</span>
                          <p className="mt-0.5 text-slate-300">{n.isiCatatan}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#242834] px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  const targetEmp = detailBreakdown.employee;
                  setDetailEmpId(null);
                  openEditEmployeeModal(targetEmp);
                }}
                className="rounded-lg border border-[#2C3140] bg-[#1A1E29] px-4 py-2 text-xs font-medium text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F3D578]"
              >
                Edit Profil
              </button>
              <button
                type="button"
                onClick={() => setDetailEmpId(null)}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Employee Modal (Master Data — WITHOUT Jam Masuk Standar) */}
      {empModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="emp-modal-title"
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl border border-[#2C3140] bg-[#141720] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#242834] px-6 py-4">
              <h3
                id="emp-modal-title"
                className="font-display text-lg font-semibold text-white"
              >
                {editingId ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                aria-label="Tutup form karyawan"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleEmployeeSubmit}
              className="flex-1 space-y-4 overflow-y-auto p-6"
              noValidate
            >
              {/* Photo Upload Row */}
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#242834] bg-[#0E1015] p-4">
                {empFoto ? (
                  <img
                    src={empFoto}
                    alt="Preview foto karyawan"
                    className="h-16 w-16 rounded-full border-2 border-[#D4AF37]/60 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#1B1F2A] font-display text-base font-bold text-[#E5C158]">
                    {empNama ? getInitials(empNama) : <Camera className="h-6 w-6" />}
                  </div>
                )}

                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-200">
                    Foto Profil Karyawan
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Unggah foto formal (JPG, PNG, WebP). Otomatis dioptimalkan untuk penyimpanan lokal.
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="hidden"
                      id="emp-photo-upload"
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-medium text-[#F3D578] hover:bg-[#D4AF37]/20"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{empFoto ? 'Ganti Foto' : 'Upload Foto'}</span>
                    </button>
                    {empFoto && (
                      <button
                        type="button"
                        onClick={() => setEmpFoto(undefined)}
                        className="rounded-lg border border-[#2C3140] px-3 py-1.5 text-xs text-slate-400 hover:text-red-400"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="emp-id" className="block text-xs font-medium text-slate-300">
                    ID Karyawan
                  </label>
                  <input
                    id="emp-id"
                    type="text"
                    value={empId}
                    onChange={(e) => setEmpId(e.target.value)}
                    disabled={Boolean(editingId)}
                    className={`${inputClass} font-mono-num disabled:opacity-50`}
                  />
                </div>
                <div>
                  <label htmlFor="emp-cabang" className="block text-xs font-medium text-slate-300">
                    Cabang
                  </label>
                  <select
                    id="emp-cabang"
                    value={empCabang}
                    onChange={(e) => setEmpCabang(e.target.value as BranchName)}
                    className={inputClass}
                  >
                    {BRANCH_NAMES.map((branch) => (
                      <option key={branch} value={branch}>
                        {branch}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="emp-status" className="block text-xs font-medium text-slate-300">
                    Status Aktif
                  </label>
                  <select
                    id="emp-status"
                    value={empStatus}
                    onChange={(e) => setEmpStatus(e.target.value as EmployeeStatus)}
                    className={inputClass}
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="emp-nama" className="block text-xs font-medium text-slate-300">
                    Nama Lengkap
                  </label>
                  <input
                    id="emp-nama"
                    type="text"
                    value={empNama}
                    onChange={(e) => setEmpNama(e.target.value)}
                    placeholder="Contoh: Rina Marlina"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="emp-email" className="block text-xs font-medium text-slate-300">
                    Email
                  </label>
                  <input
                    id="emp-email"
                    type="email"
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    placeholder="rina.marlina@hrqia.co.id"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="emp-no-telp" className="block text-xs font-medium text-slate-300">
                    Nomor WhatsApp (Opsional)
                  </label>
                  <input
                    id="emp-no-telp"
                    type="tel"
                    value={empNoTelp}
                    onChange={(e) => setEmpNoTelp(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="emp-posisi" className="block text-xs font-medium text-slate-300">
                    Posisi (Divisi)
                  </label>
                  <input
                    id="emp-posisi"
                    type="text"
                    value={empPosisi}
                    onChange={(e) => setEmpPosisi(e.target.value)}
                    placeholder="Contoh: Human Capital"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="emp-jabatan" className="block text-xs font-medium text-slate-300">
                    Jabatan
                  </label>
                  <input
                    id="emp-jabatan"
                    type="text"
                    value={empJabatan}
                    onChange={(e) => setEmpJabatan(e.target.value)}
                    placeholder="Contoh: HR Generalist"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="emp-penempatan" className="block text-xs font-medium text-slate-300">
                    Penempatan
                  </label>
                  <input
                    id="emp-penempatan"
                    type="text"
                    value={empPenempatan}
                    onChange={(e) => setEmpPenempatan(e.target.value)}
                    placeholder="Contoh: Outlet Berkah Mart 1"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="emp-tgl-lahir" className="block text-xs font-medium text-slate-300">
                    Tanggal Lahir
                  </label>
                  <input
                    id="emp-tgl-lahir"
                    type="date"
                    value={empTanggalLahir}
                    onChange={(e) => setEmpTanggalLahir(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="emp-tgl-gabung" className="block text-xs font-medium text-slate-300">
                    Tanggal Bergabung
                  </label>
                  <input
                    id="emp-tgl-gabung"
                    type="date"
                    value={empTanggalBergabung}
                    onChange={(e) => setEmpTanggalBergabung(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#242834] bg-[#0E1015] p-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="emp-kontrak-mulai" className="block text-xs font-medium text-[#E5C158]">
                    Masa Kontrak Mulai (Kalender)
                  </label>
                  <input
                    id="emp-kontrak-mulai"
                    type="date"
                    value={empKontrakMulai}
                    onChange={(e) => setEmpKontrakMulai(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="emp-kontrak-selesai" className="block text-xs font-medium text-[#E5C158]">
                    Masa Kontrak Berakhir (Kalender)
                  </label>
                  <input
                    id="emp-kontrak-selesai"
                    type="date"
                    value={empKontrakSelesai}
                    onChange={(e) => setEmpKontrakSelesai(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              {empError && (
                <p role="alert" className="text-xs font-medium text-red-400">
                  {empError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="rounded-lg border border-[#2C3140] bg-[#1A1E29] px-4 py-2 text-sm font-medium text-slate-300 hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
                >
                  {editingId ? 'Simpan Perubahan' : 'Simpan Karyawan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* HRD Notes Modal */}
      {noteTargetEmployee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-[#2C3140] bg-[#141720] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#242834] px-6 py-4">
              <div>
                <h3
                  id="note-modal-title"
                  className="font-display text-lg font-semibold text-white"
                >
                  Catatan HRD — {noteTargetEmployee.nama}
                </h3>
                <p className="text-xs text-slate-400">
                  {noteTargetEmployee.id} · {noteTargetEmployee.jabatan} ({noteTargetEmployee.cabang} — {noteTargetEmployee.penempatan})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoteTargetEmpId(null)}
                aria-label="Tutup catatan HRD"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <form
                onSubmit={handleNoteSubmit}
                className="space-y-3 rounded-lg border border-[#242834] bg-[#0E1015] p-4"
                noValidate
              >
                <p className="text-xs font-semibold text-[#E5C158]">
                  Tambah Catatan HRD Baru
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="note-tanggal" className="block text-xs font-medium text-slate-300">
                      Tanggal
                    </label>
                    <input
                      id="note-tanggal"
                      type="date"
                      value={noteTanggal}
                      onChange={(e) => setNoteTanggal(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="note-jenis" className="block text-xs font-medium text-slate-300">
                      Jenis Catatan
                    </label>
                    <select
                      id="note-jenis"
                      value={noteJenis}
                      onChange={(e) => setNoteJenis(e.target.value as NoteType)}
                      className={inputClass}
                    >
                      <option value="Apresiasi">Apresiasi (+10 Skor Sikap)</option>
                      <option value="Peringatan">Peringatan (-18 Skor Sikap)</option>
                      <option value="Evaluasi">Evaluasi</option>
                      <option value="Izin">Izin</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="note-isi" className="block text-xs font-medium text-slate-300">
                    Isi Catatan
                  </label>
                  <textarea
                    id="note-isi"
                    rows={2}
                    value={noteIsi}
                    onChange={(e) => setNoteIsi(e.target.value)}
                    placeholder="Tuliskan detail pencapaian, teguran, evaluasi, atau izin..."
                    className={inputClass}
                  />
                </div>
                {noteError && (
                  <p role="alert" className="text-xs font-medium text-red-400">
                    {noteError}
                  </p>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Simpan Catatan</span>
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-300">
                  Riwayat Catatan ({targetEmployeeNotes.length})
                </h4>
                {targetEmployeeNotes.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#2C3140] py-6 text-center text-sm text-slate-400">
                    Belum ada catatan HRD untuk karyawan ini.
                  </p>
                ) : (
                  targetEmployeeNotes.map((note) => {
                    const badgeClass =
                      note.jenis === 'Apresiasi'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : note.jenis === 'Peringatan'
                          ? 'border-red-500/30 bg-red-500/10 text-red-300'
                          : note.jenis === 'Evaluasi'
                            ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                            : 'border-slate-600/50 bg-slate-700/30 text-slate-300';
                    return (
                      <div
                        key={note.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[#242834] bg-[#0E1015] p-3.5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                            >
                              {note.jenis}
                            </span>
                            <span className="font-mono-num text-xs text-slate-400">
                              {formatDateId(note.tanggal)}
                            </span>
                          </div>
                          <p className="text-sm text-slate-200">{note.isiCatatan}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label={`Hapus catatan ${note.jenis}`}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
