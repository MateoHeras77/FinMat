"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { parseTDBankCSV } from "@/lib/csv-parser";
import { generateDedupHashes } from "@/lib/dedup";
import { applyCategoryRules, extractCommonPrefix, extractSinglePrefix } from "@/lib/category-matcher";
import type { Account, Category, CategoryRule, ParsedRow } from "@/lib/types";
import { FileDropzone } from "@/components/file-dropzone";
import { AccountSelector } from "@/components/account-selector";
import { CSVPreviewTable } from "@/components/csv-preview-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { pickNextColor } from "@/lib/constants";

type Step = "file" | "account" | "preview" | "done";

export default function UploadPage() {
  const [step, setStep] = useState<Step>("file");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; skipped: number } | null>(null);
  const [csvWarnings, setCsvWarnings] = useState<string[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    let ignore = false;
    Promise.all([
      supabase.from("finmat_accounts").select("*").order("created_at"),
      supabase.from("finmat_categories").select("*").order("name"),
      supabase.from("finmat_category_rules").select("*").order("priority", { ascending: false }),
    ]).then(([accountsRes, categoriesRes, rulesRes]) => {
      if (ignore) return;
      if (accountsRes.data) setAccounts(accountsRes.data);
      if (categoriesRes.data) setCategories(categoriesRes.data);
      if (rulesRes.data) setRules(rulesRes.data);
      setPageLoading(false);
    });
    return () => { ignore = true; };
  }, [supabase]);

  async function loadData() {
    const [accountsRes, categoriesRes, rulesRes] = await Promise.all([
      supabase.from("finmat_accounts").select("*").order("created_at"),
      supabase.from("finmat_categories").select("*").order("name"),
      supabase.from("finmat_category_rules").select("*").order("priority", { ascending: false }),
    ]);
    if (accountsRes.data) setAccounts(accountsRes.data);
    if (categoriesRes.data) setCategories(categoriesRes.data);
    if (rulesRes.data) setRules(rulesRes.data);
  }

  const handleFileLoaded = useCallback((content: string, name: string) => {
    setFileName(name);
    const { rows, warnings } = parseTDBankCSV(content);
    setCsvWarnings(warnings);
    setParsedRows(rows);
    setStep("account");
  }, []);

  async function handleAccountSelected(accountId: string) {
    setSelectedAccountId(accountId);

    // Generate dedup hashes
    let rows = await generateDedupHashes(accountId, parsedRows);

    // Check which hashes already exist in DB (batch RPC to avoid URL length overflow)
    const hashes = rows.map((r) => r.dedupHash!);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: existing } = await supabase.rpc("finmat_check_duplicate_hashes", {
      p_user_id: user!.id,
      p_hashes: hashes,
    });

    const existingSet = new Set(existing?.map((e: { dedup_hash: string }) => e.dedup_hash) ?? []);
    rows = rows.map((r) => ({
      ...r,
      isDuplicate: existingSet.has(r.dedupHash!),
    }));

    // Apply category rules for auto-suggestion
    rows = applyCategoryRules(rows, rules);

    setParsedRows(rows);
    setStep("preview");
  }

  async function handleCreateCategory(name: string): Promise<Category | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    // Check if category already exists locally
    const existing = categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (existing) return existing;

    // Pick the next unused color from the palette
    const color = pickNextColor(categories.map((c) => c.color));

    const { data, error } = await supabase
      .from("finmat_categories")
      .upsert({ user_id: user.id, name, color }, { onConflict: "user_id,name", ignoreDuplicates: true })
      .select()
      .single();

    if (error) {
      // Upsert with ignoreDuplicates returns no row — fetch it
      const { data: fetched } = await supabase
        .from("finmat_categories")
        .select("*")
        .eq("name", name)
        .single();
      if (fetched) {
        if (!categories.find((c) => c.id === fetched.id)) {
          setCategories((prev) => [...prev, fetched]);
        }
        return fetched;
      }
      return null;
    }

    setCategories((prev) => [...prev, data]);
    return data;
  }

  async function handleImport() {
    if (!selectedAccountId) return;
    setImporting(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setImporting(false);
      return;
    }

    // Filter out duplicates
    const toImport = parsedRows.filter((r) => !r.isDuplicate && r.dedupHash);

    // Batch insert in groups of 500
    let imported = 0;
    const batchSize = 500;
    for (let i = 0; i < toImport.length; i += batchSize) {
      const batch = toImport.slice(i, i + batchSize).map((row) => ({
        user_id: user.id,
        account_id: selectedAccountId,
        date: row.date,
        description: row.description,
        amount: row.amount,
        balance: row.balance,
        category_id: row.categoryId || row.suggestedCategoryId || null,
        dedup_hash: row.dedupHash!,
      }));

      const { data } = await supabase
        .from("finmat_transactions")
        .upsert(batch, { onConflict: "dedup_hash", ignoreDuplicates: true })
        .select();

      imported += data?.length ?? 0;
    }

    // Save new category rules from bulk assignments
    await saveNewRules(user.id, toImport);

    const skipped = parsedRows.filter((r) => r.isDuplicate).length;
    setImportResult({ imported, skipped });
    setStep("done");
    setImporting(false);
  }

  async function saveNewRules(userId: string, rows: ParsedRow[]) {
    // Group rows by categoryId to find bulk assignments
    const categoryGroups = new Map<string, string[]>();
    for (const row of rows) {
      const catId = row.categoryId || row.suggestedCategoryId;
      if (catId) {
        const existing = categoryGroups.get(catId) ?? [];
        existing.push(row.description);
        categoryGroups.set(catId, existing);
      }
    }

    // Extract prefix and create rule (common prefix for 2+, single prefix for 1)
    for (const [categoryId, descriptions] of categoryGroups) {
      const prefix = descriptions.length >= 2
        ? extractCommonPrefix(descriptions)
        : extractSinglePrefix(descriptions[0]);
      if (!prefix) continue;

      // Check if rule already exists
      const existingRule = rules.find(
        (r) => r.pattern === prefix && r.category_id === categoryId
      );
      if (existingRule) continue;

      const { error } = await supabase.from("finmat_category_rules").insert({
        user_id: userId,
        pattern: prefix,
        category_id: categoryId,
        priority: 0,
      });
      if (error && !error.message.includes("duplicate")) {
        console.error("Failed to save category rule:", error.message);
      }
    }
  }

  function handleReset() {
    setStep("file");
    setParsedRows([]);
    setSelectedAccountId(null);
    setFileName("");
    setImportResult(null);
    loadData();
  }

  if (pageLoading) {
    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Upload CSV</h1>
        <div className="h-48 bg-gray-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Upload CSV</h1>

      {step === "file" && (
        <FileDropzone onFileLoaded={handleFileLoaded} />
      )}

      {step === "account" && (
        <div className="space-y-4 max-w-md">
          {csvWarnings.length > 0 && (
            <div className="rounded-md bg-amber-50 border border-amber-200 p-3">
              <p className="text-sm font-medium text-amber-800 mb-1">Parse Warnings</p>
              <ul className="text-xs text-amber-700 list-disc list-inside space-y-0.5">
                {csvWarnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            File: <strong>{fileName}</strong> — {parsedRows.length} transactions parsed
          </p>
          <AccountSelector
            accounts={accounts}
            selectedId={selectedAccountId}
            onSelect={handleAccountSelected}
          />
        </div>
      )}

      {step === "preview" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              <strong>{fileName}</strong> — {parsedRows.filter((r) => !r.isDuplicate).length} new transactions
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleReset}>
                Cancel
              </Button>
              <Button onClick={handleImport} disabled={importing}>
                {importing
                  ? "Importing..."
                  : `Import ${parsedRows.filter((r) => !r.isDuplicate).length} Transactions`}
              </Button>
            </div>
          </div>
          <CSVPreviewTable
            rows={parsedRows}
            categories={categories}
            onRowsChange={setParsedRows}
            onCreateCategory={handleCreateCategory}
          />
        </div>
      )}

      {step === "done" && importResult && (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-lg font-medium text-green-600 mb-2">
              Import Complete
            </p>
            <p className="text-muted-foreground">
              {importResult.imported} transaction(s) imported
              {importResult.skipped > 0 && `, ${importResult.skipped} duplicate(s) skipped`}
            </p>
            <Button className="mt-4" onClick={handleReset}>
              Upload Another File
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
