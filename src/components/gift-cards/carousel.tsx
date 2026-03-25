"use client";

import { useRef } from "react";
import type { Account, GiftCard } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Plus, ChevronLeft, ChevronRight, CreditCard } from "lucide-react";

const CARD_GRADIENTS = [
  "from-blue-600 to-blue-800",
  "from-purple-600 to-purple-800",
  "from-emerald-600 to-emerald-800",
  "from-orange-500 to-orange-700",
  "from-pink-600 to-pink-800",
  "from-cyan-600 to-cyan-800",
  "from-indigo-600 to-indigo-800",
  "from-rose-600 to-rose-800",
];

function displayLastFour(num: string | null): string {
  if (!num) return "";
  return "•••• " + num;
}

export interface GiftCardWithAccount extends GiftCard {
  account: Account;
}

interface GiftCardCarouselProps {
  cards: GiftCardWithAccount[];
  onSelectCard: (card: GiftCardWithAccount) => void;
  onAddCard: () => void;
}

export function GiftCardCarousel({ cards, onSelectCard, onAddCard }: GiftCardCarouselProps) {
  const carouselRef = useRef<HTMLDivElement>(null);

  function scrollCarousel(direction: "left" | "right") {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({
      left: direction === "left" ? -220 : 220,
      behavior: "smooth",
    });
  }

  return (
    <div className="relative">
      {cards.length > 3 && (
        <>
          <Button
            variant="outline"
            size="icon"
            className="hidden sm:flex absolute -left-3 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white shadow-md"
            onClick={() => scrollCarousel("left")}
            aria-label="Scroll left"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="hidden sm:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white shadow-md"
            onClick={() => scrollCarousel("right")}
            aria-label="Scroll right"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </>
      )}
      <div
        ref={carouselRef}
        className="flex gap-4 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-2 scrollbar-none"
        style={{ scrollbarWidth: "none" }}
      >
        {cards.map((gc, idx) => {
          const gradient = CARD_GRADIENTS[idx % CARD_GRADIENTS.length];
          const displayBalance = gc.current_balance ?? gc.initial_balance;
          return (
            <button
              key={gc.id}
              onClick={() => onSelectCard(gc)}
              className="snap-start shrink-0 text-left group"
            >
              <div
                className={`bg-gradient-to-br ${gradient} rounded-xl p-4 text-white shadow-md transition-all group-hover:scale-[1.03] group-hover:shadow-lg w-[200px] h-[130px] flex flex-col justify-between`}
              >
                <div>
                  <p className="text-xs font-medium opacity-90 truncate">{gc.account.name}</p>
                  <p className="text-[10px] opacity-60 font-mono">{displayLastFour(gc.card_last_four) || "—"}</p>
                </div>
                <p className="text-xl font-bold">${Number(displayBalance).toFixed(2)}</p>
                <div className="flex items-end justify-between">
                  {gc.expiry_date ? (
                    <p className="text-[10px] opacity-60">Exp: {gc.expiry_date}</p>
                  ) : <span />}
                  <CreditCard className="h-4 w-4 opacity-30" />
                </div>
              </div>
            </button>
          );
        })}

        <button onClick={onAddCard} className="snap-start shrink-0">
          <div className="w-[200px] h-[130px] rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-gray-400 hover:text-gray-600 transition-colors">
            <Plus className="h-6 w-6" />
            <span className="text-xs font-medium">Add Card</span>
          </div>
        </button>
      </div>
    </div>
  );
}
