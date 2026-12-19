/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Menu,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import type {
  ApplicantRecord,
  AttendanceRecord,
  BranchRevenueRecord,
  BranchTargetMap,
  Employee,
  HrNote,
  HrisDataset,
  NavSection,
  PayrollSlipRecord,
  RetailBranchName,
  Transaction,
} from './types/hris';
import {
  calculateEmployeePerformance,
  DEFAULT_PAYROLL_BONUS_PRESETS,
  DEFAULT_WA_PAYROLL_TEMPLATE,
  evaluateAttendance,
  formatMonthLabel,
  formatPayrollPeriodLabel,
  getCurrentMonthKey,
  normalizePayrollBonusPresets,
} from './utils/hrisLogic';
import {
  computeDatasetFingerprint,
  SHEET_TABS,
  type SheetTabName,
} from './utils/sheetsMapper';
import { exportFullReportToExcel } from './utils/excelUtils';
import {
  createInitialApplicants,
  createInitialAttendance,
  createInitialBranchRevenues,
  createInitialEmployees,
  createInitialNotes,
  createInitialPayrollSlips,
  createInitialTransactions,
  DEFAULT_BRANCH_TARGETS,
} from './data/seedData';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/googleAuth';
import {
  createHrisSpreadsheet,
  getSavedSpreadsheetIdForUser,
  readDatasetFromSpreadsheet,
  saveSpreadsheetIdForUser,
  SheetsUnauthorizedError,
  writeAllTabsToSpreadsheet,
  writeTabsToSpreadsheet,
} from './services/googleSheets';
import {
  buildPayrollEmailBody,
  buildPayrollEmailSubject,
  GmailUnauthorizedError,
  sendPayrollSlipEmail,
} from './services/googleGmail';
import { AuthLoadingSpinner, SignedOutLanding } from './components/AuthGate';
import { ConfirmSyncModal, type ConfirmSyncRequest } from './components/ConfirmSyncModal';
import { SheetsSetupModal } from './components/SheetsSetupModal';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { FinanceView } from './components/FinanceView';
import { EmployeesView } from './components/EmployeesView';
import { AttendanceView } from './components/AttendanceView';
import { PerformanceView } from './components/PerformanceView';
import { RecruitmentView } from './components/RecruitmentView';
import { PayrollView, type BulkSlipEmailTarget } from './components/PayrollView';
import type { SendSlipEmailPayload } from './components/SendPayrollSlipModal';

const SECTION_META: Record<NavSection, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Ringkasan kas HRD, kedisiplinan absensi, dan efektivitas tim',
  },
 keuangan: {
    title: 'Keuangan & Petty Cash',
    subtitle: 'Kelola 3 dompet (Petty Cash, Uang Denda, Uang Shodaqoh), debit/kredit & grafik pengeluaran',
  },
  karyawan: {
    title: 'Master Data Karyawan',
    subtitle: 'Data karyawan, cabang Konveksi, Aa Mart & Berkah Mart, serta omset harian',
  },
  rekrutmen: {
    title: 'Rekrutmen & Data Pelamar',
    subtitle: 'Rekap pelamar, total interview, lolos Deal, dan retensi karyawan aktif HR',
  },
  absensi: {
    title: 'Absensi & Upload Excel',
    subtitle: 'Impor file .xlsx/.csv dan pengaturan jam masuk standar absensi',
  },
  slipgaji: {
    title: 'Slip Gaji Karyawan',
    subtitle: 'Perhitungan gaji, lembur, bonus target, kasbon, cetak PDF & sinkron Google Sheets',
  },
  performa: {
    title: 'Performa & Efektivitas',
    subtitle: 'Evaluasi skor kerja 0–100 berbasis kedisiplinan, output, dan sikap',
  },
};

const EMPTY_DATASET: HrisDataset = {
  employees: [],
  transactions: [],
  notes: [],
  attendance: [],
  attendanceStandardTime: '08:00',
  branchRevenues: [],
  branchTargets: {
    'Aa Mart': 0,
    'Berkah Mart': 0,
  },
  applicants: [],
  payrollSlips: [],
  payrollWaTemplate: DEFAULT_WA_PAYROLL_TEMPLATE,
  payrollBonusPresets: [...DEFAULT_PAYROLL_BONUS_PRESETS],
};

function createStarterDataset(): HrisDataset {
  const employees = createInitialEmployees();
  return {
    employees,
    transactions: createInitialTransactions(),
    notes: createInitialNotes(),
    attendance: createInitialAttendance(employees),
    attendanceStandardTime: '08:00',
    branchRevenues: createInitialBranchRevenues(),
    branchTargets: { ...DEFAULT_BRANCH_TARGETS },
    applicants: createInitialApplicants(),
    payrollSlips: createInitialPayrollSlips(),
    payrollWaTemplate: DEFAULT_WA_PAYROLL_TEMPLATE,
    payrollBonusPresets: [...DEFAULT_PAYROLL_BONUS_PRESETS],
  };
}

export default function App() {
  // Authentication state (gated strictly behind real Google Sign-In)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Google Sheets connection & real-time sync state
  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(null);
  const [spreadsheetTitle, setSpreadsheetTitle] = useState<string | null>(null);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);
  const [needsGmailConsent, setNeedsGmailConsent] = useState(false);
  const [gmailToast, setGmailToast] = useState<string | null>(null);
  const [sentEmailBySlipId, setSentEmailBySlipId] = useState<
    Record<string, { to: string; sentAt: string }>
  >({});
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmSyncRequest | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);
  const [hasPendingPerfSync, setHasPendingPerfSync] = useState(false);

  // Navigation & Dataset state (starts empty until Google Sheets data loads)
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [employees, setEmployees] = useState<Employee[]>(EMPTY_DATASET.employees);
  const [transactions, setTransactions] = useState<Transaction[]>(EMPTY_DATASET.transactions);
  const [notes, setNotes] = useState<HrNote[]>(EMPTY_DATASET.notes);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(EMPTY_DATASET.attendance);
  const [attendanceStandardTime, setAttendanceStandardTime] = useState<string>(
    EMPTY_DATASET.attendanceStandardTime
  );
  const [branchRevenues, setBranchRevenues] = useState<BranchRevenueRecord[]>(
    EMPTY_DATASET.branchRevenues
  );
  const [branchTargets, setBranchTargets] = useState<BranchTargetMap>(
    EMPTY_DATASET.branchTargets
  );
  const [applicants, setApplicants] = useState<ApplicantRecord[]>(EMPTY_DATASET.applicants);
  const [payrollSlips, setPayrollSlips] = useState<PayrollSlipRecord[]>(
    EMPTY_DATASET.payrollSlips
  );
  const [payrollWaTemplate, setPayrollWaTemplate] = useState<string>(
    DEFAULT_WA_PAYROLL_TEMPLATE
  );
  const [payrollBonusPresets, setPayrollBonusPresets] = useState<string[]>([
    ...DEFAULT_PAYROLL_BONUS_PRESETS,
  ]);

  const dataset: HrisDataset = useMemo(
    () => ({
      employees,
      transactions,
      notes,
      attendance,
      attendanceStandardTime,
      branchRevenues,
      branchTargets,
      applicants,
      payrollSlips,
      payrollWaTemplate,
      payrollBonusPresets,
    }),
    [
      employees,
      transactions,
      notes,
      attendance,
      attendanceStandardTime,
      branchRevenues,
      branchTargets,
      applicants,
      payrollSlips,
      payrollWaTemplate,
      payrollBonusPresets,
    ]
  );

  const datasetRef = useRef<HrisDataset>(dataset);
  datasetRef.current = dataset;

  const lastFingerprintRef = useRef<string>(computeDatasetFingerprint(EMPTY_DATASET));
  const isPullingRef = useRef(false);

  const applyDatasetToState = useCallback((next: HrisDataset) => {
    setEmployees(next.employees);
    setTransactions(next.transactions);
    setNotes(next.notes);
    setAttendance(next.attendance);
    setAttendanceStandardTime(next.attendanceStandardTime || '08:00');
    setBranchRevenues(next.branchRevenues);
    setBranchTargets(next.branchTargets);
    setApplicants(next.applicants ?? []);
    setPayrollSlips(next.payrollSlips ?? []);
    setPayrollWaTemplate(next.payrollWaTemplate || DEFAULT_WA_PAYROLL_TEMPLATE);
    setPayrollBonusPresets(
      next.payrollBonusPresets !== undefined
        ? normalizePayrollBonusPresets(next.payrollBonusPresets, false)
        : [...DEFAULT_PAYROLL_BONUS_PRESETS]
    );
    lastFingerprintRef.current = computeDatasetFingerprint(next);
    setHasPendingPerfSync(false);
  }, []);

  const handleUnauthorizedError = useCallback((err: unknown): boolean => {
    if (err instanceof SheetsUnauthorizedError) {
      clearAccessToken();
      setNeedsAuth(true);
      setAuthNotice(
        'Sesi akses Google Sheets berakhir. Silakan masuk ulang dengan akun Google Anda.'
      );
      return true;
    }
    if (err instanceof GmailUnauthorizedError) {
      if (err.needsScopeConsent) {
        setNeedsGmailConsent(true);
        setSheetsError(err.message);
        return true;
      }
      clearAccessToken();
      setNeedsAuth(true);
      setAuthNotice(err.message);
      return true;
    }
    return false;
  }, []);

  const pullFromSpreadsheet = useCallback(
    async (targetSheetId: string, options?: { silent?: boolean; promptMissingTabs?: boolean }) => {
      if (isPullingRef.current) return;
      const accessToken = await getAccessToken();
      if (!accessToken) {
        setNeedsAuth(true);
        return;
      }

      isPullingRef.current = true;
      if (!options?.silent) {
        setIsSyncing(true);
      }

      try {
        const photoMap: Record<string, string> = {};
        datasetRef.current.employees.forEach((emp) => {
          if (emp.foto) photoMap[emp.id] = emp.foto;
        });

        const { metadata, dataset: remoteDataset } = await readDatasetFromSpreadsheet(
          targetSheetId,
          accessToken,
          photoMap
        );

        setSpreadsheetTitle(metadata.title);
        setSheetsError(null);

        const remoteFingerprint = computeDatasetFingerprint(remoteDataset);
        if (remoteFingerprint !== lastFingerprintRef.current) {
          applyDatasetToState(remoteDataset);
        }

        const nowLabel = new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setLastSyncedAt(nowLabel);

        if (options?.promptMissingTabs && metadata.missingTabs.length > 0) {
          setConfirmRequest({
            title: 'Siapkan Tab HRQIA di Google Sheets?',
            description: `Spreadsheet "${metadata.title}" belum memiliki semua struktur tab HRQIA. Apakah Anda ingin menambahkan tab dan header yang belum tersedia?`,
            affectedDetails: [
              `Spreadsheet: ${metadata.title}`,
              `Tab yang akan ditambahkan: ${metadata.missingTabs.join(', ')}`,
            ],
            confirmLabel: 'Tambahkan Tab ke Sheets',
            tone: 'gold',
            onConfirm: async () => {
              const token = await getAccessToken();
              if (!token) {
                setNeedsAuth(true);
                return;
              }
              setIsConfirmBusy(true);
              try {
                await writeTabsToSpreadsheet(
                  targetSheetId,
                  metadata.missingTabs,
                  datasetRef.current,
                  token
                );
                setConfirmRequest(null);
                await pullFromSpreadsheet(targetSheetId, { silent: false });
              } catch (err) {
                if (!handleUnauthorizedError(err)) {
                  setSheetsError(
                    err instanceof Error ? err.message : 'Gagal menyiapkan tab Google Sheets.'
                  );
                }
              } finally {
                setIsConfirmBusy(false);
              }
            },
          });
        }
      } catch (err) {
        if (!handleUnauthorizedError(err)) {
          const message =
            err instanceof Error ? err.message : 'Gagal membaca data dari Google Sheets.';
          setSheetsError(message);
        }
      } finally {
        isPullingRef.current = false;
        if (!options?.silent) {
          setIsSyncing(false);
        }
      }
    },
    [applyDatasetToState, handleUnauthorizedError]
  );

  // Firebase Auth initialization & session guard
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser) => {
        setUser(signedInUser);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        const savedId = getSavedSpreadsheetIdForUser(signedInUser.uid);
        if (savedId) {
          setSpreadsheetId(savedId);
          void pullFromSpreadsheet(savedId, { promptMissingTabs: true });
        } else {
          setSpreadsheetId(null);
          setSpreadsheetTitle(null);
          setSheetsModalOpen(true);
        }
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, [pullFromSpreadsheet]);

  // Real-time background polling + focus/visibility sync while connected
  useEffect(() => {
    if (needsAuth || !spreadsheetId) return;

    const runPoll = () => {
      if (
        document.visibilityState !== 'visible' ||
        confirmRequest !== null ||
        hasPendingPerfSync ||
        isConfirmBusy
      ) {
        return;
      }
      void pullFromSpreadsheet(spreadsheetId, { silent: true });
    };

    const intervalId = window.setInterval(runPoll, 10000);
    window.addEventListener('focus', runPoll);
    document.addEventListener('visibilitychange', runPoll);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', runPoll);
      document.removeEventListener('visibilitychange', runPoll);
    };
  }, [
    needsAuth,
    spreadsheetId,
    confirmRequest,
    hasPendingPerfSync,
    isConfirmBusy,
    pullFromSpreadsheet,
  ]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setNeedsAuth(false);
      const savedId = getSavedSpreadsheetIdForUser(result.user.uid);
      if (savedId) {
        setSpreadsheetId(savedId);
        await pullFromSpreadsheet(savedId, { promptMissingTabs: true });
      } else {
        setSpreadsheetId(null);
        setSpreadsheetTitle(null);
        setSheetsModalOpen(true);
      }
    } catch (err) {
      setAuthNotice(
        err instanceof Error
          ? err.message
          : 'Login Google dibatalkan atau pop-up diblokir. Izinkan pop-up lalu coba lagi.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setSpreadsheetId(null);
    setSpreadsheetTitle(null);
    setLastSyncedAt(null);
    setConfirmRequest(null);
    setSheetsModalOpen(false);
    applyDatasetToState(EMPTY_DATASET);
  };

  // Explicit confirmation wrapper for every mutating write to Google Sheets
  const requestConfirmedSheetMutation = useCallback(
    (params: {
      title: string;
      description: string;
      affectedDetails: string[];
      confirmLabel: string;
      tone?: 'gold' | 'danger';
      tabsToWrite: SheetTabName[];
      buildNextDataset: (current: HrisDataset) => HrisDataset;
    }) => {
      if (!spreadsheetId) {
        setSheetsError('Hubungkan Google Spreadsheet terlebih dahulu sebelum menyimpan perubahan.');
        setSheetsModalOpen(true);
        return;
      }

      setConfirmRequest({
        title: params.title,
        description: params.description,
        affectedDetails: params.affectedDetails,
        confirmLabel: params.confirmLabel,
        tone: params.tone ?? 'gold',
        onConfirm: async () => {
          const accessToken = await getAccessToken();
          if (!accessToken) {
            setNeedsAuth(true);
            return;
          }

          const nextDataset = params.buildNextDataset(datasetRef.current);
          setIsConfirmBusy(true);
          try {
            await writeTabsToSpreadsheet(
              spreadsheetId,
              params.tabsToWrite,
              nextDataset,
              accessToken
            );
            applyDatasetToState(nextDataset);
            setSheetsError(null);
            setLastSyncedAt(
              new Date().toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            );
            setConfirmRequest(null);
          } catch (err) {
            if (!handleUnauthorizedError(err)) {
              setSheetsError(
                err instanceof Error ? err.message : 'Gagal memperbarui Google Sheets.'
              );
            }
          } finally {
            setIsConfirmBusy(false);
          }
        },
      });
    },
    [spreadsheetId, applyDatasetToState, handleUnauthorizedError]
  );

  // Setup Modal handlers
  const handleCreateNewSpreadsheet = (title: string, includeStarterData: boolean) => {
    setConfirmRequest({
      title: 'Buat & Sinkronkan Spreadsheet Baru?',
      description: `Aplikasi akan membuat spreadsheet baru "${title}" di Google Sheets akun Anda dan menuliskan struktur 8 tab HRQIA${includeStarterData ? ' beserta data awal' : ''}.`,
      affectedDetails: [
        `Nama Spreadsheet: ${title}`,
        `Tab yang dibuat: ${Object.values(SHEET_TABS).join(', ')}`,
        includeStarterData
          ? 'Data awal: karyawan, 45 rekap pelamar, 26 slip gaji Nov 2026, Petty Cash, absensi, catatan HRD & omset'
          : 'Data awal: Header tabel kosong siap diisi',
      ],
      confirmLabel: 'Buat & Sinkronkan',
      tone: 'gold',
      onConfirm: async () => {
        const accessToken = await getAccessToken();
        if (!accessToken || !user) {
          setNeedsAuth(true);
          return;
        }
        setIsConfirmBusy(true);
        try {
          const created = await createHrisSpreadsheet(accessToken, title);
          const nextData = includeStarterData ? createStarterDataset() : EMPTY_DATASET;
          await writeAllTabsToSpreadsheet(created.spreadsheetId, nextData, accessToken);
          saveSpreadsheetIdForUser(user.uid, created.spreadsheetId);
          setSpreadsheetId(created.spreadsheetId);
          setSpreadsheetTitle(created.title);
          applyDatasetToState(nextData);
          setSheetsError(null);
          setSheetsModalOpen(false);
          setConfirmRequest(null);
          setLastSyncedAt(
            new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        } catch (err) {
          if (!handleUnauthorizedError(err)) {
            setSheetsError(
              err instanceof Error ? err.message : 'Gagal membuat Google Spreadsheet baru.'
            );
          }
        } finally {
          setIsConfirmBusy(false);
        }
      },
    });
  };

  const handleConnectExistingSpreadsheet = async (targetId: string) => {
    if (!user) return;
    setIsSyncing(true);
    setSheetsError(null);
    saveSpreadsheetIdForUser(user.uid, targetId);
    setSpreadsheetId(targetId);
    await pullFromSpreadsheet(targetId, { promptMissingTabs: true });
    setSheetsModalOpen(false);
  };

  const handleDisconnectSpreadsheet = () => {
    if (user) {
      saveSpreadsheetIdForUser(user.uid, null);
    }
    setSpreadsheetId(null);
    setSpreadsheetTitle(null);
    setLastSyncedAt(null);
    applyDatasetToState(EMPTY_DATASET);
  };

  const performances = useMemo(
    () =>
      employees.map((emp) =>
        calculateEmployeePerformance(emp, attendance, notes)
      ),
    [employees, attendance, notes]
  );

  // Domain action handlers (all mutating Google Sheets operations go through ConfirmSyncModal)
const handleAddTransaction = (tx: Omit<Transaction, 'id'>) => {
    const walletName = tx.dompet ?? 'Petty Cash';
    const newTx: Transaction = { ...tx, dompet: walletName, id: `TX-${Date.now()}` };
    requestConfirmedSheetMutation({
      title: `Simpan Transaksi ${walletName} ke Google Sheets?`,
      description: `Menambahkan transaksi ${tx.jenis === 'Pemasukan' ? 'Debit (Masuk)' : 'Kredit (Keluar)'} pada dompet ${walletName} ke tab "${SHEET_TABS.keuangan}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.keuangan} · Dompet: ${walletName}`,
        `${tx.jenis === 'Pemasukan' ? 'Debit (+)' : 'Kredit (-)'}: Rp ${tx.nominal.toLocaleString('id-ID')} (${tx.kategori})`,
        `Keterangan: ${tx.keterangan}`,
      ],
      confirmLabel: 'Simpan ke Sheets',
      tabsToWrite: [SHEET_TABS.keuangan],
      buildNextDataset: (cur) => ({
        ...cur,
        transactions: [newTx, ...cur.transactions],
      }),
    });
  };

  const handleUpdateTransaction = (updatedTx: Transaction) => {
    const walletName = updatedTx.dompet ?? 'Petty Cash';
    requestConfirmedSheetMutation({
      title: `Perbarui Transaksi ${walletName} di Google Sheets?`,
      description: `Memperbarui nominal atau detail transaksi dompet ${walletName} pada tab "${SHEET_TABS.keuangan}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.keuangan} · Dompet: ${walletName}`,
        `${updatedTx.jenis === 'Pemasukan' ? 'Debit (+)' : 'Kredit (-)'}: Rp ${updatedTx.nominal.toLocaleString('id-ID')} (${updatedTx.kategori})`,
        `Keterangan: ${updatedTx.keterangan}`,
      ],
      confirmLabel: 'Perbarui & Sinkronkan',
      tabsToWrite: [SHEET_TABS.keuangan],
      buildNextDataset: (cur) => ({
        ...cur,
        transactions: cur.transactions.map((tx) =>
          tx.id === updatedTx.id ? { ...updatedTx, dompet: walletName } : tx
        ),
      }),
    });
  };

  const handleDeleteTransaction = (id: string) => {
    const target = transactions.find((t) => t.id === id);
    requestConfirmedSheetMutation({
      title: 'Hapus Transaksi dari Google Sheets?',
      description: 'Menghapus transaksi ini akan langsung memperbarui data di tab Keuangan pada Google Spreadsheet Anda.',
      affectedDetails: [
        `Tab: ${SHEET_TABS.keuangan}`,
        `Transaksi: ${target?.keterangan ?? id} (Rp ${(target?.nominal ?? 0).toLocaleString('id-ID')})`,
      ],
      confirmLabel: 'Hapus & Sinkronkan',
      tone: 'danger',
      tabsToWrite: [SHEET_TABS.keuangan],
      buildNextDataset: (cur) => ({
        ...cur,
        transactions: cur.transactions.filter((tx) => tx.id !== id),
      }),
    });
  };

  const handleSaveEmployee = (emp: Employee, isEdit: boolean) => {
    requestConfirmedSheetMutation({
      title: isEdit
        ? 'Perbarui Data Karyawan di Google Sheets?'
        : 'Tambah Karyawan Baru ke Google Sheets?',
      description: `Menyimpan profil master karyawan "${emp.nama}" ke tab "${SHEET_TABS.karyawan}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.karyawan}${isEdit ? `, ${SHEET_TABS.absensi}` : ''}`,
        `Karyawan: ${emp.id} — ${emp.nama} (${emp.cabang})`,
        `Jabatan: ${emp.jabatan} · Status: ${emp.statusAktif}`,
      ],
      confirmLabel: 'Simpan ke Sheets',
      tabsToWrite: isEdit
        ? [SHEET_TABS.karyawan, SHEET_TABS.absensi]
        : [SHEET_TABS.karyawan],
      buildNextDataset: (cur) => {
        if (isEdit) {
          return {
            ...cur,
            employees: cur.employees.map((item) => (item.id === emp.id ? emp : item)),
            attendance: cur.attendance.map((rec) => {
              const isMatch =
                rec.employeeId === emp.id ||
                rec.nama.trim().toLowerCase() === emp.nama.trim().toLowerCase();
              if (!isMatch) return rec;
              return { ...rec, employeeId: emp.id, nama: emp.nama };
            }),
          };
        }
        return {
          ...cur,
          employees: [...cur.employees, emp],
        };
      },
    });
  };

  const handleDeleteEmployee = (id: string) => {
    const target = employees.find((e) => e.id === id);
    const linkedNotesCount = notes.filter((n) => n.employeeId === id).length;
    requestConfirmedSheetMutation({
      title: 'Hapus Karyawan dari Google Sheets?',
      description: `Menghapus "${target?.nama ?? id}" akan memperbarui tab Karyawan dan menghapus ${linkedNotesCount} catatan HRD terkait.`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.karyawan}, ${SHEET_TABS.catatan}`,
        `Karyawan: ${target?.nama ?? id} (${id})`,
      ],
      confirmLabel: 'Hapus & Sinkronkan',
      tone: 'danger',
      tabsToWrite: [SHEET_TABS.karyawan, SHEET_TABS.catatan],
      buildNextDataset: (cur) => ({
        ...cur,
        employees: cur.employees.filter((e) => e.id !== id),
        notes: cur.notes.filter((n) => n.employeeId !== id),
      }),
    });
  };

  const handleAddNote = (note: Omit<HrNote, 'id'>) => {
    const newNote: HrNote = { ...note, id: `NOTE-${Date.now()}` };
    const emp = employees.find((e) => e.id === note.employeeId);
    requestConfirmedSheetMutation({
      title: 'Simpan Catatan HRD ke Google Sheets?',
      description: `Menambahkan catatan "${note.jenis}" untuk ${emp?.nama ?? note.employeeId} ke tab "${SHEET_TABS.catatan}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.catatan}`,
        `Karyawan: ${emp?.nama ?? note.employeeId}`,
        `Isi: ${note.isiCatatan}`,
      ],
      confirmLabel: 'Simpan ke Sheets',
      tabsToWrite: [SHEET_TABS.catatan],
      buildNextDataset: (cur) => ({
        ...cur,
        notes: [newNote, ...cur.notes],
      }),
    });
  };

  const handleDeleteNote = (id: string) => {
    requestConfirmedSheetMutation({
      title: 'Hapus Catatan HRD dari Google Sheets?',
      description: 'Catatan yang dipilih akan dihapus dari tab Catatan_HRD di Google Spreadsheet Anda.',
      affectedDetails: [`Tab: ${SHEET_TABS.catatan}`, `ID Catatan: ${id}`],
      confirmLabel: 'Hapus & Sinkronkan',
      tone: 'danger',
      tabsToWrite: [SHEET_TABS.catatan],
      buildNextDataset: (cur) => ({
        ...cur,
        notes: cur.notes.filter((n) => n.id !== id),
      }),
    });
  };

  const handleImportAttendance = (records: AttendanceRecord[]) => {
    requestConfirmedSheetMutation({
      title: 'Sinkronkan Hasil Upload Absensi ke Google Sheets?',
      description: `Sebanyak ${records.length} baris data absensi baru akan ditambahkan ke tab "${SHEET_TABS.absensi}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.absensi}`,
        `Jumlah baris baru: ${records.length} data absensi`,
      ],
      confirmLabel: 'Upload & Sinkronkan',
      tabsToWrite: [SHEET_TABS.absensi],
      buildNextDataset: (cur) => ({
        ...cur,
        attendance: [...records, ...cur.attendance],
      }),
    });
  };

  const handleAddManualAttendance = (record: AttendanceRecord) => {
    requestConfirmedSheetMutation({
      title: 'Simpan Absensi Manual ke Google Sheets?',
      description: `Menambahkan absensi ${record.nama} (${record.status}) ke tab "${SHEET_TABS.absensi}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.absensi}`,
        `Karyawan: ${record.nama} · ${record.tanggal} (${record.jamMasuk})`,
      ],
      confirmLabel: 'Simpan ke Sheets',
      tabsToWrite: [SHEET_TABS.absensi],
      buildNextDataset: (cur) => ({
        ...cur,
        attendance: [record, ...cur.attendance],
      }),
    });
  };

  const handleDeleteAttendance = (id: string) => {
    requestConfirmedSheetMutation({
      title: 'Hapus Baris Absensi dari Google Sheets?',
      description: 'Data absensi yang dipilih akan dihapus dari tab Absensi pada Google Spreadsheet Anda.',
      affectedDetails: [`Tab: ${SHEET_TABS.absensi}`, `ID Absensi: ${id}`],
      confirmLabel: 'Hapus & Sinkronkan',
      tone: 'danger',
      tabsToWrite: [SHEET_TABS.absensi],
      buildNextDataset: (cur) => ({
        ...cur,
        attendance: cur.attendance.filter((rec) => rec.id !== id),
      }),
    });
  };

  const handleUpdateAttendanceStandardTime = (newTime: string) => {
    if (!newTime) return;
    requestConfirmedSheetMutation({
      title: 'Perbarui Jam Masuk Standar di Google Sheets?',
      description: `Mengubah jam masuk standar umum menjadi ${newTime} (rekaman Shift Pagi/Middle/Siang tetap mengikuti jadwal shift masing-masing).`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.pengaturan}, ${SHEET_TABS.absensi}`,
        `Jam Masuk Standar Baru: ${newTime}`,
      ],
      confirmLabel: 'Terapkan & Sinkronkan',
      tabsToWrite: [SHEET_TABS.pengaturan, SHEET_TABS.absensi],
      buildNextDataset: (cur) => ({
        ...cur,
        attendanceStandardTime: newTime,
        attendance: cur.attendance.map((rec) => {
          if (rec.shift && rec.shift !== 'Standar') {
            return rec;
          }
          const { status, telatMenit } = evaluateAttendance(rec.jamMasuk, newTime);
          return {
            ...rec,
            jamMasukStandar: newTime,
            status,
            telatMenit,
          };
        }),
      }),
    });
  };

  // Inline numeric input updates immediately for smooth UI and marks pending sync to Google Sheets
  const handleUpdatePerformanceScore = (employeeId: string, score: number) => {
    setEmployees((prev) =>
      prev.map((emp) =>
        emp.id === employeeId ? { ...emp, nilaiKinerja: score } : emp
      )
    );
    setHasPendingPerfSync(true);
  };

  const handleCommitPerformanceToSheets = () => {
    requestConfirmedSheetMutation({
      title: 'Simpan Nilai Kinerja ke Google Sheets?',
      description: 'Perubahan Nilai Kinerja karyawan akan diperbarui pada tab Karyawan di Google Spreadsheet Anda.',
      affectedDetails: [
        `Tab: ${SHEET_TABS.karyawan}`,
        `Total karyawan diperbarui: ${employees.length} baris`,
      ],
      confirmLabel: 'Simpan ke Sheets',
      tabsToWrite: [SHEET_TABS.karyawan],
      buildNextDataset: (cur) => cur,
    });
  };

  // Aa Mart & Berkah Mart Daily Revenue (Omset) & Target handlers
  const handleAddBranchRevenue = (record: Omit<BranchRevenueRecord, 'id'>) => {
    const newRecord: BranchRevenueRecord = {
      ...record,
      id: `OMSET-${Date.now()}`,
    };
    requestConfirmedSheetMutation({
      title: `Simpan Omset Harian ${record.cabang} ke Sheets?`,
      description: `Mencatat omset harian ${record.cabang} ke tab "${SHEET_TABS.omset}" pada Google Spreadsheet Anda.`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.omset}`,
        `Cabang: ${record.cabang} · Tanggal: ${record.tanggal}`,
        `Omset Harian: Rp ${record.omset.toLocaleString('id-ID')}`,
      ],
      confirmLabel: 'Simpan Omset ke Sheets',
      tabsToWrite: [SHEET_TABS.omset],
      buildNextDataset: (cur) => ({
        ...cur,
        branchRevenues: [newRecord, ...cur.branchRevenues],
      }),
    });
  };

  const handleDeleteBranchRevenue = (id: string) => {
    const target = branchRevenues.find((r) => r.id === id);
    requestConfirmedSheetMutation({
      title: 'Hapus Catatan Omset dari Google Sheets?',
      description: 'Data omset harian yang dipilih akan dihapus dan total akumulasi cabang akan dihitung ulang.',
      affectedDetails: [
        `Tab: ${SHEET_TABS.omset}`,
        `Cabang: ${target?.cabang ?? '-'} · Tanggal: ${target?.tanggal ?? '-'}`,
        `Nominal: Rp ${(target?.omset ?? 0).toLocaleString('id-ID')}`,
      ],
      confirmLabel: 'Hapus & Sinkronkan',
      tone: 'danger',
      tabsToWrite: [SHEET_TABS.omset],
      buildNextDataset: (cur) => ({
        ...cur,
        branchRevenues: cur.branchRevenues.filter((r) => r.id !== id),
      }),
    });
  };

  const handleUpdateBranchTarget = (cabang: RetailBranchName, newTarget: number) => {
    requestConfirmedSheetMutation({
      title: `Perbarui Target Omset ${cabang}?`,
      description: `Target omset cabang ${cabang} akan disimpan ke tab "${SHEET_TABS.pengaturan}" pada Google Spreadsheet Anda.`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.pengaturan}`,
        `Target Omset ${cabang}: Rp ${newTarget.toLocaleString('id-ID')}`,
      ],
      confirmLabel: 'Simpan Target ke Sheets',
      tabsToWrite: [SHEET_TABS.pengaturan],
      buildNextDataset: (cur) => ({
        ...cur,
        branchTargets: {
          ...cur.branchTargets,
          [cabang]: newTarget,
        },
      }),
    });
  };

  const handleExportFullReport = () => {
    exportFullReportToExcel(dataset, performances);
  };

  // Recruitment / Applicant tracking handlers
  const handleSaveApplicant = (record: ApplicantRecord, isEdit: boolean) => {
    requestConfirmedSheetMutation({
      title: isEdit
        ? 'Perbarui Data Pelamar di Google Sheets?'
        : 'Tambah Data Pelamar ke Google Sheets?',
      description: `Menyimpan data kandidat "${record.namaPelamar}" (${record.tahapSeleksi} · ${record.hasilSeleksi}) ke tab "${SHEET_TABS.pelamar}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.pelamar}`,
        `Pelamar: ${record.namaPelamar} — ${record.posisiDilamar} (${record.kebutuhan})`,
        `Keputusan: ${record.hasilSeleksi} · Status: ${record.statusKaryawan}`,
      ],
      confirmLabel: 'Simpan ke Sheets',
      tabsToWrite: [SHEET_TABS.pelamar],
      buildNextDataset: (cur) => ({
        ...cur,
        applicants: isEdit
          ? cur.applicants.map((a) => (a.id === record.id ? record : a))
          : [record, ...cur.applicants],
      }),
    });
  };

  const handleImportApplicants = (records: ApplicantRecord[], label?: string) => {
    requestConfirmedSheetMutation({
      title: 'Sinkronkan Hasil Impor Pelamar ke Google Sheets?',
      description: `Sebanyak ${records.length} data pelamar akan ditambahkan ke tab "${SHEET_TABS.pelamar}" pada Google Spreadsheet Anda.`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.pelamar}`,
        label || 'Impor CSV / Excel Pelamar',
        `Jumlah pelamar baru: ${records.length} orang`,
      ],
      confirmLabel: 'Impor & Sinkronkan',
      tabsToWrite: [SHEET_TABS.pelamar],
      buildNextDataset: (cur) => ({
        ...cur,
        applicants: [...records, ...cur.applicants],
      }),
    });
  };

  const handleLoadStarterApplicants = () => {
    const seeded = createInitialApplicants();
    requestConfirmedSheetMutation({
      title: 'Muat 45 Data Rekap Pelamar ke Google Sheets?',
      description: `Sebanyak ${seeded.length} riwayat pelamar (Aa Mart & Konveksi) akan diisikan ke tab "${SHEET_TABS.pelamar}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.pelamar}`,
        `Total data: ${seeded.length} pelamar`,
      ],
      confirmLabel: 'Muat & Sinkronkan',
      tabsToWrite: [SHEET_TABS.pelamar],
      buildNextDataset: (cur) => ({
        ...cur,
        applicants: seeded,
      }),
    });
  };

  const handleDeleteApplicant = (id: string) => {
    const target = applicants.find((a) => a.id === id);
    requestConfirmedSheetMutation({
      title: 'Hapus Data Pelamar dari Google Sheets?',
      description: `Menghapus "${target?.namaPelamar ?? id}" dari tab "${SHEET_TABS.pelamar}" pada Google Spreadsheet Anda.`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.pelamar}`,
        `Pelamar: ${target?.namaPelamar ?? id}`,
      ],
      confirmLabel: 'Hapus & Sinkronkan',
      tone: 'danger',
      tabsToWrite: [SHEET_TABS.pelamar],
      buildNextDataset: (cur) => ({
        ...cur,
        applicants: cur.applicants.filter((a) => a.id !== id),
      }),
    });
  };

  // Payroll / Slip Gaji handlers
  const handleSavePayrollSlip = (slip: PayrollSlipRecord, isEdit: boolean) => {
    requestConfirmedSheetMutation({
      title: isEdit
        ? 'Perbarui Slip Gaji di Google Sheets?'
        : 'Simpan Slip Gaji Baru ke Google Sheets?',
      description: `Menyimpan slip gaji "${slip.namaKaryawan}" (${formatPayrollPeriodLabel(slip.periode)}) ke tab "${SHEET_TABS.slipGaji}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.slipGaji}`,
        `Karyawan: ${slip.namaKaryawan} — ${slip.posisi} (${slip.divisi})`,
        `Total Diterima: Rp ${slip.totalDiterima.toLocaleString('id-ID')}`,
      ],
      confirmLabel: 'Simpan ke Sheets',
      tabsToWrite: [SHEET_TABS.slipGaji],
      buildNextDataset: (cur) => ({
        ...cur,
        payrollSlips: isEdit
          ? cur.payrollSlips.map((item) => (item.id === slip.id ? slip : item))
          : [slip, ...cur.payrollSlips],
      }),
    });
  };

  const handleLoadStarterPayrollSlips = () => {
    const seeded = createInitialPayrollSlips();
    requestConfirmedSheetMutation({
      title: 'Muat 26 Slip Gaji November 2026 ke Sheets?',
      description: `Sebanyak ${seeded.length} slip gaji karyawan (Grosir Aa Mart, Berkah Mart, Produksi, Packing & Admin Marketing) akan diisikan ke tab "${SHEET_TABS.slipGaji}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.slipGaji}`,
        `Total data: ${seeded.length} slip gaji periode November 2026`,
      ],
      confirmLabel: 'Muat & Sinkronkan',
      tabsToWrite: [SHEET_TABS.slipGaji],
      buildNextDataset: (cur) => ({
        ...cur,
        payrollSlips: seeded,
      }),
    });
  };

  const handleDeletePayrollSlip = (id: string) => {
    const target = payrollSlips.find((s) => s.id === id);
    requestConfirmedSheetMutation({
      title: 'Hapus Slip Gaji dari Google Sheets?',
      description: `Menghapus slip gaji "${target?.namaKaryawan ?? id}" dari tab "${SHEET_TABS.slipGaji}" pada Google Spreadsheet Anda.`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.slipGaji}`,
        `Karyawan: ${target?.namaKaryawan ?? id}`,
      ],
      confirmLabel: 'Hapus & Sinkronkan',
      tone: 'danger',
      tabsToWrite: [SHEET_TABS.slipGaji],
      buildNextDataset: (cur) => ({
        ...cur,
        payrollSlips: cur.payrollSlips.filter((s) => s.id !== id),
      }),
    });
  };

  const handleSaveSlipContact = (
    slip: PayrollSlipRecord,
    emailPenerima: string,
    noWaPenerima: string
  ) => {
    requestConfirmedSheetMutation({
      title: 'Simpan Kontak Penerima Slip ke Sheets?',
      description: `Menyimpan email dan nomor WhatsApp "${slip.namaKaryawan}" ke tab "${SHEET_TABS.slipGaji}".`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.slipGaji}`,
        `Email: ${emailPenerima || '-'}`,
        `WhatsApp: ${noWaPenerima || '-'}`,
      ],
      confirmLabel: 'Simpan Kontak',
      tabsToWrite: [SHEET_TABS.slipGaji],
      buildNextDataset: (cur) => ({
        ...cur,
        payrollSlips: cur.payrollSlips.map((s) =>
          s.id === slip.id
            ? {
                ...s,
                emailPenerima: emailPenerima || undefined,
                noWaPenerima: noWaPenerima || undefined,
              }
            : s
        ),
      }),
    });
  };

  const handleSavePayrollWaTemplate = (nextTemplate: string) => {
    const cleaned = nextTemplate.replace(/\r\n/g, '\n').trim() || DEFAULT_WA_PAYROLL_TEMPLATE;
    requestConfirmedSheetMutation({
      title: 'Simpan Template Pesan WhatsApp ke Sheets?',
      description: `Format pesan otomatis WhatsApp Slip Gaji akan disimpan ke tab "${SHEET_TABS.pengaturan}" dan langsung dipakai untuk pengiriman rekap gaji.`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.pengaturan}`,
        `Kunci: wa_template_slip_gaji`,
        `Pratinjau awal: ${cleaned.split('\n')[0] ?? '-'}`,
      ],
      confirmLabel: 'Simpan Template ke Sheets',
      tabsToWrite: [SHEET_TABS.pengaturan],
      buildNextDataset: (cur) => ({
        ...cur,
        payrollWaTemplate: cleaned,
      }),
    });
  };

  const handleSavePayrollBonusPresets = (nextPresets: string[]) => {
    const cleaned = normalizePayrollBonusPresets(nextPresets, false);
    requestConfirmedSheetMutation({
      title: 'Simpan Daftar Kebijakan Nama Bonus ke Sheets?',
      description: `Daftar nama bonus kebijakan untuk menu Buat Slip Gaji akan diperbarui di tab "${SHEET_TABS.pengaturan}" agar dapat langsung dipilih saat membuat slip karyawan.`,
      affectedDetails: [
        `Tab: ${SHEET_TABS.pengaturan}`,
        `Kunci: daftar_nama_bonus_slip_gaji`,
        cleaned.length > 0
          ? `Daftar Bonus (${cleaned.length}): ${cleaned.join(', ')}`
          : 'Daftar Bonus: (Kosong)',
      ],
      confirmLabel: 'Simpan Daftar Bonus',
      tabsToWrite: [SHEET_TABS.pengaturan],
      buildNextDataset: (cur) => ({
        ...cur,
        payrollBonusPresets: cleaned,
      }),
    });
  };

  const handleRequestSendSlipEmail = (payload: SendSlipEmailPayload) => {
    const { slip, toEmail, subject, bodyText, updatedEmail, updatedWa } = payload;
    setConfirmRequest({
      title: 'Kirim Slip Gaji PDF ke Email Karyawan?',
      description: `Email resmi dengan lampiran PDF akan dikirim langsung melalui akun Gmail Anda (${user?.email ?? 'Google'}).`,
      detailsHeading: 'Rincian Pengiriman Email',
      affectedDetails: [
        `Penerima: ${slip.namaKaryawan} (${toEmail})`,
        `Subjek: ${subject}`,
        `Lampiran: File PDF Slip Gaji ${formatPayrollPeriodLabel(slip.periode)}`,
      ],
      confirmLabel: 'Kirim Email Sekarang',
      busyLabel: 'Mengirim Email...',
      tone: 'gold',
      onConfirm: async () => {
        const accessToken = await getAccessToken();
        if (!accessToken) {
          setNeedsAuth(true);
          return;
        }
        setIsConfirmBusy(true);
        try {
          const sent = await sendPayrollSlipEmail({
            slip,
            toEmail,
            subject,
            bodyText,
            accessToken,
            senderName: user?.displayName,
            senderEmail: user?.email,
          });
          const sentTime = new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setSentEmailBySlipId((prev) => ({
            ...prev,
            [slip.id]: { to: toEmail, sentAt: sentTime },
          }));

          // Optionally persist updated contact back to Sheets if edited & Sheets connected
          if ((updatedEmail !== undefined || updatedWa !== undefined) && spreadsheetId) {
            const nextDataset: HrisDataset = {
              ...datasetRef.current,
              payrollSlips: datasetRef.current.payrollSlips.map((item) =>
                item.id === slip.id
                  ? {
                      ...item,
                      emailPenerima: updatedEmail ?? item.emailPenerima,
                      noWaPenerima: updatedWa ?? item.noWaPenerima,
                    }
                  : item
              ),
            };
            await writeTabsToSpreadsheet(
              spreadsheetId,
              [SHEET_TABS.slipGaji],
              nextDataset,
              accessToken
            );
            applyDatasetToState(nextDataset);
          }

          setSheetsError(null);
          setNeedsGmailConsent(false);
          setGmailToast(
            `Slip gaji PDF (${sent.filename}) berhasil dikirim ke ${toEmail}.`
          );
          setConfirmRequest(null);
        } catch (err) {
          if (!handleUnauthorizedError(err)) {
            setSheetsError(
              err instanceof Error
                ? err.message
                : 'Gagal mengirim slip gaji via Gmail.'
            );
          }
          setConfirmRequest(null);
        } finally {
          setIsConfirmBusy(false);
        }
      },
    });
  };

  const handleRequestBulkSendSlipEmail = (targets: BulkSlipEmailTarget[]) => {
    if (targets.length === 0) return;
    const previewList = targets
      .slice(0, 5)
      .map((t) => `${t.slip.namaKaryawan} (${t.toEmail})`);
    if (targets.length > 5) {
      previewList.push(`...dan ${targets.length - 5} karyawan lainnya`);
    }

    setConfirmRequest({
      title: `Kirim Massal ${targets.length} Slip Gaji PDF via Email?`,
      description: `Aplikasi akan mengirim file PDF slip gaji masing-masing karyawan secara berurutan melalui Gmail (${user?.email ?? 'Google'}).`,
      detailsHeading: `Daftar Penerima (${targets.length} Karyawan)`,
      affectedDetails: previewList,
      confirmLabel: `Kirim ${targets.length} Email`,
      busyLabel: 'Mengirim Massal...',
      tone: 'gold',
      onConfirm: async () => {
        const accessToken = await getAccessToken();
        if (!accessToken) {
          setNeedsAuth(true);
          return;
        }
        setIsConfirmBusy(true);
        let sentCount = 0;
        const failedNames: string[] = [];

        try {
          for (const target of targets) {
            try {
              await sendPayrollSlipEmail({
                slip: target.slip,
                toEmail: target.toEmail,
                subject: buildPayrollEmailSubject(target.slip),
                bodyText: buildPayrollEmailBody(target.slip),
                accessToken,
                senderName: user?.displayName,
                senderEmail: user?.email,
              });
              sentCount += 1;
              const sentTime = new Date().toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
              });
              setSentEmailBySlipId((prev) => ({
                ...prev,
                [target.slip.id]: { to: target.toEmail, sentAt: sentTime },
              }));
            } catch (err) {
              if (err instanceof GmailUnauthorizedError) {
                throw err;
              }
              failedNames.push(target.slip.namaKaryawan);
            }
          }

          setSheetsError(
            failedNames.length > 0
              ? `Sebagian gagal dikirim (${failedNames.join(', ')}).`
              : null
          );
          setNeedsGmailConsent(false);
          setGmailToast(
            `${sentCount} dari ${targets.length} slip gaji PDF berhasil dikirim ke email karyawan.`
          );
          setConfirmRequest(null);
        } catch (err) {
          if (!handleUnauthorizedError(err)) {
            setSheetsError(
              err instanceof Error
                ? err.message
                : 'Gagal mengirim slip gaji massal via Gmail.'
            );
          }
          setConfirmRequest(null);
        } finally {
          setIsConfirmBusy(false);
        }
      },
    });
  };

  const handleReauthorizeGmailScope = async () => {
    setIsLoggingIn(true);
    try {
      const res = await googleSignIn({ forceConsent: true });
      setUser(res.user);
      setNeedsGmailConsent(false);
      setSheetsError(null);
      setGmailToast('Izin kirim Gmail aktif. Anda dapat mengirim ulang slip gaji PDF sekarang.');
    } catch (err) {
      setSheetsError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui izin Gmail. Coba lagi dan centang izin Kirim Email.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Gate workspace behind real Google Sign-In
  if (isCheckingAuth) {
    return <AuthLoadingSpinner />;
  }

  if (needsAuth) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const currentMeta = SECTION_META[activeSection];

  return (
    <div className="flex min-h-screen bg-[#0A0B0E] text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        userEmail={user?.email ?? null}
        userName={user?.displayName ?? null}
        userPhoto={user?.photoURL ?? null}
        spreadsheetTitle={spreadsheetTitle}
        onOpenSheetsSetup={() => setSheetsModalOpen(true)}
        onExportFullReport={handleExportFullReport}
        onLogout={handleLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#242834] bg-[#0E1015]/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                className="rounded-lg border border-[#2C3140] bg-[#141720] p-2 text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F3D578] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-base font-bold text-[#F3D578] sm:text-xl">
                  {currentMeta.title}
                </h1>
                <p className="hidden truncate text-xs text-slate-400 sm:block">
                  {currentMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              {spreadsheetId ? (
                <button
                  type="button"
                  onClick={() => void pullFromSpreadsheet(spreadsheetId)}
                  disabled={isSyncing}
                  title="Sinkronkan data terbaru dari Google Sheets"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span className="hidden md:inline">
                    {isSyncing
                      ? 'Menyinkronkan...'
                      : lastSyncedAt
                        ? `Sheets · ${lastSyncedAt}`
                        : 'Google Sheets'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSheetsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-2.5 py-1.5 text-xs font-medium text-[#F3D578] hover:bg-[#D4AF37]/20"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Hubungkan Sheet</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportFullReport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#141720] px-2.5 py-1.5 text-xs font-medium text-[#F3D578] transition-colors hover:bg-[#D4AF37]/15"
              >
                <Download className="h-3.5 w-3.5 text-[#E5C158]" />
                <span className="hidden sm:inline">Export Excel Lengkap</span>
              </button>

              <div className="hidden text-right xl:block">
                <p className="text-xs font-medium text-slate-200">
                  Periode {formatMonthLabel(getCurrentMonthKey())}
                </p>
                <p className="text-[11px] text-slate-400">
                  {spreadsheetTitle ? spreadsheetTitle : 'Belum terhubung Sheet'}
                </p>
              </div>
            </div>
          </div>

          {hasPendingPerfSync && (
            <div className="border-t border-[#D4AF37]/30 bg-[#D4AF37]/12 px-4 py-2 sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-medium text-[#F3D578]">
                  <UploadCloud className="h-4 w-4" />
                  Ada perubahan Nilai Kinerja yang belum dikirim ke Google Sheets.
                </span>
                <button
                  type="button"
                  onClick={handleCommitPerformanceToSheets}
                  className="rounded-md bg-[#D4AF37] px-3 py-1 font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
                >
                  Simpan ke Google Sheets
                </button>
              </div>
            </div>
          )}

          {sheetsError && (
            <div className="border-t border-red-500/30 bg-red-500/10 px-4 py-2 sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs text-red-300">
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {sheetsError}
                </span>
                <div className="flex items-center gap-3">
                  {needsGmailConsent && (
                    <button
                      type="button"
                      onClick={() => void handleReauthorizeGmailScope()}
                      disabled={isLoggingIn}
                      className="rounded-md bg-[#D4AF37] px-3 py-1 font-semibold text-[#0A0B0E] hover:bg-[#E5C158] disabled:opacity-50"
                    >
                      {isLoggingIn ? 'Menghubungkan...' : 'Hubungkan Ulang Izin Gmail'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSheetsError(null);
                      setNeedsGmailConsent(false);
                    }}
                    className="font-semibold underline"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          )}

          {gmailToast && (
            <div className="border-t border-emerald-500/30 bg-emerald-500/10 px-4 py-2 sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 text-xs text-emerald-200">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  {gmailToast}
                </span>
                <button
                  type="button"
                  onClick={() => setGmailToast(null)}
                  className="font-semibold underline"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {!spreadsheetId && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#141720] p-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#E5C158]" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Akun Google terhubung ({user?.email})
                  </p>
                  <p className="text-xs text-slate-400">
                    Hubungkan atau buat Google Spreadsheet baru agar seluruh data HRQIA tersinkron secara real time.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSheetsModalOpen(true)}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0A0B0E] hover:bg-[#E5C158]"
              >
                Pilih / Buat Spreadsheet
              </button>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              employees={employees}
              transactions={transactions}
              attendance={attendance}
              notes={notes}
              performances={performances}
              onNavigate={setActiveSection}
            />
          )}

         {activeSection === 'keuangan' && (
            <FinanceView
              transactions={transactions}
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onDeleteTransaction={handleDeleteTransaction}
            />
          )}

          {activeSection === 'karyawan' && (
            <EmployeesView
              employees={employees}
              notes={notes}
              attendance={attendance}
              performances={performances}
              branchRevenues={branchRevenues}
              branchTargets={branchTargets}
              onSaveEmployee={handleSaveEmployee}
              onDeleteEmployee={handleDeleteEmployee}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onUpdatePerformanceScore={handleUpdatePerformanceScore}
              onAddBranchRevenue={handleAddBranchRevenue}
              onDeleteBranchRevenue={handleDeleteBranchRevenue}
              onUpdateBranchTarget={handleUpdateBranchTarget}
            />
          )}

          {activeSection === 'rekrutmen' && (
            <RecruitmentView
              applicants={applicants}
              onSaveApplicant={handleSaveApplicant}
              onImportApplicants={handleImportApplicants}
              onLoadStarterApplicants={handleLoadStarterApplicants}
              onDeleteApplicant={handleDeleteApplicant}
            />
          )}

          {activeSection === 'absensi' && (
            <AttendanceView
              employees={employees}
              attendance={attendance}
              attendanceStandardTime={attendanceStandardTime}
              onUpdateAttendanceStandardTime={handleUpdateAttendanceStandardTime}
              onImportAttendance={handleImportAttendance}
              onAddManualAttendance={handleAddManualAttendance}
              onDeleteAttendance={handleDeleteAttendance}
            />
          )}

          {activeSection === 'slipgaji' && (
            <PayrollView
              payrollSlips={payrollSlips}
              employees={employees}
              applicants={applicants}
              waTemplate={payrollWaTemplate}
              bonusPresets={payrollBonusPresets}
              sentEmailBySlipId={sentEmailBySlipId}
              onSavePayrollSlip={handleSavePayrollSlip}
              onLoadStarterPayrollSlips={handleLoadStarterPayrollSlips}
              onDeletePayrollSlip={handleDeletePayrollSlip}
              onRequestSendEmail={handleRequestSendSlipEmail}
              onRequestBulkSendEmail={handleRequestBulkSendSlipEmail}
              onSaveSlipContact={handleSaveSlipContact}
              onSaveWaTemplate={handleSavePayrollWaTemplate}
              onSaveBonusPresets={handleSavePayrollBonusPresets}
            />
          )}

          {activeSection === 'performa' && (
            <PerformanceView
              performances={performances}
              onUpdatePerformanceScore={handleUpdatePerformanceScore}
            />
          )}
        </main>
      </div>

      <SheetsSetupModal
        open={sheetsModalOpen}
        canClose={Boolean(spreadsheetId)}
        currentSpreadsheetId={spreadsheetId}
        currentSpreadsheetTitle={spreadsheetTitle}
        isBusy={isSyncing || isConfirmBusy}
        errorMessage={sheetsError}
        onClose={() => setSheetsModalOpen(false)}
        onCreateNewSpreadsheet={handleCreateNewSpreadsheet}
        onConnectExistingSpreadsheet={(id) => void handleConnectExistingSpreadsheet(id)}
        onDisconnectSpreadsheet={handleDisconnectSpreadsheet}
      />

      <ConfirmSyncModal
        request={confirmRequest}
        isBusy={isConfirmBusy}
        onCancel={() => {
          if (!isConfirmBusy) setConfirmRequest(null);
        }}
      />
    </div>
  );
}
