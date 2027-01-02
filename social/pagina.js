// Pagina social di Girafree. I permessi veri stanno nel database (migrazione 0041), qui c'è solo l'interfaccia.
(() => {
'use strict';
const BASE = 'https://tjulnwvwnrheghtntccc.supabase.co', KEY = 'sb_publishable_CspCA5IOBcHufFfMJh--OA_gM9DHjpX';
const NOMI = { instagram: 'Instagram', threads: 'Threads', facebook: 'Facebook' }, CODA = '\n\nSeguimi anche su Instagram: @girafreeapp';
const $ = (id) => document.getElementById(id), main = $('main');
let sess = null, io = null, coll = {}, posts = [], timer = 0, aperto = null, url = new Map();

function h(tag, attr, ...figli) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...figli.flat().filter((x) => x != null && x !== false)); return e;
}
const gira = (posa, cls) => h('img', { src: `/img/gira-${posa}.svg`, alt: '', class: cls });
let avvisoT; function avviso(t, male) { const a = $('avviso'); a.textContent = t; a.className = male ? 'male' : ''; a.hidden = false; clearTimeout(avvisoT); avvisoT = setTimeout(() => { a.hidden = true; }, male ? 7000 : 3500); }
const data = (s) => new Date(s).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// ---------- Collegamento ----------
const ERR = { limite_giornaliero: 'Per oggi le 10 richieste a Gira sono finite. Domani si riparte.', post_chiuso: 'Questo post è già uscito o sta uscendo.', manca_immagine: 'Prima serve un’immagine.', manca_testo: 'Prima scrivi il testo del post.',
  data_non_valida: 'Scegli un giorno e un’ora che devono ancora venire.', ordine_cambiato: 'Nel frattempo i programmati sono cambiati. Riprova adesso.', non_consentito: 'Questo account non può farlo.', valore_non_valido: 'Il codice incollato non sembra completo.', immagini_non_valide: 'Non riesco a leggere queste immagini.' };
function spiega(e) {
  const m = String(e?.message || e);
  if (m.startsWith('manca_collegamento_')) return `${NOMI[m.slice(19)] || 'Un social'} non è ancora collegato. Ci pensa Andrea da “Collegamenti”.`;
  if (ERR[m]) return ERR[m];
  return e instanceof TypeError ? 'Non riesco a collegarmi. Controlla la connessione e riprova.' : m.includes(' ') ? m : 'Qualcosa non ha funzionato. Riprova tra poco.';
}
function salvaSess(s) { sess = s && { a: s.access_token, r: s.refresh_token, f: Date.now() + (s.expires_in - 60) * 1000 }; if (sess) localStorage.setItem('gf-social', JSON.stringify(sess)); else localStorage.removeItem('gf-social'); }
async function auth(p, body, tok) {
  const r = await fetch(`${BASE}/auth/v1/${p}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(tok && { Authorization: `Bearer ${tok}` }) }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error_code || j.code || 'auth'); e.stato = r.status; throw e; } return j;
}
let rinnovo; async function token() {
  if (Date.now() < sess.f) return sess.a;
  rinnovo ??= auth('token?grant_type=refresh_token', { refresh_token: sess.r }).then(salvaSess, (e) => { if (e.stato >= 400 && e.stato < 500) { salvaSess(null); entra(); } throw e; }).finally(() => { rinnovo = null; });
  await rinnovo; return sess.a;
}
async function api(p, method = 'GET', body, altri) {
  const grezzo = body instanceof Blob;
  const r = await fetch(BASE + p, { method, headers: { apikey: KEY, Authorization: `Bearer ${await token()}`, ...(!grezzo && body !== undefined && { 'Content-Type': 'application/json' }), ...altri }, body: body === undefined ? undefined : grezzo ? body : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { /* vuoto */ }
  if (!r.ok) throw new Error(j?.message || j?.errore || `errore_${r.status}`);
  return j;
}
const rest = (p, m, b) => api(`/rest/v1/${p}`, m, b, m && m !== 'GET' ? { Prefer: 'return=representation' } : undefined), rpc = (f, b = {}) => api(`/rest/v1/rpc/${f}`, 'POST', b);
async function firma(percorsi) {
  const servono = [...new Set(percorsi)].filter((p) => p && !(url.get(p)?.fino > Date.now()));
  if (servono.length) for (const x of await api('/storage/v1/object/sign/social', 'POST', { expiresIn: 7200, paths: servono })) if (x.signedURL) url.set(x.path, { u: `${BASE}/storage/v1${x.signedURL}`, fino: Date.now() + 6e6 });
}
const ind = (p) => url.get(p)?.u;
const fai = (b, f) => async (ev) => { ev?.preventDefault?.(); if (b.disabled) return; b.disabled = true; try { await f(ev); } catch (e) { avviso(spiega(e), true); } finally { b.disabled = false; } };
function tasto(testo, cls, f) { const b = h('button', { type: 'button', class: `t ${cls}` }, testo); b.addEventListener('click', fai(b, f)); return b; }
// Chiede conferma nella pagina, senza finestre del browser.
function conConferma(testo, cls, domanda, si, f) {
  const box = h('div', { class: 'fila' }), prima = h('button', { type: 'button', class: `t ${cls}` }, testo);
  const indietro = () => box.replaceChildren(prima);
  prima.addEventListener('click', () => { const ok = tasto(si, cls, async () => { try { await f(); } finally { if (box.isConnected) indietro(); } }); box.replaceChildren(h('span', {}, domanda), ok, h('button', { type: 'button', class: 't no', onclick: indietro }, 'No')); ok.focus(); });
  indietro(); return box;
}

// ---------- Accesso ----------
function entra() {
  clearTimeout(timer); aperto = null; $('schede').hidden = true; $('conto').replaceChildren();
  const email = h('input', { type: 'email', id: 'email', autocomplete: 'username', required: true, autocapitalize: 'none' }), pw = h('input', { type: 'password', id: 'pw', autocomplete: 'current-password', required: true });
  const b = h('button', { class: 'go', type: 'submit' }, 'Entra');
  const form = h('form', { novalidate: true }, h('label', { for: 'email' }, 'Email'), email, h('label', { for: 'pw' }, 'Password'), pw, b);
  form.addEventListener('submit', fai(b, async () => {
    try { salvaSess(await auth('token?grant_type=password', { email: email.value.trim(), password: pw.value })); }
    catch (e) { throw new Error(e.message === 'invalid_credentials' ? 'Email o password non giuste.' : e.stato === 429 ? 'Troppi tentativi, aspetta qualche minuto.' : spiega(e)); }
    await avvia();
  }));
  const nuova = h('button', { type: 'button', class: 'link' }, 'Primo accesso o password dimenticata');
  nuova.addEventListener('click', fai(nuova, async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { email.focus(); throw new Error('Scrivi prima la tua email qui sopra.'); }
    await auth('recover', { email: email.value.trim() });
    avviso('Se l’indirizzo è quello giusto, tra poco ti arriva un’email per scegliere la password.');
  }));
  main.replaceChildren(h('div', { class: 'box' }, gira('felice'), h('h1', {}, 'I social di Gira'), form, h('div', { class: 'center' }, nuova)));
}
async function esci() { try { await auth('logout?scope=local', {}, sess.a); } catch { /* esce lo stesso */ } salvaSess(null); posts = []; url.clear(); entra(); }
async function avvia() {
  const [m] = await rest('social_membri?select=user_id,nome,titolare');
  if (!m) { salvaSess(null); entra(); return avviso('Questo account non ha accesso alla pagina social.', true); }
  io = m; coll = await rpc('social_collegamenti');
  $('conto').replaceChildren(io.titolare ? h('button', { class: 'link', type: 'button', onclick: () => { location.hash = 'collegamenti'; } }, 'Collegamenti') : '', h('button', { class: 'link', type: 'button', onclick: esci }, 'Esci'));
  await vai();
}

// ---------- Elenchi ----------
const SCHEDE = [['storico', 'Storico'], ['nuovo', 'Nuovo post'], ['programmati', 'Programmati']];
async function carica() {
  posts = await rest('social_post?select=*,social_versioni(n,slides,fonte,fondo),social_messaggi(stato)&order=esce_at.desc.nullsfirst,created_at.desc');
  const vere = posts.map((p) => copertina(p)).filter(Boolean); await firma(vere);
}
const versione = (p, n = p.versione) => p.social_versioni.find((v) => v.n === n), copertina = (p) => versione(p)?.slides[0]?.jpg;
const lavora = (p) => p.social_messaggi.some((m) => m.stato !== 'fatto');
function stato(p) {
  if (p.stato === 'pubblicato') return data(p.esce_at); if (p.stato === 'programmato') return `Esce ${data(p.esce_at)}`; if (p.stato === 'in_uscita') return 'Sta uscendo adesso';
  if (p.stato === 'errore') return 'Da controllare'; return lavora(p) ? 'Gira ci sta lavorando' : p.versione ? 'Pronto da guardare' : 'Senza immagine';
}
function griglia(l, vuoto) {
  if (!l.length) return h('p', { class: 'sotto' }, vuoto);
  return h('ul', { class: 'griglia' }, l.map((p) => h('li', {}, h('button', { type: 'button', onclick: () => { location.hash = `post/${p.id}`; } },
    h('div', { class: 'foto' }, copertina(p) ? h('img', { src: ind(copertina(p)), alt: '', loading: 'lazy' }) : gira('pensierosa', 'vuota')),
    h('div', { class: 'dati' }, h('b', {}, p.titolo), h('small', { class: p.stato === 'errore' ? 'male' : '' }, stato(p)))))));
}
// ---------- Sfondo ----------
const FONDI = [['savana', 'Savana'], ['crema', 'Crema'], ['verde', 'Verde'], ['mio', 'Personalizzato']];
function sfondo(nome) {
  const com = h('textarea', { id: `${nome}-com`, maxLength: 500, rows: 3, placeholder: 'Per esempio, un tramonto nella savana con due acacie' });
  const box = h('div', { class: 'campo', hidden: true }, h('label', { for: `${nome}-com` }, 'Come vorresti lo sfondo?'), com, h('p', { class: 'conta' }, 'Gira lo disegna, quindi niente foto vere.'));
  let scelto = null;
  const b = FONDI.map(([k, t]) => h('button', { type: 'button', class: `fondo f-${k}`, 'aria-pressed': 'false', onclick: () => {
    scelto = scelto === k ? null : k; b.forEach((x, i) => x.setAttribute('aria-pressed', String(FONDI[i][0] === scelto))); box.hidden = scelto !== 'mio'; if (scelto === 'mio') com.focus();
  } }, h('span', { 'aria-hidden': 'true' }), t));
  return { el: h('div', {}, h('div', { class: 'campo', role: 'group', 'aria-label': 'Sfondo' }, h('p', { class: 'etichetta' }, 'Sfondo'), h('div', { class: 'fondi' }, b), h('p', { class: 'conta' }, 'Se non scegli, ci pensa Gira.')), box),
    testo() { if (!scelto) return ''; if (scelto !== 'mio') return `Sfondo ${scelto}.`; if (!com.value.trim()) { com.focus(); throw new Error('Descrivi come vorresti lo sfondo.'); } return `Sfondo personalizzato, ${com.value.trim()}`; },
    usato: () => !!scelto || !!com.value };
}
const unisci = (...t) => t.map((x) => x.trim()).filter(Boolean).join('\n\n');
let inScrittura = () => false;

// ---------- Post suggerito ----------
const TEMI = { celiachia: 'Celiachia', novita: 'Novità', app: 'Dall’app' };
function suggerito(usa) {
  const box = h('div', { 'aria-live': 'polite' });
  const chiedi = async () => {
    const i = await rpc('social_idea');
    if (!i) { box.replaceChildren(h('p', { class: 'nota2' }, coll.claude ? 'Gira sta cercando idee nuove. Riprova tra qualche minuto.' : 'Le idee sono finite. Gira ne cerca altre appena Andrea finisce il collegamento.')); return; }
    box.replaceChildren(h('div', { class: 'riquadro idea' }, h('small', {}, TEMI[i.tema]), h('h2', {}, i.titolo), h('p', {}, i.idea), i.fonte && h('p', {}, h('a', { href: i.fonte, target: '_blank', rel: 'noopener noreferrer' }, 'Leggi la fonte')),
      h('div', { class: 'fila' }, tasto('Usa questa idea', 'si', async () => { usa(i); box.replaceChildren(); }), tasto('Un’altra idea', 'no', chiedi))));
  };
  return h('div', { class: 'suggerito' }, tasto('Suggeriscimi un post', 'no', chiedi), box);
}
function pagNuovo() {
  const sf = sfondo('nuovo'); let presa = null;
  const titolo = h('input', { type: 'text', id: 'titolo', maxLength: 120 }), idea = h('textarea', { id: 'idea', maxLength: 2400, rows: 5 });
  const crea = async () => { if (!titolo.value.trim()) { titolo.focus(); throw new Error('Dai un nome al post, serve solo a voi per ritrovarlo.'); } return (await rest('social_post', 'POST', { titolo: titolo.value.trim() }))[0].id; };
  const form = h('div', { class: 'riquadro' },
    h('div', { class: 'campo' }, h('label', { for: 'titolo' }, 'Nome del post'), titolo),
    h('div', { class: 'campo' }, h('label', { for: 'idea' }, 'La tua idea'), idea, h('p', { class: 'conta' }, 'Racconta a Gira cosa deve dire il post e che tono vuoi. Lei prepara immagine e testo.')), sf.el,
    h('div', { class: 'fila' }, tasto('Fallo preparare a Gira', 'si', async () => {
      if (!idea.value.trim()) { idea.focus(); throw new Error('Scrivi la tua idea, anche in due parole.'); }
      const testo = unisci(idea.value, presa?.fonte && idea.value.includes(presa.idea.slice(0, 40)) ? `Fonte ${presa.fonte}` : '', sf.testo());
      if (!(await rpc('social_rimaste'))) throw new Error('limite_giornaliero');
      const id = await crea(); await rpc('social_chiedi', { q_post: id, q_testo: testo }); if (presa) await rpc('social_idea_usata', { q_id: presa.id }).catch(() => {}); location.hash = `post/${id}`;
    }), tasto('Ho già l’immagine', 'no', async () => { location.hash = `post/${await crea()}`; })));
  inScrittura = () => titolo.value || idea.value || sf.usato() || document.querySelector('.idea');
  const sug = suggerito((i) => { presa = i; titolo.value = i.titolo; idea.value = i.idea; titolo.scrollIntoView({ block: 'center' }); avviso('Idea copiata qui sotto. Cambiala come vuoi.'); });
  return [h('h1', {}, 'Nuovo post'), claudeSpento(), sug, form, h('h2', {}, 'In lavorazione'), griglia(posts.filter((p) => ['bozza', 'errore'].includes(p.stato)), 'Nessun post in lavorazione.')];
}
const claudeSpento = () => (coll.claude ? null : h('p', { class: 'nota2' }, 'Gira non riceve ancora le richieste da sola. Puoi scriverle lo stesso, le legge appena Andrea finisce il collegamento.'));

// ---------- Continuità dei colori ----------
// Colore del fondo letto ai bordi dell'immagine, sopra la barra. Stessa funzione in social-studio/studio.mjs.
const FONDI_RGB = { savana: [245, 158, 11], crema: [255, 247, 232], verde: [46, 158, 91] };
function coloreFondo(px, w, h) {
  const voti = {}; let tot = 0;
  for (const x of [0.015, 0.985]) for (let y = 0.02; y < 0.85; y += 0.04) {
    const i = (Math.floor(y * h) * w + Math.floor(x * w)) * 4, k = Object.keys(FONDI_RGB).find((c) => Math.hypot(...FONDI_RGB[c].map((v, j) => v - px[i + j])) < 45); tot++; if (k) voti[k] = (voti[k] || 0) + 1;
  }
  return Object.keys(voti).find((k) => voti[k] / tot >= 0.75) || 'altro';
}
const GIRO = ['savana', 'crema', 'verde'], dopo = (c) => GIRO[(GIRO.indexOf(c) + 1) % 3];
let chiuse = new Set();
// Segue l'ordine in cui i post escono su Instagram. Dopo uno sbaglio vale sia ripartire dal colore uscito sia tenere il posto nella riga, così un errore non ne trascina altri.
function stacchi(lista) {
  const fuori = new Map(); let ammessi = null, atteso = null;
  lista.forEach((p, i) => {
    const c = versione(p)?.fondo, ok = !c || !ammessi || ammessi.includes(c);
    if (!ok && !['pubblicato', 'in_uscita'].includes(p.stato)) fuori.set(p.id, { riga: Math.floor(i / 3), atteso, colore: c });
    const noto = GIRO.includes(c); atteso = ok && noto ? c : atteso || (noto ? c : 'savana'); ammessi = [...new Set([dopo(atteso), ...(noto ? [dopo(c)] : [])])]; atteso = dopo(atteso);
  });
  return fuori;
}

// ---------- Programmati, con l'ordine da cambiare ----------
let trascina = null;
function programmati() {
  const l = posts.filter((p) => ['programmato', 'in_uscita'].includes(p.stato)).sort((a, b) => new Date(a.esce_at) - new Date(b.esce_at) || (a.id < b.id ? -1 : 1));
  if (!l.length) return h('p', { class: 'sotto' }, 'Nessun post programmato.');
  let aggiorna = () => {};
  const mobile = (p) => p.stato === 'programmato' && new Date(p.esce_at) > Date.now() + 12e4, ore = l.filter(mobile).map((p) => p.esce_at), ol = h('ol', { class: 'ordine' });
  const ids = () => [...ol.querySelectorAll('li[data-id]')].map((x) => x.dataset.id), prima = l.filter(mobile).map((p) => p.id);
  const orari = () => ol.querySelectorAll('li[data-id]').forEach((li, i, t) => { li.querySelector('small').textContent = data(ore[i]); li.querySelector('.su').disabled = i === 0; li.querySelector('.giu').disabled = i === t.length - 1; });
  const salva = async () => {
    const nuovo = ids(); if (nuovo.join() === prima.join()) return;
    ol.classList.add('salva'); try { await rpc('social_riordina', { q_ids: nuovo }); prima.splice(0, prima.length, ...nuovo); const t = {}; nuovo.forEach((id, i) => { t[id] = ore[i]; }); posts.forEach((p) => { if (t[p.id]) p.esce_at = t[p.id]; }); aggiorna(); avviso('Ordine cambiato.'); }
    catch (e) { await vai(); throw e; } finally { ol.classList.remove('salva'); }
  };
  const sposta = (li, su) => async () => { const v = su ? li.previousElementSibling : li.nextElementSibling; if (!v?.dataset.id) return; if (su) v.before(li); else v.after(li); orari(); const b = li.querySelector(su ? '.su' : '.giu'); (b.disabled ? li.querySelector(su ? '.giu' : '.su') : b).focus(); await salva(); };
  const occupato = (f) => async () => { if (ol.classList.contains('salva')) return; try { await f(); } catch (e) { avviso(spiega(e), true); } };
  for (const p of l) {
    const apri = h('button', { type: 'button', class: 'apri', onclick: () => { location.hash = `post/${p.id}`; } }, copertina(p) ? h('img', { src: ind(copertina(p)), alt: '', draggable: false }) : null, h('span', {}, h('b', {}, p.titolo), h('small', {}, p.stato === 'in_uscita' ? 'Sta uscendo adesso' : data(p.esce_at))));
    if (!mobile(p) || ore.length < 2) { ol.append(h('li', { 'data-post': p.id }, apri)); continue; }
    const li = h('li', { 'data-id': p.id, 'data-post': p.id }), presa = h('span', { class: 'presa', title: 'Trascina per spostare', 'aria-hidden': 'true' }, '⠿');
    li.append(presa, apri, h('span', { class: 'frecce' }, h('button', { type: 'button', class: 'su', 'aria-label': `Sposta prima ${p.titolo}`, onclick: occupato(sposta(li, true)) }, '↑'), h('button', { type: 'button', class: 'giu', 'aria-label': `Sposta dopo ${p.titolo}`, onclick: occupato(sposta(li, false)) }, '↓')));
    presa.addEventListener('pointerdown', (e) => { if (ol.classList.contains('salva') || trascina || e.button) return; e.preventDefault(); trascina = li; li.classList.add('su-mano'); presa.setPointerCapture(e.pointerId); });
    presa.addEventListener('pointermove', (e) => {
      if (trascina !== li) return; if (e.clientY < 80) scrollBy(0, -12); else if (e.clientY > innerHeight - 80) scrollBy(0, 12);
      const passa = [], dietro = [];
      // si spostano gli altri e mai quello in mano, altrimenti il telefono perde il dito
      for (const x of [...ol.querySelectorAll('li[data-id]')]) { if (x === li) continue; const r = x.getBoundingClientRect(), meta = r.top + r.height / 2, dopo = li.compareDocumentPosition(x) & 4; if (dopo && e.clientY > meta) passa.push(x); else if (!dopo && e.clientY < meta) dietro.push(x); }
      if (passa.length) li.before(...passa); if (dietro.length) li.after(...dietro);
      orari();
    });
    const fine = occupato(async () => { if (trascina !== li) return; trascina = null; li.classList.remove('su-mano'); await salva(); });
    presa.addEventListener('pointerup', fine); presa.addEventListener('pointercancel', fine); ol.append(li);
  }
  if (ore.length > 1) orari();
  // un avviso per riga da 3, sul primo post fuori posto
  const avvisi = () => {
    ol.querySelectorAll('.stacco').forEach((x) => x.remove()); ol.querySelectorAll('li.rotto').forEach((x) => x.classList.remove('rotto'));
    const fila = posts.filter((p) => ['pubblicato', 'in_uscita', 'programmato'].includes(p.stato) && p.canali.includes('instagram')).sort((a, b) => new Date(a.esce_at) - new Date(b.esce_at) || (a.id < b.id ? -1 : 1)), viste = new Set(chiuse);
    for (const [id, s] of stacchi(fila)) {
      if (viste.has(s.riga)) continue; viste.add(s.riga); const li = ol.querySelector(`li[data-post="${id}"]`); if (!li) continue;
      const x = h('button', { type: 'button', class: 'chiudi', 'aria-label': 'Chiudi l’avviso' }, '×');
      x.addEventListener('click', fai(x, async () => { await rpc('social_riga_chiudi', { q_riga: s.riga }); chiuse.add(s.riga); avvisi(); }));
      li.classList.add('rotto'); li.prepend(h('div', { class: 'stacco', role: 'note' }, h('p', {}, h('b', {}, 'Attenzione, la continuità di colori non è rispettata.'), ` Cambia lo sfondo o crea altri post per risolvere il problema. Qui andrebbe ${s.atteso}${s.colore === 'altro' ? '' : ` e invece è ${s.colore}`}.`), x));
    }
  };
  aggiorna = avvisi; avvisi(); return ol;
}

// ---------- Un post ----------
function editor(p, messaggi, rimaste) {
  const modificabile = ['bozza', 'programmato', 'errore'].includes(p.stato); let n = p.versione, pag = 0;
  const sx = h('div', { class: 'sx' });
  const vista = () => {
    const v = versione(p, n);
    if (!v) { sx.replaceChildren(h('div', { class: 'segnaposto' }, gira('pensierosa'), h('p', {}, lavora(p) ? 'Gira sta preparando l’immagine. Di solito bastano pochi minuti.' : 'Ancora nessuna immagine.')), carico()); return; }
    pag = Math.min(pag, v.slides.length - 1); const s = v.slides[pag], nome = `girafree-${p.titolo.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}${v.slides.length > 1 ? `-${pag + 1}` : ''}`;
    const giu = (k, t, est) => s[k] && h('a', { class: 't no', href: `${ind(s[k])}&download=${nome}${est}` }, t);
    sx.replaceChildren(...[h('img', { class: 'grande', src: ind(s.jpg), alt: `Immagine del post ${p.titolo}` }),
      v.slides.length > 1 && h('div', { class: 'fila pagine' }, v.slides.map((_, i) => h('button', { type: 'button', 'aria-pressed': String(i === pag), 'aria-label': `Immagine ${i + 1} di ${v.slides.length}`, onclick: () => { pag = i; vista(); } }, String(i + 1)))),
      p.social_versioni.length > 1 && modificabile && scelta(),
      h('div', { class: 'riquadro', style: null }, h('h2', {}, 'Scarica'), h('div', { class: 'fila' }, giu('svg', 'Vettoriale', '.svg'), giu('svg_testo', 'Vettoriale con testi modificabili', '-testi.svg'), s.png ? giu('png', 'Immagine PNG', '.png') : giu('jpg', 'Immagine JPG', '.jpg')),
        s.svg_testo && h('p', { class: 'conta' }, 'Il vettoriale si apre uguale ovunque. Quello con i testi modificabili vuole i font Fredoka e Nunito installati, che sono gratuiti.'), !s.svg && h('p', { class: 'conta' }, 'Di questa versione c’è solo l’immagine.')),
      modificabile && carico()].filter(Boolean));
    sx.querySelector('.riquadro').classList.add('scarica');
  };
  const scelta = () => {
    const sel = h('select', { id: 'vers' }, [...p.social_versioni].sort((a, b) => b.n - a.n).map((v) => h('option', { value: String(v.n), selected: v.n === n }, `Versione ${v.n}, ${v.fonte === 'gira' ? 'fatta da Gira' : 'caricata'}${v.n === p.versione ? ' (in uso)' : ''}`)));
    sel.addEventListener('change', () => { n = +sel.value; pag = 0; vista(); });
    return h('div', { class: 'riquadro' }, h('label', { for: 'vers' }, 'Versioni'), sel, n !== p.versione && h('div', { class: 'fila', style: null }, tasto('Usa questa versione', 'si', async () => { await rpc('social_scegli', { q_post: p.id, q_n: n }); await ricarica('Ora si usa questa versione.'); })));
  };
  const carico = () => {
    const f = h('input', { type: 'file', id: 'file', multiple: true, accept: 'image/png,image/jpeg,image/svg+xml', hidden: true }), b = tasto('Carica la tua versione', 'no', async () => f.click());
    f.addEventListener('change', fai(b, async () => { if (!f.files.length) return; b.textContent = 'Carico…'; try { await caricaFile(p, [...f.files]); await ricarica('Versione caricata.'); } finally { b.textContent = 'Carica la tua versione'; f.value = ''; } }));
    return h('div', { class: 'riquadro' }, h('h2', {}, 'Ricarica'), b, f, h('p', { class: 'conta' }, 'Vanno bene PNG, JPG o SVG. Da Photoshop esporta in PNG. Per un carosello scegli più file insieme, vanno in ordine di nome.'));
  };
  vista();

  const dx = h('div', {});
  if (p.errore) dx.append(h('p', { class: 'nota2 male' }, p.errore));
  if (p.stato === 'programmato') dx.append(h('p', { class: 'nota2' }, `Esce ${data(p.esce_at)} su ${p.canali.map((c) => NOMI[c]).join(', ')}.`));
  if (p.stato === 'in_uscita') dx.append(h('p', { class: 'nota2' }, 'Sta uscendo adesso. Ci vuole circa un minuto.'));
  const usciti = Object.entries(p.risultati).filter(([, r]) => r.url);
  if (usciti.length) dx.append(h('div', { class: 'riquadro' }, h('h2', {}, 'Guardalo online'), h('div', { class: 'fila' }, usciti.map(([c, r]) => h('a', { class: 't no', href: r.url, target: '_blank', rel: 'noopener' }, NOMI[c])))));
  if (!modificabile) { dx.append(h('div', { class: 'riquadro' }, h('h2', {}, 'Testo del post'), h('p', { class: 'testo-fisso' }, p.testo))); return [testa(p), h('div', { class: 'editor' }, sx, dx)]; }

  // richieste a Gira
  const sf = sfondo('mod'), ric = h('textarea', { id: 'ric', maxLength: 2400, placeholder: 'Per esempio, fai il titolo più grande e cambia la faccia di Gira' });
  dx.append(h('div', { class: 'riquadro' }, h('h2', {}, 'Chiedi a Gira una modifica'), claudeSpento(),
    messaggi.length ? h('ul', { class: 'chat' }, messaggi.map((m) => h('li', { class: m.da }, m.testo, m.stato !== 'fatto' && h('small', {}, m.stato === 'in_attesa' ? 'Inviata' : 'Gira ci sta lavorando')))) : null,
    h('div', { class: 'campo' }, h('label', { for: 'ric' }, 'Cosa vuoi cambiare?'), ric), sf.el, h('p', { class: 'conta' }, `Scrivi tutte le modifiche in un messaggio solo. Oggi ne restano ${rimaste}.`),
    h('div', { class: 'fila' }, tasto('Invia a Gira', 'si', async () => { await salvaTesto(); const t = unisci(ric.value, sf.testo()); if (!t) { ric.focus(); throw new Error('Scrivi cosa vuoi cambiare o scegli uno sfondo.'); } await rpc('social_chiedi', { q_post: p.id, q_testo: t }); ric.value = ''; await ricarica('Inviata a Gira.'); }))));
  inScrittura = () => sf.usato();
  const ch = dx.querySelector('.chat'); if (ch) setTimeout(() => { ch.scrollTop = ch.scrollHeight; });

  // testo e canali
  const testo = h('textarea', { id: 'testo', rows: 9, maxLength: 2200 }); testo.value = p.testo; const conta = h('p', { class: 'conta' });
  const spunte = Object.keys(NOMI).map((c) => h('input', { type: 'checkbox', value: c, checked: p.canali.includes(c) }));
  const scelti = () => spunte.filter((s) => s.checked).map((s) => s.value);
  const controlla = () => {
    const tag = (testo.value.match(/#[\p{L}\p{N}_]+/gu) || []).length, th = [...(testo.value.replace(/\n*(?:\s*#[\p{L}\p{N}_]+)+\s*$/u, '').trim() + CODA)].length, lungo = scelti().includes('threads') && th > 500;
    const guai = [lungo && `Per Threads è troppo lungo di ${th - 500} caratteri.`, tag > 5 && 'Instagram accetta al massimo 5 hashtag.'].filter(Boolean);
    conta.textContent = guai.join(' ') || 'Su Threads e Facebook gli hashtag in fondo spariscono e c’è l’invito a seguire Instagram.'; conta.classList.toggle('male', !!guai.length); return guai;
  };
  testo.addEventListener('input', controlla); spunte.forEach((s) => s.addEventListener('change', controlla)); controlla();
  const cambiato = () => testo.value !== p.testo || scelti().join() !== Object.keys(NOMI).filter((c) => p.canali.includes(c)).join();
  const salvaTesto = async () => {
    if (!cambiato()) return; if (!scelti().length) throw new Error('Scegli almeno un social.');
    const [r] = await rest(`social_post?id=eq.${p.id}`, 'PATCH', { testo: testo.value, canali: scelti() }); if (!r) throw new Error('post_chiuso'); p.testo = r.testo; p.canali = r.canali;
  };
  const pronto = async () => { const g = controlla(); if (g.length) throw new Error(g[0]); await salvaTesto(); };
  dx.append(h('div', { class: 'riquadro' }, h('div', { class: 'campo' }, h('label', { for: 'testo' }, 'Testo del post'), testo, conta),
    h('fieldset', { class: 'canali' }, h('legend', {}, 'Dove esce'), spunte.map((s) => h('label', {}, s, NOMI[s.value] + (coll[s.value] ? '' : ' (da collegare)')))),
    tasto('Salva il testo', 'no', async () => { if (p.stato === 'programmato') await pronto(); else await salvaTesto(); avviso('Testo salvato.'); })));

  // uscita
  const d = new Date(p.stato === 'programmato' ? p.esce_at : Date.now() + 864e5); if (p.stato !== 'programmato') d.setHours(19, 0);
  const iso = (x) => new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 16), quando = h('input', { type: 'datetime-local', id: 'quando' }); quando.value = iso(d);
  const ferma = p.stato === 'programmato';
  dx.append(h('div', { class: 'riquadro' }, h('h2', {}, 'Quando esce'), p.stato === 'errore' && h('p', {}, 'Prima di riprovare guarda sui social se il post è già uscito, altrimenti esce due volte. Quelli in “Guardalo online” non si ripetono.'),
    h('div', { class: 'campo' }, h('label', { for: 'quando' }, 'Giorno e ora'), quando),
    h('div', { class: 'fila' }, tasto(ferma ? 'Cambia orario' : 'Va bene, programmalo', 'si', async () => { if (!quando.value) throw new Error('data_non_valida'); await pronto(); await rpc('social_programma', { q_post: p.id, q_quando: new Date(quando.value).toISOString() }); await ricarica('Programmato.'); }),
      ferma ? tasto('Togli dalla programmazione', 'no', async () => { await rpc('social_annulla', { q_post: p.id }); await ricarica('Il post non esce più.'); })
        : conConferma('Pubblica adesso', 'no', 'Esce subito per tutti. Confermi?', 'Sì, pubblica', async () => { await pronto(); await rpc('social_programma', { q_post: p.id }); await ricarica('Esce entro un minuto.'); }))));
  if (p.stato === 'bozza' && !Object.keys(p.risultati).length) dx.append(conConferma('Elimina questo post', 'via', 'Lo cancello per sempre?', 'Sì, elimina', async () => { await rest(`social_post?id=eq.${p.id}`, 'DELETE'); location.hash = 'nuovo'; avviso('Post eliminato.'); }));
  return [testa(p), h('div', { class: 'editor' }, sx, dx)];
}
const testa = (p) => h('div', {}, h('button', { type: 'button', class: 'link', onclick: () => { location.hash = p.stato === 'pubblicato' ? 'storico' : p.stato === 'programmato' ? 'programmati' : 'nuovo'; } }, 'Torna all’elenco'), h('h1', {}, p.titolo), h('p', { class: 'sotto' }, stato(p)));
async function caricaFile(p, file) {
  file.sort((a, b) => a.name.localeCompare(b.name, 'it', { numeric: true })); if (file.length > 10) throw new Error('Al massimo 10 immagini per post.');
  const slides = []; let forma = 0, fondo = null;
  for (const f of file) {
    const svg = f.type === 'image/svg+xml'; if (!svg && !['image/png', 'image/jpeg'].includes(f.type)) throw new Error(`“${f.name}” non va bene. Esportalo in PNG, JPG o SVG.`);
    if (f.size > 15e6) throw new Error(`“${f.name}” pesa troppo, il massimo è 15 MB.`);
    const im = new Image(), u = URL.createObjectURL(f); im.src = u; try { await im.decode(); } catch { throw new Error(`Non riesco a leggere “${f.name}”.`); }
    const r = im.naturalWidth / im.naturalHeight; if (!(r >= 0.795 && r <= 1.92)) throw new Error(`“${f.name}” ha una forma che Instagram taglia. Usa 1080 × 1350.`);
    if (forma && Math.abs(r - forma) > 0.01) throw new Error('Le immagini di un carosello devono avere tutte la stessa forma.'); forma = r;
    const w = svg ? 1080 : Math.min(1440, im.naturalWidth), c = h('canvas', { width: w, height: Math.round(w / r) }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); fondo ??= coloreFondo(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    const jpg = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.94)), k = `${p.id}/${crypto.randomUUID()}`, su = async (n, b, t) => { await api(`/storage/v1/object/social/${n}`, 'POST', b, { 'Content-Type': t }); return n; };
    const s = { jpg: await su(`${k}.jpg`, jpg, 'image/jpeg') }; if (svg) s.svg = await su(`${k}.svg`, f, 'image/svg+xml'); slides.push(s);
  }
  await rpc('social_carica', { q_post: p.id, q_slides: slides, q_fondo: fondo });
}

// ---------- Collegamenti (solo Andrea) ----------
function pagCollegamenti() {
  const righe = [['meta', 'Instagram e Facebook', 'Il codice della pagina Girafree'], ['threads', 'Threads', 'Il codice del Generatore di token'], ['claude_url', 'Indirizzo per avvisare Claude', 'Inizia con https://api.anthropic.com'], ['claude_token', 'Codice per avvisare Claude', 'Quello che Claude mostra una volta sola']];
  const ha = { meta: coll.instagram, threads: coll.threads, claude_url: coll.claude, claude_token: coll.claude };
  return [h('h1', {}, 'Collegamenti'), h('p', { class: 'sotto' }, 'I codici si possono sostituire ma non rileggere, nemmeno da qui.'),
    righe.map(([k, t, d]) => { const i = h('input', { type: 'password', id: k, autocomplete: 'off' }); return h('div', { class: 'riquadro' }, h('label', { for: k }, t), h('p', { class: 'conta' }, `${d}. ${ha[k] ? 'Già collegato.' : 'Manca ancora.'}`), i, h('div', { class: 'fila' }, tasto('Salva', 'si', async () => { await rpc('social_segreto_salva', { q_nome: k, q_valore: i.value }); i.value = ''; coll = await rpc('social_collegamenti'); await vai(); avviso('Salvato.'); }))); }),
    tasto('Controlla i social', 'no', async () => { const r = await api('/functions/v1/social-pubblica', 'POST', { azione: 'verifica' }); const g = Object.entries(r).filter(([, v]) => v !== 'ok'); if (g.length) throw new Error(g.map(([c, v]) => `${NOMI[c]}, ${v}`).join('. ')); avviso('Instagram, Threads e Facebook rispondono bene.'); })];
}

// ---------- Navigazione ----------
let giro = 0;
async function vai(silenzioso) {
  if (!sess) return entra(); clearTimeout(timer); const g = ++giro, [dove, id] = (location.hash.slice(1) || 'nuovo').split('/');
  try {
    await carica(); if (g !== giro) return; let dentro, attivo = dove, attesa = false;
    if (dove === 'post') {
      const p = posts.find((x) => x.id === id); if (!p) { location.hash = 'nuovo'; return; }
      const [m, r] = await Promise.all([rest(`social_messaggi?post_id=eq.${id}&order=id`), rpc('social_rimaste'), firma(p.social_versioni.flatMap((v) => v.slides.flatMap((s) => Object.values(s))))]); if (g !== giro) return;
      attesa = lavora(p) || p.stato === 'in_uscita' || (p.stato === 'programmato' && new Date(p.esce_at) < Date.now() + 6e4); attivo = { pubblicato: 'storico', in_uscita: 'programmati', programmato: 'programmati' }[p.stato] || 'nuovo';
      const impronta = JSON.stringify([p.id, p.stato, p.versione, p.esce_at, p.testo, p.canali, p.errore, p.risultati, m.map((x) => [x.id, x.stato])]);
      if (!(silenzioso && (aperto === impronta || ($('ric') && inScrittura())))) {
        // chi sta scrivendo non perde quello che ha scritto
        const tieni = silenzioso ? ['ric', 'testo', 'quando'].map((k) => $(k) && $(k).value !== $(k).dataset.era && [k, $(k).value, document.activeElement === $(k)]).filter(Boolean) : [];
        dentro = editor(p, m, r); aperto = impronta; main.replaceChildren(...dentro);
        for (const k of ['ric', 'testo', 'quando']) if ($(k)) $(k).dataset.era = $(k).value;
        for (const [k, v, fuoco] of tieni) if ($(k)) { $(k).value = v; $(k).dispatchEvent(new Event('input')); if (fuoco) $(k).focus(); }
      }
    } else {
      aperto = null; attesa = posts.some(lavora) || posts.some((p) => p.stato === 'in_uscita');
      if (dove === 'storico') dentro = [h('h1', {}, 'Storico'), h('p', { class: 'sotto' }, 'I post già usciti, dal più recente.'), griglia(posts.filter((p) => p.stato === 'pubblicato'), 'Ancora nessun post uscito.')];
      else if (dove === 'programmati') dentro = silenzioso && trascina ? null : (chiuse = new Set(await rpc('social_righe_chiuse'))) && [h('h1', {}, 'Programmati'), h('p', { class: 'sotto' }, 'Escono da soli all’ora scelta. Sposta un post per cambiare l’ordine, i giorni restano gli stessi.'), programmati()];
      else if (dove === 'collegamenti' && io.titolare) { if (silenzioso) return; dentro = pagCollegamenti(); }
      else { attivo = 'nuovo'; if (silenzioso && $('titolo') && inScrittura()) dentro = null; else dentro = pagNuovo(); }
      if (dentro) main.replaceChildren(...dentro.flat().filter(Boolean));
    }
    $('schede').hidden = false; $('schede').replaceChildren(...SCHEDE.map(([k, t]) => h('button', { type: 'button', 'aria-current': attivo === k ? 'page' : null, onclick: () => { if (location.hash === `#${k}`) vai(); else location.hash = k; } }, t)));
    if (!silenzioso) scrollTo(0, 0); if (attesa) timer = setTimeout(() => vai(true), 15000);
  } catch (e) { if (sess) { if (!silenzioso) avviso(spiega(e), true); timer = setTimeout(() => vai(true), 30000); } }
}
async function ricarica(t) { await vai(); avviso(t); }
addEventListener('hashchange', () => vai());
document.addEventListener('visibilitychange', () => { if (!document.hidden && sess && io) vai(true); });
try { sess = JSON.parse(localStorage.getItem('gf-social')); } catch { /* rovinata */ }
if (sess) avvia().catch((e) => { if (sess) { avviso(spiega(e), true); entra(); } }); else entra();
})();
