// Felles lesing av meny-PDF, brukt av menyplan.html og meny.html.
// PDF-en leses i nettleseren (pdf.js); ingenting sendes til noen server.
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

async function pdfLinjer(fil) {
  const pdfjs = await import(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await pdfjs.getDocument({ data: fil.arrayBuffer ? await fil.arrayBuffer() : new Uint8Array(fil) }).promise;
  const ut = [];
  for (let s = 1; s <= doc.numPages; s++) {
    const items = (await (await doc.getPage(s)).getTextContent()).items.filter(i => i.str && i.str.trim());
    const rader = [];
    for (const i of items) {
      const y = i.transform[5], x = i.transform[4];
      let r = rader.find(r => Math.abs(r.y - y) < 2.5);
      if (!r) rader.push(r = { y, deler: [] });
      r.deler.push({ x, w: i.width || 0, h: Math.abs(i.transform[0]) || 10, t: i.str });
    }
    // Biter som ligger tett inntil hverandre er samme ord; større mellomrom blir mellomrom
    rader.sort((a, b) => b.y - a.y).forEach(r => {
      let tekst = '', slutt = null;
      r.deler.sort((a, b) => a.x - b.x).forEach(d => { tekst += (slutt !== null && d.x - slutt > d.h * 0.15 ? ' ' : '') + d.t; slutt = d.x + d.w; });
      ut.push(tekst.replace(/\s+/g, ' ').trim());
    });
  }
  return ut;
}

// Overskrifter på menyen → forrett / hovedrett / dessert
const SEKSJON = [
  [/^(HU[IÎ]TRES|ENTR[ÉE]ES?|HORS[- ]D.?(OE|Œ)UVRES?|FORRETTER|SM[ÅA]RETTER|STARTERS?)$/, 'forrett'],
  [/^(PLATS?|PLATS PRINCIPAUX|HOVEDRETTER|MAINS?)$/, 'hovedrett'],
  [/^(DESSERTS?|FROMAGES?|OSTER?|DESSERTER)$/, 'dessert']
];
const stor = s => s === s.toLocaleUpperCase('nb') && /\p{Lu}{2}/u.test(s);
const penNavn = s => { const l = s.toLocaleLowerCase('fr'); return l.charAt(0).toLocaleUpperCase('fr') + l.slice(1); };

function lesMeny(linjer) {
  const retter = []; let kat = null, seksjon = '', r = null;
  for (const linje of linjer) {
    // Allergenforklaringen («E Egg, F Fisk, L Melk …») hoppes over
    if (/^allergener\s*:/i.test(linje) || /(\b\p{Lu}\p{Ll}?\s+\p{L}+\s*,\s*){3,}/u.test(linje)) continue;
    const sek = SEKSJON.find(([re]) => re.test(linje.trim()));
    if (sek) { kat = sek[1]; seksjon = linje.trim(); r = null; continue; }
    // RETTNAVN 265 ( E, L ) – navnet med store bokstaver, så pris (evt. 180/360 3/6 stk)
    const m = linje.match(/^(.+?)\s+(\d{2,4})(?:\s*\/\s*(\d{2,4}))?\b(.*)$/);
    if (kat && m && stor(m[1])) {
      const allerg = (m[4].match(/\(([^)]*)\)/) || [])[1] || '';
      const liste = allerg.split(',').map(a => a.trim()).filter(a => a && a !== '-');
      r = { navn: penNavn(m[1].replace(/[“”"]/g, '').trim()), pris: +m[2], pris2: m[3] ? +m[3] : null,
        antall: m[4].replace(/\(.*$/, '').trim(), allergener: liste.join(','), allergenerVis: liste.join(', '),
        beskrivelse: '', kategori: kat, seksjon };
      retter.push(r); continue;
    }
    if (kat && stor(linje) && linje.length < 40) { seksjon = linje.trim(); r = null; continue; }   // annen overskrift
    if (r) r.beskrivelse = (r.beskrivelse + ' ' + linje).trim();
  }
  retter.forEach(r => r.gruppe = gjett(r));
  return retter;
}

// Foreslår undergruppe ut fra navn, beskrivelse og allergener
function gjett(r) {
  const t = (r.navn + ' ' + r.beskrivelse).toLowerCase(), a = r.allergener.split(','), har = k => a.includes(k);
  const ord = re => re.test(t);
  if (r.kategori === 'forrett') {
    if (har('Sk') || har('Mo') || ord(/skjell|østers|huîtres|reke|hummer|krabbe|kamskjell|snegl/)) return 'Skalldyr';
    if (har('F') || ord(/fisk|laks|torsk|kveite|makrell|sild|tunfisk|kaviar|rogn/)) return 'Fisk';
    if (ord(/kjøtt|okse|kalv|kylling|and\b|andebryst|foie|lam|svin|gris|skinke|pølse|bacon|vilt|hjort|rein|terrine|pâté|tartar|kraft av okse|oksekraft/)) return 'Fugl/kjøtt';
    return 'Vegetar';
  }
  if (r.kategori === 'hovedrett') {
    if (har('Mo') || ord(/blåskjell|moules|skjell|reke/)) return 'Rimelig sjømat';
    if (har('F') || har('Sk') || ord(/fisk|piggvar|turbot|kveite|torsk|laks|sjøtunge|sole|breiflabb|lysing|skrei/)) return 'Fisk';
    if (ord(/entrec[ôo]te|okse|biff|indrefilet|lam|hjort|rein|vilt|and\b|andebryst|confit de canard|elg/)) return 'Rødt kjøtt';
    if (ord(/kylling|poulet|kalv|svin|gris|perlehøne|kalkun|vaktel|fugl/)) return 'Lyst kjøtt/fugl';
    return '';
  }
  if (ord(/sjokolade|chocolat|valrhona|kakao/)) return 'Sjokolade';
  if (ord(/ost\b|oster|fromage/)) return '';
  if (ord(/tarte|terte|kake|butterdeig|mille-?feuille|paris-brest|croissant|brioche|madeleine|financier|crumble|pai\b/)) return 'Bakverk';
  if (ord(/crème|creme|brûlée|brulee|panna|mousse|fløte|riz|is\b|parfait|vaniljeis/)) return 'Krem';
  if (ord(/sorbet|frukt|bær|eple|pære|sitron|appelsin|fiken|rabarbra|jordbær|plomme/)) return 'Frukt';
  return '';
}



// ---------- Ett sted: fra én meny-PDF oppdateres menyplan, gjestemeny og MEP ----------
const normTekst = s => String(s || '').trim().replace(/\s+/g, ' ').replace(/[\u2010-\u2015\u2212]/g, '-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const GJEST_KATEGORI = [
  [/^hu[iî]tres/i, 'Huîtres – Østers'], [/^entr[ée]es?/i, 'Entrées – Forretter'], [/^plats?/i, 'Plats – Hovedretter'],
  [/^fromages?/i, 'Fromage – Ost'], [/^desserts?/i, 'Desserts – Desserter']
];
const MEP_KATEGORI = { forrett: 'FORRETTER', hovedrett: 'HOVEDRETTER', dessert: 'DESSERTER' };

// Rettene slik gjestemenyen (meny.html) lagrer dem. Bruker samme kategoritekst som menyen har i dag.
function gjesteRetter(liste, gamle) {
  const kategori = seksjon => {
    const ord = normTekst(seksjon).split(/[\s-]/)[0];
    const finnes = gamle.find(r => normTekst(r.kategori).startsWith(ord));
    if (finnes) return finnes.kategori.trim();
    const std = GJEST_KATEGORI.find(([re]) => re.test(seksjon));
    return std ? std[1] : seksjon.charAt(0) + seksjon.slice(1).toLowerCase();
  };
  return liste.map((d, n) => {
    // «180/360 3/6 stk» → pris 180 og «3 stk 180 / 6 stk 360 — » først i beskrivelsen
    const a = d.antall.match(/^(\d+)\s*\/\s*(\d+)\s*(\S*)/) || [];
    const fler = d.pris2 ? (a[1] ? `${a[1]} ${a[3] || 'stk'} ${d.pris} / ${a[2]} ${a[3] || 'stk'} ${d.pris2}` : `${d.pris} / ${d.pris2}`) + ' — ' : '';
    return { meny: 'middag', kategori: kategori(d.seksjon), navn: d.navn, pris: d.pris, allergener: d.allergenerVis, beskrivelse: fler + d.beskrivelse, sort_order: n + 1 };
  });
}

// Bytter ut middagsmenyen. Dagens meny lagres først i Bibliotek; de gamle rettene slettes
// først når de nye er lagret, så menyen aldri står tom om noe feiler. kall(metode, sti, body).
async function erstattGjestemeny(liste, kall) {
  const gamle = await kall('GET', 'meny_retter?meny=eq.middag&select=*');
  if (gamle.length) await kall('POST', 'meny_snapshots', { meny: 'middag', retter: gamle });
  await kall('POST', 'meny_retter', gjesteRetter(liste, gamle));
  if (gamle.length) await kall('DELETE', `meny_retter?id=in.(${gamle.map(r => r.id).join(',')})`);
}

// Sammenligner menyen med kveldens kjøkken-MEP (rettene er «seksjoner» i prepp)
const MEP_RETTKAT = ['FORRETTER', 'HOVEDRETTER', 'DESSERTER'];
const likRett = (a, b) => { a = normTekst(a); b = normTekst(b); return a === b || (Math.min(a.length, b.length) >= 6 && (a.startsWith(b) || b.startsWith(a))); };
async function mepSjekk(liste, kall, mep) {
  mep = mep || await kall('GET', 'prepp?side=eq.kjokken&tidspunkt=eq.kveld&select=id,kategori,seksjon,tekst,sort_order');
  const seksjoner = [...new Set(mep.filter(i => i.seksjon && MEP_RETTKAT.includes(i.kategori)).map(i => i.seksjon))];
  return {
    mep,
    nye: liste.filter(d => !seksjoner.some(s => likRett(s, d.navn))),
    gamle: seksjoner.filter(s => !liste.some(d => likRett(s, d.navn))).map(s => ({ seksjon: s, antall: mep.filter(i => i.seksjon === s).length }))
  };
}
// Forslag til MEP for en ny rett: ett punkt per del av beskrivelsen
const mepForslag = d => d.beskrivelse.replace(/^\d+\s*(gr|g|stk)\s+/i, '').split(/,\s*|\s+og\s+/).map(t => t.trim()).filter(t => t.length > 2).slice(0, 8)
  .map(t => t.charAt(0).toUpperCase() + t.slice(1));
async function oppdaterMep(sjekk, { fjernGamle, lagNye }, kall) {
  if (fjernGamle && sjekk.gamle.length) {
    const ids = sjekk.mep.filter(i => sjekk.gamle.some(g => g.seksjon === i.seksjon)).map(i => i.id);
    if (ids.length) await kall('DELETE', `prepp?id=in.(${ids.join(',')})`);
  }
  if (lagNye && sjekk.nye.length) {
    let sort = sjekk.mep.reduce((m, i) => Math.max(m, i.sort_order || 0), 0);
    const rader = sjekk.nye.flatMap(d => mepForslag(d).map(tekst => ({ side: 'kjokken', tidspunkt: 'kveld', kategori: MEP_KATEGORI[d.kategori], seksjon: d.navn.toUpperCase(), tekst, ferdig: false, person: null, sort_order: ++sort })));
    if (rader.length) await kall('POST', 'prepp', rader);
  }
}
