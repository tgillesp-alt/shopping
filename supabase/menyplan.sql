-- Fager Portal – Menyplan (idébank og 4-4-4)
-- Lim inn hele filen i Supabase → SQL Editor → Run. Kan kjøres flere ganger.

create table if not exists public.menyplan_retter (
  id          uuid primary key default gen_random_uuid(),
  kategori    text not null default 'forrett' check (kategori in ('forrett','hovedrett','dessert')),
  plass       int,                                    -- tom = idébank, 1–8 = plass i menyen
  navn        text not null default '',
  deler       jsonb not null default '[]',            -- [{tekst, kost}] protein/karbs/greens/saus/topping
  pris        numeric,                                -- inkl. mva
  mep         text not null default '',
  alaminute   text not null default '',
  allergener  text not null default '',
  vin         text not null default '',
  notater     text not null default '',
  lenker      jsonb not null default '[]',            -- [{url, tittel}]
  skisse      jsonb not null default '[]',            -- streker på tallerkenen
  opprettet   timestamptz not null default now()
);

-- Undergruppe, f.eks. Vegetar, Skalldyr, Rødt kjøtt, Bakverk
alter table public.menyplan_retter add column if not exists gruppe text not null default '';

-- Menyen kan ha flere enn fire retter per kategori (målet er fortsatt 4-4-4)
alter table public.menyplan_retter drop constraint if exists menyplan_retter_plass_check;
alter table public.menyplan_retter add constraint menyplan_retter_plass_check check (plass between 1 and 8);

-- Bare én rett per plass i menyen
create unique index if not exists menyplan_plass_idx
  on public.menyplan_retter (kategori, plass) where plass is not null;

-- Samme åpne tilgang som resten av portalen (anon-nøkkelen)
alter table public.menyplan_retter enable row level security;
grant select, insert, update, delete on public.menyplan_retter to anon, authenticated;
drop policy if exists "menyplan_alle" on public.menyplan_retter;
create policy "menyplan_alle" on public.menyplan_retter for all to anon, authenticated using (true) with check (true);

notify pgrst, 'reload schema';
