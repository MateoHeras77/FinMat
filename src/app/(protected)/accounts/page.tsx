"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Account, AccountType } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: "chequing", label: "Chequing" },
  { value: "savings", label: "Savings" },
  { value: "investment", label: "Investment" },
  { value: "rrsp", label: "RRSP" },
  { value: "tfsa", label: "TFSA" },
  { value: "gift-card", label: "Gift Card" },
];

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [open, setOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("chequing");
  const [accountNumber, setAccountNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    let ignore = false;
    supabase
      .from("finmat_accounts")
      .select("*")
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (!ignore && data) setAccounts(data);
        if (!ignore) setPageLoading(false);
      });
    return () => { ignore = true; };
  }, [supabase]);

  async function loadAccounts() {
    const { data } = await supabase
      .from("finmat_accounts")
      .select("*")
      .order("created_at", { ascending: true });
    if (data) setAccounts(data);
  }

  function resetForm() {
    setName("");
    setInstitution("");
    setAccountType("chequing");
    setAccountNumber("");
    setEditingAccount(null);
  }

  function openCreate() {
    resetForm();
    setOpen(true);
  }

  function openEdit(account: Account) {
    setEditingAccount(account);
    setName(account.name);
    setInstitution(account.institution);
    setAccountType(account.account_type);
    setAccountNumber(account.account_number ?? "");
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const payload = {
      name,
      institution,
      account_type: accountType,
      account_number: accountNumber || null,
    };

    if (editingAccount) {
      await supabase
        .from("finmat_accounts")
        .update(payload)
        .eq("id", editingAccount.id);
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase
        .from("finmat_accounts")
        .insert({ ...payload, user_id: user!.id });
    }

    setLoading(false);
    setOpen(false);
    resetForm();
    loadAccounts();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this account? All its transactions will also be deleted.")) return;
    await supabase.from("finmat_accounts").delete().eq("id", id);
    loadAccounts();
  }

  if (pageLoading) {
    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Accounts</h1>
        <div className="h-48 bg-gray-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Accounts</h1>
        <Button onClick={openCreate}>Add Account</Button>
      </div>

      <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm(); }}>
        <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingAccount ? "Edit Account" : "New Account"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Account Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. TD Chequing Main"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="institution">Institution</Label>
                <Input
                  id="institution"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="e.g. TD Bank"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">Account Type</Label>
                <Select value={accountType} onValueChange={(v) => setAccountType(v as AccountType)}>
                  <SelectTrigger>
                    <SelectValue>
                      {ACCOUNT_TYPES.find((t) => t.value === accountType)?.label ?? accountType}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {ACCOUNT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="number">Account Number (optional)</Label>
                <Input
                  id="number"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="e.g. last 4 digits"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Saving..." : editingAccount ? "Update" : "Create"}
              </Button>
            </form>
        </DialogContent>
      </Dialog>

      {accounts.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No accounts yet. Add your first account to get started.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Institution</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="hidden sm:table-cell">Account #</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((account) => (
                    <TableRow key={account.id}>
                      <TableCell className="font-medium">{account.name}</TableCell>
                      <TableCell className="hidden sm:table-cell">{account.institution}</TableCell>
                      <TableCell className="capitalize text-xs sm:text-sm">{account.account_type}</TableCell>
                      <TableCell className="hidden sm:table-cell">{account.account_number ?? "—"}</TableCell>
                      <TableCell className="text-right space-x-1 sm:space-x-2">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(account)}>
                          Edit
                        </Button>
                        <Button variant="ghost" size="sm" className="text-red-500" onClick={() => handleDelete(account.id)}>
                          Delete
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
