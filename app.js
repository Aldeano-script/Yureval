/* Yureval: biblioteca y reproductor de música.
   Funciona igual en la laptop (con el programa de Yureval, que descarga y guarda la música)
   y en el celular (app instalable que guarda la música dentro del teléfono, sin conexión). */
{
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const SIN = 'Sin género';
const tiempo = s => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const tam = b => b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const hue = t => { let h = 0; for (const c of String(t)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h % 360; };
const color = t => `hsl(${hue(t)} 62% 46%)`;
const grad = t => { const h = hue(t); return `linear-gradient(135deg,hsl(${h} 70% 52%),hsl(${(h + 50) % 360} 65% 32%))`; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);

const I = {
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="15" height="14" rx="2.5"/><path d="m17 10 5-3v10l-5-3"/></svg>',
  dj: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2" y="14" width="5" height="7" rx="2"/><rect x="17" y="14" width="5" height="7" rx="2"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  lib: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 3v18M9 3v18M14 4l6 16"/></svg>',
  genre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h13M3 12h13M3 18h8"/><circle cx="18" cy="17" r="3"/><path d="M21 17V6l-3 1"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 5.2v13.6a.8.8 0 0 0 1.2.7L16 13v5.5a1 1 0 0 0 2 0v-13a1 1 0 0 0-2 0V11L6.2 4.5a.8.8 0 0 0-1.2.7z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 5.2v13.6a.8.8 0 0 1-1.2.7L8 13v5.5a1 1 0 0 1-2 0v-13a1 1 0 0 1 2 0V11l9.8-6.5a.8.8 0 0 1 1.2.7z"/></svg>',
  shuf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
  rep1: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/><path d="M11 10h1.5v5" stroke-width="1.8"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6m0-6-5 6"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>',
  migr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h12l-3-3M20 17H8l3 3"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m5 12 5 5 9-10"/></svg>',
};

/* ---------------- avisos, menús y diálogos ---------------- */
let toastT;
function toast(msg) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
}
function cerrarMenu() { document.querySelectorAll('.menu').forEach(m => m.remove()); }
function menu(ancla, opciones) {
  cerrarMenu();
  const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu');
  for (const o of opciones) {
    if (o === '-') { m.append(document.createElement('hr')); continue; }
    const b = document.createElement('button'); b.type = 'button'; b.textContent = o.t; b.setAttribute('role', 'menuitem');
    if (o.dng) b.className = 'dng';
    b.onclick = e => { e.stopPropagation(); cerrarMenu(); o.f(); };
    m.append(b);
  }
  document.body.append(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
  m.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
  m.querySelector('button')?.focus();
}
document.addEventListener('click', e => { if (!e.target.closest('.menu')) cerrarMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { cerrarMenu(); const d = $('.shade'); if (d) d.remove(); } });

function dialogo(titulo, cuerpo, botones) {
  return new Promise(ok => {
    const s = document.createElement('div'); s.className = 'shade';
    s.innerHTML = '<div class="dlg" role="dialog" aria-modal="true"><h3></h3><div class="body"></div><div class="acts"></div></div>';
    s.querySelector('h3').textContent = titulo;
    const body = s.querySelector('.body');
    if (typeof cuerpo === 'string') body.innerHTML = cuerpo; else if (cuerpo) body.append(cuerpo);
    const fin = v => { s.remove(); ok(v); };
    for (const b of botones) {
      const x = document.createElement('button'); x.type = 'button'; x.className = 'btn' + (b.pri ? ' pri' : ''); x.textContent = b.t;
      x.onclick = () => { const v = b.v ? b.v(body) : true; if (v === false) return; fin(v); };
      s.querySelector('.acts').append(x);
    }
    s.addEventListener('click', e => { if (e.target === s) fin(null); });
    s.addEventListener('keydown', e => { if (e.key === 'Escape') fin(null); if (e.key === 'Enter' && e.target.tagName === 'INPUT') s.querySelector('.btn.pri')?.click(); });
    document.body.append(s);
    (s.querySelector('input,select,textarea') || s.querySelector('.btn.pri'))?.focus();
  });
}
const confirmar = (t, txt, si = 'Eliminar') => dialogo(t, '<p class="small">' + esc(txt) + '</p>', [{t: 'Cancelar', v: () => null}, {t: si, pri: true}]);

/* ---------------- almacenamiento: laptop (programa de Yureval) ---------------- */
const Servidor = {
  modo: 'laptop',
  async pedir(url, op = {}) {
    const r = await fetch(url, op);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
    return d;
  },
  post(url, body) { return this.pedir(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body || {})}); },
  async canciones() { return this.pedir('api/biblioteca'); },
  audio: c => 'api/audio/' + c.id,
  portada: c => c.portada ? 'api/portada/' + c.id + '?v=' + c.agregada + (c.v || '') + '.' + (c.pv || 0) : null,
  editar(id, d) { return this.post('api/cancion/' + id, d); },
  eliminar(id) { return this.pedir('api/cancion/' + id, {method: 'DELETE'}); },
  async playlists() { return (await this.pedir('api/playlists')).playlists; },
  guardarPlaylist(p) { return this.post('api/playlists' + (p.id ? '/' + p.id : ''), p); },
  borrarPlaylist(id) { return this.pedir('api/playlists/' + id, {method: 'DELETE'}); },
  porGenero() { return this.post('api/playlists/por-genero'); },
  portadaPlaylist: p => p.portada ? 'api/playlists/' + p.id + '/portada?v=' + p.portada : null,
  async ponerPortadaPlaylist(p, blob) {
    const r = await fetch('api/playlists/' + p.id + '/portada', {method: 'POST', body: blob});
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'No se pudo guardar la portada');
  },
  quitarPortadaPlaylist(p) { return this.pedir('api/playlists/' + p.id + '/portada', {method: 'DELETE'}); },
  async subir(blob, nombre) {
    const r = await fetch('api/subir', {method: 'POST', headers: {'X-Nombre': encodeURIComponent(nombre)}, body: blob});
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'No se pudo guardar');
    return d.id;
  },
};

/* ---------------- almacenamiento: celular (IndexedDB) ---------------- */
const Local = {
  modo: 'celular', db: null, urls: new Map(),
  abrir() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((ok, no) => {
      const r = indexedDB.open('yureval', 1);
      r.onupgradeneeded = () => { const d = r.result; for (const s of ['canciones', 'audio', 'portadas', 'playlists']) d.createObjectStore(s); };
      r.onsuccess = () => {
        this.db = r.result;
        // iOS cierra la conexión cuando la app pasa a segundo plano: se vuelve a abrir sola
        this.db.onclose = () => { this.db = null; };
        this.db.onversionchange = () => { try { this.db.close(); } catch (e) {} this.db = null; };
        ok(this.db);
      };
      r.onerror = () => no(r.error);
    });
  },
  async tx(store, modo, f, reintento) {
    let d = await this.abrir();
    try { d.transaction(store, 'readonly'); } catch (e) {
      if (reintento) throw e;
      this.db = null; return this.tx(store, modo, f, true);
    }
    return new Promise((ok, no) => {
      const t = d.transaction(store, modo); const s = t.objectStore(store); let res;
      const q = f(s); if (q) q.onsuccess = () => { res = q.result; };
      t.oncomplete = () => ok(res); t.onerror = () => no(t.error); t.onabort = () => no(t.error || new Error('Sin espacio en el teléfono'));
    });
  },
  todos(store) { return this.tx(store, 'readonly', s => s.getAll()); },
  async canciones() {
    const cs = (await this.todos('canciones')).sort((a, b) => b.agregada - a.agregada);
    const generos = [...new Set(cs.map(c => c.genero || SIN))].sort((a, b) => (a === SIN) - (b === SIN) || a.localeCompare(b));
    return {canciones: cs, generos};
  },
  /* En iPhone, un archivo leído de la base de datos deja de poder leerse cuando la app pasa a segundo plano
     (error de WebKit). Por eso cada canción se lee de nuevo al tocarla y se copia a la memoria. */
  async enMemoria(store, id) {
    for (let i = 0; i < 2; i++) {
      try {
        const b = await this.tx(store, 'readonly', s => s.get(id));
        if (!b) return null;
        return new Blob([await b.arrayBuffer()], {type: b.type || (store === 'audio' ? 'audio/mpeg' : 'image/jpeg')});
      } catch (e) { this.db = null; if (i) throw e; }
    }
  },
  async audio(c) {
    const b = await this.enMemoria('audio', c.id); if (!b) return null;
    if (this.urlAudio) URL.revokeObjectURL(this.urlAudio);
    this.urlAudio = URL.createObjectURL(b);
    return this.urlAudio;
  },
  portada(c) { return c.portada ? this.blobUrl('portadas', c.id) : null; },
  mini(c) {
    const k = 'portadasm:' + c.id;
    if (this.urls.has(k)) return this.urls.get(k);
    const p = (async () => {
      let b = await this.enMemoria('portadas', 'm:' + c.id).catch(() => null);
      if (!b) {
        const full = await this.enMemoria('portadas', c.id); if (!full) { this.urls.delete(k); return null; }
        b = await achicar(full, 200);
        if (!b) return URL.createObjectURL(full);
        try { await this.tx('portadas', 'readwrite', s => s.put(b, 'm:' + c.id)); } catch (e) {}
      }
      return URL.createObjectURL(b);
    })().catch(() => { this.urls.delete(k); return null; });
    this.urls.set(k, p);
    return p;
  },
  olvidar(store, id) { const k = store + id; const v = this.urls.get(k); this.urls.delete(k); if (v && v.then) v.then(u => { if (u) setTimeout(() => URL.revokeObjectURL(u), 60000); }).catch(() => {}); },
  blobUrl(store, id) {
    const k = store + id;
    if (this.urls.has(k)) return this.urls.get(k);
    const p = this.enMemoria(store, id).then(b => { if (!b) this.urls.delete(k); return b ? URL.createObjectURL(b) : null; }).catch(() => { this.urls.delete(k); return null; });
    this.urls.set(k, p);
    return p;
  },
  async editar(id, d) {
    const c = await this.tx('canciones', 'readonly', s => s.get(id)); if (!c) return;
    for (const k of ['titulo', 'artista', 'album', 'genero']) if (typeof d[k] === 'string') c[k] = d[k].trim() || (k === 'genero' ? SIN : c[k]);
    await this.tx('canciones', 'readwrite', s => s.put(c, id));
  },
  async eliminar(id) {
    for (const st of ['canciones', 'audio', 'portadas']) await this.tx(st, 'readwrite', s => s.delete(id));
    await this.tx('portadas', 'readwrite', s => s.delete('m:' + id)).catch(() => {});
    for (const p of await this.playlists()) if (p.canciones.includes(id)) { p.canciones = p.canciones.filter(x => x !== id); await this.guardarPlaylist(p); }
  },
  playlists() { return this.todos('playlists').then(p => p.sort((a, b) => a.creada - b.creada)); },
  async guardarPlaylist(p) {
    const viejo = p.id ? await this.tx('playlists', 'readonly', s => s.get(p.id)) : null;
    const n = Object.assign({id: Math.random().toString(16).slice(2, 14).padEnd(12, '0'), nombre: 'Nueva playlist', canciones: [], generos: [], creada: Date.now()}, viejo || {}, p);
    await this.tx('playlists', 'readwrite', s => s.put(n, n.id));
    return n;
  },
  async borrarPlaylist(id) { await this.tx('playlists', 'readwrite', s => s.delete(id)); await this.tx('portadas', 'readwrite', s => s.delete('pl:' + id)); },
  portadaPlaylist(p) { if (!p.portada) return null; const k = 'portadas' + 'pl:' + p.id; const u = this.urls.get(k); if (u && u.v === p.portada) return u.p;
    const pr = this.enMemoria('portadas', 'pl:' + p.id).then(b => b ? URL.createObjectURL(b) : null).catch(() => null); this.urls.set(k, {v: p.portada, p: pr}); return pr; },
  async ponerPortadaPlaylist(p, blob) { await this.tx('portadas', 'readwrite', s => s.put(blob, 'pl:' + p.id)); await this.guardarPlaylist(Object.assign({}, p, {portada: Date.now()})); },
  async quitarPortadaPlaylist(p) { await this.tx('portadas', 'readwrite', s => s.delete('pl:' + p.id)); const n = Object.assign({}, p); delete n.portada; await this.tx('playlists', 'readwrite', s => s.put(n, n.id)); },
  async porGenero() {
    const {generos} = await this.canciones(); const pls = await this.playlists();
    const hay = new Set(pls.map(p => (p.generos || []).join('|')));
    for (const g of generos) if (g !== SIN && !hay.has(g)) await this.guardarPlaylist({nombre: g, generos: [g]});
  },
  async agregar(meta, audio, portada) {
    const id = meta.id || ('c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    const c = {id, titulo: meta.titulo || 'Sin título', artista: meta.artista || '', album: meta.album || '', genero: meta.genero || SIN,
      duracion: meta.duracion || 0, agregada: meta.agregada || Date.now(), portada: !!portada, video: meta.video || '', pv: meta.pv || 0};
    await this.tx('audio', 'readwrite', s => s.put(audio, id));
    if (portada) await this.tx('portadas', 'readwrite', s => s.put(portada, id));
    await this.tx('canciones', 'readwrite', s => s.put(c, id));
    return c;
  },
  async subir(blob, nombre) { const m = await leerID3(blob, nombre); return (await this.agregar(m, blob, m.imagen)).id; },
  /* Borra las copias repetidas del teléfono (mismo título, mismo artista, duración ±5 s) y deja una sola:
     la que tiene portada y, entre ellas, la más antigua. Las playlists pasan a usar la que se queda. */
  async limpiarDuplicados() {
    const cs = (await this.todos('canciones')).sort((a, b) => (!a.portada - !b.portada) || (a.agregada - b.agregada));
    const quedan = [], cambio = new Map();
    for (const c of cs) {
      let t = c.titulo, ar = c.artista;
      if (!ar && t.includes(' - ')) [ar, t] = [t.slice(0, t.indexOf(' - ')), t.slice(t.indexOf(' - ') + 3)];
      const tb = tituloBase(t) + '|' + [...new Set(clave(t).match(/\b(remix|rmx|mix|live|en vivo|vivo|acoustic|acustic[oa]|version|edit|sped|slowed|reverb|instrumental|karaoke|cover|demo|remaster\w*|extended|radio|unplugged|mashup|bootleg)\b/g) || [])].sort().join(' '), as = artistasDe(ar);
      if (tb.startsWith('|')) continue;
      const igual = quedan.find(q => q.tb === tb && ([...as].some(x => q.as.has(x)) || (!as.size && !q.as.size)) && Math.abs((c.duracion || 0) - (q.c.duracion || 0)) <= 5);
      if (igual) cambio.set(c.id, igual.c.id); else quedan.push({tb, as, c});
    }
    if (!cambio.size) return [];
    for (const id of cambio.keys()) for (const st of ['canciones', 'audio', 'portadas']) await this.tx(st, 'readwrite', s => s.delete(id));
    for (const id of cambio.keys()) await this.tx('portadas', 'readwrite', s => s.delete('m:' + id)).catch(() => {});
    for (const p of await this.playlists()) {
      const n = []; for (let x of p.canciones || []) { x = cambio.get(x) || x; if (!n.includes(x)) n.push(x); }
      if (n.join() !== (p.canciones || []).join()) { p.canciones = n; await this.tx('playlists', 'readwrite', s => s.put(p, p.id)); }
    }
    return cs.filter(c => cambio.has(c.id));
  },
};

/* ---------------- lectura de etiquetas ID3 (celular) ---------------- */
async function leerID3(blob, nombre) {
  const base = String(nombre || 'audio').replace(/\.[^.]+$/, '');
  const m = {titulo: base, artista: '', album: '', genero: '', imagen: null};
  if (!m.artista && base.includes(' - ')) { const [a, ...t] = base.split(' - '); m.artista = a.trim(); m.titulo = t.join(' - ').trim(); }
  try {
    const h = new Uint8Array(await blob.slice(0, 10).arrayBuffer());
    if (h[0] !== 73 || h[1] !== 68 || h[2] !== 51) return m;
    const ver = h[3], size = (h[6] & 127) << 21 | (h[7] & 127) << 14 | (h[8] & 127) << 7 | (h[9] & 127);
    const d = new Uint8Array(await blob.slice(10, 10 + size).arrayBuffer());
    const dec = (b, e) => {
      try {
        if (e === 0) return new TextDecoder('latin1').decode(b);
        if (e === 3) return new TextDecoder('utf-8').decode(b);
        if (e === 1) return new TextDecoder(b[0] === 0xFE ? 'utf-16be' : 'utf-16le').decode(b[0] === 0xFF || b[0] === 0xFE ? b.subarray(2) : b);
        return new TextDecoder('utf-16be').decode(b);
      } catch (x) { return ''; }
    };
    const texto = f => { const s = dec(f.subarray(1), f[0]); return s.replace(/\u0000+$/, '').split('\u0000')[0].trim(); };
    let i = 0;
    while (i + 10 <= d.length) {
      const id = String.fromCharCode(d[i], d[i + 1], d[i + 2], d[i + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const n = ver === 4 ? (d[i + 4] & 127) << 21 | (d[i + 5] & 127) << 14 | (d[i + 6] & 127) << 7 | (d[i + 7] & 127) : (d[i + 4] << 24 | d[i + 5] << 16 | d[i + 6] << 8 | d[i + 7]) >>> 0;
      const f = d.subarray(i + 10, i + 10 + n);
      if (id === 'TIT2') m.titulo = texto(f) || m.titulo;
      else if (id === 'TPE1') m.artista = texto(f) || m.artista;
      else if (id === 'TALB') m.album = texto(f);
      else if (id === 'TCON') m.genero = texto(f).replace(/^\(\d+\)/, '');
      else if (id === 'APIC' && !m.imagen) {
        const e = f[0]; let j = 1; while (j < f.length && f[j] !== 0) j++;
        const mime = new TextDecoder('latin1').decode(f.subarray(1, j)) || 'image/jpeg'; j += 2;
        if (e === 1 || e === 2) { while (j + 1 < f.length && !(f[j] === 0 && f[j + 1] === 0)) j += 2; j += 2; } else { while (j < f.length && f[j] !== 0) j++; j++; }
        m.imagen = new Blob([f.slice(j)], {type: mime.includes('/') ? mime : 'image/' + mime.toLowerCase()});
      }
      i += 10 + n;
    }
  } catch (e) {}
  return m;
}
function duracionDe(blob) {
  return new Promise(ok => {
    const a = new Audio(); const u = URL.createObjectURL(blob); let hecho = false;
    const fin = v => { if (hecho) return; hecho = true; URL.revokeObjectURL(u); ok(v || 0); };
    a.preload = 'metadata'; a.onloadedmetadata = () => fin(isFinite(a.duration) ? a.duration : 0); a.onerror = () => fin(0);
    setTimeout(() => fin(0), 6000); a.src = u;
  });
}

/* ---------------- lector de ZIP (sin comprimir, como los que exporta Yureval) ---------------- */
async function leerZip(file) {
  const fin = Math.max(0, file.size - 65557);
  const cola = new DataView(await file.slice(fin).arrayBuffer());
  let p = -1;
  for (let i = cola.byteLength - 22; i >= 0; i--) if (cola.getUint32(i, true) === 0x06054b50) { p = i; break; }
  if (p < 0) throw new Error('Ese archivo no es un ZIP válido.');
  let total = cola.getUint16(p + 10, true), dirTam = cola.getUint32(p + 12, true), dirIni = cola.getUint32(p + 16, true);
  if (dirIni === 0xFFFFFFFF || total === 0xFFFF) {
    const loc = new DataView(await file.slice(fin + p - 20, fin + p).arrayBuffer());
    if (loc.getUint32(0, true) === 0x07064b50) {
      const z64 = Number(loc.getBigUint64(8, true));
      const r = new DataView(await file.slice(z64, z64 + 56).arrayBuffer());
      total = Number(r.getBigUint64(32, true)); dirTam = Number(r.getBigUint64(40, true)); dirIni = Number(r.getBigUint64(48, true));
    }
  }
  const dir = new DataView(await file.slice(dirIni, dirIni + dirTam).arrayBuffer());
  const u8 = new Uint8Array(dir.buffer);
  const out = [];
  let i = 0;
  for (let k = 0; k < total && i + 46 <= dir.byteLength; k++) {
    if (dir.getUint32(i, true) !== 0x02014b50) break;
    const metodo = dir.getUint16(i + 10, true), flags = dir.getUint16(i + 8, true);
    let comp = dir.getUint32(i + 20, true), loc = dir.getUint32(i + 42, true);
    const nl = dir.getUint16(i + 28, true), el = dir.getUint16(i + 30, true), cl = dir.getUint16(i + 32, true);
    const nombre = new TextDecoder(flags & 0x800 ? 'utf-8' : 'utf-8').decode(u8.subarray(i + 46, i + 46 + nl));
    let e = i + 46 + nl;
    const eFin = e + el;
    while (e + 4 <= eFin) {
      const hid = dir.getUint16(e, true), hl = dir.getUint16(e + 2, true);
      if (hid === 1) {
        let q = e + 4;
        if (dir.getUint32(i + 24, true) === 0xFFFFFFFF) q += 8;
        if (comp === 0xFFFFFFFF) { comp = Number(dir.getBigUint64(q, true)); q += 8; }
        if (loc === 0xFFFFFFFF) loc = Number(dir.getBigUint64(q, true));
      }
      e += 4 + hl;
    }
    out.push({nombre, metodo, comp, loc});
    i += 46 + nl + el + cl;
  }
  return {
    entradas: out.filter(x => !x.nombre.endsWith('/')),
    async datos(x) {
      if (x.metodo !== 0) throw new Error('El ZIP está comprimido. Usa el ZIP que da Yureval en la laptop.');
      const h = new DataView(await file.slice(x.loc, x.loc + 30).arrayBuffer());
      const ini = x.loc + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      return file.slice(ini, ini + x.comp);
    },
  };
}

/* ---------------- estado ---------------- */
let S = null;                      // almacén activo
const E = {canciones: [], porId: new Map(), web: new Map(), generos: [], playlists: [], info: {}, version: -1, buscando: 0};
const C = id => E.porId.get(id) || E.web.get(id);   // canción de tu biblioteca o canción en línea
const clave = t => String(t || '').replace(/['’`´]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const claveCancion = (artista, titulo) => clave(String(artista || '').split(',')[0]) + '|' + clave(String(titulo || '').replace(/\(.*?\)|\[.*?\]/g, ''));
const tituloBase = t => clave(String(t || '').replace(/[\(\[][^\)\]]*(official|oficial|video|lyric|letra|audio|visuali[sz]er|hd|4k|mv)[^\)\]]*[\)\]]/gi, '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s+(feat|ft)\.?\s.*$/i, ''));
const artistasDe = t => new Set(String(t || '').replace(/\s*-\s*topic$|vevo$/i, '').split(/\s*(?:,|&|;|\by\b|\band\b|\bfeat\.?|\bft\.?|\bx\b)\s*/i).map(clave).filter(Boolean));
/* ¿ya está esta canción en la biblioteca? (mismo título y mismo artista) */
function yaTengo(titulo, artistas) {
  const t = tituloBase(titulo); if (!t) return null;
  const a = new Set(); for (const x of [].concat(artistas || [])) for (const y of artistasDe(x)) a.add(y);
  return E.canciones.find(c => {
    if (tituloBase(c.titulo) !== t) return false;
    const s = artistasDe(c.artista);
    return (!a.size && !s.size) || [...a].some(x => s.has(x) || clave(c.artista).includes(x));
  }) || null;
}
const YA = 'Ya se ha descargado con anterioridad';
const precargados = new Map();
function precargarVid(vid, modo = 'audio') {
  if (!vid || !Red.listo()) return; const k = modo + vid;
  if (Date.now() - (precargados.get(k) || 0) < 20 * 60000) return;
  precargados.set(k, Date.now());
  fetch(Red.url('api/precargar/' + vid + (modo === 'video' ? '?modo=video' : ''))).catch(() => {});
}
const vidDe = u => { const m = String(u || '').match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : null; };

/* ---------------- conexión con la laptop (descargar y escuchar en línea) ----------------
   En la laptop habla con el programa de Yureval. En el celular, con la laptop por un túnel seguro de internet. */
const Red = {
  base: '', k: '', estado: 'no',
  listo() { return S && (S.modo === 'laptop' || !!this.base); },
  url(p) { return (this.base ? this.base + '/' : '') + p + (this.k ? (p.includes('?') ? '&' : '?') + 'k=' + encodeURIComponent(this.k) : ''); },
  async pedir(p, op = {}) {
    let r;
    try { r = await fetch(this.url(p), op); } catch (e) { if (this.base) this.caida(); throw new Error(this.base ? 'No pude hablar con tu laptop. ¿Está prendida con Yureval abierto?' : 'No pude conectar con Yureval'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
    return d;
  },
  post(p, body) { return this.pedir(p, {method: 'POST', headers: {'Content-Type': 'text/plain'}, body: JSON.stringify(body || {})}); },
  caida() { if (Date.now() - (this.ultimaBusqueda || 0) > 15000) { this.ultimaBusqueda = Date.now(); conectarLaptop(localStorage.getItem('y-codigo'), true).catch(() => {}); } },
};
async function canalDe(codigo) {
  const limpio = String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('yureval:' + limpio));
  return 'yureval-' + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
async function probarBase(base, codigo) {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
    const r = await fetch(base + '/api/info?k=' + encodeURIComponent(codigo), {signal: ctl.signal}); clearTimeout(t);
    if (r.status === 403) return 'codigo';
    const d = await r.json().catch(() => null);
    return d && d.app === 'Yureval' ? 'ok' : 'no';
  } catch (e) { return 'no'; }
}
/* La laptop cambia las portadas que eran imagen de un video o de una película por la del disco (o una
   foto del artista). Al conectarse, el teléfono trae las que cambiaron para sus canciones. */
let refrescandoPortadas = false;
async function refrescarPortadas() {
  if (S !== Local || !Red.listo() || refrescandoPortadas) return;
  refrescandoPortadas = true;
  try {
    const bib = await Red.pedir('api/biblioteca');
    let n = 0;
    for (const lc of bib.canciones || []) {
      const c = E.porId.get(lc.id); if (!c || (c.pv || 0) === (lc.pv || 0)) continue;
      try {
        if (lc.portada) {
          const r = await fetch(Red.url('api/portada/' + lc.id)); if (!r.ok) continue;
          const b = await r.blob(); if (!b.size) continue;
          await Local.tx('portadas', 'readwrite', st => st.put(b, c.id));
        } else await Local.tx('portadas', 'readwrite', st => st.delete(c.id));
        await Local.tx('portadas', 'readwrite', st => st.delete('m:' + c.id)).catch(() => {});
        Local.olvidar('portadas', c.id); Local.olvidar('portadas', 'm:' + c.id);
        c.portada = !!lc.portada; c.pv = lc.pv || 0;
        await Local.tx('canciones', 'readwrite', st => st.put(c, c.id)); n++;
      } catch (e) {}
    }
    if (n) { await cargar(); if (!$('.shade') && !$('.full')) render(); }
  } catch (e) {} finally { refrescandoPortadas = false; }
}
/* Cada vez que la laptop abre Yureval, su dirección de internet cambia. El teléfono escucha el aviso
   (ntfy) y se cambia solo a la dirección nueva; si se pierde la conexión, la vuelve a buscar sola. */
const Reconexion = {
  fuente: null, canal: '', timer: null,
  async iniciar() {
    const codigo = localStorage.getItem('y-codigo'); if (!codigo || S.modo === 'laptop') return;
    const canal = await canalDe(codigo);
    if (canal !== this.canal) {
      try { this.fuente?.close(); } catch (e) {}
      this.canal = canal;
      try {
        this.fuente = new EventSource('https://ntfy.sh/' + canal + '/sse');
        this.fuente.onmessage = ev => {
          try { const m = JSON.parse(ev.data); if (m.event === 'message' && /^https:\/\/([a-z0-9-]+\.trycloudflare\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.lhr\.life)$/.test(m.message) && m.message !== Red.base) this.probarNueva(m.message); } catch (e) {}
        };
      } catch (e) {}
    }
    if (!this.timer) this.timer = setInterval(() => this.revisar(), 30000);
  },
  async probarNueva(base) {
    const codigo = localStorage.getItem('y-codigo'); if (!codigo) return;
    for (let i = 0; i < 6; i++) {   // la dirección nueva puede tardar unos segundos en responder
      if (await probarBase(base, codigo) === 'ok') { this.usar(base, codigo); return; }
      await sleep(5000);
    }
  },
  usar(base, codigo) {
    const antes = Red.estado;
    Red.base = base; Red.k = codigo.trim().toUpperCase(); Red.estado = 'ok';
    localStorage.setItem('y-base', base);
    if (antes !== 'ok') toast('Conectado con tu laptop');
    pintarNav(); setTimeout(refrescarPortadas, 4000);
    if (['buscar', 'videos', 'importar', 'migrar'].includes((location.hash.slice(1) || 'inicio').split('/')[0]) && !$('.shade')) render();
  },
  async revisar(forzar) {
    const codigo = localStorage.getItem('y-codigo');
    if (!codigo || document.visibilityState !== 'visible' || this.revisando) return;
    this.revisando = true;
    try {
      if (Red.estado === 'ok' && Red.base) {
        if (!forzar) return;
        if (await probarBase(Red.base, codigo) === 'ok') return;
      }
      const antes = Red.estado;
      if (await conectarLaptop(codigo, true)) { if (antes !== 'ok') this.usar(Red.base, codigo); }
    } catch (e) {} finally { this.revisando = false; }
  },
};
for (const ev of ['pointerdown', 'touchend', 'click']) document.addEventListener(ev, () => { if (DJ.voz && !(DJ.abierto && DJ.ctx && DJ.ctx.state === 'running')) DJ.desbloquear(); }, {passive: true});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S && S.modo !== 'laptop') { Reconexion.iniciar(); Reconexion.revisar(true); } });
async function conectarLaptop(codigo, silencioso) {
  codigo = String(codigo || '').trim().toUpperCase();
  if (S.modo === 'laptop' || !codigo) return false;
  Red.estado = 'buscando';
  const guardada = localStorage.getItem('y-base');
  let res = guardada ? await probarBase(guardada, codigo) : 'no';
  let base = guardada;
  if (res !== 'ok') {
    try {
      const t = await (await fetch('https://ntfy.sh/' + await canalDe(codigo) + '/json?poll=1&since=all', {cache: 'no-store'})).text();
      const msgs = t.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(m => m && m.event === 'message' && /^https:\/\/([a-z0-9-]+\.trycloudflare\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.lhr\.life)$/.test(m.message));
      base = msgs.length ? msgs[msgs.length - 1].message : null;
    } catch (e) { base = null; }
    res = base ? await probarBase(base, codigo) : 'no';
  }
  if (res === 'ok') {
    Red.base = base; Red.k = codigo; Red.estado = 'ok';
    localStorage.setItem('y-codigo', codigo); localStorage.setItem('y-base', base);
    if (!silencioso) toast('Conectado con tu laptop');
    pintarNav(); Reconexion.iniciar(); setTimeout(refrescarPortadas, 4000); return true;
  }
  Red.base = ''; Red.estado = res === 'codigo' ? 'codigo' : 'no';
  if (!silencioso) throw new Error(res === 'codigo' ? 'Ese código no es el de tu laptop. Revísalo en la laptop, en “Pasar al celular”.' : 'No encontré tu laptop. Abre Yureval en la laptop (con internet) y vuelve a intentarlo.');
  return false;
}

/* canciones en línea: se escuchan sin descargarlas */
function cancionWeb(r) {
  const esVideo = !!r.url && !r.artistas;
  const tengo = esVideo ? null : yaTengo(r.titulo, r.artistas);
  if (tengo) return tengo;
  const id = 'w:' + (esVideo ? 'yt|' + (vidDe(r.url) || r.url) : claveCancion((r.artistas || [])[0], r.titulo));
  if (!E.web.has(id)) E.web.set(id, {id, web: true, titulo: r.titulo || 'Sin título', artista: esVideo ? (r.canal || 'YouTube') : (r.artistas || []).join(', '),
    album: r.album || '', genero: r.genero || 'En línea', duracion: r.duracion || 0, img: r.portada || r.miniatura || (vidDe(r.url) ? 'https://i.ytimg.com/vi/' + vidDe(r.url) + '/hqdefault.jpg' : ''),
    fuente: esVideo ? {url: r.url} : {cancion: r}, vid: esVideo ? vidDe(r.url) : null, agregada: Date.now()});
  return E.web.get(id);
}
async function audioDe(c) {
  if (!c.web) return S.audio(c);
  if (!c.vid) c.vid = (await Red.post('api/escuchar', c.fuente)).vid;
  return Red.url('api/stream/' + c.vid);
}
async function cargar() {
  const d = await S.canciones();
  E.canciones = d.canciones; E.generos = d.generos; E.buscando = d.buscando || 0;
  E.porId = new Map(d.canciones.map(c => [c.id, c]));
  E.playlists = await S.playlists();
  E.version = d.version ?? E.version;
  pintarLateral();
}
const cancionesDe = p => {
  const ids = (p.canciones || []).filter(id => E.porId.has(id));
  const vistos = new Set(ids); const g = new Set(p.generos || []);
  for (const c of E.canciones) if (g.has(c.genero) && !vistos.has(c.id)) { ids.push(c.id); vistos.add(c.id); }
  return ids;
};

/* ---------------- portadas ---------------- */
function portadaHTML(c, clase = '') {
  if (c && c.web && /^https:\/\//.test(c.img || '')) return `<div class="cov ${clase}" style="background:${grad(c.titulo)}"><img src="${esc(c.img)}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>`;
  const letra = esc((c?.titulo || c?.nombre || '♪').trim().charAt(0).toUpperCase() || '♪');
  const fondo = grad(c?.album || c?.artista || c?.titulo || c?.nombre || 'x');
  const id = c && c.id && !c.web && (c.portada || S === Local) ? esc(c.id) : '';
  return `<div class="cov ${clase}" style="background:${fondo}" data-cov="${id}"><b>${letra}</b></div>`;
}
function llenarPortadas(raiz = document) {
  raiz.querySelectorAll('[data-plcov]:not([data-ok])').forEach(async el => {
    el.dataset.ok = '1';
    const p = E.playlists.find(x => x.id === el.dataset.plcov); if (!p) return;
    const u = await S.portadaPlaylist(p); if (!u) return;
    const img = new Image(); img.alt = ''; img.onload = () => el.replaceChildren(img); img.src = u;
  });
  raiz.querySelectorAll('[data-cov]:not([data-cov=""]):not([data-ok])').forEach(el => {
    el.dataset.ok = '1';
    // solo las que se ven (o están por verse): con cientos de canciones, cargarlas todas llenaba la memoria del iPhone
    if (obsPortadas) obsPortadas.observe(el); else cargarPortadaEl(el);
  });
}
const obsPortadas = 'IntersectionObserver' in window ? new IntersectionObserver(ents => {
  for (const e of ents) if (e.isIntersecting) { obsPortadas.unobserve(e.target); cargarPortadaEl(e.target); }
}, {rootMargin: '500px 0px'}) : null;
async function cargarPortadaEl(el) {
  const c = E.porId.get(el.dataset.cov); if (!c || !el.isConnected) return;
  const grande = el.matches('.full > .cov');
  for (let intento = 0; intento < 2; intento++) {
    const u = await turnoPortada(() => portadaDe(c, intento > 0, grande)); if (!u || !el.isConnected) return;
    if (await ponerImagen(el, u)) return;
    if (S === Local) { Local.olvidar('portadas', c.id); Local.olvidar('portadas', 'm:' + c.id); }  // el enlace dejó de servir: se lee otra vez
  }
}
/* miniatura de la portada (pocos KB): es la que se usa en listas y tarjetas del teléfono */
function achicar(blob, px) {
  return new Promise(ok => {
    const u = URL.createObjectURL(blob), img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas'); cv.width = cv.height = px;
        const lado = Math.min(img.naturalWidth, img.naturalHeight) || 1;
        cv.getContext('2d').drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, px, px);
        cv.toBlob(b => { URL.revokeObjectURL(u); cv.width = cv.height = 0; ok(b); }, 'image/jpeg', 0.82);
      } catch (e) { URL.revokeObjectURL(u); ok(null); }
    };
    img.onerror = () => { URL.revokeObjectURL(u); ok(null); };
    img.src = u;
  });
}
/* las portadas se leen de pocas en pocas: en iPhone, leer muchas a la vez de la base de datos falla */
let portadasLeyendo = 0; const portadasEspera = [];
async function turnoPortada(f) {
  if (portadasLeyendo >= 3) await new Promise(r => portadasEspera.push(r));
  portadasLeyendo++;
  try { return await f(); } catch (e) { return null; } finally { portadasLeyendo--; const r = portadasEspera.shift(); if (r) r(); }
}
const portadasPedidas = new Set();
async function portadaDe(c, otraVez, grande) {
  if (c.portada) {
    for (let i = 0; i < (otraVez ? 1 : 2); i++) {
      const u = await (S === Local && !grande ? Local.mini(c) : S.portada(c)); if (u) return u;
      if (S === Local) { Local.olvidar('portadas', c.id); await sleep(300); }
    }
  }
  // en el teléfono: si la canción no trae portada, se pide a tu laptop (cuando está conectada) y se guarda
  if (S === Local && Red.listo() && !portadasPedidas.has(c.id)) {
    portadasPedidas.add(c.id);
    try {
      const r = await fetch(Red.url('api/portada/' + c.id));
      if (r.ok && /^image\//.test(r.headers.get('content-type') || '')) {
        const b = new Blob([await r.arrayBuffer()], {type: r.headers.get('content-type')});
        await Local.tx('portadas', 'readwrite', s => s.put(b, c.id));
        if (!c.portada) { c.portada = true; await Local.tx('canciones', 'readwrite', s => s.put(c, c.id)); }
        Local.olvidar('portadas', c.id); Local.olvidar('portadas', 'm:' + c.id);
        return await (grande ? S.portada(c) : Local.mini(c));
      }
    } catch (e) {}
  }
  return null;
}
function ponerImagen(el, u) {
  return new Promise(ok => {
    const img = new Image(); img.alt = ''; img.decoding = 'async';
    img.onload = () => { el.replaceChildren(img); ok(true); };
    img.onerror = () => ok(false);
    img.src = u;
  });
}
function portadaPl(p, ids, clase = '') {
  if (p.portada) return `<div class="cov ${clase}" style="background:${grad(p.nombre)}" data-plcov="${esc(p.id)}"><b>${esc(p.nombre.charAt(0).toUpperCase())}</b></div>`;
  return mosaico(ids, p.nombre, clase);
}
function mosaico(ids, nombre, clase = '') {
  const con = ids.map(i => E.porId.get(i)).filter(c => c && c.portada).slice(0, 4);
  if (con.length < 4) return portadaHTML(con[0] ? con[0] : {titulo: nombre, nombre}, clase).replace('data-cov=""', con[0] ? 'data-cov="' + esc(con[0].id) + '"' : 'data-cov=""');
  return `<div class="cov ${clase}" style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr">` +
    con.map(c => `<div style="overflow:hidden" data-cov="${esc(c.id)}"></div>`).join('') + '</div>';
}

/* ---------------- navegación ---------------- */
function rutas() {
  const r = [['inicio', 'Inicio', I.home], ['buscar', 'Buscar', I.search], ['videos', 'Videos', I.video]];
  r.push(['biblioteca', 'Tu biblioteca', I.lib], ['generos', 'Géneros', I.genre], ['playlists', 'Playlists', I.list]);
  r.push(S.modo === 'laptop' ? ['descargar', 'Descargar', I.down] : ['importar', 'Agregar música', I.down]);
  r.push(['migrar', S.modo === 'laptop' ? 'Migrar música' : 'Importar playlists', I.migr]);
  if (S.modo === 'laptop') r.push(['celular', 'Pasar al celular', I.phone]);
  return r;
}
function pintarNav() {
  const actual = (location.hash.slice(1) || 'inicio').split('/')[0];
  const base = actual === 'genero' ? 'generos' : actual === 'playlist' ? 'playlists' : actual;
  $('#nav').innerHTML = rutas().map(([k, t, ic]) => `<a href="#${k}" class="${k === base ? 'on' : ''}">${ic}<span>${t}</span></a>`).join('');
  const mov = rutas().filter(r => !['celular', 'generos', 'migrar', 'videos'].includes(r[0])).slice(0, 5);
  $('#mnav').innerHTML = mov.map(([k, t, ic]) => `<a href="#${k}" class="${k === base ? 'on' : ''}">${ic}<span>${t.replace('Tu biblioteca', 'Biblioteca').replace('Agregar música', 'Agregar')}</span></a>`).join('');
}
function pintarLateral() {
  const actual = decodeURIComponent(location.hash.slice(1));
  $('#side-pls').innerHTML = E.playlists.map(p => `<a href="#playlist/${esc(p.id)}" class="${actual === 'playlist/' + p.id ? 'on' : ''}">${esc(p.nombre)}</a>`).join('') ||
    '<p class="small" style="padding:0 12px">Aún no tienes playlists.</p>';
  $('#side-foot').textContent = plural(E.canciones.length, 'canción', 'canciones') + (S.modo === 'celular' ? ' en este teléfono' : '');
  const enCursoL = [...activos.values()].filter(l => !['terminado', 'descartado'].includes(l.estado) || l.estado === 'terminado' && l.pasando && !/^Listo/.test(l.pasando));
  if (enCursoL.length) {
    const g = enCursoL.map(progresoLote).reduce((a, b) => ({hechas: a.hechas + b.hechas, total: a.total + b.total, falta: (a.falta || 0) + (b.falta || 0), frac: 0}), {hechas: 0, total: 0, falta: 0});
    const l0 = enCursoL[0];
    $('#status').innerHTML = `<a href="#${S.modo === 'laptop' ? 'descargar' : 'migrar'}" class="st-prog"><span>${l0.pasando && l0.estado === 'terminado' ? esc(l0.pasando) : (enCursoL.every(l => l.estado === 'pausado') ? `En pausa ${g.hechas}/${g.total}` : `Descargando ${g.hechas}/${g.total}` + (g.falta ? ` · ~${tiempoLargo(g.falta)}` : ''))}</span><i><b style="width:${g.total ? (g.hechas / g.total * 100).toFixed(1) : 0}%"></b></i></a>`;
  } else $('#status').textContent = E.buscando ? 'Buscando género y portada de ' + plural(E.buscando, 'canción', 'canciones') + '…' : '';
}

let filtro = '';
$('#q').addEventListener('input', () => {
  filtro = $('#q').value;
  const v = (location.hash.slice(1) || 'inicio').split('/')[0];
  if (!['biblioteca', 'genero', 'playlist'].includes(v)) location.hash = '#biblioteca'; else render();
});

async function render() {
  if (!S) return;
  cerrarMenu();
  pintarNav(); pintarLateral();
  const [v, ...resto] = (location.hash.slice(1) || 'inicio').split('/');
  const arg = decodeURIComponent(resto.join('/'));
  const vista = $('#view');
  const fn = {inicio: vInicio, buscar: vBuscar, biblioteca: vBiblioteca, generos: vGeneros, genero: vGenero, playlists: vPlaylists,
    playlist: vPlaylist, descargar: vDescargar, importar: vImportar, celular: vCelular, migrar: vMigrar, videos: vVideos}[v] || vInicio;
  await fn(vista, arg);
  llenarPortadas(vista);
  marcarSonando();
}
addEventListener('hashchange', () => { $('#main').scrollTop = 0; render(); });

/* ---------------- lista de canciones ---------------- */
function filtrar(ids) {
  const q = norm(filtro); if (!q) return ids;
  return ids.filter(id => { const c = E.porId.get(id); return c && norm(c.titulo + ' ' + c.artista + ' ' + c.album + ' ' + c.genero).includes(q); });
}
function listaHTML(ids, opts = {}) {
  if (!ids.length) return `<div class="empty"><strong>${esc(opts.vacio || 'No hay canciones aquí')}</strong>${esc(opts.vacio2 || '')}</div>`;
  return '<div class="songs" data-lista><div class="hd"><span style="text-align:center">#</span><span>Título</span><span>Álbum</span><span>Género</span><span style="text-align:end">⏱</span><span></span></div>' +
    ids.map((id, i) => { const c = C(id); if (!c) return '';
      return `<div class="song" data-id="${esc(id)}" data-i="${i}" tabindex="0"><span class="n">${i + 1}</span><div class="t">${portadaHTML(c, 'sm')}<div><strong>${esc(c.titulo)}</strong><span>${esc(c.artista || 'Artista desconocido')}</span></div></div>` +
        `<span class="al">${esc(c.album)}</span><span class="g"><span class="chip" style="background:${color(c.genero)}">${esc(c.genero)}</span></span><span class="d">${c.duracion ? tiempo(c.duracion) : ''}</span>` +
        `<button class="icon" data-menu aria-label="Más opciones">${I.more}</button></div>`; }).join('') + '</div>';
}
function activarLista(raiz, ids, ctx) {
  raiz.querySelectorAll('[data-lista]').forEach(l => {
    l.onclick = e => {
      const fila = e.target.closest('.song'); if (!fila) return;
      if (e.target.closest('[data-menu]')) { e.stopPropagation(); menuCancion(e.target.closest('[data-menu]'), fila.dataset.id, ctx); return; }
      P.tocar(ids, +fila.dataset.i);
    };
    l.onkeydown = e => { const fila = e.target.closest('.song'); if (fila && e.key === 'Enter' && e.target === fila) P.tocar(ids, +fila.dataset.i); };
  });
}
function menuCancion(ancla, id, ctx = {}) {
  const c = C(id); if (!c) return;
  if (c.web) return menu(ancla, [
    {t: 'Descargar…', f: () => descargarWeb(c)},
    '-',
    {t: 'Reproducir a continuación', f: () => { P.despues(id); toast('Se reproducirá después'); }},
    {t: 'Agregar a la cola', f: () => { P.alFinal(id); toast('Agregada a la cola'); }},
  ]);
  const ops = [
    {t: 'Reproducir a continuación', f: () => { P.despues(id); toast('Se reproducirá después'); }},
    {t: 'Agregar a la cola', f: () => { P.alFinal(id); toast('Agregada a la cola'); }},
    '-',
    {t: 'Agregar a una playlist…', f: () => agregarAPlaylist([id])},
  ];
  if (ctx.playlist && (ctx.playlist.canciones || []).includes(id)) ops.push({t: 'Quitar de esta playlist', f: async () => {
    ctx.playlist.canciones = ctx.playlist.canciones.filter(x => x !== id); await S.guardarPlaylist(ctx.playlist); await cargar(); render(); toast('Quitada de la playlist');
  }});
  ops.push({t: 'Cambiar género…', f: () => editarCancion(c, true)}, {t: 'Editar información…', f: () => editarCancion(c)}, '-',
    {t: 'Eliminar de Yureval', dng: true, f: async () => {
      if (!await confirmar('¿Eliminar esta canción?', `“${c.titulo}” se borrará de ${S.modo === 'laptop' ? 'tu computadora' : 'este teléfono'}.`)) return;
      try { await S.eliminar(id); await cargar(); render(); toast('Canción eliminada'); } catch (e) { toast(e.message); }
    }});
  menu(ancla, ops);
}
async function editarCancion(c, soloGenero) {
  const f = document.createElement('div');
  const lista = [...new Set([...E.generos.filter(g => g !== SIN), 'Pop', 'Rock', 'Hip-Hop/Rap', 'Reguetón', 'Regional Mexicano', 'Electrónica', 'R&B/Soul', 'Alternativa', 'Indie', 'Cumbia', 'Salsa', 'Jazz', 'Clásica', 'Banda', 'Corridos'])];
  f.innerHTML = (soloGenero ? '' : '<label class="field">Título<input name="titulo"></label><label class="field">Artista<input name="artista"></label><label class="field">Álbum<input name="album"></label>') +
    '<label class="field">Género<input name="genero" list="dl-generos" placeholder="Escribe o elige un género"></label><datalist id="dl-generos">' + lista.map(g => `<option value="${esc(g)}">`).join('') + '</datalist>';
  for (const k of ['titulo', 'artista', 'album']) if (f.querySelector(`[name=${k}]`)) f.querySelector(`[name=${k}]`).value = c[k] || '';
  f.querySelector('[name=genero]').value = c.genero === SIN ? '' : c.genero;
  const r = await dialogo(soloGenero ? 'Cambiar género' : 'Editar canción', f, [{t: 'Cancelar', v: () => null}, {t: 'Guardar', pri: true, v: b => Object.fromEntries([...b.querySelectorAll('input[name]')].map(i => [i.name, i.value]))}]);
  if (!r) return;
  try { await S.editar(c.id, r); await cargar(); render(); if (P.actual()?.id === c.id) P.pintarInfo(); toast('Guardado'); } catch (e) { toast(e.message); }
}
async function agregarAPlaylist(ids) {
  const f = document.createElement('div');
  f.innerHTML = (E.playlists.length ? '<div class="checks" style="flex-direction:column;align-items:stretch">' + E.playlists.map(p => `<label><input type="radio" name="pl" value="${esc(p.id)}">${esc(p.nombre)}</label>`).join('') + '</div><p class="small" style="margin:14px 0 6px">o crea una nueva:</p>' : '') +
    '<input class="input" style="width:100%" name="nueva" placeholder="Nombre de la nueva playlist">';
  const r = await dialogo('Agregar a una playlist', f, [{t: 'Cancelar', v: () => null}, {t: 'Agregar', pri: true, v: b => ({pl: b.querySelector('[name=pl]:checked')?.value, nueva: b.querySelector('[name=nueva]').value.trim()})}]);
  if (!r) return;
  try {
    let p;
    if (r.nueva) p = await S.guardarPlaylist({nombre: r.nueva, canciones: ids, generos: []});
    else if (r.pl) { p = E.playlists.find(x => x.id === r.pl); p.canciones = [...new Set([...(p.canciones || []), ...ids])]; await S.guardarPlaylist(p); }
    else return toast('Elige una playlist o escribe un nombre');
    await cargar(); render(); toast('Agregada a “' + p.nombre + '”');
  } catch (e) { toast(e.message); }
}

function elegirImagen() {
  return new Promise(ok => { const f = $('#file'); f.value = ''; f.accept = 'image/*'; f.multiple = false; f.onchange = () => { f.multiple = true; ok(f.files[0] || null); }; f.click(); });
}
async function cuadrar(file, lado = 800) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('No pude abrir esa imagen.')); i.src = url; });
    const m = Math.min(img.naturalWidth, img.naturalHeight); const c = document.createElement('canvas'); c.width = c.height = Math.min(lado, m);
    c.getContext('2d').drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('No pude preparar la imagen.')), 'image/jpeg', .88));
  } finally { URL.revokeObjectURL(url); }
}
async function cambiarPortada(p) {
  const f = await elegirImagen(); if (!f) return;
  try { const b = await cuadrar(f); await S.ponerPortadaPlaylist(p, b); await cargar(); render(); toast('Portada lista'); } catch (e) { toast(e.message); }
}
async function elegirDestino(titulo, boton) {
  const ultima = localStorage.getItem('y-destino') || '';
  const f = document.createElement('div');
  f.innerHTML = '<div class="checks" style="flex-direction:column;align-items:stretch"><label><input type="radio" name="pl" value=""' + (ultima ? '' : ' checked') + '>Solo en mi biblioteca</label>' +
    E.playlists.map(p => `<label><input type="radio" name="pl" value="${esc(p.id)}"${p.id === ultima ? ' checked' : ''}>${esc(p.nombre)}</label>`).join('') +
    '</div><p class="small" style="margin:14px 0 6px">o en una playlist nueva:</p><input class="input" style="width:100%" name="nueva" placeholder="Nombre de la nueva playlist">';
  const r = await dialogo(titulo || '¿En qué playlist la guardo?', f, [{t: 'Cancelar', v: () => null}, {t: boton || 'Descargar', pri: true, v: b => ({playlist: b.querySelector('[name=pl]:checked')?.value || '', nueva: b.querySelector('[name=nueva]').value.trim()})}]);
  if (r && !r.nueva) localStorage.setItem('y-destino', r.playlist);
  return r;
}

/* ---------------- vistas ---------------- */
function saludo() { const h = new Date().getHours(); return h < 6 ? 'Buenas noches' : h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; }
const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let avisoInstalar = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); avisoInstalar = e; if ((location.hash.slice(1) || 'inicio') === 'inicio') render(); });
const INSTALADOR = 'https://github.com/Aldeano-script/Yureval/releases/latest/download/Yureval-Instalador.exe';
function guiaInstalar() {
  // en una computadora con Windows (desde la página web): la app de escritorio completa
  if (S.modo === 'celular' && /Windows NT/.test(navigator.userAgent) && !/Mobile/.test(navigator.userAgent))
    return `<div class="box guia"><h3>Yureval para tu laptop</h3><p>Instálala en Windows: busca y descarga música, escúchala sin internet, ánclala a la barra de tareas y pásala a tu celular.</p><a class="btn pri" href="${INSTALADOR}">${I.down} Descargar instalador para Windows</a><p class="small">Si Windows dice que protegió tu PC, pulsa <b>Más información</b> y luego <b>Ejecutar de todas formas</b>.</p></div>`;
  if (S.modo !== 'celular' || instalada()) return '';
  if (esIOS) {
    const otro = /CriOS|FxiOS|EdgiOS|OPiOS|GSA|Instagram|FBAN|FBAV|Line\/|GitHub|Twitter|DuckDuckGo/i.test(navigator.userAgent);
    if (otro) return '<div class="box guia"><h3>Ábrela en Safari para instalarla</h3><p>Este navegador no deja instalar apps en el iPhone. Copia el enlace, ábrelo en <b>Safari</b> y sigue los pasos.</p><button class="btn pri" id="copiar">Copiar enlace</button></div>';
    return '<div class="box guia"><h3>Instala Yureval en tu iPhone</h3><ol class="pasos"><li>Toca el botón <b>Compartir</b> <span class="ios-share" aria-hidden="true">⬆︎</span> abajo en Safari.</li><li>Elige <b>Agregar a pantalla de inicio</b> y toca <b>Agregar</b>.</li><li>Abre Yureval desde el ícono de la nutria. Funciona sin conexión.</li></ol><p class="small">Hazlo antes de agregar música: lo que guardes aquí en Safari no pasa a la app instalada.</p></div>';
  }
  if (avisoInstalar) return '<div class="box guia"><h3>Instala Yureval</h3><p>Tenla como app en tu teléfono, con su ícono y sin conexión.</p><button class="btn pri" id="instalar">Instalar app</button></div>';
  return '';
}
function activarGuia(v) {
  const c = v.querySelector('#copiar'); if (c) c.onclick = async () => { try { await navigator.clipboard.writeText(location.href.split('#')[0]); toast('Enlace copiado. Pégalo en Safari.'); } catch (e) { toast(location.href.split('#')[0]); } };
  const i = v.querySelector('#instalar'); if (i) i.onclick = async () => { avisoInstalar.prompt(); await avisoInstalar.userChoice.catch(() => {}); avisoInstalar = null; render(); };
}
function vInicio(v) {
  const rec = E.canciones.slice(0, 12);
  const gens = E.generos.map(g => [g, E.canciones.filter(c => c.genero === g).length]);
  v.innerHTML = `<h1>${saludo()}</h1>` + (E.canciones.length ? '' : `<div class="empty"><strong>Tu biblioteca está vacía</strong>${S.modo === 'laptop' ? 'Busca una canción o pega enlaces de YouTube o Spotify en <a href="#descargar">Descargar</a>.' : 'Busca y descarga canciones en <a href="#buscar">Buscar</a>, o pásalas desde tu laptop en <a href="#importar">Agregar música</a>.'}</div>`) +
    (E.playlists.length ? '<h2>Tus playlists</h2><div class="grid">' + E.playlists.slice(0, 12).map(tarjetaPlaylist).join('') + '</div>' : '') +
    (rec.length ? '<h2>Agregadas recientemente</h2><div class="grid">' + rec.map(c => `<a class="card" href="#" data-play="${esc(c.id)}">${portadaHTML(c)}<div><strong>${esc(c.titulo)}</strong><span>${esc(c.artista || 'Artista desconocido')}</span></div><span class="play-big hover-play" aria-hidden="true">${I.play}</span></a>`).join('') + '</div>' : '') +
    (gens.length ? '<h2>Tus géneros</h2><div class="tiles">' + gens.map(([g, n]) => tile(g, n)).join('') + '</div>' : '');
  v.querySelectorAll('[data-play]').forEach(a => a.onclick = e => { e.preventDefault(); P.tocar(E.canciones.map(c => c.id), E.canciones.findIndex(c => c.id === a.dataset.play)); });
  v.querySelector('h1').insertAdjacentHTML('afterend', tarjetaDJ()); activarDJ(v);
  v.insertAdjacentHTML('afterbegin', guiaInstalar()); activarGuia(v);
}
const tile = (g, n) => `<a class="tile" href="#genero/${encodeURIComponent(g)}" style="background:${grad(g)}">${esc(g)}<small>${n} ${n === 1 ? 'canción' : 'canciones'}</small></a>`;
function tarjetaPlaylist(p) {
  const ids = cancionesDe(p);
  const desc = (p.generos || []).length ? 'Por género: ' + p.generos.join(', ') : plural(ids.length, 'canción', 'canciones');
  return `<a class="card" href="#playlist/${esc(p.id)}">${portadaPl(p, ids)}<div><strong>${esc(p.nombre)}</strong><span>${esc(desc)}</span></div></a>`;
}
function vBiblioteca(v) {
  const orden = localStorage.getItem('y-orden') || 'recientes';
  let ids = E.canciones.map(c => c.id);
  const cmp = {titulo: (a, b) => a.titulo.localeCompare(b.titulo), artista: (a, b) => (a.artista || '~').localeCompare(b.artista || '~') || a.titulo.localeCompare(b.titulo), genero: (a, b) => a.genero.localeCompare(b.genero) || a.titulo.localeCompare(b.titulo)}[orden];
  if (cmp) ids.sort((a, b) => cmp(E.porId.get(a), E.porId.get(b)));
  ids = filtrar(ids);
  v.innerHTML = '<h1>Tu biblioteca</h1>' + (filtro ? `<p class="lead">${ids.length} resultados para “${esc(filtro)}”</p>` : '') +
    `<div class="row-actions"><button class="play-big" id="pa" aria-label="Reproducir todo">${I.play}</button><button class="icon" id="ps" aria-label="Aleatorio" title="Aleatorio">${I.shuf}</button>` +
    `<label class="small" style="margin-left:auto">Ordenar <select class="input" id="ord" style="height:38px;margin-left:6px"><option value="recientes">Recientes</option><option value="titulo">Título</option><option value="artista">Artista</option><option value="genero">Género</option></select></label></div>` +
    listaHTML(ids, {vacio: filtro ? 'Nada coincide con tu búsqueda' : 'Aún no tienes canciones', vacio2: filtro && S.modo === 'laptop' ? ' Prueba en Buscar para descargarla.' : ''});
  v.querySelector('#ord').value = orden;
  v.querySelector('#ord').onchange = e => { localStorage.setItem('y-orden', e.target.value); render(); };
  v.querySelector('#pa').onclick = () => P.tocar(ids, 0);
  v.querySelector('#ps').onclick = () => P.tocar(ids, 0, true);
  activarLista(v, ids, {});
}
function vGeneros(v) {
  const gens = E.generos.map(g => [g, E.canciones.filter(c => c.genero === g).length]);
  v.innerHTML = '<h1>Géneros</h1><p class="lead">Yureval busca solo el género de cada canción que agregas. Si alguno no te convence, cámbialo desde el menú ⋯ de la canción.</p>' +
    `<div class="row-actions"><button class="btn pri" id="pg">${I.plus} Crear una playlist por cada género</button><button class="btn" id="pn">Playlist con varios géneros…</button>` +
    (S.modo === 'laptop' ? '<button class="btn" id="rb">Volver a buscar géneros</button>' : '') + '</div>' +
    (gens.length ? '<div class="tiles">' + gens.map(([g, n]) => tile(g, n)).join('') + '</div>' : '<div class="empty"><strong>Aún no hay géneros</strong>Aparecen cuando agregas canciones.</div>');
  v.querySelector('#pg').onclick = crearPorGenero;
  v.querySelector('#pn').onclick = () => nuevaPlaylist(true);
  const rb = v.querySelector('#rb'); if (rb) rb.onclick = async () => { await Servidor.post('api/buscar-generos'); toast('Buscando géneros y portadas que falten…'); vigilar(); };
}
async function crearPorGenero() {
  try { await S.porGenero(); await cargar(); toast('Listo: una playlist por cada género'); location.hash = '#playlists'; render(); } catch (e) { toast(e.message); }
}
function vGenero(v, g) {
  const ids = filtrar(E.canciones.filter(c => c.genero === g).map(c => c.id));
  const existe = E.playlists.find(p => (p.generos || []).length === 1 && p.generos[0] === g);
  v.innerHTML = `<div class="hero"><div class="cov" style="background:${grad(g)}"><b>${esc(g.charAt(0))}</b></div><div class="meta"><small>Género</small><h1>${esc(g)}</h1><p>${plural(ids.length, 'canción', 'canciones')}</p></div></div>` +
    `<div class="row-actions"><button class="play-big" id="pa" aria-label="Reproducir">${I.play}</button><button class="icon" id="ps" aria-label="Aleatorio">${I.shuf}</button>` +
    (existe ? `<a class="btn" href="#playlist/${esc(existe.id)}">Ver su playlist</a>` : (g !== SIN ? `<button class="btn" id="cp">${I.plus} Crear playlist de ${esc(g)}</button>` : '')) + '</div>' + listaHTML(ids);
  v.querySelector('#pa').onclick = () => P.tocar(ids, 0);
  v.querySelector('#ps').onclick = () => P.tocar(ids, 0, true);
  const cp = v.querySelector('#cp'); if (cp) cp.onclick = async () => { const p = await S.guardarPlaylist({nombre: g, generos: [g], canciones: []}); await cargar(); location.hash = '#playlist/' + p.id; };
  activarLista(v, ids, {});
}
function vPlaylists(v) {
  v.innerHTML = '<h1>Playlists</h1>' +
    `<div class="row-actions"><button class="btn pri" id="np">${I.plus} Nueva playlist</button><a class="btn" href="#migrar">${I.migr} Importar playlist</a><button class="btn" id="ng">Nueva por género…</button><button class="btn" id="pg">Una por cada género</button></div>` +
    (E.playlists.length ? '<div class="grid">' + E.playlists.map(tarjetaPlaylist).join('') + '</div>' : '<div class="empty"><strong>Todavía no tienes playlists</strong>Crea una a mano o deja que Yureval arme una por cada género.</div>');
  v.querySelector('#np').onclick = () => nuevaPlaylist(false);
  v.querySelector('#ng').onclick = () => nuevaPlaylist(true);
  v.querySelector('#pg').onclick = crearPorGenero;
}
async function nuevaPlaylist(conGeneros, p) {
  const f = document.createElement('div');
  const gens = E.generos.filter(g => g !== SIN);
  f.innerHTML = '<label class="field">Nombre<input name="nombre" placeholder="Mi playlist"></label>' +
    (conGeneros || p ? '<p class="small" style="margin:0 0 8px">Géneros que entran solos (las canciones nuevas de esos géneros se agregan automáticamente):</p><div class="checks">' +
      (gens.length ? gens.map(g => `<label><input type="checkbox" value="${esc(g)}">${esc(g)}</label>`).join('') : '<span class="small">Todavía no hay géneros.</span>') + '</div>' : '<p class="small">Después agrega canciones desde el menú ⋯ de cada una.</p>');
  if (p) { f.querySelector('[name=nombre]').value = p.nombre; f.querySelectorAll('input[type=checkbox]').forEach(c => { c.checked = (p.generos || []).includes(c.value); }); }
  const r = await dialogo(p ? 'Editar playlist' : conGeneros ? 'Nueva playlist por género' : 'Nueva playlist', f, [{t: 'Cancelar', v: () => null}, {t: p ? 'Guardar' : 'Crear', pri: true, v: b => {
    const nombre = b.querySelector('[name=nombre]').value.trim(); const generos = [...b.querySelectorAll('input[type=checkbox]:checked')].map(c => c.value);
    if (!nombre && !generos.length) { toast('Ponle un nombre'); return false; }
    return {nombre: nombre || generos.join(' + '), generos};
  }}]);
  if (!r) return;
  try {
    const n = await S.guardarPlaylist(p ? Object.assign(p, r) : {nombre: r.nombre, generos: r.generos, canciones: []});
    await cargar(); location.hash = '#playlist/' + n.id; render();
  } catch (e) { toast(e.message); }
}
function vPlaylist(v, id) {
  const p = E.playlists.find(x => x.id === id);
  if (!p) { v.innerHTML = '<div class="empty"><strong>Esa playlist ya no existe</strong></div>'; return; }
  const todos = cancionesDe(p), ids = filtrar(todos);
  const dur = todos.reduce((s, i) => s + (E.porId.get(i)?.duracion || 0), 0);
  v.innerHTML = `<div class="hero">${portadaPl(p, todos)}<div class="meta"><small>Playlist${(p.generos || []).length ? ' por género' : ''}</small><h1>${esc(p.nombre)}</h1>` +
    `<p>${plural(todos.length, 'canción', 'canciones')} · ${tiempo(dur)}${(p.generos || []).length ? ' · Se llena sola con: ' + esc(p.generos.join(', ')) : ''}</p></div></div>` +
    `<div class="row-actions"><button class="play-big" id="pa" aria-label="Reproducir">${I.play}</button><button class="icon" id="ps" aria-label="Aleatorio" title="Aleatorio">${I.shuf}</button><button class="icon" id="pm" aria-label="Opciones de la playlist">${I.more}</button></div>` +
    listaHTML(ids, {vacio: 'Esta playlist está vacía', vacio2: ' Agrega canciones desde el menú ⋯ de cada una.'});
  v.querySelector('#pa').onclick = () => P.tocar(ids, 0);
  v.querySelector('#ps').onclick = () => P.tocar(ids, 0, true);
  v.querySelector('#pm').onclick = e => { e.stopPropagation(); menu(e.currentTarget, [
    {t: 'Editar nombre y géneros…', f: () => nuevaPlaylist(true, p)},
    {t: 'Cambiar portada…', f: () => cambiarPortada(p)},
    ...(p.portada ? [{t: 'Quitar portada', f: async () => { await S.quitarPortadaPlaylist(p); await cargar(); render(); }}] : []),
    ...(S.modo === 'laptop' ? [{t: 'Descargar para el celular (ZIP)', f: () => { location.href = 'api/exportar/' + p.id; }}] : []),
    '-', {t: 'Eliminar playlist', dng: true, f: async () => {
      if (!await confirmar('¿Eliminar la playlist?', `Se borra “${p.nombre}”. Las canciones se quedan en tu biblioteca.`)) return;
      await S.borrarPlaylist(p.id); await cargar(); location.hash = '#playlists';
    }}]); };
  activarLista(v, ids, {playlist: p});
}

/* ---------------- buscar y descargar (laptop) ---------------- */
let ultimaBusqueda = {q: '', d: null};
const enCurso = new Map(); // clave -> estado
function conectarHTML() {
  return '<div class="box"><h3>Conecta tu celular con tu laptop</h3><p>Tu laptop busca y descarga la música por ti, desde cualquier lugar con internet. Solo necesita estar prendida con Yureval abierto.</p>' +
    '<p>Escribe el código que aparece en la laptop, en <b>Pasar al celular</b>:</p><form id="fc" class="row-actions" style="flex-wrap:nowrap"><input class="input" id="cc" style="flex:1;text-transform:uppercase;letter-spacing:.12em;font-weight:700" placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="16"><button class="btn pri" type="submit">Conectar</button></form><p class="err" id="ce" hidden></p></div>';
}
function activarConectar(v, despues) {
  const fc = v.querySelector('#fc'); if (!fc) return;
  const cc = v.querySelector('#cc'); cc.value = localStorage.getItem('y-codigo') || '';
  fc.onsubmit = async e => {
    e.preventDefault(); const ce = v.querySelector('#ce'); ce.hidden = true;
    const b = fc.querySelector('button'); b.disabled = true; b.textContent = 'Buscando tu laptop…';
    try { await conectarLaptop(cc.value); despues(); } catch (x) { ce.textContent = x.message; ce.hidden = false; }
    b.disabled = false; b.textContent = 'Conectar';
  };
}
function vBuscar(v) {
  if (!Red.listo()) {
    v.innerHTML = '<h1>Buscar</h1>' + (Red.estado === 'buscando' ? '<p class="small">Buscando tu laptop…</p>' : '') + conectarHTML();
    activarConectar(v, () => render());
    return;
  }
  const lugar = S.modo === 'laptop' ? 'Queda en tu biblioteca' : 'Se guarda en este teléfono';
  v.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><h1>Buscar</h1><a class="btn sm" href="#videos">${I.video}<span>Videos</span></a></div><p class="lead">Escucha cualquier canción al momento con ▶ o descárgala. ${lugar} con su portada y su género.</p>` +
    '<form id="fb" class="row-actions" style="flex-wrap:nowrap"><input class="input" id="bq" type="search" style="flex:1;border-radius:999px;padding:0 18px" placeholder="¿Qué quieres escuchar?" autocomplete="off"><button class="btn pri" type="submit">Buscar</button></form>' +
    '<div class="tabs-s" id="bt" hidden><button type="button" data-t="c" class="on">Canciones</button><button type="button" data-t="v">Videos de YouTube</button></div><div id="br"></div>' +
    (S.modo === 'celular' ? '<p class="small" style="margin-top:18px">Conectado con tu laptop. <button class="btn sm" id="desc">Desconectar</button></p>' : '');
  const q = v.querySelector('#bq'), br = v.querySelector('#br'), bt = v.querySelector('#bt');
  const dc = v.querySelector('#desc'); if (dc) dc.onclick = () => { localStorage.removeItem('y-codigo'); localStorage.removeItem('y-base'); Red.base = ''; Red.estado = 'no'; render(); };
  let pest = 'c';
  const pintar = () => {
    const d = ultimaBusqueda.d; if (!d) return;
    bt.hidden = false; bt.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === pest));
    const arr = pest === 'c' ? d.canciones.concat(ultimaBusqueda.rel || []) : d.videos;
    const nPrin = pest === 'c' ? d.canciones.length : arr.length;
    if (!arr.length) { br.innerHTML = `<div class="empty"><strong>Sin resultados</strong>${esc((d.errores || []).join(' · ') || 'Prueba con otras palabras.')}</div>`; return; }
    br.innerHTML = arr.map((r, i) => {
      const k = pest + ':' + (r.url || (r.artistas || []).join(',') + '|' + r.titulo);
      const tengo = pest === 'c' ? yaTengo(r.titulo, r.artistas) : (() => { const x = r.titulo && r.titulo.includes(' - ') ? r.titulo.split(' - ') : null; return x ? yaTengo(x.slice(1).join(' - '), [x[0]]) : null; })();
      const img = r.portada || r.miniatura;
      const sub = pest === 'c' ? [(r.artistas || []).join(', '), r.album, r.anio].filter(Boolean).join(' · ') : [r.canal, r.duracion ? tiempo(r.duracion) : ''].filter(Boolean).join(' · ');
      return (i === nPrin && i > 0 ? `<h2 class="rel-h">Relacionadas con “${esc(ultimaBusqueda.q)}”</h2>` : '') + `<div class="res" data-i="${i}" data-k="${esc(k)}"><button class="cov ${pest === 'v' ? 'vid' : ''} playc" data-play aria-label="Escuchar ${esc(r.titulo)}" style="background:${grad(r.titulo)}">${img && /^https:\/\//.test(img) ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<b>♪</b>'}<i>${I.play}</i></button>` +
        `<div><strong>${esc(r.titulo)}</strong><span>${esc(sub)}${pest === 'c' && r.genero ? ' · ' + esc(r.genero) : ''}</span></div>` +
        `<div class="act"><span class="est">${tengo ? `<span class="okc">${YA}</span>` : ''}</span><button class="icon" data-play aria-label="Escuchar" title="Escuchar">${I.play}</button><button class="btn sm ${tengo ? '' : 'pri'}" data-dl>${I.down}<span>Descargar</span></button></div></div>`;
    }).join('');
    br.querySelectorAll('.res').forEach(row => { const st = enCurso.get(row.dataset.k); if (st) estadoFila(row, st); });
    br.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {
      DJ.desbloquear();
      const r = arr[+b.closest('.res').dataset.i];
      const c = cancionWeb(pest === 'c' ? r : {url: r.url, titulo: r.titulo, canal: r.canal, duracion: r.duracion, miniatura: r.miniatura});
      P.tocar([c.id], 0, false, !c.web ? false : true);
      if (c.web) toast('Cargando… después siguen canciones parecidas');
    });
    br.querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => {
      const row = b.closest('.res'); const r = arr[+row.dataset.i];
      const x = pest === 'v' && r.titulo.includes(' - ') ? r.titulo.split(' - ') : null;
      const tengo = pest === 'c' ? yaTengo(r.titulo, r.artistas) : x ? yaTengo(x.slice(1).join(' - '), [x[0]]) : null;
      if (tengo) { yaDescargada(tengo); return; }
      const dest = await elegirDestino(); if (!dest) return;
      descargarUno(pest === 'c' ? {cancion: r} : {url: r.url}, row.dataset.k, row, dest);
    });
  };
  bt.onclick = e => { const b = e.target.closest('button'); if (b) { pest = b.dataset.t; pintar(); } };
  v.querySelector('#fb').onsubmit = async e => {
    e.preventDefault(); const t = q.value.trim(); if (!t) return;
    br.innerHTML = '<p class="small">Buscando…</p>';
    try {
      const busq = ultimaBusqueda = {q: t, d: await Red.pedir('api/buscar?q=' + encodeURIComponent(t))}; pest = busq.d.canciones.length ? 'c' : 'v'; pintar();
      { const r0 = busq.d.canciones[0]; const w = r0 && cancionWeb(r0); if (w && w.web && !w.vid) audioDe(w).catch(() => {}); }
      // canciones relacionadas con la búsqueda: la radio del primer resultado
      const top = busq.d.canciones[0];
      if (top) Red.post('api/relacionadas', {cancion: top, excluir: busq.d.canciones.map(x => clave((x.artistas || [])[0] || '') + '|' + clave(x.titulo))}).then(r => {
        if (ultimaBusqueda !== busq) return;
        const ya = new Set(busq.d.canciones.map(x => clave(x.titulo) + '|' + clave((x.artistas || [])[0] || '')));
        busq.rel = (r.canciones || []).filter(x => x.titulo && !x.url && !ya.has(clave(x.titulo) + '|' + clave((x.artistas || [])[0] || ''))).slice(0, 12);
        if (busq.rel.length && document.contains(br)) pintar();
      }).catch(() => {});
    }
    catch (x) { br.innerHTML = `<div class="empty"><strong>No pude buscar</strong>${esc(x.message)}</div>`; }
  };
  q.value = ultimaBusqueda.q; if (ultimaBusqueda.d) pintar(); else q.focus();
}
function estadoFila(row, st) {
  if (!row) return;
  const e = row.querySelector('.est'), b = row.querySelector('[data-dl]');
  if (!e || !b) return;
  e.className = 'est' + (st.estado === 'error' ? ' err' : st.estado === 'listo' ? ' okc' : '');
  e.textContent = st.estado === 'listo' ? (st.ya ? YA : S.modo === 'laptop' ? 'En tu biblioteca' : 'En tu teléfono') : st.estado === 'error' ? st.error : st.texto;
  b.disabled = st.estado !== 'error' && st.estado !== 'listo';
  if (st.estado === 'listo') { b.classList.remove('pri'); b.querySelector('span').textContent = 'Escuchar'; b.disabled = false; b.onclick = () => { const id = st.id; if (E.porId.has(id)) P.tocar([id], 0); }; }
}
/* la canción ya está: no se descarga otra vez; solo se ofrece ponerla en una playlist */
async function yaDescargada(c) {
  const dest = await elegirDestino(`${YA}: “${c.titulo}”. ¿La agrego a una playlist?`, 'Agregar');
  if (!dest || (!dest.playlist && !dest.nueva)) return;
  try {
    let p = dest.nueva ? await S.guardarPlaylist({nombre: dest.nueva, canciones: [], generos: []}) : E.playlists.find(x => x.id === dest.playlist);
    if (!p) return;
    p.canciones = [...new Set([...(p.canciones || []), c.id])]; await S.guardarPlaylist(p);
    await cargar(); toast('Agregada a “' + p.nombre + '”');
  } catch (e) { toast(e.message); }
}
async function descargarWeb(c) {
  const tengo = yaTengo(c.titulo, c.fuente?.cancion?.artistas || (c.fuente?.url ? [] : [c.artista]));
  if (tengo) { yaDescargada(tengo); return; }
  const dest = await elegirDestino(); if (!dest) return;
  const k = 'w:' + c.id;
  const st = {estado: 'trabajando', texto: 'Preparando…'}; enCurso.set(k, st);
  toast('Descargando “' + c.titulo + '”…');
  bajar(c.fuente, dest, st, () => {
    if (st.estado === 'listo') toast('Descargada: ' + c.titulo);
    else if (st.estado === 'error') toast(st.error);
  });
}
async function descargarUno(cuerpo, k, row, dest) {
  const st = {estado: 'trabajando', texto: 'Preparando…'}; enCurso.set(k, st); estadoFila(row, st);
  bajar(cuerpo, dest, st, () => {
    const fila = document.querySelector(`.res[data-k="${CSS.escape(k)}"]`); if (fila) estadoFila(fila, st);
    if (st.estado === 'listo') toast('Descargada: ' + (st.titulo || 'canción'));
  });
}
async function bajar(cuerpo, dest, st, aviso) {
  try {
    const extra = S.modo === 'laptop' ? {playlist: dest.playlist, nueva: dest.nueva} : {};
    const lote = await Red.post('api/descargar', Object.assign({kbps: localStorage.getItem('y-kbps') || '320'}, extra, cuerpo));
    let terminado = false;
    seguirLote(lote.id, async l => {
      if (terminado) return;
      const it = l.items[0] || {}; const est = {'buscando la canción': 'Buscando…', 'descargando': 'Descargando… ' + Math.round((it.progreso || 0) * 100) + '%', 'convirtiendo a MP3': 'Convirtiendo…', 'en cola': 'En espera…'};
      Object.assign(st, {estado: it.estado === 'error' ? 'error' : 'trabajando', texto: est[it.estado] || '…', error: it.error, titulo: it.titulo});
      if (it.estado === 'listo') {
        terminado = true;
        if (S.modo === 'celular') {
          st.texto = 'Guardando en el teléfono…'; aviso();
          try { await traerAlCelular(it.id, dest); } catch (e) { Object.assign(st, {estado: 'error', error: e.message}); aviso(); return; }
        }
        Object.assign(st, {estado: 'listo', id: it.id, ya: !!it.ya_estaba});
        await cargar();
      }
      aviso();
    });
  } catch (e) { Object.assign(st, {estado: 'error', error: e.message}); aviso(); }
}
/* celular: copia una canción de la laptop a este teléfono (con su portada) y la mete en la playlist elegida */
async function traerAlCelular(id, dest) {
  if (!E.porId.has(id)) {
    const meta = await Red.pedir('api/cancion/' + id);
    const r = await fetch(Red.url('api/audio/' + id)); if (!r.ok) throw new Error('No pude bajar la canción de tu laptop.');
    const audio = new Blob([await r.arrayBuffer()], {type: 'audio/mpeg'});
    let portada = null;
    if (meta.portada) { try { const pr = await fetch(Red.url('api/portada/' + id)); if (pr.ok) portada = await pr.blob(); } catch (e) {} }
    await Local.agregar({id, titulo: meta.titulo, artista: meta.artista, album: meta.album, genero: meta.genero, duracion: meta.duracion, video: meta.video}, audio, portada);
  }
  if (dest && (dest.playlist || dest.nueva)) {
    let p = dest.nueva ? (E.playlists.find(x => x.nombre === dest.nueva && x.__nueva) || null) : E.playlists.find(x => x.id === dest.playlist);
    if (!p && dest.nueva) { p = await Local.guardarPlaylist({nombre: dest.nueva, canciones: [], generos: []}); dest.playlist = p.id; delete dest.nueva; }
    if (p && !(p.canciones || []).includes(id)) { p.canciones = [...(p.canciones || []), id]; await Local.guardarPlaylist(p); }
  }
  await cargar();
}
const seguidos = new Set();
const activos = new Map();   // descargas en curso (para la barra de progreso de todas las pantallas)
function tiempoLargo(s) { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${m} min` : m ? `${m} min ${s % 60 < 10 ? '0' : ''}${s % 60} s` : `${s % 60} s`; }
function progresoLote(l) {
  const total = l.items.length, hechas = l.items.filter(i => i.estado === 'listo').length, fallas = l.items.filter(i => i.estado === 'error').length;
  const ahora = l.ahora || Date.now() / 1000, ini = l.inicio || l.creado || ahora;
  const pasado = (l.fin || l.pausado_en || ahora) - ini, terminadas = hechas + fallas;
  const parcial = l.items.reduce((s, i) => s + (i.estado !== 'listo' && i.estado !== 'error' ? (i.progreso || 0) : 0), 0);
  const ritmo = terminadas + parcial > 0.3 ? pasado / (terminadas + parcial) : 0;
  const falta = ['terminado', 'descartado'].includes(l.estado) ? 0 : l.estado === 'pausado' || l.control ? null : ritmo ? ritmo * Math.max(0, total - terminadas - parcial) : null;
  return {total, hechas, fallas, ya: l.items.filter(i => i.ya_estaba).length, pasado, falta, frac: total ? (terminadas + parcial) / total : 0};
}
function barraHTML(l, titulo) {
  const g = progresoLote(l);
  const nombre = titulo || ((l.listas || []).map(x => x.nombre).join(', ') || 'Descarga');
  const texto = l.estado === 'descartado' || l.estado === 'descartando' || l.control === 'descartar'
    ? (l.estado === 'descartado' ? 'Importación descartada: se borró lo que se había descargado en ella' : 'Descartando la importación…')
    : l.estado === 'pausado' ? `En pausa: ${g.hechas} de ${plural(g.total, 'canción', 'canciones')} · ${tiempoLargo(g.pasado)}`
    : l.control === 'pausa' ? 'Deteniendo la importación…'
    : l.estado === 'terminado'
    ? `Terminado: ${g.hechas} de ${plural(g.total, 'canción', 'canciones')} en ${tiempoLargo(g.pasado)}${g.ya ? ` · ${g.ya} ya se habían descargado` : ''}${g.fallas ? ` · ${g.fallas} con error` : ''}`
    : `${g.hechas} de ${plural(g.total, 'canción', 'canciones')} · ${tiempoLargo(g.pasado)}` + (g.ya ? ` · ${g.ya} repetidas omitidas` : '') + (g.falta != null ? ` · faltan ~${tiempoLargo(g.falta)}` : ' · calculando…');
  return `<div class="prog${l.estado === 'pausado' ? ' pausa' : ''}"><div class="prog-t"><b>${esc(nombre)}</b><span>${esc(texto)}</span></div><div class="bar-p big"><b style="width:${(g.frac * 100).toFixed(1)}%"></b></div>${l.pasando ? `<p class="small">${esc(l.pasando)}</p>` : ''}${controlesLote(l)}</div>`;
}
/* Detener / Reanudar / Descartar importación */
function controlesLote(l) {
  if (l.items.length < 2 && !(l.listas || []).length) return '';
  if (['terminado', 'descartado', 'descartando'].includes(l.estado) || l.control === 'descartar') return '';
  if (l.estado === 'pausado' || l.control === 'pausa')
    return `<div class="ctl-lote"><button class="btn sm pri" data-lote="reanudar" data-id="${esc(l.id)}" ${l.estado === 'pausado' ? '' : 'disabled'}>${I.play} Reanudar importación</button><button class="btn sm peligro" data-lote="descartar" data-id="${esc(l.id)}">Descartar importación</button></div>`;
  return `<div class="ctl-lote"><button class="btn sm" data-lote="detener" data-id="${esc(l.id)}">${I.pause} Detener importación</button></div>`;
}
async function controlarLote(id, accion) {
  if (accion === 'descartar' && !confirm('¿Descartar esta importación? Se borran las canciones que se descargaron en ella y las playlists nuevas que creó. Las canciones que ya tenías no se tocan.')) return;
  try {
    const l = await Red.post('api/lote/' + id + '/' + accion, {});
    const i = lotes.findIndex(y => y.id === id); if (i >= 0) lotes[i] = l;
    if (activos.has(id)) activos.set(id, Object.assign(activos.get(id), l));
    if (accion === 'reanudar') seguirLote(id, x => { const k = lotes.findIndex(y => y.id === x.id); if (k >= 0) lotes[k] = x; pintarLotes(); });
    pintarLotes(); pintarLateral();
    toast(accion === 'detener' ? 'Importación detenida' : accion === 'reanudar' ? 'Importación reanudada' : 'Descartando la importación…');
  } catch (e) { toast(e.message); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-lote]'); if (!b) return;
  e.preventDefault(); b.disabled = true; controlarLote(b.dataset.id, b.dataset.lote);
});
/* celular: al terminar una playlist en la laptop, se copia sola a este teléfono */
async function pasarLoteAlCelular(l) {
  const ids = l.items.filter(i => i.estado === 'listo' && i.id).map(i => i.id);
  let n = 0;
  for (const id of ids) {
    l.pasando = `Pasando al teléfono: ${++n} de ${ids.length}…`; pintarLateral(); pintarLotes();
    try { await traerAlCelular(id, null); } catch (e) {}
  }
  for (const [g, lista] of (l.listas || []).entries()) {
    if (!lista.playlist) continue;
    const suyas = l.items.filter(i => i.grupo === g && i.estado === 'listo' && E.porId.has(i.id)).map(i => i.id);
    const ex = E.playlists.find(x => x.id === lista.playlist);
    await Local.guardarPlaylist({id: lista.playlist, nombre: lista.nombre, generos: [], canciones: [...new Set([...(ex?.canciones || []), ...suyas])]});
  }
  l.pasando = `Listo en tu teléfono: ${plural(ids.length, 'canción', 'canciones')}.`;
  await cargar(); pintarLotes(); toast('Playlist lista en tu teléfono');
}
function seguirLote(id, cb) {
  if (seguidos.has(id)) return; seguidos.add(id);
  let listos = -1;
  const paso = async () => {
    try {
      const l = await Red.pedir('api/lote/' + id);
      if (l.items.length > 1) { activos.set(id, Object.assign(activos.get(id) || {}, l)); pintarLateral(); }
      cb(l);
      const n = l.items.filter(i => i.estado === 'listo').length;
      if (n !== listos) { listos = n; await cargar(); if (!['buscar', 'descargar'].includes((location.hash.slice(1) || 'inicio').split('/')[0])) render(); }
      if (l.estado === 'descartado') {
        seguidos.delete(id); await cargar(); render();
        setTimeout(() => { activos.delete(id); pintarLateral(); }, 8000);
        return;
      }
      if (l.estado === 'terminado') {
        seguidos.delete(id);
        if (S.modo === 'celular' && l.items.length > 1) await pasarLoteAlCelular(activos.get(id) || l);
        await cargar(); vigilar();
        setTimeout(() => { activos.delete(id); pintarLateral(); }, 60000);
        return;
      }
    } catch (e) {}
    const a = activos.get(id); setTimeout(paso, a && a.estado === 'pausado' ? 3000 : 1000);
  };
  paso();
}

/* ---------------- descargar: enlaces + videos (laptop) / agregar música (celular) ---------------- */
const lotes = [];
function vDescargar(v) {
  v.innerHTML = '<h1>Descargar</h1><p class="lead">Todo lo que descargues aquí entra directo a tu biblioteca de Yureval.</p>' +
    '<div class="box"><h3>Enlaces de YouTube o Spotify</h3><p>Pega canciones, videos o playlists completas, uno por línea. Las playlists se crean también en Yureval con su mismo nombre.</p>' +
    '<label class="field"><textarea id="links" placeholder="https://www.youtube.com/watch?v=…&#10;https://www.youtube.com/playlist?list=…&#10;https://open.spotify.com/track/…&#10;https://open.spotify.com/playlist/…"></textarea></label>' +
    '<div class="opts"><label class="field">Calidad<select id="kbps"><option value="320">320 kbps (máxima)</option><option value="256">256 kbps</option><option value="192">192 kbps</option><option value="128">128 kbps</option></select></label></div>' +
    '<button class="btn pri" id="go">Descargar</button><p class="err" id="lerr" hidden></p><div id="lotes"></div></div>' +
    '<div class="box"><h3>Videos de tu computadora</h3><p>Convierte videos (MP4, MOV, WebM…) a MP3 y se guardan en tu biblioteca.</p>' + conversorHTML() + '</div>' +
    '<p class="small">Úsalo con música tuya, libre o con permiso del autor. <button class="btn sm" id="abrir">Abrir carpeta de música</button></p>';
  const k = v.querySelector('#kbps'); k.value = localStorage.getItem('y-kbps') || '320'; k.onchange = () => localStorage.setItem('y-kbps', k.value);
  v.querySelector('#abrir').onclick = () => Servidor.post('api/abrir-carpeta').catch(e => toast(e.message));
  v.querySelector('#go').onclick = async () => {
    const err = v.querySelector('#lerr'); err.hidden = true;
    const enlaces = v.querySelector('#links').value;
    if (!enlaces.trim()) { err.textContent = 'Pega al menos un enlace.'; err.hidden = false; return; }
    try {
      const l = await Servidor.post('api/lote', {enlaces, kbps: k.value});
      v.querySelector('#links').value = ''; lotes.unshift(l); pintarLotes();
      seguirLote(l.id, x => { const i = lotes.findIndex(y => y.id === x.id); if (i >= 0) lotes[i] = x; pintarLotes(); });
    } catch (e) { err.textContent = e.message; err.hidden = false; }
  };
  pintarLotes(); activarConversor(v);
}
const estados = {'en cola': 'En espera', 'leyendo la playlist': 'Leyendo la playlist…', 'buscando la canción': 'Buscando la canción…', 'descargando': 'Descargando…', 'convirtiendo a MP3': 'Convirtiendo a MP3…', 'listo': 'En tu biblioteca', 'error': 'Error', 'descartada': 'Descartada'};
function portadaLote(it) {
  if (it.id && E.porId.has(it.id)) return portadaHTML(E.porId.get(it.id), 'xs');
  const v = vidDe(it.url); const img = typeof it.portada === 'string' && /^https:/.test(it.portada) ? it.portada : v ? 'https://i.ytimg.com/vi/' + v + '/hqdefault.jpg' : '';
  return `<div class="cov xs" style="background:${grad(it.titulo || it.url)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<b>♪</b>'}</div>`;
}
function pintarLotes() {
  const box = $('#lotes'); if (!box) return;
  box.innerHTML = lotes.map(l => {
    const pls = (l.listas || []).filter(x => x.playlist).map(x => `<a class="btn sm" href="#playlist/${esc(x.playlist)}">Abrir “${esc(x.nombre)}”</a>`).join(' ');
    return `<div style="margin-top:18px">${barraHTML(activos.get(l.id) ? Object.assign({}, l, {pasando: activos.get(l.id).pasando}) : l)}<p style="margin:8px 0">${pls}</p><ul class="list">` +
      l.items.slice(0, 300).map(it => `<li><div class="l1">${portadaLote(it)}<span class="tt">${esc(it.titulo || it.url)}</span><span class="small ${it.estado === 'error' ? 'err' : it.ya_estaba ? 'ya' : it.estado === 'listo' ? 'okc' : ''}">${esc(it.estado === 'error' ? it.error : it.ya_estaba ? YA : estados[it.estado] || it.estado)}</span></div>` +
        (it.estado !== 'listo' && it.estado !== 'error' ? `<div class="bar-p"><b style="width:${(it.progreso * 100).toFixed(1)}%"></b></div>` : '') + '</li>').join('') + '</ul></div>';
  }).join('');
  llenarPortadas(box);
}
function vImportar(v) {
  v.innerHTML = '<h1>Agregar música</h1><p class="lead">La música se guarda dentro de este teléfono y suena sin conexión.</p>' +
    '<div class="box" id="tl"></div>' +
    '<div class="box"><h3>Importar playlists de Spotify, Apple Music o YouTube Music</h3><p>Pega el enlace de una playlist o sube el archivo que exporta cada app. Llega con su nombre y todas sus canciones.</p><a class="btn pri" href="#migrar">' + I.migr + ' Importar playlist</a></div>' +
    '<h2>Sin internet: por Wi-Fi con un ZIP</h2>' +
    '<div class="steps"><div class="box"><span class="num">1</span><h3>En la laptop</h3><p>Abre Yureval y entra a <b>Pasar al celular</b>. Escanea el código con este teléfono (misma red Wi-Fi) y descarga el ZIP de tu biblioteca o de una playlist.</p></div>' +
    '<div class="box"><span class="num">2</span><h3>Aquí</h3><p>Elige ese ZIP (o archivos MP3 sueltos). Se agregan con su portada, género y playlists.</p><button class="btn pri" id="imp">Elegir ZIP o MP3</button><div id="iprog" class="small" style="margin-top:12px"></div></div></div>' +
    '<div class="box"><h3>Convertir un video de este teléfono</h3>' + conversorHTML() + '</div>' + espacioHTML();
  pintarTuLaptop(v.querySelector('#tl'));
  v.querySelector('#imp').onclick = () => { const f = $('#file'); f.accept = '.zip,.mp3,audio/mpeg,application/zip'; f.multiple = true; f.onchange = () => importar([...f.files]); f.click(); };
  activarConversor(v); medirEspacio();
}
async function pintarTuLaptop(box) {
  if (!Red.listo()) {
    box.innerHTML = '<h3>Directo desde tu laptop, sin ZIP</h3>' + conectarHTML().replace(/^<div class="box">|<\/div>$/g, '');
    activarConectar(box, () => pintarTuLaptop(box));
    return;
  }
  box.innerHTML = '<h3>Directo desde tu laptop, sin ZIP</h3><p class="small">Cargando tu música de la laptop…</p>';
  try {
    const [bib, pls] = await Promise.all([Red.pedir('api/biblioteca'), Red.pedir('api/playlists')]);
    const faltan = ids => ids.filter(id => !E.porId.has(id));
    const todas = bib.canciones.map(c => c.id);
    const plsIds = pls.playlists.map(p => {
      const ids = (p.canciones || []).filter(id => bib.canciones.some(c => c.id === id));
      for (const c of bib.canciones) if ((p.generos || []).includes(c.genero) && !ids.includes(c.id)) ids.push(c.id);
      return [p, ids];
    });
    box.innerHTML = '<h3>Directo desde tu laptop, sin ZIP</h3><p>Elige qué bajar a este teléfono. Funciona desde cualquier lugar con internet.</p><ul class="list" id="tll">' +
      `<li><div class="l1"><span><b>Toda la biblioteca</b> · ${plural(todas.length, 'canción', 'canciones')} (${faltan(todas).length} nuevas)</span><button class="btn sm pri" data-all ${faltan(todas).length ? '' : 'disabled'}>Bajar</button></div></li>` +
      plsIds.map(([p, ids], i) => `<li><div class="l1"><span><b>${esc(p.nombre)}</b> · ${plural(ids.length, 'canción', 'canciones')} (${faltan(ids).length} nuevas)</span><button class="btn sm" data-pl="${i}">Bajar</button></div></li>`).join('') +
      '</ul><p class="small" id="tlp"></p>';
    const prog = box.querySelector('#tlp');
    const bajarIds = async (ids, pl) => {
      box.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const nuevas = faltan(ids); let n = 0, mal = 0;
      for (const id of nuevas) {
        prog.textContent = `Bajando ${n + mal + 1} de ${nuevas.length}…`;
        try { await traerAlCelular(id, null); n++; } catch (e) { mal++; }
      }
      if (pl) {
        const ex = E.playlists.find(x => x.id === pl.id);
        const guardada = await Local.guardarPlaylist({id: pl.id, nombre: pl.nombre, generos: pl.generos || [], canciones: [...new Set([...(ex?.canciones || []), ...ids.filter(id => E.porId.has(id) || nuevas.includes(id))])], creada: pl.creada || Date.now()});
        if (pl.portada && ex?.portada !== pl.portada) {
          try { const r = await fetch(Red.url('api/playlists/' + pl.id + '/portada')); if (r.ok) await Local.ponerPortadaPlaylist(guardada, await r.blob()); } catch (e) {}
        }
      }
      await cargar();
      prog.textContent = `Listo: ${plural(n, 'canción nueva', 'canciones nuevas')} en este teléfono${mal ? ` (${mal} no se pudieron bajar)` : ''}.`;
      toast('Música lista en tu teléfono'); medirEspacio();
      setTimeout(() => pintarTuLaptop(box), 2500);
    };
    box.querySelector('[data-all]').onclick = () => bajarIds(todas, null);
    box.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => { const [p, ids] = plsIds[+b.dataset.pl]; bajarIds(ids, p); });
  } catch (e) { box.innerHTML = '<h3>Directo desde tu laptop, sin ZIP</h3><p class="err">' + esc(e.message) + '</p>'; }
}
function espacioHTML() { return '<p class="small" id="espacio"></p>'; }
async function medirEspacio() {
  try { const e = await navigator.storage.estimate(); const el = $('#espacio'); if (el && e.quota) el.textContent = `Espacio usado por Yureval: ${tam(e.usage || 0)} de ${tam(e.quota)} disponibles.`; } catch (e) {}
}
async function importar(files) {
  const prog = $('#iprog'); let n = 0, fallas = 0;
  const msg = t => { if (prog) prog.textContent = t; };
  try { await navigator.storage?.persist?.(); } catch (e) {}
  for (const f of files) {
    try {
      if (/\.zip$/i.test(f.name) || f.type.includes('zip')) {
        const z = await leerZip(f);
        let indice = null;
        const ji = z.entradas.find(x => /(^|\/)yureval\.json$/.test(x.nombre));
        if (ji) { try { indice = JSON.parse(await (await z.datos(ji)).text()); } catch (e) {} }
        const porArchivo = new Map((indice?.canciones || []).map(c => [c.archivo, c]));
        const mp3s = z.entradas.filter(x => /\.mp3$/i.test(x.nombre));
        const mapaIds = new Map();
        for (const [i, x] of mp3s.entries()) {
          msg(`Agregando ${i + 1} de ${mp3s.length}: ${x.nombre.split('/').pop()}`);
          const nombre = x.nombre.split('/').pop();
          const blob = new Blob([await z.datos(x)], {type: 'audio/mpeg'});
          const tag = await leerID3(blob, nombre);
          const meta = porArchivo.get(nombre) || {};
          const datos = {id: meta.id, titulo: meta.titulo || tag.titulo, artista: meta.artista ?? tag.artista, album: meta.album ?? tag.album,
            genero: meta.genero || tag.genero || SIN, duracion: meta.duracion || await duracionDe(blob), agregada: meta.agregada};
          const c = await Local.agregar(datos, blob, tag.imagen);
          if (meta.id) mapaIds.set(meta.id, c.id);
          n++;
        }
        for (const p of indice?.playlists || []) {
          const exist = (await Local.playlists()).find(x => x.id === p.id);
          const canciones = [...new Set([...(exist?.canciones || []), ...(p.canciones || []).map(id => mapaIds.get(id) || id)])];
          const n = await Local.guardarPlaylist({id: p.id, nombre: p.nombre, generos: p.generos || [], canciones, creada: p.creada || Date.now()});
          const pc = z.entradas.find(x => new RegExp('(^|/)portadas/' + p.id + '\\.(jpg|png)$').test(x.nombre));
          if (pc) { try { const b = await z.datos(pc); await Local.ponerPortadaPlaylist(n, new Blob([b], {type: /png$/.test(pc.nombre) ? 'image/png' : 'image/jpeg'})); } catch (e) {} }
        }
      } else if (/\.mp3$/i.test(f.name) || f.type === 'audio/mpeg') {
        msg('Agregando ' + f.name);
        const tag = await leerID3(f, f.name);
        await Local.agregar({titulo: tag.titulo, artista: tag.artista, album: tag.album, genero: tag.genero || SIN, duracion: await duracionDe(f)}, f, tag.imagen);
        n++;
      } else fallas++;
    } catch (e) { fallas++; msg(e.message || 'No pude leer ' + f.name); await sleep(1500); }
  }
  await cargar();
  msg(n ? `Listo: ${n} canciones agregadas${fallas ? ` (${fallas} archivos no se pudieron leer)` : ''}.` : 'No se agregó ninguna canción.');
  toast(n ? n + ' canciones agregadas' : 'No se agregó música');
  medirEspacio();
}

/* ---------------- pasar al celular (laptop) ---------------- */
function qrSVG(texto) {
  try { const q = qrcode(0, 'M'); q.addData(texto); q.make(); return q.createSvgTag({cellSize: 4, margin: 2, scalable: true}); } catch (e) { return ''; }
}
async function vCelular(v) {
  const info = E.info;
  let rem = {};
  try { rem = await Servidor.pedir('api/remoto'); } catch (e) {}
  const estadoRem = {listo: '<span class="okc">● Lista para tu celular, desde cualquier lugar</span>', descargando: 'Preparando la conexión segura (solo la primera vez)…', conectando: 'Conectando…', iniciando: 'Conectando…', error: '<span class="err">Sin conexión segura: ' + esc(rem.error || '') + ' Reintentando…</span>', apagado: 'Apagada'}[rem.estado] || '';
  v.innerHTML = '<h1>Pasar al celular</h1><p class="lead">Instala Yureval en tu teléfono. Desde ahí buscas, escuchas y descargas canciones directo al teléfono, y después suenan sin internet.</p>' +
    `<div class="box"><h3>Código de conexión de tu celular</h3><p>En la app de tu celular entra a <b>Buscar</b> (o <b>Agregar música</b>) y escribe:</p><div class="codigo">${esc(rem.codigo || '')}</div><p class="small">${estadoRem}</p><p class="small">Funciona desde cualquier lugar mientras esta laptop esté prendida con Yureval abierto. El código es privado: quien lo tenga puede buscar y bajar música de esta laptop. <button class="btn sm" id="ncod">Cambiar código</button></p></div><div class="steps">` +
    `<div class="box"><span class="num">1</span><h3>Instala la app en el celular</h3><p>Escanea este código con la cámara. En Android toca <b>Instalar app</b> o <b>Agregar a pantalla principal</b>; en iPhone, en Safari, toca <b>Compartir → Agregar a inicio</b>.</p><div class="qr">${qrSVG(info.app_celular || '')}</div><p class="small" style="margin-top:8px"><a href="${esc(info.app_celular)}" target="_blank" rel="noopener">${esc(info.app_celular)}</a></p></div>` +
    (info.red ? `<div class="box"><span class="num">2</span><h3>Sin internet: por Wi-Fi</h3><p>Con el celular en el mismo Wi-Fi que esta laptop, escanea este código y descarga el ZIP de tu biblioteca o de una playlist.</p><div class="qr">${qrSVG(info.red)}</div><p class="small" style="margin-top:8px">Si Windows pregunta si permite que Python use la red, elige <b>Redes privadas</b> y <b>Permitir</b>. Este código es privado: incluye una clave para que nadie más en tu red pueda bajar tu música.</p></div>` :
      '<div class="box"><span class="num">2</span><h3>Baja tu música al teléfono</h3><p>No encontré la red Wi-Fi de esta laptop. Conéctala a tu Wi-Fi y vuelve a abrir esta pantalla.</p></div>') +
    '<div class="box"><span class="num">3</span><h3>Agrega el ZIP en la app</h3><p>En Yureval del celular entra a <b>Agregar música</b> y elige el ZIP que descargaste. Se agregan las canciones con su portada, género y playlists.</p></div></div>' +
    '<h2>O descarga el ZIP aquí</h2><div class="row-actions"><a class="btn" href="api/exportar">Toda la biblioteca</a>' + E.playlists.map(p => `<a class="btn" href="api/exportar/${esc(p.id)}">${esc(p.nombre)}</a>`).join('') + '</div>';
  v.insertAdjacentHTML('beforeend', `<div class="box"><h3>Compartir Yureval</h3><p>Para que alguien más la instale en su laptop con Windows, mándale este enlace. Se descarga un solo archivo: lo abre, pulsa <b>Instalar</b> y listo.</p><p class="small" style="word-break:break-all">${INSTALADOR}</p><button class="btn pri" id="compartir">Copiar enlace</button></div>`);
  v.querySelector('#compartir').onclick = async () => { try { if (navigator.share) await navigator.share({title: 'Yureval', url: INSTALADOR}); else { await navigator.clipboard.writeText(INSTALADOR); toast('Enlace copiado'); } } catch (e) { try { await navigator.clipboard.writeText(INSTALADOR); toast('Enlace copiado'); } catch (x) { toast(INSTALADOR); } } };
  v.querySelector('#ncod').onclick = async () => {
    if (!await confirmar('¿Cambiar el código?', 'El celular que ya está conectado tendrá que escribir el código nuevo.', 'Cambiar')) return;
    try { await Servidor.post('api/remoto/nuevo-codigo'); render(); } catch (e) { toast(e.message); }
  };
  if (rem.estado && rem.estado !== 'listo') setTimeout(() => { if ((location.hash.slice(1) || '') === 'celular') render(); }, 5000);
}

/* ---------------- migrar desde Spotify, Apple Music y YouTube Music (laptop) ---------------- */
function vMigrar(v) {
  if (!Red.listo()) {
    v.innerHTML = '<h1>Importar playlists</h1><p class="lead">Tu laptop descarga las canciones y llegan solas a este teléfono, con su playlist.</p>' + conectarHTML();
    activarConectar(v, () => render());
    return;
  }
  const cel = S.modo === 'celular';
  v.innerHTML = `<h1>${cel ? 'Importar playlists' : 'Migrar música'}</h1><p class="lead">Trae tus playlists y canciones guardadas de otras apps. Yureval crea cada playlist con su nombre y descarga sus canciones (las que ya tienes no se repiten)${cel ? '. Tu laptop las descarga y después pasan solas a este teléfono' : ''}.</p>` +
    '<div class="box"><h3>1 · Pega enlaces de playlists o álbumes</h3><p>Funciona con playlists <b>públicas</b> de Spotify, Apple Music y YouTube Music. Uno por línea.</p>' +
    '<label class="field"><textarea id="mlinks" placeholder="https://open.spotify.com/playlist/…&#10;https://music.apple.com/mx/playlist/…&#10;https://music.youtube.com/playlist?list=…"></textarea></label><button class="btn pri" id="mgo">Migrar enlaces</button><p class="err" id="merr" hidden></p></div>' +
    '<div class="box"><h3>2 · Para tus canciones guardadas y playlists privadas</h3><p>Pide a cada app la copia de tu música y súbela aquí. Así entran también tus “Me gusta” y las playlists que no son públicas.</p><div class="steps">' +
    '<div class="box"><h3>Spotify</h3><p>Opción rápida: entra a <a href="https://exportify.net" target="_blank" rel="noopener">exportify.net</a>, inicia sesión con Spotify y toca <b>Export All</b>. Te da un ZIP con todas tus playlists y tus “Me gusta”.</p><p class="small">O en <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noopener">spotify.com → Privacidad</a> pide “Datos de cuenta” (llegan por correo en unos días).</p></div>' +
    '<div class="box"><h3>Apple Music</h3><p>En la app <b>Apple Music</b> o <b>iTunes</b> de la computadora: selecciona una playlist y ve a <b>Archivo → Biblioteca → Exportar playlist…</b> (formato Texto o XML). Para toda tu música: <b>Archivo → Biblioteca → Exportar biblioteca…</b></p><p class="small">O pide tus datos en <a href="https://privacy.apple.com" target="_blank" rel="noopener">privacy.apple.com</a> (“Apple Media Services”).</p></div>' +
    '<div class="box"><h3>YouTube Music</h3><p>Entra a <a href="https://takeout.google.com" target="_blank" rel="noopener">takeout.google.com</a>, toca <b>Anular selección</b>, marca solo <b>YouTube y YouTube Music</b> y en “Todos los datos de YouTube incluidos” deja <b>playlists</b> y <b>música</b>. Descarga el ZIP que te mandan.</p></div></div>' +
    '<div id="mdrop" role="button" tabindex="0" style="margin-top:14px"><strong>Arrastra aquí los archivos (ZIP, CSV, JSON, TXT o XML)</strong><span class="small">o toca para elegirlos</span></div><div id="mlistas"></div></div>' +
    '<div id="lotes"></div>';
  const kb = () => localStorage.getItem('y-kbps') || '320';
  const seguir = l => { lotes.unshift(l); pintarLotes(); seguirLote(l.id, x => { const i = lotes.findIndex(y => y.id === x.id); if (i >= 0) lotes[i] = x; pintarLotes(); }); };
  v.querySelector('#mgo').onclick = async () => {
    const err = v.querySelector('#merr'); err.hidden = true; const t = v.querySelector('#mlinks').value;
    if (!t.trim()) { err.textContent = 'Pega al menos un enlace.'; err.hidden = false; return; }
    try { seguir(await Red.post('api/lote', {enlaces: t, kbps: kb()})); v.querySelector('#mlinks').value = ''; toast('Migrando… las playlists aparecen mientras se descargan'); }
    catch (e) { err.textContent = e.message; err.hidden = false; }
  };
  const caja = v.querySelector('#mlistas');
  const leer = async files => {
    for (const f of files) {
      const div = document.createElement('div'); div.className = 'box'; div.style.marginTop = '14px'; div.innerHTML = `<p class="small">Leyendo ${esc(f.name)}…</p>`; caja.prepend(div);
      try {
        const r = await fetch(Red.url('api/migrar/leer?nombre=' + encodeURIComponent(f.name)), {method: 'POST', body: f});
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'No pude leer el archivo');
        div.innerHTML = `<h3>${esc(f.name)}</h3><p>Encontré ${plural(d.listas.length, 'lista', 'listas')}. Elige cuáles migrar:</p><div class="checks" style="flex-direction:column;align-items:stretch">` +
          d.listas.map((l, i) => `<label><input type="checkbox" value="${i}" checked><span><b>${esc(l.nombre)}</b> · ${plural(l.total, 'canción', 'canciones')}<br><span class="small">${esc(l.ejemplos.join(' · '))}</span></span></label>`).join('') +
          '</div><button class="btn pri" style="margin-top:12px">Migrar las elegidas</button>';
        div.querySelector('button').onclick = async e => {
          const elegidas = [...div.querySelectorAll('input:checked')].map(x => +x.value); if (!elegidas.length) return toast('Elige al menos una lista');
          e.target.disabled = true;
          try { seguir(await Red.post('api/migrar', {token: d.token, elegidas, kbps: kb()})); div.remove(); toast('Migrando… las playlists aparecen mientras se descargan'); }
          catch (x) { toast(x.message); e.target.disabled = false; }
        };
      } catch (e) { div.innerHTML = `<p class="err">${esc(f.name)}: ${esc(e.message)}</p>`; }
    }
  };
  const drop = v.querySelector('#mdrop');
  const elegir = () => { const f = $('#file'); f.value = ''; f.multiple = true; f.accept = '.zip,.csv,.tsv,.json,.txt,.xml,.m3u,.m3u8'; f.onchange = () => leer([...f.files]); f.click(); };
  drop.onclick = elegir; drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(); } };
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => leer([...e.dataTransfer.files]));
  pintarLotes();
}

/* ---------------- conversor de videos a MP3 ---------------- */
function conversorHTML() {
  return '<div id="drop" role="button" tabindex="0"><strong>Arrastra videos aquí</strong><span class="small">o toca para elegirlos</span></div>' +
    '<div class="opts"><label class="field">Calidad<select id="ckbps"><option value="320">320 kbps (máxima)</option><option value="256">256 kbps</option><option value="192">192 kbps</option><option value="128">128 kbps</option></select></label></div><ul class="list" id="clist"></ul>';
}
function activarConversor(v) {
  const drop = v.querySelector('#drop');
  const elegir = () => { const f = $('#file'); f.accept = 'video/*,audio/*,.mkv,.mov,.m4a,.webm'; f.multiple = true; f.onchange = () => convertir([...f.files]); f.click(); };
  drop.onclick = elegir; drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(); } };
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => convertir([...e.dataTransfer.files]));
}
let convirtiendo = Promise.resolve();
function convertir(files) {
  for (const f of files) {
    const li = document.createElement('li');
    li.innerHTML = '<div class="l1"><span></span><span class="small st">En espera</span></div><div class="bar-p"><b></b></div>';
    li.querySelector('span').textContent = f.name;
    $('#clist')?.prepend(li);
    const kbps = +($('#ckbps')?.value || 320);
    convirtiendo = convirtiendo.then(() => convertirUno(f, kbps, li));
  }
}
async function convertirUno(file, kbps, li) {
  const st = li.querySelector('.st'), bar = li.querySelector('b');
  const set = (p, t) => { bar.style.width = (p * 100).toFixed(1) + '%'; st.textContent = t; };
  try {
    set(.03, 'Leyendo el audio…');
    const buf = await file.arrayBuffer();
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const audio = await new Promise((ok, no) => { const c = new Ctx(2, 1, 48000); const p = c.decodeAudioData(buf, ok, no); if (p && p.then) p.then(ok, no); })
      .catch(() => { throw new Error('No pude leer el audio de este archivo.'); });
    const ch = audio.numberOfChannels > 1 ? 2 : 1;
    const chunks = await new Promise((ok, no) => {
      const w = new Worker('encoder.js');
      w.onmessage = e => { const d = e.data; if (d.type === 'progress') set(.1 + d.value * .85, 'Convirtiendo… ' + Math.round(d.value * 100) + '%'); else if (d.type === 'done') { w.terminate(); ok(d.chunks); } else { w.terminate(); no(new Error(d.message)); } };
      w.onerror = e => { w.terminate(); no(new Error(e.message || 'Error del codificador')); };
      w.postMessage({left: audio.getChannelData(0), right: ch === 2 ? audio.getChannelData(1) : null, channels: ch, sampleRate: audio.sampleRate, kbps});
    });
    const nombre = file.name.replace(/\.[^.]+$/, '') || 'audio';
    const blob = new Blob([...id3Titulo(nombre), ...chunks], {type: 'audio/mpeg'});
    set(.97, 'Guardando en tu biblioteca…');
    await S.subir(blob, nombre + '.mp3');
    await cargar();
    set(1, 'En tu biblioteca · ' + tiempo(audio.duration) + ' · ' + tam(blob.size)); st.classList.add('okc');
  } catch (e) { st.textContent = e.message; st.classList.add('err'); }
}
function id3Titulo(t) {
  const u = [0xFF, 0xFE]; for (const c of t) { const x = c.codePointAt(0); if (x <= 0xFFFF) u.push(x & 255, x >> 8); }
  const body = new Uint8Array(1 + u.length); body[0] = 1; body.set(u, 1);
  const fr = new Uint8Array(10 + body.length); fr.set([84, 73, 84, 50]); const n = body.length; fr.set([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], 4); fr.set(body, 10);
  const s = fr.length, h = new Uint8Array(10); h.set([73, 68, 51, 3, 0, 0, s >> 21 & 127, s >> 14 & 127, s >> 7 & 127, s & 127]);
  return [h, fr];
}

/* ---------------- reproductor ---------------- */
const A = $('#audio');
const P = {
  cola: [], orden: [], pos: -1, aleatorio: false, repetir: 'no', radio: false, turno: 0,
  actual() { return C(this.cola[this.orden[this.pos]]); },
  tocar(ids, i = 0, aleatorio = false, radio = false) {
    ids = ids.filter(id => C(id)); if (!ids.length) return;
    this.cola = ids.slice(); this.aleatorio = !!aleatorio; this.radio = !!radio; this.dj = false;
    this.orden = ids.map((_, k) => k);
    if (this.aleatorio) mezclar(this.orden);
    this.pos = this.aleatorio ? 0 : Math.max(0, Math.min(i, ids.length - 1));
    this.cargar(true); this.pintarBotones();
  },
  async cargar(play) {
    const c = this.actual(); if (!c) return;
    const turno = ++this.turno;
    this.pintarInfo(); marcarSonando();
    if (c.web) { $('#np-a').textContent = 'Cargando en línea…'; A.pause(); }
    let u;
    try { u = await audioDe(c); } catch (e) {
      if (turno !== this.turno) return;
      toast(e.message || 'No pude cargar esta canción');
      if (c.web && this.pos + 1 < this.orden.length) setTimeout(() => { if (turno === this.turno) this.siguiente(true); }, 1200);
      return;
    }
    if (turno !== this.turno) return;   // ya eligieron otra canción mientras cargaba
    if (!u) { toast('No encuentro el audio de esta canción'); return; }
    A.src = u; A.currentTime = 0;
    if (play) A.play().catch(() => {});
    if (c.web) $('#np-a').textContent = '● En línea · ' + (c.artista || '');
    this.guardar();
    if (this.dj) { DJ.anunciar(c); this.rellenar(); }
    if (c.web) this.rellenar();
    this.prepararSiguiente();
  },
  /* radio: al acercarse al final, agrega canciones parecidas (mismo artista o mismo estilo) */
  async rellenar() {
    if (this.dj) { if (this.pos >= this.orden.length - 4) await DJ.mas(); return; }
    if (!this.radio || this.llenando || this.pos < this.orden.length - 3) return;
    const c = this.actual(); if (!c) return;
    this.llenando = true;
    try {
      const excluir = this.cola.map(id => C(id)).filter(Boolean).map(x => claveCancion(x.artista, x.titulo));
      const sem = c.fuente?.cancion || {titulo: c.titulo, artistas: c.artista && !c.fuente?.url ? [c.artista.split(',')[0]] : []};
      const d = await Red.post('api/relacionadas', {cancion: sem, excluir, vid: c.vid});
      let n = 0;
      for (const r of d.canciones || []) {
        const w = cancionWeb(r);
        if (this.cola.includes(w.id)) continue;
        this.cola.push(w.id); this.orden.push(this.cola.length - 1); n++;
      }
      if (n) { this.guardar(); if ($('.full')) pintarFull(); }
    } catch (e) {} finally { this.llenando = false; }
  },
  /* las dos que siguen quedan listas mientras suena esta: al cambiar de canción empieza al instante */
  prepararSiguiente() {
    for (const k of [1, 2]) {
      const sig = C(this.cola[this.orden[this.pos + k]]); if (!sig || !sig.web) continue;
      if (!sig.vid) audioDe(sig).catch(() => {}); else precargarVid(sig.vid);
    }
  },
  siguiente(auto) {
    if (!this.cola.length) return;
    if (!auto && this.actual() && (P.video ? V.currentTime : A.currentTime) < 20) Hist.agregar(this.actual(), true);  // la saltaste: a DJ Nutri le sirve saberlo
    if (auto && this.repetir === 'una') { A.currentTime = 0; A.play().catch(() => {}); return; }
    if (this.pos + 1 < this.orden.length) this.pos++;
    else if (this.radio || this.dj) { this.rellenar().then(() => { if (this.pos + 1 < this.orden.length) { this.pos++; this.cargar(true); } }); return; }
    else if (this.repetir === 'todas' || !auto) { this.pos = 0; if (this.aleatorio) mezclar(this.orden); }
    else { A.pause(); A.currentTime = 0; return; }
    this.cargar(true);
  },
  anterior() {
    if (P.video && V.src && (V.currentTime > 3 || this.pos <= 0)) { V.currentTime = 0; return; }
    if (A.currentTime > 3 || this.pos <= 0) { A.currentTime = 0; return; }
    this.pos--; this.cargar(true);
  },
  despues(id) { if (!this.cola.length) return this.tocar([id]); this.cola.push(id); this.orden.splice(this.pos + 1, 0, this.cola.length - 1); },
  alFinal(id) { if (!this.cola.length) return this.tocar([id]); this.cola.push(id); this.orden.push(this.cola.length - 1); },
  alternar() { if (P.video && V.src) { V.paused ? V.play().catch(() => {}) : V.pause(); return; } if (!A.src && this.actual()) { this.cargar(true); return; } if (!A.src) { const ids = E.canciones.map(c => c.id); if (ids.length) this.tocar(ids, 0); return; } A.paused ? A.play().catch(() => {}) : A.pause(); },
  cambiarAleatorio() {
    this.aleatorio = !this.aleatorio;
    const real = this.orden[this.pos];
    if (this.aleatorio) { const resto = this.orden.filter((_, k) => k !== this.pos); mezclar(resto); this.orden = [real, ...resto]; this.pos = 0; }
    else { this.orden = this.cola.map((_, k) => k); this.pos = real ?? 0; }
    this.pintarBotones(); this.guardar();
  },
  cambiarRepetir() { this.repetir = {no: 'todas', todas: 'una', una: 'no'}[this.repetir]; this.pintarBotones(); this.guardar(); },
  pintarBotones() {
    $('#b-shuf').innerHTML = I.shuf + (this.aleatorio ? '<i class="dot"></i>' : ''); $('#b-shuf').classList.toggle('on', this.aleatorio);
    $('#b-rep').innerHTML = (this.repetir === 'una' ? I.rep1 : I.rep) + (this.repetir !== 'no' ? '<i class="dot"></i>' : ''); $('#b-rep').classList.toggle('on', this.repetir !== 'no');
    $('#b-rep').title = {no: 'Repetir', todas: 'Repitiendo todo', una: 'Repitiendo esta canción'}[this.repetir];
    const pausado = P.video && V.src ? V.paused : A.paused;
    const pl = pausado ? I.play : I.pause;
    $('#b-play').innerHTML = pl; $('#b-play').setAttribute('aria-label', pausado ? 'Reproducir' : 'Pausar');
    document.querySelectorAll('[data-full-pp]').forEach(b => { b.innerHTML = pl; });
    document.querySelectorAll('[data-full-shuf]').forEach(b => b.classList.toggle('on', this.aleatorio));
    document.querySelectorAll('[data-full-rep]').forEach(b => { b.classList.toggle('on', this.repetir !== 'no'); b.innerHTML = this.repetir === 'una' ? I.rep1 : I.rep; });
  },
  async pintarInfo() {
    const c = this.actual(); if (!c) return;
    $('#np-t').textContent = c.titulo; $('#np-a').textContent = (c.web ? '● En línea · ' : '') + (c.artista || 'Artista desconocido');
    $('#np-cov').outerHTML = portadaHTML(c).replace('class="cov ', 'id="np-cov" class="cov ');
    llenarPortadas($('#np'));
    document.title = c.titulo + ' · Yureval';
    if ('mediaSession' in navigator) {
      const art = c.web ? c.img : await S.portada(c);
      try {
        navigator.mediaSession.metadata = new MediaMetadata({title: c.titulo, artist: c.artista || '', album: c.album || 'Yureval',
          artwork: art ? [{src: new URL(art, location.href).href, sizes: '600x600'}] : [{src: new URL('icons/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png'}]});
      } catch (e) {}
    }
    if ($('.full')) pintarFull();
  },
  guardar() {
    try {
      const web = this.cola.slice(0, 2000).filter(id => E.web.has(id)).map(id => E.web.get(id));
      localStorage.setItem('y-player', JSON.stringify({cola: this.cola.slice(0, 2000), orden: this.orden.slice(0, 2000), pos: this.pos, aleatorio: this.aleatorio, repetir: this.repetir, radio: this.radio, dj: !!this.dj, web, t: A.currentTime || 0}));
    } catch (e) {}
  },
  async restaurar() {
    try {
      const d = JSON.parse(localStorage.getItem('y-player') || 'null'); if (!d || !d.cola?.length) return;
      for (const w of d.web || []) if (w && w.id) E.web.set(w.id, w);
      this.cola = d.cola; this.orden = d.orden; this.pos = d.pos; this.aleatorio = !!d.aleatorio; this.repetir = d.repetir || 'no'; this.radio = !!d.radio; this.dj = !!d.dj;
      if (!this.actual()) { this.cola = []; this.orden = []; this.pos = -1; return; }
      if (this.actual().web) { this.pintarInfo(); this.pintarBotones(); return; }   // en línea: se carga al tocar ▶
      const u = await S.audio(this.actual()); if (!u) return;
      A.src = u; A.addEventListener('loadedmetadata', () => { try { A.currentTime = Math.min(d.t || 0, (A.duration || 1) - 1); } catch (e) {} }, {once: true});
      this.pintarInfo(); this.pintarBotones();
    } catch (e) {}
  },
};
function mezclar(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function marcarSonando() {
  const c = P.actual();
  document.querySelectorAll('.song').forEach(r => r.classList.toggle('now', !!c && r.dataset.id === c.id));
}
A.addEventListener('ended', () => P.siguiente(true));
A.addEventListener('play', () => { if (P.video && V.src && !V.ended) A.pause(); P.pintarBotones(); });
A.addEventListener('pause', () => { P.pintarBotones(); P.guardar(); });
let fallos = 0, reintentado = null;
A.addEventListener('playing', () => { fallos = 0; });
A.addEventListener('error', () => {
  if (!A.src) return;
  const c = P.actual();
  // primero se vuelve a leer la misma canción (en iPhone el archivo puede haberse "soltado" al volver a la app)
  if (c && reintentado !== c.id) { reintentado = c.id; const t = A.currentTime || 0; P.cargar(true).then(() => { if (t) A.addEventListener('loadedmetadata', () => { A.currentTime = t; }, {once: true}); }); return; }
  reintentado = null;
  if (++fallos >= 3) { fallos = 0; toast('No pude reproducir varias canciones seguidas. Cierra y abre Yureval.'); A.pause(); return; }
  if (P.cola.length > 1 || P.radio) { toast('No se pudo reproducir; paso a la siguiente'); setTimeout(() => P.siguiente(true), 800); }
});
document.addEventListener('visibilitychange', () => {
  // al volver a la app: si lo que estaba sonando quedó sin archivo, se vuelve a leer sin perder la posición
  if (document.visibilityState !== 'visible' || S?.modo !== 'celular' || !P.actual() || P.actual().web) return;
  if (A.error || (A.paused && A.readyState === 0)) { const t = A.currentTime; P.cargar(false).then(() => A.addEventListener('loadedmetadata', () => { try { A.currentTime = t; } catch (e) {} }, {once: true})); }
});
let arrastrando = false, ultimoGuardado = 0;
A.addEventListener('timeupdate', () => {
  const d = A.duration || 0, t = A.currentTime || 0, p = d ? t / d * 100 : 0;
  if (!arrastrando) document.querySelectorAll('#seek,[data-full-seek]').forEach(s => { s.value = d ? Math.round(t / d * 1000) : 0; s.style.setProperty('--p', p + '%'); });
  document.querySelectorAll('#t-cur,[data-full-cur]').forEach(e => { e.textContent = tiempo(t); });
  document.querySelectorAll('#t-dur,[data-full-dur]').forEach(e => { e.textContent = tiempo(d); });
  $('#mini-p').style.width = p + '%';
  if ('mediaSession' in navigator && d && isFinite(d)) { try { navigator.mediaSession.setPositionState({duration: d, position: Math.min(t, d), playbackRate: 1}); } catch (e) {} }
  if (Date.now() - ultimoGuardado > 5000) { ultimoGuardado = Date.now(); P.guardar(); }
});
function conectarSeek(s) {
  s.addEventListener('input', () => { arrastrando = true; s.style.setProperty('--p', s.value / 10 + '%'); });
  s.addEventListener('change', () => { if (A.duration) A.currentTime = s.value / 1000 * A.duration; arrastrando = false; });
}
conectarSeek($('#seek'));
const vol = $('#vol');
const pintarVol = () => { vol.style.setProperty('--p', (A.muted ? 0 : A.volume * 100) + '%'); $('#b-mute').innerHTML = A.muted || A.volume === 0 ? I.mute : I.vol; };
vol.value = Math.round((+(localStorage.getItem('y-vol') ?? .8)) * 100); A.volume = vol.value / 100; pintarVol();
vol.oninput = () => { A.volume = vol.value / 100; A.muted = false; localStorage.setItem('y-vol', A.volume); pintarVol(); };
$('#b-mute').onclick = () => { A.muted = !A.muted; pintarVol(); };
$('#b-play').onclick = () => P.alternar();
$('#b-next').innerHTML = I.next; $('#b-next').onclick = () => P.siguiente(false);
$('#b-prev').innerHTML = I.prev; $('#b-prev').onclick = () => P.anterior();
$('#b-shuf').onclick = () => P.cambiarAleatorio();
$('#b-rep').onclick = () => P.cambiarRepetir();
P.pintarBotones();
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const h = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
  h('play', () => A.play()); h('pause', () => A.pause()); h('nexttrack', () => P.siguiente(false)); h('previoustrack', () => P.anterior());
  h('seekto', d => { if (d.seekTime != null) A.currentTime = d.seekTime; });
}
document.addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select,[contenteditable]') || $('.shade')) return;
  if (e.code === 'Space') { e.preventDefault(); P.alternar(); }
  else if (e.key === 'ArrowRight' && e.shiftKey) P.siguiente(false);
  else if (e.key === 'ArrowLeft' && e.shiftKey) P.anterior();
});

/* vista "sonando ahora" a pantalla completa */
function abrirFull() {
  if (!P.actual()) return;
  const f = document.createElement('div'); f.className = 'full'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-label', 'Sonando ahora');
  document.body.append(f); pintarFull();
}
function pintarFull() {
  const f = $('.full'); const c = P.actual(); if (!f || !c) return;
  f.style.setProperty('--fc', `hsl(${hue(c.album || c.artista || c.titulo)} 45% 30%)`);
  const sig = P.orden.slice(P.pos + 1, P.pos + 21).map(k => P.cola[k]).filter(id => C(id));
  f.classList.toggle('vmode', !!P.video);
  f.innerHTML = `<div class="bar"><button class="icon" data-x aria-label="Cerrar">${I.chev}</button><span class="small">${P.dj ? '🦦 DJ Nutri' : 'Sonando ahora'}</span><button class="icon" data-m aria-label="Opciones">${I.more}</button></div>` +
    (P.video ? '<div class="vbox"></div>' : portadaHTML(c)) +
    `<div class="vsw"><button class="btn sm ${P.video ? 'pri' : ''}" data-vsw>${I.video}<span>${P.video ? 'Ver portada' : 'Ver video'}</span></button></div>` + `<div class="info"><div><strong>${esc(c.titulo)}</strong><span>${esc(c.artista || 'Artista desconocido')}</span></div><span class="chip" style="background:${color(c.genero)}">${esc(c.genero)}</span></div>` +
    `<div class="seek"><span data-full-cur>0:00</span><input type="range" min="0" max="1000" value="0" data-full-seek aria-label="Posición"><span data-full-dur>0:00</span></div>` +
    (c.web ? `<div class="row-actions" style="justify-content:center;margin:0 0 6px"><button class="btn pri" data-dlw>${I.down}<span>Descargar</span></button><span class="small">Escuchando en línea${P.radio ? ' · siguen canciones parecidas' : ''}</span></div>` : '') +
    `<div class="btns"><button class="icon" data-full-shuf aria-label="Aleatorio">${I.shuf}</button><button class="icon" data-p aria-label="Anterior">${I.prev}</button><button class="pp" data-full-pp aria-label="Reproducir o pausar"></button><button class="icon" data-n aria-label="Siguiente">${I.next}</button><button class="icon" data-full-rep aria-label="Repetir"></button></div>` +
    (sig.length ? '<div class="queue"><h3>A continuación</h3>' + listaHTML(sig) + '</div>' : '');
  f.querySelector('[data-x]').onclick = () => { if (P.video) modoVideo(false); f.remove(); };
  f.querySelector('[data-vsw]').onclick = () => modoVideo(!P.video);
  if (P.video) { f.querySelector('.vbox').append(V); if (V.dataset.cid !== c.id) cargarVideo(c); }
  const dw = f.querySelector('[data-dlw]'); if (dw) dw.onclick = () => descargarWeb(c);
  f.querySelector('[data-m]').onclick = e => { e.stopPropagation(); menuCancion(e.currentTarget, c.id); };
  f.querySelector('[data-p]').onclick = () => P.anterior();
  f.querySelector('[data-n]').onclick = () => P.siguiente(false);
  f.querySelector('[data-full-pp]').onclick = () => P.alternar();
  f.querySelector('[data-full-shuf]').onclick = () => { P.cambiarAleatorio(); pintarFull(); };
  f.querySelector('[data-full-rep]').onclick = () => P.cambiarRepetir();
  conectarSeek(f.querySelector('[data-full-seek]'));
  f.querySelectorAll('[data-lista]').forEach(l => l.onclick = e => {
    const fila = e.target.closest('.song'); if (!fila) return;
    if (e.target.closest('[data-menu]')) { e.stopPropagation(); menuCancion(e.target.closest('[data-menu]'), fila.dataset.id); return; }
    P.pos = P.pos + 1 + +fila.dataset.i; P.cargar(true);
  });
  P.pintarBotones(); llenarPortadas(f); A.dispatchEvent(new Event('timeupdate'));
}
$('#np').onclick = abrirFull;
$('#np').onkeydown = e => { if (e.key === 'Enter') abrirFull(); };

/* ---------------- cambios en segundo plano (laptop) ---------------- */
let vigilando = false;
async function vigilar() {
  if (vigilando || S.modo !== 'laptop') return; vigilando = true;
  for (let i = 0; i < 400; i++) {
    await sleep(4000);
    try {
      const d = await Servidor.pedir('api/biblioteca');
      const cambio = d.version !== E.version;
      E.buscando = d.buscando;
      if (cambio) {
        E.canciones = d.canciones; E.generos = d.generos; E.version = d.version; E.porId = new Map(d.canciones.map(c => [c.id, c]));
        for (const c of E.canciones) c.v = d.version;
        const v = (location.hash.slice(1) || 'inicio').split('/')[0];
        if (!['buscar', 'descargar', 'celular'].includes(v) && !$('.shade') && !$('.menu')) render(); else pintarLateral();
      } else pintarLateral();
      if (!d.buscando && i > 3) break;
    } catch (e) {}
  }
  vigilando = false;
}

/* ---------------- video de la canción (opcional, en la pantalla "Sonando ahora") ---------------- */
const V = document.createElement('video');
V.setAttribute('playsinline', ''); V.controls = true; V.preload = 'auto'; V.className = 'vid-p';
V.addEventListener('ended', () => { if (P.video) P.siguiente(true); });
V.addEventListener('play', () => { if (!A.paused) A.pause(); P.pintarBotones(); });
V.addEventListener('pause', () => P.pintarBotones());
V.addEventListener('error', () => { if (P.video && V.getAttribute('src')) { toast('No pude cargar el video de esta canción. Sigue el audio.'); modoVideo(false); } });
async function vidDeCancion(c) {
  if (c.vid) return c.vid;
  if (c.video) return c.video;
  const sem = c.web ? c.fuente : {cancion: {titulo: c.titulo, artistas: c.artista ? [c.artista.split(',')[0].trim()] : [], album: c.album || '', duracion: Math.round(c.duracion || 0)}};
  const vid = (await Red.post('api/escuchar', sem)).vid;
  if (c.web) c.vid = vid; else c.video = vid;
  return vid;
}
async function cargarVideo(c) {
  V.dataset.cid = c.id;
  const turno = P.turno;
  try {
    const vid = await vidDeCancion(c);
    if (turno !== P.turno || !P.video) return;
    const t = A.currentTime || 0; A.pause();
    V.src = Red.url('api/video/' + vid);
    V.addEventListener('loadedmetadata', () => { try { if (t > 1) V.currentTime = t; } catch (e) {} }, {once: true});
    V.play().catch(() => {});
  } catch (e) { toast(e.message || 'No encontré el video'); modoVideo(false); }
}
function modoVideo(si) {
  if (si && !Red.listo()) { toast(S.modo === 'celular' ? 'Para ver videos conecta tu laptop (en Buscar).' : 'Yureval no está conectado.'); return; }
  if (si === !!P.video) return;
  P.video = si;
  if (!si) {
    const mismo = V.dataset.cid === P.actual()?.id, t = V.currentTime || 0, sonaba = V.getAttribute('src') && !V.paused;
    V.pause(); V.removeAttribute('src'); V.load(); delete V.dataset.cid; V.remove();
    if (mismo && t > 1) try { A.currentTime = t; } catch (e) {}
    if (sonaba) A.play().catch(() => {});
  }
  if ($('.full')) pintarFull();
  P.pintarBotones();
}

/* ---------------- historial de lo que escuchas (para DJ Nutri) ---------------- */
const Hist = {
  leer() { try { return JSON.parse(localStorage.getItem('y-hist') || '[]'); } catch (e) { return []; } },
  agregar(c, salto) {
    if (!c) return;
    const h = this.leer();
    h.push({k: claveCancion(c.artista, c.titulo), id: c.web ? null : c.id, titulo: c.titulo, artista: c.artista || '', genero: c.genero || '', s: salto ? 1 : 0, t: Date.now()});
    try { localStorage.setItem('y-hist', JSON.stringify(h.slice(-500))); } catch (e) {}
  },
};
let contada = -1;
function revisarEscucha(t) { if (t > 30 && contada !== P.turno && P.actual()) { contada = P.turno; Hist.agregar(P.actual()); } }
A.addEventListener('timeupdate', () => revisarEscucha(A.currentTime));
V.addEventListener('timeupdate', () => revisarEscucha(V.currentTime));

/* ---------------- DJ Nutri: tu DJ personal ---------------- */
const azar = a => a[Math.floor(Math.random() * a.length)];
const DJ = {
  voz: localStorage.getItem('y-dj-voz') !== 'no',
  cuenta: 0,
  gustos() {
    const h = Hist.leer(), ahora = Date.now(), art = new Map(), gen = new Map(), nombres = new Map();
    for (const x of h) {
      const w = Math.exp(-(ahora - x.t) / (10 * 864e5)) * (x.s ? -0.7 : 1);
      const a = (x.artista || '').split(',')[0].trim(); const ka = clave(a);
      if (ka) { art.set(ka, (art.get(ka) || 0) + w); nombres.set(ka, a); }
      if (x.genero && x.genero !== SIN && x.genero !== 'En línea') gen.set(x.genero, (gen.get(x.genero) || 0) + w);
    }
    const top = m => [...m].filter(([, w]) => w > 0.15).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    let artistas = top(art).map(k => nombres.get(k)), generos = top(gen);
    const aprendiendo = artistas.length < 2;
    if (aprendiendo) {  // todavía sin historial: lo más reciente y lo que más tienes
      const cuenta = new Map();
      for (const c of E.canciones.slice(0, 200)) { const a = (c.artista || '').split(',')[0].trim(); if (a) cuenta.set(a, (cuenta.get(a) || 0) + 1); }
      artistas = [...new Set([...artistas, ...[...cuenta].sort((a, b) => b[1] - a[1]).map(([a]) => a)])];
    }
    return {artistas: artistas.slice(0, 8), generos: generos.slice(0, 4), escuchadas: h.filter(x => !x.s).length, aprendiendo};
  },
  recientes() { const lim = Date.now() - 4 * 3600e3; return new Set(Hist.leer().filter(x => x.t > lim).map(x => x.k)); },
  deBiblioteca(g, n, excluir) {
    const ka = new Map(g.artistas.map((a, i) => [clave(a), g.artistas.length - i]));
    const kg = new Map(g.generos.map((x, i) => [x, g.generos.length - i]));
    const saltos = new Map(); for (const x of Hist.leer()) if (x.s) saltos.set(x.k, (saltos.get(x.k) || 0) + 1);
    const cand = E.canciones.map(c => {
      const k = claveCancion(c.artista, c.titulo);
      const w = (ka.get(clave((c.artista || '').split(',')[0].trim())) || 0) * 2 + (kg.get(c.genero) || 0) - (saltos.get(k) || 0) * 2;
      return [c, k, w + Math.random() * 2.5];
    }).filter(([, k, w]) => w > 1.2 && !excluir.has(k)).sort((a, b) => b[2] - a[2]);
    const out = [], porArt = new Map();
    for (const [c, k] of cand) {
      const a = clave((c.artista || '').split(',')[0]);
      if ((porArt.get(a) || 0) >= Math.max(2, Math.ceil(n / 6))) continue;
      porArt.set(a, (porArt.get(a) || 0) + 1); out.push(c.id); excluir.add(k);
      if (out.length >= n) break;
    }
    return mezclar(out);
  },
  async enLinea(g, excluir, n) {
    if (!Red.listo() || !g.artistas.length) return [];
    const semillas = mezclar(g.artistas.slice(0, 4)).slice(0, 2), res = [];
    await Promise.all(semillas.map(async a => {
      try {
        const d = await Red.post('api/relacionadas', {cancion: {titulo: a, artistas: [a]}, excluir: [...excluir].slice(0, 400)});
        for (const r of d.canciones || []) {
          const w = cancionWeb(r); const k = claveCancion(w.artista, w.titulo);
          if (!excluir.has(k)) { excluir.add(k); res.push(w.id); }
        }
      } catch (e) {}
    }));
    return mezclar(res).slice(0, n);
  },
  async lista(n) {
    const g = this.gustos(), excl = this.recientes();
    for (const id of P.cola) { const c = C(id); if (c) excl.add(claveCancion(c.artista, c.titulo)); }
    const lib = this.deBiblioteca(g, n, excl);
    const web = await this.enLinea(g, excl, Math.ceil(n / 2));
    const out = [];
    while ((lib.length || web.length) && out.length < n) {   // dos tuyas y una nueva para descubrir
      for (let k = 0; k < 2 && lib.length; k++) out.push(lib.shift());
      if (web.length) out.push(web.shift());
    }
    return {ids: out, g};
  },
  async iniciar() {
    if (this.armando) return; this.armando = true;
    toast('🦦 DJ Nutri está armando tu sesión…');
    try {
      const {ids, g} = await this.lista(24);
      if (!ids.length) { toast(S.modo === 'celular' ? 'DJ Nutri necesita canciones: agrega algunas o conecta tu laptop.' : 'DJ Nutri necesita canciones en tu biblioteca.'); return; }
      P.tocar(ids, 0, false, false); P.dj = true; this.cuenta = 0; P.guardar();
      if ($('.full')) pintarFull();
      this.hablar(this.intro(g, C(ids[0])));
    } finally { this.armando = false; }
  },
  async mas() {
    if (this.llenando) return; this.llenando = true;
    try {
      const {ids} = await this.lista(15);
      for (const id of ids) if (!P.cola.includes(id)) { P.cola.push(id); P.orden.push(P.cola.length - 1); }
      P.guardar(); if ($('.full')) pintarFull();
    } catch (e) {} finally { this.llenando = false; }
  },
  quien(c) { return (c?.artista || 'un artista').split(',')[0].trim(); },
  intro(g, c) {
    const a = g.artistas.slice(0, 2);
    if (g.aprendiendo) return azar([
      `¡Hola! Soy DJ Nutri. Todavía estoy aprendiendo tus gustos, así que empiezo con lo que más tienes. Arrancamos con ${c.titulo}, de ${this.quien(c)}.`,
      `¡Qué onda! Soy DJ Nutri. Entre más escuches, mejor te conozco. Por ahora, va ${c.titulo}, de ${this.quien(c)}.`]);
    return azar([
      `¡Hola! Soy DJ Nutri. Últimamente andas escuchando a ${a.join(' y a ')}, así que te armé algo parecido. Empezamos con ${c.titulo}, de ${this.quien(c)}.`,
      `¡Qué onda! Aquí DJ Nutri. Hoy toca ${a[0]} y cosas que suenan parecido. Va ${c.titulo}.`,
      `Bienvenido de vuelta. Soy DJ Nutri y te tengo una mezcla con ${a.join(', ')} y alguna sorpresa. Arrancamos.`]);
  },
  anunciar(c) {
    this.cuenta++;
    if (this.cuenta < 2) return;
    const nueva = c.web;
    if (!(nueva && Math.random() < 0.6) && this.cuenta % 4 !== 1) return;
    this.hablar(nueva ? azar([
      `Esta es nueva para ti: ${c.titulo}, de ${this.quien(c)}. Si te gusta, descárgala.`,
      `Te va a gustar: ${this.quien(c)} con ${c.titulo}.`,
      `Algo para descubrir: ${c.titulo}.`])
      : azar([
      `Regresamos con una tuya: ${c.titulo}, de ${this.quien(c)}.`,
      `Sigue ${this.quien(c)} con ${c.titulo}.`,
      `Una que ya conoces: ${c.titulo}.`]));
  },
  hablar(texto) {
    toast('🦦 ' + texto);
    if (!this.voz) return;
    const turno = ++this.turnoVoz;
    this.vozNatural(texto).then(ok => { if (!ok && turno === this.turnoVoz) this.vozDelEquipo(texto); });
  },
  turnoVoz: 0, ctx: null, fuenteVoz: null,
  /* El audio de la voz se toca con Web Audio: así suena encima de la música también en iPhone. */
  /* iPhone solo deja sonar audio que empezó con un toque: en el primer toque se "abre" el canal de la voz
     (con un sonido mudo) y desde ahí DJ Nutri puede hablar solo, aunque el iPhone esté en silencio. */
  desbloquear() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      if (!this.abierto) {
        const b = this.ctx.createBuffer(1, 1, 22050), src = this.ctx.createBufferSource();
        src.buffer = b; src.connect(this.ctx.destination); src.start(0); this.abierto = true;
      }
    } catch (e) {}
    try {
      if (!this.vozLista && 'speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); this.vozLista = true; }
    } catch (e) {}
  },
  /* voz neuronal (natural, no robótica) que genera tu laptop; si no está conectada, la mejor voz del equipo */
  async vozNatural(texto) {
    if (!Red.listo() || this.sinVozLaptop > Date.now()) return false;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
      const r = await fetch(Red.url('api/voz?t=' + encodeURIComponent(texto)), {signal: ctl.signal}); clearTimeout(t);
      if (!r.ok) { if (r.status === 503 || r.status === 404) this.sinVozLaptop = Date.now() + 10 * 60000; return false; }
      const datos = await r.arrayBuffer();
      const vol = A.volume, vvol = V.volume;
      const bajar = () => { A.volume = vol * 0.3; V.volume = vvol * 0.3; };
      const subir = () => { A.volume = vol; V.volume = vvol; };
      this.desbloquear();
      if (this.ctx && this.ctx.state !== 'running') { try { await Promise.race([this.ctx.resume(), sleep(800)]); } catch (e) {} }
      if (this.ctx && this.ctx.state === 'running') {
        const buf = await new Promise((ok, no) => { const p = this.ctx.decodeAudioData(datos, ok, no); if (p && p.catch) p.catch(no); });
        try { this.fuenteVoz?.stop(); } catch (e) {}
        const src = this.ctx.createBufferSource(); src.buffer = buf;
        const g = this.ctx.createGain(); g.gain.value = 1.15; src.connect(g); g.connect(this.ctx.destination);
        src.onended = subir; bajar(); src.start(); this.fuenteVoz = src;
        return true;
      }
      const el = new Audio(URL.createObjectURL(new Blob([datos], {type: 'audio/mpeg'})));
      el.onended = el.onerror = () => { subir(); URL.revokeObjectURL(el.src); };
      bajar(); await el.play(); return true;
    } catch (e) { return false; }
  },
  vozDelEquipo(texto) {
    if (!('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto); u.lang = 'es-MX'; u.rate = 1; u.pitch = 1;
      const voces = speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang));
      // las voces "naturales" o "mejoradas" suenan mucho menos robóticas que las básicas
      const buena = v => /natural|neural|online|premium|enhanced|mejorad|siri|google/i.test(v.name);
      const mx = v => /es[-_](MX|US|419)/i.test(v.lang);
      u.voice = voces.find(v => mx(v) && buena(v)) || voces.find(buena) || voces.find(v => /paulina|dalia|m[oó]nica|sabina/i.test(v.name)) || voces.find(mx) || voces[0] || null;
      const vol = A.volume, vvol = V.volume;
      u.onstart = () => { A.volume = vol * 0.3; V.volume = vvol * 0.3; };
      u.onend = u.onerror = () => { A.volume = vol; V.volume = vvol; };
      speechSynthesis.speak(u);
    } catch (e) {}
  },
};
function tarjetaDJ() {
  const g = DJ.gustos();
  const texto = g.aprendiendo || !g.artistas.length
    ? 'Pone música parecida a la que escuchas y te la presenta con su voz. Entre más escuches, mejor te conoce.'
    : `Basado en tus ${g.escuchadas} reproducciones: ${g.artistas.slice(0, 3).join(', ')}${g.generos.length ? ' · ' + g.generos.slice(0, 2).join(', ') : ''}.`;
  return `<div class="dj"><div class="dj-av"><img src="icons/logo-blanco.png" alt=""></div><div class="dj-tx"><h3>DJ Nutri</h3><p>${esc(texto)}</p>` +
    `<div class="row-actions"><button class="btn pri" id="dj-go">${I.play}<span>${P.dj ? 'Nueva sesión' : 'Poner a DJ Nutri'}</span></button>` +
    `<button class="btn sm" id="dj-voz">${DJ.voz ? 'Voz: sí' : 'Voz: no'}</button></div></div></div>`;
}
function activarDJ(v) {
  const go = v.querySelector('#dj-go'); if (go) go.onclick = () => { DJ.desbloquear(); DJ.iniciar(); };
  const vz = v.querySelector('#dj-voz'); if (vz) vz.onclick = () => { DJ.voz = !DJ.voz; localStorage.setItem('y-dj-voz', DJ.voz ? 'si' : 'no'); vz.textContent = DJ.voz ? 'Voz: sí' : 'Voz: no'; if (DJ.voz) DJ.desbloquear(); else { try { speechSynthesis.cancel(); } catch (e) {} try { DJ.fuenteVoz?.stop(); } catch (e) {} } };
}

/* ---------------- menú de Videos ---------------- */
let ultimosVideos = null;
const vistas = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' M de vistas' : n >= 1e3 ? Math.round(n / 1e3) + ' mil vistas' : n ? n + ' vistas' : '';
const fechaV = f => /^\d{8}$/.test(f || '') ? new Date(+f.slice(0, 4), +f.slice(4, 6) - 1, +f.slice(6, 8)).toLocaleDateString('es-MX', {day: 'numeric', month: 'short', year: 'numeric'}) : '';
function tarjetaVideo(x, i, grupo) {
  return `<button class="vcard" data-g="${grupo}" data-i="${i}"><div class="th" style="background:${grad(x.titulo)}"><img src="${esc(x.miniatura)}" alt="" loading="lazy" referrerpolicy="no-referrer">${x.duracion ? `<span class="dur">${tiempo(x.duracion)}</span>` : ''}</div>` +
    `<strong>${esc(x.titulo)}</strong><span>${esc([x.canal, vistas(x.vistas), fechaV(x.fecha)].filter(Boolean).join(' · '))}</span></button>`;
}
function vVideos(v) {
  if (!Red.listo()) {
    v.innerHTML = '<h1>Videos</h1>' + (Red.estado === 'buscando' ? '<p class="small">Buscando tu laptop…</p>' : '') + conectarHTML();
    activarConectar(v, () => render());
    return;
  }
  v.innerHTML = '<h1>Videos</h1><p class="lead">Busca un canal, el título de un video o pega un enlace de YouTube.</p>' +
    '<form id="fv" class="row-actions" style="flex-wrap:nowrap"><input class="input" id="vq" type="search" style="flex:1;border-radius:999px;padding:0 18px" placeholder="Ej. el rubius omg, un título o un enlace" autocomplete="off"><button class="btn pri" type="submit">Buscar</button></form><div id="vr"></div>';
  const q = v.querySelector('#vq'), vr = v.querySelector('#vr');
  const pintar = () => {
    const d = ultimosVideos?.d; if (!d) return;
    const grupos = {c: d.canal?.videos || [], v: d.videos || []};
    let h = '';
    if (d.canal) h += `<div class="canal">${d.canal.foto ? `<img src="${esc(d.canal.foto)}" alt="" referrerpolicy="no-referrer">` : `<div class="cov" style="background:${grad(d.canal.nombre)}"><b>${esc((d.canal.nombre || '?').charAt(0))}</b></div>`}<div><h2>${esc(d.canal.nombre)}</h2><span class="small">Videos del más reciente al más antiguo</span></div></div>` +
      (grupos.c.length ? '<div class="vgrid">' + grupos.c.map((x, i) => tarjetaVideo(x, i, 'c')).join('') + '</div>' : '<p class="small">Este canal no tiene videos públicos.</p>');
    if (grupos.v.length) h += (d.canal ? '<h2>Más videos</h2>' : '') + '<div class="vgrid">' + grupos.v.map((x, i) => tarjetaVideo(x, i, 'v')).join('') + '</div>';
    vr.innerHTML = h || '<div class="empty"><strong>Sin resultados</strong>Prueba con otras palabras.</div>';
    vr.querySelectorAll('.vcard').forEach(b => {
      const x = () => grupos[b.dataset.g][+b.dataset.i];
      b.onclick = () => abrirVideo(x(), grupos[b.dataset.g]);
      b.addEventListener('pointerdown', () => precargarVid(x().vid, 'video'), {passive: true});
      b.addEventListener('mouseenter', () => precargarVid(x().vid, 'video'), {passive: true});
    });
    [...grupos.c, ...grupos.v].slice(0, 2).forEach(x => precargarVid(x.vid, 'video'));
  };
  v.querySelector('#fv').onsubmit = async e => {
    e.preventDefault(); const t = q.value.trim(); if (!t) return;
    vr.innerHTML = '<p class="small">Buscando…</p>';
    try { ultimosVideos = {q: t, d: await Red.pedir('api/videos?q=' + encodeURIComponent(t))}; pintar(); }
    catch (x) { vr.innerHTML = `<div class="empty"><strong>No pude buscar</strong>${esc(x.message)}</div>`; }
  };
  if (ultimosVideos) { q.value = ultimosVideos.q; pintar(); }
}
async function abrirVideo(x, lista) {
  if (!A.paused) A.pause();
  if (P.video) modoVideo(false);
  let o = $('.vplayer');
  if (!o) { o = document.createElement('div'); o.className = 'vplayer'; document.body.append(o); }
  o.innerHTML = `<div class="bar"><button class="icon" data-x aria-label="Cerrar">${I.chev}</button><span class="small">Video</span><span></span></div>` +
    `<video controls playsinline autoplay src="${esc(Red.url('api/video/' + x.vid))}"></video>` +
    `<div class="vinfo"><h2>${esc(x.titulo)}</h2><p class="small">${esc([x.canal, vistas(x.vistas), fechaV(x.fecha)].filter(Boolean).join(' · '))}</p>` +
    `<div class="row-actions"><button class="btn sm" data-esc>${I.play}<span>Escuchar como canción</span></button><button class="btn sm" data-dl>${I.down}<span>Descargar audio</span></button>${x.canal ? `<button class="btn sm" data-canal>Más de ${esc(x.canal)}</button>` : ''}</div></div>` +
    '<h3>Recomendados</h3><div class="vgrid" data-rec><p class="small">Buscando videos parecidos…</p></div>';
  const vid = o.querySelector('video');
  vid.onerror = () => toast('No pude cargar este video.');
  o.querySelector('[data-x]').onclick = () => { vid.pause(); vid.removeAttribute('src'); vid.load(); o.remove(); };
  o.querySelector('[data-esc]').onclick = () => { vid.pause(); o.remove(); const c = cancionWeb({url: x.url, titulo: x.titulo, canal: x.canal, duracion: x.duracion, miniatura: x.miniatura}); P.tocar([c.id], 0, false, true); };
  o.querySelector('[data-dl]').onclick = async () => { const dest = await elegirDestino(); if (!dest) return; descargarUno({url: x.url}, 'v:' + x.url, null, dest); toast('Descargando el audio…'); };
  const bc = o.querySelector('[data-canal]'); if (bc) bc.onclick = () => { vid.pause(); o.remove(); ultimosVideos = null; location.hash = '#videos'; setTimeout(() => { const q = $('#vq'); if (q) { q.value = x.canal; $('#fv').requestSubmit(); } }, 50); };
  o.scrollTop = 0;
  let rec = (lista || []).filter(y => y.vid !== x.vid).slice(0, 4);
  try {
    const d = await Red.post('api/relacionadas', {cancion: {}, vid: x.vid});
    const mix = (d.canciones || []).filter(r => r.url).map(r => ({vid: vidDe(r.url), titulo: r.titulo, canal: r.canal, duracion: r.duracion, miniatura: r.miniatura, url: r.url})).filter(y => y.vid && y.vid !== x.vid);
    rec = [...mix, ...rec.filter(y => !mix.some(m => m.vid === y.vid))];
  } catch (e) {}
  if (rec.length < 8 && o.isConnected) {  // videos que no son música: no hay "mix", se buscan parecidos por título y canal
    try {
      const d = await Red.pedir('api/videos?q=' + encodeURIComponent(x.titulo.replace(/[|#].*$/, '').slice(0, 80)));
      const mas = [...(d.canal?.videos || []), ...(d.videos || [])].filter(y => y.vid !== x.vid && !rec.some(r => r.vid === y.vid));
      rec = rec.concat(mas.slice(0, 16));
    } catch (e) {}
  }
  if (!o.isConnected) return;
  const box = o.querySelector('[data-rec]');
  box.innerHTML = rec.length ? rec.map((y, i) => tarjetaVideo(y, i, 'r')).join('') : '<p class="small">No encontré recomendados.</p>';
  box.querySelectorAll('.vcard').forEach(b => b.onclick = () => abrirVideo(rec[+b.dataset.i], rec));
}

/* ---------------- si algo falla al abrir, se muestra (en vez de una pantalla negra) y se puede reparar ---------------- */
let errorMostrado = false;
function mostrarFalla(msg) {
  if (errorMostrado) return; errorMostrado = true;
  const d = document.createElement('div'); d.className = 'falla';
  d.innerHTML = `<div><h2>Yureval tuvo un problema al abrir</h2><p>Tu música está a salvo. Prueba <b>Reparar</b>: vuelve a bajar la app sin borrar tus canciones.</p>` +
    `<p class="small">Detalle: ${esc(String(msg || '').slice(0, 300))}</p><div class="row-actions"><button class="btn pri" id="f-rep">Reparar</button><button class="btn" id="f-rec">Recargar</button><button class="btn" id="f-x">Cerrar aviso</button></div></div>`;
  document.body.append(d);
  d.querySelector('#f-rec').onclick = () => location.reload();
  d.querySelector('#f-x').onclick = () => d.remove();
  d.querySelector('#f-rep').onclick = async () => {
    try { for (const r of await navigator.serviceWorker?.getRegistrations?.() || []) await r.unregister(); } catch (e) {}
    try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    try { localStorage.removeItem('y-player'); } catch (e) {}
    location.reload();
  };
}
addEventListener('error', e => { if (!S || $('#view')?.textContent.includes('Cargando tu música')) mostrarFalla(e.message + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')); });
addEventListener('unhandledrejection', e => { if (!S || $('#view')?.textContent.includes('Cargando tu música')) mostrarFalla(e.reason?.message || e.reason); });
setTimeout(() => { if ($('#view')?.textContent.includes('Cargando tu música')) mostrarFalla('La app tardó demasiado en abrir.'); }, 20000);

/* ---------------- arranque ---------------- */
(async () => {
  try {
    const r = await fetch('api/info', {cache: 'no-store'});
    const d = r.ok ? await r.json() : null;
    if (d && d.app === 'Yureval') { S = Servidor; E.info = d; }
  } catch (e) {}
  if (!S && ['localhost', '127.0.0.1'].includes(location.hostname)) {
    $('#view').innerHTML = '<div class="empty"><strong>Yureval no está abierto en esta computadora</strong>Ábrelo con el acceso directo <b>Yureval</b> del Escritorio y esta ventana se conectará sola.</div>';
    for (let i = 0; i < 600 && !S; i++) {
      await sleep(2000);
      try { const r = await fetch('api/info', {cache: 'no-store'}); const d = r.ok ? await r.json() : null; if (d && d.app === 'Yureval') { S = Servidor; E.info = d; } } catch (e) {}
    }
    if (!S) return;
  }
  if (!S) S = Local;
  document.body.dataset.modo = S.modo;
  let repetidas = 0;
  if (S === Local) { try { repetidas = (await Local.limpiarDuplicados()).length; } catch (e) {} }
  else repetidas = (E.info && E.info.duplicados || []).length;
  try { await cargar(); } catch (e) { $('#view').innerHTML = '<div class="empty"><strong>No pude abrir tu biblioteca</strong>' + esc(e.message) + '</div>'; return; }
  if (S.modo === 'celular' && localStorage.getItem('y-codigo')) {
    Red.estado = 'buscando';
    Reconexion.iniciar();
    conectarLaptop(localStorage.getItem('y-codigo'), true).then(ok => { if (ok && E.canciones.some(c => !c.portada) || ['buscar', 'importar'].includes((location.hash.slice(1) || 'inicio').split('/')[0])) { render(); if (P.actual()) P.pintarInfo(); } }).catch(() => {});
  }
  try { await render(); } catch (e) { $('#view').innerHTML = '<div class="empty"><strong>No pude mostrar esta pantalla</strong>' + esc(e.message) + '</div>'; location.hash = ''; }
  try { P.restaurar(); } catch (e) {}
  vigilar();
  if (repetidas) toast(repetidas === 1 ? 'Eliminé 1 copia repetida de una canción' : `Eliminé ${repetidas} copias repetidas de canciones`);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
window.__yureval = {P, E, C, Red, Local, DJ};  // para diagnóstico desde la consola
}
