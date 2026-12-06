-- ============================================================
-- Lobar Parda — 0023: "Razmer olindi" avtomatik
--  Buyurtmada biror deraza/eshikning bo'yi va eni kiritilgan bo'lsa
--  (yangi buyurtma, tahrirlash yoki internetsiz kiritilib keyin yuborilgan),
--  "Razmer olindi" bosqichi o'zi belgilanadi.
--  Mavjud buyurtmalar ham bir marta tekshirib chiqiladi.
--  Bu bosqich bildirishnoma yubormaydi va ish haqiga ta'sir qilmaydi.
-- Supabase SQL Editor'da bir marta Run qilinadi. Qayta Run qilinsa ham xato bermaydi.
-- ============================================================

-- "2,6" / "2.6" / " 3 " → musbat sonmi
create or replace function public.size_ok(p text) returns boolean
language sql immutable as $$
  select coalesce(replace(trim(p), ',', '.') ~ '^(\d+(\.\d*)?|\.\d+)$'
                  and replace(trim(p), ',', '.')::numeric > 0, false)
$$;

create or replace function public.tg_auto_razmer() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_order uuid;
begin
  if new.deleted_at is not null or not (public.size_ok(new.height) and public.size_ok(new.width)) then return null; end if;
  select r.order_id into v_order from public.rooms r where r.id = new.room_id;
  if v_order is null then return null; end if;
  insert into public.order_steps (order_id, step_key, done)
  values (v_order, 'razmer', true)
  on conflict (order_id, step_key) do update set done = true, deleted_at = null
    where not public.order_steps.done or public.order_steps.deleted_at is not null;
  return null;
end $$;

drop trigger if exists auto_razmer on public.openings;
create trigger auto_razmer after insert or update of height, width, deleted_at, room_id on public.openings
  for each row execute function public.tg_auto_razmer();

-- Mavjud buyurtmalar: o'lchami bor, lekin "Razmer olindi" belgilanmaganlari
insert into public.order_steps (order_id, step_key, done)
select distinct r.order_id, 'razmer', true
  from public.openings op
  join public.rooms r on r.id = op.room_id and r.deleted_at is null
  join public.orders o on o.id = r.order_id and o.deleted_at is null
 where op.deleted_at is null and public.size_ok(op.height) and public.size_ok(op.width)
on conflict (order_id, step_key) do update set done = true, deleted_at = null
  where not public.order_steps.done or public.order_steps.deleted_at is not null;
