"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Treemap,
  ResponsiveContainer,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import type { CategoryTrend, CategoryStats } from "@/lib/types";
import { formatAmount } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface TreemapItem {
  name: string;
  size: number;
  color: string;
  [key: string]: string | number;
}

interface TrendLine {
  id: string | null;
  name: string;
  color: string;
}

function buildTreemapData(stats: CategoryStats[]): TreemapItem[] {
  return stats.map((s) => ({
    name: s.category_name ?? "Uncategorized",
    size: Math.abs(Number(s.total_amount)),
    color: s.category_color ?? CHART_COLORS.uncategorized,
  }));
}

function buildTrendData(
  trends: CategoryTrend[]
): { months: string[]; lines: TrendLine[]; data: Record<string, number | string>[] } {
  const monthSet = new Set<string>();
  const lineMap = new Map<string, TrendLine>();

  for (const t of trends) {
    monthSet.add(t.month);
    const key = t.category_id ?? "__uncategorized";
    if (!lineMap.has(key)) {
      lineMap.set(key, {
        id: t.category_id,
        name: t.category_name ?? "Uncategorized",
        color: t.category_color ?? CHART_COLORS.uncategorized,
      });
    }
  }

  const months = Array.from(monthSet).sort();
  const lines = Array.from(lineMap.values());

  const data = months.map((month) => {
    const point: Record<string, number | string> = { month };
    for (const t of trends) {
      if (t.month === month) {
        const key = t.category_name ?? "Uncategorized";
        point[key] = Math.abs(Number(t.total_amount));
      }
    }
    return point;
  });

  return { months, lines, data };
}

// Custom treemap content renderer
function TreemapContent(props: {
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
  color: string;
}) {
  const { x, y, width, height, name, color } = props;
  if (width < 30 || height < 20) return null;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={color} stroke="#fff" strokeWidth={2} />
      {width > 60 && height > 30 && (
        <text
          x={x + width / 2}
          y={y + height / 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fill="#fff"
          fontSize={Math.min(12, width / 8)}
          fontWeight="500"
        >
          {name.length > width / 8 ? name.slice(0, Math.floor(width / 8)) + "…" : name}
        </text>
      )}
    </g>
  );
}

export default function CategoryBreakdownPage() {
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [stats, setStats] = useState<CategoryStats[]>([]);
  const [trends, setTrends] = useState<CategoryTrend[]>([]);
  const [loading, setLoading] = useState(true);

  const dateFrom = searchParams.get("from") || null;
  const dateTo = searchParams.get("to") || null;
  const accountId = searchParams.get("account") || null;

  useEffect(() => {
    let ignore = false;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (ignore || !user) return;

      const params = {
        p_user_id: user.id,
        p_date_from: dateFrom,
        p_date_to: dateTo,
        p_account_id: accountId,
      };

      Promise.all([
        supabase.rpc("finmat_category_stats", params),
        supabase.rpc("finmat_category_trends", params),
      ]).then(([statsRes, trendsRes]) => {
        if (ignore) return;
        setStats((statsRes.data as CategoryStats[]) ?? []);
        setTrends((trendsRes.data as CategoryTrend[]) ?? []);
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
        <div className="h-64 bg-gray-200 rounded-lg animate-pulse" />
        <div className="h-80 bg-gray-200 rounded-lg animate-pulse" />
        <div className="h-64 bg-gray-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (stats.length === 0) {
    return (
      <p className="text-muted-foreground">
        No categorized spending data found for the selected period.
      </p>
    );
  }

  const treemapData = buildTreemapData(stats);
  const { lines, data: trendData } = buildTrendData(trends);
  const grandTotal = stats.reduce((s, c) => s + Math.abs(Number(c.total_amount)), 0);

  return (
    <div className="space-y-6">
      {/* Treemap */}
      <Card>
        <CardHeader>
          <CardTitle>Spending by Category</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <Treemap
              data={treemapData}
              dataKey="size"
              stroke="#fff"
              content={<TreemapContent x={0} y={0} width={0} height={0} name="" color="" />}
            >
              <Tooltip
                formatter={(value) => `$${Number(value).toFixed(2)}`}
              />
            </Treemap>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Category trend lines */}
      <Card>
        <CardHeader>
          <CardTitle>Category Trends Over Time</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={350}>
            <LineChart data={trendData} margin={{ bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" angle={-45} textAnchor="end" interval="preserveStartEnd" height={60} />
              <YAxis />
              <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
              <Legend />
              {lines.map((line, idx) => (
                <Line
                  key={line.name}
                  type="monotone"
                  dataKey={line.name}
                  stroke={line.color || CHART_COLORS.accounts[idx % CHART_COLORS.accounts.length]}
                  strokeWidth={2}
                  dot={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Category stats table */}
      <Card>
        <CardHeader>
          <CardTitle>Category Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 font-medium text-right">Total</th>
                  <th className="py-2 pr-4 font-medium text-right hidden sm:table-cell">% of Total</th>
                  <th className="py-2 pr-4 font-medium text-right hidden sm:table-cell">Avg / Month</th>
                  <th className="py-2 font-medium text-right">Txns</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((cat) => {
                  const total = Math.abs(Number(cat.total_amount));
                  const pct = grandTotal > 0 ? ((total / grandTotal) * 100).toFixed(1) : "0";
                  const avg = Math.abs(Number(cat.avg_amount));
                  return (
                    <tr key={cat.category_id ?? "uncategorized"} className="border-b last:border-0">
                      <td className="py-2 pr-4 flex items-center gap-2">
                        <span
                          className="inline-block w-3 h-3 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              cat.category_color ?? CHART_COLORS.uncategorized,
                          }}
                        />
                        {cat.category_name ?? "Uncategorized"}
                      </td>
                      <td className="py-2 pr-4 text-right">${formatAmount(total)}</td>
                      <td className="py-2 pr-4 text-right hidden sm:table-cell">{pct}%</td>
                      <td className="py-2 pr-4 text-right hidden sm:table-cell">${formatAmount(avg)}</td>
                      <td className="py-2 text-right">{cat.transaction_count}</td>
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
