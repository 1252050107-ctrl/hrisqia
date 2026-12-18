import {
  Award,
  CalendarCheck2,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Receipt,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/hris';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userEmail: string | null;
  userName: string | null;
  userPhoto: string | null;
  spreadsheetTitle: string | null;
  onOpenSheetsSetup: () => void;
  onExportFullReport: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'keuangan', label: 'Keuangan & Petty Cash', icon: Wallet },
  { id: 'karyawan', label: 'Master Data Karyawan', icon: Users },
  { id: 'rekrutmen', label: 'Rekrutmen & Pelamar', icon: UserPlus },
  { id: 'absensi', label: 'Absensi & Upload Excel', icon: CalendarCheck2 },
  { id: 'slipgaji', label: 'Slip Gaji', icon: Receipt },
  { id: 'performa', label: 'Performa & Efektivitas', icon: Award },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
  userEmail,
  userName,
  userPhoto,
  spreadsheetTitle,
  onOpenSheetsSetup,
  onExportFullReport,
  onLogout,
}: SidebarProps) {
  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-[#242731] bg-[#0E1015] text-slate-100">
      <div className="flex items-center justify-between border-b border-[#242731] px-6 py-5">
        <div>
          <span className="font-display text-lg font-bold tracking-tight text-[#E5C158]">
            Application HRQIA
          </span>
          <p className="mt-0.5 text-xs text-slate-400">
            HRIS &amp; Keuangan HRD
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Navigasi Utama" className="flex-1 space-y-1.5 px-3 py-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'border border-[#D4AF37]/35 bg-[#D4AF37]/12 text-[#F3D578]'
                  : 'border border-transparent text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-[#E5C158]' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="space-y-2.5 border-t border-[#242731] p-4">
        <button
          type="button"
          onClick={() => {
            onExportFullReport();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5C158]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Laporan Lengkap</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenSheetsSetup();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#2C303D] bg-[#161922] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#D4AF37]/40 hover:text-[#F3D578]"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#E5C158]" />
          <span className="truncate">
            {spreadsheetTitle ? 'Pengaturan Google Sheet' : 'Hubungkan Google Sheet'}
          </span>
        </button>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#242834] bg-[#141720] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            {userPhoto ? (
              <img
                src={userPhoto}
                alt={userName || 'Profil Google'}
                referrerPolicy="no-referrer"
                className="h-7 w-7 shrink-0 rounded-full border border-[#D4AF37]/40 object-cover"
              />
            ) : (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/20 text-[11px] font-bold text-[#F3D578]">
                {(userName || userEmail || 'G').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">
                {userName || 'Akun Google'}
              </p>
              <p className="truncate text-[10px] text-slate-400">
                {userEmail || ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar dari akun Google"
            title="Keluar"
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-500/15 hover:text-red-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[264px] shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}

