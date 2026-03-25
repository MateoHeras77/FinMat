"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import type { MonthlySummary } from "@/lib/types";
import { formatAmount } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, TrendingDown, PiggyBank, ArrowUpDown } from "lucide-react";

interface ChartPoint {
  month: string;
  income: number;
  spending: number;
  net: number;
  savingsRate: number;
}

function buildChartData(data: MonthlySummary[]): ChartPoint[] {
  return data.map((m) => {
    const income = Number(m.total_income);
    const spending = Math.abs(Number(m.total_expenses));
    const net = income - spending;
    const savingsRate = income > 0 ? ((income - spending) / income) * 100 : 0;
    return {
      month: m.month,
      income,
      spending,
      net,
      savingsRate: Math.round(savingsRate),
    };
  });
}

export default function TrendsPage() {
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [data, setData] = useState<ChartPoint[]>([]);
  const [loading, setLoading] = useState(true);

  const dateFrom = searchParams.get("from") || null;
  const dateTo = searchParams.get("to") || null;
  const accountId = searchParams.get("account") || null;

  useEffect(() => {
    let ignore = false;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (ignore || !user) return;

      supabase
        .rpc("finmat_monthly_summary", {
          p_user_id: user.id,
          p_date_from: dateFrom,
          p_date_to: dateTo,
          p_account_id: accountId,
        })
        .then(({ data: rpcData }) => {
          if (ignore) return;
          setData(buildChartData(rpcData ?? []));
          setLoading(false);
        });
    });

    return () => {
      ignore = true;
    };
  }, [supabase, dateFrom, dateTo, accountId]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-gray-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-80 bg-gray-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <p className="text-muted-foreground">
        No transaction data found for the selected period.
      </p>
    );
  }

  // Summary calculations
  const totalIncome = data.reduce((s, d) => s + d.income, 0);
  const totalSpending = data.reduce((s, d) => s + d.spending, 0);
  const totalNet = totalIncome - totalSpending;
  const avgSavingsRate =
    totalIncome > 0
      ? Math.round(((totalIncome - totalSpending) / totalIncome) * 100)
      : 0;

  // Month-over-month change (last two months)
  const lastMonth = data[data.length - 1];
  const prevMonth = data.length >= 2 ? data[data.length - 2] : null;
  const momPct =
    prevMonth && prevMonth.spending > 0
      ? Math.round(((lastMonth.spending - prevMonth.spending) / prevMonth.spending) * 100)
      : null;

  const summaryCards = [
    {
      title: "Total Income",
      value: `$${formatAmount(totalIncome)}`,
      icon: TrendingUp,
      color: "text-green-600",
    },
    {
      title: "Total Spending",
      value: `$${formatAmount(totalSpending)}`,
      icon: TrendingDown,
      color: "text-red-600",
    },
    {
      title: "Net Savings",
      value: `${totalNet >= 0 ? "$" : "-$"}${formatAmount(Math.abs(totalNet))}`,
      icon: PiggyBank,
      color: totalNet >= 0 ? "text-green-600" : "text-red-600",
    },
    {
      title: "Avg Savings Rate",
      value: `${avgSavingsRate}%`,
      subtitle: momPct !== null
        ? `${momPct > 0 ? "+" : ""}${momPct}% spending MoM`
        : undefined,
      icon: ArrowUpDown,
      color: avgSavingsRate >= 0 ? "text-blue-600" : "text-red-600",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card) => (
          <Card key={card.title}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{card.title}</p>
                  <p className={`text-2xl font-bold ${card.color}`}>
                    {card.value}
                  </p>
                  {card.subtitle && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {card.subtitle}
                    </p>
                  )}
                </div>
                <card.icon className={`h-8 w-8 ${card.color} opacity-40`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Income vs Spending area chart */}
      <Card>
        <CardHeader>
          <CardTitle>Income vs Spending Trend</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={350}>
            <AreaChart data={data} margin={{ bottom: 20 }}>
              <defs>
                <linearGradient id="gradIncome" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS.income} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={CHART_COLORS.income} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradSpending" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS.spending} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={CHART_COLORS.spending} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" angle={-45} textAnchor="end" interval="preserveStartEnd" height={60} />
              <YAxis />
              <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
              <Legend />
              <Area
                type="monotone"
                dataKey="income"
                stroke={CHART_COLORS.income}
                fill="url(#gradIncome)"
                name="Income"
              />
              <Area
                type="monotone"
                dataKey="spending"
                stroke={CHART_COLORS.spending}
                fill="url(#gradSpending)"
                name="Spending"
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Savings rate chart */}
      <Card>
        <CardHeader>
          <CardTitle>Monthly Savings Rate</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={data} margin={{ bottom: 20 }}>
              <defs>
                <linearGradient id="gradSavings" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS.accounts[0]} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={CHART_COLORS.accounts[0]} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" angle={-45} textAnchor="end" interval="preserveStartEnd" height={60} />
              <YAxis unit="%" />
              <Tooltip formatter={(value) => `${Number(value)}%`} />
              <Area
                type="monotone"
                dataKey="savingsRate"
                stroke={CHART_COLORS.accounts[0]}
                fill="url(#gradSavings)"
                name="Savings Rate"
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Month-over-month table */}
      <Card>
        <CardHeader>
          <CardTitle>Month-over-Month</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-2 pr-4 font-medium">Month</th>
                  <th className="py-2 pr-4 font-medium text-right">Income</th>
                  <th className="py-2 pr-4 font-medium text-right">Spending</th>
                  <th className="py-2 pr-4 font-medium text-right">Net</th>
                  <th className="py-2 font-medium text-right">Savings Rate</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row, idx) => {
                  const prev = idx > 0 ? data[idx - 1] : null;
                  const spendDiff = prev ? row.spending - prev.spending : null;
                  return (
                    <tr key={row.month} className="border-b last:border-0">
                      <td className="py-2 pr-4">{row.month}</td>
                      <td className="py-2 pr-4 text-right text-green-600">
                        ${formatAmount(row.income)}
                      </td>
                      <td className="py-2 pr-4 text-right text-red-600">
                        ${formatAmount(row.spending)}
                        {spendDiff !== null && (
                          <span
                            className={`ml-1 text-xs ${
                              spendDiff > 0 ? "text-red-400" : "text-green-400"
                            }`}
                          >
                            ({spendDiff > 0 ? "+" : ""}
                            {spendDiff.toFixed(0)})
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2 pr-4 text-right ${
                          row.net >= 0 ? "text-green-600" : "text-red-600"
                        }`}
                      >
                        {row.net >= 0 ? "$" : "-$"}
                        {formatAmount(Math.abs(row.net))}
                      </td>
                      <td className="py-2 text-right">{row.savingsRate}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
