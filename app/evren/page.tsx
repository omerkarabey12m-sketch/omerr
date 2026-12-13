"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import TemporalLoom from "@/components/ui/temporal-loom";
import { SmokeLogin } from "@/components/ui/smoke-login";

const TRAVEL_MS = 2800;
const FLASH_MS = 1200;
const SHOW_FORM_AT_MS = FLASH_MS * 0.15;
const ENTERED_KEY = "evren_entered";

function isHardReload(): boolean {
  const entries = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  return entries[0]?.type === "reload";
}

export default function EvrenPage() {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [flashKey, setFlashKey] = useState<number | null>(null);
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (isHardReload() && sessionStorage.getItem(ENTERED_KEY) === "1") {
      triggeredRef.current = true;
      setShowForm(true);
    }
  }, []);

  function reveal() {
    sessionStorage.setItem(ENTERED_KEY, "1");
    setFlashKey(Date.now());
    setTimeout(() => setShowForm(true), SHOW_FORM_AT_MS);
  }

  function handleSurge() {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setTimeout(reveal, TRAVEL_MS);
  }

  return (
    <>
      <TemporalLoom className="h-dvh w-full" title="Evren" showControls onSurge={handleSurge} />

      {showForm && (
        <div className="fixed inset-0 z-10">
          <SmokeLogin
            brand="20 TL Oyunu"
            title="Deneme 5"
            caption="Oç Emre"
            adminHref="/admin"
            defaultTheme="light"
            onSubmit={() => {
              router.push("/giris");
            }}
          />
        </div>
      )}

      {flashKey !== null && (
        <div
          key={flashKey}
          className="screen-flash-active fixed inset-0 z-20 bg-white pointer-events-none"
          onAnimationEnd={() => setFlashKey(null)}
        />
      )}
    </>
  );
}
