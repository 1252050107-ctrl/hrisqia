import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { ArrowRight } from 'lucide-react';
import type {
  AttendanceRecord,
  Employee,
  HrNote,
  NavSection,
  PerformanceBreakdown,
  Transaction,
} from '../types/hris';
import {
  calculateMonthlyComparison,
  calculatePettyCashSummary,
  formatDateId,
  formatMonthLabel,
  formatRupiah,
  getCurrentMonthKey,
  getMonthKeyFromDateStr,
  calculateWalletSummaries,
  normalizeFinanceWallet,
} from '../utils/hrisLogic';

interface DashboardViewProps {
  employees: Employee[];
  transactions: Transaction[];
  attendance: AttendanceRecord[];
  notes: HrNote[];
  performances: PerformanceBreakdown[];
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  employees,
  transactions,
  attendance,
  notes,
  performances,
  onNavigate,
}: DashboardViewProps) {
  const financeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const perfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const financeChartRef = useRef<Chart | null>(null);
  const perfChartRef = useRef<Chart | null>(null);

  const currentMonth = getCurrentMonthKey();
  const financeSummary = calculatePettyCashSummary(transactions, currentMonth, 'Petty Cash');
  const walletSummaries = calculateWalletSummaries(transactions, currentMonth);
  const monthlySeries = calculateMonthlyComparison(transactions, 6);

  const activeEmployees = employees.filter((e) => e.statusAktif === 'Aktif');
  const currentMonthLateRecords = attendance.filter(
    (rec) =>
      getMonthKeyFromDateStr(rec.tanggal) === currentMonth &&
      rec.status === 'Telat'
  );
  const totalLateMinutesMonth = currentMonthLateRecords.reduce(
    (sum, rec) => sum + rec.telatMenit,
    0
  );

  const rankedPerformances = [...performances]
    .filter((p) => p.employee.statusAktif === 'Aktif')
    .sort((a, b) => b.totalScore - a.totalScore);

  const recentTransactions = [...transactions]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .slice(0, 4);

  const recentNotes = [...notes]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .slice(0, 4);

  // Chart 1: Pemasukan vs Pengeluaran (Black & Gold palette)
  useEffect(() => {
    const canvas = financeCanvasRef.current;
    if (!canvas) return;

    if (financeChartRef.current) {
      financeChartRef.current.destroy();
    }

    financeChartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: monthlySeries.map((m) => m.label),
        datasets: [
          {
            label: 'Pemasukan',
            data: monthlySeries.map((m) => m.pemasukan),
            backgroundColor: '#D4AF37',
            borderRadius: 6,
            barPercentage: 0.72,
            categoryPercentage: 0.65,
          },
          {
            label: 'Pengeluaran',
            data: monthlySeries.map((m) => m.pengeluaran),
            backgroundColor: '#64748B',
            borderRadius: 6,
            barPercentage: 0.72,
            categoryPercentage: 0.65,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              boxWidth: 12,
              boxHeight: 12,
              useBorderRadius: true,
              borderRadius: 3,
              color: '#CBD5E1',
              font: {
                family: "'DM Sans', sans-serif",
                size: 12,
              },
            },
          },
          tooltip: {
            backgroundColor: '#0E1015',
            borderColor: '#D4AF37',
            borderWidth: 1,
            titleColor: '#F8FAFC',
            bodyColor: '#E2E8F0',
            callbacks: {
              label: (ctx) => {
                const val = typeof ctx.parsed.y === 'number' ? ctx.parsed.y : 0;
                return `${ctx.dataset.label}: ${formatRupiah(val)}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: '#94A3B8',
              font: { family: "'DM Sans', sans-serif", size: 12 },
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
      financeChartRef.current?.destroy();
      financeChartRef.current = null;
    };
  }, [monthlySeries]);

  // Chart 2: Peringkat Skor Efektivitas Karyawan
  useEffect(() => {
    const canvas = perfCanvasRef.current;
    if (!canvas) return;

    if (perfChartRef.current) {
      perfChartRef.current.destroy();
    }

    const barColors = rankedPerformances.map((item) => {
      if (item.totalScore >= 85) return '#10B981';
      if (item.totalScore >= 70) return '#D4AF37';
      return '#EF4444';
    });

    perfChartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: rankedPerformances.map((item) => item.employee.nama),
        datasets: [
          {
            label: 'Skor Efektivitas',
            data: rankedPerformances.map((item) => item.totalScore),
            backgroundColor: barColors,
            borderRadius: 6,
            barThickness: 22,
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
                const item = rankedPerformances[ctx.dataIndex];
                if (!item) return '';
                return `Skor: ${item.totalScore}/100 (${item.badge})`;
              },
            },
          },
        },
        scales: {
          x: {
            min: 0,
            max: 100,
            grid: { color: '#242834' },
            ticks: {
              color: '#94A3B8',
              font: { family: "'JetBrains Mono', monospace", size: 11 },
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
      perfChartRef.current?.destroy();
      perfChartRef.current = null;
    };
  }, [rankedPerformances]);

  return (
    <div className="space-y-6">
      {/* KPI Summary Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">Sisa Saldo Petty Cash</p>
          <p
            data-testid="kpi-saldo"
            className={`mt-2 font-mono-num text-2xl font-semibold tracking-tight ${
              financeSummary.saldo < 0 ? 'text-red-400' : 'text-[#E5C158]'
            }`}
          >
            {formatRupiah(financeSummary.saldo)}
          </p>
         <p className="mt-2 text-xs text-slate-400 tabular-nums">
            Total 3 dompet {formatRupiah(walletSummaries.totalSaldo)}
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">
            Total Pengeluaran Bulan Ini
          </p>
          <p
            data-testid="kpi-pengeluaran-bulan"
            className="mt-2 font-mono-num text-2xl font-semibold tracking-tight text-white"
          >
            {formatRupiah(financeSummary.pengeluaranBulanIni)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Periode {formatMonthLabel(currentMonth)} · Kas keluar
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">Total Karyawan</p>
          <p
            data-testid="kpi-karyawan"
            className="mt-2 font-mono-num text-2xl font-semibold tracking-tight text-white"
          >
            {activeEmployees.length}{' '}
            <span className="text-sm font-normal text-slate-400">Aktif</span>
          </p>
          <p className="mt-2 text-xs text-slate-400 tabular-nums">
            Dari {employees.length} karyawan terdaftar
          </p>
        </div>

        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">
            Total Keterlambatan Bulan Ini
          </p>
          <p
            data-testid="kpi-keterlambatan"
            className="mt-2 font-mono-num text-2xl font-semibold tracking-tight text-white"
          >
            {currentMonthLateRecords.length}{' '}
            <span className="text-sm font-normal text-slate-400">Kali</span>
          </p>
          <p className="mt-2 text-xs text-slate-400 tabular-nums">
            Akumulasi {totalLateMinutesMonth} menit · {formatMonthLabel(currentMonth)}
          </p>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex items-center justify-between gap-4 border-b border-[#242834] pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Perbandingan Pemasukan vs Pengeluaran
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Arus kas Petty Cash HRD per bulan
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('keuangan')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#E5C158] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Kelola Kas</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-4 h-72 w-full" data-testid="chart-finance-container">
            {monthlySeries.length > 0 ? (
              <canvas ref={financeCanvasRef} aria-label="Grafik Pemasukan vs Pengeluaran" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                Belum ada data transaksi untuk ditampilkan.
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex items-center justify-between gap-4 border-b border-[#242834] pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Peringkat Skor Efektivitas Karyawan
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                40% Kedisiplinan · 40% Kinerja · 20% Sikap HRD
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('performa')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#E5C158] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Lihat Detail</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-4 h-72 w-full" data-testid="chart-performance-container">
            {rankedPerformances.length > 0 ? (
              <canvas ref={perfCanvasRef} aria-label="Grafik Peringkat Skor Efektivitas Karyawan" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                Belum ada karyawan aktif untuk dinilai.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bottom Operational Highlights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex items-center justify-between border-b border-[#242834] pb-3.5">
            <h2 className="font-display text-base font-semibold text-white">
              Transaksi Petty Cash Terbaru
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('keuangan')}
              className="text-xs font-medium text-[#E5C158] hover:underline whitespace-nowrap"
            >
              Lihat Semua
            </button>
          </div>
          <div className="mt-3 divide-y divide-[#1E222D]">
            {recentTransactions.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Belum ada transaksi tercatat.
              </p>
            ) : (
              recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {tx.keterangan}
                    </p>
                   <p className="mt-0.5 text-xs text-slate-400">
                      {formatDateId(tx.tanggal)} · {normalizeFinanceWallet(tx.dompet)} · {tx.kategori}
                    </p>
                  </div>
                  <span
                    className={`font-mono-num text-sm font-semibold whitespace-nowrap shrink-0 ${
                      tx.jenis === 'Pemasukan' ? 'text-emerald-400' : 'text-slate-100'
                    }`}
                  >
                    {tx.jenis === 'Pemasukan' ? '+' : '-'}
                    {formatRupiah(tx.nominal)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <div className="flex items-center justify-between border-b border-[#242834] pb-3.5">
            <h2 className="font-display text-base font-semibold text-white">
              Catatan HRD Terbaru
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('karyawan')}
              className="text-xs font-medium text-[#E5C158] hover:underline whitespace-nowrap"
            >
              Buka Master Data
            </button>
          </div>
          <div className="mt-3 divide-y divide-[#1E222D]">
            {recentNotes.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Belum ada catatan HRD.
              </p>
            ) : (
              recentNotes.map((note) => {
                const emp = employees.find((e) => e.id === note.employeeId);
                const badgeClass =
                  note.jenis === 'Apresiasi'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : note.jenis === 'Peringatan'
                      ? 'border-red-500/30 bg-red-500/10 text-red-300'
                      : note.jenis === 'Evaluasi'
                        ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                        : 'border-slate-600/50 bg-slate-700/30 text-slate-300';
                return (
                  <div key={note.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-100">
                        {emp?.nama ?? note.employeeId}
                      </p>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${badgeClass}`}
                      >
                        {note.jenis}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300 line-clamp-2">
                      {note.isiCatatan}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {formatDateId(note.tanggal)}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
