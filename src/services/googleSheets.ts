import type { HrisDataset } from '../types/hris';
import {
  ALL_SHEET_TAB_NAMES,
  parseDatasetFromSheetRows,
  serializeAllTabs,
  serializeTabValues,
  type SheetTabName,
} from '../utils/sheetsMapper';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export class SheetsUnauthorizedError extends Error {
  constructor(message = 'Sesi akses Google Sheets telah berakhir. Silakan masuk ulang.') {
    super(message);
    this.name = 'SheetsUnauthorizedError';
  }
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetTitles: string[];
  missingTabs: SheetTabName[];
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new SheetsUnauthorizedError();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Permintaan Google Sheets gagal (${res.status}).`;
    throw new Error(apiMsg);
  }

  return data as T;
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const data = await sheetsFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    `${SHEETS_API_BASE}/${safeId}?fields=spreadsheetId,properties.title,sheets.properties.title`,
    accessToken
  );

  const sheetTitles = (data.sheets ?? [])
    .map((s) => s.properties?.title ?? '')
    .filter(Boolean);

  const missingTabs = ALL_SHEET_TAB_NAMES.filter(
    (tab) => !sheetTitles.includes(tab)
  );

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'Google Spreadsheet HRQIA',
    sheetTitles,
    missingTabs,
  };
}

export async function createHrisSpreadsheet(
  accessToken: string,
  title: string = 'Application HRQIA - Database & Laporan'
): Promise<SpreadsheetMetadata> {
  const data = await sheetsFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title,
        locale: 'id_ID',
      },
      sheets: ALL_SHEET_TAB_NAMES.map((tabTitle) => ({
        properties: { title: tabTitle },
      })),
    }),
  });

  const sheetTitles = (data.sheets ?? [])
    .map((s) => s.properties?.title ?? '')
    .filter(Boolean);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || title,
    sheetTitles,
    missingTabs: ALL_SHEET_TAB_NAMES.filter((t) => !sheetTitles.includes(t)),
  };
}

export async function ensureMissingTabs(
  spreadsheetId: string,
  missingTabs: SheetTabName[],
  accessToken: string
): Promise<void> {
  if (missingTabs.length === 0) return;
  const safeId = encodeURIComponent(spreadsheetId.trim());
  await sheetsFetch(`${SHEETS_API_BASE}/${safeId}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: missingTabs.map((title) => ({
        addSheet: {
          properties: { title },
        },
      })),
    }),
  });
}

export async function readDatasetFromSpreadsheet(
  spreadsheetId: string,
  accessToken: string,
  existingPhotosByEmployeeId: Record<string, string> = {}
): Promise<{ metadata: SpreadsheetMetadata; dataset: HrisDataset }> {
  const metadata = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const existingTabs = ALL_SHEET_TAB_NAMES.filter((tab) =>
    metadata.sheetTitles.includes(tab)
  );

  if (existingTabs.length === 0) {
    return {
      metadata,
      dataset: parseDatasetFromSheetRows({}, existingPhotosByEmployeeId),
    };
  }

  const safeId = encodeURIComponent(spreadsheetId.trim());
  const params = new URLSearchParams();
  existingTabs.forEach((tab) => {
    params.append('ranges', `'${tab}'!A1:Z1000`);
  });

  const batchData = await sheetsFetch<{
    valueRanges?: Array<{ range?: string; values?: unknown[][] }>;
  }>(
    `${SHEETS_API_BASE}/${safeId}/values:batchGet?${params.toString()}`,
    accessToken
  );

  const rawTabs: Partial<Record<SheetTabName, unknown[][]>> = {};
  existingTabs.forEach((tab, idx) => {
    rawTabs[tab] = batchData.valueRanges?.[idx]?.values ?? [];
  });

  return {
    metadata,
    dataset: parseDatasetFromSheetRows(rawTabs, existingPhotosByEmployeeId),
  };
}

export async function writeTabsToSpreadsheet(
  spreadsheetId: string,
  tabsToWrite: SheetTabName[],
  dataset: HrisDataset,
  accessToken: string
): Promise<void> {
  if (tabsToWrite.length === 0) return;

  const metadata = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  if (metadata.missingTabs.length > 0) {
    await ensureMissingTabs(spreadsheetId, metadata.missingTabs, accessToken);
  }

  const safeId = encodeURIComponent(spreadsheetId.trim());
  const clearRanges = tabsToWrite.map((tab) => `'${tab}'!A1:Z1000`);
  await sheetsFetch(`${SHEETS_API_BASE}/${safeId}/values:batchClear`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ ranges: clearRanges }),
  });

  const data = tabsToWrite.map((tab) => ({
    range: `'${tab}'!A1`,
    majorDimension: 'ROWS',
    values: serializeTabValues(tab, dataset),
  }));

  await sheetsFetch(`${SHEETS_API_BASE}/${safeId}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data,
    }),
  });
}

export async function writeAllTabsToSpreadsheet(
  spreadsheetId: string,
  dataset: HrisDataset,
  accessToken: string
): Promise<void> {
  const metadata = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  if (metadata.missingTabs.length > 0) {
    await ensureMissingTabs(spreadsheetId, metadata.missingTabs, accessToken);
  }

  const safeId = encodeURIComponent(spreadsheetId.trim());
  const clearRanges = ALL_SHEET_TAB_NAMES.map((tab) => `'${tab}'!A1:Z1000`);
  await sheetsFetch(`${SHEETS_API_BASE}/${safeId}/values:batchClear`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ ranges: clearRanges }),
  });

  const serialized = serializeAllTabs(dataset);
  await sheetsFetch(`${SHEETS_API_BASE}/${safeId}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data: ALL_SHEET_TAB_NAMES.map((tab) => ({
        range: `'${tab}'!A1`,
        majorDimension: 'ROWS',
        values: serialized[tab],
      })),
    }),
  });
}

export function getSavedSpreadsheetIdForUser(uid: string): string | null {
  try {
    return window.localStorage.getItem(`hrqia_sheet_id_${uid}`);
  } catch {
    return null;
  }
}

export function saveSpreadsheetIdForUser(uid: string, spreadsheetId: string | null): void {
  try {
    if (spreadsheetId) {
      window.localStorage.setItem(`hrqia_sheet_id_${uid}`, spreadsheetId);
    } else {
      window.localStorage.removeItem(`hrqia_sheet_id_${uid}`);
    }
  } catch {
    // Ignore storage error
  }
}
