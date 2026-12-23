"""Biblioteca de música de Yureval: canciones, etiquetas, géneros, portadas y playlists."""
import hashlib
import json
import os
import re
import tempfile
import threading
import time
import unicodedata
import urllib.request
import uuid
import zipfile
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import urlencode

try:
    from mutagen.id3 import APIC, ID3, ID3NoHeaderError, TALB, TCON, TIT2, TPE1
    from mutagen.mp3 import MP3
except ImportError:  # pragma: no cover
    MP3 = None

SIN_GENERO = "Sin género"
# Categorías de YouTube que yt-dlp guarda como "género": no son géneros musicales.
CATEGORIAS_YT = {"music", "entertainment", "people & blogs", "film & animation", "gaming", "comedy", "education",
                 "howto & style", "news & politics", "nonprofits & activism", "science & technology", "sports",
                 "travel & events", "autos & vehicles", "pets & animals", "shows", "trailers", "movies"}
EXTENSIONES = {".mp3"}
AGENTE = {"User-Agent": "Yureval/1.0 (biblioteca personal de musica)"}


def _id(rel):
    return hashlib.sha1(rel.replace("\\", "/").lower().encode("utf-8")).hexdigest()[:16]


def _limpiar_titulo(t):
    t = re.sub(r"[\(\[][^\)\]]*(official|oficial|video|lyric|letra|audio|visuali[sz]er|hd|4k|mv)[^\)\]]*[\)\]]", "", t, flags=re.I)
    t = re.sub(r"\s*\|.*$", "", t)
    return re.sub(r"\s{2,}", " ", t).strip(" -–—")


def _norm(t):
    t = re.sub(r"['’`´]", "", t or "")
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


def _titulo_base(t):
    t = _limpiar_titulo(t or "")
    t = re.sub(r"\(.*?\)|\[.*?\]", "", t)
    t = re.sub(r"\s+(feat|ft)\.?\s.*$", "", t, flags=re.I)
    return _norm(t)


def _artistas_de(texto):
    texto = re.sub(r"\s*-\s*topic$|vevo$", "", texto or "", flags=re.I)
    return {_norm(x) for x in re.split(r"\s*(?:,|&|;|\by\b|\band\b|\bfeat\.?|\bft\.?|\bx\b)\s*", texto) if _norm(x)}


VARIANTES = r"\b(remix|rmx|mix|live|en vivo|vivo|acoustic|acustic[oa]|version|edit|sped|slowed|reverb|instrumental|karaoke|cover|demo|remaster\w*|extended|radio|unplugged|mashup|bootleg)\b"


def _parecido(a, b):
    a, b = _norm(a), _norm(b)
    if not a or not b:
        return 0.0
    if a in b or b in a:
        return 1.0
    return SequenceMatcher(None, a, b).ratio()


# ---------- portadas reales: la del disco, o una foto del artista (nunca la imagen de un video) ----------
ALBUM_MALO = re.compile(r"soundtrack|banda sonora|\bb\.?s\.?o\b|\bost\b|motion picture|music from|from the (?:movie|film|series|motion)"
                        r"|original (?:score|cast)|pel[ií]cula|the movie|karaoke|tribute|tributo|made famous|in the style|lullab|de cuna"
                        r"|workout|fitness|various artists|varios artistas|compilation|recopilatorio|now that'?s", re.I)


def _json_url(url):
    req = urllib.request.Request(url, headers=AGENTE)
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode("utf-8"))


def _bajar_img(url):
    req = urllib.request.Request(url, headers=AGENTE)
    with urllib.request.urlopen(req, timeout=20) as r:
        img = r.read()
    if img[:3] == b"\xff\xd8\xff":
        return img, "image/jpeg"
    if img[:8] == b"\x89PNG\r\n\x1a\n":
        return img, "image/png"
    return None, None


def tam_imagen(datos):
    """(ancho, alto) de un JPEG o PNG, sin abrirlo con nada externo."""
    try:
        if datos[:8] == b"\x89PNG\r\n\x1a\n":
            return int.from_bytes(datos[16:20], "big"), int.from_bytes(datos[20:24], "big")
        if datos[:2] == b"\xff\xd8":
            i = 2
            while i + 9 < len(datos):
                if datos[i] != 0xFF:
                    i += 1
                    continue
                marca = datos[i + 1]
                if marca in (0xD8, 0x01) or 0xD0 <= marca <= 0xD7:
                    i += 2
                    continue
                largo = int.from_bytes(datos[i + 2:i + 4], "big")
                if marca in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                    return int.from_bytes(datos[i + 7:i + 9], "big"), int.from_bytes(datos[i + 5:i + 7], "big")
                i += 2 + largo
    except Exception:
        pass
    return 0, 0


def portada_generica(datos, album=""):
    """True si la portada guardada no es la de un disco: una imagen sacada de un video de YouTube
    (rectangular, o recortada por ffmpeg) o la de una película / banda sonora."""
    if not datos:
        return True
    if b"Lavc" in datos[:600] or b"Lavf" in datos[:600]:
        return True
    an, al = tam_imagen(datos)
    if an and al and max(an, al) / max(1, min(an, al)) > 1.12:
        return True
    return bool(album and ALBUM_MALO.search(album))


def _ok_artista(a, b):
    a, b = _artistas_de(a), _artistas_de(b)
    if not a or not b:
        return False
    return bool(a & b) or max(SequenceMatcher(None, x, y).ratio() for x in a for y in b) >= 0.85


def _ok_titulo(a, b):
    a, b = _titulo_base(a), _titulo_base(b)
    return bool(a and b) and (a == b or SequenceMatcher(None, a, b).ratio() >= 0.82 or (len(a) > 4 and len(b) > 4 and (a in b or b in a)))


def buscar_portada(titulo, artista, con_artista=True):
    """La portada del disco donde viene la canción (Deezer, luego Apple Music, las mismas que usa Spotify);
    si no hay, una foto del artista. Devuelve (imagen, mime, "disco"|"artista") o (None, None, None)."""
    artista = re.sub(r"\s*-\s*topic$|vevo$|\s*official$", "", artista or "", flags=re.I).strip()
    titulo = _limpiar_titulo(titulo or "")
    if not titulo:
        return None, None, None
    principal = next(iter(sorted(_artistas_de(artista), key=len, reverse=True)), "") if artista else ""
    consultas = []
    if artista:
        consultas.append("https://api.deezer.com/search?" + urlencode({"q": f'artist:"{artista.split(",")[0]}" track:"{_titulo_base(titulo) or titulo}"', "limit": 15}))
        consultas.append("https://api.deezer.com/search?" + urlencode({"q": f"{artista} {titulo}", "limit": 15}))
    for url in consultas:
        try:
            datos = _json_url(url).get("data") or []
        except Exception:
            continue
        buenos = [t for t in datos if _ok_titulo(t.get("title") or "", titulo)
                  and _ok_artista((t.get("artist") or {}).get("name") or "", artista)
                  and not ALBUM_MALO.search((t.get("album") or {}).get("title") or "")]
        for t in buenos:
            alb = t.get("album") or {}
            u = alb.get("cover_xl") or alb.get("cover_big")
            if u and re.search(r"/cover/[0-9a-f]{32}/", u):
                try:
                    img, mime = _bajar_img(u)
                    if img:
                        return img, mime, "disco"
                except Exception:
                    pass
    if artista:
        try:
            res = _json_url("https://itunes.apple.com/search?" + urlencode(
                {"term": f"{artista} {titulo}", "entity": "song", "limit": 15, "country": "MX"})).get("results") or []
        except Exception:
            res = []
        for r in res:
            if (_ok_titulo(r.get("trackName") or "", titulo) and _ok_artista(r.get("artistName") or "", artista)
                    and not ALBUM_MALO.search(r.get("collectionName") or "")
                    and not ALBUM_MALO.search(r.get("collectionArtistName") or "") and r.get("artworkUrl100")):
                try:
                    img, mime = _bajar_img(r["artworkUrl100"].replace("100x100bb", "1000x1000bb"))
                    if img:
                        return img, mime, "disco"
                except Exception:
                    pass
    if artista and con_artista:
        for nombre in dict.fromkeys([artista.split(",")[0].strip(), principal]):
            if not nombre:
                continue
            try:
                arts = _json_url("https://api.deezer.com/search/artist?" + urlencode({"q": nombre, "limit": 5})).get("data") or []
            except Exception:
                continue
            for a in arts:
                u = a.get("picture_xl") or a.get("picture_big") or ""
                if _ok_artista(a.get("name") or "", nombre) and re.search(r"/artist/[0-9a-f]{32}/", u) and (a.get("nb_fan") or 0) > 50:
                    try:
                        img, mime = _bajar_img(u)
                        if img:
                            return img, mime, "artista"
                    except Exception:
                        pass
    return None, None, None


class Biblioteca:
    def __init__(self, carpeta):
        self.carpeta = Path(carpeta)
        self.carpeta.mkdir(parents=True, exist_ok=True)
        self.archivo_db = self.carpeta / "yureval-biblioteca.json"
        self.archivo_pl = self.carpeta / "yureval-playlists.json"
        self.candado = threading.RLock()
        self.db = self._leer(self.archivo_db, {})        # id -> {agregada, buscado}
        self.playlists = self._leer(self.archivo_pl, [])
        self.canciones = {}                               # id -> datos
        self.cache = {}                                   # ruta -> (mtime, size, datos)
        self.cola = []
        self.evento = threading.Event()
        self.version = 0
        threading.Thread(target=self._trabajador, daemon=True).start()
        threading.Thread(target=self._trabajador_portadas, daemon=True).start()

    # ---------- persistencia ----------
    @staticmethod
    def _leer(ruta, defecto):
        try:
            with open(ruta, encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return defecto

    @staticmethod
    def _guardar(ruta, datos):
        tmp = str(ruta) + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=1)
        os.replace(tmp, ruta)

    # ---------- lectura de etiquetas ----------
    def _leer_etiquetas(self, ruta):
        titulo = artista = album = genero = ""
        duracion = 0.0
        portada = False
        try:
            mp3 = MP3(ruta)
            duracion = float(mp3.info.length or 0)
            tags = mp3.tags
            if tags:
                def txt(k):
                    fr = tags.get(k)
                    return str(fr.text[0]).strip() if fr and fr.text else ""
                titulo, artista, album, genero = txt("TIT2"), txt("TPE1"), txt("TALB"), txt("TCON")
                portada = any(k.startswith("APIC") for k in tags.keys())
        except Exception:
            pass
        base = Path(ruta).stem
        if not titulo:
            titulo = base
        if not artista and " - " in titulo:
            artista, titulo = [x.strip() for x in titulo.split(" - ", 1)]
        genero = re.sub(r"^\(\d+\)", "", genero).strip()
        if genero.lower() in CATEGORIAS_YT:
            genero = ""
        return {"titulo": titulo, "artista": artista, "album": album,
                "genero": genero or SIN_GENERO, "duracion": round(duracion, 1), "portada": portada}

    # ---------- escaneo ----------
    def escanear(self):
        with self.candado:
            vistos = {}
            for raiz, dirs, archivos in os.walk(self.carpeta):
                dirs[:] = [d for d in dirs if not d.startswith(".")]
                for nombre in archivos:
                    if Path(nombre).suffix.lower() not in EXTENSIONES or nombre.startswith("."):
                        continue
                    ruta = os.path.join(raiz, nombre)
                    try:
                        st = os.stat(ruta)
                    except OSError:
                        continue
                    rel = os.path.relpath(ruta, self.carpeta)
                    cid = _id(rel)
                    c = self.cache.get(ruta)
                    if not c or c[0] != st.st_mtime or c[1] != st.st_size:
                        datos = self._leer_etiquetas(ruta)
                        self.cache[ruta] = (st.st_mtime, st.st_size, datos)
                    else:
                        datos = c[2]
                    meta = self.db.setdefault(cid, {})
                    if "agregada" not in meta:
                        meta["agregada"] = int(st.st_mtime * 1000)
                    vistos[cid] = dict(datos, id=cid, ruta=ruta, carpeta=os.path.dirname(rel),
                                       agregada=meta["agregada"], video=meta.get("video", ""), pv=meta.get("pv", 0))
                    if not meta.get("buscado2") and cid not in self.cola and (
                            datos["genero"] == SIN_GENERO or not datos["portada"]):
                        self.cola.append(cid)
            cambio = set(vistos) != set(self.canciones) or any(
                vistos[k] != self.canciones.get(k) for k in vistos)
            self.canciones = vistos
            for cid in list(self.db):
                if cid not in vistos:
                    del self.db[cid]
            self._guardar(self.archivo_db, self.db)
            if cambio:
                self.version += 1
            if self.cola:
                self.evento.set()
            return self.version

    def lista(self):
        self.escanear()
        with self.candado:
            canciones = [{k: v for k, v in c.items() if k != "ruta"} for c in self.canciones.values()]
        canciones.sort(key=lambda c: -c["agregada"])
        generos = sorted({c["genero"] for c in canciones}, key=lambda g: (g == SIN_GENERO, g.lower()))
        return {"canciones": canciones, "generos": generos, "version": self.version,
                "buscando": len(self.cola)}

    def ruta(self, cid):
        with self.candado:
            c = self.canciones.get(cid)
        if not c:
            self.escanear()
            with self.candado:
                c = self.canciones.get(cid)
        return c["ruta"] if c else None

    def portada(self, cid):
        ruta = self.ruta(cid)
        if not ruta:
            return None, None
        try:
            tags = ID3(ruta)
            for k in tags.keys():
                if k.startswith("APIC"):
                    fr = tags[k]
                    return fr.data, fr.mime or "image/jpeg"
        except Exception:
            pass
        return None, None

    # ---------- edición ----------
    def escribir_etiquetas(self, ruta, titulo=None, artista=None, album=None, genero=None,
                           portada=None, mime="image/jpeg", quitar_portada=False):
        with self.candado:
            try:
                tags = ID3(ruta)
            except ID3NoHeaderError:
                tags = ID3()
            if titulo is not None:
                tags.setall("TIT2", [TIT2(encoding=3, text=titulo)])
            if artista is not None:
                tags.setall("TPE1", [TPE1(encoding=3, text=artista)])
            if album is not None:
                tags.setall("TALB", [TALB(encoding=3, text=album)])
            if genero is not None:
                tags.setall("TCON", [TCON(encoding=3, text=genero)])
            if quitar_portada and not portada:
                tags.delall("APIC")
            if portada:
                tags.delall("APIC")
                tags.add(APIC(encoding=3, mime=mime, type=3, desc="Portada", data=portada))
            tags.save(ruta, v2_version=3)
            self.cache.pop(ruta, None)

    def editar(self, cid, datos):
        ruta = self.ruta(cid)
        if not ruta:
            raise KeyError(cid)
        campos = {}
        for k in ("titulo", "artista", "album", "genero"):
            if k in datos and isinstance(datos[k], str):
                v = datos[k].strip()[:200]
                if k == "genero" and (not v or v == SIN_GENERO):
                    v = ""
                campos[k] = v
        if "titulo" in campos and not campos["titulo"]:
            del campos["titulo"]
        self.escribir_etiquetas(ruta, **campos)
        self.escanear()

    def eliminar(self, cid):
        ruta = self.ruta(cid)
        if not ruta:
            raise KeyError(cid)
        os.remove(ruta)
        with self.candado:
            for pl in self.playlists:
                pl["canciones"] = [x for x in pl.get("canciones", []) if x != cid]
            self._guardar(self.archivo_pl, self.playlists)
        self.escanear()

    def subir(self, nombre, datos):
        nombre = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", nombre).strip(" .") or "audio.mp3"
        if not nombre.lower().endswith(".mp3"):
            nombre += ".mp3"
        destino = self.carpeta / "Importadas"
        destino.mkdir(exist_ok=True)
        ruta = destino / nombre
        n = 2
        while ruta.exists():
            ruta = destino / f"{Path(nombre).stem} ({n}).mp3"
            n += 1
        with open(ruta, "wb") as f:
            f.write(datos)
        self.escanear()
        return _id(os.path.relpath(ruta, self.carpeta))

    # ---------- género y portada automáticos (iTunes Search, sin cuenta) ----------
    def _itunes(self, termino):
        url = "https://itunes.apple.com/search?" + urlencode(
            {"term": termino, "entity": "song", "limit": 8, "country": "MX", "lang": "es_mx"})
        req = urllib.request.Request(url, headers=AGENTE)
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode("utf-8")).get("results", [])

    def _bajar(self, url):
        req = urllib.request.Request(url, headers=AGENTE)
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.read()

    def enriquecer(self, cid):
        with self.candado:
            c = self.canciones.get(cid)
        if not c:
            return
        titulo = _limpiar_titulo(c["titulo"])
        artista = c["artista"]
        artista_limpio = re.sub(r"\s*-\s*topic$|vevo$", "", artista, flags=re.I).strip()
        termino = f"{artista_limpio} {titulo}".strip()
        resultados = self._itunes(termino)
        if not resultados and artista_limpio:
            resultados = self._itunes(titulo)
        mejor, puntos = None, 0.0
        for r in resultados:
            pt = _parecido(r.get("trackName", ""), titulo)
            pa = _parecido(r.get("artistName", ""), artista_limpio) if artista_limpio else 0.6
            if c["duracion"] and r.get("trackTimeMillis"):
                dif = abs(r["trackTimeMillis"] / 1000 - c["duracion"])
                pd = 1.0 if dif < 6 else 0.7 if dif < 20 else 0.3
            else:
                pd = 0.7
            p = pt * 0.5 + pa * 0.35 + pd * 0.15
            if p > puntos:
                mejor, puntos = r, p
        cambios = {}
        if mejor and puntos >= 0.62:
            if c["genero"] == SIN_GENERO and mejor.get("primaryGenreName"):
                cambios["genero"] = mejor["primaryGenreName"]
            if not c["album"] and mejor.get("collectionName") and not ALBUM_MALO.search(mejor["collectionName"]):
                cambios["album"] = mejor["collectionName"]
            seguro = puntos >= 0.8
            if seguro and mejor.get("trackName") and _norm(titulo) != _norm(c["titulo"]) or (seguro and not c["artista"]):
                cambios["titulo"] = mejor["trackName"]
                cambios["artista"] = mejor.get("artistName", c["artista"])
        if not c["portada"]:
            img, mime, _ = buscar_portada(cambios.get("titulo") or c["titulo"], cambios.get("artista") or artista_limpio)
            if img:
                cambios["portada"], cambios["mime"] = img, mime
        if cambios:
            self.escribir_etiquetas(c["ruta"], **cambios)
            if cambios.get("portada"):
                self._nueva_portada(cid)

    def _nueva_portada(self, cid):
        with self.candado:
            m = self.db.setdefault(cid, {})
            m["pv"] = m.get("pv", 0) + 1
            m["portada3"] = True

    def revisar_portada(self, cid):
        """Cambia una portada sacada de un video o de una película por la del disco o una foto del artista."""
        with self.candado:
            c = self.canciones.get(cid)
        if not c:
            return
        datos, _ = self.portada(cid)
        if datos and not portada_generica(datos, c.get("album") or ""):
            return
        img, mime, _ = buscar_portada(c["titulo"], c["artista"])
        if img:
            self.escribir_etiquetas(c["ruta"], portada=img, mime=mime)
            self._nueva_portada(cid)
        elif datos:  # sin disco ni foto del artista: mejor sin portada que la imagen de un video
            self.escribir_etiquetas(c["ruta"], quitar_portada=True)
            self._nueva_portada(cid)

    def _trabajador_portadas(self):
        time.sleep(20)
        while True:
            with self.candado:
                pend = [cid for cid in self.canciones if not self.db.get(cid, {}).get("portada3")]
            if not pend:
                time.sleep(60)
                continue
            for cid in pend:
                try:
                    self.revisar_portada(cid)
                except Exception:
                    pass
                with self.candado:
                    if cid in self.db:
                        self.db[cid]["portada3"] = True
                time.sleep(1.5)  # Deezer y Apple piden no hacer muchas búsquedas seguidas
            try:
                self.escanear()
            except Exception:
                pass

    def _trabajador(self):
        while True:
            self.evento.wait()
            while True:
                with self.candado:
                    if not self.cola:
                        self.evento.clear()
                        break
                    cid = self.cola.pop(0)
                try:
                    self.enriquecer(cid)
                    ok = True
                except Exception:
                    ok = False
                with self.candado:
                    if cid in self.db:
                        self.db[cid]["buscado2"] = True if ok else self.db[cid].get("intentos", 0) >= 2
                        self.db[cid]["intentos"] = self.db[cid].get("intentos", 0) + 1
                try:
                    self.escanear()
                except Exception:
                    pass
                time.sleep(3)  # iTunes permite unas 20 búsquedas por minuto

    def reintentar_generos(self):
        with self.candado:
            for cid, c in self.canciones.items():
                if c["genero"] == SIN_GENERO or not c["portada"]:
                    self.db.setdefault(cid, {})["buscado2"] = False
                    self.db[cid]["intentos"] = 0
        self.escanear()

    # ---------- playlists ----------
    def lista_playlists(self):
        with self.candado:
            return json.loads(json.dumps(self.playlists))

    def guardar_playlist(self, datos, pid=None):
        with self.candado:
            if pid:
                pl = next((p for p in self.playlists if p["id"] == pid), None)
                if not pl:
                    raise KeyError(pid)
            else:
                pl = {"id": uuid.uuid4().hex[:12], "nombre": "Nueva playlist", "canciones": [],
                      "generos": [], "creada": int(time.time() * 1000)}
                self.playlists.append(pl)
            if isinstance(datos.get("nombre"), str) and datos["nombre"].strip():
                pl["nombre"] = datos["nombre"].strip()[:120]
            if isinstance(datos.get("canciones"), list):
                pl["canciones"] = [str(x) for x in datos["canciones"]][:5000]
            if isinstance(datos.get("generos"), list):
                pl["generos"] = [str(x)[:80] for x in datos["generos"]][:50]
            self._guardar(self.archivo_pl, self.playlists)
            return dict(pl)

    def borrar_playlist(self, pid):
        with self.candado:
            antes = len(self.playlists)
            self.playlists = [p for p in self.playlists if p["id"] != pid]
            if len(self.playlists) == antes:
                raise KeyError(pid)
            self._guardar(self.archivo_pl, self.playlists)
        self._borrar_portadas_pl(pid)

    # ---------- canciones repetidas ----------
    def marcar_video(self, cid, vid):
        if not vid:
            return
        with self.candado:
            self.db.setdefault(cid, {})["video"] = vid
            self._guardar(self.archivo_db, self.db)

    def por_video(self, vid):
        self.escanear()
        with self.candado:
            return next((cid for cid, m in self.db.items() if m.get("video") == vid and cid in self.canciones), None)

    def duplicado_de(self, cid):
        """Otra canción de la biblioteca con el mismo título, artista y duración (±4 s)."""
        self.escanear()
        with self.candado:
            c = self.canciones.get(cid)
            if not c:
                return None
            t, a = _norm(_limpiar_titulo(c["titulo"])), _norm(c["artista"])
            for oid, o in self.canciones.items():
                if oid != cid and _norm(_limpiar_titulo(o["titulo"])) == t and _norm(o["artista"]) == a \
                        and abs((o["duracion"] or 0) - (c["duracion"] or 0)) <= 4:
                    return oid
        return None

    def limpiar_duplicados(self):
        """Borra las copias repetidas (mismo título, mismo artista y duración ±5 s). Deja una sola:
        la que tiene portada y, entre ellas, la más antigua. Las playlists pasan a usar la que se queda."""
        self.escanear()
        borradas = []
        with self.candado:
            grupos = {}
            for cid, c in self.canciones.items():
                titulo, artista = c["titulo"], c["artista"]
                if not artista and " - " in titulo:
                    artista, titulo = titulo.split(" - ", 1)
                t = _titulo_base(titulo)
                if t:  # una versión distinta (remix, en vivo, acústica…) no es una copia
                    variante = " ".join(sorted(set(re.findall(VARIANTES, _norm(titulo)))))
                    grupos.setdefault((t, variante), []).append((cid, _artistas_de(artista), c))
            cambios = {}
            for lista in grupos.values():
                if len(lista) < 2:
                    continue
                lista.sort(key=lambda x: (not x[2].get("portada"), x[2].get("agregada") or 0, x[2]["ruta"]))
                quedan = []
                for cid, arts, c in lista:
                    igual = next((q for q in quedan if (arts & q[1] or (not arts and not q[1]))
                                  and abs((c["duracion"] or 0) - (q[2]["duracion"] or 0)) <= 5), None)
                    if igual is None:
                        quedan.append((cid, arts, c))
                    else:
                        cambios[cid] = igual[0]
            for cid, queda in cambios.items():
                c = self.canciones[cid]
                try:
                    os.remove(c["ruta"])
                except OSError:
                    continue
                borradas.append({"id": cid, "titulo": c["titulo"], "artista": c["artista"],
                                 "archivo": os.path.relpath(c["ruta"], self.carpeta),
                                 "queda": os.path.relpath(self.canciones[queda]["ruta"], self.carpeta)})
            if borradas:
                hechos = {b["id"]: cambios[b["id"]] for b in borradas}
                for pl in self.playlists:
                    nuevas = []
                    for x in pl.get("canciones", []):
                        x = hechos.get(x, x)
                        if x not in nuevas:
                            nuevas.append(x)
                    pl["canciones"] = nuevas
                self._guardar(self.archivo_pl, self.playlists)
                try:
                    reg = self.carpeta / ".yureval" / "duplicados-eliminados.txt"
                    reg.parent.mkdir(parents=True, exist_ok=True)
                    with open(reg, "a", encoding="utf-8") as f:
                        for b in borradas:
                            f.write(f"{time.strftime('%Y-%m-%d %H:%M')}\t{b['archivo']}\t(se queda {b['queda']})\n")
                except OSError:
                    pass
        if borradas:
            for carpeta in {os.path.dirname(os.path.join(self.carpeta, b["archivo"])) for b in borradas}:
                try:
                    if Path(carpeta) != self.carpeta and not any(Path(carpeta).iterdir()):
                        os.rmdir(carpeta)
                except OSError:
                    pass
            self.escanear()
        return borradas

    # ---------- portadas de playlists ----------
    def _dir_portadas(self):
        d = self.carpeta / ".yureval" / "portadas"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _borrar_portadas_pl(self, pid):
        for ext in (".jpg", ".png"):
            try:
                (self._dir_portadas() / (pid + ext)).unlink()
            except OSError:
                pass

    def poner_portada_playlist(self, pid, datos):
        if datos[:3] == b"\xff\xd8\xff":
            ext = ".jpg"
        elif datos[:8] == b"\x89PNG\r\n\x1a\n":
            ext = ".png"
        else:
            raise ValueError("La imagen debe ser JPG o PNG.")
        with self.candado:
            pl = next((p for p in self.playlists if p["id"] == pid), None)
            if not pl:
                raise KeyError(pid)
            self._borrar_portadas_pl(pid)
            (self._dir_portadas() / (pid + ext)).write_bytes(datos)
            pl["portada"] = int(time.time() * 1000)
            self._guardar(self.archivo_pl, self.playlists)
            return dict(pl)

    def quitar_portada_playlist(self, pid):
        with self.candado:
            pl = next((p for p in self.playlists if p["id"] == pid), None)
            if not pl:
                raise KeyError(pid)
            self._borrar_portadas_pl(pid)
            pl.pop("portada", None)
            self._guardar(self.archivo_pl, self.playlists)
            return dict(pl)

    def portada_playlist(self, pid):
        for ext, mime in ((".jpg", "image/jpeg"), (".png", "image/png")):
            f = self._dir_portadas() / (pid + ext)
            if f.is_file():
                return f.read_bytes(), mime
        return None, None

    def playlists_por_genero(self):
        generos = [g for g in self.lista()["generos"] if g != SIN_GENERO]
        creadas = []
        with self.candado:
            existentes = {tuple(p.get("generos", [])) for p in self.playlists}
        for g in generos:
            if (g,) not in existentes:
                creadas.append(self.guardar_playlist({"nombre": g, "generos": [g]}))
        return creadas

    def canciones_de(self, pl):
        with self.candado:
            ids = [x for x in pl.get("canciones", []) if x in self.canciones]
            gen = set(pl.get("generos", []))
            for cid, c in sorted(self.canciones.items(), key=lambda kv: -kv[1]["agregada"]):
                if c["genero"] in gen and cid not in ids:
                    ids.append(cid)
            return ids

    # ---------- exportar al celular ----------
    def exportar(self, pid=None):
        """Crea un ZIP (sin comprimir) con los MP3 y las playlists. Devuelve (ruta_tmp, nombre)."""
        self.escanear()
        with self.candado:
            if pid:
                pl = next((p for p in self.playlists if p["id"] == pid), None)
                if not pl:
                    raise KeyError(pid)
                ids = self.canciones_de(pl)
                pls = [pl]
                nombre = re.sub(r'[\\/:*?"<>|]', "_", pl["nombre"]) or "playlist"
            else:
                ids = list(self.canciones)
                pls = list(self.playlists)
                nombre = "biblioteca"
            canciones = [self.canciones[i] for i in ids]
        fd, tmp = tempfile.mkstemp(suffix=".zip", prefix="yureval-")
        os.close(fd)
        usados = set()
        indice = []
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED, allowZip64=True) as z:
            for c in canciones:
                arc = Path(c["ruta"]).name
                base, n = Path(arc).stem, 2
                while arc.lower() in usados:
                    arc = f"{base} ({n}).mp3"
                    n += 1
                usados.add(arc.lower())
                z.write(c["ruta"], arcname="Yureval/" + arc)
                indice.append({"id": c["id"], "archivo": arc, "agregada": c["agregada"],
                               "titulo": c["titulo"], "artista": c["artista"], "album": c["album"],
                               "genero": c["genero"], "duracion": c["duracion"]})
            for p in pls:
                if p.get("portada"):
                    img, mime = self.portada_playlist(p["id"])
                    if img:
                        z.writestr(f"Yureval/portadas/{p['id']}" + (".png" if mime == "image/png" else ".jpg"), img)
            z.writestr("Yureval/yureval.json", json.dumps(
                {"app": "Yureval", "version": 1, "canciones": indice, "playlists": pls}, ensure_ascii=False))
        return tmp, f"Yureval - {nombre}.zip"
