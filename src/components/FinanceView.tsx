import { useMemo, useState, type FormEvent } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Transaction, TransactionType } from '../types/hris';
import {
  formatDateId,
  formatMonthLabel,
  formatRupiah,
  getMonthKeyFromDateStr,
} from '../utils/hrisLogic';
import { exportTransactionsToExcel } from '../utils/excelUtils';

type WalletName = 'Petty Cash' | 'Uang Denda' | 'Uang Shodaqoh';

const WALLET_OPTIONS: WalletName[] = ['Petty Cash', 'Uang Denda', 'Uang Shodaqoh'];

interface FinanceViewProps {
  transactions: Transaction[];
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
  onUpdateTransaction?: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

const DEFAULT_CATEGORIES: Record<WalletName, string[]> = {
  'Petty Cash': [
    'Top Up Kas',
    'ATK & Perlengkapan',
    'Konsumsi Rapat',
    'Transport & Kurir',
    'Rekrutmen & Onboarding',
    'Maintenance Kantor',
    'Kesehatan & P3K',
    'Lainnya',
  ],
  'Uang Denda': [
    'Denda Keterlambatan',
    'Denda Atribut / Seragam',
    'Denda Kebersihan',
    'Penggunaan Dana Denda',
    'Lainnya',
  ],
  'Uang Shodaqoh': [
    'Infaq / Shodaqoh Karyawan',
    'Shodaqoh Jumat',
    'Santunan / Bantuan Sosial',
    'Penyaluran Shodaqoh',
    'Lainnya',
  ],
};

function getWalletBadgeClass(wallet: WalletName): string {
  switch (wallet) {
    case 'Uang Denda':
      return 'border-rose-500/30 bg-rose-500/10 text-rose-300';
    case 'Uang Shodaqoh':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-300';
    default:
      return 'border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#F3D578]';
  }
}

export function FinanceView({
  transactions,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
}: FinanceViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [dompet, setDompet] = useState<WalletName>('Petty Cash');
  const [tanggal, setTanggal] = useState(todayStr);
  const [jenis, setJenis] = useState<TransactionType>('Pengeluaran');
  const [kategori, setKategori] = useState('ATK & Perlengkapan');
  const [nominalStr, setNominalStr] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [formError, setFormError] = useState('');

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [walletFilter, setWalletFilter] = useState<'all' | WalletName>('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const normalizeWallet = (value?: string): WalletName => {
    if (value === 'Uang Denda' || value === 'Uang Shodaqoh' || value === 'Petty Cash') {
      return value;
    }
    return 'Petty Cash';
  };

  const walletSummaries = useMemo(() => {
    const totals: Record<
      WalletName,
      { saldo: number; pemasukan: number; pengeluaran: number; count: number }
    > = {
      'Petty Cash': { saldo: 0, pemasukan: 0, pengeluaran: 0, count: 0 },
      'Uang Denda': { saldo: 0, pemasukan: 0, pengeluaran: 0, count: 0 },
      'Uang Shodaqoh': { saldo: 0, pemasukan: 0, pengeluaran: 0, count: 0 },
    };

    for (const tx of transactions) {
      const w = normalizeWallet((tx as Transaction & { dompet?: string }).dompet);
      totals[w].count += 1;
      if (tx.jenis === 'Pemasukan') {
        totals[w].pemasukan += tx.nominal;
        totals[w].saldo += tx.nominal;
      } else {
        totals[w].pengeluaran += tx.nominal;
        totals[w].saldo -= tx.nominal;
      }
    }

    const totalSaldo =
      totals['Petty Cash'].saldo +
      totals['Uang Denda'].saldo +
      totals['Uang Shodaqoh'].saldo;
    const totalPemasukan =
      totals['Petty Cash'].pemasukan +
      totals['Uang Denda'].pemasukan +
      totals['Uang Shodaqoh'].pemasukan;
    const totalPengeluaran =
      totals['Petty Cash'].pengeluaran +
      totals['Uang Denda'].pengeluaran +
      totals['Uang Shodaqoh'].pengeluaran;

    return { totals, totalSaldo, totalPemasukan, totalPengeluaran };
  }, [transactions]);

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
    const runningByWallet: Record<WalletName, number> = {
      'Petty Cash': 0,
      'Uang Denda': 0,
      'Uang Shodaqoh': 0,
    };
    const balanceMap = new Map<string, number>();

    for (const tx of chronological) {
      const w = normalizeWallet((tx as Transaction & { dompet?: string }).dompet);
      runningByWallet[w] += tx.jenis === 'Pemasukan' ? tx.nominal : -tx.nominal;
      balanceMap.set(tx.id, runningByWallet[w]);
    }

    return [...transactions]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .map((tx) => ({
        ...tx,
        dompet: normalizeWallet((tx as Transaction & { dompet?: string }).dompet),
        runningBalance: balanceMap.get(tx.id) ?? 0,
      }));
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactionsWithBalance.filter((tx) => {
      if (walletFilter !== 'all' && tx.dompet !== walletFilter) {
        return false;
      }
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
        !tx.dompet.toLowerCase().includes(q) &&
        !tx.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactionsWithBalance, walletFilter, monthFilter, typeFilter, searchQuery]);

  const resetForm = () => {
    setEditingTx(null);
    setTanggal(todayStr);
    setJenis('Pengeluaran');
    setKategori(DEFAULT_CATEGORIES[dompet][1] ?? 'Lainnya');
    setNominalStr('');
    setKeterangan('');
    setFormError('');
  };

  const handleStartEdit = (tx: Transaction & { dompet: WalletName }) => {
    setEditingTx(tx);
    setDompet(tx.dompet);
    setTanggal(tx.tanggal);
    setJenis(tx.jenis);
    setKategori(tx.kategori);
    setNominalStr(String(tx.nominal));
    setKeterangan(tx.keterangan);
    setFormError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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

    const payload = {
      tanggal,
      jenis,
      kategori: kategori.trim(),
      nominal: numericNominal,
      keterangan: keterangan.trim(),
      dompet,
    } as Omit<Transaction, 'id'>;

    if (editingTx && onUpdateTransaction) {
      onUpdateTransaction({
        ...editingTx,
        ...payload,
      } as Transaction);
    } else {
      onAddTransaction(payload);
    }

    resetForm();
  };

  const inputClass =
    'mt-1.5 w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20';

  return (
    <div className="space-y-6">
      {/* Summary Bar: Total 3 Dompet */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">Total Saldo 3 Dompet</p>
          <p
            data-testid="finance-saldo"
            className={`mt-1.5 font-mono-num text-2xl font-semibold ${
              walletSummaries.totalSaldo < 0 ? 'text-red-400' : 'text-[#E5C158]'
            }`}
          >
            {formatRupiah(walletSummaries.totalSaldo)}
          </p>
        </div>
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">Total Pemasukan</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-emerald-400">
            {formatRupiah(walletSummaries.totalPemasukan)}
          </p>
        </div>
        <div className="rounded-xl border border-[#242834] bg-[#141720] p-5">
          <p className="text-xs font-medium text-slate-400">Total Pengeluaran</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-white">
            {formatRupiah(walletSummaries.totalPengeluaran)}
          </p>
        </div>
      </div>

      {/* Individual 3 Wallet Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {WALLET_OPTIONS.map((wallet) => {
          const stats = walletSummaries.totals[wallet];
          const isActive = walletFilter === wallet;
          return (
            <button
              key={wallet}
              type="button"
              onClick={() => setWalletFilter(isActive ? 'all' : wallet)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                isActive
                  ? 'border-[#D4AF37] bg-[#1B1F2C]'
                  : 'border-[#242834] bg-[#141720] hover:border-[#343A4C]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${getWalletBadgeClass(
                    wallet
                  )}`}
                >
                  {wallet}
                </span>
                <span className="text-[11px] text-slate-500">{stats.count} transaksi</span>
              </div>
              <p
                className={`mt-2.5 font-mono-num text-xl font-semibold ${
                  stats.saldo < 0 ? 'text-red-400' : 'text-white'
                }`}
              >
                {formatRupiah(stats.saldo)}
              </p>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>Masuk: {formatRupiah(stats.pemasukan)}</span>
                <span>Keluar: {formatRupiah(stats.pengeluaran)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Add / Edit Transaction Form */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex items-center justify-between border-b border-[#242834] pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              {editingTx ? `Edit Transaksi (${dompet})` : 'Tambah Transaksi Keuangan'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Catat pemasukan atau pengeluaran untuk Petty Cash, Uang Denda, dan Uang Shodaqoh.
            </p>
          </div>
          {editingTx && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-[#2C3140] px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5"
            >
              <X className="h-3.5 w-3.5" />
              Batal Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label
                htmlFor="tx-dompet"
                className="block text-xs font-medium text-slate-300"
              >
                Dompet
              </label>
              <select
                id="tx-dompet"
                value={dompet}
                onChange={(e) => {
                  const nextWallet = e.target.value as WalletName;
                  setDompet(nextWallet);
                  if (!editingTx) {
                    setKategori(DEFAULT_CATEGORIES[nextWallet][0] ?? 'Lainnya');
                  }
                }}
                className={inputClass}
              >
                {WALLET_OPTIONS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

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
                onChange={(e) => setJenis(e.target.value as TransactionType)}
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
                {DEFAULT_CATEGORIES[dompet].map((cat) => (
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
                placeholder="Catatan transaksi"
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
              <span>{editingTx ? 'Simpan Perubahan' : 'Simpan Transaksi'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Transaction History Table */}
      <section className="rounded-xl border border-[#242834] bg-[#141720] p-5">
        <div className="flex flex-col gap-4 border-b border-[#242834] pb-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Riwayat Transaksi 3 Dompet
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Menampilkan {filteredTransactions.length} dari {transactions.length} transaksi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap xl:shrink-0">
            <div className="relative min-w-[180px] flex-1 sm:w-52 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                aria-label="Cari transaksi"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari keterangan..."
                className="w-full rounded-lg border border-[#2C3140] bg-[#0D0F14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20"
              />
            </div>

            <select
              aria-label="Filter dompet transaksi"
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value as 'all' | WalletName)}
              className="rounded-lg border border-[#2C3140] bg-[#0D0F14] px-3 py-2 text-sm text-slate-200 focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="all">Semua Dompet</option>
              {WALLET_OPTIONS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>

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
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#242834] text-xs font-semibold text-slate-400">
                <th className="py-3 pr-4">Tanggal</th>
                <th className="px-3 py-3">Dompet</th>
                <th className="px-3 py-3">Kategori</th>
                <th className="px-3 py-3">Keterangan</th>
                <th className="px-3 py-3">Jenis</th>
                <th className="px-3 py-3 text-right">Nominal</th>
                <th className="px-3 py-3 text-right">Saldo Dompet</th>
                <th className="py-3 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D]">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                    Tidak ada transaksi yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-mono-num text-xs text-slate-400 whitespace-nowrap">
                      {formatDateId(tx.tanggal)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${getWalletBadgeClass(
                          tx.dompet
                        )}`}
                      >
                        {tx.dompet}
                      </span>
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
                      <div className="inline-flex items-center gap-1">
                        {onUpdateTransaction && (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(tx)}
                            aria-label={`Edit transaksi ${tx.keterangan}`}
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#D4AF37]/15 hover:text-[#E5C158]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          aria-label={`Hapus transaksi ${tx.keterangan}`}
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
    </div>
  );
}
