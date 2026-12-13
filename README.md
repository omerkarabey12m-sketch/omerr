# 20 TL Karakter Tahmin Oyunu

Next.js (App Router) + Supabase (Postgres + Realtime + Auth) ile çok oyunculu karakter tahmin oyunu.

## Kurulum

1. **Supabase projesi aç** → supabase.com, yeni proje oluştur.
2. **Şemayı çalıştır** → Supabase Dashboard → SQL Editor → `supabase/schema.sql` dosyasının tamamını yapıştır, çalıştır.
3. **Anonim girişi aç** → Dashboard → Authentication → Sign In / Providers → **Anonymous Sign-Ins** → Enable. (Oyuncular kayıt olmadan oynar, güvenlik RLS + anonim auth.uid() ile sağlanır.)
4. **Admin kullanıcısı oluştur** → Dashboard → Authentication → Users → "Add user" → e-posta + şifre gir (bu, `/admin` girişindeki "kullanıcı adı/şifre"dir). Sonra SQL Editor'da:
   ```sql
   update public.profiles set is_admin = true where id = '<oluşturulan user uuid>';
   ```
5. **Ortam değişkenleri** → `.env.local.example` dosyasını `.env.local` olarak kopyala, Supabase Dashboard → Settings → API'den doldur:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ```
6. **Çalıştır**:
   ```bash
   npm install
   npm run dev
   ```

## Akış

- `/` → giriş hero ekranı (video + "Evrene Geçiş Yap").
- `/giris` → takma ad + oda kodu ile katılım / oda kurma.
- `/oda/[code]` → lobi (hazır ol, host başlatır).
- `/oyun/[code]` → ipucu satın alma, tahmin, canlı skor tablosu, tur sonu açıklama, podyum.
- `/admin` → yönetici girişi (e-posta/şifre).
- `/admin/panel` → kategori, karakter, ipucu (metin + fiyat) CRUD, karakteri havuza dahil et/pasif yap.

## Mimari notları

- Tüm oyun mantığı (oda kurma, ipucu satın alma, tahmin kontrolü, tur ilerletme) Postgres `SECURITY DEFINER` RPC fonksiyonları içinde (`supabase/schema.sql`). İstemci asla bakiye/skor/karakter alanlarını doğrudan güncellemez.
- Oyuncular `supabase.auth.signInAnonymously()` ile anonim oturum alır; RLS politikaları `auth.uid()` üzerinden çalışır, sahtecilik engellenir.
- Karakter adı ve ipucu metinleri RLS ile gizlenir: ipucu metni sadece satın alan oyuncuya veya tur açıklandıktan sonra herkese görünür; karakter adı sadece tur `revealed` olunca açılır.
- Realtime: `rooms`, `players`, `rounds`, `round_players`, `purchases`, `guesses` tabloları `supabase_realtime` publication'ına eklendi — tüm istemciler anlık güncellenir.
- Tahmin kontrolü Türkçe karakter sadeleştirme + Levenshtein mesafesi ile yazım hatalarına toleranslı (`normalize_guess` + `levenshtein`, `fuzzystrmatch` eklentisi).
