"""Lee las listas de canciones que exportan Spotify, Apple Music y YouTube Music.

Formatos que entiende (sueltos o dentro de un ZIP):
- Spotify: CSV de Exportify (exportify.net) y el JSON de "Descargar tus datos" (YourLibrary.json, Playlist1.json).
- Apple Music / iTunes: playlist exportada como Texto (.txt) o XML (.xml), y el JSON de privacy.apple.com.
- YouTube Music: CSV de Google Takeout (playlists/*.csv, "music library songs.csv").
- Cualquier CSV con columnas de título y artista, listas M3U y texto con "Artista - Canción" por línea.

Devuelve listas: [{"nombre", "canciones": [{"titulo", "artistas", "album", "duracion"} | {"url", "titulo"}]}]
"""
import csv
import io
import json
import plistlib
import re
import unicodedata
import zipfile
from pathlib import PurePosixPath

MAX_CANCIONES = 5000
EXT_TEXTO = (".csv", ".tsv", ".txt", ".json", ".xml", ".m3u", ".m3u8")


def _clave(t):
    t = unicodedata.normalize("NFKD", str(t or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


TITULO = {"track name", "trackname", "track", "title", "song", "song title", "song name", "name", "titulo",
          "nombre", "cancion", "nombre de la cancion", "titulo de la cancion", "track title"}
ARTISTA = {"artist name s", "artist names", "artist name", "artistname", "artist", "artists", "artist name 1",
           "artista", "artistas", "interprete", "nombre del artista", "artist 1", "album artist"}
ALBUM = {"album name", "albumname", "album", "album title", "nombre del album", "titulo del album"}
DURACION = {"duration ms", "duration", "track duration", "time", "duracion", "tiempo", "length", "total time"}
VIDEO = {"video id", "videoid", "video id ", "id del video", "id de video", "content id"}


def _texto(datos):
    if datos[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return datos.decode("utf-16")
    if datos[:3] == b"\xef\xbb\xbf":
        return datos[3:].decode("utf-8", "replace")
    muestra = datos[:400]
    if muestra.count(b"\x00") > len(muestra) // 4:
        return datos.decode("utf-16-le" if muestra[1:2] == b"\x00" else "utf-16-be", "replace")
    try:
        return datos.decode("utf-8")
    except UnicodeDecodeError:
        return datos.decode("latin-1")


def _duracion(v):
    v = str(v or "").strip()
    if not v:
        return 0
    if ":" in v:
        partes = [int(x) for x in re.findall(r"\d+", v)][-3:]
        s = 0
        for p in partes:
            s = s * 60 + p
        return s
    try:
        n = float(v.replace(",", "."))
    except ValueError:
        return 0
    return int(n / 1000) if n > 3000 else int(n)


def _artistas(v):
    v = str(v or "").strip()
    if not v:
        return []
    return [x.strip() for x in re.split(r"\s*;\s*|\s*,\s*|\s+&\s+|\s+feat\.?\s+|\s+ft\.?\s+", v) if x.strip()][:5]


def _cancion(titulo, artista="", album="", duracion=0):
    titulo = str(titulo or "").strip()
    if not titulo:
        return None
    arts = artista if isinstance(artista, list) else _artistas(artista)
    return {"titulo": titulo[:200], "artistas": [a[:120] for a in arts if a],
            "album": str(album or "").strip()[:200], "duracion": int(duracion or 0)}


def _nombre_de(ruta):
    base = PurePosixPath(str(ruta).replace("\\", "/")).stem
    base = re.sub(r"[-_ ]videos$", "", base, flags=re.I)
    base = base.replace("_", " ").strip()
    return base[:1].upper() + base[1:] if base else "Lista importada"


def _lista(nombre, canciones):
    vistas, limpias = set(), []
    for c in canciones:
        if not c:
            continue
        k = c.get("url") or (_clave(" ".join(c.get("artistas") or [])) + "|" + _clave(c.get("titulo")))
        if k in vistas:
            continue
        vistas.add(k)
        limpias.append(c)
    return {"nombre": (nombre or "Lista importada")[:120], "canciones": limpias[:MAX_CANCIONES]}


# ---------------- CSV, TSV y texto de Apple Music ----------------
def _filas(texto):
    lineas = texto.splitlines()
    muestra = "\n".join(lineas[:20])
    if "\t" in muestra:
        delim = "\t"
    else:
        try:
            delim = csv.Sniffer().sniff(muestra, delimiters=",;").delimiter
        except csv.Error:
            delim = ","
    return list(csv.reader(io.StringIO(texto), delimiter=delim))


def _columna(cab, nombres):
    for i, c in enumerate(cab):
        if _clave(c) in nombres:
            return i
    return None


def _desde_tabla(texto, nombre):
    filas = _filas(texto)
    for n, cab in enumerate(filas[:15]):
        it, ia, ial = _columna(cab, TITULO), _columna(cab, ARTISTA), _columna(cab, ALBUM)
        idur, iv = _columna(cab, DURACION), _columna(cab, VIDEO)
        if iv is None and (it is None or "playlist id" in {_clave(c) for c in cab}):
            continue
        canciones = []
        for f in filas[n + 1:]:
            def val(i):
                return f[i].strip() if i is not None and i < len(f) else ""
            if iv is not None:
                vid = val(iv)
                if re.fullmatch(r"[A-Za-z0-9_-]{11}", vid):
                    titulo = val(it)
                    artista = val(ia)
                    canciones.append({"url": f"https://www.youtube.com/watch?v={vid}",
                                      "titulo": (artista + " - " if artista else "") + titulo if titulo else ""})
                continue
            titulo, artista = val(it), val(ia)
            if not artista and " - " in titulo:
                artista, titulo = titulo.split(" - ", 1)
            canciones.append(_cancion(titulo, artista, val(ial), _duracion(val(idur))))
        canciones = [c for c in canciones if c]
        if canciones:
            return [_lista(nombre, canciones)]
    return []


# ---------------- JSON ----------------
def _desde_json(datos, nombre):
    listas = []
    if isinstance(datos, dict):
        # Spotify "Descargar tus datos": YourLibrary.json
        if isinstance(datos.get("tracks"), list) and datos["tracks"] and isinstance(datos["tracks"][0], dict) \
                and "track" in datos["tracks"][0]:
            listas.append(_lista("Canciones que te gustan (Spotify)", [
                _cancion(t.get("track"), t.get("artist"), t.get("album")) for t in datos["tracks"]]))
        # Spotify "Descargar tus datos": Playlist1.json
        if isinstance(datos.get("playlists"), list):
            for p in datos["playlists"]:
                if not isinstance(p, dict):
                    continue
                cs = []
                for it in p.get("items") or []:
                    t = (it or {}).get("track") or {}
                    if isinstance(t, dict):
                        cs.append(_cancion(t.get("trackName"), t.get("artistName"), t.get("albumName")))
                if cs:
                    listas.append(_lista(p.get("name") or nombre, cs))
        if listas:
            return listas
        for v in datos.values():
            if isinstance(v, list) and v and isinstance(v[0], dict):
                listas += _desde_json(v, nombre)
        return listas
    if isinstance(datos, list) and datos and isinstance(datos[0], dict):
        cab = list(datos[0].keys())
        it, ia, ial, idur = (_columna(cab, s) for s in (TITULO, ARTISTA, ALBUM, DURACION))
        if it is None:
            return []
        cs = []
        for d in datos:
            if not isinstance(d, dict):
                continue
            ks = list(d.keys())
            def val(i):
                return d.get(cab[i]) if i is not None else ""
            if ks != cab:
                cab = ks
                it, ia, ial, idur = (_columna(cab, s) for s in (TITULO, ARTISTA, ALBUM, DURACION))
                if it is None:
                    continue
            cs.append(_cancion(val(it), val(ia), val(ial), _duracion(val(idur))))
        cs = [c for c in cs if c]
        if cs:
            listas.append(_lista(nombre, cs))
    return listas


# ---------------- XML de iTunes / Apple Music ----------------
def _desde_plist(datos, nombre):
    try:
        p = plistlib.loads(datos)
    except Exception:
        return []
    pistas = p.get("Tracks") if isinstance(p, dict) else None
    if not isinstance(pistas, dict):
        return []

    def c(tid):
        t = pistas.get(str(tid)) or {}
        if t.get("Podcast") or t.get("Movie") or t.get("TV Show"):
            return None
        return _cancion(t.get("Name"), t.get("Artist") or t.get("Album Artist"), t.get("Album"),
                        int((t.get("Total Time") or 0) / 1000))

    listas = []
    for pl in p.get("Playlists") or []:
        if pl.get("Master") or pl.get("Folder") or pl.get("Distinguished Kind") or pl.get("Visible") is False:
            continue
        cs = [c(x.get("Track ID")) for x in pl.get("Playlist Items") or []]
        cs = [x for x in cs if x]
        if cs:
            listas.append(_lista(pl.get("Name") or nombre, cs))
    if not listas:
        cs = [c(k) for k in pistas]
        cs = [x for x in cs if x]
        if cs:
            listas.append(_lista(nombre, cs))
    return listas


# ---------------- M3U y texto libre ----------------
URL_RE = re.compile(r"https?://(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|open\.spotify\.com|music\.apple\.com)/\S+",
                    re.I)


def _desde_lineas(texto, nombre):
    cs, pendiente = [], None
    for linea in texto.splitlines():
        linea = linea.strip().lstrip("﻿")
        if not linea:
            continue
        m = URL_RE.search(linea)
        if m:
            cs.append({"url": m.group(0), "titulo": ""})
            pendiente = None
            continue
        if linea.upper().startswith("#EXTINF"):
            m = re.match(r"#EXTINF:\s*(-?\d+)[^,]*,(.*)", linea, re.I)
            if m:
                pendiente = (int(m.group(1)) if m.group(1).lstrip("-").isdigit() else 0, m.group(2).strip())
            continue
        if linea.startswith("#"):
            continue
        if pendiente:
            dur, texto_c = pendiente
            pendiente = None
        else:
            dur, texto_c = 0, linea
            if re.search(r"[\\/]", linea) and re.search(r"\.(mp3|m4a|aac|flac|wav|ogg)$", linea, re.I):
                texto_c = PurePosixPath(linea.replace("\\", "/")).stem
        texto_c = re.sub(r"^\d+[\s.)-]+", "", texto_c).strip()
        if " - " in texto_c:
            artista, titulo = texto_c.split(" - ", 1)
        elif " – " in texto_c:
            artista, titulo = texto_c.split(" – ", 1)
        else:
            artista, titulo = "", texto_c
        cs.append(_cancion(titulo, artista, "", dur))
    cs = [c for c in cs if c]
    return [_lista(nombre, cs)] if cs else []


# ---------------- entrada ----------------
def leer(nombre_archivo, datos, profundidad=0):
    """Lee un archivo exportado (o un ZIP con varios) y devuelve sus listas de canciones."""
    nombre = _nombre_de(nombre_archivo)
    ext = PurePosixPath(str(nombre_archivo).lower()).suffix
    if datos[:4] == b"PK\x03\x04":
        if profundidad > 1:
            return []
        listas = []
        with zipfile.ZipFile(io.BytesIO(datos)) as z:
            for info in z.infolist()[:2000]:
                n = info.filename
                if info.is_dir() or info.file_size > 40_000_000 or not n.lower().endswith(EXT_TEXTO):
                    continue
                if re.search(r"(^|/)(__MACOSX|\.)", n):
                    continue
                bajo = n.lower()
                # del ZIP de Spotify solo interesan tu biblioteca y tus playlists (no el historial)
                if "spotify" in bajo or re.search(r"(yourlibrary|playlist\d*|streaminghistory)", bajo):
                    if re.search(r"streaminghistory|searchqueries|inferences|userdata|identity|payments|follow", bajo):
                        continue
                if re.search(r"(subscriptions|comments|watch-history|search-history|channel)", bajo) and "playlist" not in bajo:
                    continue
                try:
                    listas += leer(n, z.read(info), profundidad + 1)
                except Exception:
                    continue
        return listas
    if ext == ".xml" or datos.lstrip()[:5] == b"<?xml":
        return _desde_plist(datos, nombre)
    texto = _texto(datos)
    if ext == ".json" or texto.lstrip()[:1] in ("{", "["):
        try:
            return _desde_json(json.loads(texto), nombre)
        except ValueError:
            pass
    if ext in (".m3u", ".m3u8") or texto.lstrip().upper().startswith("#EXTM3U"):
        return _desde_lineas(texto, nombre)
    tabla = _desde_tabla(texto, nombre)
    if tabla:
        return tabla
    if ext in (".txt", ""):
        return _desde_lineas(texto, nombre)
    return []
