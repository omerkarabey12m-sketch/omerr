"use client";

import type { Player } from "@/lib/types";

export default function Podium({ players }: { players: Player[] }) {
  const ranked = [...players].sort((a, b) => b.total_score - a.total_score);
  const medals = ["🥇", "🥈", "🥉"];

  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="card w-full max-w-md p-8 space-y-4 text-center">
        <h1 className="text-3xl font-black neon-text">Oyun Bitti!</h1>
        <div className="space-y-2">
          {ranked.map((p, i) => (
            <div
              key={p.id}
              className={`flex items-center justify-between px-4 py-3 rounded-lg ${
                i === 0 ? "bg-[var(--neon)]/30 border border-[var(--neon)]" : "bg-white/5"
              }`}
            >
              <span className="font-semibold">
                {medals[i] ?? `${i + 1}.`} {p.nickname}
              </span>
              <span className="font-black">{p.total_score} puan</span>
            </div>
          ))}
        </div>
        <a href="/giris" className="btn-primary inline-block rounded-lg px-6 py-3 font-bold mt-4">
          Yeni Oyun
        </a>
      </div>
    </main>
  );
}
