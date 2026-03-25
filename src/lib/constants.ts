export const CATEGORY_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4",
  "#3b82f6", "#8b5cf6", "#ec4899", "#6b7280", "#14b8a6",
] as const;

/** Pick the next unused color from the palette, cycling if all are taken */
export function pickNextColor(usedColors: (string | null)[]): string {
  const used = new Set(usedColors.filter(Boolean));
  for (const c of CATEGORY_COLORS) {
    if (!used.has(c)) return c;
  }
  // All taken — cycle based on count
  return CATEGORY_COLORS[usedColors.length % CATEGORY_COLORS.length];
}

export const CHART_COLORS = {
  income: "#22c55e",
  spending: "#ef4444",
  uncategorized: "#6b7280",
  accounts: ["#3b82f6", "#8b5cf6", "#06b6d4", "#f97316", "#ec4899"],
} as const;
