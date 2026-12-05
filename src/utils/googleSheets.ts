import { initializeApp, getApps } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User } from 'firebase/auth';

let firebaseConfig = {
  apiKey: "AIzaSyMockKeyForDevelopment",
  authDomain: "mock-project.firebaseapp.com",
  projectId: "mock-project",
  storageBucket: "mock-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123:web:abc",
};

try {
  // Try importing generated config if present
  // @ts-ignore
  import(/* @vite-ignore */ '../../firebase-applet-config.json').then((cfg) => {
    if (cfg && cfg.default) {
      firebaseConfig = cfg.default;
    }
  }).catch(() => {});
} catch {
  // Use fallback
}

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.file');

let cachedAccessToken: string | null = null;
let isSigningIn = false;

export const initGoogleSheetsAuth = (onAuthChange?: (user: User | null) => void) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      cachedAccessToken = null;
    }
    if (onAuthChange) onAuthChange(user);
  });
};

export const signInForSheets = async (): Promise<string> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to obtain Google access token.');
    }
    cachedAccessToken = credential.accessToken;
    return cachedAccessToken;
  } finally {
    isSigningIn = false;
  }
};

export interface ParsedTable {
  headers: string[];
  rows: string[][];
}

export function extractTablesFromMarkdown(markdown: string): ParsedTable[] {
  const lines = markdown.split('\n');
  const tables: ParsedTable[] = [];
  let currentHeaders: string[] = [];
  let currentRowValues: string[][] = [];
  let inTable = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('|') && line.endsWith('|')) {
      const cells = line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());

      // Check if separator line e.g. |---|---|
      if (cells.every((c) => /^[:?-]+$/.test(c))) {
        inTable = true;
        continue;
      }

      if (!inTable) {
        currentHeaders = cells;
      } else {
        currentRowValues.push(cells);
      }
    } else {
      if (inTable && currentHeaders.length > 0) {
        tables.push({ headers: currentHeaders, rows: currentRowValues });
        currentHeaders = [];
        currentRowValues = [];
      }
      inTable = false;
    }
  }

  if (inTable && currentHeaders.length > 0) {
    tables.push({ headers: currentHeaders, rows: currentRowValues });
  }

  return tables;
}

export async function exportTableToGoogleSheets(
  title: string,
  headers: string[],
  rows: string[][]
): Promise<{ spreadsheetUrl: string; spreadsheetId: string }> {
  let token = cachedAccessToken;
  if (!token) {
    token = await signInForSheets();
  }

  // 1. Create spreadsheet
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: title || 'Gemini Table Export',
      },
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    if (errText.includes('invalid') || errText.includes('token') || createRes.status === 401) {
      token = await signInForSheets();
      return exportTableToGoogleSheets(title, headers, rows);
    }
    throw new Error(`Failed to create Google Sheet: ${errText}`);
  }

  const sheetData = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
  };

  const spreadsheetId = sheetData.spreadsheetId;
  const spreadsheetUrl =
    sheetData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // 2. Append values
  const values = [headers, ...rows];
  const appendRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A1:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values,
      }),
    }
  );

  if (!appendRes.ok) {
    const errText = await appendRes.text();
    throw new Error(`Failed to write data to Google Sheet: ${errText}`);
  }

  return { spreadsheetUrl, spreadsheetId };
}
