import type { ParsedRow } from "./types";

/**
 * Simple deterministic fallback hash using djb2a algorithm.
 * Used when crypto.subtle is unavailable (e.g. non-secure contexts).
 */
function fallbackHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash) ^ input.charCodeAt(i);
    hash = hash >>> 0; // keep as unsigned 32-bit
  }
  return "fb_" + hash.toString(16).padStart(8, "0");
}

/**
 * Generate a deduplication hash for a transaction.
 * Uses: account_id + date + description + amount + balance
 * The balance acts as a natural disambiguator for same-day identical transactions.
 */
export async function generateDedupHash(
  accountId: string,
  row: ParsedRow
): Promise<string> {
  const normalizedDesc = row.description.replace(/\s+/g, " ").trim();
  const amount = row.amount.toFixed(2);
  const balance = row.balance != null ? row.balance.toFixed(2) : "__NULL__";
  const input = `${accountId}|${row.date}|${normalizedDesc}|${amount}|${balance}`;

  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return fallbackHash(input);
  }
}

/**
 * Generate dedup hashes for an array of parsed rows.
 */
export async function generateDedupHashes(
  accountId: string,
  rows: ParsedRow[]
): Promise<ParsedRow[]> {
  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      dedupHash: await generateDedupHash(accountId, row),
    }))
  );
}
