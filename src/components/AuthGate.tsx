import { FileSpreadsheet, Loader2, ShieldCheck, Store, Users } from 'lucide-react';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice?: string | null;
}

export function AuthLoadingSpinner() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0A0B0E] px-4 text-slate-100">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#242834] bg-[#141720] px-8 py-10 text-center shadow-2xl">
        <Loader2 className="h-8 w-8 animate-spin text-[#E5C158]" />
        <div>
          <h1 className="font-display text-lg font-bold text-[#F3D578]">
            Application HRQIA
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Memeriksa status masuk akun Google...
          </p>
        </div>
      </div>
    </div>
  );
}

export function SignedOutLanding({
  onSignIn,
  isSigningIn,
  notice,
}: SignedOutLandingProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#0A0B0E] px-4 py-8 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center">
        <div className="grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-[#2A2F3D] bg-[#141720] shadow-2xl lg:grid-cols-12">
          {/* Left Brand & Value Proposition (appears second on mobile so Sign-In is immediately visible above the fold) */}
          <div className="order-last flex flex-col justify-between border-t border-[#242834] bg-[#0E1015] p-6 sm:p-10 lg:order-first lg:col-span-7 lg:border-r lg:border-t-0">
            <div>
              <div className="inline-flex items-center gap-2 rounded-md border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1 text-xs font-semibold text-[#F3D578]">
                <span>HRIS, Keuangan & Monitoring Cabang</span>
              </div>

              <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Application <span className="text-[#E5C158]">HRQIA</span>
              </h1>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-300">
                Sistem manajemen SDM, Petty Cash HRD, absensi, dan pemantauan omset harian cabang{' '}
                <strong className="text-white">Aa Mart</strong> &amp;{' '}
                <strong className="text-white">Berkah Mart</strong> yang terhubung secara real time dengan{' '}
                <strong className="text-[#F3D578]">Google Sheets</strong> milik Anda.
              </p>

              <div className="mt-8 space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/30 bg-[#171A24] text-[#E5C158]">
                    <FileSpreadsheet className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Sinkronisasi Real-Time Google Sheets
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Data karyawan, kas, absensi, dan omset terhubung langsung dengan spreadsheet di akun Google Anda.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/30 bg-[#171A24] text-[#E5C158]">
                    <Store className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Master Cabang & Omset Harian
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Pantau omset harian, target omset, dan total akumulasi untuk cabang Aa Mart, Berkah Mart, serta tim Konveksi.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/30 bg-[#171A24] text-[#E5C158]">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Ekspor Laporan Lengkap ke Excel
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Unduh seluruh ringkasan performa, absensi, keuangan, dan omset cabang menjadi satu laporan Excel siap cetak.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 flex items-center gap-2 border-t border-[#242834] pt-5 text-xs text-slate-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#E5C158]" />
              <span>
                Akses spreadsheet hanya berjalan atas izin akun Google Anda dan konfirmasi sebelum pembaruan data.
              </span>
            </div>
          </div>

          {/* Right Google Sign-In Panel (appears first on mobile) */}
          <div className="order-first flex flex-col items-center justify-center p-6 sm:p-10 lg:order-last lg:col-span-5">
            <div className="w-full max-w-xs text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E5C158]">
                Akses Ruang Kerja
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-white">
                Masuk dengan Google
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Hubungkan akun Google Anda untuk membuka Application HRQIA dan menyinkronkan data dengan Google Sheets.
              </p>

              {notice && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-left text-xs text-amber-200"
                >
                  {notice}
                </div>
              )}

              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="gsi-material-button w-full"
                  aria-label="Sign in with Google"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isSigningIn ? 'Menghubungkan...' : 'Sign in with Google'}
                    </span>
                    <span style={{ display: 'none' }}>Sign in with Google</span>
                  </div>
                </button>
              </div>

              <p className="mt-5 text-[11px] text-slate-500">
                Layanan yang diakses atas izin Anda: Google Sheets (sinkronisasi data HRQIA) dan Gmail (kirim file PDF slip gaji karyawan).
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
