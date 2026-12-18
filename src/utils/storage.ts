import type {
  AttendanceRecord,
  Employee,
  HrNote,
  Transaction,
} from '../types/hris';
import {
  createInitialAttendance,
  createInitialEmployees,
  createInitialNotes,
  createInitialTransactions,
} from '../data/seedData';

import { BRANCH_NAMES, type BranchName } from '../types/hris';

const STORAGE_KEYS = {
  employees: 'hrqia_employees_v2',
  transactions: 'hrqia_transactions_v2',
  notes: 'hrqia_hr_notes_v2',
  attendance: 'hrqia_attendance_v2',
  attendanceStandardTime: 'hrqia_attendance_standard_time_v1',
  initialized: 'hrqia_seeded_v2',
  legacyEmployees: 'nusahr_employees_v1',
  legacyTransactions: 'nusahr_transactions_v1',
  legacyNotes: 'nusahr_hr_notes_v1',
  legacyAttendance: 'nusahr_attendance_v1',
} as const;

export interface HrisStoreState {
  employees: Employee[];
  transactions: Transaction[];
  notes: HrNote[];
  attendance: AttendanceRecord[];
  attendanceStandardTime: string;
}

function safeReadJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function normalizeBranchName(input?: string, fallback: BranchName = 'Konveksi'): BranchName {
  if (!input) return fallback;
  const lower = input.trim().toLowerCase();
  if (lower === 'konveksi' || lower === 'konevksi') return 'Konveksi';
  if (lower === 'aa mart' || lower === 'aamart') return 'Aa Mart';
  if (lower === 'berkah mart' || lower === 'berkahmart') return 'Berkah Mart';
  const matched = BRANCH_NAMES.find((b) => b.toLowerCase() === lower);
  return matched ?? fallback;
}

export function normalizeEmployeeRecord(raw: Partial<Employee>, fallback?: Employee): Employee {
  const jabatan = raw.jabatan || raw.jabatanShift || fallback?.jabatan || 'Staff';
  const posisi = raw.posisi || fallback?.posisi || 'Operasional';
  const cabang = normalizeBranchName(raw.cabang, fallback?.cabang ?? 'Konveksi');
  return {
    id: raw.id || fallback?.id || `EMP-${Date.now()}`,
    nama: raw.nama || fallback?.nama || 'Karyawan',
    posisi,
    jabatan,
    jabatanShift: raw.jabatanShift || `${jabatan} · ${posisi}`,
    cabang,
    penempatan: raw.penempatan || fallback?.penempatan || cabang,
    email: raw.email || fallback?.email || '-',
    tanggalLahir: raw.tanggalLahir || fallback?.tanggalLahir || '',
    tanggalBergabung: raw.tanggalBergabung || fallback?.tanggalBergabung || '',
    masaKontrakMulai: raw.masaKontrakMulai || fallback?.masaKontrakMulai || '',
    masaKontrakSelesai: raw.masaKontrakSelesai || fallback?.masaKontrakSelesai || '',
    foto: raw.foto || fallback?.foto,
    statusAktif: raw.statusAktif || fallback?.statusAktif || 'Aktif',
    nilaiKinerja: typeof raw.nilaiKinerja === 'number' ? raw.nilaiKinerja : (fallback?.nilaiKinerja ?? 80),
  };
}

export function loadInitialHrisState(): HrisStoreState {
  const alreadySeeded = window.localStorage.getItem(STORAGE_KEYS.initialized) === 'true';

  if (!alreadySeeded) {
    const seedEmps = createInitialEmployees();
    const legacyEmps = safeReadJson<Partial<Employee>[]>(STORAGE_KEYS.legacyEmployees);
    const employees = legacyEmps
      ? legacyEmps.map((e) =>
          normalizeEmployeeRecord(
            e,
            seedEmps.find((s) => s.id === e.id)
          )
        )
      : seedEmps;

    const transactions =
      safeReadJson<Transaction[]>(STORAGE_KEYS.legacyTransactions) ??
      createInitialTransactions();
    const notes =
      safeReadJson<HrNote[]>(STORAGE_KEYS.legacyNotes) ?? createInitialNotes();
    const attendance =
      safeReadJson<AttendanceRecord[]>(STORAGE_KEYS.legacyAttendance) ??
      createInitialAttendance(employees);
    const attendanceStandardTime =
      window.localStorage.getItem(STORAGE_KEYS.attendanceStandardTime) || '08:00';

    safeWriteJson(STORAGE_KEYS.employees, employees);
    safeWriteJson(STORAGE_KEYS.transactions, transactions);
    safeWriteJson(STORAGE_KEYS.notes, notes);
    safeWriteJson(STORAGE_KEYS.attendance, attendance);
    try {
      window.localStorage.setItem(STORAGE_KEYS.attendanceStandardTime, attendanceStandardTime);
      window.localStorage.setItem(STORAGE_KEYS.initialized, 'true');
    } catch {
      // Ignore
    }

    return { employees, transactions, notes, attendance, attendanceStandardTime };
  }

  const seedEmps = createInitialEmployees();
  const rawEmployees = safeReadJson<Partial<Employee>[]>(STORAGE_KEYS.employees);
  const employees = rawEmployees
    ? rawEmployees.map((e) =>
        normalizeEmployeeRecord(
          e,
          seedEmps.find((s) => s.id === e.id)
        )
      )
    : seedEmps;
  const transactions = safeReadJson<Transaction[]>(STORAGE_KEYS.transactions) ?? createInitialTransactions();
  const notes = safeReadJson<HrNote[]>(STORAGE_KEYS.notes) ?? createInitialNotes();
  const attendance = safeReadJson<AttendanceRecord[]>(STORAGE_KEYS.attendance) ?? createInitialAttendance(employees);
  const attendanceStandardTime =
    window.localStorage.getItem(STORAGE_KEYS.attendanceStandardTime) || '08:00';

  return { employees, transactions, notes, attendance, attendanceStandardTime };
}

export function saveEmployees(employees: Employee[]): void {
  safeWriteJson(STORAGE_KEYS.employees, employees);
}

export function saveTransactions(transactions: Transaction[]): void {
  safeWriteJson(STORAGE_KEYS.transactions, transactions);
}

export function saveNotes(notes: HrNote[]): void {
  safeWriteJson(STORAGE_KEYS.notes, notes);
}

export function saveAttendance(attendance: AttendanceRecord[]): void {
  safeWriteJson(STORAGE_KEYS.attendance, attendance);
}

export function saveAttendanceStandardTime(time: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.attendanceStandardTime, time);
  } catch {
    // Ignore
  }
}

export function resetDemoData(): HrisStoreState {
  const employees = createInitialEmployees();
  const transactions = createInitialTransactions();
  const notes = createInitialNotes();
  const attendance = createInitialAttendance(employees);
  const attendanceStandardTime = '08:00';

  saveEmployees(employees);
  saveTransactions(transactions);
  saveNotes(notes);
  saveAttendance(attendance);
  saveAttendanceStandardTime(attendanceStandardTime);
  try {
    window.localStorage.setItem(STORAGE_KEYS.initialized, 'true');
  } catch {
    // Ignore
  }

  return { employees, transactions, notes, attendance, attendanceStandardTime };
}
