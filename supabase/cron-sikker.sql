-- Fager Bistro – sikrer den nattlige Fiken-synken.
-- Edge-funksjonene fiken-sync og fiken-fakturaer krever nå enten innlogging som Thomas
-- eller en hemmelig header. Denne SQL-en lager en tilfeldig hemmelighet, legger den inn
-- i den nattlige jobben og viser den, slik at du kan lime den inn som secret i Supabase.
-- Kjør i SQL Editor. Kopier verdien i kolonnen «kopier_denne».

with h as (select encode(extensions.gen_random_bytes(24), 'hex') as v)
select cron.schedule(
         'fiken-synk-natt',
         '0 4 * * *',
         format($job$
           select net.http_post(
             url     := 'https://izdclsyuplghwznsjnom.supabase.co/functions/v1/fiken-sync',
             headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-hemmelighet', %L),
             body    := '{}'::jsonb,
             timeout_milliseconds := 120000
           );
         $job$, v)
       ) as jobb_id,
       v as kopier_denne
from h;

-- Kontroll: skal vise én jobb, fiken-synk-natt, kl. 04:00 UTC
select jobid, jobname, schedule from cron.job order by jobid;
