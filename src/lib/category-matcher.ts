import type { CategoryRule, ParsedRow } from "./types";

/**
 * Apply category rules to parsed rows using prefix matching.
 * Rules with higher priority are matched first.
 */
export function applyCategoryRules(
  rows: ParsedRow[],
  rules: CategoryRule[]
): ParsedRow[] {
  // Sort rules by priority descending (highest first)
  const sortedRules = [...rules].sort((a, b) => b.priority - a.priority);

  return rows.map((row) => {
    // Find the first matching rule (highest priority)
    const matchedRule = sortedRules.find((rule) =>
      row.description.toUpperCase().startsWith(rule.pattern.toUpperCase())
    );

    if (matchedRule) {
      return {
        ...row,
        suggestedCategoryId: matchedRule.category_id,
        categoryId: matchedRule.category_id,
      };
    }

    return row;
  });
}

/**
 * Trim a raw prefix to a meaningful word boundary (/ or space).
 * Returns null if the result is too short (< 3 chars).
 */
function trimToBoundary(prefix: string): string | null {
  const lastSlash = prefix.lastIndexOf("/");
  const lastSpace = prefix.lastIndexOf(" ");
  const boundary = Math.max(lastSlash, lastSpace);

  if (boundary > 0 && boundary < prefix.length) {
    return prefix.slice(0, boundary + 1);
  }

  return prefix.length >= 3 ? prefix : null;
}

/**
 * Extract a common prefix from a set of descriptions.
 * Used to create new category rules when user bulk-assigns a category.
 * e.g., ["PRES/R76WQXXRNV _T", "PRES/R79QFHQ7JQ _T"] => "PRES/"
 *
 * Uses case-insensitive comparison (consistent with applyCategoryRules matching).
 * Returns the prefix in the casing of the first description.
 */
export function extractCommonPrefix(descriptions: string[]): string | null {
  if (descriptions.length <= 1) return null;

  let prefix = descriptions[0];
  for (let i = 1; i < descriptions.length; i++) {
    while (
      !descriptions[i].toUpperCase().startsWith(prefix.toUpperCase()) &&
      prefix.length > 0
    ) {
      prefix = prefix.slice(0, -1);
    }
    if (prefix.length === 0) return null;
  }

  return trimToBoundary(prefix);
}

/**
 * Extract a meaningful prefix from a single description.
 * Used when a user manually re-categorizes a transaction to save a rule
 * for future auto-categorization.
 * e.g., "PRES/R76WQXXRNV _T" => "PRES/"
 */
export function extractSinglePrefix(description: string): string | null {
  const trimmed = description.trim();
  if (!trimmed) return null;

  return trimToBoundary(trimmed);
}
