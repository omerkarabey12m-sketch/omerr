"use client";

import type { Player, RoundPlayer, Purchase } from "@/lib/types";

type Props = {
  players: Player[];
  roundPlayers: Record<string, RoundPlayer>;
  purchases: Purchase[];
  meId: string | undefined;
};

export default function ScoreBoard({ players, roundPlayers, purchases, meId }: Props) {
  return (
    <div className="card p-4 space-y-2">
      <p className="text-xs text-gray-400 uppercase tracking-wide">Canlı Durum</p>
      {players.map((p) => {
        const rp = roundPlayers[p.id];
        const spent = purchases.filter((pu) => pu.player_id === p.id);
        const totalSpent = spent.reduce((s, pu) => s + pu.price, 0);
        return (
          <div
            key={p.id}
            className={`flex items-center justify-between rounded-lg px-3 py-2 ${
              p.id === meId ? "bg-white/5" : ""
            }`}
          >
            <div>
              <p className="font-semibold text-sm">{p.nickname}</p>
              <p className="text-xs text-gray-500">
                {spent.length} ipucu · {totalSpent} TL harcandı
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-[var(--money)]">{rp ? `${rp.balance} TL` : "-"}</p>
              <p className="text-xs text-gray-500">
                {rp?.is_finished ? (rp.result === "correct" ? "Bildi ✓" : "Pas geçti") : "Oynuyor..."}
              </p>
            </div>
          </div>
        );
      })}
      <div className="border-t border-[var(--border)] pt-2 mt-2">
        <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Toplam Skor</p>
        {[...players]
          .sort((a, b) => b.total_score - a.total_score)
          .map((p) => (
            <div key={p.id} className="flex justify-between text-sm py-0.5">
              <span>{p.nickname}</span>
              <span className="font-bold neon-text">{p.total_score}</span>
            </div>
          ))}
      </div>
    </div>
  );
}
