"use client";

import { useMemo } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const OTHER_COLOR = "#d1d5db"; // gray-300

interface CategoryData {
  name: string;
  value: number;
  color: string;
}

interface SpendingByCategoryProps {
  data: CategoryData[];
}

const TOP_N = 5;

export function SpendingByCategory({ data }: SpendingByCategoryProps) {
  // Build chart slices (all individual) and legend entries (top 5 + Other + Uncategorized)
  const { chartData, legendEntries } = useMemo(() => {
    if (data.length === 0) return { chartData: [], legendEntries: [] };

    // Separate uncategorized
    const uncategorized = data.find((d) => d.name === "Uncategorized");
    const categorized = data.filter((d) => d.name !== "Uncategorized");

    // Sort by value descending
    const sorted = [...categorized].sort((a, b) => b.value - a.value);
    const top = sorted.slice(0, TOP_N);
    const rest = sorted.slice(TOP_N);

    // Chart data: all individual slices (top + rest individually + uncategorized)
    const slices: CategoryData[] = [...sorted];
    if (uncategorized) slices.push(uncategorized);

    // Legend entries: top 5 + "Other" (if rest exists) + "Uncategorized" (if exists)
    const legend: CategoryData[] = [...top];
    if (rest.length > 0) {
      const otherTotal = rest.reduce((s, d) => s + d.value, 0);
      legend.push({ name: "Other", value: otherTotal, color: OTHER_COLOR });
    }
    if (uncategorized) {
      legend.push(uncategorized);
    }

    return { chartData: slices, legendEntries: legend };
  }, [data]);

  if (data.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle>Spending by Category</CardTitle></CardHeader>
        <CardContent className="text-center text-muted-foreground py-8">
          No categorized spending data yet.
        </CardContent>
      </Card>
    );
  }

  // Custom legend that only shows top 5 + Other + Uncategorized
  const renderLegend = () => (
    <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs mt-2">
      {legendEntries.map((entry) => (
        <li key={entry.name} className="flex items-center gap-1.5">
          <span
            className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: entry.color }}
          />
          {entry.name}
        </li>
      ))}
    </ul>
  );

  return (
    <Card>
      <CardHeader><CardTitle>Spending by Category</CardTitle></CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={100}
              paddingAngle={2}
              dataKey="value"
              nameKey="name"
            >
              {chartData.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
            <Legend content={renderLegend} />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
