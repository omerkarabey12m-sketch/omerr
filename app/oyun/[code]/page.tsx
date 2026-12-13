import { Suspense } from "react";
import GameClient from "./GameClient";

export default function GamePage() {
  return (
    <Suspense fallback={<main className="flex-1 flex items-center justify-center">Yükleniyor...</main>}>
      <GameClient />
    </Suspense>
  );
}
