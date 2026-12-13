"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { Category, Character, Hint } from "@/lib/types";
import M3Fonts from "@/components/M3Fonts";

export default function AdminPanelPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategory, setNewCategory] = useState("");

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [newCharName, setNewCharName] = useState("");
  const [newCharImage, setNewCharImage] = useState("");
  const [newCharTier, setNewCharTier] = useState("C");

  const TIERS = ["S+", "S", "S-", "A+", "A", "A-", "B", "C", "D", "F"];

  const [selectedCharacter, setSelectedCharacter] = useState<string | null>(null);
  const [hints, setHints] = useState<Hint[]>([]);
  const [newHintText, setNewHintText] = useState("");
  const [newHintPrice, setNewHintPrice] = useState(3);

  const [error, setError] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    const { data } = await supabase.from("categories").select("*").order("name");
    setCategories((data ?? []) as Category[]);
  }, []);

  const loadCharacters = useCallback(async (categoryId: string) => {
    const { data } = await supabase
      .from("characters")
      .select("*")
      .eq("category_id", categoryId)
      .order("name");
    setCharacters((data ?? []) as Character[]);
  }, []);

  const loadHints = useCallback(async (characterId: string) => {
    const { data } = await supabase
      .from("hints")
      .select("*")
      .eq("character_id", characterId)
      .order("order_index");
    setHints((data ?? []) as Hint[]);
  }, []);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.push("/admin");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", data.session.user.id)
        .single();
      if (!profile?.is_admin) {
        router.push("/admin");
        return;
      }
      setReady(true);
      loadCategories();
    })();
  }, [router, loadCategories]);

  useEffect(() => {
    if (selectedCategory) loadCharacters(selectedCategory);
    setSelectedCharacter(null);
    setHints([]);
  }, [selectedCategory, loadCharacters]);

  useEffect(() => {
    if (selectedCharacter) loadHints(selectedCharacter);
  }, [selectedCharacter, loadHints]);

  async function addCategory() {
    if (!newCategory.trim()) return;
    const { error } = await supabase.from("categories").insert({ name: newCategory.trim() });
    if (error) return setError(error.message);
    setNewCategory("");
    loadCategories();
  }

  async function deleteCategory(id: string) {
    await supabase.from("categories").delete().eq("id", id);
    if (selectedCategory === id) setSelectedCategory(null);
    loadCategories();
  }

  async function addCharacter() {
    if (!selectedCategory || !newCharName.trim()) return;
    const { error } = await supabase.from("characters").insert({
      category_id: selectedCategory,
      name: newCharName.trim(),
      image_url: newCharImage.trim() || null,
      tier: newCharTier,
    });
    if (error) return setError(error.message);
    setNewCharName("");
    setNewCharImage("");
    setNewCharTier("C");
    loadCharacters(selectedCategory);
  }

  async function toggleCharacterActive(c: Character) {
    await supabase.from("characters").update({ is_active: !c.is_active }).eq("id", c.id);
    if (selectedCategory) loadCharacters(selectedCategory);
  }

  async function deleteCharacter(id: string) {
    await supabase.from("characters").delete().eq("id", id);
    if (selectedCharacter === id) setSelectedCharacter(null);
    if (selectedCategory) loadCharacters(selectedCategory);
  }

  async function addHint() {
    if (!selectedCharacter || !newHintText.trim()) return;
    const { error } = await supabase.from("hints").insert({
      character_id: selectedCharacter,
      text: newHintText.trim(),
      price: newHintPrice,
      order_index: hints.length,
    });
    if (error) return setError(error.message);
    setNewHintText("");
    setNewHintPrice(3);
    loadHints(selectedCharacter);
  }

  async function updateHint(id: string, patch: Partial<Hint>) {
    await supabase.from("hints").update(patch).eq("id", id);
    if (selectedCharacter) loadHints(selectedCharacter);
  }

  async function deleteHint(id: string) {
    await supabase.from("hints").delete().eq("id", id);
    if (selectedCharacter) loadHints(selectedCharacter);
  }

  if (!ready) {
    return (
      <>
        <M3Fonts />
        <main className="m3 flex-1 flex items-center justify-center">Yükleniyor...</main>
      </>
    );
  }

  return (
    <>
      <M3Fonts />
      <main className="m3 flex-1 p-6 max-w-6xl mx-auto w-full space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="m3-mono text-xs tracking-widest text-[var(--m3-outline)]">FİŞ #000 · YÖNETİM</span>
            <h1 className="m3-headline text-2xl">Yönetici Paneli</h1>
          </div>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              router.push("/admin");
            }}
            className="text-sm underline text-[var(--m3-on-surface-variant)]"
          >
            Çıkış yap
          </button>
        </div>

        {error && <p className="text-sm text-[var(--m3-error)]">{error}</p>}

        <div className="grid md:grid-cols-3 gap-4">
          {/* Kategoriler */}
          <div className="m3-card p-4 space-y-3">
            <h2 className="font-bold text-sm uppercase tracking-wide text-[var(--m3-on-surface-variant)]">Kategoriler</h2>
            <div className="flex gap-2">
              <input
                className="m3-input flex-1 px-3 py-2 text-sm"
                placeholder="Yeni kategori"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCategory()}
              />
              <button onClick={addCategory} className="m3-btn-primary px-3 text-sm">
                Ekle
              </button>
            </div>
            <div className="space-y-1">
              {categories.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedCategory(c.id)}
                  className={`flex items-center justify-between px-3 py-2 rounded-md cursor-pointer text-sm border transition-colors duration-150 ${
                    selectedCategory === c.id
                      ? "bg-[var(--m3-primary)] text-[var(--m3-on-primary)] border-[var(--m3-primary)]"
                      : "bg-[var(--m3-surface-container)] border-[var(--m3-outline-variant)]"
                  }`}
                >
                  <span>{c.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteCategory(c.id);
                    }}
                    className="text-xs underline opacity-80 hover:opacity-100"
                  >
                    Sil
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Karakterler */}
          <div className="m3-card p-4 space-y-3">
            <h2 className="font-bold text-sm uppercase tracking-wide text-[var(--m3-on-surface-variant)]">Karakterler</h2>
            {!selectedCategory ? (
              <p className="text-sm text-[var(--m3-outline)]">Önce bir kategori seç.</p>
            ) : (
              <>
                <input
                  className="m3-input w-full px-3 py-2 text-sm"
                  placeholder="Karakter adı"
                  value={newCharName}
                  onChange={(e) => setNewCharName(e.target.value)}
                />
                <input
                  className="m3-input w-full px-3 py-2 text-sm"
                  placeholder="Görsel URL (opsiyonel)"
                  value={newCharImage}
                  onChange={(e) => setNewCharImage(e.target.value)}
                />
                <select
                  className="m3-input w-full px-3 py-2 text-sm"
                  value={newCharTier}
                  onChange={(e) => setNewCharTier(e.target.value)}
                >
                  {TIERS.map((t) => (
                    <option key={t} value={t}>
                      Seviye: {t}
                    </option>
                  ))}
                </select>
                <button onClick={addCharacter} className="m3-btn-primary w-full py-2 text-sm">
                  Karakter Ekle
                </button>
                <div className="space-y-1">
                  {characters.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => setSelectedCharacter(c.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded-md cursor-pointer text-sm border transition-colors duration-150 ${
                        selectedCharacter === c.id
                          ? "bg-[var(--m3-primary)] text-[var(--m3-on-primary)] border-[var(--m3-primary)]"
                          : "bg-[var(--m3-surface-container)] border-[var(--m3-outline-variant)]"
                      }`}
                    >
                      <span>{c.name} <span className="opacity-60">({c.tier})</span></span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCharacterActive(c);
                          }}
                          className={`m3-mono text-xs px-2 py-1 rounded border ${
                            c.is_active
                              ? "bg-[var(--m3-primary)] text-[var(--m3-on-primary)] border-[var(--m3-primary)]"
                              : "bg-[var(--m3-surface-lowest)] text-[var(--m3-outline)] border-[var(--m3-outline-variant)]"
                          }`}
                        >
                          {c.is_active ? "Havuzda" : "Pasif"}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteCharacter(c.id);
                          }}
                          className="text-xs underline opacity-80 hover:opacity-100"
                        >
                          Sil
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* İpuçları */}
          <div className="m3-card p-4 space-y-3">
            <h2 className="font-bold text-sm uppercase tracking-wide text-[var(--m3-on-surface-variant)]">İpuçları</h2>
            {!selectedCharacter ? (
              <p className="text-sm text-[var(--m3-outline)]">Önce bir karakter seç.</p>
            ) : (
              <>
                <input
                  className="m3-input w-full px-3 py-2 text-sm"
                  placeholder="İpucu metni"
                  value={newHintText}
                  onChange={(e) => setNewHintText(e.target.value)}
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    className="m3-input m3-mono w-24 px-3 py-2 text-sm"
                    value={newHintPrice}
                    onChange={(e) => setNewHintPrice(Number(e.target.value))}
                  />
                  <button onClick={addHint} className="m3-btn-primary flex-1 py-2 text-sm">
                    İpucu Ekle
                  </button>
                </div>
                <div className="space-y-2">
                  {hints.map((h) => (
                    <div key={h.id} className="rounded-md bg-[var(--m3-surface-container)] border border-[var(--m3-outline-variant)] p-2 space-y-1">
                      <input
                        className="m3-input w-full px-2 py-1 text-xs"
                        value={h.text}
                        onChange={(e) => updateHint(h.id, { text: e.target.value })}
                      />
                      <div className="flex items-center justify-between">
                        <input
                          type="number"
                          className="m3-input m3-mono w-20 px-2 py-1 text-xs"
                          value={h.price}
                          onChange={(e) => updateHint(h.id, { price: Number(e.target.value) })}
                        />
                        <button onClick={() => deleteHint(h.id)} className="text-xs underline text-[var(--m3-error)]">
                          Sil
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
