"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface AddGiftCardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCardAdded: () => void;
}

export function AddGiftCardDialog({ open, onOpenChange, onCardAdded }: AddGiftCardDialogProps) {
  const supabase = createClient();
  const [cardName, setCardName] = useState("");
  const [cardLastFour, setCardLastFour] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [initialBalance, setInitialBalance] = useState("");
  const [loading, setLoading] = useState(false);

  function resetForm() {
    setCardName("");
    setCardLastFour("");
    setExpiryDate("");
    setInitialBalance("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data: account } = await supabase
      .from("finmat_accounts")
      .insert({
        user_id: user.id,
        name: cardName,
        institution: "Gift Card",
        account_type: "gift-card" as const,
        account_number: cardLastFour || null,
      })
      .select()
      .single();

    if (!account) { setLoading(false); return; }

    await supabase.from("finmat_gift_cards").insert({
      user_id: user.id,
      account_id: account.id,
      card_last_four: cardLastFour || null,
      expiry_date: expiryDate || null,
      initial_balance: parseFloat(initialBalance),
    });

    setLoading(false);
    onOpenChange(false);
    resetForm();
    onCardAdded();
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) resetForm(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Gift Card</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="gc-name">Card Name</Label>
            <Input id="gc-name" value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Visa Gift Card Feb 2026" required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="gc-last4">Last 4 Digits (optional)</Label>
              <Input id="gc-last4" value={cardLastFour} onChange={(e) => setCardLastFour(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="9012" maxLength={4} inputMode="numeric" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="gc-expiry">Expiry Date</Label>
              <Input id="gc-expiry" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} placeholder="MM/YY" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="gc-balance">Initial Balance</Label>
            <Input id="gc-balance" type="number" step="0.01" value={initialBalance} onChange={(e) => setInitialBalance(e.target.value)} placeholder="50.00" required />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Creating..." : "Add Gift Card"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
