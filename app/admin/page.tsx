"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import M3Fonts from "@/components/M3Fonts";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", data.user.id)
        .single();

      if (!profile?.is_admin) {
        await supabase.auth.signOut();
        throw new Error("Bu hesap yönetici değil.");
      }

      router.push("/admin/panel");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Giriş başarısız");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <M3Fonts />
      <main className="m3 flex-1 flex items-center justify-center p-6">
        <div className="m3-card w-full max-w-sm p-8 space-y-4">
          <span className="m3-mono text-xs tracking-widest text-[var(--m3-outline)]">FİŞ #000 · YÖNETİM</span>
          <h1 className="m3-headline text-2xl">Yönetici Girişi</h1>
          <input
            className="m3-input w-full px-4 py-2.5"
            placeholder="E-posta (kullanıcı adı)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            className="m3-input w-full px-4 py-2.5"
            placeholder="Şifre"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleLogin()}
          />
          {error && <p className="text-sm text-[var(--m3-error)]">{error}</p>}
          <button
            disabled={loading}
            onClick={handleLogin}
            className="m3-btn-primary group flex w-full items-center justify-center gap-2 py-3"
          >
            {loading ? (
              <LoaderCircle className="size-[18px] animate-spin" />
            ) : (
              <>
                Giriş Yap
                <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </>
            )}
          </button>
        </div>
      </main>
    </>
  );
}
