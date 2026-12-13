"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { ensurePlayerSession, supabase } from "@/lib/supabase";
import type {
  Room,
  Player,
  RoundRow,
  RoundPlayer,
  HintPrice,
  Purchase,
  Character,
  Hint,
} from "@/lib/types";
import HintCard from "@/components/HintCard";
import ScoreBoard from "@/components/ScoreBoard";
import Podium from "@/components/Podium";

export default function GameClient() {
  const { code } = useParams<{ code: string }>();
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [myAuthUid, setMyAuthUid] = useState<string | null>(null);
  const [round, setRound] = useState<RoundRow | null>(null);
  const [roundPlayers, setRoundPlayers] = useState<Record<string, RoundPlayer>>({});
  const [hintPrices, setHintPrices] = useState<HintPrice[]>([]);
  const [myHints, setMyHints] = useState<Record<string, string>>({});
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [revealedCharacter, setRevealedCharacter] = useState<Character | null>(null);
  const [revealedHints, setRevealedHints] = useState<Hint[]>([]);
  const [guessText, setGuessText] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const me = players.find((p) => p.auth_uid === myAuthUid);
  const myRoundPlayer = me ? roundPlayers[me.id] : undefined;

  const loadRoom = useCallback(async () => {
    const { data } = await supabase.from("rooms").select("*").eq("code", code).single();
    if (data) setRoom(data as Room);
  }, [code]);

  const loadPlayers = useCallback(async (roomId: string) => {
    const { data } = await supabase.from("players").select("*").eq("room_id", roomId).order("created_at");
    setPlayers((data ?? []) as Player[]);
  }, []);

  const loadRound = useCallback(async (roomId: string, roundNumber: number) => {
    const { data } = await supabase
      .from("rounds")
      .select("*")
      .eq("room_id", roomId)
      .eq("round_number", roundNumber)
      .maybeSingle();
    setRound((data as RoundRow) ?? null);
  }, []);

  const loadRoundPlayers = useCallback(async (roundId: string) => {
    const { data } = await supabase.from("round_players").select("*").eq("round_id", roundId);
    const map: Record<string, RoundPlayer> = {};
    for (const rp of (data ?? []) as RoundPlayer[]) map[rp.player_id] = rp;
    setRoundPlayers(map);
  }, []);

  const loadHintPrices = useCallback(async (characterId: string) => {
    const { data } = await supabase
      .from("hint_prices")
      .select("*")
      .eq("character_id", characterId)
      .order("order_index");
    setHintPrices((data ?? []) as HintPrice[]);
  }, []);

  const loadMyHints = useCallback(async (roundId: string, playerId: string) => {
    const { data: purchased } = await supabase
      .from("purchases")
      .select("hint_id")
      .eq("round_id", roundId)
      .eq("player_id", playerId);
    const ids = (purchased ?? []).map((p) => p.hint_id);
    if (ids.length === 0) {
      setMyHints({});
      return;
    }
    const { data: hints } = await supabase.from("hints").select("id,text").in("id", ids);
    const map: Record<string, string> = {};
    for (const h of hints ?? []) map[h.id] = h.text;
    setMyHints(map);
  }, []);

  const loadPurchases = useCallback(async (roundId: string) => {
    const { data } = await supabase.from("purchases").select("*").eq("round_id", roundId);
    setPurchases((data ?? []) as Purchase[]);
  }, []);

  const loadReveal = useCallback(async (characterId: string) => {
    const { data: character } = await supabase.from("characters").select("*").eq("id", characterId).single();
    setRevealedCharacter((character as Character) ?? null);
    const { data: hints } = await supabase
      .from("hints")
      .select("id,character_id,text,price,order_index")
      .eq("character_id", characterId)
      .order("order_index");
    setRevealedHints((hints ?? []) as Hint[]);
  }, []);

  // ilk yükleme + oturum
  useEffect(() => {
    (async () => {
      const session = await ensurePlayerSession();
      setMyAuthUid(session?.user.id ?? null);
      await loadRoom();
    })();
  }, [loadRoom]);

  // oda bağımlı yüklemeler
  useEffect(() => {
    if (!room) return;
    loadPlayers(room.id);
    if (room.current_round_number > 0) {
      loadRound(room.id, room.current_round_number);
    }
  }, [room?.id, room?.current_round_number, loadPlayers, loadRound]);

  // tur bağımlı yüklemeler
  useEffect(() => {
    if (!round) return;
    setRevealedCharacter(null);
    setRevealedHints([]);
    setMessage(null);
    setGuessText("");
    loadRoundPlayers(round.id);
    loadHintPrices(round.character_id);
    loadPurchases(round.id);
    if (me) loadMyHints(round.id, me.id);
    if (round.status === "revealed") loadReveal(round.character_id);
  }, [round?.id, round?.status, me?.id, loadRoundPlayers, loadHintPrices, loadPurchases, loadMyHints, loadReveal]);

  // realtime: oda + oyuncular
  useEffect(() => {
    if (!room) return;
    const channel = supabase
      .channel(`room-${room.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `id=eq.${room.id}` }, loadRoom)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `room_id=eq.${room.id}` },
        () => loadPlayers(room.id)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rounds", filter: `room_id=eq.${room.id}` },
        () => loadRound(room.id, room.current_round_number)
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.id]);

  // realtime: tur detayları
  useEffect(() => {
    if (!round) return;
    const channel = supabase
      .channel(`round-${round.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "round_players", filter: `round_id=eq.${round.id}` },
        () => loadRoundPlayers(round.id)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "purchases", filter: `round_id=eq.${round.id}` },
        () => loadPurchases(round.id)
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rounds", filter: `id=eq.${round.id}` },
        (payload) => {
          const updated = payload.new as RoundRow;
          setRound(updated);
          if (updated.status === "revealed") loadReveal(updated.character_id);
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round?.id]);

  async function buyHint(hintId: string) {
    setError(null);
    const { data, error } = await supabase.rpc("buy_hint", { p_hint_id: hintId });
    if (error) {
      setError(error.message);
      return;
    }
    setMyHints((prev) => ({ ...prev, [hintId]: data as string }));
  }

  async function submitGuess() {
    if (!round || !guessText.trim()) return;
    setError(null);
    const { data, error } = await supabase.rpc("submit_guess", {
      p_round_id: round.id,
      p_guess_text: guessText.trim(),
    });
    if (error) {
      setError(error.message);
      return;
    }
    const result = Array.isArray(data) ? data[0] : data;
    if (result?.is_correct) {
      setMessage(`Doğru! +${result.score_earned} puan kazandın.`);
    } else {
      setMessage("Yanlış tahmin, bütçenden ceza düşüldü.");
    }
    setGuessText("");
  }

  async function passRound() {
    if (!round) return;
    await supabase.rpc("pass_round", { p_round_id: round.id });
  }

  async function forceReveal() {
    if (!round) return;
    await supabase.rpc("force_reveal_round", { p_round_id: round.id });
  }

  async function nextRound() {
    if (!room) return;
    await supabase.rpc("next_round", { p_room_id: room.id });
  }

  if (!room) return <main className="flex-1 flex items-center justify-center">Yükleniyor...</main>;

  if (room.status === "finished") {
    return <Podium players={players} />;
  }

  if (!round) return <main className="flex-1 flex items-center justify-center">Tur hazırlanıyor...</main>;

  const finished = myRoundPlayer?.is_finished ?? false;
  const allFinished = players.length > 0 && players.every((p) => roundPlayers[p.id]?.is_finished);

  return (
    <main className="flex-1 p-4 md:p-8 grid md:grid-cols-[1fr_320px] gap-6 max-w-6xl mx-auto w-full">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">
            Tur {round.round_number} / {room.total_rounds}
          </h2>
          <span className="text-sm text-gray-400">Oda: {room.code}</span>
        </div>

        {round.status === "active" ? (
          <>
            <div className="card p-4 flex items-center justify-between">
              <span className="text-sm text-gray-400">Bakiyen</span>
              <span className="text-2xl font-black text-[var(--money)]">{myRoundPlayer?.balance ?? 0} TL</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {hintPrices.map((h, i) => (
                <HintCard
                  key={h.id}
                  index={i + 1}
                  price={h.price}
                  text={myHints[h.id] ?? null}
                  balance={myRoundPlayer?.balance ?? 0}
                  disabled={finished}
                  onBuy={() => buyHint(h.id)}
                />
              ))}
            </div>

            {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
            {message && <p className="text-sm neon-text">{message}</p>}

            {!finished ? (
              <div className="flex gap-2">
                <input
                  value={guessText}
                  onChange={(e) => setGuessText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submitGuess()}
                  placeholder="Karakterin adını yaz..."
                  className="flex-1 rounded-lg bg-black/30 border border-[var(--border)] px-4 py-3"
                />
                <button onClick={submitGuess} className="btn-primary rounded-lg px-6 font-bold">
                  Tahmin Et
                </button>
                <button onClick={passRound} className="rounded-lg px-4 border border-[var(--border)]">
                  Pas Geç
                </button>
              </div>
            ) : (
              <p className="text-sm text-gray-400">Bu tur için işin bitti, diğer oyuncular bekleniyor...</p>
            )}

            {me?.is_host && !allFinished && (
              <button onClick={forceReveal} className="text-xs text-gray-500 underline">
                Turu zorla bitir
              </button>
            )}
          </>
        ) : (
          <div className="card p-6 space-y-4 text-center">
            {revealedCharacter?.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={revealedCharacter.image_url}
                alt={revealedCharacter.name}
                className="mx-auto max-h-64 rounded-xl"
              />
            )}
            <h3 className="text-2xl font-black neon-text">{revealedCharacter?.name ?? "..."}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
              {revealedHints.map((h, i) => (
                <div key={h.id} className="hint-card p-3 text-sm">
                  <span className="text-xs text-gray-500">#{i + 1} · {h.price} TL</span>
                  <p>{h.text}</p>
                </div>
              ))}
            </div>
            {me?.is_host && (
              <button onClick={nextRound} className="btn-primary rounded-lg px-6 py-3 font-bold">
                {round.round_number >= room.total_rounds ? "Sonuçları Göster" : "Sonraki Tur"}
              </button>
            )}
          </div>
        )}
      </div>

      <ScoreBoard players={players} roundPlayers={roundPlayers} purchases={purchases} meId={me?.id} />
    </main>
  );
}
