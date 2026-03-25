import Papa from "papaparse";
import type { ParsedRow } from "./types";

export interface ParseResult {
  rows: ParsedRow[];
  warnings: string[];
}

const DATE_MM_DD_YYYY = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const DATE_YYYY_MM_DD = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DESC_LENGTH = 1000;

/**
 * Parse a TD Bank CSV file.
 * Format: no headers, 5 columns: date, description, withdrawal, deposit, balance
 * All values are quoted strings. Empty fields are just empty between commas.
 */
export function parseTDBankCSV(csvText: string): ParseResult {
  const result = Papa.parse<string[]>(csvText, {
    header: false,
    skipEmptyLines: true,
  });

  const rows: ParsedRow[] = [];
  const warnings: string[] = [];

  // Surface PapaParse errors
  if (result.errors.length > 0) {
    for (const err of result.errors) {
      warnings.push(`Row ${(err.row ?? 0) + 1}: ${err.message}`);
    }
  }

  for (let idx = 0; idx < result.data.length; idx++) {
    const row = result.data[idx];
    const rowNum = idx + 1;

    if (row.length < 5) {
      warnings.push(`Row ${rowNum}: expected 5 columns, got ${row.length} — skipped`);
      continue;
    }

    const [dateStr, description, withdrawal, deposit, balanceStr] = row;

    // Skip rows with no date (malformed)
    if (!dateStr || !dateStr.trim()) continue;

    const rawDate = dateStr.trim();

    // Validate and normalize date to YYYY-MM-DD
    let normalizedDate: string;
    const mmddMatch = rawDate.match(DATE_MM_DD_YYYY);
    if (mmddMatch) {
      const [, mm, dd, yyyy] = mmddMatch;
      normalizedDate = `${yyyy}-${mm}-${dd}`;
    } else if (DATE_YYYY_MM_DD.test(rawDate)) {
      normalizedDate = rawDate;
    } else {
      warnings.push(`Row ${rowNum}: invalid date format "${rawDate}" — expected MM/DD/YYYY or YYYY-MM-DD`);
      continue;
    }

    let trimmedDesc = description?.trim() ?? "";
    if (!trimmedDesc) continue;

    // Truncate overly long descriptions
    if (trimmedDesc.length > MAX_DESC_LENGTH) {
      warnings.push(`Row ${rowNum}: description truncated from ${trimmedDesc.length} to ${MAX_DESC_LENGTH} chars`);
      trimmedDesc = trimmedDesc.slice(0, MAX_DESC_LENGTH);
    }

    // Compute signed amount: negative for withdrawals, positive for deposits
    let amount = 0;
    if (withdrawal && withdrawal.trim()) {
      amount = -Math.abs(parseFloat(withdrawal.trim()));
    } else if (deposit && deposit.trim()) {
      amount = Math.abs(parseFloat(deposit.trim()));
    } else {
      continue; // No amount — skip malformed row
    }

    if (isNaN(amount)) continue;

    const balance = parseFloat(balanceStr?.trim() ?? "0");
    if (isNaN(balance)) continue;

    rows.push({
      date: normalizedDate,
      description: trimmedDesc,
      amount: parseFloat(amount.toFixed(2)),
      balance: parseFloat(balance.toFixed(2)),
    });
  }

  return { rows, warnings };
}
