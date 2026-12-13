"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

/* =====================================================================
   SEVİYE HİYERARŞİSİ — karakterler admin panelinden eklenen "tier" alanına
   göre bu gruplara girer. Karakter eklemek/çıkarmak için admin panelini kullan.
   ===================================================================== */
const TIERS = ["S+", "S", "S-", "A+", "A", "A-", "B", "C", "D", "F"];
const tierRank = (t: string) => TIERS.indexOf(t);

type CharacterDef = { id: string; name: string; tier: string; hints: string[] };

type Slot = { type: "min" | "ex" | "any"; tier?: string; n: number };
type Mode = { name: string; slots: Slot[] };

const min = (tier: string, n: number): Slot => ({ type: "min", tier, n });
const ex = (tier: string, n: number): Slot => ({ type: "ex", tier, n });
const any = (n: number): Slot => ({ type: "any", n });

const ROUND_SIZE = 10;

const MODES: Mode[] = [
  { name: "Klasik Dengeli", slots: [min("S-", 2), min("A-", 4), min("B", 4)] },
  { name: "Süperstar & Kadrosu", slots: [ex("S+", 2), min("A-", 8)] },
  { name: "Tanrılar Savaşı", slots: [ex("S+", 4), min("S-", 6)] },
  { name: "Tek Kaptan", slots: [ex("S+", 1), min("B", 4), any(5)] },
  { name: "Kage & Akatsuki Ligi", slots: [min("A", 6), min("B", 4)] },
  { name: "Rus Ruleti", slots: [ex("S+", 3), min("C", 7)] },
  { name: "Sürpriz Kupon", slots: [min("S-", 1), min("B", 3), any(6)] },
  {
    name: "Merdiven Turnuvası",
    slots: [ex("S+", 1), ex("S", 1), ex("S-", 1), ex("A+", 1), ex("A", 1), ex("A-", 1), ex("B", 2), ex("C", 1), ex("D", 1)],
  },
  { name: "Çift Lider", slots: [min("S", 2), min("A+", 3), min("C", 5)] },
  { name: "Tam Rastgele", slots: [any(10)] },
];

function slotText(slot: Slot) {
  const label = slot.type === "any" ? "Tam Havuz" : slot.type === "ex" ? slot.tier! : `${slot.tier} ve üstü`;
  return `${slot.n} ${label}`;
}

function modeSummary(mode: Mode) {
  return mode.slots.map(slotText).join(" + ");
}

function slotEligible(card: CharacterDef, slot: Slot) {
  if (slot.type === "any") return true;
  if (slot.type === "ex") return card.tier === slot.tier;
  const r = tierRank(card.tier);
  return r !== -1 && r <= tierRank(slot.tier!);
}

function slotWidth(slot: Slot) {
  if (slot.type === "any") return TIERS.length;
  if (slot.type === "ex") return 1;
  return tierRank(slot.tier!) + 1;
}

function randInt(n: number) {
  if (typeof window !== "undefined" && window.crypto && crypto.getRandomValues) {
    const max = 0x100000000;
    const limit = max - (max % n);
    let r;
    do {
      r = crypto.getRandomValues(new Uint32Array(1))[0];
    } while (r >= limit);
    return r % n;
  }
  return Math.floor(Math.random() * n);
}

function fisherYates<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildSelection(mode: Mode, source: CharacterDef[]): CharacterDef[] | null {
  const work = fisherYates([...source]);
  const slots = [...mode.slots].sort((a, b) => slotWidth(a) - slotWidth(b));
  const picked: CharacterDef[] = [];

  for (const slot of slots) {
    const candidates = work.filter((c) => slotEligible(c, slot));
    if (candidates.length < slot.n) return null;
    for (const c of candidates.slice(0, slot.n)) {
      work.splice(work.indexOf(c), 1);
      picked.push(c);
    }
  }
  return fisherYates(picked);
}

function hueOf(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

function tierClass(tier: string) {
  if (!tier) return "tier-low";
  const base = tier.charAt(0).toUpperCase();
  if (base === "S") return tier.endsWith("+") ? "tier-sp" : "tier-s";
  if (base === "A") return "tier-a";
  return "tier-low";
}

function cardBackground(name: string) {
  const h = hueOf(name);
  return `linear-gradient(160deg, hsl(${h} 70% 46%), hsl(${(h + 40) % 360} 60% 16%))`;
}

function pickHintIndex(count: number, excludeIdx = -1) {
  if (count <= 1) return 0;
  let idx;
  do {
    idx = randInt(count);
  } while (idx === excludeIdx);
  return idx;
}

type RoundCard = { character: CharacterDef; revealed: boolean; hintIdx: number };

const CSS = `
.evren-game { background: radial-gradient(1200px 600px at 50% -200px, #1d2440 0%, #0b0d14 60%) fixed, #0b0d14;
  color: #f2f4fa; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  min-height: 100dvh; padding: env(safe-area-inset-top) 14px calc(env(safe-area-inset-bottom) + 220px); }
.evren-game * { box-sizing: border-box; }
.evren-game .wrap { max-width: 520px; margin: 0 auto; }
.evren-game header { text-align: center; padding: 18px 0 6px; }
.evren-game h1 { font-size: 28px; font-weight: 900; letter-spacing: .5px; margin: 0;
  background: linear-gradient(90deg, #ff8a1f, #ff4d5e); -webkit-background-clip: text; background-clip: text; color: transparent; }
.evren-game .sub { color: #8a91a8; font-size: 13px; margin-top: 4px; }
.evren-game .counter { background: #141826; border: 1px solid #23283a; border-radius: 18px; padding: 14px 16px; margin: 14px 0 12px; text-align: center; }
.evren-game .counter .label { font-size: 12px; color: #8a91a8; text-transform: uppercase; letter-spacing: 1.5px; }
.evren-game .counter .value { font-size: 30px; font-weight: 800; margin-top: 2px; }
.evren-game .counter .value span { color: #8a91a8; font-size: 18px; font-weight: 600; }
.evren-game .bar { height: 8px; background: #1d2232; border-radius: 99px; overflow: hidden; margin-top: 10px; }
.evren-game .bar div { height: 100%; background: linear-gradient(90deg, #ff8a1f, #ff4d5e); transition: width .4s ease; }
.evren-game .warn { background: rgba(255, 176, 32, .12); border: 1px solid #ffb020; color: #ffb020; border-radius: 14px;
  padding: 12px 14px; font-size: 14px; margin-bottom: 12px; text-align: center; line-height: 1.4; }
.evren-game .toolbar { display: flex; justify-content: space-between; align-items: center; margin: 6px 4px 10px; font-size: 14px; color: #8a91a8; }
.evren-game .toolbar strong { color: #f2f4fa; }
.evren-game .btn-reset { border: 1px solid #23283a; background: #141826; color: #f2f4fa; font-size: 13px; font-weight: 700;
  padding: 8px 12px; border-radius: 12px; cursor: pointer; }
.evren-game .btn-reset.armed { background: rgba(255, 77, 94, .15); border-color: #ff4d5e; color: #ff4d5e; }
.evren-game .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.evren-game .empty { grid-column: 1 / -1; text-align: center; color: #8a91a8; padding: 44px 16px; border: 1px dashed #23283a; border-radius: 18px; font-size: 15px; line-height: 1.5; }
.evren-game .card { position: relative; aspect-ratio: 3 / 4.2; border-radius: 18px; overflow: hidden; border: 1px solid rgba(255,255,255,.1);
  box-shadow: 0 10px 24px rgba(0,0,0,.45); display: flex; flex-direction: column; justify-content: flex-end; cursor: pointer; user-select: none; }
.evren-game .card::before { content: ""; position: absolute; inset: 0; background: radial-gradient(circle at 50% 30%, rgba(255,255,255,.3), transparent 55%); }
.evren-game .card .init { position: absolute; top: 34%; left: 50%; transform: translate(-50%, -50%); font-size: 84px; font-weight: 900; color: rgba(255,255,255,.2); line-height: 1; }
.evren-game .card .no { position: absolute; top: 10px; left: 10px; z-index: 1; font-size: 11px; font-weight: 800; background: rgba(0,0,0,.45); padding: 3px 8px; border-radius: 99px; }
.evren-game .card .refresh { position: absolute; top: 46px; right: 10px; z-index: 1; width: 30px; height: 30px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.45); font-size: 16px; line-height: 1; }
.evren-game .card .info { position: relative; z-index: 1; padding: 30px 12px 12px; background: linear-gradient(transparent, rgba(0,0,0,.8) 35%); }
.evren-game .card .name { font-weight: 800; font-size: 15px; line-height: 1.2; text-shadow: 0 2px 6px rgba(0,0,0,.5); }
.evren-game .card .hint { margin-top: 6px; font-size: 12.5px; line-height: 1.35; color: #e4e8f5; font-style: italic;
  display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.evren-game .card .hint.fade { animation: evrenFadeIn .35s ease; }
@keyframes evrenFadeIn { from { opacity: 0; } to { opacity: 1; } }
.evren-game .badge { position: absolute; top: 10px; right: 10px; z-index: 2; font-size: 12px; font-weight: 900; letter-spacing: .5px;
  padding: 4px 10px; border-radius: 99px; border: 1px solid rgba(255,255,255,.25); box-shadow: 0 2px 8px rgba(0,0,0,.4); }
.evren-game .badge.tier-sp { background: linear-gradient(90deg, #ffd54a, #ff4d5e); color: #2a0a0a; border-color: #ffe68a; box-shadow: 0 0 14px rgba(255,213,74,.75); }
.evren-game .badge.tier-s { background: linear-gradient(90deg, #8e5cff, #ff8a1f); color: #fff; }
.evren-game .badge.tier-a { background: linear-gradient(90deg, #3aa0ff, #3ddc97); color: #06121f; }
.evren-game .badge.tier-low { background: #2a3044; color: #c4cadc; border-color: #3a4156; box-shadow: none; }
.evren-game .card.hidden .badge { display: none; }
.evren-game .card.hidden { background: linear-gradient(160deg, #262d46, #121624); border-color: #23283a; justify-content: center; align-items: center; }
.evren-game .card.hidden::before { background: radial-gradient(circle at 50% 35%, rgba(255,138,31,.18), transparent 60%); }
.evren-game .card.hidden .init, .evren-game .card.hidden .info, .evren-game .card.hidden .refresh { display: none; }
.evren-game .card.hidden .no { top: 50%; left: 50%; transform: translate(-50%, -50%); font-size: 0; font-weight: 900; background: none; padding: 0; color: rgba(255,255,255,.25); }
.evren-game .card.hidden .no::before { content: "?"; font-size: 40px; }
.evren-game .card.open { animation: evrenFlip .55s cubic-bezier(.2,.8,.3,1) both; }
@keyframes evrenFlip { from { opacity: 0; transform: perspective(800px) rotateY(90deg) scale(.95); } to { opacity: 1; transform: none; } }
.evren-game .actions { position: fixed; left: 0; right: 0; bottom: 0; padding: 14px 14px calc(12px + env(safe-area-inset-bottom));
  background: linear-gradient(transparent, #0b0d14 30%); }
.evren-game .actions .inner { max-width: 520px; margin: 0 auto; }
.evren-game .modes { display: flex; gap: 8px; overflow-x: auto; padding: 2px 2px 8px; scrollbar-width: none; }
.evren-game .modes::-webkit-scrollbar { display: none; }
.evren-game .chip { flex: 0 0 auto; min-height: 42px; padding: 9px 13px; border-radius: 14px; border: 1px solid #23283a;
  background: #141826; color: #f2f4fa; font-size: 13px; font-weight: 700; white-space: nowrap; cursor: pointer; }
.evren-game .chip .n { color: #ff8a1f; margin-right: 6px; }
.evren-game .chip.active { border-color: #ff8a1f; background: linear-gradient(90deg, rgba(255,138,31,.22), rgba(255,77,94,.22)); }
.evren-game .chip:disabled { opacity: .5; cursor: not-allowed; }
.evren-game .rule { background: #141826; border: 1px solid #23283a; border-radius: 14px; padding: 9px 12px; font-size: 13px;
  text-align: center; color: #8a91a8; margin-bottom: 10px; line-height: 1.4; }
.evren-game .rule strong { color: #f2f4fa; }
.evren-game .btn-draw { width: 100%; min-height: 60px; border: 0; border-radius: 18px; font-size: 18px; font-weight: 900;
  color: #fff; cursor: pointer; background: linear-gradient(90deg, #ff8a1f, #ff4d5e); box-shadow: 0 10px 24px rgba(255,77,94,.35); }
.evren-game .btn-draw:disabled { background: #2a3044; color: #6b7289; box-shadow: none; cursor: not-allowed; }
@media (min-width: 640px) { .evren-game .grid { grid-template-columns: repeat(4, 1fr); } }
`;

export default function GameClient() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pool, setPool] = useState<CharacterDef[]>([]);
  const allCharacters = useRef<CharacterDef[]>([]);
  const [round, setRound] = useState<RoundCard[]>([]);
  const [roundNo, setRoundNo] = useState(0);
  const [currentMode, setCurrentMode] = useState(0);
  const [resetArmed, setResetArmed] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("characters")
        .select("id,name,tier,hints(text,order_index)")
        .eq("is_active", true);

      if (error) {
        setLoadError(error.message);
        setLoading(false);
        return;
      }

      const chars: CharacterDef[] = (data ?? []).map((c) => {
        const rawHints = (c.hints as unknown as { text: string; order_index: number }[]) ?? [];
        const sorted = [...rawHints].sort((a, b) => a.order_index - b.order_index);
        return { id: c.id, name: c.name, tier: c.tier || "C", hints: sorted.map((h) => h.text) };
      });

      allCharacters.current = chars;
      setPool(fisherYates([...chars]));
      setLoading(false);
    })();
  }, []);

  const total = allCharacters.current.length;
  const revealedCount = round.filter((c) => c.revealed).length;
  const turnOpen = round.length > 0 && revealedCount < round.length;

  const modeOk = useMemo(() => {
    return (idx: number) => buildSelection(MODES[idx], pool) !== null;
  }, [pool]);

  function disarmReset() {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    setResetArmed(false);
  }

  function resetPool() {
    disarmReset();
    setPool(fisherYates([...allCharacters.current]));
    setRound([]);
    setRoundNo(0);
  }

  function drawRound() {
    if (turnOpen || !modeOk(currentMode)) return;
    const picked = buildSelection(MODES[currentMode], pool);
    if (!picked) return;
    const pickedIds = new Set(picked.map((c) => c.id));
    setPool((prev) => prev.filter((c) => !pickedIds.has(c.id)));
    setRound(picked.map((c) => ({ character: c, revealed: false, hintIdx: 0 })));
    setRoundNo((n) => n + 1);
  }

  function revealCard(index: number) {
    setRound((prev) => {
      const card = prev[index];
      if (!card || card.revealed) return prev;
      const next = [...prev];
      next[index] = { ...card, revealed: true, hintIdx: pickHintIndex(card.character.hints.length) };
      return next;
    });
  }

  function revealNext() {
    const idx = round.findIndex((c) => !c.revealed);
    if (idx !== -1) revealCard(idx);
  }

  function cycleHint(index: number) {
    setRound((prev) => {
      const card = prev[index];
      if (!card || !card.revealed) return prev;
      const next = [...prev];
      next[index] = { ...card, hintIdx: pickHintIndex(card.character.hints.length, card.hintIdx) };
      return next;
    });
  }

  function onCardClick(index: number) {
    const card = round[index];
    if (!card) return;
    if (!card.revealed) revealCard(index);
    else cycleHint(index);
  }

  function onMainButton() {
    if (turnOpen) revealNext();
    else drawRound();
  }

  function onResetClick() {
    if (!resetArmed) {
      setResetArmed(true);
      resetTimerRef.current = setTimeout(disarmReset, 3000);
    } else {
      resetPool();
    }
  }

  function selectMode(idx: number) {
    if (turnOpen) return;
    setCurrentMode(idx);
  }

  if (loading) {
    return (
      <div className="evren-game">
        <style>{CSS}</style>
        <div className="wrap">
          <header>
            <h1>20 TL OYUNU</h1>
            <div className="sub">Yükleniyor...</div>
          </header>
        </div>
      </div>
    );
  }

  if (loadError || total === 0) {
    return (
      <div className="evren-game">
        <style>{CSS}</style>
        <div className="wrap">
          <header>
            <h1>20 TL OYUNU</h1>
          </header>
          <div className="warn">
            {loadError ?? "Henüz aktif karakter yok. Admin panelinden karakter ekleyip aktif hale getir."}
          </div>
        </div>
      </div>
    );
  }

  const mode = MODES[currentMode];
  const ok = modeOk(currentMode);

  return (
    <div className="evren-game">
      <style>{CSS}</style>
      <div className="wrap">
        <header>
          <h1>20 TL OYUNU</h1>
          <div className="sub">Her tur 10 benzersiz karakter · Kartlara dokun, ipucu değişsin</div>
        </header>

        <section className="counter">
          <div className="label">Havuz Durumu</div>
          <div className="value">
            Kalan Karakter: <span>{pool.length} / {total}</span>
          </div>
          <div className="bar">
            <div style={{ width: `${total ? (pool.length / total) * 100 : 0}%` }} />
          </div>
        </section>

        {!ok && (
          <div className="warn">
            {pool.length === 0
              ? 'Havuz tamamen boşaldı. Yeni bir oyun için "Havuzu Sıfırla" butonuna bas.'
              : "Bu mod için havuzda yeterli seviyede karakter kalmadı; mod değiştir veya havuzu sıfırla."}
          </div>
        )}

        <div className="toolbar">
          <div>
            Tur: <strong>{roundNo}</strong>
          </div>
          <button className={`btn-reset ${resetArmed ? "armed" : ""}`} onClick={onResetClick}>
            {resetArmed ? "Emin misin? Tekrar bas" : "Havuzu Sıfırla (Yeni Oyun)"}
          </button>
        </div>

        <div className="grid">
          {round.length === 0 ? (
            <div className="empty">
              Hazırsan aşağıdaki butona bas.
              <br />
              10 karakter kapalı kartlar halinde gelecek, sen tek tek açacaksın.
            </div>
          ) : (
            round.map((card, i) => (
              <div
                key={card.character.id}
                className={`card ${card.revealed ? "open" : "hidden"}`}
                style={card.revealed ? { background: cardBackground(card.character.name) } : undefined}
                onClick={() => onCardClick(i)}
              >
                <span className="no">#{i + 1}</span>
                <div className="init">{card.character.name.charAt(0).toUpperCase()}</div>
                <div className={`badge ${tierClass(card.character.tier)}`}>{card.character.tier}</div>
                <div className="refresh">↻</div>
                <div className="info">
                  <div className="name">{card.character.name}</div>
                  <div className="hint fade" key={card.hintIdx}>
                    {card.revealed ? card.character.hints[card.hintIdx] || "İpucu yok" : ""}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="actions">
        <div className="inner">
          <div className="modes">
            {MODES.map((m, i) => (
              <button
                key={m.name}
                className={`chip ${i === currentMode ? "active" : ""}`}
                disabled={turnOpen}
                onClick={() => selectMode(i)}
              >
                <span className="n">{i + 1}</span>
                {m.name}
              </button>
            ))}
          </div>
          <div className="rule">
            {currentMode + 1}) <strong>{mode.name}</strong>
            <br />
            {modeSummary(mode)}
          </div>
          <button className="btn-draw" disabled={!turnOpen && !ok} onClick={onMainButton}>
            {turnOpen ? `Sıradaki Karakteri Aç (${revealedCount + 1}/${ROUND_SIZE})` : ok ? "10 Karakter Çek" : "Mod Kilitli"}
          </button>
        </div>
      </div>
    </div>
  );
}
