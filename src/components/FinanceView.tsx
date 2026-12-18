import { useMemo, useState, type FormEvent } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import type { Transaction, TransactionType } from '../types/hris';
import {
  calculatePettyCashSummary,
  formatDateId,
  formatMonthLabel,
  formatRupiah,
  getCurrentMonthKey,
  getMonthKeyFromDateStr,
} from '../utils/hrisLogic';
import { exportTransactionsToExcel } from '../utils/excelUtils';

interface FinanceViewProps {
  transactions: Transaction[];
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
  onDeleteTransaction: (id: string) => void;
}

const DEFAULT_CATEGORIES = [
  'Top Up Kas',
  'ATK & Perlengkapan',
  'Konsumsi Rapat',
  'Transport & Kurir',
  'Rekrutmen & Onboarding',
  'Maintenance Kantor',
  'Kesehatan & P3K',
  'Lainnya',
];

export function FinanceView({
  transactions,
  onAddTransaction,
  onDeleteTransaction,
}: FinanceViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [tanggal, setTanggal] = useState(todayStr);
  const [jenis, setJenis] = useState<TransactionType>('Pengeluaran');
  const [kategori, setKategori] = useState('ATK & Perlengkapan');
  const [nominalStr, setNominalStr] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [formError, setFormError] = useState('');

  const [monthFilter, setMonthFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const currentMonth = getCurrentMonthKey();
  const summary = useMemo(
    () => calculatePettyCashSummary(transactions, currentMonth),
    [transactions, currentMonth]
  );

  const availableMonths = useMemo(() => {
    const keys = new Set<string>();
    transactions.forEach((tx) => {
      const m = getMonthKeyFromDateStr(tx.tanggal);
      if (m) keys.add(m);
    });
    return Array.from(keys).sort().reverse();
  }, [transactions]);

  const transactionsWithBalance = useMemo(() => {
    const chronological = [...transactions].sort((a, b) =>
      a.tanggal.localeCompare(b.tanggal)
    );
    let running = 0;
    const balanceMap = new Map<string, number>();
    for (const tx of chronological) {
      running += tx.jenis === 'Pemasukan' ? tx.nominal : -tx.nominal;
      balanceMap.set(tx.id, running);
    }

    return [...transactions]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .map((tx) => ({
        ...tx,
        runningBalance: balanceMap.get(tx.id) ?? 0,
      }));
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactionsWithBalance.filter((tx) => {
      if (monthFilter !== 'all' && getMonthKeyFromDateStr(tx.tanggal) !== monthFilter) {
        return false;
      }
      if (typeFilter !== 'all' && tx.jenis !== typeFilter) {
        return false;
      }
      if (
        q &&
        !tx.keterangan.toLowerCase().includes(q) &&
        !tx.kategori.toLowerCase().includes(q) &&
        !tx.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactionsWithBalance, monthFilter, typeFilter, searchQuery]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericNominal = Number(nominalStr.replace(/[^\d]/g, ''));

    if (!tanggal) {
      setFormError('Tanggal transaksi wajib diisi.');
      return;
    }
    if (!kategori.trim()) {
      setFormError('Kategori transaksi wajib dipilih atau diisi.');
      return;
    }
    if (!Number.isFinite(numericNominal) || numericNominal <= 0) {
      setFormError('Nominal harus lebih besar dari Rp 0.');
      return;
    }
    if (!keterangan.trim()) {
      setFormError('Keterangan transaksi wajib diisi.');
      return;
    }

    setFormError('');
    onAddTransaction({
      tanggal,
      jenis,
      kategori: kategori.trim(),
      nominal: numericNominal,
      keterangan: keterangan.trim(),
    });

    setNominalStr('');
    setKeterangan('');
  };

  const inputClass =
    'mt-1.5 w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20';

  return (
    <div className="space-y-6">
      {/* Top Summary Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">Sisa Saldo Petty Cash</p>
          <p
            data-testid="finance-saldo"
            className={`mt-1.5 font-mono-num text-2xl font-semibold ${
              summary.saldo < 0 ? 'text-red-400' : 'text-[#E5C158]'
            }`}
          >
            {formatRupiah(summary.saldo)}
          </p>
        </div>
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">Total Pemasukan</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-emerald-400">
            {formatRupiah(summary.totalPemasukan)}
          </p>
        </div>
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">Total Pengeluaran</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-white">
            {formatRupiah(summary.totalPengeluaran)}
          </p>
        </div>
      </div>

      {/* Add Transaction Form */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="border-b border-[#242834] pb-4">
          <h2 className="font-display text-base font-semibold text-white">
            Tambah Transaksi Petty Cash
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Catat pemasukan atau pengeluaran operasional HRD dengan perhitungan saldo otomatis.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="tx-tanggal"
                className="block text-xs font-medium text-slate-300"
              >
                Tanggal
              </label>
              <input
                id="tx-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                required
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="tx-jenis"
                className="block text-xs font-medium text-slate-300"
              >
                Jenis Transaksi
              </label>
              <select
                id="tx-jenis"
                value={jenis}
                onChange={(e) => {
                  const next = e.target.value as TransactionType;
                  setJenis(next);
                  if (next === 'Pemasukan' && kategori === 'ATK & Perlengkapan') {
                    setKategori('Top Up Kas');
                  } else if (next === 'Pengeluaran' && kategori === 'Top Up Kas') {
                    setKategori('ATK & Perlengkapan');
                  }
                }}
                className={inputClass}
              >
                <option value="Pengeluaran">Pengeluaran</option>
                <option value="Pemasukan">Pemasukan</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="tx-kategori"
                className="block text-xs font-medium text-slate-300"
              >
                Kategori
              </label>
              <input
                id="tx-kategori"
                type="text"
                list="tx-category-options"
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                placeholder="Pilih atau ketik kategori"
                className={inputClass}
              />
              <datalist id="tx-category-options">
                {DEFAULT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="tx-nominal"
                className="block text-xs font-medium text-slate-300"
              >
                Nominal (Rp)
              </label>
              <input
                id="tx-nominal"
                type="number"
                min={1}
                step={1000}
                value={nominalStr}
                onChange={(e) => setNominalStr(e.target.value)}
                placeholder="250000"
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div>
              <label
                htmlFor="tx-keterangan"
                className="block text-xs font-medium text-slate-300"
              >
                Keterangan
              </label>
              <input
                id="tx-keterangan"
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Pembelian ATK kantor"
                className={inputClass}
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-400">
              {formError}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Simpan Transaksi</span>
            </button>
          </div>
        </form>
      </section>

      {/* Transaction History Table */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex flex-col gap-4 border-b border-[#242834] pb-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Riwayat Transaksi Petty Cash
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Menampilkan {filteredTransactions.length} dari {transactions.length} transaksi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap xl:shrink-0">
            <div className="relative min-w-[200px] flex-1 sm:w-56 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                aria-label="Cari transaksi"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari keterangan atau kategori..."
                className="w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20"
              />
            </div>

            <select
              aria-label="Filter bulan transaksi"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-200 focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="all">Semua Bulan</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter jenis transaksi"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
              className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-200 focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="all">Semua Jenis</option>
              <option value="Pemasukan">Pemasukan</option>
              <option value="Pengeluaran">Pengeluaran</option>
            </select>

            <button
              type="button"
              onClick={() => exportTransactionsToExcel(filteredTransactions)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#1A1E29] px-3.5 py-2 text-sm font-medium text-[#F3D578] transition-colors hover:bg-[#D4AF37]/15 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4 text-[#E5C158]" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
                <th className="py-3 pr-4">Tanggal</th>
                <th className="px-3 py-3">Kategori</th>
                <th className="px-3 py-3">Keterangan</th>
                <th className="px-3 py-3">Jenis</th>
                <th className="px-3 py-3 text-right">Nominal</th>
                <th className="px-3 py-3 text-right">Saldo Berjalan</th>
                <th className="py-3 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D]">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                    Tidak ada transaksi yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-mono-num text-xs text-slate-400 whitespace-nowrap">
                      {formatDateId(tx.tanggal)}
                    </td>
                    <td className="px-3 py-3 text-slate-300 whitespace-nowrap">
                      {tx.kategori}
                    </td>
                    <td className="px-3 py-3 text-slate-100">{tx.keterangan}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${
                          tx.jenis === 'Pemasukan'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                        }`}
                      >
                        {tx.jenis}
                      </span>
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono-num font-medium whitespace-nowrap ${
                        tx.jenis === 'Pemasukan' ? 'text-emerald-400' : 'text-slate-100'
                      }`}
                    >
                      {tx.jenis === 'Pemasukan' ? '+' : '-'}
                      {formatRupiah(tx.nominal)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono-num text-slate-300 whitespace-nowrap">
                      {formatRupiah(tx.runningBalance)}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        aria-label={`Hapus transaksi ${tx.keterangan}`}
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
    </div>
  );
}
