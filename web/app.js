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
  portada: c => c.portada ? 'api/portada/' + c.id + '?v=' + c.agregada + (c.v || '') : null,
  editar(id, d) { return this.post('api/cancion/' + id, d); },
  eliminar(id) { return this.pedir('api/cancion/' + id, {method: 'DELETE'}); },
  async playlists() { return (await this.pedir('api/playlists')).playlists; },
  guardarPlaylist(p) { return this.post('api/playlists' + (p.id ? '/' + p.id : ''), p); },
  borrarPlaylist(id) { return this.pedir('api/playlists/' + id, {method: 'DELETE'}); },
  porGenero() { return this.post('api/playlists/por-genero'); },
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
      r.onsuccess = () => { this.db = r.result; ok(this.db); };
      r.onerror = () => no(r.error);
    });
  },
  async tx(store, modo, f) {
    const d = await this.abrir();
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
  audio(c) { return this.blobUrl('audio', c.id); },
  portada(c) { return c.portada ? this.blobUrl('portadas', c.id) : null; },
  blobUrl(store, id) {
    const k = store + id;
    if (this.urls.has(k)) return this.urls.get(k);
    const p = this.tx(store, 'readonly', s => s.get(id)).then(b => b ? URL.createObjectURL(b) : null);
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
    for (const p of await this.playlists()) if (p.canciones.includes(id)) { p.canciones = p.canciones.filter(x => x !== id); await this.guardarPlaylist(p); }
  },
  playlists() { return this.todos('playlists').then(p => p.sort((a, b) => a.creada - b.creada)); },
  async guardarPlaylist(p) {
    const viejo = p.id ? await this.tx('playlists', 'readonly', s => s.get(p.id)) : null;
    const n = Object.assign({id: Math.random().toString(16).slice(2, 14).padEnd(12, '0'), nombre: 'Nueva playlist', canciones: [], generos: [], creada: Date.now()}, viejo || {}, p);
    await this.tx('playlists', 'readwrite', s => s.put(n, n.id));
    return n;
  },
  borrarPlaylist(id) { return this.tx('playlists', 'readwrite', s => s.delete(id)); },
  async porGenero() {
    const {generos} = await this.canciones(); const pls = await this.playlists();
    const hay = new Set(pls.map(p => (p.generos || []).join('|')));
    for (const g of generos) if (g !== SIN && !hay.has(g)) await this.guardarPlaylist({nombre: g, generos: [g]});
  },
  async agregar(meta, audio, portada) {
    const id = meta.id || ('c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    const c = {id, titulo: meta.titulo || 'Sin título', artista: meta.artista || '', album: meta.album || '', genero: meta.genero || SIN,
      duracion: meta.duracion || 0, agregada: meta.agregada || Date.now(), portada: !!portada};
    await this.tx('audio', 'readwrite', s => s.put(audio, id));
    if (portada) await this.tx('portadas', 'readwrite', s => s.put(portada, id));
    await this.tx('canciones', 'readwrite', s => s.put(c, id));
    return c;
  },
  async subir(blob, nombre) { const m = await leerID3(blob, nombre); return (await this.agregar(m, blob, m.imagen)).id; },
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
const E = {canciones: [], porId: new Map(), generos: [], playlists: [], info: {}, version: -1, buscando: 0};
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
  const letra = esc((c?.titulo || c?.nombre || '♪').trim().charAt(0).toUpperCase() || '♪');
  const fondo = grad(c?.album || c?.artista || c?.titulo || c?.nombre || 'x');
  return `<div class="cov ${clase}" style="background:${fondo}" data-cov="${c && c.portada ? esc(c.id) : ''}"><b>${letra}</b></div>`;
}
function llenarPortadas(raiz = document) {
  raiz.querySelectorAll('[data-cov]:not([data-cov=""]):not([data-ok])').forEach(async el => {
    el.dataset.ok = '1';
    const c = E.porId.get(el.dataset.cov); if (!c) return;
    const u = await S.portada(c); if (!u) return;
    const img = new Image(); img.alt = ''; img.decoding = 'async'; img.loading = 'lazy';
    img.onload = () => { el.replaceChildren(img); }; img.src = u;
  });
}
function mosaico(ids, nombre, clase = '') {
  const con = ids.map(i => E.porId.get(i)).filter(c => c && c.portada).slice(0, 4);
  if (con.length < 4) return portadaHTML(con[0] ? con[0] : {titulo: nombre, nombre}, clase).replace('data-cov=""', con[0] ? 'data-cov="' + esc(con[0].id) + '"' : 'data-cov=""');
  return `<div class="cov ${clase}" style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr">` +
    con.map(c => `<div style="overflow:hidden" data-cov="${esc(c.id)}"></div>`).join('') + '</div>';
}

/* ---------------- navegación ---------------- */
function rutas() {
  const r = [['inicio', 'Inicio', I.home]];
  if (S.modo === 'laptop') r.push(['buscar', 'Buscar', I.search]);
  r.push(['biblioteca', 'Tu biblioteca', I.lib], ['generos', 'Géneros', I.genre], ['playlists', 'Playlists', I.list]);
  r.push(S.modo === 'laptop' ? ['descargar', 'Descargar', I.down] : ['importar', 'Agregar música', I.down]);
  if (S.modo === 'laptop') r.push(['celular', 'Pasar al celular', I.phone]);
  return r;
}
function pintarNav() {
  const actual = (location.hash.slice(1) || 'inicio').split('/')[0];
  const base = actual === 'genero' ? 'generos' : actual === 'playlist' ? 'playlists' : actual;
  $('#nav').innerHTML = rutas().map(([k, t, ic]) => `<a href="#${k}" class="${k === base ? 'on' : ''}">${ic}<span>${t}</span></a>`).join('');
  const mov = rutas().filter(r => r[0] !== 'celular').slice(0, 5);
  $('#mnav').innerHTML = mov.map(([k, t, ic]) => `<a href="#${k}" class="${k === base ? 'on' : ''}">${ic}<span>${t.replace('Tu biblioteca', 'Biblioteca').replace('Agregar música', 'Agregar')}</span></a>`).join('');
}
function pintarLateral() {
  const actual = decodeURIComponent(location.hash.slice(1));
  $('#side-pls').innerHTML = E.playlists.map(p => `<a href="#playlist/${esc(p.id)}" class="${actual === 'playlist/' + p.id ? 'on' : ''}">${esc(p.nombre)}</a>`).join('') ||
    '<p class="small" style="padding:0 12px">Aún no tienes playlists.</p>';
  $('#side-foot').textContent = plural(E.canciones.length, 'canción', 'canciones') + (S.modo === 'celular' ? ' en este teléfono' : '');
  $('#status').textContent = E.buscando ? 'Buscando género y portada de ' + plural(E.buscando, 'canción', 'canciones') + '…' : '';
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
    playlist: vPlaylist, descargar: vDescargar, importar: vImportar, celular: vCelular}[v] || vInicio;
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
    ids.map((id, i) => { const c = E.porId.get(id); if (!c) return '';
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
  const c = E.porId.get(id); if (!c) return;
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

/* ---------------- vistas ---------------- */
function saludo() { const h = new Date().getHours(); return h < 6 ? 'Buenas noches' : h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; }
function vInicio(v) {
  const rec = E.canciones.slice(0, 12);
  const gens = E.generos.map(g => [g, E.canciones.filter(c => c.genero === g).length]);
  v.innerHTML = `<h1>${saludo()}</h1>` + (E.canciones.length ? '' : `<div class="empty"><strong>Tu biblioteca está vacía</strong>${S.modo === 'laptop' ? 'Busca una canción o pega enlaces de YouTube o Spotify en <a href="#descargar">Descargar</a>.' : 'Pasa tu música desde la laptop en <a href="#importar">Agregar música</a>.'}</div>`) +
    (E.playlists.length ? '<h2>Tus playlists</h2><div class="grid">' + E.playlists.slice(0, 12).map(tarjetaPlaylist).join('') + '</div>' : '') +
    (rec.length ? '<h2>Agregadas recientemente</h2><div class="grid">' + rec.map(c => `<a class="card" href="#" data-play="${esc(c.id)}">${portadaHTML(c)}<div><strong>${esc(c.titulo)}</strong><span>${esc(c.artista || 'Artista desconocido')}</span></div><span class="play-big hover-play" aria-hidden="true">${I.play}</span></a>`).join('') + '</div>' : '') +
    (gens.length ? '<h2>Tus géneros</h2><div class="tiles">' + gens.map(([g, n]) => tile(g, n)).join('') + '</div>' : '');
  v.querySelectorAll('[data-play]').forEach(a => a.onclick = e => { e.preventDefault(); P.tocar(E.canciones.map(c => c.id), E.canciones.findIndex(c => c.id === a.dataset.play)); });
}
const tile = (g, n) => `<a class="tile" href="#genero/${encodeURIComponent(g)}" style="background:${grad(g)}">${esc(g)}<small>${n} ${n === 1 ? 'canción' : 'canciones'}</small></a>`;
function tarjetaPlaylist(p) {
  const ids = cancionesDe(p);
  const desc = (p.generos || []).length ? 'Por género: ' + p.generos.join(', ') : plural(ids.length, 'canción', 'canciones');
  return `<a class="card" href="#playlist/${esc(p.id)}">${mosaico(ids, p.nombre)}<div><strong>${esc(p.nombre)}</strong><span>${esc(desc)}</span></div></a>`;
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
    `<div class="row-actions"><button class="btn pri" id="np">${I.plus} Nueva playlist</button><button class="btn" id="ng">Nueva por género…</button><button class="btn" id="pg">Una por cada género</button></div>` +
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
  v.innerHTML = `<div class="hero">${mosaico(todos, p.nombre)}<div class="meta"><small>Playlist${(p.generos || []).length ? ' por género' : ''}</small><h1>${esc(p.nombre)}</h1>` +
    `<p>${plural(todos.length, 'canción', 'canciones')} · ${tiempo(dur)}${(p.generos || []).length ? ' · Se llena sola con: ' + esc(p.generos.join(', ')) : ''}</p></div></div>` +
    `<div class="row-actions"><button class="play-big" id="pa" aria-label="Reproducir">${I.play}</button><button class="icon" id="ps" aria-label="Aleatorio" title="Aleatorio">${I.shuf}</button><button class="icon" id="pm" aria-label="Opciones de la playlist">${I.more}</button></div>` +
    listaHTML(ids, {vacio: 'Esta playlist está vacía', vacio2: ' Agrega canciones desde el menú ⋯ de cada una.'});
  v.querySelector('#pa').onclick = () => P.tocar(ids, 0);
  v.querySelector('#ps').onclick = () => P.tocar(ids, 0, true);
  v.querySelector('#pm').onclick = e => { e.stopPropagation(); menu(e.currentTarget, [
    {t: 'Editar nombre y géneros…', f: () => nuevaPlaylist(true, p)},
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
function vBuscar(v) {
  v.innerHTML = '<h1>Buscar</h1><p class="lead">Escribe una canción o un artista y descárgala con un toque. Queda en tu biblioteca con su portada y su género.</p>' +
    '<form id="fb" class="row-actions" style="flex-wrap:nowrap"><input class="input" id="bq" type="search" style="flex:1;border-radius:999px;padding:0 18px" placeholder="¿Qué quieres escuchar?" autocomplete="off"><button class="btn pri" type="submit">Buscar</button></form>' +
    '<div class="tabs-s" id="bt" hidden><button type="button" data-t="c" class="on">Canciones</button><button type="button" data-t="v">Videos de YouTube</button></div><div id="br"></div>';
  const q = v.querySelector('#bq'), br = v.querySelector('#br'), bt = v.querySelector('#bt');
  let pest = 'c';
  const pintar = () => {
    const d = ultimaBusqueda.d; if (!d) return;
    bt.hidden = false; bt.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === pest));
    const arr = pest === 'c' ? d.canciones : d.videos;
    if (!arr.length) { br.innerHTML = `<div class="empty"><strong>Sin resultados</strong>${esc((d.errores || []).join(' · ') || 'Prueba con otras palabras.')}</div>`; return; }
    br.innerHTML = arr.map((r, i) => {
      const clave = pest + ':' + (r.url || (r.artistas || []).join(',') + '|' + r.titulo);
      const tengo = pest === 'c' && E.canciones.find(c => norm(c.titulo) === norm(r.titulo) && norm(c.artista).includes(norm((r.artistas || [])[0] || '')));
      const img = r.portada || r.miniatura;
      const sub = pest === 'c' ? [(r.artistas || []).join(', '), r.album, r.anio].filter(Boolean).join(' · ') : [r.canal, r.duracion ? tiempo(r.duracion) : ''].filter(Boolean).join(' · ');
      return `<div class="res" data-i="${i}" data-k="${esc(clave)}"><div class="cov ${pest === 'v' ? 'vid' : ''}" style="background:${grad(r.titulo)}">${img && /^https:\/\//.test(img) ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<b>♪</b>'}</div>` +
        `<div><strong>${esc(r.titulo)}</strong><span>${esc(sub)}${pest === 'c' && r.genero ? ' · ' + esc(r.genero) : ''}</span></div>` +
        `<div class="act"><span class="est">${tengo ? '<span class="okc">Ya la tienes</span>' : ''}</span><button class="btn sm ${tengo ? '' : 'pri'}" data-dl>${I.down}<span>Descargar</span></button></div></div>`;
    }).join('');
    br.querySelectorAll('.res').forEach(row => { const st = enCurso.get(row.dataset.k); if (st) estadoFila(row, st); });
    br.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => {
      const row = b.closest('.res'); const r = arr[+row.dataset.i];
      descargarUno(pest === 'c' ? {cancion: r} : {url: r.url}, row.dataset.k, row);
    });
  };
  bt.onclick = e => { const b = e.target.closest('button'); if (b) { pest = b.dataset.t; pintar(); } };
  v.querySelector('#fb').onsubmit = async e => {
    e.preventDefault(); const t = q.value.trim(); if (!t) return;
    br.innerHTML = '<p class="small">Buscando…</p>';
    try { ultimaBusqueda = {q: t, d: await Servidor.pedir('api/buscar?q=' + encodeURIComponent(t))}; pest = ultimaBusqueda.d.canciones.length ? 'c' : 'v'; pintar(); }
    catch (x) { br.innerHTML = `<div class="empty"><strong>No pude buscar</strong>${esc(x.message)}. Revisa tu conexión a internet.</div>`; }
  };
  q.value = ultimaBusqueda.q; if (ultimaBusqueda.d) pintar(); else q.focus();
}
function estadoFila(row, st) {
  const e = row.querySelector('.est'), b = row.querySelector('[data-dl]');
  if (!e || !b) return;
  e.className = 'est' + (st.estado === 'error' ? ' err' : st.estado === 'listo' ? ' okc' : '');
  e.textContent = st.estado === 'listo' ? 'En tu biblioteca' : st.estado === 'error' ? st.error : st.texto;
  b.disabled = st.estado !== 'error' && st.estado !== 'listo';
  if (st.estado === 'listo') { b.classList.remove('pri'); b.querySelector('span').textContent = 'Escuchar'; b.disabled = false; b.onclick = () => { const id = st.id; if (E.porId.has(id)) P.tocar([id], 0); }; }
}
async function descargarUno(cuerpo, clave, row) {
  const st = {estado: 'trabajando', texto: 'Preparando…'}; enCurso.set(clave, st); estadoFila(row, st);
  try {
    const lote = await Servidor.post('api/descargar', Object.assign({kbps: localStorage.getItem('y-kbps') || '320'}, cuerpo));
    seguirLote(lote.id, l => {
      const it = l.items[0] || {}; const est = {'buscando la canción': 'Buscando…', 'descargando': 'Descargando… ' + Math.round((it.progreso || 0) * 100) + '%', 'convirtiendo a MP3': 'Convirtiendo…', 'en cola': 'En espera…'};
      Object.assign(st, {estado: it.estado === 'listo' ? 'listo' : it.estado === 'error' ? 'error' : 'trabajando', texto: est[it.estado] || '…', error: it.error, id: it.id});
      const fila = document.querySelector(`.res[data-k="${CSS.escape(clave)}"]`); if (fila) estadoFila(fila, st);
      if (it.estado === 'listo') toast('Descargada: ' + (it.titulo || 'canción'));
    });
  } catch (e) { Object.assign(st, {estado: 'error', error: e.message}); estadoFila(row, st); }
}
const seguidos = new Set();
function seguirLote(id, cb) {
  if (seguidos.has(id)) return; seguidos.add(id);
  let listos = -1;
  const paso = async () => {
    try {
      const l = await Servidor.pedir('api/lote/' + id);
      cb(l);
      const n = l.items.filter(i => i.estado === 'listo').length;
      if (n !== listos) { listos = n; await cargar(); if (!['buscar', 'descargar'].includes((location.hash.slice(1) || 'inicio').split('/')[0])) render(); }
      if (l.estado === 'terminado') { seguidos.delete(id); await cargar(); vigilar(); return; }
    } catch (e) {}
    setTimeout(paso, 1000);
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
const estados = {'en cola': 'En espera', 'leyendo la playlist': 'Leyendo la playlist…', 'buscando la canción': 'Buscando la canción…', 'descargando': 'Descargando…', 'convirtiendo a MP3': 'Convirtiendo a MP3…', 'listo': 'En tu biblioteca', 'error': 'Error'};
function pintarLotes() {
  const box = $('#lotes'); if (!box) return;
  box.innerHTML = lotes.map(l => {
    const listos = l.items.filter(i => i.estado === 'listo').length;
    const pls = (l.listas || []).filter(x => x.playlist).map(x => `<a class="btn sm" href="#playlist/${esc(x.playlist)}">Abrir playlist “${esc(x.nombre)}”</a>`).join(' ');
    return `<div style="margin-top:18px"><p style="margin:0 0 6px;font-weight:700">${l.estado === 'terminado' ? esc(l.resumen || '') : listos + ' de ' + l.items.length + ' listos'} ${pls}</p><ul class="list">` +
      l.items.map(it => `<li><div class="l1"><span>${esc(it.titulo || it.url)}</span><span class="small ${it.estado === 'error' ? 'err' : it.estado === 'listo' ? 'okc' : ''}">${esc(it.estado === 'error' ? it.error : estados[it.estado] || it.estado)}</span></div>` +
        (it.estado !== 'listo' && it.estado !== 'error' ? `<div class="bar-p"><b style="width:${(it.progreso * 100).toFixed(1)}%"></b></div>` : '') + '</li>').join('') + '</ul></div>';
  }).join('');
}
function vImportar(v) {
  v.innerHTML = '<h1>Agregar música</h1><p class="lead">La música se guarda dentro de este teléfono y suena sin conexión.</p>' +
    '<div class="steps"><div class="box"><span class="num">1</span><h3>En la laptop</h3><p>Abre Yureval y entra a <b>Pasar al celular</b>. Escanea el código con este teléfono (misma red Wi-Fi) y descarga el ZIP de tu biblioteca o de una playlist.</p></div>' +
    '<div class="box"><span class="num">2</span><h3>Aquí</h3><p>Elige ese ZIP (o archivos MP3 sueltos). Se agregan con su portada, género y playlists.</p><button class="btn pri" id="imp">Elegir ZIP o MP3</button><div id="iprog" class="small" style="margin-top:12px"></div></div></div>' +
    '<div class="box"><h3>Convertir un video de este teléfono</h3>' + conversorHTML() + '</div>' + espacioHTML();
  v.querySelector('#imp').onclick = () => { const f = $('#file'); f.accept = '.zip,.mp3,audio/mpeg,application/zip'; f.onchange = () => importar([...f.files]); f.click(); };
  activarConversor(v); medirEspacio();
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
          await Local.guardarPlaylist({id: p.id, nombre: p.nombre, generos: p.generos || [], canciones, creada: p.creada || Date.now()});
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
  v.innerHTML = '<h1>Pasar al celular</h1><p class="lead">Instala Yureval en tu teléfono y pásale tu música por Wi-Fi. Después suena sin internet.</p><div class="steps">' +
    `<div class="box"><span class="num">1</span><h3>Instala la app en el celular</h3><p>Escanea este código con la cámara. En Android toca <b>Instalar app</b> o <b>Agregar a pantalla principal</b>; en iPhone, en Safari, toca <b>Compartir → Agregar a inicio</b>.</p><div class="qr">${qrSVG(info.app_celular || '')}</div><p class="small" style="margin-top:8px"><a href="${esc(info.app_celular)}" target="_blank" rel="noopener">${esc(info.app_celular)}</a></p></div>` +
    (info.red ? `<div class="box"><span class="num">2</span><h3>Baja tu música al teléfono</h3><p>Con el celular en el mismo Wi-Fi que esta laptop, escanea este código y descarga el ZIP de tu biblioteca o de una playlist.</p><div class="qr">${qrSVG(info.red)}</div><p class="small" style="margin-top:8px">Si Windows pregunta si permite que Python use la red, elige <b>Redes privadas</b> y <b>Permitir</b>. Este código es privado: incluye una clave para que nadie más en tu red pueda bajar tu música.</p></div>` :
      '<div class="box"><span class="num">2</span><h3>Baja tu música al teléfono</h3><p>No encontré la red Wi-Fi de esta laptop. Conéctala a tu Wi-Fi y vuelve a abrir esta pantalla.</p></div>') +
    '<div class="box"><span class="num">3</span><h3>Agrégala en la app</h3><p>En Yureval del celular entra a <b>Agregar música</b> y elige el ZIP que descargaste. Se agregan las canciones con su portada, género y playlists.</p></div></div>' +
    '<h2>O descarga el ZIP aquí</h2><div class="row-actions"><a class="btn" href="api/exportar">Toda la biblioteca</a>' + E.playlists.map(p => `<a class="btn" href="api/exportar/${esc(p.id)}">${esc(p.nombre)}</a>`).join('') + '</div>';
}

/* ---------------- conversor de videos a MP3 ---------------- */
function conversorHTML() {
  return '<div id="drop" role="button" tabindex="0"><strong>Arrastra videos aquí</strong><span class="small">o toca para elegirlos</span></div>' +
    '<div class="opts"><label class="field">Calidad<select id="ckbps"><option value="320">320 kbps (máxima)</option><option value="256">256 kbps</option><option value="192">192 kbps</option><option value="128">128 kbps</option></select></label></div><ul class="list" id="clist"></ul>';
}
function activarConversor(v) {
  const drop = v.querySelector('#drop');
  const elegir = () => { const f = $('#file'); f.accept = 'video/*,audio/*,.mkv,.mov,.m4a,.webm'; f.onchange = () => convertir([...f.files]); f.click(); };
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
  cola: [], orden: [], pos: -1, aleatorio: false, repetir: 'no',
  actual() { return E.porId.get(this.cola[this.orden[this.pos]]); },
  tocar(ids, i = 0, aleatorio = false) {
    ids = ids.filter(id => E.porId.has(id)); if (!ids.length) return;
    this.cola = ids.slice(); this.aleatorio = !!aleatorio;
    this.orden = ids.map((_, k) => k);
    if (this.aleatorio) mezclar(this.orden);
    this.pos = this.aleatorio ? 0 : Math.max(0, Math.min(i, ids.length - 1));
    this.cargar(true); this.pintarBotones();
  },
  async cargar(play) {
    const c = this.actual(); if (!c) return;
    const u = await S.audio(c);
    if (!u) { toast('No encuentro el audio de esta canción'); return; }
    A.src = u; A.currentTime = 0;
    if (play) A.play().catch(() => {});
    this.pintarInfo(); marcarSonando(); this.guardar();
  },
  siguiente(auto) {
    if (!this.cola.length) return;
    if (auto && this.repetir === 'una') { A.currentTime = 0; A.play().catch(() => {}); return; }
    if (this.pos + 1 < this.orden.length) this.pos++;
    else if (this.repetir === 'todas' || !auto) { this.pos = 0; if (this.aleatorio) mezclar(this.orden); }
    else { A.pause(); A.currentTime = 0; return; }
    this.cargar(true);
  },
  anterior() {
    if (A.currentTime > 3 || this.pos <= 0) { A.currentTime = 0; return; }
    this.pos--; this.cargar(true);
  },
  despues(id) { if (!this.cola.length) return this.tocar([id]); this.cola.push(id); this.orden.splice(this.pos + 1, 0, this.cola.length - 1); },
  alFinal(id) { if (!this.cola.length) return this.tocar([id]); this.cola.push(id); this.orden.push(this.cola.length - 1); },
  alternar() { if (!A.src) { const ids = E.canciones.map(c => c.id); if (ids.length) this.tocar(ids, 0); return; } A.paused ? A.play().catch(() => {}) : A.pause(); },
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
    const pl = A.paused ? I.play : I.pause;
    $('#b-play').innerHTML = pl; $('#b-play').setAttribute('aria-label', A.paused ? 'Reproducir' : 'Pausar');
    document.querySelectorAll('[data-full-pp]').forEach(b => { b.innerHTML = pl; });
    document.querySelectorAll('[data-full-shuf]').forEach(b => b.classList.toggle('on', this.aleatorio));
    document.querySelectorAll('[data-full-rep]').forEach(b => { b.classList.toggle('on', this.repetir !== 'no'); b.innerHTML = this.repetir === 'una' ? I.rep1 : I.rep; });
  },
  async pintarInfo() {
    const c = this.actual(); if (!c) return;
    $('#np-t').textContent = c.titulo; $('#np-a').textContent = c.artista || 'Artista desconocido';
    $('#np-cov').outerHTML = portadaHTML(c).replace('class="cov ', 'id="np-cov" class="cov ');
    llenarPortadas($('#np'));
    document.title = c.titulo + ' · Yureval';
    if ('mediaSession' in navigator) {
      const art = await S.portada(c);
      try {
        navigator.mediaSession.metadata = new MediaMetadata({title: c.titulo, artist: c.artista || '', album: c.album || 'Yureval',
          artwork: art ? [{src: new URL(art, location.href).href, sizes: '600x600'}] : [{src: new URL('icons/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png'}]});
      } catch (e) {}
    }
    if ($('.full')) pintarFull();
  },
  guardar() {
    try { localStorage.setItem('y-player', JSON.stringify({cola: this.cola.slice(0, 2000), orden: this.orden.slice(0, 2000), pos: this.pos, aleatorio: this.aleatorio, repetir: this.repetir, t: A.currentTime || 0})); } catch (e) {}
  },
  async restaurar() {
    try {
      const d = JSON.parse(localStorage.getItem('y-player') || 'null'); if (!d || !d.cola?.length) return;
      this.cola = d.cola; this.orden = d.orden; this.pos = d.pos; this.aleatorio = !!d.aleatorio; this.repetir = d.repetir || 'no';
      if (!this.actual()) { this.cola = []; this.orden = []; this.pos = -1; return; }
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
A.addEventListener('play', () => P.pintarBotones());
A.addEventListener('pause', () => { P.pintarBotones(); P.guardar(); });
A.addEventListener('error', () => { if (A.src && P.cola.length > 1) { toast('No se pudo reproducir; paso a la siguiente'); setTimeout(() => P.siguiente(true), 800); } });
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
  const sig = P.orden.slice(P.pos + 1, P.pos + 21).map(k => P.cola[k]).filter(id => E.porId.has(id));
  f.innerHTML = `<div class="bar"><button class="icon" data-x aria-label="Cerrar">${I.chev}</button><span class="small">Sonando ahora</span><button class="icon" data-m aria-label="Opciones">${I.more}</button></div>` +
    portadaHTML(c) + `<div class="info"><div><strong>${esc(c.titulo)}</strong><span>${esc(c.artista || 'Artista desconocido')}</span></div><span class="chip" style="background:${color(c.genero)}">${esc(c.genero)}</span></div>` +
    `<div class="seek"><span data-full-cur>0:00</span><input type="range" min="0" max="1000" value="0" data-full-seek aria-label="Posición"><span data-full-dur>0:00</span></div>` +
    `<div class="btns"><button class="icon" data-full-shuf aria-label="Aleatorio">${I.shuf}</button><button class="icon" data-p aria-label="Anterior">${I.prev}</button><button class="pp" data-full-pp aria-label="Reproducir o pausar"></button><button class="icon" data-n aria-label="Siguiente">${I.next}</button><button class="icon" data-full-rep aria-label="Repetir"></button></div>` +
    (sig.length ? '<div class="queue"><h3>A continuación</h3>' + listaHTML(sig) + '</div>' : '');
  f.querySelector('[data-x]').onclick = () => f.remove();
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
  try { await cargar(); } catch (e) { $('#view').innerHTML = '<div class="empty"><strong>No pude abrir tu biblioteca</strong>' + esc(e.message) + '</div>'; return; }
  await render();
  P.restaurar();
  vigilar();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
}
