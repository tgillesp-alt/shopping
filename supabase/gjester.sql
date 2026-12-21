-- Fager Bistro – gjester per dag og klokkeslett fra GastroPlanner.
-- Lagrer KUN dato, klokkeslett og antall gjester/bookinger – ingen navn, e-post eller telefon.
-- Kjør i Supabase → SQL Editor (én gang).

create table if not exists public.gp_gjester (
  dato      date not null,
  tid       time not null,
  gjester   int  not null,
  bookinger int  not null,
  primary key (dato, tid)
);
alter table public.gp_gjester enable row level security;
drop policy if exists gp_les on public.gp_gjester;
drop policy if exists gp_skriv on public.gp_gjester;
create policy gp_les   on public.gp_gjester for select to authenticated using ((select public.fiken_har_tilgang()));
create policy gp_skriv on public.gp_gjester for all    to authenticated using ((select public.fiken_har_tilgang())) with check ((select public.fiken_har_tilgang()));
revoke all on public.gp_gjester from anon;

-- Gjester per dag delt i to servicer (før/etter skille). skille = null → én service.
create or replace function public.gp_gjester_dag(fra date, til date, skille time default null)
returns table (dato date, service int, gjester bigint, bookinger bigint)
language sql stable security definer
set search_path = public
as $$
  select g.dato, case when skille is null or g.tid < skille then 1 else 2 end, sum(g.gjester), sum(g.bookinger)
  from public.gp_gjester g
  where (select public.fiken_har_tilgang()) and g.dato between fra and til
  group by 1, 2
  order by 1, 2;
$$;

create or replace function public.gp_gjester_status()
returns table (fra date, til date, dager bigint, gjester bigint)
language sql stable security definer
set search_path = public
as $$
  select min(dato), max(dato), count(distinct dato), sum(gjester)
  from public.gp_gjester where (select public.fiken_har_tilgang());
$$;

revoke execute on function public.gp_gjester_dag(date, date, time) from public, anon;
revoke execute on function public.gp_gjester_status() from public, anon;
grant execute on function public.gp_gjester_dag(date, date, time) to authenticated;
grant execute on function public.gp_gjester_status() to authenticated;
