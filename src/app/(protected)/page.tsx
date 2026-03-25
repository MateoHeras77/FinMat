"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  Account,
  SpendingByCategory as SpendingByCategoryType,
  MonthlySummary as MonthlySummaryType,
  TopMerchant,
  Transaction,
} from "@/lib/types";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { SpendingByCategory } from "@/components/dashboard/spending-by-category";
import { MonthlySummary } from "@/components/dashboard/monthly-summary";
import { BalanceOverTime } from "@/components/dashboard/balance-over-time";
import { TopMerchants } from "@/components/dashboard/top-merchants";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { CHART_COLORS } from "@/lib/constants";

export default function DashboardPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  // RPC data
  const [categoryData, setCategoryData] = useState<SpendingByCategoryType[]>([]);
  const [monthlyData, setMonthlyData] = useState<MonthlySummaryType[]>([]);
  const [merchantData, setMerchantData] = useState<TopMerchant[]>([]);

  // Balance chart still needs raw transactions (no RPC for this)
  const [balanceTransactions, setBalanceTransactions] = useState<Transaction[]>([]);

  const [hasData, setHasData] = useState(true);
  const supabase = createClient();

  // Load accounts + user ID once
  useEffect(() => {
    let ignore = false;
    Promise.all([
      supabase.from("finmat_accounts").select("*").order("name"),
      supabase.auth.getUser(),
    ]).then(([accRes, userRes]) => {
      if (ignore) return;
      if (accRes.data) setAccounts(accRes.data);
      if (userRes.data.user) setUserId(userRes.data.user.id);
    });
    return () => { ignore = true; };
  }, [supabase]);

  // Fetch dashboard data via RPCs when filters or userId change
  useEffect(() => {
    if (!userId) return;
    let ignore = false;

    const accountId = selectedAccount !== "all" ? selectedAccount : null;

    Promise.all([
      supabase.rpc("finmat_spending_by_category", {
        p_user_id: userId,
        p_date_from: dateFrom || null,
        p_date_to: dateTo || null,
        p_account_id: accountId,
      }),
      supabase.rpc("finmat_monthly_summary", {
        p_user_id: userId,
        p_date_from: dateFrom || null,
        p_date_to: dateTo || null,
        p_account_id: accountId,
      }),
      supabase.rpc("finmat_top_merchants", {
        p_user_id: userId,
        p_date_from: dateFrom || null,
        p_date_to: dateTo || null,
        p_account_id: accountId,
        p_limit: 10,
      }),
      // Balance over time: still needs raw transactions with balance
      (() => {
        let q = supabase
          .from("finmat_transactions")
          .select("date, account_id, balance")
          .not("balance", "is", null)
          .order("date", { ascending: true });
        if (accountId) q = q.eq("account_id", accountId);
        if (dateFrom) q = q.gte("date", dateFrom);
        if (dateTo) q = q.lte("date", dateTo);
        return q;
      })(),
    ]).then(([catRes, monthRes, merchantRes, balanceRes]) => {
      if (ignore) return;
      if (catRes.data) setCategoryData(catRes.data);
      if (monthRes.data) setMonthlyData(monthRes.data);
      if (merchantRes.data) setMerchantData(merchantRes.data);
      if (balanceRes.data) setBalanceTransactions(balanceRes.data as Transaction[]);

      const totalTx = (monthRes.data ?? []).reduce(
        (sum: number, m: MonthlySummaryType) => sum + m.transaction_count, 0
      );
      setHasData(totalTx > 0 || (balanceRes.data ?? []).length > 0);
      setLoading(false);
    });

    return () => { ignore = true; };
  }, [supabase, userId, selectedAccount, dateFrom, dateTo]);

  function clearFilters() {
    setSelectedAccount("all");
    setDateFrom("");
    setDateTo("");
  }

  const hasActiveFilters =
    selectedAccount !== "all" || dateFrom !== "" || dateTo !== "";

  // Map RPC data to chart component props
  const chartCategoryData = categoryData.map((c) => ({
    name: c.category_name ?? "Uncategorized",
    value: Math.abs(Number(c.total_amount)),
    color: c.category_color ?? CHART_COLORS.uncategorized,
  }));

  const chartMonthlyData = monthlyData.map((m) => ({
    month: m.month,
    income: Number(m.total_income),
    spending: Math.abs(Number(m.total_expenses)),
  }));

  const chartMerchantData = merchantData.map((m) => ({
    name: m.description,
    total: Math.abs(Number(m.total_amount)),
  }));

  // Build balance chart data from raw transactions
  const balanceChartData = (() => {
    const accountMap = new Map<string, string>();
    accounts.forEach((a) => accountMap.set(a.id, a.name));

    const dateMap = new Map<string, Record<string, number>>();
    balanceTransactions.forEach((tx) => {
      if (tx.balance == null) return;
      const accName = accountMap.get(tx.account_id) ?? "Unknown";
      const existing = dateMap.get(tx.date) ?? {};
      existing[accName] = Number(tx.balance);
      dateMap.set(tx.date, existing);
    });

    return Array.from(dateMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, values]) => ({ date, ...values }));
  })();

  const accountNames = [
    ...new Set(
      balanceTransactions
        .map((t) => accounts.find((a) => a.id === t.account_id)?.name)
        .filter(Boolean)
    ),
  ] as string[];

  // Summary totals from monthly data
  const totalIncome = monthlyData.reduce((s, m) => s + Number(m.total_income), 0);
  const totalSpending = monthlyData.reduce((s, m) => s + Math.abs(Number(m.total_expenses)), 0);

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-gray-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-80 bg-gray-200 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!hasData) {
    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Dashboard</h1>
        <p className="text-muted-foreground">
          Upload your first CSV to start seeing your financial data here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3">
          <div className="col-span-2">
            <Label className="text-xs">Account</Label>
            <Select value={selectedAccount} onValueChange={(v) => setSelectedAccount(v ?? "all")}>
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
                  <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">From</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full sm:w-36" />
          </div>
          <div>
            <Label className="text-xs">To</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full sm:w-36" />
          </div>
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="col-span-2 sm:col-span-1">
              Clear Filters
            </Button>
          )}
        </div>
      </div>

      <SummaryCards
        totalIncome={totalIncome}
        totalSpending={totalSpending}
        net={totalIncome - totalSpending}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SpendingByCategory data={chartCategoryData} />
        <MonthlySummary data={chartMonthlyData} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BalanceOverTime data={balanceChartData} accountNames={accountNames} />
        <TopMerchants data={chartMerchantData} />
      </div>
    </div>
  );
}
