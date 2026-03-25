"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Account } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const tabs = [
  { href: "/analytics", label: "Trends" },
  { href: "/analytics/categories", label: "Categories" },
  { href: "/analytics/compare", label: "Compare" },
];

const periodPresets = [
  { label: "3M", months: 3 },
  { label: "6M", months: 6 },
  { label: "1Y", months: 12 },
  { label: "All", months: 0 },
] as const;

function getDateMonthsAgo(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d.toISOString().slice(0, 10);
}

function computeDatesForPeriod(label: string): { from: string; to: string } {
  const preset = periodPresets.find((p) => p.label === label);
  if (!preset || preset.months === 0) return { from: "", to: "" };
  return {
    from: getDateMonthsAgo(preset.months),
    to: new Date().toISOString().slice(0, 10),
  };
}

function initDates(searchParams: URLSearchParams): { from: string; to: string; period: string } {
  const period = searchParams.get("period") ?? "6M";
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if (from || to) return { from: from ?? "", to: to ?? "", period };
  const computed = computeDatesForPeriod(period);
  return { from: computed.from, to: computed.to, period };
}

export default function AnalyticsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const supabase = createClient();

  const init = initDates(searchParams);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccount, setSelectedAccount] = useState(
    searchParams.get("account") ?? "all"
  );
  const [activePeriod, setActivePeriod] = useState(init.period);
  const [dateFrom, setDateFrom] = useState(init.from);
  const [dateTo, setDateTo] = useState(init.to);

  // Load accounts
  useEffect(() => {
    let ignore = false;
    supabase
      .from("finmat_accounts")
      .select("*")
      .order("name")
      .then(({ data }) => {
        if (!ignore && data) setAccounts(data);
      });
    return () => { ignore = true; };
  }, [supabase]);

  function syncURL(overrides: {
    account?: string;
    period?: string;
    from?: string;
    to?: string;
  } = {}) {
    const acc = overrides.account ?? selectedAccount;
    const per = overrides.period ?? activePeriod;
    const f = overrides.from ?? dateFrom;
    const t = overrides.to ?? dateTo;
    const sp = new URLSearchParams();
    if (acc !== "all") sp.set("account", acc);
    if (per) sp.set("period", per);
    if (f) sp.set("from", f);
    if (t) sp.set("to", t);
    const query = sp.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
  }

  function handlePeriodClick(label: string) {
    const dates = computeDatesForPeriod(label);
    setActivePeriod(label);
    setDateFrom(dates.from);
    setDateTo(dates.to);
    syncURL({ period: label, from: dates.from, to: dates.to });
  }

  function handleCustomDate(from: string, to: string) {
    setActivePeriod("custom");
    setDateFrom(from);
    setDateTo(to);
    syncURL({ period: "custom", from, to });
  }

  function handleAccountChange(v: string | null) {
    const acc = v ?? "all";
    setSelectedAccount(acc);
    syncURL({ account: acc });
  }

  // Build query string for tab links
  const tabQuery = new URLSearchParams({
    ...(selectedAccount !== "all" && { account: selectedAccount }),
    ...(activePeriod && { period: activePeriod }),
    ...(dateFrom && { from: dateFrom }),
    ...(dateTo && { to: dateTo }),
  }).toString();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold mb-4">Analytics</h1>

        {/* Tab navigation */}
        <div className="flex gap-1 border-b overflow-x-auto">
          {tabs.map((tab) => (
            <Link
              key={tab.href}
              href={`${tab.href}${tabQuery ? `?${tabQuery}` : ""}`}
              className={cn(
                "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap",
                pathname === tab.href
                  ? "border-gray-900 text-gray-900"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              )}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Shared filters */}
      <div className="grid grid-cols-2 sm:flex sm:items-end gap-2 sm:gap-3 sm:flex-wrap">
        {/* Period presets */}
        <div className="col-span-2">
          <Label className="text-xs">Period</Label>
          <div className="flex gap-1">
            {periodPresets.map((p) => (
              <Button
                key={p.label}
                variant={activePeriod === p.label ? "default" : "outline"}
                size="sm"
                onClick={() => handlePeriodClick(p.label)}
              >
                {p.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Custom date range */}
        <div>
          <Label className="text-xs">From</Label>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => handleCustomDate(e.target.value, dateTo)}
            className="w-full sm:w-36"
          />
        </div>
        <div>
          <Label className="text-xs">To</Label>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => handleCustomDate(dateFrom, e.target.value)}
            className="w-full sm:w-36"
          />
        </div>

        {/* Account filter */}
        <div className="col-span-2">
          <Label className="text-xs">Account</Label>
          <Select
            value={selectedAccount}
            onValueChange={handleAccountChange}
          >
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue>
                {selectedAccount === "all"
                  ? "All Accounts"
                  : accounts.find((a) => a.id === selectedAccount)?.name ?? "Account"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Accounts</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Page content */}
      {children}
    </div>
  );
}
