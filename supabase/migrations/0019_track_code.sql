-- ============================================================
-- Lobar Parda — 0019: qisqa kuzatish havolasi
--  Har bir buyurtmaga 8 belgili tasodifiy kod: https://parda.expo.app/?t=Ab3dEf9K
--  (eski uzun havolalar va chekdagi QR-kodlar ham ishlayveradi)
-- ============================================================
create or replace function public.gen_track_code() returns text
language plpgsql volatile as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; -- chalkash belgilar (0/O, 1/l/I) yo'q
  b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  out text := '';
begin
  for i in 0..7 loop
    out := out || substr(chars, 1 + (get_byte(b, i) % length(chars)), 1);
  end loop;
  return out;
end $$;

alter table public.orders add column if not exists track_code text;

-- Mavjud buyurtmalarga kod
do $$
declare r record; c text;
begin
  for r in select id from public.orders where track_code is null loop
    loop
      c := public.gen_track_code();
      exit when not exists (select 1 from public.orders where track_code = c);
    end loop;
    update public.orders set track_code = c where id = r.id;
  end loop;
end $$;

create unique index if not exists orders_track_code on public.orders (track_code);

-- Yangi buyurtmalarga avtomatik
create or replace function public.tg_track_code() returns trigger
language plpgsql as $$
declare c text;
begin
  if new.track_code is null then
    loop
      c := public.gen_track_code();
      exit when not exists (select 1 from public.orders where track_code = c);
    end loop;
    new.track_code := c;
  end if;
  return new;
end $$;
drop trigger if exists orders_track_code on public.orders;
create trigger orders_track_code before insert on public.orders
  for each row execute function public.tg_track_code();

-- Kodni buyurtma id'siga aylantirish: qisqa kod, qisqa uuid (22) yoki to'liq uuid
create or replace function public.track_order_id(p_token text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v text := trim(coalesce(p_token, ''));
begin
  if v ~ '^[A-Za-z0-9]{8}$' then return (select id from public.orders where track_code = v); end if;
  if v ~* '^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$' then return v::uuid; end if;
  if v !~ '^[A-Za-z0-9_-]{22}$' then return null; end if;
  return encode(decode(translate(v, '-_', '+/') || '==', 'base64'), 'hex')::uuid;
exception when others then return null;
end $$;
revoke all on function public.track_order_id(text) from public, anon, authenticated;
