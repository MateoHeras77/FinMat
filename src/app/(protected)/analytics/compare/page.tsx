"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import type { PeriodComparison } from "@/lib/types";
import { formatAmount } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PERIOD1_COLOR = CHART_COLORS.accounts[0]; // blue
const PERIOD2_COLOR = CHART_COLORS.accounts[1]; // purple

type PresetKey = "month" | "quarter" | "custom";

interface Preset {
  label: string;
  key: PresetKey;
}

const presets: Preset[] = [
  { label: "Month vs Previous", key: "month" },
  { label: "Quarter vs Previous", key: "quarter" },
  { label: "Custom Ranges", key: "custom" },
];

function getMonthRange(monthsAgo: number): { from: string; to: string } {
  const d = new Date();
  d.setMonth(d.getMonth() - monthsAgo);
  const year = d.getFullYear();
  const month = d.getMonth();
  const from = new Date(year, month, 1).toISOString().slice(0, 10);
  const to = new Date(year, month + 1, 0).toISOString().slice(0, 10);
  return { from, to };
}

function getQuarterRange(quartersAgo: number): { from: string; to: string } {
  const d = new Date();
  const adjustedYear = d.getFullYear() + Math.floor((d.getMonth() - quartersAgo * 3) / 12);
  const adjustedMonth = ((d.getMonth() - quartersAgo * 3) % 12 + 12) % 12;
  const qStart = Math.floor(adjustedMonth / 3) * 3;
  const from = new Date(adjustedYear, qStart, 1).toISOString().slice(0, 10);
  const to = new Date(adjustedYear, qStart + 3, 0).toISOString().slice(0, 10);
  return { from, to };
}

function computePresetRanges(key: PresetKey): {
  p1From: string;
  p1To: string;
  p2From: string;
  p2To: string;
} {
  if (key === "month") {
    const p1 = getMonthRange(1);
    const p2 = getMonthRange(0);
    return { p1From: p1.from, p1To: p1.to, p2From: p2.from, p2To: p2.to };
  }
  if (key === "quarter") {
    const p1 = getQuarterRange(1);
    const p2 = getQuarterRange(0);
    return { p1From: p1.from, p1To: p1.to, p2From: p2.from, p2To: p2.to };
  }
  return { p1From: "", p1To: "", p2From: "", p2To: "" };
}

export default function PeriodComparisonPage() {
  const searchParams = useSearchParams();
  const supabase = createClient();

  const accountId = searchParams.get("account") || null;

  const initialRanges = computePresetRanges("month");
  const [activePreset, setActivePreset] = useState<PresetKey>("month");
  const [p1From, setP1From] = useState(initialRanges.p1From);
  const [p1To, setP1To] = useState(initialRanges.p1To);
  const [p2From, setP2From] = useState(initialRanges.p2From);
  const [p2To, setP2To] = useState(initialRanges.p2To);
  const [data, setData] = useState<PeriodComparison[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch comparison data
  useEffect(() => {
    if (!p1From || !p1To || !p2From || !p2To) return;
    let ignore = false;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (ignore || !user) return;

      supabase
        .rpc("finmat_period_comparison", {
          p_user_id: user.id,
          p_period1_from: p1From,
          p_period1_to: p1To,
          p_period2_from: p2From,
          p_period2_to: p2To,
          p_account_id: accountId,
        })
        .then(({ data: rpcData }) => {
          if (ignore) return;
          setData((rpcData as PeriodComparison[]) ?? []);
          setLoading(false);
        });
    });

    return () => {
      ignore = true;
    };
  }, [supabase, p1From, p1To, p2From, p2To, accountId]);

  function handlePreset(key: PresetKey) {
    setActivePreset(key);
    if (key !== "custom") {
      const ranges = computePresetRanges(key);
      setP1From(ranges.p1From);
      setP1To(ranges.p1To);
      setP2From(ranges.p2From);
      setP2To(ranges.p2To);
    }
  }

  const chartData = data.map((d) => ({
    name: d.category_name ?? "Uncategorized",
    period1: Math.abs(Number(d.period1_total)),
    period2: Math.abs(Number(d.period2_total)),
    diff: Number(d.diff_amount),
    diffPct: d.diff_pct != null ? Number(d.diff_pct) : null,
    color: d.category_color ?? CHART_COLORS.uncategorized,
  }));

  const totalP1 = chartData.reduce((s, d) => s + d.period1, 0);
  const totalP2 = chartData.reduce((s, d) => s + d.period2, 0);
  const totalDiff = totalP2 - totalP1;
  const totalDiffPct = totalP1 > 0 ? ((totalDiff / totalP1) * 100).toFixed(1) : null;

  return (
    <div className="space-y-6">
      {/* Period selection controls */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-end gap-2 sm:gap-4">
            <div className="col-span-2">
              <Label className="text-xs">Compare</Label>
              <div className="flex gap-1 flex-wrap">
                {presets.map((p) => (
                  <Button
                    key={p.key}
                    variant={activePreset === p.key ? "default" : "outline"}
                    size="sm"
                    onClick={() => handlePreset(p.key)}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>

            {activePreset === "custom" && (
              <>
                <div>
                  <Label className="text-xs">Period 1 From</Label>
                  <Input
                    type="date"
                    value={p1From}
                    onChange={(e) => setP1From(e.target.value)}
                    className="w-full sm:w-36"
                  />
                </div>
                <div>
                  <Label className="text-xs">Period 1 To</Label>
                  <Input
                    type="date"
                    value={p1To}
                    onChange={(e) => setP1To(e.target.value)}
                    className="w-full sm:w-36"
                  />
                </div>
                <div>
                  <Label className="text-xs">Period 2 From</Label>
                  <Input
                    type="date"
                    value={p2From}
                    onChange={(e) => setP2From(e.target.value)}
                    className="w-full sm:w-36"
                  />
                </div>
                <div>
                  <Label className="text-xs">Period 2 To</Label>
                  <Input
                    type="date"
                    value={p2To}
                    onChange={(e) => setP2To(e.target.value)}
                    className="w-full sm:w-36"
                  />
                </div>
              </>
            )}
          </div>

          {p1From && p1To && p2From && p2To && (
            <p className="text-xs text-muted-foreground mt-2">
              Period 1: {p1From} → {p1To} &nbsp;|&nbsp; Period 2: {p2From} → {p2To}
            </p>
          )}
        </CardContent>
      </Card>

      {loading ? (
        <div className="space-y-6">
          <div className="h-80 bg-gray-200 rounded-lg animate-pulse" />
          <div className="h-64 bg-gray-200 rounded-lg animate-pulse" />
        </div>
      ) : data.length === 0 ? (
        <p className="text-muted-foreground">
          No spending data found for the selected periods.
        </p>
      ) : (
        <>
          {/* Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">Period 1 Total</p>
                <p className="text-2xl font-bold">${formatAmount(totalP1)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">Period 2 Total</p>
                <p className="text-2xl font-bold">${formatAmount(totalP2)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">Change</p>
                <p
                  className={`text-2xl font-bold ${
                    totalDiff > 0 ? "text-red-600" : "text-green-600"
                  }`}
                >
                  {totalDiff > 0 ? "+" : ""}${formatAmount(Math.abs(totalDiff))}
                  {totalDiffPct && (
                    <span className="text-base ml-1">({totalDiffPct}%)</span>
                  )}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Side-by-side bar chart */}
          <Card>
            <CardHeader>
              <CardTitle>Category Comparison</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <BarChart data={chartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" width={80} />
                  <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
                  <Legend />
                  <Bar dataKey="period1" fill={PERIOD1_COLOR} name="Period 1" />
                  <Bar dataKey="period2" fill={PERIOD2_COLOR} name="Period 2" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Diff table */}
          <Card>
            <CardHeader>
              <CardTitle>Biggest Changes</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="py-2 pr-4 font-medium">Category</th>
                      <th className="py-2 pr-4 font-medium text-right">P1</th>
                      <th className="py-2 pr-4 font-medium text-right">P2</th>
                      <th className="py-2 pr-4 font-medium text-right">Change</th>
                      <th className="py-2 font-medium text-right hidden sm:table-cell">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData
                      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
                      .map((row) => {
                        const absDiff = Math.abs(Number(row.diff));
                        // More spending (more negative) = diff < 0 = increased spending = red
                        const isIncrease = row.diff < 0;
                        return (
                          <tr key={row.name} className="border-b last:border-0">
                            <td className="py-2 pr-4 flex items-center gap-2">
                              <span
                                className="inline-block w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: row.color }}
                              />
                              {row.name}
                            </td>
                            <td className="py-2 pr-4 text-right">
                              ${formatAmount(row.period1)}
                            </td>
                            <td className="py-2 pr-4 text-right">
                              ${formatAmount(row.period2)}
                            </td>
                            <td
                              className={`py-2 pr-4 text-right ${
                                isIncrease ? "text-red-600" : "text-green-600"
                              }`}
                            >
                              {isIncrease ? "+" : "-"}${formatAmount(absDiff)}
                            </td>
                            <td
                              className={`py-2 text-right hidden sm:table-cell ${
                                isIncrease ? "text-red-600" : "text-green-600"
                              }`}
                            >
                              {row.diffPct != null
                                ? `${row.diffPct > 0 ? "+" : ""}${row.diffPct.toFixed(1)}%`
                                : "—"}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
