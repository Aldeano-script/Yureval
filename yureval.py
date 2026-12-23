#!/usr/bin/env python3
"""Yureval: tu biblioteca de música. Convierte videos a MP3, descarga audio de
YouTube y Spotify, y lo reproduce con playlists por género.

Abre la app en tu navegador (http://127.0.0.1:8777). La música se guarda en
Música/Yureval.
"""
import io
import json
import os
import platform
import queue
import shutil
import socket
import re
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from difflib import SequenceMatcher
import webbrowser
import zipfile
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlencode, urlparse

AQUI = Path(__file__).resolve().parent
WEB = AQUI / "web"
DESTINO = Path(os.environ.get("YUREVAL_CARPETA") or (Path.home() / "Music" / "Yureval"))
PUERTO = int(os.environ.get("YUREVAL_PUERTO", "8777"))
BITRATES = {"320", "256", "192", "128"}

sys.path.insert(0, str(AQUI))
from biblioteca import Biblioteca, _id as id_de_rel, _norm, _limpiar_titulo, _titulo_base, _artistas_de  # noqa: E402
import migrar  # noqa: E402
from tunel import Tunel, nuevo_codigo  # noqa: E402

try:
    import yt_dlp
except ImportError:
    sys.exit("Falta yt-dlp. Abre Yureval con el archivo 'Iniciar Yureval' para que se instale solo.")


def ruta_ffmpeg():
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def runtime_js():
    incluido = Path(getattr(sys, "_MEIPASS", AQUI)) / ("deno.exe" if os.name == "nt" else "deno")
    if getattr(sys, "frozen", False) and incluido.exists():  # app de escritorio: deno viene adentro
        return {"deno": {"path": str(incluido)}}
    try:
        import deno
        ruta = deno.find_deno_bin()
        if ruta and os.path.exists(ruta):
            return {"deno": {"path": ruta}}
    except Exception:
        pass
    return {"deno": {}}


FFMPEG = ruta_ffmpeg()
JS = runtime_js()

SPOTIFY_RE = re.compile(
    r"(?:https?://open\.spotify\.com/(?:intl-[a-z-]+/)?track/|spotify:track:)([A-Za-z0-9]{22})", re.I)
AGENTE = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                        "(KHTML, like Gecko) Chrome/131.0 Safari/537.36",
          "Accept-Language": "es-MX,es;q=0.9,en;q=0.8"}


def _bajar_texto(url):
    import urllib.request
    req = urllib.request.Request(url, headers=AGENTE)
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8", "replace")


def _meta(html, prop):
    m = re.search(r'<meta[^>]+(?:property|name)="' + re.escape(prop) + r'"[^>]+content="([^"]*)"', html)
    if not m:
        m = re.search(r'<meta[^>]+content="([^"]*)"[^>]+(?:property|name)="' + re.escape(prop) + r'"', html)
    import html as h
    return h.unescape(m.group(1)).strip() if m else ""


def datos_spotify(track_id):
    """Devuelve {titulo, artistas, duracion} de una canción de Spotify (sin cuenta ni API)."""
    titulo, artistas, duracion = "", [], 0
    try:  # 1) página de inserción: trae JSON con nombre, artistas y duración
        html = _bajar_texto(f"https://open.spotify.com/embed/track/{track_id}")
        m = re.search(r'<script[^>]+id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
        if m:
            datos = json.loads(m.group(1))
            ent = (((datos.get("props") or {}).get("pageProps") or {}).get("state") or {})
            ent = ((ent.get("data") or {}).get("entity")) or {}
            titulo = ent.get("name") or ent.get("title") or ""
            artistas = [a.get("name") for a in ent.get("artists") or [] if a.get("name")]
            if not artistas and ent.get("subtitle"):
                artistas = [x.strip() for x in ent["subtitle"].split(",") if x.strip()]
            duracion = int((ent.get("duration") or 0) / 1000)
    except Exception:
        pass
    if not titulo or not artistas:
        try:  # 2) página normal: og:title y og:description ("Artista · Canción · Song · 2024")
            html = _bajar_texto(f"https://open.spotify.com/track/{track_id}")
            titulo = titulo or _meta(html, "og:title")
            desc = _meta(html, "og:description")
            partes = [x.strip() for x in desc.split("·")]
            if not artistas and len(partes) >= 2 and partes[0]:
                artistas = [x.strip() for x in partes[0].split(",") if x.strip()]
            if not duracion:
                d = _meta(html, "music:duration")
                duracion = int(d) if d.isdigit() else 0
        except Exception:
            pass
    if not titulo:
        try:  # 3) oEmbed: al menos el nombre de la canción
            from urllib.parse import quote as q
            titulo = json.loads(_bajar_texto(
                "https://open.spotify.com/oembed?url=" + q(f"https://open.spotify.com/track/{track_id}"))).get("title", "")
        except Exception:
            pass
    if not titulo:
        raise RuntimeError("No pude leer la canción de Spotify. Revisa que el enlace sea de una canción.")
    return {"titulo": titulo, "artistas": artistas, "duracion": duracion}


def buscar_en_youtube(cancion):
    """Busca la canción en YouTube y elige el resultado cuya duración más se parece."""
    artista = ", ".join(cancion["artistas"])
    consulta = f"{artista} - {cancion['titulo']}" if artista else cancion["titulo"]
    opciones = {"quiet": True, "no_warnings": True, "extract_flat": "in_playlist",
                "skip_download": True, "js_runtimes": JS}
    primero = re.split(r"\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b)\s*", artista)[0].strip() if artista else ""
    titulo_corto = re.sub(r"\s*[\(\[].*?[\)\]]", "", cancion["titulo"]).strip() or cancion["titulo"]
    consultas = [f"{consulta} audio", consulta, f"{primero} {titulo_corto}".strip(), titulo_corto]
    candidatos = []
    with yt_dlp.YoutubeDL(opciones) as ydl:
        for q in dict.fromkeys(consultas):  # si una búsqueda no encuentra nada, prueba otra más sencilla
            res = ydl.extract_info(f"ytsearch8:{q}", download=False) or {}
            candidatos = [e for e in res.get("entries") or [] if e and (e.get("url") or e.get("id"))]
            if candidatos:
                break
    if not candidatos:
        raise RuntimeError("No encontré esa canción en YouTube.")
    objetivo = cancion["duracion"]
    malas = ("live", "en vivo", "cover", "karaoke", "remix", "8d", "slowed", "sped up", "reverb", "instrumental")

    def puntos(i_e):
        i, e = i_e
        nombre = (e.get("title") or "").lower()
        p = i * 2.0  # el orden de YouTube cuenta
        if objetivo and e.get("duration"):
            dif = abs(e["duration"] - objetivo)
            p += dif / 2.0 if dif <= 15 else 50 + dif
        for w in malas:
            if w in nombre and w not in cancion["titulo"].lower():
                p += 25
        if (e.get("channel") or e.get("uploader") or "").endswith("- Topic"):
            p -= 6
        if "official audio" in nombre or "audio oficial" in nombre:
            p -= 4
        return p

    mejor = min(enumerate(candidatos), key=puntos)[1]
    return mejor.get("url") or f"https://www.youtube.com/watch?v={mejor['id']}"


def etiquetar(ruta, cancion):
    try:
        from mutagen.easyid3 import EasyID3
        from mutagen.id3 import ID3NoHeaderError
        try:
            tags = EasyID3(ruta)
        except ID3NoHeaderError:
            tags = EasyID3()
        tags["title"] = cancion["titulo"]
        if cancion["artistas"]:
            tags["artist"] = ", ".join(cancion["artistas"])
        tags.save(ruta)
    except Exception:
        pass


def limpiar_cancion(c):
    """Valida una canción que llega del navegador (de Buscar, de una radio o de una migración)."""
    if not isinstance(c, dict) or not isinstance(c.get("titulo"), str) or not c["titulo"].strip():
        return None
    return {"titulo": c["titulo"].strip()[:200],
            "artistas": [str(a)[:120] for a in (c.get("artistas") or []) if a][:5],
            "album": str(c.get("album") or "")[:200], "genero": str(c.get("genero") or "")[:80],
            "duracion": int(c.get("duracion") or 0) if str(c.get("duracion") or "0").isdigit() else 0,
            "portada": str(c.get("portada") or "")[:500],
            "album_deezer": c.get("album_deezer") if isinstance(c.get("album_deezer"), int) else None}


def _bajar_bytes(url, limite=15_000_000):
    import urllib.request
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=20) as r:
        return r.read(limite)


def _json_de(url):
    return json.loads(_bajar_texto(url))


# ---------------- escuchar en línea ----------------
VID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
STREAMS = {}    # id de video -> dirección del audio y cuándo vence
ELEGIDOS = {}   # canción (artista|título) -> id de video
CANDADO_STREAM = threading.Lock()


def vid_de(url):
    q = urlparse(url or "")
    host = (q.hostname or "").lower()
    v = ""
    if host.endswith("youtu.be"):
        v = q.path.strip("/").split("/")[0]
    elif "youtube.com" in host:
        v = (parse_qs(q.query).get("v") or [""])[0]
        if not v:
            m = re.match(r"/(?:shorts|embed|live)/([A-Za-z0-9_-]{11})", q.path)
            v = m.group(1) if m else ""
    return v if VID_RE.match(v or "") else None


FORMATO_VIDEO = ("best[ext=mp4][vcodec!=none][acodec!=none][height<=720]/18/"
                 "best[vcodec!=none][acodec!=none][height<=720]/best[vcodec!=none][acodec!=none]")


def resolver_stream(vid, forzar=False, modo="audio"):
    ahora = time.time()
    clave = vid if modo == "audio" else "v:" + vid
    with CANDADO_STREAM:
        s = STREAMS.get(clave)
        if s and not forzar and s["vence"] > ahora + 120:
            return s
    opciones = {"quiet": True, "no_warnings": True, "skip_download": True, "noplaylist": True, "js_runtimes": JS,
                "format": FORMATO_VIDEO if modo == "video" else "bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio/best"}
    with yt_dlp.YoutubeDL(opciones) as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False) or {}
    url = info.get("url")
    if not url:
        raise RuntimeError("No encontré el video." if modo == "video" else "No encontré el audio de esa canción.")
    vence = (parse_qs(urlparse(url).query).get("expire") or [""])[0]
    vence = int(vence) if vence.isdigit() else ahora + 3 * 3600
    ext = info.get("ext") or ""
    s = {"url": url, "cabeceras": dict(info.get("http_headers") or {}),
         "tipo": ({"mp4": "video/mp4", "webm": "video/webm"}.get(ext, "video/mp4") if modo == "video" else
                  {"m4a": "audio/mp4", "mp4": "audio/mp4", "webm": "audio/webm", "mp3": "audio/mpeg"}.get(ext, "audio/mp4")),
         "vence": min(vence, ahora + 5 * 3600), "titulo": info.get("title") or "", "duracion": info.get("duration") or 0}
    with CANDADO_STREAM:
        STREAMS[clave] = s
        if len(STREAMS) > 400:
            for k in sorted(STREAMS, key=lambda k: STREAMS[k]["vence"])[:100]:
                STREAMS.pop(k, None)
    return s


# ---------------- voz natural de DJ Nutri ----------------
VOZ_DJ = "es-MX-DaliaNeural"   # voz neuronal de Microsoft: cálida y natural, en español de México
VOCES = {}
CANDADO_VOZ = threading.Lock()


def hay_voz():
    try:
        import edge_tts  # noqa: F401
        return True
    except Exception:
        return False


def voz_natural(texto, voz=VOZ_DJ):
    """Lo que dice DJ Nutri, con una voz neuronal (la misma de "Leer en voz alta" de Edge), como mp3."""
    texto = re.sub(r"\s+", " ", str(texto or "")).strip()[:400]
    if not texto:
        raise RuntimeError("Sin texto")
    clave = voz + "|" + texto
    with CANDADO_VOZ:
        if clave in VOCES:
            return VOCES[clave]
    import asyncio
    import edge_tts

    async def hablar():
        partes = []
        com = edge_tts.Communicate(texto, voz, rate="+6%", pitch="+2Hz")
        async for trozo in com.stream():
            if trozo.get("type") == "audio" and trozo.get("data"):
                partes.append(trozo["data"])
        return b"".join(partes)
    audio = asyncio.run(hablar())
    if len(audio) < 500:
        raise RuntimeError("La voz no respondió")
    with CANDADO_VOZ:
        VOCES[clave] = audio
        if len(VOCES) > 80:
            VOCES.pop(next(iter(VOCES)))
    return audio


# ---------------- preparar antes de tocar (para que empiece al instante) ----------------
def _archivo_elegidos():
    return DESTINO / ".yureval" / "elegidos.json"


def _cargar_elegidos():
    try:
        with open(_archivo_elegidos(), encoding="utf-8") as f:
            ELEGIDOS.update({k: v for k, v in json.load(f).items() if isinstance(v, str) and VID_RE.match(v)})
    except Exception:
        pass


def _guardar_elegidos():
    try:
        ruta = _archivo_elegidos()
        ruta.parent.mkdir(parents=True, exist_ok=True)
        with CANDADO_STREAM:
            datos = dict(list(ELEGIDOS.items())[-3000:])
        tmp = str(ruta) + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False)
        os.replace(tmp, ruta)
    except Exception:
        pass


PREPARANDO = set()


def precargar(vid, modo="audio"):
    """Deja lista en segundo plano la dirección del audio o del video, para que al tocarlo empiece ya."""
    if not VID_RE.match(vid or ""):
        return
    clave = modo + vid
    with CANDADO_STREAM:
        if clave in PREPARANDO or len(PREPARANDO) > 6:
            return
        PREPARANDO.add(clave)

    def trabajo():
        try:
            resolver_stream(vid, modo=modo)
        except Exception:
            pass
        finally:
            with CANDADO_STREAM:
                PREPARANDO.discard(clave)
    threading.Thread(target=trabajo, daemon=True).start()


def preparar_escucha(datos):
    """Encuentra el video de YouTube de una canción y deja listo su audio. Devuelve {vid}."""
    cancion = limpiar_cancion(datos.get("cancion"))
    if cancion:
        clave = _norm(" ".join(cancion["artistas"])) + "|" + _norm(cancion["titulo"])
        with CANDADO_STREAM:
            vid = ELEGIDOS.get(clave)
        if not vid:
            vid = vid_de(buscar_en_youtube(cancion))
            if vid:
                with CANDADO_STREAM:
                    ELEGIDOS[clave] = vid
                threading.Thread(target=_guardar_elegidos, daemon=True).start()
    else:
        vid = vid_de(str(datos.get("url") or ""))
    if not vid:
        raise RuntimeError("No encontré esa canción en YouTube.")
    resolver_stream(vid)
    return {"vid": vid}


def _de_deezer(t):
    alb = t.get("album") or {}
    art = (t.get("artist") or {}).get("name") or ""
    if not t.get("title") or not art:
        return None
    return {"titulo": t["title"], "artistas": [art], "album": alb.get("title") or "", "genero": "",
            "duracion": int(t.get("duration") or 0),
            "portada": alb.get("cover_xl") or alb.get("cover_big") or alb.get("cover_medium") or "",
            "album_deezer": alb.get("id") if isinstance(alb.get("id"), int) else None}


def relacionadas(semilla, excluir=(), vid=None):
    """Canciones que siguen bien después de la semilla: su radio de Deezer (artistas y estilo parecidos)
    con algunas del mismo artista. Si no hay artista, el "Mix" de YouTube de ese video."""
    vistos = set(excluir)
    artista = ((semilla or {}).get("artistas") or [""])[0]
    titulo = (semilla or {}).get("titulo") or ""
    vistos.add(_norm(artista) + "|" + _norm(titulo))
    radio, propias = [], []
    if artista:
        try:
            arts = _json_de("https://api.deezer.com/search/artist?" + urlencode({"q": artista, "limit": 3})).get("data") or []
            a = next((x for x in arts if _norm(x.get("name")) == _norm(artista)), arts[0] if arts else None)
            if a:
                radio = [_de_deezer(t) for t in _json_de(f"https://api.deezer.com/artist/{a['id']}/radio?limit=50").get("data") or []]
                propias = [_de_deezer(t) for t in _json_de(f"https://api.deezer.com/artist/{a['id']}/top?limit=15").get("data") or []]
        except Exception:
            pass
    import random
    random.shuffle(propias)
    salida, n_art = [], {}
    fuentes = [x for x in radio if x]
    propias = [x for x in propias if x]
    while (fuentes or propias) and len(salida) < 20:
        # una del mismo artista cada cuatro, para que la radio fluya sin repetirse
        tomar = propias.pop(0) if propias and (len(salida) % 4 == 3 or not fuentes) else (fuentes.pop(0) if fuentes else propias.pop(0))
        k = _norm(tomar["artistas"][0]) + "|" + _norm(re.sub(r"\(.*?\)|\[.*?\]", "", tomar["titulo"]))
        if k in vistos or n_art.get(_norm(tomar["artistas"][0]), 0) >= 3:
            continue
        vistos.add(k)
        n_art[_norm(tomar["artistas"][0])] = n_art.get(_norm(tomar["artistas"][0]), 0) + 1
        salida.append(tomar)
    if len(salida) < 5 and vid and VID_RE.match(vid):
        try:
            opciones = {"quiet": True, "no_warnings": True, "extract_flat": "in_playlist", "skip_download": True,
                        "js_runtimes": JS, "playlistend": 30, "extractor_args": VIDEO_ES}
            with yt_dlp.YoutubeDL(opciones) as ydl:
                info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}&list=RD{vid}", download=False) or {}
            for e in info.get("entries") or []:
                if not e or not e.get("id") or e["id"] == vid:
                    continue
                k = "yt|" + e["id"]
                if k in vistos:
                    continue
                vistos.add(k)
                salida.append({"url": f"https://www.youtube.com/watch?v={e['id']}", "titulo": e.get("title") or "",
                               "canal": e.get("channel") or e.get("uploader") or "", "duracion": int(e.get("duration") or 0),
                               "miniatura": f"https://i.ytimg.com/vi/{e['id']}/hqdefault.jpg"})
        except Exception:
            pass
    return salida


def miniatura_cuadrada(vid):
    """La imagen del video de YouTube, recortada al centro como portada cuadrada."""
    for nombre in ("maxresdefault", "sddefault", "hqdefault"):
        try:
            img = _bajar_bytes(f"https://i.ytimg.com/vi/{vid}/{nombre}.jpg")
        except Exception:
            continue
        if img[:3] != b"\xff\xd8\xff" or len(img) < 3000:
            continue
        if not FFMPEG:
            return img
        with tempfile.TemporaryDirectory() as d:
            ent, sal = os.path.join(d, "a.jpg"), os.path.join(d, "b.jpg")
            with open(ent, "wb") as f:
                f.write(img)
            lado = "if(gt(iw/ih\\,1.5)\\,ih\\,iw*9/16)"
            try:
                subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", ent, "-vf",
                                f"crop={lado}:{lado},scale=600:600", "-q:v", "3", sal],
                               check=True, timeout=30, stdin=subprocess.DEVNULL,
                               creationflags=0x08000000 if platform.system() == "Windows" else 0)
                with open(sal, "rb") as f:
                    return f.read()
            except Exception:
                return img
    return None


# ---------------- Apple Music (enlaces públicos) ----------------
APPLE_RE = re.compile(r"https?://(?:geo\.)?music\.apple\.com/(?:([a-z]{2})/)?(album|playlist|song)/(?:[^/?#\s]+/)?([A-Za-z0-9.\-]+)", re.I)


def _de_itunes(r):
    if r.get("wrapperType") != "track" or r.get("kind") not in (None, "song", "music-video"):
        return None
    return {"titulo": r.get("trackName") or "", "artistas": [r["artistName"]] if r.get("artistName") else [],
            "album": r.get("collectionName") or "", "genero": r.get("primaryGenreName") or "",
            "duracion": int((r.get("trackTimeMillis") or 0) / 1000),
            "portada": (r.get("artworkUrl100") or "").replace("100x100bb", "600x600bb"), "album_deezer": None}


def _itunes_ids(ids, pais):
    salida = {}
    for i in range(0, len(ids), 150):
        trozo = ids[i:i + 150]
        try:
            for r in _json_de("https://itunes.apple.com/lookup?" + urlencode(
                    {"id": ",".join(trozo), "country": pais, "entity": "song"})).get("results") or []:
                c = _de_itunes(r)
                if c and c["titulo"]:
                    salida[str(r.get("trackId"))] = c
        except Exception:
            continue
    return salida


def lista_apple(url):
    """Devuelve (nombre de la lista o None si es una sola canción, [canciones])."""
    m = APPLE_RE.search(url)
    if not m:
        raise RuntimeError("Ese enlace de Apple Music no es de una canción, álbum ni playlist.")
    pais, tipo, ident = (m.group(1) or "us").lower(), m.group(2).lower(), m.group(3)
    unica = re.search(r"[?&]i=(\d+)", url)
    if tipo == "song" or unica:
        tid = unica.group(1) if unica else ident
        c = _itunes_ids([tid], pais).get(tid)
        if not c:
            raise RuntimeError("No pude leer esa canción de Apple Music.")
        return None, [c]
    if tipo == "album":
        res = _json_de("https://itunes.apple.com/lookup?" + urlencode({"id": ident, "entity": "song", "country": pais})).get("results") or []
        nombre = next((r.get("collectionName") for r in res if r.get("wrapperType") == "collection"), None) or "Álbum de Apple Music"
        canciones = [c for c in (_de_itunes(r) for r in res) if c and c["titulo"]]
        if not canciones:
            raise RuntimeError("No pude leer ese álbum de Apple Music.")
        return nombre, canciones[:MAX_LISTA]
    html = _bajar_texto(url)
    nombre = re.sub(r"\s*(-\s*(Playlist|Lista)\s*)?(-|–|on|en)\s*Apple\s*Music\s*$", "", _meta(html, "og:title"), flags=re.I) or "Playlist de Apple Music"
    ids = list(dict.fromkeys(re.findall(r"music\.apple\.com/[a-z]{2}/song/[^\"'/?\s]+/(\d+)", html)
                             + re.findall(r"/album/[^\"'?\s]+\?i=(\d+)", html)))
    canciones = []
    if ids:
        datos = _itunes_ids(ids[:MAX_LISTA], pais)
        canciones = [datos[i] for i in ids if i in datos]
    if not canciones:  # plan B: los datos que trae la página
        m2 = re.search(r'<script[^>]+id="serialized-server-data"[^>]*>(.*?)</script>', html, re.S)
        vistos = set()

        def recorrer(x):
            if isinstance(x, dict):
                if isinstance(x.get("title"), str) and isinstance(x.get("artistName"), str) and (
                        "duration" in x or "trackNumber" in x or x.get("contentDescriptor")):
                    k = (x["artistName"], x["title"])
                    if k not in vistos:
                        vistos.add(k)
                        canciones.append({"titulo": x["title"], "artistas": [x["artistName"]], "album": "",
                                          "genero": "", "duracion": int((x.get("duration") or 0) / 1000),
                                          "portada": "", "album_deezer": None})
                for v in x.values():
                    recorrer(v)
            elif isinstance(x, list):
                for v in x:
                    recorrer(v)
        if m2:
            try:
                import html as h
                recorrer(json.loads(h.unescape(m2.group(1))))
            except Exception:
                pass
    if not canciones:
        raise RuntimeError("No pude leer esa playlist de Apple Music. Revisa que sea pública.")
    return nombre, canciones[:MAX_LISTA]


def ya_en_biblioteca(cancion):
    """Si la canción ya está en la biblioteca (mismo título y mismo artista), su id: así no se descarga dos veces."""
    t = _titulo_base(cancion.get("titulo"))
    arts = set()
    for a in cancion.get("artistas") or []:
        arts |= _artistas_de(a)
    if not t:
        return None
    BIB.escanear()
    with BIB.candado:
        for cid, c in BIB.canciones.items():
            if _titulo_base(c["titulo"]) != t:
                continue
            suyos = _artistas_de(c["artista"])
            if (not arts and not suyos) or arts & suyos or any(a in _norm(c["artista"]) for a in arts):
                return cid
    return None


def cancion_de_titulo(texto):
    """Convierte un título de video como "Artista - Canción (Video Oficial)" en {titulo, artistas}."""
    texto = _limpiar_titulo(texto or "")
    if " - " in texto:
        a, t = texto.split(" - ", 1)
        return {"titulo": t.strip(), "artistas": [a.strip()]}
    return None


LOTES = {}
CANDADO = threading.Lock()
COLA = queue.Queue()


def nombre_seguro(texto, largo=120):
    texto = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", texto).strip(" .")
    return (texto or "audio")[:largo]


def mensaje_error(e):
    t = re.sub(r"\x1b\[[0-9;]*m", "", str(e))
    t = t.replace("ERROR: ", "")
    bajo = t.lower()
    if "private video" in bajo or "video privado" in bajo:
        return "El video es privado."
    if "sign in to confirm your age" in bajo:
        return "El video tiene restricción de edad y YouTube pide iniciar sesión."
    if "sign in to confirm you" in bajo:
        return "YouTube pidió confirmar que no eres un bot. Espera unos minutos y vuelve a intentarlo."
    if "video unavailable" in bajo:
        return "El video no está disponible."
    if "playlist does not exist" in bajo or "the playlist does not exist" in bajo:
        return "La playlist no existe o es privada."
    if "unsupported url" in bajo:
        return "Ese enlace no es de un video compatible."
    if ("unable to download" in bajo or "getaddrinfo" in bajo or "timed out" in bajo or "urlopen error" in bajo
            or "name or service not known" in bajo or "temporary failure in name resolution" in bajo
            or "connection refused" in bajo or "network is unreachable" in bajo):
        return "No se pudo conectar. Revisa tu internet y vuelve a intentarlo."
    return t[:300]


SPOTIFY_LISTA_RE = re.compile(
    r"(?:https?://open\.spotify\.com/(?:intl-[a-z-]+/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{22})", re.I)
YT_LISTA_RE = re.compile(r"(?:youtube\.com|youtu\.be)/.*[?&]list=([A-Za-z0-9_-]+)", re.I)
MAX_LISTA = 500


def es_lista_youtube(url):
    """Una playlist si el enlace es /playlist?list=..., o si sólo trae list= sin video."""
    if re.search(r"music\.youtube\.com/browse/(MPREb|VL)", url, re.I):  # álbum o playlist de YouTube Music
        return True
    if not YT_LISTA_RE.search(url):
        return False
    q = urlparse(url)
    return q.path.rstrip("/").endswith("/playlist") or "v=" not in (q.query or "")


def lista_spotify(tipo, sid):
    html = _bajar_texto(f"https://open.spotify.com/embed/{tipo}/{sid}")
    m = re.search(r'<script[^>]+id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    if not m:
        raise RuntimeError("No pude leer esa lista de Spotify.")
    datos = json.loads(m.group(1))
    ent = ((((datos.get("props") or {}).get("pageProps") or {}).get("state") or {}).get("data") or {}).get("entity") or {}
    nombre = ent.get("name") or ent.get("title") or "Spotify"
    pistas = []
    for t in ent.get("trackList") or []:
        uri = t.get("uri") or ""
        mm = re.match(r"spotify:track:([A-Za-z0-9]{22})", uri)
        if mm:
            pistas.append({"url": "spotify:track:" + mm.group(1), "titulo": (
                (t.get("subtitle") + " - " if t.get("subtitle") else "") + (t.get("title") or "")).strip()})
    if not pistas:
        raise RuntimeError("Esa lista de Spotify está vacía o es privada.")
    return nombre, pistas[:MAX_LISTA]


def lista_youtube(url):
    opciones = {"quiet": True, "no_warnings": True, "extract_flat": "in_playlist",
                "skip_download": True, "js_runtimes": JS}
    with yt_dlp.YoutubeDL(opciones) as ydl:
        info = ydl.extract_info(url, download=False) or {}
    nombre = info.get("title") or "Playlist de YouTube"
    pistas = []
    for e in info.get("entries") or []:
        if not e:
            continue
        vid = e.get("id")
        titulo = e.get("title") or ""
        if titulo in ("[Private video]", "[Deleted video]"):
            continue
        if vid:
            pistas.append({"url": f"https://www.youtube.com/watch?v={vid}", "titulo": titulo})
    if not pistas:
        raise RuntimeError("La playlist está vacía, es privada o no existe.")
    return nombre, pistas[:MAX_LISTA]


def buscar_canciones(q):
    from urllib.parse import urlencode
    resultados, vistos, fallos = [], set(), 0
    for pais, idioma in (("MX", "es_mx"), ("US", "en_us")):
        url = "https://itunes.apple.com/search?" + urlencode(
            {"term": q, "entity": "song", "limit": 50, "country": pais, "lang": idioma})
        try:
            for r in json.loads(_bajar_texto(url)).get("results", []):
                clave = ((r.get("artistName") or "").lower(), (r.get("trackName") or "").lower())
                if clave not in vistos:
                    vistos.add(clave)
                    resultados.append(r)
        except Exception:
            fallos += 1
    # Deezer: tiene canciones que a iTunes le faltan (por ejemplo, algunas de Bad Bunny)
    try:
        dz = json.loads(_bajar_texto("https://api.deezer.com/search?" + urlencode({"q": q, "limit": 50})))
        for r in dz.get("data", []) or []:
            art = (r.get("artist") or {}).get("name") or ""
            tit = r.get("title") or ""
            clave = (art.lower(), tit.lower())
            if not tit or clave in vistos:
                continue
            vistos.add(clave)
            alb = r.get("album") or {}
            resultados.append({"kind": "song", "trackName": tit, "artistName": art,
                               "collectionName": alb.get("title") or "", "primaryGenreName": "",
                               "trackTimeMillis": int(r.get("duration") or 0) * 1000,
                               "artworkUrl100": "", "_portada": alb.get("cover_xl") or alb.get("cover_big") or "",
                               "_album_deezer": alb.get("id")})
    except Exception:
        fallos += 1
    if fallos == 3:
        raise RuntimeError("No se pudo conectar con el buscador de canciones.")
    datos = {"results": resultados}
    from biblioteca import _norm
    palabras = set(_norm(q).split())
    malas = ("lullaby", "cuna", "instrumental", "karaoke", "tribute", "cover", "piano version", "made famous",
             "originally performed", "8 bit", "8-bit", "music box", "cajita", "remake", "workout", "bpm",
             "dance version", "remix", "orchestra", "hits orchestra", "sped up", "slowed", "acoustic version",
             "violin", "piano cover", "guitar", "sax", "cello", "lofi", "lo-fi", "8d")
    res = []
    for r in datos.get("results", []):
        if r.get("kind") != "song" or not r.get("trackName"):
            continue
        res.append({"titulo": r["trackName"], "artistas": [r.get("artistName", "")] if r.get("artistName") else [],
                    "album": r.get("collectionName", ""), "genero": r.get("primaryGenreName", ""),
                    "duracion": int((r.get("trackTimeMillis") or 0) / 1000),
                    "portada": r.get("_portada") or (r.get("artworkUrl100") or "").replace("100x100bb", "600x600bb"),
                    "anio": (r.get("releaseDate") or "")[:4], "album_deezer": r.get("_album_deezer")})

    def puntos(c):
        texto = _norm(" ".join(c["artistas"]) + " " + c["titulo"] + " " + c["album"])
        tokens = set(texto.split())
        p = len(palabras & tokens) / max(1, len(palabras))
        art = set(_norm(" ".join(c["artistas"])).split())
        uno = [set(_norm(x).split()) for x in re.split(r"\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b)\s*", " , ".join(c["artistas"])) if x.strip()]
        if (art and art <= palabras) or any(u and u <= palabras for u in uno):
            p += 2.0  # el artista que escribiste pesa más que todo lo demás (aunque la canción tenga más artistas)
        bajo = (c["titulo"] + " " + " ".join(c["artistas"]) + " " + c["album"]).lower()
        if any(m in bajo and m not in q.lower() for m in malas):
            p -= 1.0
        tit = set(_norm(re.sub(r"\(.*?\)|\[.*?\]", "", c["titulo"])).split())
        if tit and tit <= palabras:
            p += 0.5  # el título que escribiste
            if art and art <= palabras:
                p += 1.0  # título y artista exactos: la canción que buscas
        return p

    orden = sorted(range(len(res)), key=lambda i: (-puntos(res[i]), i))
    final, ya = [], {}
    for i in orden:
        c = res[i]
        k = (_norm(" ".join(c["artistas"])), _norm(re.sub(r"\(.*?\)|\[.*?\]", "", c["titulo"])), _norm(c["titulo"]))
        if k in ya:
            previa = ya[k]
            if not previa["genero"] and c["genero"]:
                previa["genero"] = c["genero"]
            continue
        ya[k] = c
        final.append(c)
    return final[:30]


def buscar_videos(q):
    opciones = {"quiet": True, "no_warnings": True, "extract_flat": "in_playlist",
                "skip_download": True, "js_runtimes": JS, "extractor_args": VIDEO_ES}
    with yt_dlp.YoutubeDL(opciones) as ydl:
        info = ydl.extract_info(f"ytsearch12:{q}", download=False) or {}
    res = []
    for e in info.get("entries") or []:
        if not e or not e.get("id") or e.get("live_status") == "is_live":
            continue
        mini = ""
        for t in e.get("thumbnails") or []:
            if t.get("url"):
                mini = t["url"]
        res.append({"titulo": e.get("title") or "", "canal": e.get("channel") or e.get("uploader") or "",
                    "duracion": int(e.get("duration") or 0), "miniatura": mini,
                    "url": f"https://www.youtube.com/watch?v={e['id']}"})
    return res


def _video_de(e, canal=""):
    vid = e.get("id") or vid_de(e.get("url") or "")
    if not vid or not VID_RE.match(vid) or e.get("live_status") in ("is_live", "is_upcoming"):
        return None
    return {"vid": vid, "titulo": e.get("title") or "", "canal": e.get("channel") or e.get("uploader") or canal,
            "duracion": int(e.get("duration") or 0), "vistas": int(e.get("view_count") or 0),
            "fecha": e.get("upload_date") or (time.strftime("%Y%m%d", time.gmtime(e["timestamp"])) if e.get("timestamp") else ""), "miniatura": f"https://i.ytimg.com/vi/{vid}/mqdefault.jpg",
            "url": f"https://www.youtube.com/watch?v={vid}"}


CANAL_RE = re.compile(r"^https?://(?:www\.|m\.)?youtube\.com/(@[\w.-]+|channel/UC[\w-]{22}|c/[\w.-]+|user/[\w.-]+)", re.I)


FECHAS_APROX = {"youtubetab": {"approximate_date": [""]}, "youtube": {"approximate_date": [""]}}


def extraer_en_espanol(url, opciones):
    """Lista de videos con títulos en español y fechas completas: YouTube en español da las fechas en un
    formato que yt-dlp no siempre entiende, así que la lista se pide dos veces a la vez (en inglés para
    las fechas y el orden, en español para los títulos) y se juntan."""
    res = {}

    def pedir(clave, ops):
        try:
            with yt_dlp.YoutubeDL(ops) as ydl:
                res[clave] = ydl.extract_info(url, download=False) or {}
        except Exception as e:  # noqa: BLE001
            res[clave + "_error"] = e
    es = dict(opciones, extractor_args={"youtubetab": {"approximate_date": [""]},
                                         "youtube": {"approximate_date": [""], "lang": ["es-419"]}})
    hilos = [threading.Thread(target=pedir, args=("en", opciones)), threading.Thread(target=pedir, args=("es", es))]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join(60)
    info = res.get("en") or res.get("es")
    if info is None:
        raise res.get("en_error") or res.get("es_error") or RuntimeError("YouTube no respondió.")
    titulos = {e.get("id"): e.get("title") for e in (res.get("es") or {}).get("entries") or [] if e and e.get("id") and e.get("title")}
    for e in info.get("entries") or []:
        if e and titulos.get(e.get("id")):
            e["title"] = titulos[e["id"]]
    return info
VIDEO_ES = {"youtube": {"lang": ["es-419"]}}   # títulos traducidos al español cuando el video los tiene

_UNIDADES_ES = {"segundo": "second", "minuto": "minute", "hora": "hour", "dia": "day", "día": "day",
                "semana": "week", "mes": "month", "meses": "months", "año": "year", "ano": "year"}


def _fechas_en_espanol():
    """Con YouTube en español las fechas llegan como "hace 3 días": se traducen para que yt-dlp las entienda."""
    try:
        from yt_dlp.extractor.youtube._base import YoutubeBaseInfoExtractor as B
    except Exception:
        try:
            from yt_dlp.extractor.youtube import YoutubeBaseInfoExtractor as B
        except Exception:
            return
    original = B.__dict__.get("extract_relative_time")
    if original is None or getattr(original, "_yureval", False):
        return
    funcion = original.__func__ if isinstance(original, classmethod) else original

    def traducir(cls, texto):
        t = str(texto or "")
        m = re.search(r"hace\s+(\d+)\s+(segundos?|minutos?|horas?|d[ií]as?|semanas?|meses|mes|a[ñn]os?)", t, re.I)
        if m:
            u = m.group(2).lower()
            base = _UNIDADES_ES.get(u) or _UNIDADES_ES.get(u.rstrip("s"), "day")
            t = f"{m.group(1)} {base.rstrip('s')}s ago"
        elif re.search(r"\bhoy\b", t, re.I):
            t = "today"
        elif re.search(r"\bayer\b", t, re.I):
            t = "yesterday"
        return funcion(cls, t)
    nueva = classmethod(traducir)
    nueva.__func__._yureval = True
    try:
        B.extract_relative_time = nueva
    except Exception:
        pass


_fechas_en_espanol()


def videos_de_canal(url_canal, cuantos=40):
    """Los videos de un canal, del más reciente al más antiguo (así los da YouTube en su pestaña Videos)."""
    base = CANAL_RE.match(url_canal)
    url = (base.group(0) if base else url_canal.rstrip("/")) + "/videos"
    opciones = {"quiet": True, "no_warnings": True, "extract_flat": "in_playlist", "skip_download": True,
                "js_runtimes": JS, "playlistend": cuantos, "extractor_args": FECHAS_APROX}
    info = extraer_en_espanol(url, opciones)
    nombre = info.get("channel") or info.get("uploader") or re.sub(r" - Videos$", "", info.get("title") or "")
    foto = ""
    for t in info.get("thumbnails") or []:
        if t.get("url") and (t.get("id") == "avatar_uncropped" or "avatar" in str(t.get("id"))):
            foto = t["url"]
    videos = [v for v in (_video_de(e, nombre) for e in info.get("entries") or [] if e) if v]
    return {"nombre": nombre, "url": url[:-7], "foto": foto, "videos": videos}


def buscar_videos_completo(q):
    """Menú de Videos: un enlace o id abre ese video; el nombre de un canal trae sus videos más recientes;
    cualquier otra cosa busca videos por título."""
    vid = vid_de(q) or (q if VID_RE.match(q) and not q.isalpha() else "")
    if vid:
        opciones = {"quiet": True, "no_warnings": True, "skip_download": True, "noplaylist": True, "js_runtimes": JS,
                    "extractor_args": VIDEO_ES}
        with yt_dlp.YoutubeDL(opciones) as ydl:
            info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False, process=False) or {}
        v = _video_de(dict(info, id=vid))
        return {"canal": None, "videos": [v] if v else []}
    if CANAL_RE.match(q):
        return {"canal": videos_de_canal(q), "videos": []}
    canal, videos = None, []

    def buscar_canal():
        nonlocal canal
        try:
            opciones = {"quiet": True, "no_warnings": True, "extract_flat": "in_playlist", "skip_download": True,
                        "js_runtimes": JS, "playlistend": 3, "extractor_args": VIDEO_ES}
            url = "https://www.youtube.com/results?" + urlencode({"search_query": q, "sp": "EgIQAg=="})
            with yt_dlp.YoutubeDL(opciones) as ydl:
                info = ydl.extract_info(url, download=False) or {}
            for e in info.get("entries") or []:
                nombre = e.get("channel") or e.get("title") or e.get("uploader") or ""
                u = e.get("channel_url") or e.get("url") or ""
                a, b = _norm(nombre).replace(" ", ""), _norm(q).replace(" ", "")
                if not u or not a:
                    continue
                corto, largo = sorted((a, b), key=len)
                parecido = a == b or SequenceMatcher(None, a, b).ratio() >= 0.8 or (corto in largo and len(corto) >= 0.75 * len(largo))
                if parecido:
                    c = videos_de_canal(u)
                    if len(c.get("videos") or []) >= 3:  # un "canal" con un solo video suele ser un título, no un canal
                        canal = c
                        if not canal.get("nombre"):
                            canal["nombre"] = nombre
                break
        except Exception:
            canal = None

    def buscar_titulo():
        nonlocal videos
        opciones = {"quiet": True, "no_warnings": True, "extract_flat": "in_playlist",
                    "skip_download": True, "js_runtimes": JS, "extractor_args": FECHAS_APROX}
        info = extraer_en_espanol(f"ytsearch24:{q}", opciones)
        videos = [v for v in (_video_de(e) for e in info.get("entries") or [] if e) if v]

    hilos = [threading.Thread(target=buscar_canal), threading.Thread(target=buscar_titulo)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join(60)
    if canal:
        ya = {v["vid"] for v in canal["videos"]}
        videos = [v for v in videos if v["vid"] not in ya]
    return {"canal": canal, "videos": videos}


def buscar(q):
    resultado = {"canciones": [], "videos": [], "errores": []}

    def a():
        try:
            resultado["canciones"] = buscar_canciones(q)
        except Exception as e:  # noqa: BLE001
            resultado["errores"].append("canciones: " + mensaje_error(e))

    def b():
        try:
            resultado["videos"] = buscar_videos(q)
        except Exception as e:  # noqa: BLE001
            resultado["errores"].append("videos: " + mensaje_error(e))

    hilos = [threading.Thread(target=a), threading.Thread(target=b)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join(40)
    return resultado


def nuevo_item(url, titulo="", grupo=None, cancion=None):
    it = {"url": url, "titulo": titulo, "estado": "en cola", "progreso": 0.0,
          "archivo": "", "error": "", "id": "", "grupo": grupo}
    if cancion:
        it["cancion"] = cancion
        it["titulo"] = titulo or ((", ".join(cancion["artistas"]) + " - " if cancion["artistas"] else "") + cancion["titulo"])
        it["portada"] = cancion.get("portada") or ""
    return it


class Detenido(Exception):
    """El usuario detuvo o descartó la importación."""


def _revisar_control(lote):
    if lote.get("control"):
        raise Detenido()


def procesar(lote):
    carpeta = Path(lote["carpeta"])
    with CANDADO:
        if lote.get("control") == "descartar" or lote["estado"] == "descartado":
            return
        if lote.get("control") == "pausa":
            lote["estado"] = "pausado"
            return
        lote["estado"] = "trabajando"
    carpeta.mkdir(parents=True, exist_ok=True)
    lote.setdefault("inicio", time.time())
    if lote.get("pausado_en"):  # el tiempo en pausa no cuenta
        lote["inicio"] += time.time() - lote.pop("pausado_en")
    items = lote["items"]
    i = lote.get("pos", 0)
    while i < len(items):
        lote["pos"] = i
        with CANDADO:
            control = lote.get("control")
            if control == "pausa":
                lote["estado"] = "pausado"
                lote["pausado_en"] = time.time()
                return
        if control == "descartar":
            descartar_lote(lote)
            return
        item = items[i]
        url = item["url"]
        sl = SPOTIFY_LISTA_RE.search(url)
        ap = None if item.get("cancion") else APPLE_RE.search(url)
        if sl or ap or (not item.get("cancion") and es_lista_youtube(url)):
            item["estado"] = "leyendo la playlist"
            try:
                if ap:
                    nombre, canciones = lista_apple(url)
                    if nombre is None:  # una sola canción de Apple Music
                        items[i] = nuevo_item(url, "", item.get("grupo"), canciones[0])
                        continue
                    pistas = [{"url": url, "titulo": "", "cancion": c} for c in canciones]
                else:
                    nombre, pistas = lista_spotify(sl.group(1).lower(), sl.group(2)) if sl else lista_youtube(url)
                g = len(lote["listas"])
                pl = BIB.guardar_playlist({"nombre": nombre, "canciones": []})
                lote["listas"].append({"nombre": nombre, "url": url, "playlist": pl["id"]})
                nuevos = [nuevo_item(p["url"], p["titulo"], g, p.get("cancion")) for p in pistas]
                items[i:i + 1] = nuevos
                continue
            except Exception as e:  # noqa: BLE001
                item["estado"] = "error"
                item["error"] = mensaje_error(e)
                i += 1
                continue
        if descargar(lote, item, carpeta) == "detenido":
            continue  # se vuelve a revisar el control: pausa o descarte
        i += 1
    lote["pos"] = i
    # completar en la biblioteca las playlists que venían de YouTube o Spotify, en su orden original
    BIB.escanear()
    for g, lista in enumerate(lote["listas"]):
        if lista.get("fija"):  # playlist que ya existía: solo se le agregaron canciones
            continue
        ids = [it["id"] for it in items if it.get("grupo") == g and it["estado"] == "listo" and it["id"]]
        try:
            BIB.guardar_playlist({"canciones": list(dict.fromkeys(ids))}, lista["playlist"])
        except KeyError:
            pass
    try:
        carpeta.rmdir()  # si todo ya estaba en la biblioteca, no dejar una carpeta vacía
    except OSError:
        pass
    ok = sum(1 for it in items if it["estado"] == "listo")
    with CANDADO:
        if lote.get("control") == "descartar":
            descartar_lote(lote)
            return
        lote["estado"] = "terminado"
        lote.pop("control", None)
    lote["fin"] = time.time()
    lote["resumen"] = f"{ok} de {len(items)} audios listos"


def descargar(lote, item, carpeta):
    item["estado"] = "descargando"
    try:
        return _descargar(lote, item, carpeta)
    except Detenido:
        pass
    except Exception:
        if not lote.get("control"):
            raise
    item.update(estado="en cola", progreso=0.0, error="")  # se baja otra vez al reanudar
    return "detenido"


def _descargar(lote, item, carpeta):
    def progreso(d):
        _revisar_control(lote)
        if d.get("status") == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            if total:
                item["progreso"] = min(0.9, 0.9 * d.get("downloaded_bytes", 0) / total)
        elif d.get("status") == "finished":
            item["progreso"] = 0.9
            item["estado"] = "convirtiendo a MP3"

    url = item["url"]
    cancion = item.get("cancion")
    sp = None if cancion else SPOTIFY_RE.search(url)
    plantilla = "%(title).150B.%(ext)s"
    vid_previo = None if (cancion or sp) else vid_de(url)
    if vid_previo:
        existente = BIB.por_video(vid_previo)
        if not existente and item.get("titulo"):  # videos de una playlist: su título ya dice artista y canción
            supuesta = cancion_de_titulo(item["titulo"])
            existente = ya_en_biblioteca(supuesta) if supuesta else None
        if existente:
            item.update(estado="listo", progreso=1.0, id=existente, ya_estaba=True,
                        titulo=(BIB.canciones.get(existente) or {}).get("titulo") or item["titulo"])
            _a_su_playlist(lote, item)
            return
    if cancion and lote.get("saltar_existentes", True):
        try:
            existente = ya_en_biblioteca(cancion)
        except Exception:
            existente = None
        if existente:
            item.update(estado="listo", progreso=1.0, id=existente, ya_estaba=True)
            _a_su_playlist(lote, item)
            return
    _revisar_control(lote)
    if cancion:
        try:
            item["estado"] = "buscando la canción"
            nombre = (", ".join(cancion["artistas"]) + " - " if cancion["artistas"] else "") + cancion["titulo"]
            item["titulo"] = nombre
            url = buscar_en_youtube(cancion)
            plantilla = nombre_seguro(nombre).replace("%", "%%") + ".%(ext)s"
            item["estado"] = "descargando"
        except Exception as e:  # noqa: BLE001
            item["estado"] = "error"
            item["error"] = mensaje_error(e)
            return
    elif not sp and "spotify" in url.lower():
        item["estado"] = "error"
        item["error"] = "Ese enlace de Spotify no es de una canción, álbum ni playlist."
        return
    if sp:
        try:
            item["estado"] = "buscando la canción"
            cancion = datos_spotify(sp.group(1))
            nombre = (", ".join(cancion["artistas"]) + " - " if cancion["artistas"] else "") + cancion["titulo"]
            item["titulo"] = nombre
            existente = ya_en_biblioteca(cancion)
            if existente:
                item.update(estado="listo", progreso=1.0, id=existente, ya_estaba=True)
                _a_su_playlist(lote, item)
                return
            url = buscar_en_youtube(cancion)
            plantilla = nombre_seguro(nombre).replace("%", "%%") + ".%(ext)s"
            item["estado"] = "descargando"
        except Exception as e:  # noqa: BLE001
            item["estado"] = "error"
            item["error"] = mensaje_error(e)
            return
    opciones = {
        "format": "bestaudio/best",
        "outtmpl": str(carpeta / plantilla),
        "windowsfilenames": True,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "overwrites": False,
        "retries": 5,
        "fragment_retries": 5,
        "progress_hooks": [progreso],
        "js_runtimes": JS,
        "postprocessors": [
            {"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": lote["kbps"]},
            {"key": "FFmpegMetadata", "add_metadata": True},
        ],
    }
    if FFMPEG:
        opciones["ffmpeg_location"] = FFMPEG
    try:
        with yt_dlp.YoutubeDL(opciones) as ydl:
            info = ydl.extract_info(url, download=True)
            if info and info.get("_type") == "playlist":
                info = (info.get("entries") or [None])[0] or info
            if not cancion:
                item["titulo"] = (info or {}).get("title") or item["url"]
            candidatas = [d.get("filepath") for d in (info or {}).get("requested_downloads") or []]
            candidatas.append((info or {}).get("filepath"))
            if info:
                candidatas.append(os.path.splitext(ydl.prepare_filename(info))[0] + ".mp3")
            ruta = next((c for c in candidatas
                         if c and c.lower().endswith(".mp3") and os.path.exists(c)), None)
        if not ruta:
            raise RuntimeError("No se generó el MP3.")
        if cancion:
            etiquetar(ruta, cancion)
            extra = {}
            if not cancion.get("genero") and cancion.get("album_deezer"):
                try:
                    alb = json.loads(_bajar_texto(f"https://api.deezer.com/album/{int(cancion['album_deezer'])}"))
                    gs = [g.get("name") for g in (alb.get("genres") or {}).get("data", []) if g.get("name")]
                    if gs:
                        cancion["genero"] = gs[0]
                except Exception:
                    pass
            if cancion.get("genero"):
                extra["genero"] = cancion["genero"]
            if cancion.get("album"):
                extra["album"] = cancion["album"]
            if str(cancion.get("portada", "")).startswith("https://"):
                try:
                    import urllib.request
                    with urllib.request.urlopen(urllib.request.Request(
                            cancion["portada"], headers=AGENTE), timeout=20) as resp:
                        img = resp.read()
                    if img[:3] == b"\xff\xd8\xff" or img[:4] == b"\x89PNG":
                        extra["portada"] = img
                        extra["mime"] = "image/png" if img[:4] == b"\x89PNG" else "image/jpeg"
                except Exception:
                    pass
            if extra:
                try:
                    BIB.escribir_etiquetas(ruta, **extra)
                except Exception:
                    pass
        item["archivo"] = os.path.basename(ruta)
        item["id"] = id_de_rel(os.path.relpath(ruta, DESTINO))
        vid_real = (info or {}).get("id") if "youtube" in str((info or {}).get("extractor") or "").lower() else vid_de(url)
        if vid_real:
            BIB.marcar_video(item["id"], vid_real)
        _asegurar_portada(item["id"], ruta, (info or {}).get("id") if "youtube" in str((info or {}).get("extractor") or "").lower() else vid_de(url))
        if not cancion:
            duplicado = BIB.duplicado_de(item["id"])
            if duplicado:  # ya estaba en la biblioteca (bajada antes desde otro enlace): no guardar dos veces
                try:
                    os.remove(ruta)
                except OSError:
                    pass
                BIB.escanear()
                BIB.marcar_video(duplicado, vid_real)
                item.update(estado="listo", progreso=1.0, id=duplicado, ya_estaba=True, archivo="")
                _a_su_playlist(lote, item)
                return
        item["portada"] = True
        item["progreso"] = 1.0
        item["estado"] = "listo"
        _a_su_playlist(lote, item)
    except Detenido:
        raise
    except Exception as e:  # noqa: BLE001
        if lote.get("control"):
            raise Detenido() from e
        item["estado"] = "error"
        item["error"] = mensaje_error(e)


def descartar_lote(lote):
    """Descarta la importación: borra lo que se bajó en ella y las playlists nuevas que creó.
    Las canciones que ya tenías antes no se tocan."""
    lote["estado"] = "descartando"
    carpeta = Path(lote["carpeta"])
    try:
        if carpeta.resolve().parent == DESTINO.resolve() and carpeta.exists():
            shutil.rmtree(carpeta, ignore_errors=True)
    except OSError:
        pass
    for lista in lote.get("listas", []):
        if not lista.get("fija") and lista.get("playlist"):
            try:
                BIB.borrar_playlist(lista["playlist"])
            except Exception:
                pass
    try:
        BIB.escanear()
    except Exception:
        pass
    for it in lote["items"]:
        if it["estado"] != "listo" or not it.get("ya_estaba"):
            it.update(estado="descartada", progreso=0.0)
    lote["estado"] = "descartado"
    lote.pop("control", None)
    lote["fin"] = time.time()
    lote["resumen"] = "Importación descartada"


def controlar_lote(lote_id, accion):
    with CANDADO:
        lote = LOTES.get(lote_id)
        if not lote:
            raise KeyError(lote_id)
        estado = lote["estado"]
        if estado in ("terminado", "descartado", "descartando"):
            return lote
        if accion == "detener":
            lote["control"] = "pausa"
            if estado == "en cola":
                lote["estado"] = "pausado"
                lote["pausado_en"] = time.time()
        elif accion == "reanudar":
            if lote.get("control") == "pausa":
                lote.pop("control", None)
                if estado == "pausado":
                    lote["estado"] = "en cola"
                    COLA.put(lote_id)
        elif accion == "descartar":
            lote["control"] = "descartar"
            if estado == "trabajando":
                return lote  # el que descarga lo descarta en cuanto vea la señal
            lote["estado"] = "descartando"
        else:
            raise ValueError(accion)
    if accion == "descartar":
        descartar_lote(lote)
    return lote


def _asegurar_portada(cid, ruta, vid):
    """Toda canción descargada queda con la portada de su disco o, si no hay, una foto del artista.
    Nunca la imagen del video (salen escenas de películas o portadas que no son del disco)."""
    try:
        BIB.escanear()
        c = BIB.canciones.get(cid)
        if not c:
            return
        if c["portada"]:
            BIB.revisar_portada(cid)
        else:
            BIB.enriquecer(cid)
        with BIB.candado:
            BIB.db.setdefault(cid, {}).update(buscado2=True, portada3=True)
        BIB.escanear()
    except Exception:
        pass


def _a_su_playlist(lote, item):
    try:
        BIB.escanear()
        g = item.get("grupo")
        if g is not None and g < len(lote["listas"]) and lote["listas"][g].get("playlist"):
            pid = lote["listas"][g]["playlist"]
            pl = next((p for p in BIB.lista_playlists() if p["id"] == pid), None)
            if pl is not None and item["id"] not in pl["canciones"]:
                BIB.guardar_playlist({"canciones": pl["canciones"] + [item["id"]]}, pid)
    except Exception:
        pass


def trabajador():
    while True:
        lote_id = COLA.get()
        with CANDADO:
            lote = LOTES.get(lote_id)
        if lote:
            try:
                procesar(lote)
            except Exception as e:  # noqa: BLE001
                lote["estado"] = "terminado"
                lote["resumen"] = "Error inesperado: " + str(e)[:200]


def abrir_carpeta(ruta):
    sistema = platform.system()
    if sistema == "Windows":
        os.startfile(ruta)  # type: ignore[attr-defined]
    elif sistema == "Darwin":
        subprocess.Popen(["open", ruta])
    else:
        subprocess.Popen(["xdg-open", ruta])


def separar_urls(texto):
    vistos, urls = set(), []
    for parte in re.split(r"[\s,;]+", texto or ""):
        parte = parte.strip()
        if not parte:
            continue
        if re.match(r"^spotify:(track|playlist|album):", parte, re.I):
            pass
        elif not re.match(r"^https?://", parte, re.I):
            if re.match(r"^(www\.|m\.|music\.)?(youtube\.com|youtu\.be|open\.spotify\.com|apple\.com)/", parte, re.I):
                parte = "https://" + parte
            else:
                continue
        if parte not in vistos:
            vistos.add(parte)
            urls.append(parte)
    return urls


def ip_local():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("192.168.1.1", 80))  # no envía nada; sólo elige la interfaz de la red local
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return None


TIPOS = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
         ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".json": "application/json"}
# Lo único que el celular puede pedir por Wi-Fi: la página para pasar música y el ZIP.
PERMITIDO_RED = re.compile(r"^/(celular|celular\.html|app\.css|icons/[a-z0-9-]+\.png|api/exportar(/[0-9a-f]{12})?|api/celular)$")


class Manejador(BaseHTTPRequestHandler):
    server_version = "Yureval"
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def _local(self):
        return self.client_address[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")

    def _cabeceras(self, codigo, tipo, largo, extra=None):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(largo))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()

    def _json(self, datos, codigo=200):
        cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self._cabeceras(codigo, "application/json; charset=utf-8", len(cuerpo))
        self.wfile.write(cuerpo)

    def _origen_ok(self):
        # Solo aceptar cambios que vengan de la propia app, abierta en esta computadora.
        if not self._local():
            return False
        origen = self.headers.get("Origin")
        if origen is None:
            return True
        return urlparse(origen).hostname in ("127.0.0.1", "localhost")

    def _lote(self, lote_id):
        with CANDADO:
            return LOTES.get(lote_id)

    def _cuerpo_json(self):
        largo = int(self.headers.get("Content-Length") or 0)
        try:
            return json.loads(self.rfile.read(min(largo, 2_000_000)) or b"{}")
        except ValueError:
            return None

    @staticmethod
    def _disposicion(nombre):
        ascii_ = re.sub(r"[^A-Za-z0-9 ._()-]", "_", nombre) or "archivo"
        return {"Content-Disposition": f"attachment; filename=\"{ascii_}\"; filename*=UTF-8''" + quote(nombre)}

    def _archivo_en_trozos(self, ruta, tipo, extra=None, borrar=False):
        try:
            tam = os.path.getsize(ruta)
            self._cabeceras(200, tipo, tam, extra)
            with open(ruta, "rb") as f:
                shutil.copyfileobj(f, self.wfile, 1024 * 1024)
        finally:
            if borrar:
                try:
                    os.remove(ruta)
                except OSError:
                    pass

    def _audio(self, cid):
        ruta = BIB.ruta(cid)
        if not ruta or not os.path.isfile(ruta):
            return self._json({"error": "No existe"}, 404)
        tam = os.path.getsize(ruta)
        rango = self.headers.get("Range")
        ini, fin = 0, tam - 1
        m = re.match(r"bytes=(\d*)-(\d*)", rango or "")
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                ini = int(m.group(1))
                fin = int(m.group(2)) if m.group(2) else tam - 1
            else:
                ini = max(0, tam - int(m.group(2)))
            fin = min(fin, tam - 1)
            if ini > fin:
                self._cabeceras(416, "text/plain", 0, {"Content-Range": f"bytes */{tam}"})
                return
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {ini}-{fin}/{tam}")
        else:
            self.send_response(200)
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(fin - ini + 1))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        with open(ruta, "rb") as f:
            f.seek(ini)
            falta = fin - ini + 1
            while falta > 0:
                trozo = f.read(min(1024 * 512, falta))
                if not trozo:
                    break
                self.wfile.write(trozo)
                falta -= len(trozo)

    def do_GET(self):
        ruta = unquote(urlparse(self.path).path)
        if ruta == "/celular":
            ruta = "/celular.html"
        if not self._local():
            consulta = urlparse(self.path).query
            clave = re.search(r"(?:^|&)k=([A-Za-z0-9_-]+)", consulta or "")
            libre = ruta in ("/app.css",) or ruta.startswith("/icons/")
            if not PERMITIDO_RED.match(ruta) or (not libre and (not clave or clave.group(1) != CLAVE)):
                return self._json({"error": "Solo disponible en la computadora de Yureval"}, 403)
        try:
            return self._get(ruta)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def _stream(self, vid, modo="audio"):
        import urllib.error
        import urllib.request
        rango = self.headers.get("Range")
        resp = s = None
        # YouTube suele negar (403) una dirección recién creada durante un par de segundos:
        # se reintenta la misma dirección con pausas y, al final, se pide una nueva.
        for intento in range(4):
            if intento in (1, 2):
                time.sleep(1.5 * intento)
            try:
                s = resolver_stream(vid, forzar=intento == 3, modo=modo)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": mensaje_error(e)}, 502)
            h = dict(s["cabeceras"])
            if rango:
                h["Range"] = rango
            try:
                resp = urllib.request.urlopen(urllib.request.Request(s["url"], headers=h), timeout=30)
                break
            except urllib.error.HTTPError as e:
                if e.code == 416:
                    return self._cabeceras(416, "text/plain", 0)
                if intento < 3 and e.code in (403, 404, 410):
                    continue
                return self._json({"error": f"YouTube no entregó el audio ({e.code})."}, 502)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": mensaje_error(e)}, 502)
        if resp is None:
            return self._json({"error": "YouTube no entregó el audio."}, 502)
        with resp:
            self.send_response(resp.status)
            self.send_header("Content-Type", s["tipo"])
            self.send_header("Accept-Ranges", "bytes")
            for k in ("Content-Length", "Content-Range"):
                if resp.headers.get(k):
                    self.send_header(k, resp.headers[k])
            if not resp.headers.get("Content-Length"):
                self.close_connection = True
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            while True:
                trozo = resp.read(64 * 1024)
                if not trozo:
                    break
                self.wfile.write(trozo)

    def _consulta(self, k):
        return (parse_qs(urlparse(self.path).query).get(k) or [""])[0]

    def _get(self, ruta):
        if ruta == "/api/info" and getattr(self, "remoto", False):
            return self._json({"ok": True, "app": "Yureval", "remoto": True, "voz": hay_voz()})
        m = re.fullmatch(r"/api/stream/([A-Za-z0-9_-]{11})", ruta)
        if m:
            return self._stream(m.group(1))
        m = re.fullmatch(r"/api/video/([A-Za-z0-9_-]{11})", ruta)
        if m:
            return self._stream(m.group(1), "video")
        m = re.fullmatch(r"/api/precargar/([A-Za-z0-9_-]{11})", ruta)
        if m:
            precargar(m.group(1), "video" if self._consulta("modo") == "video" else "audio")
            return self._json({"ok": True})
        if ruta == "/api/voz":
            try:
                audio = voz_natural(self._consulta("t"))
            except Exception as e:  # noqa: BLE001
                return self._json({"error": mensaje_error(e)}, 503)
            self._cabeceras(200, "audio/mpeg", len(audio), {"Cache-Control": "max-age=86400"})
            return self.wfile.write(audio)
        if ruta == "/api/videos":
            q = self._consulta("q").strip()[:300]
            try:
                return self._json(buscar_videos_completo(q) if q else {"canal": None, "videos": []})
            except Exception as e:  # noqa: BLE001
                return self._json({"error": mensaje_error(e)}, 502)
        m = re.fullmatch(r"/api/cancion/([0-9a-f]{16})", ruta)
        if m:
            BIB.escanear()
            with BIB.candado:
                c = BIB.canciones.get(m.group(1))
                c = {k: v for k, v in c.items() if k != "ruta"} if c else None
            return self._json(c) if c else self._json({"error": "No existe"}, 404)
        m = re.fullmatch(r"/api/playlists/([0-9a-f]{12})/portada", ruta)
        if m:
            datos, mime = BIB.portada_playlist(m.group(1))
            if not datos:
                return self._json({"error": "Sin portada"}, 404)
            self._cabeceras(200, mime, len(datos), {"Cache-Control": "max-age=60"})
            return self.wfile.write(datos)
        if ruta == "/api/remoto":
            return self._json(dict(TUNEL.info() if TUNEL else {"estado": "apagado", "codigo": CODIGO},
                                   app_celular=APP_CELULAR))
        if ruta == "/api/info":
            ip = ip_local()
            return self._json({"ok": True, "app": "Yureval", "carpeta": str(DESTINO),
                               "ffmpeg": bool(FFMPEG), "yt_dlp": yt_dlp.version.__version__,
                               "red": f"http://{ip}:{PUERTO_REAL}/celular?k={CLAVE}" if ip and RED else None,
                               "app_celular": APP_CELULAR, "duplicados": avisar_duplicados(), "voz": hay_voz()})
        if ruta == "/api/biblioteca":
            return self._json(BIB.lista())
        if ruta == "/api/playlists":
            return self._json({"playlists": BIB.lista_playlists()})
        if ruta == "/api/buscar":
            q = re.search(r"(?:^|&)q=([^&]*)", urlparse(self.path).query or "")
            q = unquote(q.group(1).replace("+", " ")).strip() if q else ""
            if not q:
                return self._json({"canciones": [], "videos": [], "errores": []})
            return self._json(buscar(q[:200]))
        if ruta == "/api/celular":
            return self._json({"playlists": [
                {"id": p["id"], "nombre": p["nombre"], "canciones": len(BIB.canciones_de(p))}
                for p in BIB.lista_playlists()], "total": len(BIB.lista()["canciones"]),
                "app_celular": APP_CELULAR})
        m = re.fullmatch(r"/api/audio/([0-9a-f]{16})", ruta)
        if m:
            return self._audio(m.group(1))
        m = re.fullmatch(r"/api/portada/([0-9a-f]{16})", ruta)
        if m:
            datos, mime = BIB.portada(m.group(1))
            if not datos:
                return self._json({"error": "Sin portada"}, 404)
            self._cabeceras(200, mime, len(datos), {"Cache-Control": "max-age=60"})
            return self.wfile.write(datos)
        m = re.fullmatch(r"/api/exportar(?:/([0-9a-f]{12}))?", ruta)
        if m:
            try:
                tmp, nombre = BIB.exportar(m.group(1))
            except KeyError:
                return self._json({"error": "No existe esa playlist"}, 404)
            return self._archivo_en_trozos(tmp, "application/zip", self._disposicion(nombre), borrar=True)
        m = re.fullmatch(r"/api/lote/([0-9a-f]{12})", ruta)
        if m:
            lote = self._lote(m.group(1))
            return self._json(resumen_lote(lote)) if lote else self._json({"error": "No existe"}, 404)
        m = re.fullmatch(r"/api/lote/([0-9a-f]{12})/zip", ruta)
        if m:
            return self._zip(m.group(1))
        m = re.fullmatch(r"/api/lote/([0-9a-f]{12})/archivo/(\d+)", ruta)
        if m:
            return self._archivo(m.group(1), int(m.group(2)))
        if ruta in ("/", ""):
            ruta = "/index.html"
        archivo = (WEB / ruta.lstrip("/")).resolve()
        if WEB.resolve() not in archivo.parents or not archivo.is_file():
            return self._json({"error": "No encontrado"}, 404)
        datos = archivo.read_bytes()
        self._cabeceras(200, TIPOS.get(archivo.suffix, "application/octet-stream"), len(datos))
        self.wfile.write(datos)

    def _archivo(self, lote_id, n):
        lote = self._lote(lote_id)
        if not lote or n >= len(lote["items"]) or not lote["items"][n]["archivo"]:
            return self._json({"error": "No existe"}, 404)
        ruta = Path(lote["carpeta"]) / lote["items"][n]["archivo"]
        if not ruta.is_file():
            return self._json({"error": "El archivo ya no está en la carpeta"}, 404)
        self._archivo_en_trozos(str(ruta), "audio/mpeg", self._disposicion(ruta.name))

    def _zip(self, lote_id):
        lote = self._lote(lote_id)
        if not lote:
            return self._json({"error": "No existe"}, 404)
        carpeta = Path(lote["carpeta"])
        mp3s = sorted(p for p in carpeta.glob("*.mp3") if p.is_file())
        if not mp3s:
            return self._json({"error": "Todavía no hay audios en este lote"}, 404)
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED, allowZip64=True) as z:
            for p in mp3s:
                z.write(p, arcname=f"{carpeta.name}/{p.name}")
        datos = buf.getvalue()
        self._cabeceras(200, "application/zip", len(datos), self._disposicion(carpeta.name + ".zip"))
        self.wfile.write(datos)

    def do_DELETE(self):
        if not self._origen_ok():
            return self._json({"error": "No permitido"}, 403)
        ruta = urlparse(self.path).path
        try:
            m = re.fullmatch(r"/api/cancion/([0-9a-f]{16})", ruta)
            if m:
                BIB.eliminar(m.group(1))
                return self._json({"ok": True})
            m = re.fullmatch(r"/api/playlists/([0-9a-f]{12})", ruta)
            if m:
                BIB.borrar_playlist(m.group(1))
                return self._json({"ok": True})
            m = re.fullmatch(r"/api/playlists/([0-9a-f]{12})/portada", ruta)
            if m:
                return self._json(BIB.quitar_portada_playlist(m.group(1)))
        except KeyError:
            return self._json({"error": "No existe"}, 404)
        except OSError as e:
            return self._json({"error": "No pude borrar el archivo: " + str(e)}, 500)
        return self._json({"error": "No encontrado"}, 404)

    def do_POST(self):
        if not self._origen_ok():
            return self._json({"error": "No permitido"}, 403)
        try:
            return self._post(urlparse(self.path).path)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def _crudo(self, maximo):
        largo = int(self.headers.get("Content-Length") or 0)
        if largo <= 0 or largo > maximo:
            return None
        return self.rfile.read(largo)

    def _post(self, ruta):
        m = re.fullmatch(r"/api/playlists/([0-9a-f]{12})/portada", ruta)
        if m:
            img = self._crudo(12_000_000)
            if img is None:
                return self._json({"error": "La imagen está vacía o pesa más de 12 MB."}, 400)
            try:
                return self._json(BIB.poner_portada_playlist(m.group(1), img))
            except KeyError:
                return self._json({"error": "No existe esa playlist"}, 404)
            except ValueError as e:
                return self._json({"error": str(e)}, 400)
        if ruta == "/api/migrar/leer":
            datos = self._crudo(400_000_000)
            if datos is None:
                return self._json({"error": "El archivo está vacío o es demasiado grande."}, 400)
            nombre = unquote(self.headers.get("X-Nombre") or "") or self._consulta("nombre") or "lista.txt"
            try:
                listas = migrar.leer(nombre, datos)
            except Exception:  # noqa: BLE001
                listas = []
            if not listas:
                return self._json({"error": f"No encontré canciones en “{nombre}”. Revisa que sea el archivo que exporta "
                                            "Spotify, Apple Music o YouTube Music."}, 400)
            token = uuid.uuid4().hex[:12]
            with CANDADO:
                MIGRACIONES[token] = listas
                for k in list(MIGRACIONES)[:-20]:
                    MIGRACIONES.pop(k, None)
            def ejemplo(c):
                return c.get("titulo") or c.get("url") if "url" in c else (
                    (", ".join(c["artistas"]) + " - " if c["artistas"] else "") + c["titulo"])
            return self._json({"token": token, "listas": [
                {"nombre": l["nombre"], "total": len(l["canciones"]),
                 "ejemplos": [ejemplo(c) for c in l["canciones"][:4]]} for l in listas]})
        if ruta == "/api/subir":
            largo = int(self.headers.get("Content-Length") or 0)
            if largo <= 0 or largo > 1_500_000_000:
                return self._json({"error": "Archivo vacío o demasiado grande"}, 400)
            nombre = unquote(self.headers.get("X-Nombre") or "audio.mp3")
            datos = self.rfile.read(largo)
            if not (datos[:3] == b"ID3" or (len(datos) > 1 and datos[0] == 0xFF and datos[1] & 0xE0 == 0xE0)):
                return self._json({"error": "Ese archivo no es un MP3"}, 400)
            return self._json({"id": BIB.subir(nombre, datos)})
        datos = self._cuerpo_json()
        if datos is None:
            return self._json({"error": "Datos inválidos"}, 400)
        try:
            if ruta == "/api/escuchar":
                return self._json(preparar_escucha(datos))
            if ruta == "/api/relacionadas":
                sem = limpiar_cancion(datos.get("cancion")) or {}
                excl = [str(x)[:300] for x in (datos.get("excluir") or [])][:500]
                vid = str(datos.get("vid") or "")
                return self._json({"canciones": relacionadas(sem, excl, vid if VID_RE.match(vid) else None)})
            if ruta == "/api/migrar":
                with CANDADO:
                    listas = MIGRACIONES.get(str(datos.get("token") or ""))
                if not listas:
                    return self._json({"error": "Vuelve a elegir el archivo."}, 400)
                elegidas = [i for i in datos.get("elegidas") or [] if isinstance(i, int) and 0 <= i < len(listas)]
                if not elegidas:
                    return self._json({"error": "Elige al menos una lista."}, 400)
                kbps = str(datos.get("kbps", "320"))
                kbps = kbps if kbps in BITRATES else "320"
                items, lst = [], []
                for i in elegidas:
                    l = listas[i]
                    pl = BIB.guardar_playlist({"nombre": l["nombre"], "canciones": []})
                    g = len(lst)
                    lst.append({"nombre": l["nombre"], "playlist": pl["id"]})
                    for c in l["canciones"]:
                        if len(items) >= 5000:
                            break
                        if "url" in c:
                            items.append(nuevo_item(c["url"], c.get("titulo") or "", g))
                        else:
                            cc = limpiar_cancion(c)
                            if cc:
                                items.append(nuevo_item("cancion:" + cc["titulo"], "", g, cc))
                if not items:
                    return self._json({"error": "Esas listas no tienen canciones."}, 400)
                lote = nuevo_lote(None, kbps, items=items, listas=lst, prefijo="Migración")
                return self._json(resumen_lote(lote))
            if ruta == "/api/remoto/nuevo-codigo":
                return self._json(cambiar_codigo())
            if ruta == "/api/lote":
                urls = separar_urls(datos.get("enlaces", ""))
                if not urls:
                    return self._json({"error": "No encontré enlaces válidos. Pega uno por línea."}, 400)
                if len(urls) > 200:
                    return self._json({"error": "Máximo 200 enlaces por lote."}, 400)
                kbps = str(datos.get("kbps", "320"))
                if kbps not in BITRATES:
                    kbps = "320"
                return self._json(nuevo_lote(urls, kbps))
            if ruta == "/api/descargar":
                kbps = str(datos.get("kbps", "320"))
                kbps = kbps if kbps in BITRATES else "320"
                listas = []
                if not getattr(self, "remoto", False):
                    nueva = str(datos.get("nueva") or "").strip()
                    pid = str(datos.get("playlist") or "")
                    pl = None
                    if nueva:
                        pl = BIB.guardar_playlist({"nombre": nueva[:120], "canciones": []})
                    elif re.fullmatch(r"[0-9a-f]{12}", pid):
                        pl = next((p for p in BIB.lista_playlists() if p["id"] == pid), None)
                        if not pl:
                            return self._json({"error": "Esa playlist ya no existe."}, 404)
                    if pl:
                        listas = [{"nombre": pl["nombre"], "playlist": pl["id"], "fija": True}]
                cancion = limpiar_cancion(datos.get("cancion"))
                if cancion:
                    items = [nuevo_item("cancion:" + cancion["titulo"], "", 0 if listas else None, cancion)]
                else:
                    urls = separar_urls(str(datos.get("url", "")))
                    if not urls:
                        return self._json({"error": "Falta la canción o el enlace."}, 400)
                    items = [nuevo_item(urls[0], "", 0 if listas else None)]
                return self._json(nuevo_lote(None, kbps, items=items, listas=listas))
            m = re.fullmatch(r"/api/lote/([0-9a-f]{12})/(detener|reanudar|descartar)", ruta)
            if m:
                try:
                    return self._json(resumen_lote(controlar_lote(m.group(1), m.group(2))))
                except KeyError:
                    return self._json({"error": "No existe"}, 404)
            m = re.fullmatch(r"/api/lote/([0-9a-f]{12})/abrir", ruta)
            if m:
                lote = self._lote(m.group(1))
                if not lote:
                    return self._json({"error": "No existe"}, 404)
                abrir_carpeta(lote["carpeta"])
                return self._json({"ok": True})
            if ruta == "/api/abrir-carpeta":
                abrir_carpeta(str(DESTINO))
                return self._json({"ok": True})
            m = re.fullmatch(r"/api/cancion/([0-9a-f]{16})", ruta)
            if m:
                BIB.editar(m.group(1), datos)
                return self._json({"ok": True})
            if ruta == "/api/playlists":
                return self._json(BIB.guardar_playlist(datos))
            if ruta == "/api/playlists/por-genero":
                return self._json({"creadas": BIB.playlists_por_genero()})
            m = re.fullmatch(r"/api/playlists/([0-9a-f]{12})", ruta)
            if m:
                return self._json(BIB.guardar_playlist(datos, m.group(1)))
            if ruta == "/api/buscar-generos":
                BIB.reintentar_generos()
                return self._json({"ok": True})
        except KeyError:
            return self._json({"error": "No existe"}, 404)
        except Exception as e:  # noqa: BLE001
            return self._json({"error": str(e)[:300]}, 500)
        return self._json({"error": "No encontrado"}, 404)


def nuevo_lote(urls, kbps, cancion=None, items=None, listas=None, prefijo="Descargas"):
    momento = datetime.now().strftime("%Y-%m-%d %H-%M-%S")
    carpeta = DESTINO / f"{prefijo} {momento}"
    n = 2
    while carpeta.exists():
        carpeta = DESTINO / f"{prefijo} {momento} ({n})"
        n += 1
    carpeta.mkdir(parents=True, exist_ok=True)
    lote = {"id": uuid.uuid4().hex[:12], "carpeta": str(carpeta), "kbps": kbps,
            "estado": "en cola", "creado": time.time(), "listas": listas or [], "items": items or [nuevo_item(u) for u in urls]}
    if cancion:
        lote["items"][0] = nuevo_item(lote["items"][0]["url"], "", None, cancion)
    with CANDADO:
        LOTES[lote["id"]] = lote
    COLA.put(lote["id"])
    return lote


def resumen_lote(lote):
    """El lote sin los datos internos de cada canción (las migraciones pueden traer miles)."""
    return dict(lote, ahora=time.time(), items=[{k: v for k, v in it.items() if k != "cancion"} for it in lote["items"]])


MIGRACIONES = {}

# ---------------- acceso del celular por internet ----------------
REMOTO_GET = re.compile(r"^/api/(info|buscar|videos|voz|biblioteca|playlists|stream/[A-Za-z0-9_-]{11}|video/[A-Za-z0-9_-]{11}|precargar/[A-Za-z0-9_-]{11}|audio/[0-9a-f]{16}|"
                        r"portada/[0-9a-f]{16}|cancion/[0-9a-f]{16}|lote/[0-9a-f]{12}|playlists/[0-9a-f]{12}/portada)$")
REMOTO_POST = re.compile(r"^/api/(escuchar|relacionadas|descargar|lote|migrar|migrar/leer|lote/[0-9a-f]{12}/(?:detener|reanudar|descartar))$")
CODIGO = ""
TUNEL = None
FALLOS = []


def _limpio(c):
    return re.sub(r"[^A-Z0-9]", "", str(c or "").upper())


def _archivos_codigo():
    return [DESTINO / ".yureval-codigo", DESTINO / ".yureval" / "codigo-respaldo"]


def _guardar_codigo(c):
    """Se guarda en dos archivos y de forma segura: un apagón a medio guardar no lo cambia."""
    for ruta in _archivos_codigo():
        try:
            ruta.parent.mkdir(parents=True, exist_ok=True)
            tmp = ruta.with_name(ruta.name + ".tmp")
            with open(tmp, "w", encoding="utf-8") as f:
                f.write(c)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, ruta)
        except OSError:
            pass


def leer_codigo():
    validos = []
    for ruta in _archivos_codigo():
        try:
            c = ruta.read_text(encoding="utf-8", errors="ignore").strip()
            if len(_limpio(c)) == 12:
                validos.append(c)
        except OSError:
            pass
    if validos:
        if len(validos) < 2 or validos[0] != validos[1]:
            _guardar_codigo(validos[0])  # repara el archivo que falte o esté dañado
        return validos[0]
    c = nuevo_codigo()
    _guardar_codigo(c)
    return c


def cambiar_codigo():
    global CODIGO
    CODIGO = nuevo_codigo()
    _guardar_codigo(CODIGO)
    if TUNEL:
        TUNEL.codigo = CODIGO
        if TUNEL.url:
            TUNEL._publicar()
    return TUNEL.info() if TUNEL else {"codigo": CODIGO}


class ManejadorRemoto(Manejador):
    """Atiende al celular por el túnel: solo buscar, escuchar y descargar, y siempre con el código."""
    remoto = True

    def _local(self):
        return False

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Range, X-Nombre")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Expose-Headers", "Content-Length, Content-Range")
        super().end_headers()

    def _clave_ok(self):
        import secrets as _s
        ok = _s.compare_digest(_limpio(self._consulta("k")).encode(), _limpio(CODIGO).encode())
        if not ok:
            ahora = time.time()
            FALLOS[:] = [t for t in FALLOS if t > ahora - 600] + [ahora]
            time.sleep(min(3.0, 0.3 * len(FALLOS)))
        return ok

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self):
        ruta = unquote(urlparse(self.path).path)
        if not REMOTO_GET.match(ruta):
            return self._json({"error": "No disponible"}, 404)
        if not self._clave_ok():
            return self._json({"error": "El código de conexión no es correcto."}, 403)
        try:
            return self._get(ruta)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def do_POST(self):
        ruta = urlparse(self.path).path
        if not REMOTO_POST.match(ruta):
            return self._json({"error": "No disponible"}, 404)
        if not self._clave_ok():
            return self._json({"error": "El código de conexión no es correcto."}, 403)
        try:
            return self._post(ruta)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def do_DELETE(self):
        return self._json({"error": "No disponible"}, 404)


APP_CELULAR = os.environ.get("YUREVAL_APP_CELULAR", "https://aldeano-script.github.io/Yureval/")
RED = os.environ.get("YUREVAL_SOLO_LOCAL") != "1"
PUERTO_REAL = PUERTO
BIB = None
DUPLICADOS = []  # copias repetidas que se borraron al abrir Yureval (se avisan una vez)
CLAVE = ""


def clave_red():
    ruta = DESTINO / ".yureval-clave"
    try:
        c = ruta.read_text().strip()
        if re.fullmatch(r"[A-Za-z0-9_-]{16,}", c):
            return c
    except OSError:
        pass
    import secrets
    c = secrets.token_urlsafe(12)
    try:
        ruta.write_text(c)
    except OSError:
        pass
    return c


def iniciar_remoto():
    """Puerto solo para el celular (en esta computadora) y el túnel seguro de internet hacia él."""
    global TUNEL
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", 0), ManejadorRemoto)
    except OSError:
        return
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    TUNEL = Tunel(Path(os.environ.get("YUREVAL_HERRAMIENTAS") or (AQUI / ".herramientas")), srv.server_address[1], CODIGO, AGENTE)
    TUNEL.iniciar()


def avisar_duplicados():
    lista = list(DUPLICADOS)
    DUPLICADOS.clear()
    return lista


def quitar_duplicados():
    try:
        borradas = BIB.limpiar_duplicados()
    except Exception as e:  # no impide abrir Yureval
        print("  No pude revisar las canciones repetidas:", e)
        return
    DUPLICADOS.extend(borradas)
    for b in borradas:
        print(f"  Copia repetida eliminada: {b['archivo']}  (se queda {b['queda']})")


def main():
    global BIB, PUERTO_REAL, CLAVE, CODIGO
    DESTINO.mkdir(parents=True, exist_ok=True)
    CLAVE = clave_red()
    CODIGO = leer_codigo()
    BIB = Biblioteca(DESTINO)
    quitar_duplicados()
    _cargar_elegidos()
    for _ in range(2):  # dos descargas a la vez: una canción suelta no espera a una playlist larga
        threading.Thread(target=trabajador, daemon=True).start()
    servidor = None
    anfitrion = "0.0.0.0" if RED else "127.0.0.1"
    for puerto in range(PUERTO, PUERTO + 20):
        try:
            servidor = ThreadingHTTPServer((anfitrion, puerto), Manejador)
            break
        except OSError:
            continue
    if not servidor:
        sys.exit("No encontré un puerto libre para abrir Yureval.")
    servidor.daemon_threads = True
    PUERTO_REAL = servidor.server_address[1]
    if os.environ.get("YUREVAL_SIN_TUNEL") != "1":
        iniciar_remoto()
    url = f"http://127.0.0.1:{PUERTO_REAL}/"
    print("")
    print("  Yureval está abierto en: " + url)
    print("  Tu música está en:       " + str(DESTINO))
    ip = ip_local()
    if RED and ip:
        print(f"  Para pasar música al celular (misma red Wi-Fi): http://{ip}:{PUERTO_REAL}/celular?k={CLAVE}")
    print("  Para cerrar Yureval, cierra esta ventana (o pulsa Ctrl+C).")
    print("")
    if not os.environ.get("YUREVAL_SIN_NAVEGADOR"):
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
