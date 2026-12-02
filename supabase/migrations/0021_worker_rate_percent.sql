-- ============================================================
-- Lobar Parda — 0021: ish haqi — birlik uchun summa YOKI foiz
--  Katalogda har bir xizmatga: "so'm" (1 m uchun) yoki "%" (xizmat narxidan foiz).
--  Ishchiga to'lanadigan summa xizmat narxidan oshmaydi.
--  Bajarilgan ishda stavka avvalgidek muhrlanadi (keyingi o'zgarish eski ishlarga ta'sir qilmaydi).
-- ============================================================
alter table public.products add column if not exists worker_rate_type text not null default 'amount';
do $$ begin
  alter table public.products add constraint products_worker_rate_type_check check (worker_rate_type in ('amount', 'percent'));
exception when duplicate_object then null; end $$;
-- Yangi/o'zgartirilgan xizmatlar uchun: summa narxdan, foiz 100 dan oshmasin
do $$ begin
  alter table public.products add constraint products_worker_rate_limit check (
    (worker_rate_type = 'amount' and worker_rate <= price) or (worker_rate_type = 'percent' and worker_rate <= 100)) not valid;
exception when duplicate_object then null; end $$;

-- 1 birlik uchun ishchi haqi (so'm): katalog sozlamasi va buyurtmadagi narx bo'yicha
create or replace function public.worker_unit_rate(p_product uuid, p_unit_price numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case p.worker_rate_type
             when 'percent' then round(coalesce(p_unit_price, 0) * p.worker_rate / 100, 2)
             else least(p.worker_rate, greatest(coalesce(p_unit_price, 0), 0)) end
    from public.products p where p.id = p_product), 0)
$$;
revoke all on function public.worker_unit_rate(uuid, numeric) from public, anon;
grant execute on function public.worker_unit_rate(uuid, numeric) to authenticated;

create or replace function public.recalc_earnings(p_order uuid, p_task text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_at   timestamptz;
  v_by   uuid;
  v_n    int;
  v_staff uuid[];
  v_sum  numeric;
  v_qty  numeric;
  v_sec  text := case p_task when 'tikish' then 'tikish' else 'ustanovka' end;
  v_role text := case p_task when 'tikish' then 'tikuvchi' else 'usta' end;
begin
  delete from public.worker_earnings where order_id = p_order and task = p_task;
  select s.done_at, s.done_by into v_at, v_by from public.order_steps s
   where s.order_id = p_order and s.done and s.deleted_at is null
     and s.step_key = case p_task when 'tikish' then 'dazmolandi' else 'parda_ornatish' end;
  if v_at is null then return; end if;

  v_staff := array(select a.staff_id from public.order_assignees a
                    where a.order_id = p_order and a.task = p_task and a.deleted_at is null);
  if cardinality(v_staff) = 0 and v_by is not null and exists (select 1 from public.staff where id = v_by and role_id = v_role) then
    v_staff := array[v_by];
  end if;
  v_n := cardinality(v_staff);
  if v_n = 0 then return; end if;

  -- Hali muhrlanmagan qatorlarga: summa yoki foiz bo'yicha (xizmat narxidan oshmaydi)
  update public.order_items i set worker_rate = public.worker_unit_rate(i.product_id, i.unit_price)
   where i.order_id = p_order and i.deleted_at is null and coalesce(i.worker_rate, 0) = 0 and i.section = v_sec;
  select coalesce(sum(i.quantity * least(coalesce(i.worker_rate, 0), i.unit_price)), 0), coalesce(sum(i.quantity), 0) into v_sum, v_qty
    from public.order_items i where i.order_id = p_order and i.deleted_at is null and i.section = v_sec;

  insert into public.worker_earnings (order_id, staff_id, task, quantity, amount, earned_at)
  select p_order, x, p_task, round(v_qty / v_n, 3), round(v_sum / v_n, 2), v_at from unnest(v_staff) as x;
end $$;
revoke execute on function public.recalc_earnings(uuid, text) from public, anon, authenticated;

drop trigger if exists earnings_rate on public.products;
create trigger earnings_rate after update of worker_rate, worker_rate_type on public.products
  for each row execute function public.tg_earnings_rate();

create or replace function public.tg_earnings_rate() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.worker_rate is not distinct from old.worker_rate and new.worker_rate_type is not distinct from old.worker_rate_type then return null; end if;
  for r in select distinct i.order_id from public.order_items i
            where i.product_id = new.id and i.deleted_at is null and coalesce(i.worker_rate, 0) = 0 loop
    perform public.recalc_earnings(r.order_id, 'tikish');
    perform public.recalc_earnings(r.order_id, 'ornatish');
  end loop;
  return null;
end $$;

-- Buyurtma foydasi: ish haqi ham shu qoida bo'yicha
create or replace function public.order_profit(p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_total numeric; v_mat numeric; v_exp numeric;
  v_tik numeric; v_orn numeric; v_earned numeric;
begin
  if not public.has_perm('reports.view') then raise exception 'Ruxsat yo''q'; end if;
  select total into v_total from public.orders where id = p_order and deleted_at is null;
  if v_total is null then return null; end if;
  select coalesce(sum(coalesce(quantity, 0) * unit_price), 0) into v_mat
  from public.order_items where order_id = p_order and deleted_at is null and section = 'mahsulot';
  select coalesce(sum(amount), 0) into v_exp from public.expenses where order_id = p_order and deleted_at is null;
  select
    coalesce(sum(coalesce(i.quantity, 0) * coalesce(nullif(least(coalesce(i.worker_rate, 0), i.unit_price), 0), public.worker_unit_rate(i.product_id, i.unit_price))) filter (where i.section = 'tikish'), 0),
    coalesce(sum(coalesce(i.quantity, 0) * coalesce(nullif(least(coalesce(i.worker_rate, 0), i.unit_price), 0), public.worker_unit_rate(i.product_id, i.unit_price))) filter (where i.section = 'ustanovka'), 0)
  into v_tik, v_orn
  from public.order_items i where i.order_id = p_order and i.deleted_at is null;
  select coalesce(sum(amount), 0) into v_earned from public.worker_earnings where order_id = p_order;
  return jsonb_build_object('total', v_total, 'materials', v_mat, 'expenses', v_exp,
    'payroll_tikish', v_tik, 'payroll_ornatish', v_orn, 'payroll', greatest(v_tik + v_orn, v_earned),
    'profit', v_total - v_mat - v_exp - greatest(v_tik + v_orn, v_earned));
end $$;
revoke execute on function public.order_profit(uuid) from public, anon;
grant execute on function public.order_profit(uuid) to authenticated;
