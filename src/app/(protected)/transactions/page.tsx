"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getTransactions } from "@/lib/supabase/queries";
import type { Account, Category, Transaction } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { extractSinglePrefix } from "@/lib/category-matcher";
import { formatAmount, contrastTextColor } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/constants";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";

const PAGE_SIZE = 50;

export default function TransactionsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // Initialize filter state from URL params
  const [page, setPage] = useState(Number(searchParams.get("page")) || 1);
  const [filterAccount, setFilterAccount] = useState(searchParams.get("account") ?? "all");
  const [filterCategory, setFilterCategory] = useState(searchParams.get("category") ?? "all");
  const [filterSearch, setFilterSearch] = useState(searchParams.get("search") ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState(filterSearch);
  const [dateFrom, setDateFrom] = useState(searchParams.get("from") ?? "");
  const [dateTo, setDateTo] = useState(searchParams.get("to") ?? "");
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const supabase = createClient();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Load accounts and categories once
  useEffect(() => {
    let ignore = false;
    Promise.all([
      supabase.from("finmat_accounts").select("*").order("name"),
      supabase.from("finmat_categories").select("*").order("name"),
    ]).then(([accRes, catRes]) => {
      if (ignore) return;
      if (accRes.data) setAccounts(accRes.data);
      if (catRes.data) setCategories(catRes.data);
    });
    return () => { ignore = true; };
  }, [supabase]);

  // Debounce search input
  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(filterSearch);
      setPage(1); // Reset to page 1 on search change
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [filterSearch]);

  // Fetch transactions (server-side filtered + paginated)
  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const { data, count } = await getTransactions(supabase, {
        page,
        pageSize: PAGE_SIZE,
        accountId: filterAccount !== "all" ? filterAccount : undefined,
        categoryId: filterCategory !== "all" ? filterCategory : undefined,
        search: debouncedSearch || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setTransactions(data);
      setTotalCount(count);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [supabase, page, filterAccount, filterCategory, debouncedSearch, dateFrom, dateTo]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  // Sync filter state to URL
  useEffect(() => {
    const sp = new URLSearchParams();
    if (debouncedSearch) sp.set("search", debouncedSearch);
    if (filterAccount !== "all") sp.set("account", filterAccount);
    if (filterCategory !== "all") sp.set("category", filterCategory);
    if (dateFrom) sp.set("from", dateFrom);
    if (dateTo) sp.set("to", dateTo);
    if (page > 1) sp.set("page", String(page));
    const query = sp.toString();
    router.replace(query ? `?${query}` : "/transactions", { scroll: false });
  }, [debouncedSearch, filterAccount, filterCategory, dateFrom, dateTo, page, router]);

  function getAccountName(id: string) {
    return accounts.find((a) => a.id === id)?.name ?? "—";
  }

  function getCategoryName(id: string | null) {
    if (!id) return null;
    return categories.find((c) => c.id === id)?.name ?? null;
  }

  function getCategoryColor(id: string | null) {
    if (!id) return undefined;
    return categories.find((c) => c.id === id)?.color ?? undefined;
  }

  async function updateCategory(txId: string, categoryId: string | null) {
    const newCatId = categoryId === "none" ? null : categoryId;
    const tx = transactions.find((t) => t.id === txId);
    const prevCatId = tx?.category_id ?? null;

    // Optimistic update
    setTransactions((prev) =>
      prev.map((t) => (t.id === txId ? { ...t, category_id: newCatId } : t))
    );

    const { error: updateError } = await supabase
      .from("finmat_transactions")
      .update({ category_id: newCatId })
      .eq("id", txId);

    if (updateError) {
      // Revert on failure
      setTransactions((prev) =>
        prev.map((t) => (t.id === txId ? { ...t, category_id: prevCatId } : t))
      );
      console.error("Failed to update category:", updateError.message);
      return;
    }

    // Save category rule for future auto-categorization
    if (newCatId && tx) {
      const prefix = extractSinglePrefix(tx.description);
      if (prefix) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          // UNIQUE constraint (user_id, pattern, category_id) handles duplicates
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

  async function handleDeleteTransaction() {
    if (!deletingTx) return;
    await supabase.from("finmat_transactions").delete().eq("id", deletingTx.id);
    setDeletingTx(null);
    fetchTransactions();
  }

  function clearFilters() {
    setFilterSearch("");
    setDebouncedSearch("");
    setFilterAccount("all");
    setFilterCategory("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  }

  function handleFilterChange(setter: (v: string) => void) {
    return (v: string | null) => {
      setter(v ?? "all");
      setPage(1);
    };
  }

  const hasActiveFilters =
    filterSearch !== "" ||
    filterAccount !== "all" ||
    filterCategory !== "all" ||
    dateFrom !== "" ||
    dateTo !== "";

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Transactions</h1>

      {/* Filters */}
      <div className="grid grid-cols-2 sm:flex sm:items-end gap-2 sm:gap-3 sm:flex-wrap">
        <div className="col-span-2">
          <Label className="text-xs">Search</Label>
          <Input
            placeholder="Search description..."
            value={filterSearch}
            onChange={(e) => setFilterSearch(e.target.value)}
            className="w-full sm:w-48"
          />
        </div>
        <div>
          <Label className="text-xs">Account</Label>
          <Select value={filterAccount} onValueChange={handleFilterChange((v) => setFilterAccount(v ?? "all"))}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue>
                {filterAccount === "all"
                  ? "All Accounts"
                  : accounts.find((a) => a.id === filterAccount)?.name ?? "Account"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Accounts</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Category</Label>
          <Select value={filterCategory} onValueChange={handleFilterChange((v) => setFilterCategory(v ?? "all"))}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue>
                {filterCategory === "all"
                  ? "All Categories"
                  : filterCategory === "uncategorized"
                    ? "Uncategorized"
                    : categories.find((c) => c.id === filterCategory)?.name ?? "Category"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="uncategorized">Uncategorized</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">From</Label>
          <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="w-full sm:w-36" />
        </div>
        <div>
          <Label className="text-xs">To</Label>
          <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="w-full sm:w-36" />
        </div>
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="col-span-2 sm:col-span-1">
            Clear Filters
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {totalCount} transaction(s)
        </p>
        {totalPages > 1 && (
          <div className="flex items-center gap-1 sm:gap-2">
            <Button
              variant="outline"
              size="icon"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              aria-label="Previous page"
              className="h-8 w-8 sm:h-9 sm:w-9"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs sm:text-sm text-muted-foreground whitespace-nowrap">
              {page}/{totalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Next page"
              className="h-8 w-8 sm:h-9 sm:w-9"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-auto">
            {loading ? (
              <div className="h-64 bg-gray-200 rounded animate-pulse m-4" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Account</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="whitespace-nowrap">{tx.date}</TableCell>
                      <TableCell className="font-mono text-xs max-w-[300px] truncate">
                        {tx.description}
                      </TableCell>
                      <TableCell className="text-xs">{getAccountName(tx.account_id)}</TableCell>
                      <TableCell
                        className={`text-right whitespace-nowrap ${
                          Number(tx.amount) < 0 ? "text-red-600" : "text-green-600"
                        }`}
                      >
                        {formatAmount(tx.amount)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {tx.balance != null ? `$${Number(tx.balance).toFixed(2)}` : "—"}
                      </TableCell>
                      <TableCell>
                        <Select
                          value={tx.category_id ?? "none"}
                          onValueChange={(v) => { if (v != null) updateCategory(tx.id, v as string); }}
                        >
                          <SelectTrigger className="w-36 h-7 text-xs">
                            <SelectValue>
                              {tx.category_id ? (
                                <Badge
                                  variant="secondary"
                                  style={{
                                    backgroundColor: getCategoryColor(tx.category_id) ?? CHART_COLORS.uncategorized,
                                    color: contrastTextColor(getCategoryColor(tx.category_id) ?? CHART_COLORS.uncategorized),
                                  }}
                                >
                                  {getCategoryName(tx.category_id)}
                                </Badge>
                              ) : (
                                "—"
                              )}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            {categories.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-red-600"
                          onClick={() => setDeletingTx(tx)}
                          aria-label="Delete transaction"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Delete confirmation dialog */}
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
            <AlertDialogAction onClick={handleDeleteTransaction} className="bg-red-600 hover:bg-red-700">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
