"use client";

import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/lib/constants";

interface BalancePoint {
  date: string;
  [accountName: string]: string | number;
}

interface BalanceOverTimeProps {
  data: BalancePoint[];
  accountNames: string[];
}

export function BalanceOverTime({ data, accountNames }: BalanceOverTimeProps) {
  if (data.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle>Balance Over Time</CardTitle></CardHeader>
        <CardContent className="text-center text-muted-foreground py-8">
          No balance data yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader><CardTitle>Balance Over Time</CardTitle></CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data} margin={{ bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" angle={-45} textAnchor="end" interval="preserveStartEnd" height={60} />
            <YAxis />
            <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
            <Legend />
            {accountNames.map((name, i) => (
              <Line
                key={name}
                type="monotone"
                dataKey={name}
                stroke={CHART_COLORS.accounts[i % CHART_COLORS.accounts.length]}
                dot={false}
                strokeWidth={2}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
