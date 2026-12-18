import { Download, Pencil, Printer, Send, X } from 'lucide-react';
import type { PayrollSlipRecord } from '../types/hris';
import {
  calculatePayrollBreakdown,
  formatCountComma,
  formatPayrollPeriodLabel,
  formatRupiah,
  formatRupiahAmountOnly,
  getAchievementOmzetTierLabel,
  getMasaKerjaTierLabel,
  getPesananTierLabel,
  isRetailGrosirSlip,
  resolveGrosirDailyFullLabel,
  sanitizeCustomPayrollBonuses,
} from '../utils/hrisLogic';
import { downloadPayrollPdf } from '../utils/payrollPdf';

interface PayrollSlipPrintModalProps {
  slip: PayrollSlipRecord | null;
  onClose: () => void;
  onEdit: (slip: PayrollSlipRecord) => void;
  onSendSlip?: (slip: PayrollSlipRecord) => void;
}

function RpPair({
  amount,
  bold = false,
  dashOnZero = false,
  hideOnZero = false,
  className = '',
}: {
  amount: number;
  bold?: boolean;
  dashOnZero?: boolean;
  hideOnZero?: boolean;
  className?: string;
}) {
  if (hideOnZero && amount <= 0) {
    return <div className={className} />;
  }
  return (
    <div
      className={`flex items-baseline justify-between gap-2 font-mono-num ${
        bold ? 'font-bold' : 'font-normal'
      } ${className}`}
    >
      <span>Rp</span>
      <span>{amount > 0 ? formatRupiahAmountOnly(amount) : dashOnZero ? '-' : '0'}</span>
    </div>
  );
}

export function PayrollSlipPrintModal({
  slip,
  onClose,
  onEdit,
  onSendSlip,
}: PayrollSlipPrintModalProps) {
  if (!slip) return null;

  const breakdown = calculatePayrollBreakdown(slip);
  const periodUpper = formatPayrollPeriodLabel(slip.periode).toUpperCase();
  const isFullAttendance = slip.hariMasuk >= (slip.hariStandar || 26);
  const isGrosir = isRetailGrosirSlip(slip);
  const isMarketing = slip.kategoriSlip === 'Slip Gaji Admin Marketing';
  const hasTargetMeta =
    slip.targetOmset > 0 || slip.achievementTotal > 0 || slip.targetPesanan > 0;

  const achTierLabel = getAchievementOmzetTierLabel(slip.achievementPersen);
  const pesananTierLabel = getPesananTierLabel(slip.pesananPersen);
  const masaKerjaTierLabel = getMasaKerjaTierLabel(
    slip.tunjanganMasaKerjaLabel,
    slip.tunjanganMasaKerjaNominal
  );
  const dailyFullLabel = resolveGrosirDailyFullLabel(slip);
  const customBonuses = sanitizeCustomPayrollBonuses(slip.customBonuses);
  const showMasaKerjaText =
    slip.tunjanganMasaKerjaNominal > 0
      ? slip.tunjanganMasaKerjaLabel
      : slip.divisi === 'Aa Mart' && /1\s*bulan/i.test(slip.tunjanganMasaKerjaLabel || '')
        ? ''
        : slip.tunjanganMasaKerjaLabel;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-xs sm:p-6 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview Slip Gaji ${slip.namaKaryawan}`}
    >
      <div className="my-4 w-full max-w-4xl overflow-hidden rounded-2xl border border-[#2A2F3D] bg-[#12151E] shadow-2xl print:my-0 print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none">
        {/* Toolbar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252A38] bg-[#0E1017] px-5 py-3.5 print:hidden">
          <div>
            <h3 className="font-display text-sm font-bold text-[#F3D578] sm:text-base">
              Preview Slip Gaji Resmi · {slip.namaKaryawan}
            </h3>
            <p className="text-xs text-slate-400">
              {slip.kategoriSlip} · Periode {formatPayrollPeriodLabel(slip.periode)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(slip);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#30374A] bg-[#161A26] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#D4AF37]/50 hover:text-[#F3D578]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit Slip</span>
            </button>
            <button
              type="button"
              onClick={() => downloadPayrollPdf(slip)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-semibold text-[#F3D578] transition-colors hover:bg-[#D4AF37]/20"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh PDF</span>
            </button>
            {onSendSlip && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSendSlip(slip);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Kirim Email / WA</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup preview slip gaji"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Official Document Sheet */}
        <div className="p-4 sm:p-6 print:p-0">
          <div
            id="printable-payroll-slip"
            className="mx-auto bg-white p-6 text-slate-950 shadow-lg sm:p-8 print:shadow-none"
          >
            {/* Header Bar matching PDF style */}
            <div className="flex items-center justify-between gap-3 bg-[#B5B5B5] px-5 py-3 text-slate-950">
              <div className="flex shrink-0 items-center">
                <img
                  src="/alifa-logo.png"
                  alt="Logo ALIFA"
                  className="h-11 w-auto object-contain sm:h-12"
                />
              </div>
              <div className="flex-1 text-center">
                <p className="font-display text-base font-extrabold tracking-wide uppercase sm:text-lg">
                  {slip.kategoriSlip.toUpperCase()}
                </p>
                <p className="text-xs font-bold tracking-wider uppercase sm:text-sm">
                  {periodUpper}
                </p>
              </div>
              <div className="hidden w-24 shrink-0 sm:block" />
            </div>

            {/* Identity Block */}
            <div className="mt-5 grid grid-cols-1 gap-y-1.5 text-xs font-bold sm:grid-cols-12">
              <div className="sm:col-span-2">NAMA</div>
              <div className="sm:col-span-6">: {slip.namaKaryawan.toUpperCase()}</div>
              <div className="sm:col-span-4" />

              <div className="sm:col-span-2">
                {slip.posisi.toUpperCase().includes('LEADER') &&
                slip.kategoriSlip === 'Slip Gaji Produksi'
                  ? 'JABATAN'
                  : 'POSISI'}
              </div>
              <div className="sm:col-span-6">: {slip.posisi.toUpperCase()}</div>
              <div className="flex gap-2 sm:col-span-4 sm:justify-end">
                <span>DIVISI</span>
                <span>: {slip.divisi.toUpperCase()}</span>
              </div>
            </div>

            {/* Target & Achievement Header (Aa Mart / Berkah Mart & Admin Marketing) */}
            {hasTargetMeta && (
              <div className="mt-4 space-y-1 text-xs font-bold">
                {isGrosir ? (
                  <>
                    {slip.targetOmset > 0 && (
                      <div className="grid grid-cols-12 items-baseline gap-x-2">
                        <div className="col-span-4 sm:col-span-3">
                          TARGET {periodUpper.split(' ')[0]}
                        </div>
                        <div className="col-span-8 grid grid-cols-12 items-baseline gap-x-2 sm:col-span-9">
                          <span className="col-span-1">Rp</span>
                          <span className="col-span-5 text-right font-mono-num sm:col-span-4">
                            {formatRupiahAmountOnly(slip.targetOmset)}
                          </span>
                          <span className="col-span-6 pl-2 font-bold sm:col-span-7">
                            {formatRupiahAmountOnly(Math.round(slip.targetOmset / 30))}/hr (30 HARI)
                          </span>
                        </div>
                      </div>
                    )}

                    {slip.achievementTotal > 0 && (
                      <div className="grid grid-cols-12 items-baseline gap-x-2">
                        <div className="col-span-4 sm:col-span-3">ACHIEVEMENT TOTAL</div>
                        <div className="col-span-8 grid grid-cols-12 items-baseline gap-x-2 sm:col-span-9">
                          <span className="col-span-1">Rp</span>
                          <span className="col-span-5 text-right font-mono-num sm:col-span-4">
                            {formatRupiahAmountOnly(slip.achievementTotal)}
                          </span>
                          <span className="col-span-6 pl-2 font-bold sm:col-span-7">
                            {slip.achievementHarianFullLabel ||
                              (slip.achievementPersen > 0 ? `${slip.achievementPersen}%` : '')}
                          </span>
                        </div>
                      </div>
                    )}

                    {slip.targetPesanan > 0 && (
                      <div className="grid grid-cols-12 items-baseline gap-x-2">
                        <div className="col-span-4 sm:col-span-3">TARGET PESANAN</div>
                        <div className="col-span-8 grid grid-cols-12 items-baseline gap-x-2 sm:col-span-9">
                          <span className="col-span-1" />
                          <span className="col-span-5 text-right font-mono-num sm:col-span-4">
                            {formatCountComma(slip.targetPesanan)}
                          </span>
                          <span className="col-span-6 pl-2 font-bold sm:col-span-7">
                            {Math.round(slip.targetPesanan / 30)}/hr (30 HARI)
                          </span>
                        </div>
                      </div>
                    )}

                    {slip.jumlahPesanan > 0 && (
                      <div className="grid grid-cols-12 items-baseline gap-x-2">
                        <div className="col-span-4 sm:col-span-3">JUMLAH PESANAN</div>
                        <div className="col-span-8 grid grid-cols-12 items-baseline gap-x-2 sm:col-span-9">
                          <span className="col-span-1" />
                          <span className="col-span-5 text-right font-mono-num sm:col-span-4">
                            {formatCountComma(slip.jumlahPesanan)}
                          </span>
                          <span className="col-span-6 pl-2 font-bold sm:col-span-7">
                            Akumulasi
                          </span>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="grid grid-cols-1 gap-y-1 border-t border-slate-200 pt-3 sm:grid-cols-12">
                    {slip.targetOmset > 0 && (
                      <>
                        <div className="sm:col-span-3">TARGET {periodUpper.split(' ')[0]}</div>
                        <div className="font-mono-num sm:col-span-4">
                          {formatRupiah(slip.targetOmset)}
                        </div>
                        <div className="sm:col-span-5" />
                      </>
                    )}
                    {slip.achievementTotal > 0 && (
                      <>
                        <div className="sm:col-span-3">ACHIEVEMENT TOTAL</div>
                        <div className="font-mono-num sm:col-span-4">
                          {formatRupiah(slip.achievementTotal)}
                        </div>
                        <div className="sm:col-span-5">
                          {slip.achievementPersen > 0 ? `${slip.achievementPersen}%` : ''}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Main Structured Payroll Table */}
            <div className="mt-4 border-2 border-slate-950 text-xs">
              {isGrosir ? (
                <>
                  {/* Aa Mart / Berkah Mart — Section 1 */}
                  <div className="border-b-2 border-slate-950 px-3 py-2">
                    <div className="grid grid-cols-12 items-baseline gap-x-2 gap-y-1">
                      <div className="col-span-3 font-bold">GAJI POKOK</div>
                      <div className="col-span-3">({slip.hariStandar || 26} HARI)</div>
                      <div className="col-span-2">
                        <RpPair amount={slip.gajiPokokBulanan} />
                      </div>
                      <div className="col-span-2" />
                      <div className="col-span-2">
                        <RpPair amount={slip.gajiPokokProrate} />
                      </div>

                      <div className="col-span-3" />
                      <div className="col-span-9 font-bold">
                        {isFullAttendance ? 'FULL' : `${slip.hariMasuk} HARI`}
                      </div>

                      {slip.trainingNominal > 0 && (
                        <>
                          <div className="col-span-3 font-bold">TRAINING</div>
                          <div className="col-span-7">
                            {slip.trainingHari} HARI
                            {!slip.trainingIncludedInTotal && (
                              <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                                (terpisah)
                              </span>
                            )}
                          </div>
                          <div className="col-span-2">
                            <RpPair amount={slip.trainingNominal} />
                          </div>
                        </>
                      )}

                      <div className="col-span-3" />
                      <div className="col-span-3">OFF IN</div>
                      <div className="col-span-2 text-center">
                        {slip.offInHari > 0 ? `${slip.offInHari} HARI` : ''}
                      </div>
                      <div className="col-span-2" />
                      <div className="col-span-2">
                        <RpPair
                          amount={slip.offInNominal}
                          dashOnZero={slip.offInHari === 0 && slip.offInNominal === 0}
                          hideOnZero={slip.offInHari === 0 && slip.offInNominal === 0}
                        />
                      </div>

                      {(slip.lemburJam > 0 || slip.lemburNominal > 0) && (
                        <>
                          <div className="col-span-3" />
                          <div className="col-span-3">LEMBUR X JAM</div>
                          <div className="col-span-2">
                            <RpPair amount={slip.lemburTarifPerJam} />
                          </div>
                          <div className="col-span-2 text-center font-mono-num">
                            X {slip.lemburJam} JAM
                          </div>
                          <div className="col-span-2">
                            <RpPair amount={slip.lemburNominal} />
                          </div>
                        </>
                      )}

                      <div className="col-span-10" />
                      <div className="col-span-2 pt-0.5">
                        <RpPair amount={breakdown.subtotalUtama} bold />
                      </div>
                    </div>
                  </div>

                  {/* Aa Mart / Berkah Mart — Incentive Bars */}
                  {slip.insentifLeader > 0 && (
                    <div className="grid grid-cols-12 items-baseline border-b-2 border-slate-950 px-3 py-1 font-bold">
                      <div className="col-span-10">INSENTIF LEADER</div>
                      <div className="col-span-2">
                        <RpPair amount={slip.insentifLeader} bold />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-12 items-baseline border-b-2 border-slate-950 px-3 py-1 font-bold">
                    <div className="col-span-10">INSENTIF KEHADIRAN</div>
                    <div className="col-span-2">
                      <RpPair amount={slip.insentifKehadiran} bold hideOnZero />
                    </div>
                  </div>

                  {(slip.tunjanganKasir > 0 ||
                    slip.posisi.toUpperCase().includes('KASIR')) && (
                    <div className="grid grid-cols-12 items-baseline border-b-2 border-slate-950 px-3 py-1 font-bold">
                      <div className="col-span-10">TUNJANGAN KASIR</div>
                      <div className="col-span-2">
                        <RpPair amount={slip.tunjanganKasir} bold dashOnZero />
                      </div>
                    </div>
                  )}

                  {/* Aa Mart / Berkah Mart — INSENTIF BONUS 5-Row Block */}
                  <div className="border-b-2 border-slate-950 px-3 py-2">
                    <div className="grid grid-cols-12 items-start gap-x-2 gap-y-1">
                      <div className="col-span-3 font-bold">INSENTIF BONUS</div>
                      <div className="col-span-9 space-y-1">
                        {/* Row 1: BONUS ACHIEVEMENT TARGET */}
                        <div className="grid grid-cols-9 items-baseline gap-x-2">
                          <span className="col-span-3">BONUS ACHIEVEMENT TARGET</span>
                          <span className="col-span-1 text-center font-mono-num">
                            {slip.achievementPersen > 0 ? `${slip.achievementPersen}%` : ''}
                          </span>
                          <span className="col-span-2 text-center">
                            {achTierLabel}
                          </span>
                          <span className="col-span-1" />
                          <div className="col-span-2">
                            <RpPair amount={slip.bonusAchievementTarget} dashOnZero />
                          </div>
                        </div>

                        {/* Row 2: BONUS JUMLAH AKUMULASI PESANAN */}
                        <div className="grid grid-cols-9 items-baseline gap-x-2">
                          <span className="col-span-3">BONUS JUMLAH AKUMULASI PESANAN</span>
                          <span className="col-span-1 text-center font-mono-num">
                            {slip.pesananPersen > 0 ? `${slip.pesananPersen}%` : ''}
                          </span>
                          <span className="col-span-1 text-center">
                            {pesananTierLabel}
                          </span>
                          <div className="col-span-2">
                            <RpPair amount={slip.bonusPesananBase} hideOnZero />
                          </div>
                          <div className="col-span-2">
                            <RpPair amount={slip.bonusPesanan} dashOnZero />
                          </div>
                        </div>

                        {/* Row 3: BONUS PERFORMA */}
                        <div className="grid grid-cols-9 items-baseline gap-x-2">
                          <span className="col-span-7">BONUS PERFORMA</span>
                          <div className="col-span-2">
                            <RpPair amount={slip.bonusPerforma} dashOnZero />
                          </div>
                        </div>

                        {/* Row 4: TUNJANGAN MASA KERJA */}
                        <div className="grid grid-cols-9 items-baseline gap-x-2">
                          <span className="col-span-3">TUNJANGAN MASA KERJA</span>
                          <span className="col-span-2 text-center">
                            {showMasaKerjaText}
                          </span>
                          <span className="col-span-2 text-center">
                            {masaKerjaTierLabel}
                          </span>
                          <div className="col-span-2">
                            <RpPair amount={slip.tunjanganMasaKerjaNominal} hideOnZero />
                          </div>
                        </div>

                        {/* Row 5: BONUS ACHIEVEMENT HARIAN FULL */}
                        <div className="grid grid-cols-9 items-baseline gap-x-2">
                          <span className="col-span-3">BONUS ACCHIVEMENT HARIAN FULL</span>
                          <span className="col-span-2 text-center">
                            {dailyFullLabel}
                          </span>
                          <span className="col-span-4" />
                        </div>

                        {customBonuses.map((bonus) => (
                          <div
                            key={bonus.id}
                            className="grid grid-cols-9 items-baseline gap-x-2"
                          >
                            <span className="col-span-4 uppercase">
                              {bonus.nama || 'BONUS TAMBAHAN'}
                            </span>
                            <span className="col-span-3 text-center">
                              {bonus.keterangan || ''}
                            </span>
                            <div className="col-span-2">
                              <RpPair amount={bonus.nominal} dashOnZero />
                            </div>
                          </div>
                        ))}

                        {/* Subtotal Bonus */}
                        <div className="grid grid-cols-9 items-baseline gap-x-2 pt-0.5">
                          <span className="col-span-7" />
                          <div className="col-span-2">
                            <RpPair amount={breakdown.subtotalBonus} bold />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Non-Grosir (Produksi, Packing, Admin Marketing & Sosmed) */}
                  <div className="border-b border-slate-900 p-3">
                    <div className="grid grid-cols-12 items-start gap-y-1.5">
                      <div className="col-span-3 font-bold">GAJI POKOK</div>
                      <div className="col-span-3">({slip.hariStandar || 26} HARI)</div>
                      <div className="col-span-3 text-right font-mono-num">
                        {formatRupiah(slip.gajiPokokBulanan)}
                      </div>
                      <div className="col-span-3 text-right font-mono-num font-semibold">
                        {formatRupiah(slip.gajiPokokProrate)}
                      </div>

                      <div className="col-span-3" />
                      <div className="col-span-9 font-bold">
                        {isFullAttendance ? 'FULL' : `${slip.hariMasuk} HARI`}
                      </div>

                      {slip.trainingNominal > 0 && (
                        <>
                          <div className="col-span-3 font-bold">TRAINING</div>
                          <div className="col-span-6">{slip.trainingHari} HARI</div>
                          <div className="col-span-3 text-right font-mono-num">
                            {formatRupiah(slip.trainingNominal)}
                            {!slip.trainingIncludedInTotal && (
                              <span className="ml-1 text-[10px] font-normal text-slate-500">
                                (terpisah)
                              </span>
                            )}
                          </div>
                        </>
                      )}

                      {(slip.offInHari > 0 || slip.offInNominal > 0 || !isMarketing) && (
                        <>
                          <div className="col-span-3" />
                          <div className="col-span-3">OFF IN</div>
                          <div className="col-span-3 text-center">
                            {slip.offInHari > 0 ? `${slip.offInHari} HARI` : '-'}
                          </div>
                          <div className="col-span-3 text-right font-mono-num">
                            {slip.offInNominal > 0 ? formatRupiah(slip.offInNominal) : '-'}
                          </div>
                        </>
                      )}

                      {(slip.lemburJam > 0 || slip.lemburNominal > 0) && (
                        <>
                          <div className="col-span-3" />
                          <div className="col-span-3">LEMBUR X JAM</div>
                          <div className="col-span-3 text-center font-mono-num">
                            {formatRupiah(slip.lemburTarifPerJam)} x {slip.lemburJam} JAM
                          </div>
                          <div className="col-span-3 text-right font-mono-num">
                            {formatRupiah(slip.lemburNominal)}
                          </div>
                        </>
                      )}

                      <div className="col-span-9" />
                      <div className="col-span-3 border-t border-slate-300 pt-1 text-right font-mono-num font-bold">
                        {formatRupiah(breakdown.subtotalUtama)}
                      </div>
                    </div>
                  </div>

                  {slip.insentifLeader > 0 && (
                    <div className="grid grid-cols-12 border-b border-slate-900 px-3 py-1.5 font-bold">
                      <div className="col-span-9">INSENTIF LEADER</div>
                      <div className="col-span-3 text-right font-mono-num">
                        {formatRupiah(slip.insentifLeader)}
                      </div>
                    </div>
                  )}

                  {slip.insentifKehadiran > 0 && (
                    <div className="grid grid-cols-12 border-b border-slate-900 px-3 py-1.5 font-bold">
                      <div className="col-span-9">INSENTIF KEHADIRAN</div>
                      <div className="col-span-3 text-right font-mono-num">
                        {formatRupiah(slip.insentifKehadiran)}
                      </div>
                    </div>
                  )}

                  {isMarketing && (
                    <div className="border-b border-slate-900 p-3">
                      <div className="grid grid-cols-12 items-center gap-y-1.5">
                        <div className="col-span-4 font-bold">BONUS ACHIEVEMENT</div>
                        <div className="col-span-5 text-center font-semibold">
                          {slip.achievementPersen > 0 ? `${slip.achievementPersen}%` : ''}
                        </div>
                        <div className="col-span-3 text-right font-mono-num">
                          {formatRupiah(slip.bonusAchievementTarget)}
                        </div>

                        <div className="col-span-4 font-bold">BONUS WHATSAPP</div>
                        <div className="col-span-5 text-center font-mono-num">
                          {slip.bonusWhatsappBase > 0
                            ? `${formatRupiah(slip.bonusWhatsappBase)} (${slip.bonusWhatsappPersen}%)`
                            : ''}
                        </div>
                        <div className="col-span-3 text-right font-mono-num">
                          {formatRupiah(slip.bonusWhatsapp)}
                        </div>

                        <div className="col-span-9" />
                        <div className="col-span-3 border-t border-slate-300 pt-1 text-right font-mono-num font-bold">
                          {formatRupiah(slip.bonusAchievementTarget + slip.bonusWhatsapp)}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="border-b border-slate-900 p-3">
                    <div className="grid grid-cols-12 gap-y-1.5">
                      <div className="col-span-3 font-bold">INSENTIF BONUS</div>
                      <div className="col-span-9 space-y-1.5">
                        <div className="grid grid-cols-9 items-center">
                          <span className="col-span-7">BONUS KINERJA</span>
                          <span className="col-span-2 text-right font-mono-num">
                            {slip.bonusKinerjaLain > 0
                              ? formatRupiah(slip.bonusKinerjaLain)
                              : '-'}
                          </span>
                        </div>
                        <div className="grid grid-cols-9 items-center">
                          <span className="col-span-7">BONUS LAIN LAIN</span>
                          <span className="col-span-2 text-right font-mono-num">
                            {!isMarketing && slip.bonusPerforma > 0
                              ? formatRupiah(slip.bonusPerforma)
                              : '-'}
                          </span>
                        </div>
                        {slip.bonusAdminNominal > 0 && (
                          <div className="grid grid-cols-9 items-center">
                            <span className="col-span-5">BONUS ACHIEVEMENT ADMIN</span>
                            <span className="col-span-2 text-center text-slate-600">&gt; 100%</span>
                            <span className="col-span-2 text-right font-mono-num font-bold">
                              {formatRupiah(slip.bonusAdminNominal)}
                            </span>
                          </div>
                        )}
                        {customBonuses.map((bonus) => (
                          <div
                            key={bonus.id}
                            className="grid grid-cols-9 items-center"
                          >
                            <span className="col-span-5 uppercase">
                              {bonus.nama || 'BONUS TAMBAHAN'}
                            </span>
                            <span className="col-span-2 text-center text-slate-600">
                              {bonus.keterangan || ''}
                            </span>
                            <span className="col-span-2 text-right font-mono-num font-bold">
                              {bonus.nominal > 0 ? formatRupiah(bonus.nominal) : '-'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Deductions / Kasbon Block */}
              {(slip.potonganKasbon > 0 ||
                slip.sisaKasbon > 0 ||
                slip.potonganLainNominal > 0) && (
                <div className="space-y-1 border-b-2 border-slate-950 px-3 py-2 font-bold text-red-700">
                  {(slip.potonganKasbon > 0 || slip.totalKasbon > 0) && (
                    <>
                      <div className="grid grid-cols-12 items-center">
                        <div className="col-span-3">KASBON</div>
                        <div className="col-span-7 font-mono-num">
                          Total Pinjaman: {formatRupiah(slip.totalKasbon)}
                        </div>
                        <div className="col-span-2 text-right font-mono-num">
                          -{formatRupiah(slip.potonganKasbon)}
                        </div>
                      </div>
                      {slip.sisaKasbon > 0 && (
                        <div className="grid grid-cols-12 items-center">
                          <div className="col-span-3">SISA KASBON</div>
                          <div className="col-span-7 font-mono-num">
                            {formatRupiah(slip.sisaKasbon)}
                          </div>
                          <div className="col-span-2" />
                        </div>
                      )}
                    </>
                  )}

                  {slip.potonganLainNominal > 0 && (
                    <div className="grid grid-cols-12 items-center">
                      <div className="col-span-10 uppercase">
                        {slip.potonganLainKeterangan || 'POTONGAN PRORATE / LAINNYA'}
                      </div>
                      <div className="col-span-2 text-right font-mono-num">
                        -{formatRupiah(slip.potonganLainNominal)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Total Received Footer */}
              <div className="grid grid-cols-12 items-center bg-white px-3 py-1.5 text-xs font-extrabold text-slate-950 sm:text-sm">
                <div className="col-span-10 pl-10 tracking-wide">TOTAL DI TERIMA</div>
                <div className="col-span-2 border-l-2 border-slate-950 pl-2">
                  <RpPair amount={slip.totalDiterima} bold />
                </div>
              </div>
            </div>

            {slip.catatan && (
              <p className="mt-3 text-[11px] italic text-slate-600">
                Catatan HRD: {slip.catatan}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

