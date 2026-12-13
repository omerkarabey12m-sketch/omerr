"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { ensurePlayerSession, supabase } from "@/lib/supabase";
import type { Player, Room } from "@/lib/types";

export default function LobbyClient() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [myAuthUid, setMyAuthUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: roomData } = await supabase
      .from("rooms")
      .select("*")
      .eq("code", code)
      .single();
    if (!roomData) return;
    setRoom(roomData as Room);
    const { data: playerData } = await supabase
      .from("players")
      .select("*")
      .eq("room_id", roomData.id)
      .order("created_at");
    setPlayers((playerData ?? []) as Player[]);
  }, [code]);

  useEffect(() => {
    (async () => {
      const session = await ensurePlayerSession();
      setMyAuthUid(session?.user.id ?? null);
      await load();
    })();
  }, [load]);

  useEffect(() => {
    if (!room) return;
    if (room.status === "playing") {
      router.push(`/oyun/${code}`);
    }
  }, [room, code, router]);

  useEffect(() => {
    if (!room) return;
    const channel = supabase
      .channel(`lobby-${room.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `room_id=eq.${room.id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `id=eq.${room.id}` }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.id]);

  const me = players.find((p) => p.auth_uid === myAuthUid);

  async function toggleReady() {
    if (!room) return;
    const { error } = await supabase.rpc("toggle_ready", { p_room_id: room.id });
    if (error) setError(error.message);
  }

  async function startGame() {
    if (!room) return;
    const { error } = await supabase.rpc("start_game", { p_room_id: room.id });
    if (error) setError(error.message);
  }

  if (!room) {
    return <main className="flex-1 flex items-center justify-center">Oda yükleniyor...</main>;
  }

  const allReady = players.length > 0 && players.every((p) => p.is_ready);

  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="card w-full max-w-lg p-8 space-y-6">
        <div className="text-center">
          <p className="text-xs text-gray-400">ODA KODU</p>
          <p className="text-4xl font-black tracking-widest neon-text">{room.code}</p>
          <p className="text-xs text-gray-500 mt-1">
            {room.total_rounds} tur · {room.reveal_mode === "first_correct_ends_round" ? "İlk bilen biter" : "Herkes bitirince"}
          </p>
        </div>

        <div className="space-y-2">
          {players.map((p) => (
            <div key={p.id} className="flex items-center justify-between card px-4 py-2">
              <span className="font-semibold">
                {p.nickname} {p.is_host && <span className="text-xs text-[var(--neon-2)]">(kurucu)</span>}
              </span>
              <span className={`text-sm font-bold ${p.is_ready ? "text-[var(--money)]" : "text-gray-500"}`}>
                {p.is_ready ? "HAZIR" : "Bekliyor"}
              </span>
            </div>
          ))}
        </div>

        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

        <button onClick={toggleReady} className="w-full rounded-lg py-3 font-bold border border-[var(--border)]">
          {me?.is_ready ? "Hazır Değilim" : "Hazırım"}
        </button>

        {me?.is_host && (
          <button
            onClick={startGame}
            disabled={!allReady}
            className="btn-primary w-full rounded-lg py-3 font-bold"
          >
            Oyunu Başlat
          </button>
        )}
      </div>
    </main>
  );
}
