"use client";

import MetroHero from "@/components/ui/scroll-locked-video-hero";

export default function LandingPage() {
  return (
    <MetroHero
      title="Hoş geldin Keremim"
      ctaLabel="Evrene Geçiş Yap"
      onCtaClick={() => {
        window.location.assign("/evren");
      }}
    />
  );
}
