"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { ensurePlayerSession, supabase } from "@/lib/supabase";
import type { Category } from "@/lib/types";

export default function GirisForm() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<"join" | "create">("join");
  const [nickname, setNickname] = useState("");
  const [code, setCode] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [totalRounds, setTotalRounds] = useState(5);
  const [revealMode, setRevealMode] = useState<"first_correct_ends_round" | "all_players_end_round">(
    "all_players_end_round"
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rise = (i: number) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: "blur(8px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { duration: 0.7, delay: 0.1 + i * 0.06, ease: [0.22, 1, 0.36, 1] as const },
  });

  useEffect(() => {
    if (mode === "create") {
      supabase
        .from("categories")
        .select("id,name")
        .then(({ data }) => setCategories(data ?? []));
    }
  }, [mode]);

  async function handleJoin() {
    setError(null);
    if (!nickname.trim() || !code.trim()) {
      setError("Takma ad ve oda kodu gerekli.");
      return;
    }
    setLoading(true);
    try {
      await ensurePlayerSession();
      const { error } = await supabase.rpc("join_room", {
        p_code: code.trim(),
        p_nickname: nickname.trim(),
      });
      if (error) throw error;
      router.push(`/oda/${code.trim()}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : (e as { message?: string })?.message ?? "Katılım başarısız");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate() {
    setError(null);
    if (!nickname.trim()) {
      setError("Takma ad gerekli.");
      return;
    }
    if (selectedCategories.length === 0) {
      setError("En az bir kategori seç.");
      return;
    }
    setLoading(true);
    try {
      await ensurePlayerSession();
      const { data, error } = await supabase.rpc("create_room", {
        p_nickname: nickname.trim(),
        p_total_rounds: totalRounds,
        p_category_ids: selectedCategories,
        p_reveal_mode: revealMode,
      });
      if (error) throw error;
      router.push(`/oda/${data.code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Oda kurulamadı");
    } finally {
      setLoading(false);
    }
  }

  function toggleCategory(id: string) {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  }

  return (
    <div className="m3-card relative overflow-hidden w-full max-w-md p-8 space-y-6">
      <motion.div {...rise(0)} className="text-center space-y-1">
        <span className="m3-mono text-xs tracking-widest text-[var(--m3-outline)]">FİŞ #001 · 20 TL OYUNU</span>
        <h1 className="m3-headline text-3xl">20 TL Oyunu</h1>
        <p className="text-sm text-[var(--m3-on-surface-variant)]">Karakteri bul, bütçeni akıllı harca.</p>
      </motion.div>

      <motion.div {...rise(1)} className="flex rounded-md overflow-hidden border-2 border-[var(--m3-primary)]">
        <button
          className={`flex-1 py-2 text-sm font-semibold transition-colors duration-150 ${
            mode === "join" ? "bg-[var(--m3-primary)] text-[var(--m3-on-primary)]" : "bg-[var(--m3-surface-lowest)]"
          }`}
          onClick={() => setMode("join")}
        >
          Odaya Katıl
        </button>
        <button
          className={`flex-1 py-2 text-sm font-semibold transition-colors duration-150 ${
            mode === "create" ? "bg-[var(--m3-primary)] text-[var(--m3-on-primary)]" : "bg-[var(--m3-surface-lowest)]"
          }`}
          onClick={() => setMode("create")}
        >
          Oda Kur
        </button>
      </motion.div>

      <motion.div {...rise(2)}>
        <input
          className="m3-input w-full px-4 py-2.5"
          placeholder="Takma Adın"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={20}
        />
      </motion.div>

      <motion.div {...rise(3)}>
        {mode === "join" ? (
          <input
            className="m3-input m3-mono w-full px-4 py-2.5 tracking-widest text-center"
            placeholder="ODA KODU"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={5}
          />
        ) : (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-[var(--m3-on-surface-variant)]">Kategoriler</label>
              <div className="flex flex-wrap gap-2 mt-1">
                {categories.length === 0 && (
                  <span className="text-xs text-[var(--m3-outline)]">Admin panelinden kategori eklenmeli.</span>
                )}
                {categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => toggleCategory(c.id)}
                    aria-pressed={selectedCategories.includes(c.id)}
                    className="m3-chip px-3 py-1 text-sm"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="text-xs text-[var(--m3-on-surface-variant)]">Tur Sayısı</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={totalRounds}
                  onChange={(e) => setTotalRounds(Number(e.target.value))}
                  className="m3-input w-full px-3 py-2"
                />
              </div>
              <div className="flex-1">
                <label className="text-xs text-[var(--m3-on-surface-variant)]">Tur Bitişi</label>
                <select
                  value={revealMode}
                  onChange={(e) => setRevealMode(e.target.value as typeof revealMode)}
                  className="m3-input w-full px-3 py-2"
                >
                  <option value="all_players_end_round">Herkes bitirince</option>
                  <option value="first_correct_ends_round">İlk bilen biter</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </motion.div>

      {error && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-[var(--m3-error)]">
          {error}
        </motion.p>
      )}

      <motion.div {...rise(4)}>
        <button
          disabled={loading}
          onClick={mode === "join" ? handleJoin : handleCreate}
          className="m3-btn-primary group flex w-full items-center justify-center gap-2 py-3"
        >
          {loading ? (
            <LoaderCircle className="size-[18px] animate-spin" />
          ) : (
            <>
              {mode === "join" ? "Katıl" : "Oda Kur"}
              <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </motion.div>

      <motion.p {...rise(5)} className="text-center text-xs text-[var(--m3-outline)]">
        Yöneticiysen <a href="/admin" className="underline font-semibold text-[var(--m3-on-bg)]">buradan giriş yap</a>
      </motion.p>
    </div>
  );
}
