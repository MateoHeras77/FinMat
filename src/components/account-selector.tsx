"use client";

import type { Account } from "@/lib/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";

interface AccountSelectorProps {
  accounts: Account[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function AccountSelector({
  accounts,
  selectedId,
  onSelect,
}: AccountSelectorProps) {
  return (
    <div className="space-y-2">
      <Label>Which account does this CSV belong to?</Label>
      <Select value={selectedId ?? ""} onValueChange={(v) => { if (v) onSelect(v); }}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select an account..." />
        </SelectTrigger>
        <SelectContent>
          {accounts.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {account.name} ({account.institution} - {account.account_type})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {accounts.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No accounts found. Please create one in the Accounts page first.
        </p>
      )}
    </div>
  );
}
