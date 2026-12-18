import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { PerformanceBreakdown } from '../types/hris';
import { exportPerformanceToExcel } from '../utils/excelUtils';

interface PerformanceViewProps {
  performances: PerformanceBreakdown[];
  onUpdatePerformanceScore: (employeeId: string, score: number) => void;
}

export function PerformanceView({
  performances,
  onUpdatePerformanceScore,
}: PerformanceViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [badgeFilter, setBadgeFilter] = useState<
    'all' | 'Sangat Efektif' | 'Cukup' | 'Perlu Evaluasi'
  >('all');

  const sortedPerformances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...performances]
      .sort((a, b) => b.totalScore - a.totalScore)
      .filter((item) => {
        if (badgeFilter !== 'all' && item.badge !== badgeFilter) return false;
        if (
          q &&
          !item.employee.nama.toLowerCase().includes(q) &&
          !item.employee.jabatan.toLowerCase().includes(q) &&
          !item.employee.posisi.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [performances, searchQuery, badgeFilter]);

  const tierCounts = useMemo(() => {
    let high = 0;
    let mid = 0;
    let low = 0;
    performances.forEach((p) => {
      if (p.badge === 'Sangat Efektif') high += 1;
      else if (p.badge === 'Cukup') mid += 1;
      else low += 1;
    });
    return { high, mid, low };
  }, [performances]);

  return (
    <div className="space-y-6">
      {/* Scoring Methodology & Tier Overview */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-400">Sangat Efektif (≥ 85)</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-emerald-400 sm:text-2xl">
            {tierCounts.high}{' '}
            <span className="text-sm font-normal text-slate-400">Karyawan</span>
          </p>
        </div>
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-400">Cukup (70 – 84)</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-[#E5C158] sm:text-2xl">
            {tierCounts.mid}{' '}
            <span className="text-sm font-normal text-slate-400">Karyawan</span>
          </p>
        </div>
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-400">Perlu Evaluasi (&lt; 70)</p>
          <p className="mt-1 font-mono-num text-xl font-semibold text-red-400 sm:text-2xl">
            {tierCounts.low}{' '}
            <span className="text-sm font-normal text-slate-400">Karyawan</span>
          </p>
        </div>
      </div>

      {/* Main Performance Table */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex flex-col gap-4 border-b border-[#242834] pb-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-base font-semibold text-white">
              Penilaian Performa & Skor Efektivitas Kerja
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Bobot otomatis: <strong className="text-slate-200">40% Kedisiplinan</strong> (absensi) +{' '}
              <strong className="text-slate-200">40% Nilai Kinerja</strong> (edit langsung) +{' '}
              <strong className="text-slate-200">20% Catatan Sikap HRD</strong> (apresiasi & peringatan).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap xl:shrink-0">
            <div className="relative min-w-[160px] flex-1 sm:w-48 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                aria-label="Cari karyawan performa"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari karyawan..."
                className="w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter status efektivitas"
              value={badgeFilter}
              onChange={(e) =>
                setBadgeFilter(
                  e.target.value as 'all' | 'Sangat Efektif' | 'Cukup' | 'Perlu Evaluasi'
                )
              }
              className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-200 focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="all">Semua Kategori</option>
              <option value="Sangat Efektif">Sangat Efektif</option>
              <option value="Cukup">Cukup</option>
              <option value="Perlu Evaluasi">Perlu Evaluasi</option>
            </select>

            <button
              type="button"
              onClick={() => exportPerformanceToExcel(sortedPerformances)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-3.5 py-2 text-sm font-medium text-[#F3D578] transition-colors hover:bg-[#D4AF37]/15 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4 text-[#E5C158]" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
                <th className="py-3 pr-4">Karyawan</th>
                <th className="px-3 py-3">Kedisiplinan (40%)</th>
                <th className="px-3 py-3">Nilai Kinerja / Output (40%)</th>
                <th className="px-3 py-3">Catatan Sikap HRD (20%)</th>
                <th className="px-3 py-3 text-right">Skor Akhir</th>
                <th className="py-3 pl-4 text-right">Status Efektivitas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D]">
              {sortedPerformances.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                    Tidak ada karyawan yang sesuai filter.
                  </td>
                </tr>
              ) : (
                sortedPerformances.map((item) => {
                  const badgeStyle =
                    item.badge === 'Sangat Efektif'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : item.badge === 'Cukup'
                        ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                        : 'border-red-500/30 bg-red-500/10 text-red-300';

                  return (
                    <tr key={item.employee.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-white">
                          {item.employee.nama}
                        </p>
                        <p className="text-xs text-slate-400">
                          {item.employee.id} · {item.employee.cabang} · {item.employee.jabatan}
                        </p>
                      </td>

                      <td className="px-3 py-3.5">
                        <p className="font-mono-num font-semibold text-slate-100">
                          {item.disciplineScore}
                        </p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          {item.lateCount}x telat ({item.totalLateMinutes} mnt)
                        </p>
                      </td>

                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            aria-label={`Nilai kinerja ${item.employee.nama}`}
                            value={item.performanceScore}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (!Number.isNaN(val)) {
                                onUpdatePerformanceScore(
                                  item.employee.id,
                                  Math.max(1, Math.min(100, val))
                                );
                              }
                            }}
                            className="w-20 rounded-lg border border-[#2C3140] bg-[#0D0F14] px-2.5 py-1.5 text-center font-mono-num text-sm font-semibold text-[#E5C158] focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20"
                          />
                          <span className="text-xs text-slate-400">/ 100</span>
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <p className="font-mono-num font-semibold text-slate-100">
                          {item.attitudeScore}
                        </p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          {item.appreciationCount} apresiasi · {item.warningCount} peringatan
                        </p>
                      </td>

                      <td className="px-3 py-3.5 text-right">
                        <span
                          data-testid={`total-score-${item.employee.id}`}
                          className="font-mono-num text-lg font-bold text-[#E5C158]"
                        >
                          {item.totalScore}
                        </span>
                      </td>

                      <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                        <span
                          data-testid={`badge-${item.employee.id}`}
                          className={`inline-block rounded-md border px-2.5 py-1 text-xs font-semibold ${badgeStyle}`}
                        >
                          {item.badge}
                        </span>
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
