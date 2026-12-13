import { Suspense } from "react";
import LobbyClient from "./LobbyClient";

export default function LobbyPage() {
  return (
    <Suspense fallback={<main className="flex-1 flex items-center justify-center">Yükleniyor...</main>}>
      <LobbyClient />
    </Suspense>
  );
}
