import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Chart from 'chart.js/auto';
import {
  BarChart3,
  Check,
  Download,
  Pencil,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  BranchRevenueRecord,
  RetailBranchName,
} from '../types/hris';
import {
  calculateBranchRevenueSummary,
  calculateDailyRevenueSeries,
  calculateRankedDaysByDate,
  calculateRankedDaysByWeekday,
  formatDateId,
  formatRupiah,
} from '../utils/hrisLogic';
import { exportBranchRevenueToExcel } from '../utils/excelUtils';

interface BranchRevenuePanelProps {
  cabang: RetailBranchName;
  revenues: BranchRevenueRecord[];
  targetOmset: number;
  onAddRevenue: (record: Omit<BranchRevenueRecord, 'id'>) => void;
  onDeleteRevenue: (id: string) => void;
  onUpdateTarget: (cabang: RetailBranchName, newTarget: number) => void;
}

export function BranchRevenuePanel({
  cabang,
  revenues,
  targetOmset,
  onAddRevenue,
  onDeleteRevenue,
  onUpdateTarget,
}: BranchRevenuePanelProps) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [tanggal, setTanggal] = useState(todayStr);
  const [omsetInput, setOmsetInput] = useState('');
  const [catatan, setCatatan] = useState('');
  const [formError, setFormError] = useState('');

  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState(String(targetOmset));
  const [rankMode, setRankMode] = useState<'tanggal' | 'hari'>('tanggal');

  const chartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);
  const rankedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rankedChartInstanceRef = useRef<Chart | null>(null);

  const summary = useMemo(
    () => calculateBranchRevenueSummary(cabang, revenues, targetOmset, todayStr),
    [cabang, revenues, targetOmset, todayStr]
  );

  const dailySeries = useMemo(
    () => calculateDailyRevenueSeries(cabang, revenues, 14),
    [cabang, revenues]
  );

  const rankedByDate = useMemo(
    () => calculateRankedDaysByDate(cabang, revenues, 14),
    [cabang, revenues]
  );

  const rankedByWeekday = useMemo(
    () => calculateRankedDaysByWeekday(cabang, revenues),
    [cabang, revenues]
  );

  const sortedBranchEntries = useMemo(() => {
    const asc = revenues
      .filter((r) => r.cabang === cabang)
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    let running = 0;
    const withRunning = asc.map((item) => {
      running += item.omset;
      return { ...item, runningAccumulation: running };
    });

    return withRunning.reverse();
  }, [revenues, cabang]);

  useEffect(() => {
    setTargetInput(String(targetOmset));
    setEditingTarget(false);
  }, [cabang, targetOmset]);

  useEffect(() => {
    const canvas = chartCanvasRef.current;
    if (!canvas) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
      chartInstanceRef.current = null;
    }

    if (dailySeries.length === 0) return;

    chartInstanceRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: dailySeries.map((d) => d.label),
        datasets: [
          {
            label: `Omset Harian (${cabang})`,
            data: dailySeries.map((d) => d.omset),
            backgroundColor: '#D4AF37',
            borderRadius: 6,
            barPercentage: 0.7,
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
              label: (ctx) => {
                const point = dailySeries[ctx.dataIndex];
                if (!point) return '';
                return [
                  `Omset: ${formatRupiah(point.omset)}`,
                  `Akumulasi s/d tanggal ini: ${formatRupiah(point.akumulasi)}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: '#94A3B8',
              font: { family: "'DM Sans', sans-serif", size: 11 },
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: '#242834' },
            ticks: {
              color: '#94A3B8',
              font: { family: "'JetBrains Mono', monospace", size: 11 },
              callback: (val) => {
                const num = Number(val);
                if (num >= 1_000_000) return `Rp ${(num / 1_000_000).toFixed(1)}jt`;
                if (num >= 1_000) return `Rp ${Math.round(num / 1_000)}rb`;
                return `Rp ${num}`;
              },
            },
          },
        },
      },
    });

    return () => {
      chartInstanceRef.current?.destroy();
      chartInstanceRef.current = null;
    };
  }, [dailySeries, cabang]);

  // Chart 2: Diagram Hari Teramai sampai Tersepi (diurutkan menurun)
  useEffect(() => {
    const canvas = rankedCanvasRef.current;
    if (!canvas) return;

    if (rankedChartInstanceRef.current) {
      rankedChartInstanceRef.current.destroy();
      rankedChartInstanceRef.current = null;
    }

    const activeItems =
      rankMode === 'tanggal'
        ? rankedByDate.map((item) => ({
            label: item.label,
            value: item.omset,
            extra: `Peringkat #${item.rank} · ${formatDateId(item.tanggal)}`,
          }))
        : rankedByWeekday.map((item) => ({
            label: item.label,
            value: item.averageOmset,
            extra: `Rata-rata dari ${item.dayCount} hari · Total ${formatRupiah(item.totalOmset)}`,
          }));

    if (activeItems.length === 0) return;

    const totalBars = activeItems.length;
    const barColors = activeItems.map((_, idx) => {
      if (idx === 0) return '#F3D578'; // Paling ramai
      if (idx < Math.ceil(totalBars / 2)) return '#D4AF37';
      if (idx === totalBars - 1 && totalBars > 1) return '#64748B'; // Paling sepi
      return '#94A3B8';
    });

    rankedChartInstanceRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: activeItems.map((i) => i.label),
        datasets: [
          {
            label:
              rankMode === 'tanggal'
                ? `Omset Harian (${cabang})`
                : `Rata-rata Omset per Hari (${cabang})`,
            data: activeItems.map((i) => i.value),
            backgroundColor: barColors,
            borderRadius: 6,
            barThickness: 20,
          },
        ],
      },
      options: {
        indexAxis: 'y',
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
              label: (ctx) => {
                const item = activeItems[ctx.dataIndex];
                if (!item) return '';
                return [
                  `${rankMode === 'tanggal' ? 'Omset' : 'Rata-rata'}: ${formatRupiah(item.value)}`,
                  item.extra,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: '#242834' },
            ticks: {
              color: '#94A3B8',
              font: { family: "'JetBrains Mono', monospace", size: 11 },
              callback: (val) => {
                const num = Number(val);
                if (num >= 1_000_000) return `Rp ${(num / 1_000_000).toFixed(1)}jt`;
                if (num >= 1_000) return `Rp ${Math.round(num / 1_000)}rb`;
                return `Rp ${num}`;
              },
            },
          },
          y: {
            grid: { display: false },
            ticks: {
              color: '#E2E8F0',
              font: { family: "'DM Sans', sans-serif", size: 12, weight: 500 },
            },
          },
        },
      },
    });

    return () => {
      rankedChartInstanceRef.current?.destroy();
      rankedChartInstanceRef.current = null;
    };
  }, [rankMode, rankedByDate, rankedByWeekday, cabang]);

  const handleRevenueSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericOmset = Number(omsetInput);
    if (!tanggal) {
      setFormError('Tanggal omset wajib diisi.');
      return;
    }
    if (!Number.isFinite(numericOmset) || numericOmset <= 0) {
      setFormError('Nominal omset harian harus lebih besar dari Rp 0.');
      return;
    }

    setFormError('');
    onAddRevenue({
      cabang,
      tanggal,
      omset: Math.round(numericOmset),
      catatan: catatan.trim() || `Penjualan harian ${cabang}`,
    });
    setOmsetInput('');
    setCatatan('');
  };

  const handleSaveTarget = () => {
    const val = Number(targetInput);
    if (!Number.isFinite(val) || val < 0) return;
    onUpdateTarget(cabang, Math.round(val));
    setEditingTarget(false);
  };

  const progressWidth = Math.min(100, Math.max(0, summary.persentaseTarget));

  return (
    <section
      data-testid={`branch-revenue-${cabang.replace(/\s+/g, '-').toLowerCase()}`}
      className="space-y-5 rounded-xl border border-[#D4AF37]/30 bg-[#141720] p-5"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#242834] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#E5C158]" />
            <h2 className="font-display text-base font-semibold text-white">
              Laporan Omset Harian &amp; Target — {cabang}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Pantau omset harian, target omset cabang, dan total akumulasi omset {cabang} secara real time.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            exportBranchRevenueToExcel(cabang, revenues, summary)
          }
          className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-3.5 py-2 text-xs font-medium text-[#F3D578] transition-colors hover:bg-[#D4AF37]/15 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-[#E5C158]" />
          <span>Export Omset {cabang} (.xlsx)</span>
        </button>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4">
          <p className="text-xs font-medium text-slate-400">
            {summary.omsetHariIni > 0
              ? 'Omset Hari Ini'
              : 'Omset Harian Terbaru'}
          </p>
          <p className="mt-1.5 font-mono-num text-xl font-bold text-[#F3D578]">
            {formatRupiah(
              summary.omsetHariIni > 0
                ? summary.omsetHariIni
                : summary.omsetTerbaru
            )}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400">
            {summary.omsetHariIni > 0
              ? `Tanggal ${formatDateId(todayStr)}`
              : summary.tanggalTerbaru
                ? `Terakhir dicatat ${formatDateId(summary.tanggalTerbaru)}`
                : 'Belum ada input omset'}
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4">
          <p className="text-xs font-medium text-slate-400">
            Total Akumulasi Omset
          </p>
          <p
            data-testid="branch-total-akumulasi"
            className="mt-1.5 font-mono-num text-xl font-bold text-white"
          >
            {formatRupiah(summary.totalAkumulasi)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
            {summary.jumlahHariTercatat} hari tercatat · Rata-rata{' '}
            {formatRupiah(summary.rataRataHarian)}/hr
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">
              Total Target Omset
            </p>
            {!editingTarget && (
              <button
                type="button"
                onClick={() => setEditingTarget(true)}
                aria-label={`Ubah target omset ${cabang}`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E5C158] hover:underline"
              >
                <Pencil className="h-3 w-3" />
                <span>Ubah</span>
              </button>
            )}
          </div>

          {editingTarget ? (
            <div className="mt-1.5 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                step={100000}
                aria-label={`Nominal target omset ${cabang}`}
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className="w-full rounded-md border border-[#D4AF37]/50 bg-[#141720] px-2.5 py-1 font-mono-num text-sm font-semibold text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveTarget}
                aria-label="Simpan target omset"
                className="rounded-md bg-[#D4AF37] p-1.5 text-[#0A0B0E] hover:bg-[#E5C158]"
              >
                <Check className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <p
              data-testid="branch-target-omset"
              className="mt-1.5 font-mono-num text-xl font-bold text-white"
            >
              {formatRupiah(summary.targetOmset)}
            </p>
          )}
          <p className="mt-1.5 text-[11px] text-slate-400">
            Target cabang {cabang}
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">
              Pencapaian Target
            </p>
            <Target className="h-3.5 w-3.5 text-[#E5C158]" />
          </div>
          <p
            className={`mt-1.5 font-mono-num text-xl font-bold ${
              summary.persentaseTarget >= 100
                ? 'text-emerald-400'
                : summary.persentaseTarget >= 50
                  ? 'text-[#E5C158]'
                  : 'text-slate-100'
            }`}
          >
            {summary.persentaseTarget}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#242834]">
            <div
              className={`h-full transition-all ${
                summary.persentaseTarget >= 100
                  ? 'bg-emerald-400'
                  : 'bg-[#D4AF37]'
              }`}
              style={{ width: `${progressWidth}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
            {summary.selisihTarget <= 0
              ? `Melampaui target ${formatRupiah(Math.abs(summary.selisihTarget))}`
              : `Kurang ${formatRupiah(summary.selisihTarget)} lagi`}
          </p>
        </div>
      </div>

      {/* Chart + Daily Input Form */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-[#242834] bg-[#0E1015] p-4 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#242834] pb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Grafik Omset Harian ({cabang})
            </h3>
            <span className="text-[11px] text-slate-400">
              14 hari tercatat terakhir
            </span>
          </div>
          <div className="mt-3 h-56 w-full">
            {dailySeries.length > 0 ? (
              <canvas
                ref={chartCanvasRef}
                aria-label={`Grafik omset harian ${cabang}`}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Belum ada riwayat omset harian untuk {cabang}.
              </div>
            )}
          </div>
        </div>

        <form
          onSubmit={handleRevenueSubmit}
          noValidate
          className="rounded-xl border border-[#242834] bg-[#0E1015] p-4 lg:col-span-5"
        >
          <h3 className="border-b border-[#242834] pb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
            Input Omset Harian — {cabang}
          </h3>

          <div className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="omset-tanggal"
                className="block text-xs font-medium text-slate-300"
              >
                Tanggal
              </label>
              <input
                id="omset-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2C3140] bg-[#141720] px-3 py-2 text-sm text-slate-100 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="omset-nominal"
                className="block text-xs font-medium text-slate-300"
              >
                Nominal Omset Harian (Rp)
              </label>
              <input
                id="omset-nominal"
                type="number"
                min={1}
                step={1000}
                value={omsetInput}
                onChange={(e) => setOmsetInput(e.target.value)}
                placeholder="Contoh: 5500000"
                className="mt-1 w-full rounded-lg border border-[#2C3140] bg-[#141720] px-3 py-2 font-mono-num text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="omset-catatan"
                className="block text-xs font-medium text-slate-300"
              >
                Catatan Shift / Keterangan
              </label>
              <input
                id="omset-catatan"
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Penjualan kasir pagi & sore"
                className="mt-1 w-full rounded-lg border border-[#2C3140] bg-[#141720] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            {formError && (
              <p className="text-xs font-medium text-red-400" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158]"
            >
              <Plus className="h-4 w-4" />
              <span>Simpan Omset Harian</span>
            </button>
          </div>
        </form>
      </div>

      {/* Diagram Hari Teramai sampai Tersepi (Sorted Descending) */}
      <div
        data-testid="branch-ranked-days-diagram"
        className="rounded-xl border border-[#242834] bg-[#0E1015] p-4"
      >
        <div className="flex flex-col gap-3 border-b border-[#242834] pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#E5C158]" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Diagram Hari Teramai s/d Tersepi — {cabang}
              </h3>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Diurutkan otomatis dari omset tertinggi (paling ramai) hingga terendah (paling sepi).
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Mode urutan hari teramai ke tersepi"
            className="inline-flex shrink-0 rounded-lg border border-[#242834] bg-[#141720] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rankMode === 'tanggal'}
              onClick={() => setRankMode('tanggal')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                rankMode === 'tanggal'
                  ? 'bg-[#D4AF37] font-semibold text-[#0A0B0E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Per Tanggal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rankMode === 'hari'}
              onClick={() => setRankMode('hari')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                rankMode === 'hari'
                  ? 'bg-[#D4AF37] font-semibold text-[#0A0B0E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Per Hari (Sen–Min)
            </button>
          </div>
        </div>

        {((rankMode === 'tanggal' && rankedByDate.length > 0) ||
          (rankMode === 'hari' && rankedByWeekday.length > 0)) && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(() => {
              const items =
                rankMode === 'tanggal'
                  ? rankedByDate.map((i) => ({ label: i.label, val: i.omset }))
                  : rankedByWeekday.map((i) => ({ label: i.label, val: i.averageOmset }));
              const busiest = items[0];
              const quietest = items[items.length - 1];
              return (
                <>
                  <div className="flex items-center justify-between rounded-lg border border-[#D4AF37]/30 bg-[#141720] px-3.5 py-2 text-xs">
                    <span className="font-medium text-[#F3D578]">
                      Teramai: {busiest.label}
                    </span>
                    <span className="font-mono-num font-bold text-white">
                      {formatRupiah(busiest.val)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-[#242834] bg-[#141720] px-3.5 py-2 text-xs">
                    <span className="font-medium text-slate-300">
                      Tersepi: {quietest.label}
                    </span>
                    <span className="font-mono-num font-semibold text-slate-300">
                      {formatRupiah(quietest.val)}
                    </span>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        <div
          className={`mt-3 w-full ${
            (rankMode === 'tanggal' ? rankedByDate.length : rankedByWeekday.length) > 8
              ? 'h-96'
              : (rankMode === 'tanggal' ? rankedByDate.length : rankedByWeekday.length) > 5
                ? 'h-72'
                : 'h-60'
          }`}
        >
          {(rankMode === 'tanggal' ? rankedByDate.length : rankedByWeekday.length) > 0 ? (
            <canvas
              ref={rankedCanvasRef}
              aria-label={`Diagram hari teramai sampai tersepi ${cabang}`}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              Belum ada data omset harian untuk mengurutkan hari teramai hingga tersepi.
            </div>
          )}
        </div>
      </div>

      {/* Daily Omset History Table */}
      <div className="overflow-x-auto rounded-xl border border-[#242834] bg-[#0E1015] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Riwayat Omset Harian ({sortedBranchEntries.length} catatan)
          </h3>
          <span className="font-mono-num text-xs text-[#E5C158]">
            Akumulasi: {formatRupiah(summary.totalAkumulasi)}
          </span>
        </div>

        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
              <th className="py-2.5 pr-3">Tanggal</th>
              <th className="px-3 py-2.5 text-right">Omset Harian</th>
              <th className="px-3 py-2.5 text-right">Akumulasi Berjalan</th>
              <th className="px-3 py-2.5">Catatan</th>
              <th className="py-2.5 pl-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E222D]">
            {sortedBranchEntries.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                  Belum ada catatan omset harian untuk {cabang}.
                </td>
              </tr>
            ) : (
              sortedBranchEntries.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-3 font-mono-num text-xs text-slate-200 whitespace-nowrap">
                    {formatDateId(item.tanggal)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#F3D578] whitespace-nowrap">
                    {formatRupiah(item.omset)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num text-xs text-slate-300 whitespace-nowrap">
                    {formatRupiah(item.runningAccumulation)}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-400">
                    {item.catatan}
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onDeleteRevenue(item.id)}
                      aria-label={`Hapus omset tanggal ${item.tanggal}`}
                      className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-red-500/15 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
