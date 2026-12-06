-- ============================================================
-- Lobar Parda — 0022: Xarid ro'yxati
--  * Faol buyurtmalardagi mahsulotlar (Mahsulotlar bo'limi) o'zi yig'iladi.
--    Buyurtmada "Razmer olindi"dan keyingi biror bosqich belgilangan bo'lsa
--    (Sotib olindi, Tikuvchiga berildi ...), u ro'yxatga kirmaydi.
--  * "Olindi" belgisi buyurtma qatori bo'yicha saqlanadi (purchase_marks):
--    keyin miqdor oshirilsa, faqat qo'shilgan qismi yana "Olinishi kerak"da chiqadi.
--  * Buyurtmaning hamma mahsulotlari "olindi" bo'lsa, "Sotib olindi" bosqichi o'zi belgilanadi.
--  * Qo'lda qo'shiladigan narsalar (purchase_list): nomi, miqdori, birligi, izoh.
--  * Ruxsat: "purchases.view" (Direktorda standart yoqilgan, Admin har doim).
-- Supabase SQL Editor'da bir marta Run qilinadi. Qayta Run qilinsa ham xato bermaydi.
-- ============================================================

create table if not exists public.purchase_marks (
  order_item_id uuid primary key references public.order_items(id) on delete cascade,
  qty           numeric(12,3) not null check (qty > 0),
  marked_by     uuid default public.current_staff_id() references public.staff(id),
  marked_at     timestamptz not null default now()
);

create table if not exists public.purchase_list (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(trim(name)) between 1 and 80),
  qty        numeric(12,3) check (qty is null or qty > 0),
  unit       text check (unit is null or char_length(unit) <= 10),
  note       text check (note is null or char_length(note) <= 200),
  done_at    timestamptz,
  done_by    uuid references public.staff(id),
  created_by uuid default public.current_staff_id() references public.staff(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists purchase_list_live on public.purchase_list (created_at) where deleted_at is null;

insert into public.permissions (role_id, action, allowed, limit_value) values
  ('direktor', 'purchases.view', true, null), ('tikuvchi', 'purchases.view', false, null), ('usta', 'purchases.view', false, null)
on conflict do nothing;

-- ---- Qo'lda qo'shilganlar: to'g'ridan-to'g'ri jadval (internetsiz navbat ham shu yerga yozadi) ----
alter table public.purchase_list enable row level security;
alter table public.purchase_marks enable row level security;
grant select, insert, update on public.purchase_list to authenticated;
grant select on public.purchase_marks to authenticated;

drop policy if exists plist_read on public.purchase_list;
drop policy if exists plist_ins on public.purchase_list;
drop policy if exists plist_upd on public.purchase_list;
create policy plist_read on public.purchase_list for select to authenticated using (public.has_perm('purchases.view'));
create policy plist_ins  on public.purchase_list for insert to authenticated with check (public.has_perm('purchases.view'));
create policy plist_upd  on public.purchase_list for update to authenticated
  using (public.has_perm('purchases.view')) with check (public.has_perm('purchases.view'));

drop policy if exists pmarks_read on public.purchase_marks;
create policy pmarks_read on public.purchase_marks for select to authenticated using (public.has_perm('purchases.view'));

-- Kim va qachon "olindi" qildi
create or replace function public.tg_purchase_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.done_at is not null and (tg_op = 'INSERT' or old.done_at is null) then
    new.done_by := public.current_staff_id();
  elsif new.done_at is null then
    new.done_by := null;
  end if;
  return new;
end $$;
drop trigger if exists purchase_done on public.purchase_list;
create trigger purchase_done before insert or update on public.purchase_list
  for each row execute function public.tg_purchase_done();

do $$ begin
  execute 'create trigger audit after insert or update or delete on public.purchase_list for each row execute function public.tg_audit()';
exception when duplicate_object then null; end $$;

-- ---- Buyurtmalardan: olinishi kerak bo'lgan mahsulotlar ----
create or replace function public.purchase_needs() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.has_perm('purchases.view') then raise exception 'Xarid ro''yxatini ko''rishga ruxsat yo''q'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'item_id', i.id, 'order_id', o.id, 'order_no', o.order_no, 'client', coalesce(o.client_name, c.name, 'Mijoz'),
           'ready_date', o.ready_date, 'product_id', i.product_id, 'name', i.product_name, 'unit', i.unit,
           'qty', i.quantity, 'bought', coalesce(m.qty, 0), 'room', r.name, 'color', op.color, 'kind', op.kind
         ) order by o.ready_date nulls last, o.order_no), '[]'::jsonb)
    into v
    from public.order_items i
    join public.orders o on o.id = i.order_id
    left join public.clients c on c.id = o.client_id
    left join public.rooms r on r.id = i.room_id and r.deleted_at is null
    left join public.openings op on op.id = i.opening_id and op.deleted_at is null
    left join public.purchase_marks m on m.order_item_id = i.id
   where i.deleted_at is null and i.section = 'mahsulot' and coalesce(i.quantity, 0) > 0
     and o.deleted_at is null and o.status = 'active' and not coalesce(o.incomplete, false)
     and not exists (select 1 from public.order_steps s
                      where s.order_id = o.id and s.done and s.deleted_at is null and s.step_key <> 'razmer');
  return v;
end $$;

-- ---- "Olindi" belgisi: p_items = [{"id": order_item_id, "qty": miqdor}], p_on = true/false ----
--  Buyurtmaning hamma mahsulotlari to'liq olinsa — "Sotib olindi" bosqichi o'zi belgilanadi.
--  Belgi qaytarib olinsa (masalan, "Bekor qilish") va keyingi bosqichlar hali boshlanmagan bo'lsa —
--  "Sotib olindi" ham qaytariladi, buyurtma yana ro'yxatga chiqadi.
create or replace function public.purchase_mark(p_items jsonb, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_orders uuid[];
begin
  if not public.has_perm('purchases.view') then raise exception 'Xarid ro''yxatini o''zgartirishga ruxsat yo''q'; end if;
  select coalesce(array_agg(distinct i.order_id), '{}') into v_orders
    from public.order_items i
   where i.id in (select (x->>'id')::uuid from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x);

  if p_on then
    insert into public.purchase_marks (order_item_id, qty, marked_by, marked_at)
    select (x->>'id')::uuid, (x->>'qty')::numeric, public.current_staff_id(), now()
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x
     where (x->>'qty')::numeric > 0
       and exists (select 1 from public.order_items i where i.id = (x->>'id')::uuid)
    on conflict (order_item_id) do update set qty = excluded.qty, marked_by = excluded.marked_by, marked_at = excluded.marked_at;

    -- Hamma mahsuloti olingan buyurtmalar: "Sotib olindi"
    insert into public.order_steps (order_id, step_key, done)
    select o, 'sotib_olindi', true from unnest(v_orders) o
     where not exists (select 1 from public.order_items i
                        left join public.purchase_marks m on m.order_item_id = i.id
                       where i.order_id = o and i.deleted_at is null and i.section = 'mahsulot'
                         and coalesce(i.quantity, 0) > 0 and coalesce(m.qty, 0) < i.quantity)
    on conflict (order_id, step_key) do update set done = true, deleted_at = null
      where not public.order_steps.done or public.order_steps.deleted_at is not null;
  else
    delete from public.purchase_marks
     where order_item_id in (select (x->>'id')::uuid from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x);

    -- Qaytarildi: keyingi bosqichlar boshlanmagan bo'lsa, "Sotib olindi" ham olib tashlanadi
    update public.order_steps s set done = false
     where s.order_id = any(v_orders) and s.step_key = 'sotib_olindi' and s.done
       and not exists (select 1 from public.order_steps x
                        where x.order_id = s.order_id and x.done and x.deleted_at is null
                          and x.step_key not in ('razmer', 'sotib_olindi'));
  end if;
end $$;

revoke execute on function public.purchase_needs() from public, anon;
revoke execute on function public.purchase_mark(jsonb, boolean) from public, anon;
grant execute on function public.purchase_needs() to authenticated;
grant execute on function public.purchase_mark(jsonb, boolean) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.purchase_list;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.purchase_marks;
exception when duplicate_object then null; end $$;
