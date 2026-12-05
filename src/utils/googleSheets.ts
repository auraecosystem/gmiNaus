import { clearAccessToken, getAccessToken, googleSignIn } from './googleWorkspaceAuth';
import type { ChatMessage } from '../types/chat';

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

  const parsePipeLine = (raw: string): string[] => {
    const trimmed = raw.trim();
    const parts = trimmed.split('|');
    if (trimmed.startsWith('|')) parts.shift();
    if (trimmed.endsWith('|')) parts.pop();
    return parts.map((c) => c.trim());
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.includes('|') && (line.startsWith('|') || /^[^|]+\|[^|]+/.test(line))) {
      const cells = parsePipeLine(line);
      if (cells.length === 0) continue;

      if (cells.every((c) => /^:?-{1,}:?$/.test(c))) {
        if (currentHeaders.length > 0) {
          inTable = true;
        }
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
      }
      currentHeaders = [];
      currentRowValues = [];
      inTable = false;
    }
  }

  if (inTable && currentHeaders.length > 0) {
    tables.push({ headers: currentHeaders, rows: currentRowValues });
  }

  return tables;
}

async function createAndPopulateSheet(
  title: string,
  values: string[][],
  retried = false
): Promise<{ spreadsheetUrl: string; spreadsheetId: string }> {
  let token = getAccessToken();
  if (!token) {
    const signedIn = await googleSignIn();
    token = signedIn.accessToken;
  }

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: title || 'Gemini Export',
      },
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    if (!retried && (createRes.status === 401 || errText.toLowerCase().includes('invalid'))) {
      clearAccessToken();
      return createAndPopulateSheet(title, values, true);
    }
    throw new Error(`Failed to create Google Sheet: ${errText}`);
  }

  const sheetData = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
  };

  const spreadsheetId = sheetData.spreadsheetId;
  const spreadsheetUrl =
    sheetData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  const appendRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A1:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    }
  );

  if (!appendRes.ok) {
    const errText = await appendRes.text();
    throw new Error(`Failed to write data to Google Sheet: ${errText}`);
  }

  return { spreadsheetUrl, spreadsheetId };
}

export async function exportTableToGoogleSheets(
  title: string,
  headers: string[],
  rows: string[][]
): Promise<{ spreadsheetUrl: string; spreadsheetId: string }> {
  return createAndPopulateSheet(title, [headers, ...rows]);
}

export async function exportChatToGoogleSheets(
  title: string,
  messages: ChatMessage[]
): Promise<{ spreadsheetUrl: string; spreadsheetId: string }> {
  const headers = ['Timestamp', 'Role', 'Message', 'Model', 'Sources'];
  const rows = messages.map((msg) => [
    new Date(msg.createdAt).toISOString(),
    msg.role === 'user' ? 'User' : 'Gemini',
    msg.text || '',
    msg.modelLabel || '',
    msg.sources?.map((s) => `${s.title} (${s.uri})`).join('\n') || '',
  ]);
  return createAndPopulateSheet(title || 'Gemini Chat Export', [headers, ...rows]);
}
