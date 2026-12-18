import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CalendarRange,
  Clock,
  Download,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BRANCH_NAMES,
  type AttendanceRecord,
  type AttendanceShift,
  type AttendanceStatus,
  type BranchName,
  type Employee,
} from '../types/hris';
import {
  AA_MART_SHIFT_SCHEDULE,
  evaluateAttendance,
  filterAttendanceRecords,
  formatDateId,
  formatLateDuration,
  formatMonthLabel,
  getMonthKeyFromDateStr,
  normalizeDateRangeBounds,
  resolveShiftStandardTime,
  summarizeEmployeeAttendanceAccumulation,
} from '../utils/hrisLogic';
import {
  downloadAttendanceTemplateExcel,
  exportAttendanceReportToExcel,
  parseAttendanceExcelFile,
} from '../utils/excelUtils';

interface AttendanceViewProps {
  employees: Employee[];
  attendance: AttendanceRecord[];
  attendanceStandardTime: string;
  onUpdateAttendanceStandardTime: (time: string) => void;
  onImportAttendance: (records: AttendanceRecord[]) => void;
  onAddManualAttendance: (record: AttendanceRecord) => void;
  onDeleteAttendance: (id: string) => void;
}

function getOffsetDateIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function AttendanceView({
  employees,
  attendance,
  attendanceStandardTime,
  onUpdateAttendanceStandardTime,
  onImportAttendance,
  onAddManualAttendance,
  onDeleteAttendance,
}: AttendanceViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadMessage, setUploadMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState<'all' | BranchName>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyLateEmployees, setOnlyLateEmployees] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualNama, setManualNama] = useState(employees[0]?.nama ?? '');
  const [manualShift, setManualShift] = useState<AttendanceShift>(() =>
    employees[0]?.cabang === 'Aa Mart' ? 'Shift Pagi' : 'Standar'
  );
  const [manualTanggal, setManualTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [manualMasuk, setManualMasuk] = useState('07:30');
  const [manualPulang, setManualPulang] = useState('17:00');
  const [manualError, setManualError] = useState('');

  const matchedManualEmployee = useMemo(
    () =>
      employees.find(
        (emp) => emp.nama.trim().toLowerCase() === manualNama.trim().toLowerCase()
      ),
    [employees, manualNama]
  );

  const resolvedManualStandard = useMemo(
    () => resolveShiftStandardTime(manualShift, attendanceStandardTime),
    [manualShift, attendanceStandardTime]
  );

  const manualPreviewEvaluation = useMemo(
    () => evaluateAttendance(manualMasuk, resolvedManualStandard),
    [manualMasuk, resolvedManualStandard]
  );

  const availableMonths = useMemo(() => {
    const keys = new Set<string>();
    attendance.forEach((rec) => {
      const m = getMonthKeyFromDateStr(rec.tanggal);
      if (m) keys.add(m);
    });
    return Array.from(keys).sort().reverse();
  }, [attendance]);

  const normalizedRange = useMemo(
    () => normalizeDateRangeBounds(startDate, endDate),
    [startDate, endDate]
  );

  const activePeriodLabel = useMemo(() => {
    if (normalizedRange.minDate && normalizedRange.maxDate) {
      return `${formatDateId(normalizedRange.minDate)} – ${formatDateId(normalizedRange.maxDate)}`;
    }
    if (normalizedRange.minDate) {
      return `Mulai ${formatDateId(normalizedRange.minDate)}`;
    }
    if (normalizedRange.maxDate) {
      return `Sampai ${formatDateId(normalizedRange.maxDate)}`;
    }
    if (monthFilter !== 'all') {
      return `Bulan ${formatMonthLabel(monthFilter)}`;
    }
    return 'Semua Tanggal';
  }, [normalizedRange, monthFilter]);

  const periodAttendanceForSummary = useMemo(
    () =>
      filterAttendanceRecords(attendance, employees, {
        startDate,
        endDate,
        monthFilter,
        branchFilter,
        searchQuery,
        statusFilter: 'all',
      }),
    [attendance, employees, startDate, endDate, monthFilter, branchFilter, searchQuery]
  );

  const filteredAttendance = useMemo(
    () =>
      filterAttendanceRecords(attendance, employees, {
        startDate,
        endDate,
        monthFilter,
        branchFilter,
        statusFilter,
        searchQuery,
      }),
    [attendance, employees, startDate, endDate, monthFilter, branchFilter, statusFilter, searchQuery]
  );

  const employeeAccumulations = useMemo(() => {
    const base = summarizeEmployeeAttendanceAccumulation(periodAttendanceForSummary, employees);
    if (onlyLateEmployees || statusFilter === 'Telat') {
      return base.filter((item) => item.lateCount > 0);
    }
    return base;
  }, [periodAttendanceForSummary, employees, onlyLateEmployees, statusFilter]);

  const maxAccumulatedLateMinutes = useMemo(() => {
    return employeeAccumulations.reduce(
      (max, item) => (item.totalLateMinutes > max ? item.totalLateMinutes : max),
      0
    );
  }, [employeeAccumulations]);

  const summaryStats = useMemo(() => {
    const total = filteredAttendance.length;
    const late = filteredAttendance.filter((r) => r.status === 'Telat');
    const onTime = total - late.length;
    const totalMinutes = late.reduce((acc, r) => acc + r.telatMenit, 0);
    return { total, onTime, lateCount: late.length, totalMinutes };
  }, [filteredAttendance]);

  const hasAnyDateOrPeriodFilter =
    Boolean(startDate) ||
    Boolean(endDate) ||
    monthFilter !== 'all' ||
    branchFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(searchQuery.trim());

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    if (value) {
      setMonthFilter('all');
    }
  };

  const handleEndDateChange = (value: string) => {
    setEndDate(value);
    if (value) {
      setMonthFilter('all');
    }
  };

  const handleMonthFilterChange = (value: string) => {
    setMonthFilter(value);
    if (value !== 'all') {
      setStartDate('');
      setEndDate('');
    }
  };

  const applyLast7DaysPreset = () => {
    setStartDate(getOffsetDateIso(-6));
    setEndDate(getOffsetDateIso(0));
    setMonthFilter('all');
  };

  const applyCurrentMonthPreset = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    setStartDate(`${y}-${m}-01`);
    setEndDate(getOffsetDateIso(0));
    setMonthFilter('all');
  };

  const resetAllFilters = () => {
    setStartDate('');
    setEndDate('');
    setMonthFilter('all');
    setBranchFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
    setOnlyLateEmployees(false);
  };

  const handleManualNamaChange = (value: string) => {
    setManualNama(value);
    const matched = employees.find(
      (emp) => emp.nama.trim().toLowerCase() === value.trim().toLowerCase()
    );
    if (matched?.cabang === 'Aa Mart') {
      if (manualShift === 'Standar') {
        setManualShift('Shift Pagi');
      }
    } else if (matched) {
      setManualShift('Standar');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsing(true);
    setUploadMessage(null);
    try {
      const { records, skippedCount } = await parseAttendanceExcelFile(
        file,
        employees,
        attendanceStandardTime
      );
      if (records.length === 0) {
        setUploadMessage({
          type: 'error',
          text: 'Tidak ada baris absensi valid yang ditemukan. Pastikan kolom bernama: Nama, Tanggal, Jam_Masuk, Jam_Pulang.',
        });
      } else {
        onImportAttendance(records);
        const lateImported = records.filter((r) => r.status === 'Telat').length;
        setUploadMessage({
          type: 'success',
          text: `Berhasil mengimpor ${records.length} data absensi (${records.length - lateImported} Tepat Waktu, ${lateImported} Telat)${
            skippedCount > 0 ? ` · ${skippedCount} baris dilewati.` : '.'
          }`,
        });
      }
    } catch (err) {
      setUploadMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses file Excel.',
      });
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!manualNama.trim() || !manualTanggal || !manualMasuk) {
      setManualError('Nama, tanggal, dan jam masuk wajib diisi.');
      return;
    }
    setManualError('');
    const matched = matchedManualEmployee;
    const standar = resolveShiftStandardTime(manualShift, attendanceStandardTime);
    const { status, telatMenit } = evaluateAttendance(manualMasuk, standar);

    onAddManualAttendance({
      id: `ATT-MAN-${Date.now()}`,
      employeeId: matched?.id,
      nama: matched ? matched.nama : manualNama.trim(),
      tanggal: manualTanggal,
      jamMasuk: manualMasuk,
      jamPulang: manualPulang || '-',
      jamMasukStandar: standar,
      shift: manualShift,
      status,
      telatMenit,
    });
    setManualOpen(false);
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-100 focus:border-[#D4AF37] focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Upload & Template Panel */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Upload Data Absensi Excel (.xlsx / .csv)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Format kolom wajib: <span className="font-mono-num font-medium text-[#E5C158]">Nama</span>,{' '}
              <span className="font-mono-num font-medium text-[#E5C158]">Tanggal</span>,{' '}
              <span className="font-mono-num font-medium text-[#E5C158]">Jam_Masuk</span>,{' '}
              <span className="font-mono-num font-medium text-[#E5C158]">Jam_Pulang</span> (opsional: <span className="font-mono-num text-slate-300">Shift</span>). Jam standar umum: <span className="font-mono-num text-slate-200">{attendanceStandardTime}</span>.
            </p>
            <p className="mt-1.5 text-xs text-[#F3D578]">
              Khusus <strong>Aa Mart</strong> (Input Manual / Kolom Shift):{' '}
              <span className="font-mono-num">
                Shift Pagi ({AA_MART_SHIFT_SCHEDULE['Shift Pagi']}) · Shift Middle ({AA_MART_SHIFT_SCHEDULE['Shift Middle']}) · Shift Siang ({AA_MART_SHIFT_SCHEDULE['Shift Siang']})
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-1.5">
              <Clock className="h-3.5 w-3.5 text-[#E5C158]" />
              <label
                htmlFor="absensi-jam-standar"
                className="text-xs font-medium text-slate-300 whitespace-nowrap"
              >
                Jam Standar Umum
              </label>
              <input
                id="absensi-jam-standar"
                type="time"
                value={attendanceStandardTime}
                onChange={(e) => onUpdateAttendanceStandardTime(e.target.value)}
                className="rounded border border-[#242834] bg-[#141720] px-2 py-0.5 font-mono-num text-xs font-semibold text-[#E5C158] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => downloadAttendanceTemplateExcel(employees)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-3.5 py-2 text-sm font-medium text-[#F3D578] transition-colors hover:bg-[#D4AF37]/15 whitespace-nowrap"
            >
              <Download className="h-4 w-4 text-[#E5C158]" />
              <span>Download Template Excel</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
              id="attendance-excel-input"
            />
            <button
              type="button"
              disabled={isParsing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158] disabled:opacity-60 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              <span>{isParsing ? 'Memproses...' : 'Upload File Excel'}</span>
            </button>
          </div>
        </div>

        {uploadMessage && (
          <div
            role="status"
            className={`mt-4 flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm ${
              uploadMessage.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/30 bg-red-500/10 text-red-300'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            <span>{uploadMessage.text}</span>
          </div>
        )}

        {/* Quick stats strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#242834] pt-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-400">Total Rekaman</p>
            <p className="mt-0.5 font-mono-num text-lg font-semibold text-white">
              {summaryStats.total}
            </p>
            <p className="text-[11px] text-slate-500">{activePeriodLabel}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Tepat Waktu</p>
            <p className="mt-0.5 font-mono-num text-lg font-semibold text-emerald-400">
              {summaryStats.onTime}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Terlambat</p>
            <p className="mt-0.5 font-mono-num text-lg font-semibold text-red-400">
              {summaryStats.lateCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Akumulasi Telat Periode</p>
            <p className="mt-0.5 font-mono-num text-lg font-semibold text-[#E5C158]">
              {formatLateDuration(summaryStats.totalMinutes)}
            </p>
          </div>
        </div>
      </section>

      {/* Date Range Filter & Per-Employee Accumulated Lateness Recap */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex flex-col gap-3 border-b border-[#242834] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-[#E5C158]" />
              <h2 className="font-display text-base font-semibold text-white">
                Filter Rentang Tanggal &amp; Akumulasi Keterlambatan
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Pilih tanggal mulai hingga selesai untuk melihat total akumulasi menit &amp; frekuensi telat setiap karyawan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={applyLast7DaysPreset}
              className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#D4AF37]/50 hover:text-[#F3D578]"
            >
              7 Hari Terakhir
            </button>
            <button
              type="button"
              onClick={applyCurrentMonthPreset}
              className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#D4AF37]/50 hover:text-[#F3D578]"
            >
              Bulan Ini
            </button>
            {hasAnyDateOrPeriodFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3140] bg-[#1A1E29] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#D4AF37]/50 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#E5C158]" />
                <span>Reset Filter</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                exportAttendanceReportToExcel(
                  filteredAttendance,
                  employeeAccumulations,
                  activePeriodLabel
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-3 py-1.5 text-xs font-semibold text-[#F3D578] transition-colors hover:bg-[#D4AF37]/15"
            >
              <Download className="h-3.5 w-3.5 text-[#E5C158]" />
              <span>Export Rekap Excel</span>
            </button>
          </div>
        </div>

        {/* Unified Filter Bar */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="att-start-date" className="block text-[11px] font-medium text-slate-400">
              Dari Tanggal
            </label>
            <input
              id="att-start-date"
              type="date"
              aria-label="Dari tanggal absensi"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className={`${inputClass} font-mono-num`}
            />
          </div>

          <div>
            <label htmlFor="att-end-date" className="block text-[11px] font-medium text-slate-400">
              Sampai Tanggal
            </label>
            <input
              id="att-end-date"
              type="date"
              aria-label="Sampai tanggal absensi"
              value={endDate}
              onChange={(e) => handleEndDateChange(e.target.value)}
              className={`${inputClass} font-mono-num`}
            />
          </div>

          <div>
            <label htmlFor="att-branch-filter" className="block text-[11px] font-medium text-slate-400">
              Cabang
            </label>
            <select
              id="att-branch-filter"
              aria-label="Filter cabang absensi"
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
            <label htmlFor="att-month-filter" className="block text-[11px] font-medium text-slate-400">
              Atau Pilih Bulan
            </label>
            <select
              id="att-month-filter"
              aria-label="Filter bulan absensi"
              value={monthFilter}
              onChange={(e) => handleMonthFilterChange(e.target.value)}
              className={inputClass}
            >
              <option value="all">Semua Bulan</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="att-status-filter" className="block text-[11px] font-medium text-slate-400">
              Status Kehadiran
            </label>
            <select
              id="att-status-filter"
              aria-label="Filter status absensi"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | AttendanceStatus)}
              className={inputClass}
            >
              <option value="all">Semua Status</option>
              <option value="Tepat Waktu">Tepat Waktu</option>
              <option value="Telat">Telat</option>
            </select>
          </div>

          <div>
            <label htmlFor="att-search-input" className="block text-[11px] font-medium text-slate-400">
              Cari Karyawan
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="att-search-input"
                type="search"
                aria-label="Cari nama absensi"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama karyawan..."
                className="w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Per-Employee Lateness Accumulation Table */}
        <div className="mt-5 border-t border-[#242834] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-white">
                Akumulasi Keterlambatan per Karyawan
              </h3>
              <span className="rounded-md border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-0.5 text-xs font-medium text-[#F3D578]">
                {activePeriodLabel}
              </span>
              <span className="text-xs text-slate-400">
                ({employeeAccumulations.length} karyawan)
              </span>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-[#2C3140] bg-[#0D0F14] p-0.5">
              <button
                type="button"
                onClick={() => setOnlyLateEmployees(false)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  !onlyLateEmployees && statusFilter !== 'Telat'
                    ? 'bg-[#D4AF37] text-[#0A0B0E]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Semua Hadir
              </button>
              <button
                type="button"
                onClick={() => setOnlyLateEmployees(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  onlyLateEmployees || statusFilter === 'Telat'
                    ? 'bg-[#D4AF37] text-[#0A0B0E]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Hanya Yang Telat
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
                  <th className="py-2.5 pr-4">Nama Karyawan</th>
                  <th className="px-3 py-2.5 text-center">Total Hadir</th>
                  <th className="px-3 py-2.5 text-center">Tepat Waktu</th>
                  <th className="px-3 py-2.5 text-center">Frekuensi Telat</th>
                  <th className="px-3 py-2.5 text-right">Akumulasi Telat</th>
                  <th className="py-2.5 pl-4 text-right">Rata-rata / Telat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E222D]">
                {employeeAccumulations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-slate-400">
                      Tidak ada data akumulasi absensi pada rentang tanggal yang dipilih.
                    </td>
                  </tr>
                ) : (
                  employeeAccumulations.map((item) => {
                    const barRatio =
                      maxAccumulatedLateMinutes > 0
                        ? Math.max(4, Math.round((item.totalLateMinutes / maxAccumulatedLateMinutes) * 100))
                        : 0;
                    const isFocused =
                      searchQuery.trim().toLowerCase() === item.nama.trim().toLowerCase();

                    return (
                      <tr key={item.key} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSearchQuery(isFocused ? '' : item.nama)}
                            title={
                              isFocused
                                ? 'Klik untuk tampilkan semua karyawan'
                                : `Filter log harian untuk ${item.nama}`
                            }
                            className="text-left group"
                          >
                            <p className="font-medium text-slate-100 group-hover:text-[#F3D578] transition-colors">
                              {item.nama}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {item.cabang}
                              {isFocused && (
                                <span className="ml-1.5 text-[#E5C158]">(Difilter)</span>
                              )}
                            </p>
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono-num text-slate-200 whitespace-nowrap">
                          {item.totalRecords} hr
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono-num text-emerald-400 whitespace-nowrap">
                          {item.onTimeCount} hr
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 font-mono-num text-xs font-medium ${
                              item.lateCount > 0
                                ? 'border-red-500/30 bg-red-500/10 text-red-300'
                                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                            }`}
                          >
                            {item.lateCount}x
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-end gap-1">
                            <span
                              className={`font-mono-num font-semibold ${
                                item.totalLateMinutes > 0 ? 'text-[#E5C158]' : 'text-slate-500'
                              }`}
                            >
                              {formatLateDuration(item.totalLateMinutes)}
                            </span>
                            {item.totalLateMinutes > 0 && (
                              <progress
                                value={barRatio}
                                max={100}
                                aria-label={`Proporsi akumulasi telat ${item.nama}`}
                                className="h-1.5 w-24 overflow-hidden rounded-full bg-[#242834] [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-[#242834] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-gradient-to-r [&::-webkit-progress-value]:from-[#D4AF37] [&::-webkit-progress-value]:to-red-400 [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-[#D4AF37]"
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 pl-4 text-right font-mono-num text-xs text-slate-300 whitespace-nowrap">
                          {item.lateCount > 0 ? `${item.averageLateMinutes} mnt` : '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Attendance Log Table */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex flex-col gap-3 border-b border-[#242834] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Log Kehadiran &amp; Keterlambatan Harian
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Menampilkan {filteredAttendance.length} rekaman pada periode{' '}
              <span className="text-[#E5C158]">{activePeriodLabel}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-3.5 py-2 text-sm font-medium text-[#F3D578] hover:bg-[#D4AF37]/15 whitespace-nowrap shrink-0 sm:self-auto"
          >
            <Plus className="h-4 w-4 text-[#E5C158]" />
            <span>Input Manual / Shift</span>
          </button>
        </div>

        {manualOpen && (
          <form
            onSubmit={handleManualSubmit}
            className="mt-4 space-y-3 rounded-lg border border-[#D4AF37]/30 bg-[#0E1015] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242834] pb-2.5">
              <p className="text-xs font-semibold text-[#F3D578]">
                Input Absensi Manual (Mendukung Shift Pagi, Middle &amp; Siang Aa Mart)
              </p>
              {matchedManualEmployee && (
                <span className="rounded-md border border-[#2C3140] bg-[#141720] px-2 py-0.5 text-[11px] text-slate-300">
                  Cabang: <strong className="text-[#E5C158]">{matchedManualEmployee.cabang}</strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label htmlFor="man-nama" className="block text-xs font-medium text-slate-300">
                  Nama Karyawan
                </label>
                <input
                  id="man-nama"
                  list="man-emp-list"
                  value={manualNama}
                  onChange={(e) => handleManualNamaChange(e.target.value)}
                  placeholder="Pilih / ketik nama..."
                  className={inputClass}
                />
                <datalist id="man-emp-list">
                  {employees.map((e) => (
                    <option key={e.id} value={e.nama}>
                      {e.cabang}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label htmlFor="man-shift" className="block text-xs font-medium text-slate-300">
                  Shift / Jam Masuk Standar
                </label>
                <select
                  id="man-shift"
                  value={manualShift}
                  onChange={(e) => setManualShift(e.target.value as AttendanceShift)}
                  className={inputClass}
                >
                  <option value="Shift Pagi">Shift Pagi — 07:30 (Aa Mart)</option>
                  <option value="Shift Middle">Shift Middle — 10:00 (Aa Mart)</option>
                  <option value="Shift Siang">Shift Siang — 12:00 (Aa Mart)</option>
                  <option value="Standar">Standar Umum ({attendanceStandardTime})</option>
                </select>
              </div>

              <div>
                <label htmlFor="man-tanggal" className="block text-xs font-medium text-slate-300">
                  Tanggal
                </label>
                <input
                  id="man-tanggal"
                  type="date"
                  value={manualTanggal}
                  onChange={(e) => setManualTanggal(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="man-masuk" className="block text-xs font-medium text-slate-300">
                  Jam Masuk Aktual
                </label>
                <input
                  id="man-masuk"
                  type="time"
                  value={manualMasuk}
                  onChange={(e) => setManualMasuk(e.target.value)}
                  className={`${inputClass} font-mono-num`}
                />
              </div>
              <div>
                <label htmlFor="man-pulang" className="block text-xs font-medium text-slate-300">
                  Jam Pulang
                </label>
                <input
                  id="man-pulang"
                  type="time"
                  value={manualPulang}
                  onChange={(e) => setManualPulang(e.target.value)}
                  className={`${inputClass} font-mono-num`}
                />
              </div>
            </div>

            {/* Live Status Preview */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#242834] bg-[#141720] px-3.5 py-2 text-xs">
              <div className="text-slate-300">
                Aturan aktif: <strong className="text-white">{manualShift}</strong> · Batas masuk tepat waktu:{' '}
                <strong className="font-mono-num text-[#E5C158]">{resolvedManualStandard}</strong>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Hasil Otomatis:</span>
                <span
                  className={`rounded-md border px-2 py-0.5 font-semibold ${
                    manualPreviewEvaluation.status === 'Tepat Waktu'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-red-500/30 bg-red-500/10 text-red-300'
                  }`}
                >
                  {manualPreviewEvaluation.status === 'Tepat Waktu'
                    ? 'Tepat Waktu (0 menit)'
                    : `Telat (+${manualPreviewEvaluation.telatMenit} menit)`}
                </span>
              </div>
            </div>

            {manualError && <p className="text-xs font-medium text-red-400">{manualError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="rounded-lg border border-[#2C3140] bg-[#1A1E29] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
              >
                Simpan Absensi
              </button>
            </div>
          </form>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
                <th className="py-3 pr-4">Tanggal</th>
                <th className="px-3 py-3">Nama Karyawan</th>
                <th className="px-3 py-3 text-center">Shift &amp; Jam Standar</th>
                <th className="px-3 py-3 text-center">Jam Masuk</th>
                <th className="px-3 py-3 text-center">Jam Pulang</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Keterlambatan</th>
                <th className="py-3 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D]">
              {filteredAttendance.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                    Belum ada rekaman absensi yang cocok pada rentang tanggal ini.
                  </td>
                </tr>
              ) : (
                filteredAttendance.map((rec) => {
                  const empBranch = employees.find(
                    (e) =>
                      (rec.employeeId && e.id === rec.employeeId) ||
                      e.nama.trim().toLowerCase() === rec.nama.trim().toLowerCase()
                  )?.cabang;
                  const shiftLabel = rec.shift && rec.shift !== 'Standar' ? rec.shift : 'Standar';

                  return (
                    <tr key={rec.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-mono-num text-xs text-slate-400 whitespace-nowrap">
                        {formatDateId(rec.tanggal)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <p className="font-medium text-slate-100">{rec.nama}</p>
                        {empBranch && (
                          <p className="text-[11px] text-slate-400">{empBranch}</p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span className="font-mono-num text-xs font-medium text-[#E5C158]">
                          {rec.jamMasukStandar}
                        </span>
                        <p className="text-[11px] text-slate-400">{shiftLabel}</p>
                      </td>
                      <td className="px-3 py-3 text-center font-mono-num font-medium text-white whitespace-nowrap">
                        {rec.jamMasuk}
                      </td>
                      <td className="px-3 py-3 text-center font-mono-num text-slate-300 whitespace-nowrap">
                        {rec.jamPulang}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${
                            rec.status === 'Tepat Waktu'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              : 'border-red-500/30 bg-red-500/10 text-red-300'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono-num whitespace-nowrap ${
                          rec.telatMenit > 0 ? 'font-semibold text-red-400' : 'text-slate-500'
                        }`}
                      >
                        {rec.telatMenit > 0 ? `+${rec.telatMenit} menit` : '0 menit'}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteAttendance(rec.id)}
                          aria-label={`Hapus absensi ${rec.nama} tanggal ${rec.tanggal}`}
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-red-500/15 hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}


