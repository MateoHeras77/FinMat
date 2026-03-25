"use client";

import { useState, useMemo } from "react";
import type { ParsedRow, Category } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatAmount } from "@/lib/utils";

interface CSVPreviewTableProps {
  rows: ParsedRow[];
  categories: Category[];
  onRowsChange: (rows: ParsedRow[]) => void;
  onCreateCategory: (name: string) => Promise<Category | null>;
}

export function CSVPreviewTable({
  rows,
  categories,
  onRowsChange,
  onCreateCategory,
}: CSVPreviewTableProps) {
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [patternFilter, setPatternFilter] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [showUncategorizedOnly, setShowUncategorizedOnly] = useState(false);

  const activeRows = useMemo(
    () => rows.filter((r) => !r.isDuplicate),
    [rows]
  );

  const duplicateCount = rows.length - activeRows.length;

  const displayRows = useMemo(() => {
    const indexed = rows.map((row, i) => ({ row, originalIndex: i }));
    if (!showUncategorizedOnly) return indexed;
    return indexed.filter(({ row }) =>
      row.isDuplicate || (!row.categoryId && !row.suggestedCategoryId)
    );
  }, [rows, showUncategorizedOnly]);

  function toggleRow(index: number) {
    const next = new Set(selectedIndices);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setSelectedIndices(next);
  }

  function toggleAll() {
    if (selectedIndices.size === activeRows.length) {
      setSelectedIndices(new Set());
    } else {
      const all = new Set<number>();
      rows.forEach((r, i) => {
        if (!r.isDuplicate) all.add(i);
      });
      setSelectedIndices(all);
    }
  }

  function selectByPattern() {
    if (!patternFilter.trim()) return;
    const pattern = patternFilter.trim().toUpperCase();
    const next = new Set(selectedIndices);
    rows.forEach((r, i) => {
      if (!r.isDuplicate && r.description.toUpperCase().includes(pattern)) {
        next.add(i);
      }
    });
    setSelectedIndices(next);
  }

  function assignCategoryToSelected(categoryId: string) {
    const updated = rows.map((row, i) =>
      selectedIndices.has(i) ? { ...row, categoryId } : row
    );
    onRowsChange(updated);
    setSelectedIndices(new Set());
  }

  function assignCategoryToRow(index: number, categoryId: string) {
    const updated = [...rows];
    updated[index] = { ...updated[index], categoryId };
    onRowsChange(updated);
  }

  async function handleCreateAndAssign() {
    if (!newCategoryName.trim()) return;
    const cat = await onCreateCategory(newCategoryName.trim());
    if (cat) {
      assignCategoryToSelected(cat.id);
      setNewCategoryName("");
    }
  }

  function getCategoryName(categoryId: string | null | undefined): string {
    if (!categoryId) return "";
    const cat = categories.find((c) => c.id === categoryId);
    return cat?.name ?? "";
  }

  return (
    <div className="space-y-4">
      {/* Bulk actions bar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Input
            placeholder="Filter by pattern (e.g. PRES/)"
            value={patternFilter}
            onChange={(e) => setPatternFilter(e.target.value)}
            className="w-full sm:w-64"
          />
          <Button variant="outline" size="sm" onClick={selectByPattern} className="shrink-0">
            Select Matching
          </Button>
        </div>

        {selectedIndices.size > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:ml-auto">
            <span className="text-sm text-muted-foreground">
              {selectedIndices.size} selected
            </span>
            <Select onValueChange={(v) => { if (v) assignCategoryToSelected(v as string); }}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Assign category..." />
              </SelectTrigger>
              <SelectContent>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1">
              <Input
                placeholder="New category"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="w-full sm:w-36"
              />
              <Button variant="outline" size="sm" onClick={handleCreateAndAssign} className="shrink-0">
                Create & Assign
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        {duplicateCount > 0 && (
          <p className="text-sm text-amber-600">
            {duplicateCount} duplicate transaction(s) found — they will be skipped.
          </p>
        )}
        <label className="flex items-center gap-2 text-sm cursor-pointer ml-auto">
          <Checkbox
            checked={showUncategorizedOnly}
            onCheckedChange={(v) => setShowUncategorizedOnly(v === true)}
          />
          Show uncategorized only
        </label>
      </div>

      {/* Table */}
      <div className="border rounded-lg overflow-auto max-h-[600px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={selectedIndices.size === activeRows.length && activeRows.length > 0}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead>Category</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayRows.map(({ row, originalIndex }) => (
              <TableRow
                key={originalIndex}
                className={row.isDuplicate ? "opacity-40" : ""}
              >
                <TableCell>
                  {!row.isDuplicate && (
                    <Checkbox
                      checked={selectedIndices.has(originalIndex)}
                      onCheckedChange={() => toggleRow(originalIndex)}
                    />
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">{row.date}</TableCell>
                <TableCell className="font-mono text-xs">
                  {row.description}
                  {row.isDuplicate && (
                    <Badge variant="outline" className="ml-2 text-amber-600">
                      Already imported
                    </Badge>
                  )}
                </TableCell>
                <TableCell
                  className={`text-right whitespace-nowrap ${
                    row.amount < 0 ? "text-red-600" : "text-green-600"
                  }`}
                >
                  {formatAmount(row.amount)}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  ${row.balance.toFixed(2)}
                </TableCell>
                <TableCell>
                  {row.isDuplicate ? (
                    "—"
                  ) : (
                    <Select
                      value={row.categoryId ?? row.suggestedCategoryId ?? "none"}
                      onValueChange={(v) => {
                        if (v != null) assignCategoryToRow(originalIndex, v === "none" ? "" : v as string);
                      }}
                    >
                      <SelectTrigger className="w-40 h-7 text-xs">
                        <SelectValue>
                          {row.categoryId
                            ? getCategoryName(row.categoryId)
                            : row.suggestedCategoryId
                              ? `${getCategoryName(row.suggestedCategoryId)} (auto)`
                              : "—"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        {categories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
