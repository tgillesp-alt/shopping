-- Fager Bistro – tips bak et ekstra passord i Nøkkeltall.
-- Etter denne SQL-en sender de vanlige funksjonene ikke lenger tips til nettleseren.
-- Lønn og ADK er fortsatt uten tips, slik at alle nøkkeltall blir som før.
-- Tips hentes bare via fiken_tips(), som krever tipspassordet.
-- Passordet velges første gang i Nøkkeltall og lagres kun som kryptert hash.
-- Kjør i Supabase → SQL Editor (én gang).

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.fiken_tipspassord (
  id     int primary key default 1 check (id = 1),
  hash   text not null,
  endret timestamptz not null default now()
);
alter table public.fiken_tipspassord enable row level security;   -- ingen policies: ingen direkte tilgang
revoke all on public.fiken_tipspassord from public, anon, authenticated;

-- Periode og måneder uten tips: 3900 tas ut, og «Tips utbetalt» slås sammen med lønn
create or replace function public.fiken_periode(fra date, til date)
returns table (gruppe text, kategori text, belop_kr numeric)
language sql stable security definer
set search_path = public
as $$
  select gruppe, case when kategori = 'Tips utbetalt' then 'Lønn' else kategori end, sum(belop_kr)
  from public.fiken_daglig
  where (select public.fiken_har_tilgang()) and dato between fra and til and kategori <> 'Tips'
  group by 1, 2;
$$;

create or replace function public.fiken_maneder(fra date)
returns table (maned date, gruppe text, kategori text, belop_kr numeric)
language sql stable security definer
set search_path = public
as $$
  select date_trunc('month', dato)::date, gruppe,
         case when kategori = 'Tips utbetalt' then 'Lønn' else kategori end, sum(belop_kr)
  from public.fiken_daglig
  where (select public.fiken_har_tilgang()) and dato >= fra and kategori <> 'Tips'
  group by 1, 2, 3;
$$;

-- Rådata (per konto, inkl. 3900) er ikke lenger lesbare direkte fra nettleseren
drop policy if exists "les saldo" on public.fiken_saldo;
revoke select on public.fiken_dag from anon, authenticated;

create or replace function public.fiken_tips_har_passord()
returns boolean
language sql stable security definer
set search_path = public
as $$ select (select public.fiken_har_tilgang()) and exists (select 1 from public.fiken_tipspassord); $$;

create or replace function public.fiken_sett_tipspassord(nytt text, gammelt text default null)
returns boolean
language plpgsql security definer
set search_path = public, extensions
as $$
declare h text;
begin
  if not (select public.fiken_har_tilgang()) then raise exception 'Ingen tilgang'; end if;
  if length(coalesce(nytt, '')) < 6 then raise exception 'Passordet må ha minst 6 tegn'; end if;
  select hash into h from public.fiken_tipspassord where id = 1;
  if h is not null and (gammelt is null or crypt(gammelt, h) <> h) then
    perform pg_sleep(1);
    raise exception 'Feil nåværende tipspassord';
  end if;
  insert into public.fiken_tipspassord (id, hash, endret) values (1, crypt(nytt, gen_salt('bf')), now())
  on conflict (id) do update set hash = excluded.hash, endret = now();
  return true;
end $$;

create or replace function public.fiken_tips(fra date, til date, passord text)
returns table (maned date, belop_kr numeric)
language plpgsql stable security definer
set search_path = public, extensions
as $$
declare h text;
begin
  if not (select public.fiken_har_tilgang()) then raise exception 'Ingen tilgang'; end if;
  select t.hash into h from public.fiken_tipspassord t where t.id = 1;
  if h is null or crypt(coalesce(passord, ''), h) <> h then
    perform pg_sleep(1);
    raise exception 'Feil tipspassord';
  end if;
  return query
    select date_trunc('month', d.dato)::date, -sum(d.belop_kr)
    from public.fiken_daglig d
    where d.gruppe = 'annet' and d.kategori = 'Tips' and d.dato between fra and til
    group by 1;
end $$;

revoke execute on function public.fiken_tips_har_passord() from public, anon;
revoke execute on function public.fiken_sett_tipspassord(text, text) from public, anon;
revoke execute on function public.fiken_tips(date, date, text) from public, anon;
grant execute on function public.fiken_tips_har_passord() to authenticated;
grant execute on function public.fiken_sett_tipspassord(text, text) to authenticated;
grant execute on function public.fiken_tips(date, date, text) to authenticated;

-- Glemt tipspassordet? Kjør:  delete from public.fiken_tipspassord;
-- og velg et nytt i Nøkkeltall.
