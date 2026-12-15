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
import threading
import uuid
import webbrowser
import zipfile
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

AQUI = Path(__file__).resolve().parent
WEB = AQUI / "web"
DESTINO = Path(os.environ.get("YUREVAL_CARPETA") or (Path.home() / "Music" / "Yureval"))
PUERTO = int(os.environ.get("YUREVAL_PUERTO", "8777"))
BITRATES = {"320", "256", "192", "128"}

sys.path.insert(0, str(AQUI))
from biblioteca import Biblioteca, _id as id_de_rel  # noqa: E402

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
    with yt_dlp.YoutubeDL(opciones) as ydl:
        res = ydl.extract_info(f"ytsearch8:{consulta} audio", download=False) or {}
    candidatos = [e for e in res.get("entries") or [] if e and (e.get("url") or e.get("id"))]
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
             "dance version", "remix", "orchestra", "hits orchestra", "sped up", "slowed", "acoustic version")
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
        if art and art <= palabras:
            p += 2.0  # el artista que escribiste pesa más que todo lo demás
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
                "skip_download": True, "js_runtimes": JS}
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


def nuevo_item(url, titulo="", grupo=None):
    return {"url": url, "titulo": titulo, "estado": "en cola", "progreso": 0.0,
            "archivo": "", "error": "", "id": "", "grupo": grupo}


def procesar(lote):
    carpeta = Path(lote["carpeta"])
    lote["estado"] = "trabajando"
    items = lote["items"]
    i = 0
    while i < len(items):
        item = items[i]
        url = item["url"]
        sl = SPOTIFY_LISTA_RE.search(url)
        if sl or es_lista_youtube(url):
            item["estado"] = "leyendo la playlist"
            try:
                nombre, pistas = lista_spotify(sl.group(1).lower(), sl.group(2)) if sl else lista_youtube(url)
                g = len(lote["listas"])
                pl = BIB.guardar_playlist({"nombre": nombre, "canciones": []})
                lote["listas"].append({"nombre": nombre, "url": url, "playlist": pl["id"]})
                nuevos = [nuevo_item(p["url"], p["titulo"], g) for p in pistas]
                items[i:i + 1] = nuevos
                continue
            except Exception as e:  # noqa: BLE001
                item["estado"] = "error"
                item["error"] = mensaje_error(e)
                i += 1
                continue
        descargar(lote, item, carpeta)
        i += 1
    # completar en la biblioteca las playlists que venían de YouTube o Spotify, en su orden original
    BIB.escanear()
    for g, lista in enumerate(lote["listas"]):
        ids = [it["id"] for it in items if it.get("grupo") == g and it["estado"] == "listo" and it["id"]]
        try:
            BIB.guardar_playlist({"canciones": list(dict.fromkeys(ids))}, lista["playlist"])
        except KeyError:
            pass
    ok = sum(1 for it in items if it["estado"] == "listo")
    lote["estado"] = "terminado"
    lote["resumen"] = f"{ok} de {len(items)} audios listos"


def descargar(lote, item, carpeta):
    item["estado"] = "descargando"

    def progreso(d):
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
        item["progreso"] = 1.0
        item["estado"] = "listo"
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
    except Exception as e:  # noqa: BLE001
        item["estado"] = "error"
        item["error"] = mensaje_error(e)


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
            if re.match(r"^(www\.|m\.|music\.)?(youtube\.com|youtu\.be|open\.spotify\.com)/", parte, re.I):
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

    def _get(self, ruta):
        if ruta == "/api/info":
            ip = ip_local()
            return self._json({"ok": True, "app": "Yureval", "carpeta": str(DESTINO),
                               "ffmpeg": bool(FFMPEG), "yt_dlp": yt_dlp.version.__version__,
                               "red": f"http://{ip}:{PUERTO_REAL}/celular?k={CLAVE}" if ip and RED else None,
                               "app_celular": APP_CELULAR})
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
            return self._json(lote) if lote else self._json({"error": "No existe"}, 404)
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
        except KeyError:
            return self._json({"error": "No existe"}, 404)
        except OSError as e:
            return self._json({"error": "No pude borrar el archivo: " + str(e)}, 500)
        return self._json({"error": "No encontrado"}, 404)

    def do_POST(self):
        if not self._origen_ok():
            return self._json({"error": "No permitido"}, 403)
        ruta = urlparse(self.path).path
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
                c = datos.get("cancion")
                if isinstance(c, dict) and isinstance(c.get("titulo"), str) and c["titulo"].strip():
                    cancion = {"titulo": c["titulo"].strip()[:200],
                               "artistas": [str(a)[:120] for a in (c.get("artistas") or []) if a][:5],
                               "album": str(c.get("album") or "")[:200], "genero": str(c.get("genero") or "")[:80],
                               "duracion": int(c.get("duracion") or 0), "portada": str(c.get("portada") or "")[:500],
                               "album_deezer": c.get("album_deezer") if isinstance(c.get("album_deezer"), int) else None}
                    lote = nuevo_lote(["cancion:" + cancion["titulo"]], kbps, cancion=cancion)
                    return self._json(lote)
                urls = separar_urls(str(datos.get("url", "")))
                if not urls:
                    return self._json({"error": "Falta la canción o el enlace."}, 400)
                return self._json(nuevo_lote(urls[:1], kbps))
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


def nuevo_lote(urls, kbps, cancion=None):
    momento = datetime.now().strftime("%Y-%m-%d %H-%M-%S")
    carpeta = DESTINO / f"Descargas {momento}"
    n = 2
    while carpeta.exists():
        carpeta = DESTINO / f"Descargas {momento} ({n})"
        n += 1
    carpeta.mkdir(parents=True, exist_ok=True)
    lote = {"id": uuid.uuid4().hex[:12], "carpeta": str(carpeta), "kbps": kbps,
            "estado": "en cola", "listas": [], "items": [nuevo_item(u) for u in urls]}
    if cancion:
        lote["items"][0]["cancion"] = cancion
    with CANDADO:
        LOTES[lote["id"]] = lote
    COLA.put(lote["id"])
    return lote


APP_CELULAR = os.environ.get("YUREVAL_APP_CELULAR", "https://aldeano-script.github.io/Yureval/")
RED = os.environ.get("YUREVAL_SOLO_LOCAL") != "1"
PUERTO_REAL = PUERTO
BIB = None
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


def main():
    global BIB, PUERTO_REAL, CLAVE
    DESTINO.mkdir(parents=True, exist_ok=True)
    CLAVE = clave_red()
    BIB = Biblioteca(DESTINO)
    threading.Thread(target=BIB.escanear, daemon=True).start()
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
