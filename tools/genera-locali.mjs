// Andrea 25/12/2026: pagine pubbliche dei locali su girafree.it.
//  /l/<id>/        una pagina per locale (link "Condividi" dell'app, anteprima su WhatsApp)
//  /locali/<città>/ elenco per città (per farci trovare su Google)
// Solo i dati già pubblici nell'app (venue_public). Gira ogni notte con GitHub Actions (.github/workflows/locali.yml).
// Uso: SUPABASE_URL=... SUPABASE_KEY=<chiave publishable> node tools/genera-locali.mjs .
import fs from 'node:fs'; import path from 'node:path';
const OUT = process.argv[2] ?? '.';
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_KEY;
if (!URL_ || !KEY) throw new Error('servono SUPABASE_URL e SUPABASE_KEY');
const rows = [];
for (let from = 0; ; from += 1000) {
  const r = await fetch(`${URL_}/rest/v1/venue_public?select=id,name,kind,address,city,lat,lng,gf_level,aic_network,gf_features,website,phone,evidence_url,last_checked,community_check,community_text&order=name&limit=1000&offset=${from}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  const page = await r.json(); if (!Array.isArray(page)) throw new Error(JSON.stringify(page)); rows.push(...page); if (page.length < 1000) break;
}
const KIND = { ristorante: 'Ristorante', pizzeria: 'Pizzeria', bar: 'Bar', gelateria: 'Gelateria', pasticceria: 'Pasticceria', forno: 'Forno', fast_food: 'Street food', negozio: 'Negozio' };
const FEAT = { cucina_dedicata: 'Cucina o laboratorio dedicato', forno_separato: 'Forno separato', fritti_sg: 'Fritti senza glutine', asporto: 'Asporto', consegna: 'Consegna a domicilio', menu_sg: 'Menu senza glutine', friggitrice_separata: 'Friggitrice separata', pizza_sg: 'Pizza senza glutine', panini_sg: 'Panini senza glutine', pasta_sg: 'Pasta senza glutine', pane_sg: 'Pane senza glutine', dolci_sg: 'Dolci senza glutine', colazione_sg: 'Colazione senza glutine', birra_sg: 'Birra senza glutine', prodotti_confezionati: 'Prodotti confezionati', su_prenotazione: 'Senza glutine su prenotazione', personale_formato: 'Personale formato', circuito_aic_dichiarato: 'Dichiara adesione al circuito AIC', rischio_contaminazione: 'Possibile contaminazione' };
const COL = { ok: ['#2e9e5b', 'Evita la contaminazione (lo dichiara il locale)'], dubbio: ['#e0a100', 'Non dice come evita la contaminazione: chiedi sempre'], rischio: ['#e8483b', 'Il locale dice che può esserci contaminazione'] };
const contam = (v) => { const f = v.gf_features ?? []; if (f.includes('rischio_contaminazione')) return 'rischio'; if (v.community_check === 'confermato') return 'dubbio'; if (v.gf_level === 'only' || v.aic_network || f.includes('cucina_dedicata')) return 'ok'; return 'dubbio'; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const slug = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Anteprima per WhatsApp/Instagram con il nome del locale: un PNG per locale, creato solo se manca o se il nome cambia.
let Resvg = null; try { ({ Resvg } = await import('@resvg/resvg-js')); } catch { /* senza la libreria resta l'immagine generica */ }
const FONTS = ['tools/font/Fredoka-Bold.ttf', 'tools/font/Nunito-Regular.ttf'].map((f) => path.join(OUT, f)).filter((f) => fs.existsSync(f));
const LOGO = fs.existsSync(path.join(OUT, 'img/logo-girafree.svg')) ? fs.readFileSync(path.join(OUT, 'img/logo-girafree.svg'), 'utf8') : '';
const keepOg = new Set();
const PILL = { ok: 'Dichiara come evita la contaminazione', dubbio: 'Chiedi come evita la contaminazione', rischio: 'Possibile contaminazione' };
function ogImage(v, city) {
  if (!Resvg || FONTS.length < 2) return 'https://girafree.it/img/condivisione.png';
  const key = slug(`${v.name} ${city}`).slice(0, 60), file = `og/${v.id}-${key}.png`, abs = path.join(OUT, file);
  keepOg.add(file);
  if (!fs.existsSync(abs)) {
    const words = v.name.split(' '); const lines = ['']; for (const w of words) { if ((lines.at(-1) + ' ' + w).trim().length > 22 && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = (lines.at(-1) + ' ' + w).trim(); }
    const L = lines.slice(0, 3), fs1 = L.length > 2 ? 64 : 76;
    const vb = (LOGO.match(/viewBox="([^"]+)"/) ?? [])[1] ?? '0 0 684 228';
    const logo = LOGO ? `<svg x="70" y="72" width="270" height="90" viewBox="${vb}">${LOGO.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')}</svg>` : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#f59e0b"/><rect x="40" y="40" width="1120" height="550" rx="40" fill="#fff7e8"/>${logo}
<text font-family="Fredoka" font-weight="700" fill="#2b1a07" font-size="${fs1}">${L.map((l, i) => `<tspan x="70" y="${250 + i * (fs1 + 10)}">${esc(l)}</tspan>`).join('')}</text>
<text x="70" y="${250 + L.length * (fs1 + 10) + 20}" font-family="Nunito" font-size="38" fill="#5b3a1e">${esc([KIND[v.kind], city].filter(Boolean).join(' · '))}</text>
<rect x="70" y="500" width="${PILL[contam(v)].length * 14.5 + 62}" height="56" rx="28" fill="${COL[contam(v)][0]}"/><text x="100" y="538" font-family="Nunito" font-size="30" fill="#fff">${PILL[contam(v)]}</text></svg>`;
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, new Resvg(svg, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Nunito' } }).render().asPng());
  }
  return `https://girafree.it/${file}`;
}
const cityOf = (v) => (v.city ?? '').replace(/\s*\(?\b[A-Z]{2}\)?\s*$/, '').trim();
const date = (d) => d ? new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
const head = (title, desc, url, robots = '', og = 'https://girafree.it/img/condivisione.png', ld = null) => `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${robots}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${og}">${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}<meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:locale" content="it_IT">
<link rel="canonical" href="${url}"><link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="apple-touch-icon" href="/img/apple-touch-icon.png"><link rel="stylesheet" href="/stile.css?v=5"><link rel="stylesheet" href="/locali.css?v=1">
</head><body><header class="top"><div class="wrap"><a class="logo" href="/">gira<span>free</span></a><a class="pill" href="/locali/">Tutte le città</a></div></header><main class="loc wrap">`;
const foot = `</main><footer><div class="wrap"><div class="logo" style="font-size:26px;color:var(--crema)">gira<span>free</span></div>
<div>Ogni locale è stato controllato sul suo sito ufficiale nella data indicata: le cose cambiano, chiedi sempre conferma al locale prima di ordinare.</div>
<div>Dati: siti ufficiali dei locali; mappa e indirizzi © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a> (ODbL); alcuni numeri civici dall’Archivio nazionale dei numeri civici ANNCSU (Agenzia delle Entrate, ISTAT, CC BY 4.0). Sei il titolare? Scrivi a <a href="mailto:info@girafree.it">info@girafree.it</a> per correggere o togliere la scheda.</div>
<div><a href="/privacy/">Privacy</a> · <a href="/termini/">Termini</a> · Questo sito non usa cookie, né statistiche, né pubblicità. © 2026 Girafree</div></div></footer></body></html>`;
const card = (v, link = true) => { const c = contam(v); const f = (v.gf_features ?? []).filter((x) => FEAT[x] && x !== 'rischio_contaminazione');
  const tags = [v.gf_level === 'only' ? '100% senza glutine' : null, v.aic_network ? 'Circuito AIC' : null, ...f.map((x) => FEAT[x])].filter(Boolean);
  return `<article class="v"><span class="dot" style="background:${COL[c][0]}"></span><div><h${link ? 3 : 1}>${link ? `<a href="/l/${v.id}/">${esc(v.name)}</a>` : esc(v.name)}</h${link ? 3 : 1}>
<p class="meta">${esc(KIND[v.kind] ?? '')}${v.address ? ' · ' + esc(v.address) : ''}${cityOf(v) ? ', ' + esc(cityOf(v)) : ''}</p><p class="c" style="color:${COL[c][0]}">${COL[c][1]}</p>
${tags.length ? `<p class="tags">${tags.slice(0, link ? 5 : 20).map((t) => `<span>${esc(t)}</span>`).join('')}</p>` : ''}</div></article>`; };
fs.rmSync(path.join(OUT, 'l'), { recursive: true, force: true }); fs.rmSync(path.join(OUT, 'locali'), { recursive: true, force: true });
const byCity = new Map();
for (const v of rows) {
  const city = cityOf(v); if (city) { const k = slug(city); if (!byCity.has(k)) byCity.set(k, { name: city, list: [] }); byCity.get(k).list.push(v); }
  const title = `${v.name}${city ? ', ' + city : ''}: senza glutine | Girafree`;
  const desc = `${KIND[v.kind] ?? 'Locale'} con opzioni senza glutine${city ? ' a ' + city : ''}. ${COL[contam(v)][1]}. Controllato da Girafree sul sito ufficiale.`;
  const maps = `https://maps.apple.com/?q=${encodeURIComponent(v.name)}&ll=${v.lat},${v.lng}`;
  const btn = [v.website ? `<a class="b" href="${esc(v.website)}" rel="noopener nofollow">Sito del locale</a>` : '', v.phone ? `<a class="b" href="tel:${esc(v.phone.replace(/\s/g, ''))}">Chiama</a>` : '', `<a class="b" href="${maps}" rel="noopener">Indicazioni</a>`].join('');
  const SCHEMA = { ristorante: 'Restaurant', pizzeria: 'Restaurant', bar: 'BarOrPub', gelateria: 'IceCreamShop', pasticceria: 'Bakery', forno: 'Bakery', fast_food: 'FastFoodRestaurant', negozio: 'Store' };
  const ld = { '@context': 'https://schema.org', '@type': SCHEMA[v.kind] ?? 'LocalBusiness', name: v.name, url: `https://girafree.it/l/${v.id}/`,
    address: { '@type': 'PostalAddress', streetAddress: v.address ?? undefined, addressLocality: city || undefined, addressCountry: 'IT' },
    geo: { '@type': 'GeoCoordinates', latitude: v.lat, longitude: v.lng }, telephone: v.phone ?? undefined, sameAs: v.website ? [v.website] : undefined };
  if (['Restaurant', 'FastFoodRestaurant', 'Bakery', 'IceCreamShop', 'BarOrPub'].includes(ld['@type'])) ld.servesCuisine = 'Senza glutine';
  const og = ogImage(v, city);
  const body = head(title, desc, `https://girafree.it/l/${v.id}/`, '', og, ld) + card(v, false) +
    (v.community_text ? `<p>${esc(v.community_text)}</p>` : '') + `<p class="btns">${btn}</p>` +
    `<p class="small">${v.evidence_url ? `<a href="${esc(v.evidence_url)}" rel="noopener nofollow">Fonte: sito del locale</a>` : ''}${date(v.last_checked) ? ` · controllato il ${date(v.last_checked)}` : ''}</p>` +
    (city ? `<p><a href="/locali/${slug(city)}/">Altri locali senza glutine a ${esc(city)}</a></p>` : '') +
    `<div class="app"><strong>Girafree</strong>, l’app di Gira per mangiare senza glutine: mappa, recensioni sulla sicurezza e negozi con i buoni celiachia. Presto su App Store e Google Play.</div>` + foot;
  fs.mkdirSync(path.join(OUT, 'l', v.id), { recursive: true }); fs.writeFileSync(path.join(OUT, 'l', v.id, 'index.html'), body);
}
const cities = [...byCity.entries()].sort((a, b) => b[1].list.length - a[1].list.length || a[1].name.localeCompare(b[1].name));
for (const [k, c] of cities) {
  const order = { ok: 0, dubbio: 1, rischio: 2 }; c.list.sort((a, b) => order[contam(a)] - order[contam(b)] || a.name.localeCompare(b.name));
  const n = c.list.length, title = `Senza glutine a ${c.name}: ${n} ${n === 1 ? 'locale' : 'locali'} | Girafree`;
  const body = head(title, `Dove mangiare senza glutine a ${c.name}: ${n} tra ristoranti, pizzerie, bar e negozi, controllati sul loro sito ufficiale.`, `https://girafree.it/locali/${k}/`) +
    `<h1>Senza glutine a ${esc(c.name)}</h1><p>${n} ${n === 1 ? 'locale controllato' : 'locali controllati'} sul sito ufficiale. Verde: il locale dichiara come evita la contaminazione. Giallo: non lo dice, chiedi sempre. Rosso: ammette che può esserci.</p>` +
    c.list.map((v) => card(v)).join('') + foot;
  fs.mkdirSync(path.join(OUT, 'locali', k), { recursive: true }); fs.writeFileSync(path.join(OUT, 'locali', k, 'index.html'), body);
}
fs.mkdirSync(path.join(OUT, 'locali'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'locali', 'index.html'), head('Locali senza glutine in Italia, città per città | Girafree', `${rows.length} locali senza glutine in ${cities.length} città, controllati sul loro sito ufficiale.`, 'https://girafree.it/locali/') +
  `<h1>Locali senza glutine, città per città</h1><p>${rows.length} locali in ${cities.length} città, ognuno controllato sul suo sito ufficiale.</p>` +
  `<input id="q" class="q" type="search" placeholder="Cerca la tua città" aria-label="Cerca la tua città" autocomplete="off"><ul class="cities" id="cl">` +
  cities.map(([k, c]) => `<li data-n="${esc(slug(c.name).replace(/-/g, ' '))}"><a href="/locali/${k}/">${esc(c.name)}</a> <span>${c.list.length}</span></li>`).join('') + '</ul>' +
  `<script>const q=document.getElementById('q'),li=[...document.querySelectorAll('#cl li')],n=s=>s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();q.addEventListener('input',()=>{const v=n(q.value);li.forEach(l=>l.hidden=v&&!(' '+l.dataset.n).includes(' '+v));});const p=new URLSearchParams(location.search).get('q');if(p){q.value=p;q.dispatchEvent(new Event('input'));}</script>` + foot);
fs.writeFileSync(path.join(OUT, 'locali', 'citta.json'), JSON.stringify(cities.map(([k, c]) => [c.name, k, c.list.length])));
if (fs.existsSync(path.join(OUT, 'og'))) for (const f of fs.readdirSync(path.join(OUT, 'og'))) if (!keepOg.has(`og/${f}`)) fs.rmSync(path.join(OUT, 'og', f));
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://girafree.it/</loc><lastmod>${today}</lastmod></url>\n  <url><loc>https://girafree.it/locali/</loc><lastmod>${today}</lastmod></url>\n` +
  cities.map(([k]) => `  <url><loc>https://girafree.it/locali/${k}/</loc><lastmod>${today}</lastmod></url>`).join('\n') + '\n' + rows.map((v) => `  <url><loc>https://girafree.it/l/${v.id}/</loc><lastmod>${today}</lastmod></url>`).join('\n') + '\n</urlset>\n');
console.log('locali', rows.length, 'città', cities.length);
