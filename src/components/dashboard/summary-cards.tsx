"use client";

import { Card, CardContent } from "@/components/ui/card";
import { formatAmount } from "@/lib/utils";

interface SummaryCardsProps {
  totalIncome: number;
  totalSpending: number;
  net: number;
}

export function SummaryCards({ totalIncome, totalSpending, net }: SummaryCardsProps) {

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <Card>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">Total Income</p>
          <p className="text-2xl font-bold text-green-600">{formatAmount(totalIncome)}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">Total Spending</p>
          <p className="text-2xl font-bold text-red-600">{formatAmount(totalSpending)}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">Net</p>
          <p className={`text-2xl font-bold ${net >= 0 ? "text-green-600" : "text-red-600"}`}>
            {net >= 0 ? "+" : ""}{formatAmount(net)}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
