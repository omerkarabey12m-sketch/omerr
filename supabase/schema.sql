-- ============================================================================
-- 20 TL KARAKTER TAHMIN OYUNU — Supabase Şema (tablolar, RPC, RLS)
-- Supabase SQL Editor'da tek seferde çalıştırılabilir.
-- ============================================================================

create extension if not exists pgcrypto;
create extension if not exists fuzzystrmatch;

-- ----------------------------------------------------------------------------
-- PROFILES (auth.users eşlemesi — admin flag burada tutulur)
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, is_admin) values (new.id, false);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin()
returns boolean language sql stable security definer as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true);
$$;

-- ----------------------------------------------------------------------------
-- KATEGORİ / KARAKTER / İPUCU (admin içerik havuzu)
-- ----------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  image_url text,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create index characters_category_idx on public.characters(category_id);

create table public.hints (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  text text not null,
  price int not null check (price > 0),
  order_index int not null default 0,
  created_at timestamptz not null default now()
);

create index hints_character_idx on public.hints(character_id);

-- herkese açık fiyat kataloğu (ipucu METNİ yok, sadece fiyat/sıra — kapalı kart etiketleri için)
create view public.hint_prices as
  select id, character_id, price, order_index from public.hints;

-- ----------------------------------------------------------------------------
-- ODA / OYUNCU
-- ----------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  status text not null default 'lobby' check (status in ('lobby','playing','finished')),
  total_rounds int not null check (total_rounds > 0),
  current_round_number int not null default 0,
  reveal_mode text not null default 'all_players_end_round'
    check (reveal_mode in ('first_correct_ends_round','all_players_end_round')),
  starting_budget int not null default 20 check (starting_budget > 0),
  wrong_guess_penalty int not null default 3 check (wrong_guess_penalty >= 0),
  created_at timestamptz not null default now()
);

create table public.room_categories (
  room_id uuid not null references public.rooms(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  primary key (room_id, category_id)
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  auth_uid uuid not null unique references auth.users(id) on delete cascade,
  nickname text not null,
  is_host boolean not null default false,
  is_ready boolean not null default false,
  total_score int not null default 0,
  created_at timestamptz not null default now(),
  unique (room_id, nickname)
);

create index players_room_idx on public.players(room_id);

-- oda + oyuncu sorgularında RLS özyinelemesini kırmak için yardımcı fonksiyon
create function public.is_in_room(target_room_id uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.players
    where room_id = target_room_id and auth_uid = auth.uid()
  );
$$;

create function public.my_player_id(target_room_id uuid)
returns uuid language sql stable security definer as $$
  select id from public.players where room_id = target_room_id and auth_uid = auth.uid();
$$;

-- ----------------------------------------------------------------------------
-- TUR / TUR-OYUNCU / SATIN ALMA / TAHMİN
-- ----------------------------------------------------------------------------
create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  round_number int not null,
  character_id uuid not null references public.characters(id),
  status text not null default 'active' check (status in ('active','revealed')),
  started_at timestamptz not null default now(),
  revealed_at timestamptz,
  unique (room_id, round_number)
);

create index rounds_room_idx on public.rounds(room_id);

create table public.round_players (
  round_id uuid not null references public.rounds(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  balance int not null,
  is_finished boolean not null default false,
  result text check (result in ('correct','passed')),
  score_earned int not null default 0,
  finished_at timestamptz,
  primary key (round_id, player_id)
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  hint_id uuid not null references public.hints(id),
  price int not null,
  created_at timestamptz not null default now(),
  unique (round_id, player_id, hint_id)
);

create table public.guesses (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  guess_text text not null,
  is_correct boolean not null,
  created_at timestamptz not null default now()
);

-- herkese güvenli canlı akış: doğru/yanlış bilgisi var, tahmin METNİ yok
create view public.guess_feed as
  select g.id, g.round_id, g.player_id, p.nickname, g.is_correct, g.created_at
  from public.guesses g join public.players p on p.id = g.player_id;

-- karakter adını normalize eder (küçük harf, Türkçe karakter sadeleştirme, boşluk/noktalama temizliği)
create function public.normalize_guess(input text)
returns text language sql immutable as $$
  select regexp_replace(
    translate(lower(trim(input)),
      'çğıöşüâîû',
      'cgiosuaiu'),
    '[^a-z0-9]', '', 'g'
  );
$$;

-- ============================================================================
-- RPC FONKSİYONLARI (tüm oyun mantığı — SECURITY DEFINER, RLS'i güvenli şekilde atlar)
-- ============================================================================

-- ---- Oda oluştur -----------------------------------------------------------
create function public.create_room(
  p_nickname text,
  p_total_rounds int,
  p_category_ids uuid[],
  p_reveal_mode text default 'all_players_end_round',
  p_starting_budget int default 20,
  p_wrong_guess_penalty int default 3
) returns public.rooms language plpgsql security definer as $$
declare
  v_code text;
  v_room public.rooms;
  v_cat uuid;
begin
  if auth.uid() is null then
    raise exception 'Giriş yapılmamış';
  end if;

  loop
    v_code := lpad(floor(random() * 100000)::int::text, 5, '0');
    exit when not exists (select 1 from public.rooms where code = v_code and status <> 'finished');
  end loop;

  insert into public.rooms (code, total_rounds, reveal_mode, starting_budget, wrong_guess_penalty)
  values (v_code, p_total_rounds, p_reveal_mode, p_starting_budget, p_wrong_guess_penalty)
  returning * into v_room;

  foreach v_cat in array p_category_ids loop
    insert into public.room_categories (room_id, category_id) values (v_room.id, v_cat);
  end loop;

  insert into public.players (room_id, auth_uid, nickname, is_host, is_ready)
  values (v_room.id, auth.uid(), p_nickname, true, true);

  return v_room;
end;
$$;

-- ---- Odaya katıl -----------------------------------------------------------
create function public.join_room(p_code text, p_nickname text)
returns public.rooms language plpgsql security definer as $$
declare
  v_room public.rooms;
begin
  if auth.uid() is null then
    raise exception 'Giriş yapılmamış';
  end if;

  select * into v_room from public.rooms where code = p_code;
  if v_room.id is null then
    raise exception 'Oda bulunamadı';
  end if;

  -- zaten bu odadaysa (sayfa yenileme, sekme kapatıp açma vb.) tekrar sokmaya çalış, hata verme
  if exists (select 1 from public.players where room_id = v_room.id and auth_uid = auth.uid()) then
    update public.players set nickname = p_nickname
    where room_id = v_room.id and auth_uid = auth.uid() and nickname <> p_nickname;
    return v_room;
  end if;

  if v_room.status <> 'lobby' then
    raise exception 'Oyun zaten başladı';
  end if;
  if exists (select 1 from public.players where room_id = v_room.id and nickname = p_nickname) then
    raise exception 'Bu takma ad bu odada kullanılıyor';
  end if;

  insert into public.players (room_id, auth_uid, nickname)
  values (v_room.id, auth.uid(), p_nickname);

  return v_room;
end;
$$;

-- ---- Hazır/değil toggle (direkt update de yeterli ama kolaylık için RPC) --
create function public.toggle_ready(p_room_id uuid)
returns void language sql security definer as $$
  update public.players set is_ready = not is_ready
  where room_id = p_room_id and auth_uid = auth.uid();
$$;

-- ---- Oyunu başlat (host) ----------------------------------------------------
create function public.start_game(p_room_id uuid)
returns public.rounds language plpgsql security definer as $$
declare
  v_round public.rounds;
begin
  if not exists (select 1 from public.players where room_id = p_room_id and auth_uid = auth.uid() and is_host) then
    raise exception 'Sadece oda kurucusu başlatabilir';
  end if;
  if exists (select 1 from public.players where room_id = p_room_id and not is_ready) then
    raise exception 'Herkes hazır değil';
  end if;

  update public.rooms set status = 'playing', current_round_number = 1 where id = p_room_id;
  v_round := public._create_round(p_room_id, 1);
  return v_round;
end;
$$;

-- ---- İç yardımcı: yeni tur yarat --------------------------------------------
create function public._create_round(p_room_id uuid, p_round_number int)
returns public.rounds language plpgsql security definer as $$
declare
  v_room public.rooms;
  v_character_id uuid;
  v_round public.rounds;
begin
  select * into v_room from public.rooms where id = p_room_id;

  select c.id into v_character_id
  from public.characters c
  join public.room_categories rc on rc.category_id = c.category_id and rc.room_id = p_room_id
  where c.is_active = true
    and c.id not in (select character_id from public.rounds where room_id = p_room_id)
  order by random()
  limit 1;

  if v_character_id is null then
    raise exception 'Seçilen kategorilerde kullanılabilir karakter kalmadı';
  end if;

  insert into public.rounds (room_id, round_number, character_id)
  values (p_room_id, p_round_number, v_character_id)
  returning * into v_round;

  insert into public.round_players (round_id, player_id, balance)
  select v_round.id, id, v_room.starting_budget from public.players where room_id = p_room_id;

  return v_round;
end;
$$;

-- ---- İpucu satın al ----------------------------------------------------------
create function public.buy_hint(p_hint_id uuid)
returns text language plpgsql security definer as $$
declare
  v_player public.players;
  v_round public.rounds;
  v_hint public.hints;
  v_rp public.round_players;
begin
  select * into v_player from public.players where auth_uid = auth.uid();
  if v_player.id is null then raise exception 'Bu odada oyuncu değilsiniz'; end if;

  select h.* into v_hint from public.hints h where h.id = p_hint_id;

  select r.* into v_round from public.rounds r
  where r.character_id = v_hint.character_id and r.status = 'active' and r.room_id = v_player.room_id
  order by r.started_at desc limit 1;

  if v_round.id is null then raise exception 'Bu tur artık aktif değil'; end if;

  select * into v_rp from public.round_players where round_id = v_round.id and player_id = v_player.id;
  if v_rp.is_finished then raise exception 'Bu tur için işiniz bitti'; end if;
  if v_rp.balance < v_hint.price then raise exception 'Yetersiz bakiye'; end if;
  if exists (select 1 from public.purchases where round_id = v_round.id and player_id = v_player.id and hint_id = p_hint_id) then
    raise exception 'Bu ipucunu zaten satın aldınız';
  end if;

  update public.round_players set balance = balance - v_hint.price
  where round_id = v_round.id and player_id = v_player.id;

  insert into public.purchases (round_id, player_id, hint_id, price)
  values (v_round.id, v_player.id, p_hint_id, v_hint.price);

  return v_hint.text;
end;
$$;

-- ---- Tahmin gönder -------------------------------------------------------
create function public.submit_guess(p_round_id uuid, p_guess_text text)
returns table(is_correct boolean, score_earned int) language plpgsql security definer as $$
declare
  v_round public.rounds;
  v_player public.players;
  v_rp public.round_players;
  v_character_name text;
  v_correct boolean;
  v_score int := 0;
  v_room public.rooms;
begin
  select * into v_round from public.rounds where id = p_round_id;
  if v_round.id is null or v_round.status <> 'active' then
    raise exception 'Tur aktif değil';
  end if;

  select * into v_room from public.rooms where id = v_round.room_id;
  select p.* into v_player from public.players p where p.room_id = v_round.room_id and p.auth_uid = auth.uid();
  if v_player.id is null then raise exception 'Bu odada oyuncu değilsiniz'; end if;

  select * into v_rp from public.round_players where round_id = p_round_id and player_id = v_player.id;
  if v_rp.is_finished then raise exception 'Bu tur için zaten bitirdiniz'; end if;

  select name into v_character_name from public.characters where id = v_round.character_id;

  v_correct := levenshtein(public.normalize_guess(p_guess_text), public.normalize_guess(v_character_name))
               <= greatest(1, length(public.normalize_guess(v_character_name)) / 5);

  insert into public.guesses (round_id, player_id, guess_text, is_correct)
  values (p_round_id, v_player.id, p_guess_text, v_correct);

  if v_correct then
    v_score := v_rp.balance;
    update public.round_players
      set is_finished = true, result = 'correct', score_earned = v_score, finished_at = now()
      where round_id = p_round_id and player_id = v_player.id;
    update public.players set total_score = total_score + v_score where id = v_player.id;

    if v_room.reveal_mode = 'first_correct_ends_round' then
      perform public._reveal_round(p_round_id);
    end if;
  else
    update public.round_players
      set balance = greatest(0, balance - v_room.wrong_guess_penalty)
      where round_id = p_round_id and player_id = v_player.id;
  end if;

  if not exists (select 1 from public.round_players where round_id = p_round_id and not is_finished) then
    perform public._reveal_round(p_round_id);
  end if;

  return query select v_correct, v_score;
end;
$$;

-- ---- Pas geç ------------------------------------------------------------
create function public.pass_round(p_round_id uuid)
returns void language plpgsql security definer as $$
declare
  v_player_id uuid;
begin
  select p.id into v_player_id from public.players p
  join public.rounds r on r.room_id = p.room_id
  where r.id = p_round_id and p.auth_uid = auth.uid();

  update public.round_players
    set is_finished = true, result = 'passed', score_earned = 0, finished_at = now()
    where round_id = p_round_id and player_id = v_player_id and not is_finished;

  if not exists (select 1 from public.round_players where round_id = p_round_id and not is_finished) then
    perform public._reveal_round(p_round_id);
  end if;
end;
$$;

-- ---- İç yardımcı: turu açığa çıkar ----------------------------------------
create function public._reveal_round(p_round_id uuid)
returns void language sql security definer as $$
  update public.rounds set status = 'revealed', revealed_at = now()
  where id = p_round_id and status = 'active';
$$;

-- ---- Host: turu zorla bitir (süre/karar) ----------------------------------
create function public.force_reveal_round(p_round_id uuid)
returns void language plpgsql security definer as $$
begin
  if not exists (
    select 1 from public.rounds r join public.players p on p.room_id = r.room_id
    where r.id = p_round_id and p.auth_uid = auth.uid() and p.is_host
  ) then
    raise exception 'Sadece oda kurucusu turu bitirebilir';
  end if;
  perform public._reveal_round(p_round_id);
end;
$$;

-- ---- Host: sonraki tur / oyunu bitir --------------------------------------
create function public.next_round(p_room_id uuid)
returns public.rounds language plpgsql security definer as $$
declare
  v_room public.rooms;
  v_round public.rounds;
begin
  if not exists (select 1 from public.players where room_id = p_room_id and auth_uid = auth.uid() and is_host) then
    raise exception 'Sadece oda kurucusu ilerletebilir';
  end if;

  select * into v_room from public.rooms where id = p_room_id;

  if v_room.current_round_number >= v_room.total_rounds then
    update public.rooms set status = 'finished' where id = p_room_id;
    return null;
  end if;

  update public.rooms set current_round_number = current_round_number + 1 where id = p_room_id
    returning * into v_room;
  v_round := public._create_round(p_room_id, v_room.current_round_number);
  return v_round;
end;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.characters enable row level security;
alter table public.hints enable row level security;
alter table public.rooms enable row level security;
alter table public.room_categories enable row level security;
alter table public.players enable row level security;
alter table public.rounds enable row level security;
alter table public.round_players enable row level security;
alter table public.purchases enable row level security;
alter table public.guesses enable row level security;

-- profiles
create policy "kendi profilini gör" on public.profiles for select using (id = auth.uid());

-- categories: herkes okur, admin yazar
create policy "kategori okuma" on public.categories for select using (true);
create policy "kategori admin yazma" on public.categories for all using (public.is_admin()) with check (public.is_admin());

-- characters: herkes sadece aktif olanları okur (admin panel servis key ile tam erişir), admin yazar
create policy "karakter okuma aktif" on public.characters for select using (is_active = true or public.is_admin());
create policy "karakter admin yazma" on public.characters for all using (public.is_admin()) with check (public.is_admin());

-- hints: metin SADECE admin + satın alan oyuncu + tur açıklanmışsa görünür
create policy "ipucu okuma" on public.hints for select using (
  public.is_admin()
  or exists (select 1 from public.rounds r where r.character_id = hints.character_id and r.status = 'revealed')
  or exists (
    select 1 from public.purchases pu join public.players pl on pl.id = pu.player_id
    where pu.hint_id = hints.id and pl.auth_uid = auth.uid()
  )
);
create policy "ipucu admin yazma" on public.hints for all using (public.is_admin()) with check (public.is_admin());

-- rooms
create policy "oda okuma" on public.rooms for select using (public.is_in_room(id) or public.is_admin());

-- room_categories
create policy "oda kategori okuma" on public.room_categories for select using (public.is_in_room(room_id) or public.is_admin());

-- players
create policy "oyuncu okuma" on public.players for select using (public.is_in_room(room_id) or public.is_admin());
create policy "oyuncu kendi hazır durumu" on public.players for update using (auth_uid = auth.uid()) with check (auth_uid = auth.uid());

-- rounds: karakter id her zaman görünür ama characters tablosundaki isim yukarıdaki policy ile gizli kalır
create policy "tur okuma" on public.rounds for select using (public.is_in_room(room_id) or public.is_admin());

-- round_players
create policy "tur oyuncu okuma" on public.round_players for select using (
  exists (select 1 from public.rounds r where r.id = round_players.round_id and public.is_in_room(r.room_id))
);

-- purchases: içerik yok (sadece hint_id/price), oda içi herkese açık
create policy "satin alma okuma" on public.purchases for select using (
  exists (select 1 from public.rounds r where r.id = purchases.round_id and public.is_in_room(r.room_id))
);

-- guesses: tahmin METNİ sadece kendine görünür (başkasının yanlış tahmini karakteri ifşa edebilir)
create policy "tahmin okuma kendi" on public.guesses for select using (
  player_id in (select id from public.players where auth_uid = auth.uid()) or public.is_admin()
);

-- view'lar RLS'den etkilenmez (owner hakkıyla çalışır), herkese açık
grant select on public.hint_prices to anon, authenticated;
grant select on public.guess_feed to anon, authenticated;
grant usage on schema public to anon, authenticated;

-- ============================================================================
-- REALTIME: değişiklikleri yayınla
-- ============================================================================
alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.rounds;
alter publication supabase_realtime add table public.round_players;
alter publication supabase_realtime add table public.purchases;
alter publication supabase_realtime add table public.guesses;

-- ============================================================================
-- MIGRATION: Tek oyunculu "20 TL Oyunu" ekranı için seviye (tier) alanı.
-- Daha önce schema.sql çalıştırılmış bir projede SADECE bu bloğu
-- Supabase SQL Editor'da ayrıca çalıştır.
-- ============================================================================
alter table public.characters add column if not exists tier text not null default 'C';

-- Tek oyunculu ekranda ipuçları fiyat/satın alma olmadan serbestçe gösterilir;
-- aktif bir karaktere ait ipucu herkese (anon dahil) okunabilir olsun.
create policy "ipucu okuma aktif karakter" on public.hints for select using (
  exists (select 1 from public.characters c where c.id = hints.character_id and c.is_active = true)
);
