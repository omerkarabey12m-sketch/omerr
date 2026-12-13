"use client";

import GirisForm from "@/components/GirisForm";
import M3Fonts from "@/components/M3Fonts";

export default function GirisPage() {
  return (
    <>
      <M3Fonts />
      <main className="m3 flex-1 flex items-center justify-center p-6">
        <GirisForm />
      </main>
    </>
  );
}
