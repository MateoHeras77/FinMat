# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start dev server (Turbopack)
npm run build        # Production build
npm run lint         # ESLint
npx tsc --noEmit     # Type-check without emitting
```

## Architecture

FinMat is a personal finance dashboard built with **Next.js 16 (App Router)** + **Supabase** + **Tailwind 4** + **shadcn/ui (base-ui style)** + **Recharts**. It lets users upload TD Bank CSV exports, manage gift cards, categorize transactions, and visualize spending with deep analytics.

### Supabase

- **Project ID:** `qzcqwmauraludncymydt`
- All tables are prefixed with `finmat_` (shared Supabase project)
- Tables: `finmat_accounts`, `finmat_categories`, `finmat_transactions`, `finmat_category_rules`, `finmat_gift_cards`
- RLS enabled on all tables — every policy checks `auth.uid() = user_id`
- Migrations: `supabase/migrations/001_initial_schema.sql` through `007_secure_gift_cards.sql`
- RPC functions: `finmat_spending_by_category`, `finmat_monthly_summary`, `finmat_top_merchants`, `finmat_check_duplicate_hashes`, `finmat_category_trends`, `finmat_period_comparison`, `finmat_category_stats`
- Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`

### Auth Flow

1. `src/proxy.ts` → calls `updateSession()` from `src/lib/supabase/middleware.ts` (Next.js 16 uses `proxy.ts` instead of deprecated `middleware.ts`)
2. Unauthenticated users are redirected to `/login` (excludes `/auth/callback`)
3. Three Supabase client factories:
   - `src/lib/supabase/client.ts` — browser client (use in `"use client"` components)
   - `src/lib/supabase/server.ts` — server client (use in Server Components/Route Handlers)
   - `src/lib/supabase/middleware.ts` — middleware client (session refresh)

### Route Structure

- `/login` — email/password auth (public)
- `/auth/callback` — OAuth code exchange
- `/(protected)/` — route group, all require auth, shares sidebar layout + ErrorBoundary
  - `/` — Dashboard (RPC-powered charts + summary cards)
  - `/analytics` — Shared layout with period selector + account filter
    - `/analytics` — Trends Overview (income vs spending, savings rate, MoM comparison)
    - `/analytics/categories` — Category Breakdown (treemap, trend lines, stats table)
    - `/analytics/compare` — Period Comparison (side-by-side, diff table, biggest changes)
  - `/upload` — CSV upload flow
  - `/transactions` — Server-side paginated transaction browser with inline category editing
  - `/gift-cards` — Gift card management (carousel, manual transactions, mini-dashboard)
  - `/accounts` — Account CRUD
  - `/categories` — Category CRUD + auto-categorization rules

### CSV Upload Flow

The entire flow is client-side — the CSV never leaves the browser:

1. **Parse:** `src/lib/csv-parser.ts` uses PapaParse. TD Bank format: no headers, 5 quoted columns (date, description, withdrawal, deposit, balance). Dates normalized to YYYY-MM-DD. Descriptions capped at 1000 chars. PapaParse errors surfaced as warnings.
2. **Dedup:** `src/lib/dedup.ts` generates SHA-256 hash from `accountId|date|description|amount|balance`. Try/catch with djb2a fallback for non-secure contexts. Null balance uses `__NULL__` sentinel.
3. **Auto-categorize:** `src/lib/category-matcher.ts` does case-insensitive prefix matching against `finmat_category_rules` (sorted by priority DESC). `extractSinglePrefix` creates rules from single transactions. `extractCommonPrefix` for bulk assignments (requires 2+ items).
4. **Preview:** `src/components/csv-preview-table.tsx` — multi-select rows, bulk assign categories, pattern-based selection, inline new category creation, "Show uncategorized only" toggle.
5. **Import:** Batch upsert (500 rows) via `finmat_check_duplicate_hashes` RPC (avoids URL length limits). After import, prefixes extracted and saved as new category rules.

### Gift Cards

- Account type `"gift-card"` in `finmat_accounts`, metadata in `finmat_gift_cards` (1:1 link)
- Only last 4 digits of card number stored (`card_last_four`). **No CVV stored** (PCI compliance).
- Manual transaction entry (no CSV) — amounts auto-negated, balance auto-calculated
- Mini-dashboard with spending analytics filtered to gift card accounts only
- Components: `src/components/gift-cards/carousel.tsx`, `add-dialog.tsx`, `dashboard.tsx`

### Key Patterns

- **Amount convention:** negative = withdrawal, positive = deposit. Single `amount` column, never separate withdrawal/deposit.
- **Server-side pagination:** `src/lib/supabase/queries.ts` provides `getTransactions()` with filters and `.range()` pagination.
- **Dashboard powered by RPCs:** No client-side aggregation on main dashboard — all charts use Supabase RPC functions.
- **Auto-categorization rules:** Created automatically when users categorize transactions (both in upload preview and transactions page). Uses `extractSinglePrefix` for individual assignments.
- **Category colors:** Auto-assigned from `CATEGORY_COLORS` palette via `pickNextColor()` in `src/lib/constants.ts`. Existing null-color categories backfilled on page load.
- **Chart colors:** Shared `CHART_COLORS` constants in `src/lib/constants.ts`. X-axis labels rotated 45 degrees. Pie chart legend capped at top 5 + "Other".
- **Error handling:** `ErrorBoundary` wraps protected layout. Optimistic updates with rollback on failure.
- **Mobile responsive:** All pages optimized for 375px width. Sidebar collapses to Sheet drawer on mobile. Tables hide low-priority columns. Filter bars use responsive grids.
- **shadcn/ui uses base-ui** (not Radix). Dialog has no `asChild` — use `render` prop or control via state. Select `onValueChange` receives `string | null`.
- **Path alias:** `@/*` maps to `src/*`

### Shared Utilities

- `src/lib/utils.ts` — `cn()` class merger, `formatAmount()` currency formatter, `contrastTextColor()` luminance-based text color
- `src/lib/constants.ts` — `CHART_COLORS`, `CATEGORY_COLORS`, `pickNextColor()`
- `src/components/error-boundary.tsx` — React error boundary with retry
- `src/components/account-selector.tsx` — Reusable account dropdown

## shadcn/ui

Installed components: button, table, input, label, select, checkbox, dropdown-menu, dialog, card, badge, separator, sheet, alert-dialog. Add more with `npx shadcn@latest add <component>`.
