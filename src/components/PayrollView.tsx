import { useMemo, useState, type FormEvent } from 'react';
import {
  Banknote,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  PAYROLL_CATEGORIES,
  PAYROLL_DIVISIONS,
  type ApplicantRecord,
  type CustomPayrollBonusItem,
  type Employee,
  type PayrollDivision,
  type PayrollSlipCategory,
  type PayrollSlipRecord,
} from '../types/hris';
import {
  buildSlipWhatsAppUrl,
  calculatePayrollBreakdown,
  DEFAULT_WA_PAYROLL_TEMPLATE,
  filterPayrollSlips,
  formatPayrollPeriodLabel,
  formatRupiah,
  isValidEmailAddress,
  normalizePayrollBonusPresets,
  resolveSlipContact,
  sanitizeCustomPayrollBonuses,
  summarizePayrollStats,
} from '../utils/hrisLogic';
import { exportPayrollToExcel } from '../utils/excelUtils';
import { downloadPayrollPdf } from '../utils/payrollPdf';
import { PayrollSlipPrintModal } from './PayrollSlipPrintModal';
import {
  SendPayrollSlipModal,
  type SendSlipEmailPayload,
} from './SendPayrollSlipModal';
import { WhatsappTemplateModal } from './WhatsappTemplateModal';

export interface BulkSlipEmailTarget {
  slip: PayrollSlipRecord;
  toEmail: string;
}

interface PayrollViewProps {
  payrollSlips: PayrollSlipRecord[];
  employees: Employee[];
  applicants: ApplicantRecord[];
  waTemplate: string;
  bonusPresets: string[];
  sentEmailBySlipId: Record<string, { to: string; sentAt: string }>;
  onSavePayrollSlip: (slip: PayrollSlipRecord, isEdit: boolean) => void;
  onLoadStarterPayrollSlips: () => void;
  onDeletePayrollSlip: (id: string) => void;
  onRequestSendEmail: (payload: SendSlipEmailPayload) => void;
  onRequestBulkSendEmail: (targets: BulkSlipEmailTarget[]) => void;
  onSaveSlipContact: (
    slip: PayrollSlipRecord,
    emailPenerima: string,
    noWaPenerima: string
  ) => void;
  onSaveWaTemplate: (template: string) => void;
  onSaveBonusPresets: (presets: string[]) => void;
}

const DEFAULT_FORM_STATE: Omit<PayrollSlipRecord, 'id' | 'totalDiterima'> = {
  periode: '2026-11',
  kategoriSlip: 'Slip Gaji Grosir',
  namaKaryawan: '',
  posisi: 'KASIR GROSIR',
  divisi: 'Aa Mart',
  targetOmset: 0,
  achievementTotal: 0,
  achievementPersen: 0,
  targetPesanan: 0,
  jumlahPesanan: 0,
  pesananPersen: 0,
  achievementHarianFullLabel: '',
  gajiPokokBulanan: 1_800_000,
  hariStandar: 26,
  hariMasuk: 26,
  gajiPokokProrate: 1_800_000,
  trainingHari: 0,
  trainingNominal: 0,
  trainingIncludedInTotal: true,
  offInHari: 0,
  offInNominal: 0,
  offInIncludedInTotal: true,
  lemburTarifPerJam: 9_000,
  lemburJam: 0,
  lemburNominal: 0,
  insentifLeader: 0,
  insentifKehadiran: 0,
  tunjanganKasir: 0,
  bonusAchievementTarget: 0,
  bonusPesananBase: 0,
  bonusPesanan: 0,
  bonusWhatsappBase: 0,
  bonusWhatsappPersen: 0,
  bonusWhatsapp: 0,
  bonusPerforma: 0,
  tunjanganMasaKerjaLabel: '',
  tunjanganMasaKerjaNominal: 0,
  bonusAdminNominal: 0,
  bonusKinerjaLain: 0,
  customBonuses: [],
  totalKasbon: 0,
  potonganKasbon: 0,
  sisaKasbon: 0,
  potonganLainNominal: 0,
  potonganLainKeterangan: '',
  catatan: '',
  emailPenerima: '',
  noWaPenerima: '',
};

function mapBranchToDivision(cabang: Employee['cabang']): PayrollDivision {
  if (cabang === 'Berkah Mart') return 'Berkah Mart';
  if (cabang === 'Konveksi') return 'Konveksi';
  return 'Aa Mart';
}

function mapDivisionToDefaultCategory(divisi: PayrollDivision): PayrollSlipCategory {
  if (divisi === 'Konveksi') return 'Slip Gaji Produksi';
  if (divisi === 'Packing') return 'Slip Gaji Packing';
  if (divisi === 'Marketing & Sosmed') return 'Slip Gaji Admin Marketing';
  return 'Slip Gaji Grosir';
}

export function PayrollView({
  payrollSlips,
  employees,
  applicants,
  waTemplate,
  bonusPresets,
  sentEmailBySlipId,
  onSavePayrollSlip,
  onLoadStarterPayrollSlips,
  onDeletePayrollSlip,
  onRequestSendEmail,
  onRequestBulkSendEmail,
  onSaveSlipContact,
  onSaveWaTemplate,
  onSaveBonusPresets,
}: PayrollViewProps) {
  const [periodeFilter, setPeriodeFilter] = useState<string>('all');
  const [divisiFilter, setDivisiFilter] = useState<'all' | PayrollDivision>('all');
  const [kategoriFilter, setKategoriFilter] = useState<'all' | PayrollSlipCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [previewSlip, setPreviewSlip] = useState<PayrollSlipRecord | null>(null);
  const [sendTargetSlip, setSendTargetSlip] = useState<PayrollSlipRecord | null>(null);
  const [sendInitialChannel, setSendInitialChannel] = useState<'email' | 'whatsapp'>('email');
  const [waTemplateModalOpen, setWaTemplateModalOpen] = useState(false);
  const [sentWaBySlipId, setSentWaBySlipId] = useState<Record<string, string>>({});
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<PayrollSlipRecord, 'id' | 'totalDiterima'>>(DEFAULT_FORM_STATE);
  const [formError, setFormError] = useState<string | null>(null);
  const [isEditingPresets, setIsEditingPresets] = useState(false);
  const [draftPresets, setDraftPresets] = useState<string[]>(bonusPresets);
  const [newPresetInput, setNewPresetInput] = useState('');

  const isCustomWaTemplate =
    waTemplate.replace(/\r\n/g, '\n').trim() !==
    DEFAULT_WA_PAYROLL_TEMPLATE.replace(/\r\n/g, '\n').trim();

  const openSendModal = (
    slip: PayrollSlipRecord,
    channel: 'email' | 'whatsapp' = 'email'
  ) => {
    setSendInitialChannel(channel);
    setSendTargetSlip(slip);
  };

  const markWaSent = (slipId: string) => {
    const sentAt = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setSentWaBySlipId((prev) => ({ ...prev, [slipId]: sentAt }));
  };

  const availablePeriods = useMemo(() => {
    const set = new Set<string>();
    payrollSlips.forEach((s) => {
      if (s.periode) set.add(s.periode);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [payrollSlips]);

  const filteredSlips = useMemo(
    () =>
      filterPayrollSlips(payrollSlips, {
        periodeFilter,
        divisiFilter,
        kategoriFilter,
        searchQuery,
      }),
    [payrollSlips, periodeFilter, divisiFilter, kategoriFilter, searchQuery]
  );

  const summary = useMemo(() => summarizePayrollStats(filteredSlips), [filteredSlips]);
  const liveBreakdown = useMemo(() => calculatePayrollBreakdown(form), [form]);

  const bulkEmailTargets = useMemo<BulkSlipEmailTarget[]>(() => {
    const list: BulkSlipEmailTarget[] = [];
    for (const s of filteredSlips) {
      const contact = resolveSlipContact(s, employees, applicants);
      if (isValidEmailAddress(contact.email)) {
        list.push({ slip: s, toEmail: contact.email });
      }
    }
    return list;
  }, [filteredSlips, employees, applicants]);

  const periodDisplayLabel =
    periodeFilter === 'all' ? 'Semua Periode' : formatPayrollPeriodLabel(periodeFilter);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      ...DEFAULT_FORM_STATE,
      periode: availablePeriods[0] ?? '2026-11',
      customBonuses: [],
    });
    setIsEditingPresets(false);
    setDraftPresets(bonusPresets);
    setNewPresetInput('');
    setFormError(null);
    setFormModalOpen(true);
  };

  const openEditModal = (slip: PayrollSlipRecord) => {
    setEditingId(slip.id);
    const { id: _id, totalDiterima: _total, ...rest } = slip;
    setForm({
      ...rest,
      customBonuses: sanitizeCustomPayrollBonuses(rest.customBonuses),
      emailPenerima: rest.emailPenerima ?? '',
      noWaPenerima: rest.noWaPenerima ?? '',
    });
    setIsEditingPresets(false);
    setDraftPresets(bonusPresets);
    setNewPresetInput('');
    setFormError(null);
    setFormModalOpen(true);
  };

  const handlePrefillEmployee = (employeeId: string) => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return;
    const divisi = mapBranchToDivision(emp.cabang);
    setForm((prev) => ({
      ...prev,
      namaKaryawan: emp.nama.toUpperCase(),
      posisi: (emp.jabatan || emp.posisi).toUpperCase(),
      divisi,
      kategoriSlip: mapDivisionToDefaultCategory(divisi),
      emailPenerima: emp.email && emp.email !== '-' ? emp.email : prev.emailPenerima,
      noWaPenerima: emp.noTelp || prev.noWaPenerima,
    }));
  };

  const updateFieldAndRecalc = <K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K]
  ) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'divisi') {
        next.kategoriSlip = mapDivisionToDefaultCategory(value as PayrollDivision);
      }
      if (key === 'gajiPokokBulanan' || key === 'hariStandar' || key === 'hariMasuk' || key === 'offInHari') {
        const gp = Math.max(0, Number(next.gajiPokokBulanan) || 0);
        const std = Math.max(1, Number(next.hariStandar) || 26);
        const masuk = Math.max(0, Number(next.hariMasuk) || 0);
        const offIn = Math.max(0, Number(next.offInHari) || 0);
        next.gajiPokokProrate = masuk >= std ? gp : Math.round((gp * masuk) / std);
        next.offInNominal = offIn > 0 ? Math.round((gp * offIn) / std) : 0;
      }
      if (key === 'lemburTarifPerJam' || key === 'lemburJam') {
        next.lemburNominal = Math.round(
          (Number(next.lemburTarifPerJam) || 0) * (Number(next.lemburJam) || 0)
        );
      }
      if (key === 'totalKasbon' || key === 'potonganKasbon') {
        next.sisaKasbon = Math.max(
          0,
          Math.round((Number(next.totalKasbon) || 0) - (Number(next.potonganKasbon) || 0))
        );
      }
      return next;
    });
  };

  const addCustomBonusRow = (initialName: string = '') => {
    const newItem: CustomPayrollBonusItem = {
      id: `BNS-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      nama: initialName,
      keterangan: '',
      nominal: 0,
    };
    setForm((prev) => ({
      ...prev,
      customBonuses: [...(prev.customBonuses ?? []), newItem],
    }));
  };

  const updateCustomBonusRow = (
    id: string,
    patch: Partial<Pick<CustomPayrollBonusItem, 'nama' | 'keterangan' | 'nominal'>>
  ) => {
    setForm((prev) => ({
      ...prev,
      customBonuses: (prev.customBonuses ?? []).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const removeCustomBonusRow = (id: string) => {
    setForm((prev) => ({
      ...prev,
      customBonuses: (prev.customBonuses ?? []).filter((item) => item.id !== id),
    }));
  };

  const handleOpenPresetEditor = () => {
    setDraftPresets([...bonusPresets]);
    setNewPresetInput('');
    setIsEditingPresets(true);
  };

  const handleAddDraftPreset = () => {
    const cleaned = newPresetInput.trim().toUpperCase();
    if (!cleaned) return;
    if (!draftPresets.includes(cleaned)) {
      setDraftPresets((prev) => [...prev, cleaned]);
    }
    setNewPresetInput('');
  };

  const handleSubmitForm = (e: FormEvent) => {
    e.preventDefault();
    const cleanedName = form.namaKaryawan.trim();
    if (!cleanedName) {
      setFormError('Nama karyawan wajib diisi.');
      return;
    }
    if (!form.periode) {
      setFormError('Periode bulan gaji wajib diisi.');
      return;
    }

    const rawCustomBonuses = form.customBonuses ?? [];
    const unnamedWithAmount = rawCustomBonuses.find(
      (b) => (Number(b.nominal) || 0) > 0 && !b.nama.trim()
    );
    if (unnamedWithAmount) {
      setFormError('Setiap bonus tambahan yang memiliki nominal wajib diisi nama bonusnya.');
      return;
    }

    const cleanedCustomBonuses = sanitizeCustomPayrollBonuses(rawCustomBonuses);

    const record: PayrollSlipRecord = {
      ...form,
      id: editingId ?? `SLIP-${Date.now()}`,
      namaKaryawan: cleanedName,
      posisi: form.posisi.trim() || 'STAFF',
      customBonuses: cleanedCustomBonuses.length > 0 ? cleanedCustomBonuses : undefined,
      emailPenerima: form.emailPenerima?.trim() || undefined,
      noWaPenerima: form.noWaPenerima?.trim() || undefined,
      totalDiterima: liveBreakdown.totalDiterima,
    };

    onSavePayrollSlip(record, Boolean(editingId));
    setFormModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#171A24] to-[#11131A] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Total Pengeluaran Gaji</span>
            <Banknote className="h-4 w-4 text-[#E5C158]" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-[#F3D578]">
            {formatRupiah(summary.totalDisbursed)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Rata-rata {formatRupiah(summary.averageGaji)} / karyawan ({periodDisplayLabel})
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Jumlah Slip Gaji</span>
            <Receipt className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-white">
            {summary.totalSlips} Slip
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Gaji pokok prorate {formatRupiah(summary.totalGajiPokok)}
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Total Lembur &amp; Bonus</span>
            <Sparkles className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-emerald-300">
            {formatRupiah(summary.totalLembur + summary.totalInsentifDanBonus)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Lembur {formatRupiah(summary.totalLembur)} · Bonus {formatRupiah(summary.totalInsentifDanBonus)}
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Potongan &amp; Sisa Kasbon</span>
            <FileSpreadsheet className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-rose-300">
            {formatRupiah(summary.totalPotongan)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Sisa piutang kasbon berjalan: {formatRupiah(summary.totalSisaKasbon)}
          </p>
        </div>
      </div>

      {/* Division Quick Filter Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {summary.byDivision.map((divStat) => {
          const isSelected = divisiFilter === divStat.divisi;
          return (
            <button
              key={divStat.divisi}
              type="button"
              onClick={() =>
                setDivisiFilter(isSelected ? 'all' : divStat.divisi)
              }
              className={`rounded-xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-[#D4AF37] bg-[#D4AF37]/12'
                  : 'border-[#242834] bg-[#141720] hover:border-[#D4AF37]/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  {divStat.divisi}
                </span>
                <span className="font-mono-num text-xs text-[#E5C158]">
                  {divStat.slipCount} slip
                </span>
              </div>
              <p className="mt-2 font-mono-num text-sm font-bold text-slate-100">
                {formatRupiah(divStat.totalGaji)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Lembur {formatRupiah(divStat.totalLembur)}
              </p>
            </button>
          );
        })}
      </div>

      {/* Toolbar & Filters */}
      <div className="rounded-xl border border-[#242834] bg-[#141720] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div>
              <label htmlFor="payroll-period-filter" className="sr-only">
                Filter Periode Slip Gaji
              </label>
              <select
                id="payroll-period-filter"
                value={periodeFilter}
                onChange={(e) => setPeriodeFilter(e.target.value)}
                className="rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-xs text-slate-200 focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="all">Semua Periode</option>
                {availablePeriods.map((p) => (
                  <option key={p} value={p}>
                    {formatPayrollPeriodLabel(p)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="payroll-division-filter" className="sr-only">
                Filter Divisi
              </label>
              <select
                id="payroll-division-filter"
                value={divisiFilter}
                onChange={(e) =>
                  setDivisiFilter(e.target.value as 'all' | PayrollDivision)
                }
                className="rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-xs text-slate-200 focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="all">Semua Divisi</option>
                {PAYROLL_DIVISIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="payroll-category-filter" className="sr-only">
                Filter Kategori Slip
              </label>
              <select
                id="payroll-category-filter"
                value={kategoriFilter}
                onChange={(e) =>
                  setKategoriFilter(e.target.value as 'all' | PayrollSlipCategory)
                }
                className="rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-xs text-slate-200 focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="all">Semua Kategori Slip</option>
                {PAYROLL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative min-w-[200px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau posisi..."
                aria-label="Cari karyawan slip gaji"
                className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] py-2 pr-3 pl-8 text-xs text-slate-200 placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {payrollSlips.length === 0 && (
              <button
                type="button"
                onClick={onLoadStarterPayrollSlips}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/12 px-3 py-2 text-xs font-semibold text-[#F3D578] transition-colors hover:bg-[#D4AF37]/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Muat 26 Slip Nov 2026</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => exportPayrollToExcel(filteredSlips, periodDisplayLabel)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3140] bg-[#181C28] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#D4AF37]/40 hover:text-[#F3D578]"
            >
              <Download className="h-3.5 w-3.5 text-[#E5C158]" />
              <span>Export Rekap Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setWaTemplateModalOpen(true)}
              title="Atur format pesan WhatsApp otomatis untuk rekap gaji"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                isCustomWaTemplate
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-[#2C3140] bg-[#181C28] text-slate-200 hover:border-emerald-500/45 hover:text-emerald-300'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Template WA</span>
              {isCustomWaTemplate && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              disabled={bulkEmailTargets.length === 0}
              onClick={() => onRequestBulkSendEmail(bulkEmailTargets)}
              title={
                bulkEmailTargets.length === 0
                  ? 'Isi email karyawan di Master Karyawan atau di masing-masing slip terlebih dahulu'
                  : `Kirim otomatis PDF ke ${bulkEmailTargets.length} email karyawan`
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Kirim Massal Email ({bulkEmailTargets.length})</span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Buat Slip Gaji</span>
            </button>
          </div>
        </div>
      </div>

      {/* Payroll Slips Table */}
      <div className="overflow-hidden rounded-xl border border-[#242834] bg-[#141720]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#242834] bg-[#0E1015] text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                <th className="px-4 py-3">Karyawan &amp; Posisi</th>
                <th className="px-4 py-3">Divisi &amp; Kategori</th>
                <th className="px-4 py-3 text-right">Gaji Pokok (Masuk)</th>
                <th className="px-4 py-3 text-right">Off In &amp; Lembur</th>
                <th className="px-4 py-3 text-right">Insentif &amp; Bonus</th>
                <th className="px-4 py-3 text-right">Potongan</th>
                <th className="px-4 py-3 text-right">Total Diterima</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222E]">
              {filteredSlips.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <Receipt className="mx-auto h-9 w-9 text-slate-600" />
                    <p className="mt-2 text-sm font-medium text-slate-300">
                      Belum ada data slip gaji yang sesuai filter.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Klik &ldquo;Muat 26 Slip Nov 2026&rdquo; atau &ldquo;Buat Slip Gaji&rdquo; untuk memulai.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredSlips.map((slip) => {
                  const bd = calculatePayrollBreakdown(slip);
                  const offPlusLembur =
                    (slip.offInIncludedInTotal ? slip.offInNominal : 0) +
                    slip.lemburNominal +
                    (slip.trainingIncludedInTotal ? slip.trainingNominal : 0);
                  const contact = resolveSlipContact(slip, employees, applicants);
                  const sentInfo = sentEmailBySlipId[slip.id];
                  const sentWaAt = sentWaBySlipId[slip.id];
                  const waQuickUrl = buildSlipWhatsAppUrl(
                    slip,
                    contact.noTelp,
                    waTemplate
                  );

                  return (
                    <tr
                      key={slip.id}
                      className="transition-colors hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">{slip.namaKaryawan}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {slip.posisi} · {formatPayrollPeriodLabel(slip.periode)}
                        </p>
                        {(contact.email || contact.noTelp || sentInfo || sentWaAt) && (
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
                            {contact.email && (
                              <span className="text-slate-400">{contact.email}</span>
                            )}
                            {contact.noTelp && (
                              <span className="font-mono-num text-emerald-300/90">
                                WA {contact.noTelp}
                              </span>
                            )}
                            {sentInfo && (
                              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                <span>Email {sentInfo.sentAt}</span>
                              </span>
                            )}
                            {sentWaAt && (
                              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
                                <MessageCircle className="h-2.5 w-2.5" />
                                <span>WA {sentWaAt}</span>
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#F3D578]">{slip.divisi}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {slip.kategoriSlip}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        <p className="text-slate-100">
                          {formatRupiah(slip.gajiPokokProrate)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {slip.hariMasuk}/{slip.hariStandar} hr (GP {formatRupiah(slip.gajiPokokBulanan)})
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        <p className="text-slate-200">{formatRupiah(offPlusLembur)}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {slip.lemburJam > 0 ? `${slip.lemburJam} jam lembur` : 'Tanpa lembur'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-emerald-300">
                        {formatRupiah(bd.totalInsentifDanBonus)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        {bd.totalPotongan > 0 ? (
                          <div>
                            <span className="text-rose-400">
                              -{formatRupiah(bd.totalPotongan)}
                            </span>
                            {slip.sisaKasbon > 0 && (
                              <p className="text-[10px] text-rose-300/80">
                                Sisa {formatRupiah(slip.sisaKasbon)}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        <span className="font-bold text-[#F3D578]">
                          {formatRupiah(slip.totalDiterima)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => downloadPayrollPdf(slip)}
                            aria-label={`Unduh file PDF slip gaji ${slip.namaKaryawan}`}
                            title="Unduh file PDF"
                            className="inline-flex items-center gap-1 rounded-md border border-[#2C3140] bg-[#181C28] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F3D578]"
                          >
                            <Download className="h-3 w-3 text-[#E5C158]" />
                            <span>PDF</span>
                          </button>
                          {waQuickUrl ? (
                            <a
                              href={waQuickUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => markWaSent(slip.id)}
                              aria-label={`Kirim cepat rekap WhatsApp ${slip.namaKaryawan}`}
                              title="Kirim cepat rekap nominal gaji ke WhatsApp sesuai template"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>WA</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openSendModal(slip, 'whatsapp')}
                              aria-label={`Isi nomor WhatsApp dan kirim rekap gaji ${slip.namaKaryawan}`}
                              title="Atur nomor WA & kirim rekap gaji"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/5 px-2 py-1 text-[11px] font-medium text-emerald-300/80 hover:bg-emerald-500/15"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>WA</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openSendModal(slip, 'email')}
                            aria-label={`Kirim slip gaji ${slip.namaKaryawan} ke Email atau WhatsApp`}
                            title="Kirim PDF ke Email atau WhatsApp"
                            className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20"
                          >
                            <Send className="h-3 w-3" />
                            <span>Kirim</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewSlip(slip)}
                            aria-label={`Lihat dan cetak slip gaji ${slip.namaKaryawan}`}
                            title="Lihat & Print Slip Resmi"
                            className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-2 py-1 text-[11px] font-medium text-[#F3D578] hover:bg-[#D4AF37]/20"
                          >
                            <Printer className="h-3 w-3" />
                            <span>Cetak</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(slip)}
                            aria-label={`Edit slip gaji ${slip.namaKaryawan}`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-white/5 hover:text-[#F3D578]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePayrollSlip(slip.id)}
                            aria-label={`Hapus slip gaji ${slip.namaKaryawan}`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Official Slip Modal */}
      <PayrollSlipPrintModal
        slip={previewSlip}
        onClose={() => setPreviewSlip(null)}
        onEdit={openEditModal}
        onSendSlip={(target) => openSendModal(target, 'email')}
      />

      {/* Send PDF via Gmail / WhatsApp Modal */}
      <SendPayrollSlipModal
        slip={sendTargetSlip}
        employees={employees}
        applicants={applicants}
        waTemplate={waTemplate}
        initialChannel={sendInitialChannel}
        sentEmailInfo={
          sendTargetSlip ? sentEmailBySlipId[sendTargetSlip.id] ?? null : null
        }
        onClose={() => setSendTargetSlip(null)}
        onRequestSendEmail={(payload) => {
          setSendTargetSlip(null);
          onRequestSendEmail(payload);
        }}
        onSaveContact={(targetSlip, emailPenerima, noWaPenerima) => {
          setSendTargetSlip(null);
          onSaveSlipContact(targetSlip, emailPenerima, noWaPenerima);
        }}
        onOpenWaTemplateSettings={() => {
          setSendTargetSlip(null);
          setWaTemplateModalOpen(true);
        }}
        onMarkWaSent={markWaSent}
      />

      {/* WhatsApp Message Template Settings Modal */}
      <WhatsappTemplateModal
        open={waTemplateModalOpen}
        currentTemplate={waTemplate}
        sampleSlips={filteredSlips.length > 0 ? filteredSlips : payrollSlips}
        onClose={() => setWaTemplateModalOpen(false)}
        onSaveTemplate={(nextTemplate) => {
          setWaTemplateModalOpen(false);
          onSaveWaTemplate(nextTemplate);
        }}
      />

      {/* Create / Edit Payroll Slip Modal */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Edit Slip Gaji' : 'Buat Slip Gaji Baru'}
        >
          <div className="my-6 w-full max-w-3xl rounded-2xl border border-[#2C3140] bg-[#12151E] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#242834] px-6 py-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#F3D578]">
                  {editingId ? 'Edit Slip Gaji Karyawan' : 'Buat Slip Gaji Baru'}
                </h2>
                <p className="text-xs text-slate-400">
                  Perhitungan prorate 26 hari, off in, lembur, bonus, dan kasbon terhitung otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                aria-label="Tutup form slip gaji"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-5 p-6 text-xs">
              {formError && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-300">
                  {formError}
                </div>
              )}

              {/* Quick employee selector when creating */}
              {!editingId && employees.length > 0 && (
                <div>
                  <label
                    htmlFor="slip-prefill-emp"
                    className="mb-1 block font-medium text-slate-300"
                  >
                    Ambil Data dari Master Karyawan (Opsional)
                  </label>
                  <select
                    id="slip-prefill-emp"
                    defaultValue=""
                    onChange={(e) => handlePrefillEmployee(e.target.value)}
                    className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-slate-200 focus:border-[#D4AF37] focus:outline-none"
                  >
                    <option value="">-- Pilih Karyawan atau Isi Manual --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.nama} — {emp.jabatan} ({emp.cabang})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Identity & Period */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="slip-periode" className="mb-1 block font-medium text-slate-300">
                    Periode Bulan
                  </label>
                  <input
                    id="slip-periode"
                    type="month"
                    required
                    value={form.periode}
                    onChange={(e) => updateFieldAndRecalc('periode', e.target.value)}
                    className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="slip-kategori" className="mb-1 block font-medium text-slate-300">
                    Kategori Slip
                  </label>
                  <select
                    id="slip-kategori"
                    value={form.kategoriSlip}
                    onChange={(e) =>
                      updateFieldAndRecalc('kategoriSlip', e.target.value as PayrollSlipCategory)
                    }
                    className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-white focus:border-[#D4AF37] focus:outline-none"
                  >
                    {PAYROLL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="slip-divisi" className="mb-1 block font-medium text-slate-300">
                    Divisi / Cabang
                  </label>
                  <select
                    id="slip-divisi"
                    value={form.divisi}
                    onChange={(e) =>
                      updateFieldAndRecalc('divisi', e.target.value as PayrollDivision)
                    }
                    className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-white focus:border-[#D4AF37] focus:outline-none"
                  >
                    {PAYROLL_DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="slip-nama" className="mb-1 block font-medium text-slate-300">
                    Nama Karyawan
                  </label>
                  <input
                    id="slip-nama"
                    type="text"
                    required
                    value={form.namaKaryawan}
                    onChange={(e) => updateFieldAndRecalc('namaKaryawan', e.target.value)}
                    placeholder="Contoh: ALIFA NURAINI AZMI"
                    className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="slip-posisi" className="mb-1 block font-medium text-slate-300">
                    Posisi / Jabatan
                  </label>
                  <input
                    id="slip-posisi"
                    type="text"
                    required
                    value={form.posisi}
                    onChange={(e) => updateFieldAndRecalc('posisi', e.target.value)}
                    placeholder="Contoh: KASIR GROSIR / FINISHING"
                    className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="slip-email" className="mb-1 block font-medium text-slate-300">
                    Email Penerima Slip (Opsional)
                  </label>
                  <input
                    id="slip-email"
                    type="email"
                    value={form.emailPenerima ?? ''}
                    onChange={(e) => updateFieldAndRecalc('emailPenerima', e.target.value)}
                    placeholder="karyawan@email.com"
                    className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="slip-wa" className="mb-1 block font-medium text-slate-300">
                    No. WhatsApp Penerima (Opsional)
                  </label>
                  <input
                    id="slip-wa"
                    type="tel"
                    value={form.noWaPenerima ?? ''}
                    onChange={(e) => updateFieldAndRecalc('noWaPenerima', e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-3 py-2 font-mono-num text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>

              {/* Target & Parameter Bonus Grosir (Aa Mart / Berkah Mart) */}
              {(form.divisi === 'Aa Mart' ||
                form.divisi === 'Berkah Mart' ||
                form.kategoriSlip === 'Slip Gaji Grosir') && (
                <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4">
                  <p className="mb-3 font-semibold text-[#F3D578]">
                    Target &amp; Parameter Bonus Grosir ({form.divisi})
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="slip-target-omset" className="mb-1 block text-slate-400">
                        Target Omset (Rp)
                      </label>
                      <input
                        id="slip-target-omset"
                        type="number"
                        min={0}
                        value={form.targetOmset}
                        onChange={(e) =>
                          updateFieldAndRecalc('targetOmset', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="slip-ach-total" className="mb-1 block text-slate-400">
                        Achievement Total (Rp)
                      </label>
                      <input
                        id="slip-ach-total"
                        type="number"
                        min={0}
                        value={form.achievementTotal}
                        onChange={(e) =>
                          updateFieldAndRecalc('achievementTotal', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="slip-ach-persen" className="mb-1 block text-slate-400">
                        Achievement Omzet (%)
                      </label>
                      <input
                        id="slip-ach-persen"
                        type="number"
                        min={0}
                        value={form.achievementPersen}
                        onChange={(e) =>
                          updateFieldAndRecalc('achievementPersen', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="slip-target-pesanan" className="mb-1 block text-slate-400">
                        Target Pesanan
                      </label>
                      <input
                        id="slip-target-pesanan"
                        type="number"
                        min={0}
                        value={form.targetPesanan}
                        onChange={(e) =>
                          updateFieldAndRecalc('targetPesanan', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="slip-jumlah-pesanan" className="mb-1 block text-slate-400">
                        Jumlah Pesanan
                      </label>
                      <input
                        id="slip-jumlah-pesanan"
                        type="number"
                        min={0}
                        value={form.jumlahPesanan}
                        onChange={(e) =>
                          updateFieldAndRecalc('jumlahPesanan', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="slip-pesanan-persen" className="mb-1 block text-slate-400">
                        Capaian Pesanan (%)
                      </label>
                      <input
                        id="slip-pesanan-persen"
                        type="number"
                        min={0}
                        value={form.pesananPersen}
                        onChange={(e) =>
                          updateFieldAndRecalc('pesananPersen', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="slip-pesanan-base" className="mb-1 block text-slate-400">
                        Pool Bonus Pesanan (Rp)
                      </label>
                      <input
                        id="slip-pesanan-base"
                        type="number"
                        min={0}
                        value={form.bonusPesananBase}
                        onChange={(e) =>
                          updateFieldAndRecalc('bonusPesananBase', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="slip-masa-kerja-label" className="mb-1 block text-slate-400">
                        Masa Kerja
                      </label>
                      <input
                        id="slip-masa-kerja-label"
                        type="text"
                        value={form.tunjanganMasaKerjaLabel}
                        onChange={(e) =>
                          updateFieldAndRecalc('tunjanganMasaKerjaLabel', e.target.value)
                        }
                        placeholder="Misal: 1 Bulan / 1 Tahun 4 Bulan"
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="slip-harian-full" className="mb-1 block text-slate-400">
                        Label Achievement Harian
                      </label>
                      <input
                        id="slip-harian-full"
                        type="text"
                        value={form.achievementHarianFullLabel}
                        onChange={(e) =>
                          updateFieldAndRecalc('achievementHarianFullLabel', e.target.value)
                        }
                        placeholder="Misal: 24 HARI / 16 HARI"
                        className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Gaji Pokok, Kehadiran & Lembur */}
              <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4">
                <p className="mb-3 font-semibold text-[#F3D578]">
                  Gaji Pokok, Kehadiran &amp; Lembur
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label htmlFor="slip-gp" className="mb-1 block text-slate-400">
                      Gaji Pokok (26 Hr)
                    </label>
                    <input
                      id="slip-gp"
                      type="number"
                      min={0}
                      value={form.gajiPokokBulanan}
                      onChange={(e) =>
                        updateFieldAndRecalc('gajiPokokBulanan', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-masuk" className="mb-1 block text-slate-400">
                      Hari Masuk
                    </label>
                    <input
                      id="slip-masuk"
                      type="number"
                      min={0}
                      max={31}
                      value={form.hariMasuk}
                      onChange={(e) =>
                        updateFieldAndRecalc('hariMasuk', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-gp-prorate" className="mb-1 block text-slate-400">
                      GP Prorate (Rp)
                    </label>
                    <input
                      id="slip-gp-prorate"
                      type="number"
                      min={0}
                      value={form.gajiPokokProrate}
                      onChange={(e) =>
                        updateFieldAndRecalc('gajiPokokProrate', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-[#F3D578]"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-offin" className="mb-1 block text-slate-400">
                      Off In (Hari)
                    </label>
                    <input
                      id="slip-offin"
                      type="number"
                      min={0}
                      value={form.offInHari}
                      onChange={(e) =>
                        updateFieldAndRecalc('offInHari', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>

                  <div>
                    <label htmlFor="slip-lembur-tarif" className="mb-1 block text-slate-400">
                      Tarif Lembur / Jam
                    </label>
                    <input
                      id="slip-lembur-tarif"
                      type="number"
                      min={0}
                      value={form.lemburTarifPerJam}
                      onChange={(e) =>
                        updateFieldAndRecalc('lemburTarifPerJam', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-lembur-jam" className="mb-1 block text-slate-400">
                      Total Jam Lembur
                    </label>
                    <input
                      id="slip-lembur-jam"
                      type="number"
                      min={0}
                      value={form.lemburJam}
                      onChange={(e) =>
                        updateFieldAndRecalc('lemburJam', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-lembur-nom" className="mb-1 block text-slate-400">
                      Nominal Lembur (Rp)
                    </label>
                    <input
                      id="slip-lembur-nom"
                      type="number"
                      min={0}
                      value={form.lemburNominal}
                      onChange={(e) =>
                        updateFieldAndRecalc('lemburNominal', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-emerald-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-training-nom" className="mb-1 block text-slate-400">
                      Nominal Training (Rp)
                    </label>
                    <input
                      id="slip-training-nom"
                      type="number"
                      min={0}
                      value={form.trainingNominal}
                      onChange={(e) =>
                        updateFieldAndRecalc('trainingNominal', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Insentif, Bonus & Potongan */}
              <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4">
                <p className="mb-3 font-semibold text-[#F3D578]">
                  Insentif, Bonus &amp; Potongan / Kasbon
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label htmlFor="slip-ins-leader" className="mb-1 block text-slate-400">
                      Insentif Leader
                    </label>
                    <input
                      id="slip-ins-leader"
                      type="number"
                      min={0}
                      value={form.insentifLeader}
                      onChange={(e) =>
                        updateFieldAndRecalc('insentifLeader', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-ins-hadir" className="mb-1 block text-slate-400">
                      Insentif Kehadiran
                    </label>
                    <input
                      id="slip-ins-hadir"
                      type="number"
                      min={0}
                      value={form.insentifKehadiran}
                      onChange={(e) =>
                        updateFieldAndRecalc('insentifKehadiran', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-tunj-kasir" className="mb-1 block text-slate-400">
                      Tunjangan Kasir
                    </label>
                    <input
                      id="slip-tunj-kasir"
                      type="number"
                      min={0}
                      value={form.tunjanganKasir}
                      onChange={(e) =>
                        updateFieldAndRecalc('tunjanganKasir', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-bns-target" className="mb-1 block text-slate-400">
                      Bonus Target Omset
                    </label>
                    <input
                      id="slip-bns-target"
                      type="number"
                      min={0}
                      value={form.bonusAchievementTarget}
                      onChange={(e) =>
                        updateFieldAndRecalc(
                          'bonusAchievementTarget',
                          Number(e.target.value) || 0
                        )
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>

                  <div>
                    <label htmlFor="slip-bns-pesanan" className="mb-1 block text-slate-400">
                      Bonus Pesanan
                    </label>
                    <input
                      id="slip-bns-pesanan"
                      type="number"
                      min={0}
                      value={form.bonusPesanan}
                      onChange={(e) =>
                        updateFieldAndRecalc('bonusPesanan', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-bns-wa" className="mb-1 block text-slate-400">
                      Bonus WhatsApp
                    </label>
                    <input
                      id="slip-bns-wa"
                      type="number"
                      min={0}
                      value={form.bonusWhatsapp}
                      onChange={(e) =>
                        updateFieldAndRecalc('bonusWhatsapp', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-bns-perf" className="mb-1 block text-slate-400">
                      Bonus Performa / Lain
                    </label>
                    <input
                      id="slip-bns-perf"
                      type="number"
                      min={0}
                      value={form.bonusPerforma}
                      onChange={(e) =>
                        updateFieldAndRecalc('bonusPerforma', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-tunj-masa" className="mb-1 block text-slate-400">
                      Tunjangan Masa Kerja
                    </label>
                    <input
                      id="slip-tunj-masa"
                      type="number"
                      min={0}
                      value={form.tunjanganMasaKerjaNominal}
                      onChange={(e) =>
                        updateFieldAndRecalc(
                          'tunjanganMasaKerjaNominal',
                          Number(e.target.value) || 0
                        )
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>

                  <div>
                    <label htmlFor="slip-bns-admin" className="mb-1 block text-slate-400">
                      Bonus Admin / Kinerja
                    </label>
                    <input
                      id="slip-bns-admin"
                      type="number"
                      min={0}
                      value={form.bonusAdminNominal}
                      onChange={(e) =>
                        updateFieldAndRecalc('bonusAdminNominal', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-kasbon-total" className="mb-1 block text-slate-400">
                      Total Kasbon (Rp)
                    </label>
                    <input
                      id="slip-kasbon-total"
                      type="number"
                      min={0}
                      value={form.totalKasbon}
                      onChange={(e) =>
                        updateFieldAndRecalc('totalKasbon', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-rose-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-kasbon-potong" className="mb-1 block text-slate-400">
                      Potongan Kasbon (Rp)
                    </label>
                    <input
                      id="slip-kasbon-potong"
                      type="number"
                      min={0}
                      value={form.potonganKasbon}
                      onChange={(e) =>
                        updateFieldAndRecalc('potonganKasbon', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-rose-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-pot-lain" className="mb-1 block text-slate-400">
                      Potongan Lain / Prorate
                    </label>
                    <input
                      id="slip-pot-lain"
                      type="number"
                      min={0}
                      value={form.potonganLainNominal}
                      onChange={(e) =>
                        updateFieldAndRecalc('potonganLainNominal', Number(e.target.value) || 0)
                      }
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 font-mono-num text-rose-300"
                    />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="slip-pot-ket" className="mb-1 block text-slate-400">
                      Keterangan Potongan (Opsional)
                    </label>
                    <input
                      id="slip-pot-ket"
                      type="text"
                      value={form.potonganLainKeterangan}
                      onChange={(e) =>
                        updateFieldAndRecalc('potonganLainKeterangan', e.target.value)
                      }
                      placeholder="Misal: PRORATE SETENGAH HARI KERJA"
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-3 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="slip-catatan" className="mb-1 block text-slate-400">
                      Catatan HRD (Opsional)
                    </label>
                    <input
                      id="slip-catatan"
                      type="text"
                      value={form.catatan}
                      onChange={(e) => updateFieldAndRecalc('catatan', e.target.value)}
                      placeholder="Catatan tambahan pada slip"
                      className="w-full rounded-lg border border-[#2A2F3D] bg-[#141720] px-3 py-1.5 text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Bonus Tambahan & Kebijakan Nama Bonus */}
              <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#F3D578]">
                      Bonus Tambahan &amp; Kebijakan Nama Bonus
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Tambahkan nama bonus baru jika kebijakan berubah, atau pilih dari daftar nama bonus tersimpan.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        isEditingPresets ? setIsEditingPresets(false) : handleOpenPresetEditor()
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2A2F3D] bg-[#141720] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-[#D4AF37]/40 hover:text-[#F3D578]"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      <span>{isEditingPresets ? 'Tutup Editor Kebijakan' : 'Edit Kebijakan Bonus'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addCustomBonusRow('')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/15 px-3 py-1.5 text-[11px] font-semibold text-[#F3D578] hover:bg-[#D4AF37]/25"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah Nama Bonus</span>
                    </button>
                  </div>
                </div>

                {/* Preset Policy Manager or Quick-Pick Chips */}
                {isEditingPresets ? (
                  <div className="mt-3 rounded-lg border border-[#2A2F3D] bg-[#141720] p-3">
                    <p className="mb-2 text-[11px] font-semibold text-slate-200">
                      Kelola Daftar Nama Bonus Kebijakan (Tersimpan ke Google Sheets)
                    </p>
                    <div className="space-y-2">
                      {draftPresets.map((presetName, idx) => (
                        <div key={`preset-${idx}`} className="flex items-center gap-2">
                          <input
                            type="text"
                            aria-label={`Nama bonus kebijakan ${idx + 1}`}
                            value={presetName}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              setDraftPresets((prev) =>
                                prev.map((item, itemIdx) => (itemIdx === idx ? val : item))
                              );
                            }}
                            placeholder="Nama bonus kebijakan"
                            className="flex-1 rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-2.5 py-1.5 text-white uppercase focus:border-[#D4AF37] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraftPresets((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                            }
                            aria-label={`Hapus kebijakan ${presetName || idx + 1}`}
                            className="rounded-lg border border-red-500/30 p-1.5 text-red-400 hover:bg-red-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          aria-label="Tambah nama bonus kebijakan baru"
                          value={newPresetInput}
                          onChange={(e) => setNewPresetInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddDraftPreset();
                            }
                          }}
                          placeholder="Ketik nama bonus baru (misal: BONUS LOYALITAS)"
                          className="flex-1 rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-2.5 py-1.5 text-white focus:border-[#D4AF37] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddDraftPreset}
                          className="rounded-lg border border-[#2C3140] bg-[#181C28] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F3D578]"
                        >
                          + Tambah ke Daftar
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingPresets(false)}
                        className="rounded-lg border border-[#2C3140] px-3 py-1.5 text-[11px] text-slate-300 hover:bg-white/5"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const cleaned = normalizePayrollBonusPresets(draftPresets, false);
                          onSaveBonusPresets(cleaned);
                          setIsEditingPresets(false);
                        }}
                        className="rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-[11px] font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
                      >
                        Simpan Daftar Kebijakan
                      </button>
                    </div>
                  </div>
                ) : (
                  bonusPresets.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400">Pilih Cepat Kebijakan:</span>
                      {bonusPresets.map((presetName) => (
                        <button
                          key={presetName}
                          type="button"
                          onClick={() => addCustomBonusRow(presetName)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#2C3140] bg-[#141720] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-[#D4AF37]/50 hover:text-[#F3D578]"
                        >
                          <Plus className="h-3 w-3 text-[#E5C158]" />
                          <span>{presetName}</span>
                        </button>
                      ))}
                    </div>
                  )
                )}

                {/* Custom Bonus Rows on this Slip */}
                {(form.customBonuses ?? []).length === 0 ? (
                  <p className="mt-3 text-[11px] italic text-slate-500">
                    Belum ada bonus tambahan pada slip ini. Klik &ldquo;Tambah Nama Bonus&rdquo; atau pilih salah satu kebijakan bonus di atas.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {(form.customBonuses ?? []).map((bonus, idx) => (
                      <div
                        key={bonus.id}
                        className="grid grid-cols-1 gap-2 rounded-lg border border-[#242834] bg-[#141720] p-2.5 sm:grid-cols-12 sm:items-end"
                      >
                        <div className="sm:col-span-5">
                          <label
                            htmlFor={`custom-bonus-name-${bonus.id}`}
                            className="mb-1 block text-[11px] text-slate-400"
                          >
                            Nama Bonus #{idx + 1}
                          </label>
                          <input
                            id={`custom-bonus-name-${bonus.id}`}
                            type="text"
                            value={bonus.nama}
                            onChange={(e) =>
                              updateCustomBonusRow(bonus.id, { nama: e.target.value })
                            }
                            placeholder="Contoh: BONUS KERAJINAN"
                            className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-2.5 py-1.5 text-white uppercase focus:border-[#D4AF37] focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`custom-bonus-note-${bonus.id}`}
                            className="mb-1 block text-[11px] text-slate-400"
                          >
                            Keterangan / % (Opsional)
                          </label>
                          <input
                            id={`custom-bonus-note-${bonus.id}`}
                            type="text"
                            value={bonus.keterangan ?? ''}
                            onChange={(e) =>
                              updateCustomBonusRow(bonus.id, { keterangan: e.target.value })
                            }
                            placeholder="Misal: 100% / Baru"
                            className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-2.5 py-1.5 text-white focus:border-[#D4AF37] focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`custom-bonus-nom-${bonus.id}`}
                            className="mb-1 block text-[11px] text-slate-400"
                          >
                            Nominal (Rp)
                          </label>
                          <input
                            id={`custom-bonus-nom-${bonus.id}`}
                            type="number"
                            min={0}
                            value={bonus.nominal}
                            onChange={(e) =>
                              updateCustomBonusRow(bonus.id, {
                                nominal: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full rounded-lg border border-[#2A2F3D] bg-[#0E1015] px-2.5 py-1.5 font-mono-num text-emerald-300 focus:border-[#D4AF37] focus:outline-none"
                          />
                        </div>
                        <div className="flex justify-end sm:col-span-1">
                          <button
                            type="button"
                            onClick={() => removeCustomBonusRow(bonus.id)}
                            aria-label={`Hapus bonus ${bonus.nama || idx + 1}`}
                            className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Calculation Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3">
                <div>
                  <p className="text-[11px] font-medium text-slate-300">
                    Estimasi Total Diterima Karyawan
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Subtotal Utama {formatRupiah(liveBreakdown.subtotalUtama)} + Bonus{' '}
                    {formatRupiah(liveBreakdown.totalInsentifDanBonus)} - Potongan{' '}
                    {formatRupiah(liveBreakdown.totalPotongan)}
                  </p>
                </div>
                <p className="font-mono-num text-xl font-bold text-[#F3D578]">
                  {formatRupiah(liveBreakdown.totalDiterima)}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="rounded-lg border border-[#2C3140] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
                >
                  {editingId ? 'Perbarui & Sinkronkan' : 'Simpan & Sinkronkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
