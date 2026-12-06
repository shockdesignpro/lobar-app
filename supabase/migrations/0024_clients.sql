-- ============================================================
-- Lobar Parda — 0024: Mijozlar bazasi
--  * Mijozga izoh (masalan: "2-qavat, lift yo'q").
--  * Mijozni tahrirlash (ism, telefon, manzil, izoh): mijoz yozuvi va uning
--    hamma buyurtmalaridagi ism/telefon/manzil nusxasi birga yangilanadi.
--  * Ko'rish — "Hamma buyurtmalarni ko'rish" ruxsati; tahrirlash — "Buyurtma yaratish va tahrirlash".
-- Supabase SQL Editor'da bir marta Run qilinadi. Qayta Run qilinsa ham xato bermaydi.
-- ============================================================

alter table public.clients add column if not exists note text;
do $$ begin
  alter table public.clients add constraint clients_note_len check (note is null or char_length(note) <= 300);
exception when duplicate_object then null; end $$;

create or replace function public.update_client(p jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare
  v_id    uuid := (p->>'id')::uuid;
  v_name  text := trim(coalesce(p->>'name', ''));
  v_phone text := nullif(trim(coalesce(p->>'phone', '')), '');
  v_addr  text := nullif(trim(coalesce(p->>'address', '')), '');
  v_note  text := nullif(trim(coalesce(p->>'note', '')), '');
begin
  if not public.has_perm('orders.edit') then raise exception 'Mijozni tahrirlashga ruxsatingiz yo''q'; end if;
  if v_name = '' then raise exception 'Mijoz ismini kiriting'; end if;
  if v_phone is not null and v_phone !~ '^\+998[0-9]{9}$' then raise exception 'Telefon raqamini to''liq kiriting: +998 va 9 ta raqam'; end if;
  if v_phone is not null and exists (select 1 from public.clients where phone = v_phone and id <> v_id and deleted_at is null) then
    raise exception 'Bu telefon raqami boshqa mijozda bor';
  end if;

  update public.clients set name = v_name, phone = v_phone, address = v_addr, note = v_note
   where id = v_id and deleted_at is null;
  if not found then raise exception 'Mijoz topilmadi'; end if;

  update public.orders set client_name = v_name, client_phone = v_phone, client_address = v_addr
   where client_id = v_id and deleted_at is null
     and (client_name, client_phone, client_address) is distinct from (v_name, v_phone, v_addr);
end $$;

revoke execute on function public.update_client(jsonb) from public, anon;
grant execute on function public.update_client(jsonb) to authenticated;
