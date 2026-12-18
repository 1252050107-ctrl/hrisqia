import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Chart from 'chart.js/auto';
import {
  Briefcase,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  BRANCH_NAMES,
  type ApplicantDecision,
  type ApplicantEmploymentStatus,
  type ApplicantRecord,
  type ApplicantStage,
  type BranchName,
} from '../types/hris';
import {
  filterApplicants,
  formatDateId,
  formatIndonesianLongDate,
  normalizeDateRangeBounds,
  summarizeRecruitmentStats,
} from '../utils/hrisLogic';
import {
  downloadApplicantsTemplateExcel,
  exportApplicantsToExcel,
  parseApplicantsFile,
} from '../utils/excelUtils';

interface RecruitmentViewProps {
  applicants: ApplicantRecord[];
  onSaveApplicant: (record: ApplicantRecord, isEdit: boolean) => void;
  onImportApplicants: (records: ApplicantRecord[], label?: string) => void;
  onLoadStarterApplicants: () => void;
  onDeleteApplicant: (id: string) => void;
}

const STAGE_OPTIONS: ApplicantStage[] = [
  'Screening CV',
  'Interview Online',
  'Interview Offline',
];

const DECISION_OPTIONS: ApplicantDecision[] = [
  'Proses Seleksi',
  'Deal',
  'Not Deal',
];

const STATUS_OPTIONS: ApplicantEmploymentStatus[] = [
  'Menunggu',
  'Aktif',
  'Sudah Keluar',
  'Tidak Sesuai Kriteria',
];

interface ApplicantFormState {
  id: string;
  tanggal: string;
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

function createEmptyForm(): ApplicantFormState {
  return {
    id: '',
    tanggal: new Date().toISOString().slice(0, 10),
    namaPelamar: '',
    noTelp: '',
    melamarVia: 'GLINTS',
    alamat: '',
    posisiDilamar: 'Kasir',
    kebutuhan: 'Aa Mart',
    tahapSeleksi: 'Interview Offline',
    hasilSeleksi: 'Proses Seleksi',
    alasanCatatan: '',
    statusKaryawan: 'Menunggu',
  };
}

export function RecruitmentView({
  applicants,
  onSaveApplicant,
  onImportApplicants,
  onLoadStarterApplicants,
  onDeleteApplicant,
}: RecruitmentViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const funnelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const funnelChartRef = useRef<Chart | null>(null);

  const [uploadStatus, setUploadStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [branchFilter, setBranchFilter] = useState<'all' | BranchName>('all');
  const [stageFilter, setStageFilter] = useState<'all' | ApplicantStage | 'Interviewed'>('all');
  const [decisionFilter, setDecisionFilter] = useState<'all' | ApplicantDecision>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicantEmploymentStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [form, setForm] = useState<ApplicantFormState>(createEmptyForm);
  const [formError, setFormError] = useState('');

  const normalizedRange = useMemo(
    () => normalizeDateRangeBounds(startDate, endDate),
    [startDate, endDate]
  );

  const activePeriodLabel = useMemo(() => {
    if (normalizedRange.minDate && normalizedRange.maxDate) {
      return `${formatDateId(normalizedRange.minDate)} – ${formatDateId(normalizedRange.maxDate)}`;
    }
    if (normalizedRange.minDate) return `Mulai ${formatDateId(normalizedRange.minDate)}`;
    if (normalizedRange.maxDate) return `Sampai ${formatDateId(normalizedRange.maxDate)}`;
    return 'Semua Periode';
  }, [normalizedRange]);

  const filteredApplicants = useMemo(
    () =>
      filterApplicants(applicants, {
        startDate,
        endDate,
        branchFilter,
        stageFilter,
        decisionFilter,
        statusFilter,
        searchQuery,
      }),
    [
      applicants,
      startDate,
      endDate,
      branchFilter,
      stageFilter,
      decisionFilter,
      statusFilter,
      searchQuery,
    ]
  );

  const summary = useMemo(
    () => summarizeRecruitmentStats(filteredApplicants),
    [filteredApplicants]
  );

  const hasFilters =
    Boolean(startDate) ||
    Boolean(endDate) ||
    branchFilter !== 'all' ||
    stageFilter !== 'all' ||
    decisionFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setStartDate('');
    setEndDate('');
    setBranchFilter('all');
    setStageFilter('all');
    setDecisionFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  useEffect(() => {
    const canvas = funnelCanvasRef.current;
    if (!canvas) return;

    if (funnelChartRef.current) {
      funnelChartRef.current.destroy();
      funnelChartRef.current = null;
    }

    if (summary.totalPelamar === 0) return;

    funnelChartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: [
          'Total Pelamar',
          'Di-Interview',
          'Lolos (Deal)',
          'Masih Bertahan (Aktif)',
          'Sudah Keluar',
        ],
        datasets: [
          {
            label: 'Jumlah Kandidat',
            data: [
              summary.totalPelamar,
              summary.totalInterview,
              summary.totalDeal,
              summary.totalAktif,
              summary.totalSudahKeluar,
            ],
            backgroundColor: [
              '#64748B',
              '#E5C158',
              '#34D399',
              '#10B981',
              '#F87171',
            ],
            borderRadius: 6,
            barPercentage: 0.62,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0E1015',
            borderColor: '#D4AF37',
            borderWidth: 1,
            titleColor: '#F8FAFC',
            bodyColor: '#E2E8F0',
            callbacks: {
              label: (ctx) => `${ctx.parsed.y ?? 0} orang`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#CBD5E1', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(255, 255, 255, 0.06)' },
            ticks: {
              color: '#94A3B8',
              precision: 0,
              font: { size: 11 },
            },
          },
        },
      },
    });

    return () => {
      if (funnelChartRef.current) {
        funnelChartRef.current.destroy();
        funnelChartRef.current = null;
      }
    };
  }, [summary]);

  const openAddModal = () => {
    setIsEditMode(false);
    setForm(createEmptyForm());
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: ApplicantRecord) => {
    setIsEditMode(true);
    setForm({
      id: item.id,
      tanggal: item.tanggal,
      namaPelamar: item.namaPelamar,
      noTelp: item.noTelp,
      melamarVia: item.melamarVia,
      alamat: item.alamat,
      posisiDilamar: item.posisiDilamar,
      kebutuhan: item.kebutuhan,
      tahapSeleksi: item.tahapSeleksi,
      hasilSeleksi: item.hasilSeleksi,
      alasanCatatan: item.alasanCatatan,
      statusKaryawan: item.statusKaryawan,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleDecisionChangeInForm = (hasilSeleksi: ApplicantDecision) => {
    setForm((prev) => {
      let nextStatus = prev.statusKaryawan;
      if (hasilSeleksi === 'Not Deal') {
        nextStatus = 'Tidak Sesuai Kriteria';
      } else if (hasilSeleksi === 'Deal' && prev.statusKaryawan === 'Tidak Sesuai Kriteria') {
        nextStatus = 'Aktif';
      } else if (
        hasilSeleksi === 'Proses Seleksi' &&
        prev.statusKaryawan === 'Tidak Sesuai Kriteria'
      ) {
        nextStatus = 'Menunggu';
      }
      return { ...prev, hasilSeleksi, statusKaryawan: nextStatus };
    });
  };

  const handleSubmitForm = (e: FormEvent) => {
    e.preventDefault();
    if (!form.namaPelamar.trim() || !form.tanggal || !form.posisiDilamar.trim()) {
      setFormError('Tanggal, nama pelamar, dan posisi yang dilamar wajib diisi.');
      return;
    }
    setFormError('');
    const record: ApplicantRecord = {
      id: isEditMode && form.id ? form.id : `PEL-${Date.now()}`,
      tanggal: form.tanggal,
      namaPelamar: form.namaPelamar.trim(),
      noTelp: form.noTelp.trim() || '-',
      melamarVia: form.melamarVia.trim() || 'Lainnya',
      alamat: form.alamat.trim() || '-',
      posisiDilamar: form.posisiDilamar.trim(),
      kebutuhan: form.kebutuhan,
      tahapSeleksi: form.tahapSeleksi,
      hasilSeleksi: form.hasilSeleksi,
      alasanCatatan: form.alasanCatatan.trim(),
      statusKaryawan: form.statusKaryawan,
    };
    onSaveApplicant(record, isEditMode);
    setModalOpen(false);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsing(true);
    setUploadStatus(null);
    try {
      const { records, skippedCount } = await parseApplicantsFile(file);
      if (records.length === 0) {
        setUploadStatus({
          type: 'error',
          text: 'Tidak ada baris pelamar valid yang ditemukan di file tersebut.',
        });
      } else {
        onImportApplicants(records, `Impor dari ${file.name}`);
        setUploadStatus({
          type: 'success',
          text: `Berhasil membaca ${records.length} pelamar dari ${file.name}${
            skippedCount > 0 ? ` (${skippedCount} baris kosong dilewati).` : '.'
          }`,
        });
      }
    } catch (err) {
      setUploadStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file CSV/Excel pelamar.',
      });
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-100 focus:border-[#D4AF37] focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Top Action & Intro Strip */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Rekap Rekrutmen, Interview &amp; Retensi Karyawan HR
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Pantau berapa pelamar yang sudah di-interview, berapa yang lolos (<strong className="text-emerald-300">Deal</strong>), dan berapa yang masih bertahan (<strong className="text-[#E5C158]">Aktif</strong>) di cabang Aa Mart, Berkah Mart, dan Konveksi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {applicants.length === 0 && (
              <button
                type="button"
                onClick={onLoadStarterApplicants}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-3 py-2 text-xs font-semibold text-[#F3D578] hover:bg-[#D4AF37]/25"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Muat 45 Data Rekap Pelamar</span>
              </button>
            )}

            <button
              type="button"
              onClick={downloadApplicantsTemplateExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3140] bg-[#1A1E29] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F3D578]"
            >
              <Download className="h-3.5 w-3.5 text-[#E5C158]" />
              <span>Template Excel</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileUpload}
              className="hidden"
              id="applicant-import-input"
            />
            <button
              type="button"
              disabled={isParsing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-3 py-2 text-xs font-medium text-[#F3D578] hover:bg-[#D4AF37]/15 disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5 text-[#E5C158]" />
              <span>{isParsing ? 'Mengimpor...' : 'Import CSV / Excel'}</span>
            </button>

            <button
              type="button"
              onClick={() => exportApplicantsToExcel(filteredApplicants, summary, activePeriodLabel)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-3 py-2 text-xs font-medium text-[#F3D578] hover:bg-[#D4AF37]/15"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#E5C158]" />
              <span>Export Excel</span>
            </button>

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Pelamar</span>
            </button>
          </div>
        </div>

        {uploadStatus && (
          <div
            role="status"
            className={`mt-4 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs ${
              uploadStatus.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/30 bg-red-500/10 text-red-300'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            <span>{uploadStatus.text}</span>
          </div>
        )}
      </section>

      {/* 4 Core KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-400">Total Pelamar Masuk</p>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono-num text-3xl font-bold text-white">
            {summary.totalPelamar}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            Screening CV: <span className="font-mono-num text-slate-200">{summary.screeningCv}</span> ·{' '}
            {activePeriodLabel}
          </p>
        </div>

        <div className="rounded-xl border border-[#D4AF37]/30 bg-[#141720] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#F3D578]">Sudah Di-Interview</p>
            <Briefcase className="h-4 w-4 text-[#E5C158]" />
          </div>
          <p className="mt-2 font-mono-num text-3xl font-bold text-[#F3D578]">
            {summary.totalInterview}
          </p>
          <p className="mt-1.5 text-xs text-slate-300">
            Offline: <span className="font-mono-num text-white">{summary.interviewOffline}</span> · Online:{' '}
            <span className="font-mono-num text-white">{summary.interviewOnline}</span> ({summary.interviewRate}%)
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-[#141720] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-emerald-300">Lolos Seleksi (Deal)</p>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono-num text-3xl font-bold text-emerald-400">
            {summary.totalDeal}
          </p>
          <p className="mt-1.5 text-xs text-slate-300">
            Konversi interview:{' '}
            <span className="font-mono-num text-emerald-300">{summary.interviewToDealRate}%</span> · Not Deal:{' '}
            <span className="font-mono-num text-red-300">{summary.totalNotDeal}</span>
          </p>
        </div>

        <div className="rounded-xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#141720] to-[#1A1812] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#E5C158]">Masih Bertahan (Aktif)</p>
            <UserCheck className="h-4 w-4 text-[#E5C158]" />
          </div>
          <p className="mt-2 font-mono-num text-3xl font-bold text-white">
            {summary.totalAktif}
          </p>
          <p className="mt-1.5 text-xs text-slate-300">
            Retensi: <span className="font-mono-num font-semibold text-emerald-400">{summary.retentionRate}%</span> · Sudah Keluar:{' '}
            <span className="font-mono-num text-red-400">{summary.totalSudahKeluar}</span>
          </p>
        </div>
      </section>

      {/* Pipeline Chart & Branch / Source Breakdown */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Diagram Funnel Rekrutmen HR
              </h3>
              <p className="text-xs text-slate-400">
                Perbandingan pelamar masuk, interview, lolos Deal, aktif bertahan, hingga yang sudah keluar
              </p>
            </div>
            <span className="rounded-md border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#F3D578]">
              Proses Seleksi: {summary.totalProses} orang
            </span>
          </div>

          <div className="h-64">
            {summary.totalPelamar === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#2C3140] text-xs text-slate-400">
                Belum ada data pelamar untuk ditampilkan pada grafik.
              </div>
            ) : (
              <canvas ref={funnelCanvasRef} />
            )}
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-[#242834] bg-[#141720] p-5 lg:col-span-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Rekap per Kebutuhan Cabang
            </h3>
            <div className="mt-3 space-y-2.5">
              {summary.byBranch.map((b) => (
                <div
                  key={b.cabang}
                  className="flex items-center justify-between rounded-lg border border-[#242834] bg-[#0D0F14] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{b.cabang}</p>
                    <p className="text-[11px] text-slate-400">
                      Pelamar: {b.totalPelamar} · Interview: {b.totalInterview}
                    </p>
                  </div>
                  <div className="text-right font-mono-num text-xs">
                    <p className="text-emerald-400">
                      Deal: <strong>{b.totalDeal}</strong> · Aktif: <strong>{b.totalAktif}</strong>
                    </p>
                    <p className="text-[11px] text-red-400">
                      Keluar: {b.totalSudahKeluar}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-[#242834] pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Sumber Pelamar (Melamar Via)
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {summary.byChannel.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada data sumber pelamar.</p>
              ) : (
                summary.byChannel.map((c) => (
                  <div
                    key={c.channel}
                    className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-[#F3D578]">{c.channel}</span>{' '}
                    <span className="font-mono-num text-slate-300">
                      ({c.totalPelamar} · Deal {c.totalDeal} · Aktif {c.totalAktif})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Filters & Data Table */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242834] pb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Daftar Data Pelamar Kerja
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Menampilkan <strong className="text-[#E5C158]">{filteredApplicants.length}</strong> dari{' '}
              {applicants.length} data pelamar
            </p>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3140] bg-[#1A1E29] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-[#D4AF37]/40 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#E5C158]" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>

        {/* Filter Controls */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="pel-start-date" className="block text-[11px] font-medium text-slate-400">
              Dari Tanggal
            </label>
            <input
              id="pel-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={`${inputClass} font-mono-num`}
            />
          </div>

          <div>
            <label htmlFor="pel-end-date" className="block text-[11px] font-medium text-slate-400">
              Sampai Tanggal
            </label>
            <input
              id="pel-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={`${inputClass} font-mono-num`}
            />
          </div>

          <div>
            <label htmlFor="pel-branch-filter" className="block text-[11px] font-medium text-slate-400">
              Kebutuhan Cabang
            </label>
            <select
              id="pel-branch-filter"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value as 'all' | BranchName)}
              className={inputClass}
            >
              <option value="all">Semua Cabang</option>
              {BRANCH_NAMES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pel-stage-filter" className="block text-[11px] font-medium text-slate-400">
              Tahap Seleksi
            </label>
            <select
              id="pel-stage-filter"
              value={stageFilter}
              onChange={(e) =>
                setStageFilter(e.target.value as 'all' | ApplicantStage | 'Interviewed')
              }
              className={inputClass}
            >
              <option value="all">Semua Tahap</option>
              <option value="Interviewed">Semua Interview (Online + Offline)</option>
              {STAGE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pel-decision-filter" className="block text-[11px] font-medium text-slate-400">
              Keputusan / Status
            </label>
            <select
              id="pel-decision-filter"
              value={
                statusFilter !== 'all'
                  ? `status:${statusFilter}`
                  : decisionFilter !== 'all'
                    ? `decision:${decisionFilter}`
                    : 'all'
              }
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'all') {
                  setDecisionFilter('all');
                  setStatusFilter('all');
                } else if (v.startsWith('decision:')) {
                  setStatusFilter('all');
                  setDecisionFilter(v.replace('decision:', '') as ApplicantDecision);
                } else if (v.startsWith('status:')) {
                  setDecisionFilter('all');
                  setStatusFilter(v.replace('status:', '') as ApplicantEmploymentStatus);
                }
              }}
              className={inputClass}
            >
              <option value="all">Semua Keputusan &amp; Status</option>
              <optgroup label="Hasil Seleksi">
                <option value="decision:Deal">Deal (Lolos)</option>
                <option value="decision:Proses Seleksi">Proses Seleksi</option>
                <option value="decision:Not Deal">Not Deal</option>
              </optgroup>
              <optgroup label="Status Bertahan">
                <option value="status:Aktif">Aktif (Masih Bertahan)</option>
                <option value="status:Sudah Keluar">Sudah Keluar</option>
                <option value="status:Menunggu">Menunggu</option>
                <option value="status:Tidak Sesuai Kriteria">Tidak Sesuai Kriteria</option>
              </optgroup>
            </select>
          </div>

          <div>
            <label htmlFor="pel-search" className="block text-[11px] font-medium text-slate-400">
              Cari Pelamar / Posisi
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="pel-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama, posisi, catatan..."
                className="w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
                <th className="py-3 pr-3">No</th>
                <th className="px-3 py-3">Tanggal &amp; Hari</th>
                <th className="px-3 py-3">Pelamar &amp; Kontak</th>
                <th className="px-3 py-3">Via</th>
                <th className="px-3 py-3">Posisi &amp; Cabang</th>
                <th className="px-3 py-3">Tahap Seleksi</th>
                <th className="px-3 py-3">Deal / Not Deal</th>
                <th className="px-3 py-3">Status Karyawan</th>
                <th className="px-3 py-3">Alasan / Catatan</th>
                <th className="py-3 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D]">
              {filteredApplicants.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-slate-400">
                    Belum ada data pelamar yang cocok dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filteredApplicants.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 font-mono-num text-xs text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-300 whitespace-nowrap">
                      {formatIndonesianLongDate(item.tanggal)}
                    </td>
                    <td className="px-3 py-3 max-w-[230px]">
                      <p className="font-medium text-white truncate" title={item.namaPelamar}>
                        {item.namaPelamar}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 font-mono-num text-[11px] text-slate-400">
                        <Phone className="h-3 w-3 text-slate-500" />
                        <span>{item.noTelp || '-'}</span>
                      </p>
                      <p className="truncate text-[11px] text-slate-500" title={item.alamat}>
                        {item.alamat}
                      </p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="rounded-md border border-[#2C3140] bg-[#0D0F14] px-2 py-0.5 text-[11px] font-medium text-slate-300">
                        {item.melamarVia}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="font-medium text-slate-100">{item.posisiDilamar}</p>
                      <p className="text-[11px] text-[#E5C158]">{item.kebutuhan}</p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${
                          item.tahapSeleksi === 'Screening CV'
                            ? 'border-slate-600/40 bg-slate-700/20 text-slate-300'
                            : 'border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#F3D578]'
                        }`}
                      >
                        {item.tahapSeleksi}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-xs font-semibold ${
                          item.hasilSeleksi === 'Deal'
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                            : item.hasilSeleksi === 'Not Deal'
                              ? 'border-red-500/35 bg-red-500/10 text-red-300'
                              : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        {item.hasilSeleksi}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${
                          item.statusKaryawan === 'Aktif'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : item.statusKaryawan === 'Sudah Keluar'
                              ? 'border-red-500/40 bg-red-500/15 text-red-300'
                              : item.statusKaryawan === 'Tidak Sesuai Kriteria'
                                ? 'border-slate-700 bg-slate-800/60 text-slate-400'
                                : 'border-[#2C3140] bg-[#0D0F14] text-slate-300'
                        }`}
                      >
                        {item.statusKaryawan}
                      </span>
                    </td>
                    <td className="px-3 py-3 max-w-[240px]">
                      <p className="line-clamp-2 text-xs text-slate-300" title={item.alasanCatatan}>
                        {item.alasanCatatan || '-'}
                      </p>
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit pelamar ${item.namaPelamar}`}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#D4AF37]/15 hover:text-[#F3D578]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteApplicant(item.id)}
                          aria-label={`Hapus pelamar ${item.namaPelamar}`}
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-red-500/15 hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pelamar-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#2C3140] bg-[#141720] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#242834] pb-3">
              <h3 id="pelamar-modal-title" className="font-display text-base font-bold text-[#F3D578]">
                {isEditMode ? 'Perbarui Data & Status Pelamar' : 'Tambah Data Pelamar Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup form pelamar"
                className="rounded-md p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="f-pel-tanggal" className="block text-xs font-medium text-slate-300">
                    Tanggal Melamar / Interview
                  </label>
                  <input
                    id="f-pel-tanggal"
                    type="date"
                    value={form.tanggal}
                    onChange={(e) => setForm((p) => ({ ...p, tanggal: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="f-pel-nama" className="block text-xs font-medium text-slate-300">
                    Nama Pelamar
                  </label>
                  <input
                    id="f-pel-nama"
                    type="text"
                    value={form.namaPelamar}
                    onChange={(e) => setForm((p) => ({ ...p, namaPelamar: e.target.value }))}
                    placeholder="Nama lengkap pelamar..."
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="f-pel-telp" className="block text-xs font-medium text-slate-300">
                    No. Telp / WhatsApp
                  </label>
                  <input
                    id="f-pel-telp"
                    type="text"
                    value={form.noTelp}
                    onChange={(e) => setForm((p) => ({ ...p, noTelp: e.target.value }))}
                    placeholder="08xxxxxxxxxx"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="f-pel-via" className="block text-xs font-medium text-slate-300">
                    Melamar Via
                  </label>
                  <input
                    id="f-pel-via"
                    list="pel-via-suggestions"
                    value={form.melamarVia}
                    onChange={(e) => setForm((p) => ({ ...p, melamarVia: e.target.value }))}
                    placeholder="GLINTS / WhatsApp / GMAIL"
                    className={inputClass}
                  />
                  <datalist id="pel-via-suggestions">
                    <option value="GLINTS" />
                    <option value="WhatsApp" />
                    <option value="GMAIL" />
                    <option value="Walk-in" />
                    <option value="Referensi" />
                  </datalist>
                </div>

                <div>
                  <label htmlFor="f-pel-posisi" className="block text-xs font-medium text-slate-300">
                    Posisi yang Dilamar
                  </label>
                  <input
                    id="f-pel-posisi"
                    type="text"
                    value={form.posisiDilamar}
                    onChange={(e) => setForm((p) => ({ ...p, posisiDilamar: e.target.value }))}
                    placeholder="Kasir / Crew Store / Staff Gudang..."
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="f-pel-kebutuhan" className="block text-xs font-medium text-slate-300">
                    Kebutuhan (Cabang)
                  </label>
                  <select
                    id="f-pel-kebutuhan"
                    value={form.kebutuhan}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, kebutuhan: e.target.value as BranchName }))
                    }
                    className={inputClass}
                  >
                    {BRANCH_NAMES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="f-pel-tahap" className="block text-xs font-medium text-slate-300">
                    Tahap Seleksi
                  </label>
                  <select
                    id="f-pel-tahap"
                    value={form.tahapSeleksi}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        tahapSeleksi: e.target.value as ApplicantStage,
                      }))
                    }
                    className={inputClass}
                  >
                    {STAGE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="f-pel-hasil" className="block text-xs font-medium text-slate-300">
                    Deal / Not Deal
                  </label>
                  <select
                    id="f-pel-hasil"
                    value={form.hasilSeleksi}
                    onChange={(e) =>
                      handleDecisionChangeInForm(e.target.value as ApplicantDecision)
                    }
                    className={inputClass}
                  >
                    {DECISION_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="f-pel-status" className="block text-xs font-medium text-slate-300">
                    Status Karyawan (Retensi)
                  </label>
                  <select
                    id="f-pel-status"
                    value={form.statusKaryawan}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        statusKaryawan: e.target.value as ApplicantEmploymentStatus,
                      }))
                    }
                    className={inputClass}
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="f-pel-alamat" className="block text-xs font-medium text-slate-300">
                    Alamat Domisili
                  </label>
                  <input
                    id="f-pel-alamat"
                    type="text"
                    value={form.alamat}
                    onChange={(e) => setForm((p) => ({ ...p, alamat: e.target.value }))}
                    placeholder="Kota / Kecamatan..."
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="f-pel-catatan" className="block text-xs font-medium text-slate-300">
                  Alasan / Catatan Interview
                </label>
                <textarea
                  id="f-pel-catatan"
                  rows={3}
                  value={form.alasanCatatan}
                  onChange={(e) => setForm((p) => ({ ...p, alasanCatatan: e.target.value }))}
                  placeholder="Hasil interview, alasan resign, jadwal training..."
                  className={inputClass}
                />
              </div>

              {formError && <p className="text-xs font-medium text-red-400">{formError}</p>}

              <div className="flex justify-end gap-2 border-t border-[#242834] pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#2C3140] bg-[#1A1E29] px-4 py-2 text-xs font-medium text-slate-300 hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
                >
                  {isEditMode ? 'Simpan Perubahan' : 'Simpan Pelamar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
