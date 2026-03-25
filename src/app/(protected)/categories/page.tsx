"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Category, CategoryRule } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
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
import { Badge } from "@/components/ui/badge";
import { CATEGORY_COLORS, pickNextColor } from "@/lib/constants";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(CATEGORY_COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    let ignore = false;
    Promise.all([
      supabase.from("finmat_categories").select("*").order("name"),
      supabase.from("finmat_category_rules").select("*").order("priority", { ascending: false }),
    ]).then(async ([catRes, rulesRes]) => {
      if (ignore) return;
      const cats = catRes.data ?? [];
      if (rulesRes.data) setRules(rulesRes.data);

      // Backfill null colors on existing categories
      const needsColor = cats.filter((c) => !c.color);
      if (needsColor.length > 0) {
        const usedColors = cats.map((c) => c.color);
        const updates = [];
        for (const cat of needsColor) {
          cat.color = pickNextColor(usedColors);
          usedColors.push(cat.color);
          updates.push(
            supabase
              .from("finmat_categories")
              .update({ color: cat.color })
              .eq("id", cat.id)
              .then()
          );
        }
        await Promise.all(updates);
      }

      if (!ignore) {
        setCategories(cats);
        setPageLoading(false);
      }
    });
    return () => { ignore = true; };
  }, [supabase]);

  async function loadData() {
    const [catRes, rulesRes] = await Promise.all([
      supabase.from("finmat_categories").select("*").order("name"),
      supabase.from("finmat_category_rules").select("*").order("priority", { ascending: false }),
    ]);
    if (catRes.data) setCategories(catRes.data);
    if (rulesRes.data) setRules(rulesRes.data);
  }

  function resetForm() {
    setName("");
    setColor(pickNextColor(categories.map((c) => c.color)));
    setEditing(null);
  }

  function openCreate() {
    resetForm();
    setOpen(true);
  }

  function openEdit(cat: Category) {
    setEditing(cat);
    setName(cat.name);
    setColor(cat.color ?? CATEGORY_COLORS[0]);
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    if (editing) {
      await supabase
        .from("finmat_categories")
        .update({ name, color })
        .eq("id", editing.id);
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase
        .from("finmat_categories")
        .insert({ user_id: user!.id, name, color });
    }

    setLoading(false);
    setOpen(false);
    resetForm();
    loadData();
  }

  async function handleDeleteCategory(id: string) {
    if (!confirm("Delete this category? Transactions will keep their data but lose the category.")) return;
    await supabase.from("finmat_categories").delete().eq("id", id);
    loadData();
  }

  async function handleDeleteRule(id: string) {
    await supabase.from("finmat_category_rules").delete().eq("id", id);
    loadData();
  }

  function getCategoryName(categoryId: string): string {
    return categories.find((c) => c.id === categoryId)?.name ?? "Unknown";
  }

  if (pageLoading) {
    return (
      <div className="space-y-8">
        <h1 className="text-2xl font-bold">Categories</h1>
        <div className="h-48 bg-gray-200 rounded-lg animate-pulse" />
        <div className="h-32 bg-gray-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Categories Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold">Categories</h1>
          <Button onClick={openCreate}>Add Category</Button>
        </div>

        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm(); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Category" : "New Category"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="catName">Name</Label>
                <Input
                  id="catName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Transporte"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Color</Label>
                <div className="flex gap-2 flex-wrap">
                  {CATEGORY_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-8 h-8 rounded-full border-2 transition-all ${
                        color === c ? "border-gray-900 scale-110" : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Saving..." : editing ? "Update" : "Create"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>

        {categories.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              No categories yet. Create one or they will be created during CSV upload.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Color</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categories.map((cat) => (
                      <TableRow key={cat.id}>
                        <TableCell>
                          <div
                            className="w-5 h-5 rounded-full"
                            style={{ backgroundColor: cat.color ?? "#6b7280" }}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{cat.name}</TableCell>
                        <TableCell className="text-right space-x-1 sm:space-x-2">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(cat)}>
                            Edit
                          </Button>
                          <Button variant="ghost" size="sm" className="text-red-500" onClick={() => handleDeleteCategory(cat.id)}>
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

      {/* Auto-categorization Rules Section */}
      <div>
        <h2 className="text-xl font-bold mb-4">Auto-categorization Rules</h2>
        <p className="text-sm text-muted-foreground mb-4">
          These rules are auto-created when you bulk-assign categories during CSV upload.
          On future uploads, matching transactions will be pre-categorized.
        </p>

        {rules.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-muted-foreground">
              No rules yet. They will be created automatically when you categorize transactions during upload.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pattern</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="hidden sm:table-cell">Priority</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rules.map((rule) => (
                      <TableRow key={rule.id}>
                        <TableCell>
                          <code className="text-xs sm:text-sm bg-gray-100 px-2 py-0.5 rounded">
                            {rule.pattern}
                          </code>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {getCategoryName(rule.category_id)}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">{rule.priority}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" className="text-red-500" onClick={() => handleDeleteRule(rule.id)}>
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
    </div>
  );
}
