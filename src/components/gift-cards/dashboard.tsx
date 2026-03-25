"use client";

import { useMemo } from "react";
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from "recharts";
import type { Category, Transaction, SpendingByCategory as SpendingByCategoryType, MonthlySummary } from "@/lib/types";
import { formatAmount, contrastTextColor } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CreditCard, Wallet, TrendingDown } from "lucide-react";

const OTHER_COLOR = "#d1d5db";
const TOP_PIE_N = 5;

interface GiftCardDashboardProps {
  totalBalance: number;
  totalSpent: number;
  cardCount: number;
  categoryData: SpendingByCategoryType[];
  monthlyData: MonthlySummary[];
  recentTx: (Transaction & { accountName: string })[];
  categories: Category[];
}

export function GiftCardDashboard({
  totalBalance,
  totalSpent,
  cardCount,
  categoryData,
  monthlyData,
  recentTx,
  categories,
}: GiftCardDashboardProps) {
  function getCategoryName(id: string | null) {
    if (!id) return null;
    return categories.find((c) => c.id === id)?.name ?? null;
  }

  function getCategoryColor(id: string | null) {
    if (!id) return undefined;
    return categories.find((c) => c.id === id)?.color ?? undefined;
  }

  const pieData = useMemo(() => {
    const mapped = categoryData.map((c) => ({
      name: c.category_name ?? "Uncategorized",
      value: Math.abs(Number(c.total_amount)),
      color: c.category_color ?? CHART_COLORS.uncategorized,
    }));
    const uncategorized = mapped.find((d) => d.name === "Uncategorized");
    const categorized = mapped.filter((d) => d.name !== "Uncategorized").sort((a, b) => b.value - a.value);
    const top = categorized.slice(0, TOP_PIE_N);
    const rest = categorized.slice(TOP_PIE_N);
    const slices = [...categorized];
    if (uncategorized) slices.push(uncategorized);
    const legend = [...top];
    if (rest.length > 0) {
      legend.push({ name: "Other", value: rest.reduce((s, d) => s + d.value, 0), color: OTHER_COLOR });
    }
    if (uncategorized) legend.push(uncategorized);
    return { slices, legend };
  }, [categoryData]);

  const barData = monthlyData.map((m) => ({
    month: m.month,
    spending: Math.abs(Number(m.total_expenses)),
  }));

  return (
    <>
      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Balance</p>
                <p className="text-2xl font-bold">${totalBalance.toFixed(2)}</p>
              </div>
              <Wallet className="h-8 w-8 text-blue-600 opacity-40" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Spent</p>
                <p className="text-2xl font-bold text-red-600">${totalSpent.toFixed(2)}</p>
              </div>
              <TrendingDown className="h-8 w-8 text-red-600 opacity-40" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Cards</p>
                <p className="text-2xl font-bold">{cardCount}</p>
              </div>
              <CreditCard className="h-8 w-8 text-purple-600 opacity-40" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Spending by Category</CardTitle></CardHeader>
          <CardContent>
            {pieData.slices.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No spending data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie data={pieData.slices} cx="50%" cy="50%" innerRadius={50} outerRadius={85} paddingAngle={2} dataKey="value" nameKey="name">
                    {pieData.slices.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
                  <Legend content={() => (
                    <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs mt-2">
                      {pieData.legend.map((e) => (
                        <li key={e.name} className="flex items-center gap-1">
                          <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: e.color }} />
                          {e.name}
                        </li>
                      ))}
                    </ul>
                  )} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Monthly Spending</CardTitle></CardHeader>
          <CardContent>
            {barData.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No spending data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={barData} margin={{ bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" angle={-45} textAnchor="end" interval="preserveStartEnd" height={60} />
                  <YAxis />
                  <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
                  <Bar dataKey="spending" fill={CHART_COLORS.spending} name="Spending" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent transactions */}
      <Card>
        <CardHeader><CardTitle>Recent Transactions</CardTitle></CardHeader>
        <CardContent className="p-0">
          {recentTx.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No transactions yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Card</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Category</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentTx.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="text-xs">{tx.accountName}</TableCell>
                      <TableCell className="whitespace-nowrap">{tx.date}</TableCell>
                      <TableCell className="font-mono text-xs max-w-[200px] truncate">{tx.description}</TableCell>
                      <TableCell className={`text-right whitespace-nowrap ${Number(tx.amount) < 0 ? "text-red-600" : "text-green-600"}`}>
                        {formatAmount(tx.amount)}
                      </TableCell>
                      <TableCell>
                        {tx.category_id ? (
                          <Badge variant="secondary" style={{
                            backgroundColor: getCategoryColor(tx.category_id) ?? CHART_COLORS.uncategorized,
                            color: contrastTextColor(getCategoryColor(tx.category_id) ?? CHART_COLORS.uncategorized),
                          }}>
                            {getCategoryName(tx.category_id)}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
