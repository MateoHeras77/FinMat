"use client";

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/lib/constants";

interface MonthlyData {
  month: string;
  income: number;
  spending: number;
}

interface MonthlySummaryProps {
  data: MonthlyData[];
}

export function MonthlySummary({ data }: MonthlySummaryProps) {
  if (data.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle>Monthly Income vs Spending</CardTitle></CardHeader>
        <CardContent className="text-center text-muted-foreground py-8">
          No transaction data yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader><CardTitle>Monthly Income vs Spending</CardTitle></CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={data} margin={{ bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" angle={-45} textAnchor="end" interval="preserveStartEnd" height={60} />
            <YAxis />
            <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
            <Legend />
            <Bar dataKey="income" fill={CHART_COLORS.income} name="Income" />
            <Bar dataKey="spending" fill={CHART_COLORS.spending} name="Spending" />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
