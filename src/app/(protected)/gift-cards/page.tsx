"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateDedupHash } from "@/lib/dedup";
import { extractSinglePrefix } from "@/lib/category-matcher";
import type { Category, Transaction, SpendingByCategory as SpendingByCategoryType, MonthlySummary } from "@/lib/types";
import { formatAmount, contrastTextColor } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Trash2, ChevronLeft, CreditCard } from "lucide-react";
import { GiftCardCarousel, type GiftCardWithAccount } from "@/components/gift-cards/carousel";
import { AddGiftCardDialog } from "@/components/gift-cards/add-dialog";
import { GiftCardDashboard } from "@/components/gift-cards/dashboard";

function displayLastFour(num: string | null): string {
  if (!num) return "";
  return "•••• " + num;
}

export default function GiftCardsPage() {
  const supabase = createClient();

  const [cards, setCards] = useState<GiftCardWithAccount[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  // Dashboard data
  const [categoryData, setCategoryData] = useState<SpendingByCategoryType[]>([]);
  const [monthlyData, setMonthlyData] = useState<MonthlySummary[]>([]);
  const [recentTx, setRecentTx] = useState<(Transaction & { accountName: string })[]>([]);

  // Add dialog
  const [addOpen, setAddOpen] = useState(false);

  // Expanded card view
  const [selectedCard, setSelectedCard] = useState<GiftCardWithAccount | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [txLoading, setTxLoading] = useState(false);

  // Manual transaction form
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txDesc, setTxDesc] = useState("");
  const [txAmount, setTxAmount] = useState("");
  const [txCategory, setTxCategory] = useState("none");
  const [txSaving, setTxSaving] = useState(false);

  // Delete state
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  // Load gift cards + categories + userId
  useEffect(() => {
    let ignore = false;
    Promise.all([
      supabase
        .from("finmat_gift_cards")
        .select("*, account:finmat_accounts(*)")
        .order("created_at", { ascending: false }),
      supabase.from("finmat_categories").select("*").order("name"),
      supabase.auth.getUser(),
    ]).then(([gcRes, catRes, userRes]) => {
      if (ignore) return;
      if (gcRes.data) setCards(gcRes.data as GiftCardWithAccount[]);
      if (catRes.data) setCategories(catRes.data);
      if (userRes.data.user) setUserId(userRes.data.user.id);
      setPageLoading(false);
    });
    return () => { ignore = true; };
  }, [supabase]);

  // Load dashboard data from a single transactions query instead of N+1 RPCs
  useEffect(() => {
    if (!userId || cards.length === 0) return;
    let ignore = false;

    const accountIds = cards.map((c) => c.account_id);
    const accountMap = new Map(cards.map((c) => [c.account_id, c.account.name]));

    supabase
      .from("finmat_transactions")
      .select("*, category:finmat_categories(id, name, color)")
      .in("account_id", accountIds)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .then(({ data: allTx }) => {
        if (ignore || !allTx) return;
        const txs = allTx as (Transaction & { category: { id: string; name: string; color: string | null } | null })[];

        // Aggregate category spending
        const catMap = new Map<string, SpendingByCategoryType>();
        for (const tx of txs) {
          if (Number(tx.amount) >= 0) continue;
          const key = tx.category_id ?? "__uncategorized";
          const existing = catMap.get(key);
          const amt = Number(tx.amount);
          if (existing) {
            existing.total_amount = Number(existing.total_amount) + amt;
            existing.transaction_count += 1;
          } else {
            catMap.set(key, {
              category_id: tx.category_id,
              category_name: tx.category?.name ?? null,
              category_color: tx.category?.color ?? null,
              total_amount: amt,
              transaction_count: 1,
            });
          }
        }
        setCategoryData(Array.from(catMap.values()));

        // Aggregate monthly summary
        const monthMap = new Map<string, MonthlySummary>();
        for (const tx of txs) {
          const month = tx.date.slice(0, 7);
          const amt = Number(tx.amount);
          const existing = monthMap.get(month);
          if (existing) {
            if (amt >= 0) existing.total_income = Number(existing.total_income) + amt;
            else existing.total_expenses = Number(existing.total_expenses) + amt;
            existing.net = Number(existing.net) + amt;
            existing.transaction_count += 1;
          } else {
            monthMap.set(month, {
              month,
              total_income: amt >= 0 ? amt : 0,
              total_expenses: amt < 0 ? amt : 0,
              net: amt,
              transaction_count: 1,
            });
          }
        }
        setMonthlyData(
          Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month))
        );

        // Recent 10 transactions
        setRecentTx(txs.slice(0, 10).map((tx) => ({
          ...tx,
          accountName: accountMap.get(tx.account_id) ?? "Unknown",
        })));
      });

    return () => { ignore = true; };
  }, [supabase, userId, cards]);

  async function loadCards() {
    const { data } = await supabase
      .from("finmat_gift_cards")
      .select("*, account:finmat_accounts(*)")
      .order("created_at", { ascending: false });
    if (data) setCards(data as GiftCardWithAccount[]);
  }

  const loadTransactions = useCallback(async (accountId: string) => {
    setTxLoading(true);
    const { data } = await supabase
      .from("finmat_transactions")
      .select("*")
      .eq("account_id", accountId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });
    setTransactions(data ?? []);
    setTxLoading(false);
  }, [supabase]);

  function handleSelectCard(card: GiftCardWithAccount) {
    setSelectedCard(card);
    loadTransactions(card.account_id);
    resetTxForm();
  }

  function resetTxForm() {
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxDesc("");
    setTxAmount("");
    setTxCategory("none");
  }

  async function handleAddTransaction(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCard) return;
    setTxSaving(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setTxSaving(false); return; }

    const amount = -Math.abs(parseFloat(txAmount));
    const currentBal = Number(selectedCard.current_balance ?? selectedCard.initial_balance);
    const newBalance = currentBal + amount;
    const categoryId = txCategory === "none" ? null : txCategory;

    const dedupHash = await generateDedupHash(selectedCard.account_id, {
      date: txDate,
      description: txDesc,
      amount,
      balance: newBalance,
    });

    await supabase.from("finmat_transactions").insert({
      user_id: user.id,
      account_id: selectedCard.account_id,
      date: txDate,
      description: txDesc,
      amount,
      balance: newBalance,
      category_id: categoryId,
      dedup_hash: dedupHash,
    });

    await supabase
      .from("finmat_gift_cards")
      .update({ current_balance: newBalance })
      .eq("id", selectedCard.id);

    if (categoryId) {
      const prefix = extractSinglePrefix(txDesc);
      if (prefix) {
        const { error } = await supabase.from("finmat_category_rules").insert({
          user_id: user.id,
          pattern: prefix,
          category_id: categoryId,
          priority: 0,
        });
        if (error && !error.message.includes("duplicate")) {
          console.error("Failed to save category rule:", error.message);
        }
      }
    }

    setTxSaving(false);
    resetTxForm();
    loadTransactions(selectedCard.account_id);
    loadCards();
  }

  async function updateTxCategory(txId: string, categoryId: string | null) {
    const newCatId = categoryId === "none" ? null : categoryId;
    const tx = transactions.find((t) => t.id === txId);
    await supabase
      .from("finmat_transactions")
      .update({ category_id: newCatId })
      .eq("id", txId);
    setTransactions((prev) =>
      prev.map((t) => (t.id === txId ? { ...t, category_id: newCatId } : t))
    );

    if (newCatId && tx) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const prefix = extractSinglePrefix(tx.description);
        if (prefix) {
          const { error } = await supabase.from("finmat_category_rules").insert({
            user_id: user.id,
            pattern: prefix,
            category_id: newCatId,
            priority: 0,
          });
          if (error && !error.message.includes("duplicate")) {
            console.error("Failed to save category rule:", error.message);
          }
        }
      }
    }
  }

  async function handleDeleteTx() {
    if (!deletingTx || !selectedCard) return;
    await supabase.from("finmat_transactions").delete().eq("id", deletingTx.id);
    setDeletingTx(null);
    loadTransactions(selectedCard.account_id);
  }

  function getCategoryName(id: string | null) {
    if (!id) return null;
    return categories.find((c) => c.id === id)?.name ?? null;
  }

  function getCategoryColor(id: string | null) {
    if (!id) return undefined;
    return categories.find((c) => c.id === id)?.color ?? undefined;
  }

  // Dashboard computed data
  const totalBalance = cards.reduce((s, c) => s + Number(c.current_balance ?? c.initial_balance), 0);
  const totalSpent = monthlyData.reduce((s, m) => s + Math.abs(Number(m.total_expenses)), 0);

  if (pageLoading) {
    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Gift Cards</h1>
        <div className="flex gap-4 overflow-hidden">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="w-[200px] h-[130px] bg-gray-200 rounded-xl animate-pulse shrink-0" />
          ))}
        </div>
      </div>
    );
  }

  // ─── Expanded Card View ────────────────────────────────────────
  if (selectedCard) {
    const gc = selectedCard;
    const displayBalance = gc.current_balance ?? gc.initial_balance;

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setSelectedCard(null)}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold">{gc.account.name}</h1>
          {gc.is_active ? (
            <Badge className="bg-green-100 text-green-700">Active</Badge>
          ) : (
            <Badge variant="secondary">Inactive</Badge>
          )}
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Card Number</p>
                <p className="font-mono">{displayLastFour(gc.card_last_four) || "—"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Expiry</p>
                <p>{gc.expiry_date || "—"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Balance</p>
                <p className="text-xl font-bold">${Number(displayBalance).toFixed(2)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <h3 className="font-semibold mb-3">Add Transaction</h3>
            <form onSubmit={handleAddTransaction} className="grid grid-cols-2 sm:flex sm:items-end gap-2 sm:gap-3 sm:flex-wrap">
              <div>
                <Label className="text-xs">Date</Label>
                <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} className="w-full sm:w-36" required />
              </div>
              <div>
                <Label className="text-xs">Amount</Label>
                <Input type="number" step="0.01" min="0.01" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} placeholder="5.99" className="w-full sm:w-28" required />
              </div>
              <div className="col-span-2 sm:flex-1 sm:min-w-[200px]">
                <Label className="text-xs">Description</Label>
                <Input value={txDesc} onChange={(e) => setTxDesc(e.target.value)} placeholder="MCDONALD'S #40427..." required />
              </div>
              <div>
                <Label className="text-xs">Category</Label>
                <Select value={txCategory} onValueChange={(v) => setTxCategory(v ?? "none")}>
                  <SelectTrigger className="w-full sm:w-36">
                    <SelectValue>
                      {txCategory === "none" ? "None" : getCategoryName(txCategory) ?? "Category"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" disabled={txSaving} className="col-span-2 sm:col-span-1">{txSaving ? "Adding..." : "Add"}</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            {txLoading ? (
              <div className="h-48 bg-gray-200 rounded animate-pulse m-4" />
            ) : transactions.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No transactions yet. Add one above.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right hidden sm:table-cell">Balance</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell className="whitespace-nowrap">{tx.date}</TableCell>
                        <TableCell className="font-mono text-xs max-w-[250px] truncate">{tx.description}</TableCell>
                        <TableCell className={`text-right whitespace-nowrap ${Number(tx.amount) < 0 ? "text-red-600" : "text-green-600"}`}>
                          {formatAmount(tx.amount)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap hidden sm:table-cell">
                          {tx.balance != null ? `$${Number(tx.balance).toFixed(2)}` : "—"}
                        </TableCell>
                        <TableCell>
                          <Select value={tx.category_id ?? "none"} onValueChange={(v) => { if (v != null) updateTxCategory(tx.id, v as string); }}>
                            <SelectTrigger className="w-28 sm:w-36 h-7 text-xs">
                              <SelectValue>
                                {tx.category_id ? (
                                  <Badge variant="secondary" style={{
                                    backgroundColor: getCategoryColor(tx.category_id) ?? CHART_COLORS.uncategorized,
                                    color: contrastTextColor(getCategoryColor(tx.category_id) ?? CHART_COLORS.uncategorized),
                                  }}>
                                    {getCategoryName(tx.category_id)}
                                  </Badge>
                                ) : "—"}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">None</SelectItem>
                              {categories.map((c) => (
                                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-red-600" onClick={() => setDeletingTx(tx)} aria-label="Delete transaction">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <AlertDialog open={!!deletingTx} onOpenChange={(open) => { if (!open) setDeletingTx(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Transaction</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete this transaction?
                {deletingTx && (
                  <span className="block mt-1 font-mono text-xs">
                    {deletingTx.date} — {deletingTx.description} — {formatAmount(deletingTx.amount)}
                  </span>
                )}
                This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteTx} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  // ─── Main View: Carousel + Dashboard ───────────────────────────
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Gift Cards</h1>
      </div>

      <AddGiftCardDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCardAdded={loadCards}
      />

      <GiftCardCarousel
        cards={cards}
        onSelectCard={handleSelectCard}
        onAddCard={() => setAddOpen(true)}
      />

      {cards.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <CreditCard className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p>No gift cards yet. Add your first one to start tracking.</p>
          </CardContent>
        </Card>
      )}

      {cards.length > 0 && (
        <GiftCardDashboard
          totalBalance={totalBalance}
          totalSpent={totalSpent}
          cardCount={cards.length}
          categoryData={categoryData}
          monthlyData={monthlyData}
          recentTx={recentTx}
          categories={categories}
        />
      )}
    </div>
  );
}
