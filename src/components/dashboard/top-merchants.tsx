"use client";

import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/lib/constants";

interface MerchantData {
  name: string;
  total: number;
}

interface TopMerchantsProps {
  data: MerchantData[];
}

export function TopMerchants({ data }: TopMerchantsProps) {
  if (data.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle>Top Spending</CardTitle></CardHeader>
        <CardContent className="text-center text-muted-foreground py-8">
          No spending data yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader><CardTitle>Top Spending</CardTitle></CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={Math.max(200, data.length * 35)}>
          <BarChart data={data} layout="vertical" margin={{ left: 100 }}>
            <XAxis type="number" />
            <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 12 }} />
            <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
            <Bar dataKey="total" fill={CHART_COLORS.spending} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
