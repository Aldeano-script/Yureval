"""Yureval como app de escritorio (Windows): abre Yureval en su propia ventana, sin navegador.

Es lo que se empaqueta en el instalador (Yureval.exe). Funciona sin internet para escuchar tu música;
buscar y descargar sí necesitan internet.
"""
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

DATOS = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / ".local" / "share")) / "Yureval"
DATOS.mkdir(parents=True, exist_ok=True)
PRUEBA = "--prueba" in sys.argv

# En la app sin consola no hay dónde escribir: todo va a un registro.
if getattr(sys, "frozen", False) or PRUEBA:
    try:
        _log = open(DATOS / "yureval.log", "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stderr = _log
    except OSError:
        pass
print(f"\n===== Yureval {time.strftime('%Y-%m-%d %H:%M:%S')} =====")

# Las herramientas que se bajan solas (el túnel para el celular) van a una carpeta donde sí se puede escribir.
os.environ.setdefault("YUREVAL_HERRAMIENTAS", str(DATOS / "herramientas"))
os.environ["YUREVAL_SIN_NAVEGADOR"] = "1"
if PRUEBA:
    os.environ["YUREVAL_SIN_TUNEL"] = "1"

# Ningún programa de ayuda (ffmpeg, el túnel) abre ventanas negras.
if os.name == "nt":
    _Popen = subprocess.Popen

    class _PopenOculto(_Popen):
        def __init__(self, *a, **k):
            k["creationflags"] = k.get("creationflags", 0) | 0x08000000  # CREATE_NO_WINDOW
            super().__init__(*a, **k)

    subprocess.Popen = _PopenOculto
    try:  # el icono de la barra de tareas es el de Yureval (y se puede anclar)
        import ctypes
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("Yureval.App")
    except Exception:
        pass


def _version(v):
    try:
        return tuple(int(x) for x in str(v).split(".")[:4])
    except ValueError:
        return (0,)


def actualizar_ytdlp():
    """YouTube cambia seguido y yt-dlp se actualiza para seguir funcionando. Como el instalador trae una
    versión fija, al abrir Yureval se baja la más nueva (si hay internet) y se usa en lugar de la incluida."""
    destino = DATOS / "componentes"
    marca = destino / "yt_dlp.version"
    try:
        import yt_dlp.version as incluida
        base = incluida.__version__
    except Exception:
        base = "0"
    actual = marca.read_text().strip() if marca.exists() and (destino / "yt_dlp").exists() else base
    if PRUEBA:
        return
    try:
        with urllib.request.urlopen("https://pypi.org/pypi/yt-dlp/json", timeout=6) as r:
            info = json.load(r)
        nueva = info["info"]["version"]
        if _version(nueva) > _version(actual) and _version(nueva) > _version(base):
            rueda = next(u for u in info["urls"] if u["filename"].endswith("py3-none-any.whl"))
            with urllib.request.urlopen(rueda["url"], timeout=60) as r:
                datos = r.read()
            tmp = destino.with_name("componentes-nuevo")
            if tmp.exists():
                import shutil
                shutil.rmtree(tmp, ignore_errors=True)
            with zipfile.ZipFile(__import__("io").BytesIO(datos)) as z:
                for n in z.namelist():
                    if n.startswith("yt_dlp/"):
                        z.extract(n, tmp)
            (tmp / "yt_dlp.version").write_text(nueva)
            import shutil
            shutil.rmtree(destino, ignore_errors=True)
            tmp.rename(destino)
            print("yt-dlp actualizado a", nueva)
    except Exception as e:  # sin internet o PyPI no responde: se usa la que ya hay
        print("No pude revisar si hay un yt-dlp más nuevo:", e)


REPO = "Aldeano-script/Yureval"
ARCHIVOS_APP = ("yureval.py", "biblioteca.py", "migrar.py", "tunel.py")


def actualizar_codigo():
    """Yureval se actualiza solo: si hay una versión nueva en GitHub, baja su código (no la música ni tus datos)
    y la usa desde la próxima vez que se abre... o desde ahora, si se bajó al arrancar."""
    destino = DATOS / "codigo"
    marca = destino / "VERSION-SHA"
    actual = marca.read_text().strip() if marca.exists() else ""
    if PRUEBA or os.environ.get("YUREVAL_SIN_ACTUALIZAR") == "1":
        return
    try:
        req = urllib.request.Request(f"https://api.github.com/repos/{REPO}/commits/main",
                                     headers={"Accept": "application/vnd.github.sha", "User-Agent": "Yureval"})
        with urllib.request.urlopen(req, timeout=6) as r:
            sha = r.read().decode().strip()
        if not sha or sha == actual or len(sha) != 40:
            return
        with urllib.request.urlopen(f"https://codeload.github.com/{REPO}/zip/{sha}", timeout=60) as r:
            datos = r.read()
        import io
        import py_compile
        import shutil
        tmp = DATOS / "codigo-nuevo"
        shutil.rmtree(tmp, ignore_errors=True)
        with zipfile.ZipFile(io.BytesIO(datos)) as z:
            raiz = z.namelist()[0].split("/")[0] + "/"
            for n in z.namelist():
                rel = n[len(raiz):]
                if not rel or n.endswith("/"):
                    continue
                if rel in ARCHIVOS_APP or rel.startswith("web/"):
                    ruta = tmp / rel
                    ruta.parent.mkdir(parents=True, exist_ok=True)
                    ruta.write_bytes(z.read(n))
        for f in ARCHIVOS_APP:  # si algo viene roto, se queda la versión que ya funcionaba
            py_compile.compile(str(tmp / f), doraise=True, cfile=str(tmp / "__pycache__" / (f + "c")))
        if not (tmp / "web" / "index.html").exists():
            raise RuntimeError("falta la página")
        (tmp / "VERSION-SHA").write_text(sha)
        viejo = DATOS / "codigo-viejo"
        shutil.rmtree(viejo, ignore_errors=True)
        if destino.exists():
            destino.rename(viejo)
        tmp.rename(destino)
        shutil.rmtree(viejo, ignore_errors=True)
        print("Yureval actualizado a", sha[:7])
    except Exception as e:
        print("No pude revisar si hay una versión nueva de Yureval:", e)


def ya_abierto():
    """Si Yureval ya está abierto (otra ventana o la versión de siempre), su dirección."""
    for puerto in [8777 + i for i in range(20)] + [8765]:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{puerto}/api/info", timeout=0.4) as r:
                if json.load(r).get("app") == "Yureval":
                    return f"http://127.0.0.1:{puerto}/"
        except Exception:
            continue
    return None


def arrancar_servidor():
    actualizar_ytdlp()
    actualizar_codigo()
    if (DATOS / "componentes" / "yt_dlp").exists():
        sys.path.insert(0, str(DATOS / "componentes"))
    nuevo = DATOS / "codigo"
    if all((nuevo / f).exists() for f in ARCHIVOS_APP) and (nuevo / "web" / "index.html").exists():
        # la versión más nueva, bajada de GitHub (va antes que la que trae el instalador)
        try:
            import importlib.util
            for nombre in ("biblioteca", "migrar", "tunel", "yureval"):
                spec = importlib.util.spec_from_file_location(nombre, nuevo / (nombre + ".py"))
                mod = importlib.util.module_from_spec(spec)
                sys.modules[nombre] = mod
                spec.loader.exec_module(mod)
        except Exception as e:
            print("La versión nueva no arrancó; uso la del instalador:", e)
            for nombre in ("biblioteca", "migrar", "tunel", "yureval"):
                sys.modules.pop(nombre, None)
    import yureval
    print("Código de Yureval en uso:", yureval.__file__)
    hilo = threading.Thread(target=yureval.main, daemon=True)
    hilo.start()
    for _ in range(600):
        if yureval.BIB is not None:
            try:
                url = f"http://127.0.0.1:{yureval.PUERTO_REAL}/"
                with urllib.request.urlopen(url + "api/info", timeout=1) as r:
                    if json.load(r).get("app") == "Yureval":
                        return url, yureval
            except Exception:
                pass
        if not hilo.is_alive():
            break
        time.sleep(0.2)
    raise RuntimeError("Yureval no pudo arrancar. Revisa " + str(DATOS / "yureval.log"))


def prueba():
    """Revisión rápida para el instalador: arranca, contesta y encuentra ffmpeg y deno."""
    url, yureval = arrancar_servidor()
    with urllib.request.urlopen(url + "api/info", timeout=5) as r:
        info = json.load(r)
    with urllib.request.urlopen(url, timeout=5) as r:
        pagina = r.read().decode("utf-8", "replace")
    ok = (bool(info.get("ffmpeg")) and "Yureval" in pagina and bool(yureval.JS.get("deno", {}).get("path"))
          and bool(info.get("voz")))  # la voz natural de DJ Nutri viene incluida
    resultado = {"ok": ok, "info": info, "js": yureval.JS}
    (DATOS / "prueba.json").write_text(json.dumps(resultado, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(resultado, ensure_ascii=False))
    os._exit(0 if ok else 1)


def ventana(url):
    try:
        import webview
        try:
            webview.settings["ALLOW_DOWNLOADS"] = True
        except Exception:
            pass
        webview.create_window("Yureval", url, width=1280, height=840, min_size=(380, 560),
                              background_color="#0d0c12", text_select=True)
        webview.start(private_mode=False, storage_path=str(DATOS / "ventana"))
        return True
    except Exception as e:
        print("No pude abrir la ventana propia:", e)
        return False


def main():
    if PRUEBA:
        return prueba()
    url = ya_abierto()
    propio = url is None
    if propio:
        url, _ = arrancar_servidor()
    if not ventana(url):
        # sin WebView2: se abre como app de Edge (o el navegador) y Yureval sigue prendido
        try:
            subprocess.Popen(["cmd", "/c", "start", "", "msedge", "--app=" + url])
        except Exception:
            import webbrowser
            webbrowser.open(url)
        if propio:
            while True:
                time.sleep(3600)
    os._exit(0)  # al cerrar la ventana se apaga Yureval (y el túnel del celular)


if __name__ == "__main__":
    main()
