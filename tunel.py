"""Conexión segura entre el celular y la laptop, desde cualquier lugar.

Yureval abre un túnel HTTPS gratuito de Cloudflare (cloudflared, sin cuenta) hacia un puerto que
solo atiende al celular y exige el código de conexión. La dirección del túnel cambia cada vez que
se abre Yureval, así que la laptop la publica en un canal privado de ntfy.sh cuyo nombre sale del
código: el celular solo necesita el código para encontrar su laptop.
"""
import hashlib
import json
import os
import platform
import re
import secrets
import shutil
import stat
import subprocess
import tarfile
import threading
import time
import urllib.request
from pathlib import Path

ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
BASE = "https://github.com/cloudflare/cloudflared/releases/latest/download/"
URL_RE = re.compile(r"https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com")  # api.trycloudflare.com sale en los errores: no es un túnel


def nuevo_codigo():
    c = "".join(secrets.choice(ALFABETO) for _ in range(12))
    return f"{c[:4]}-{c[4:8]}-{c[8:]}"


def canal(codigo):
    """Nombre del canal de ntfy.sh para un código (el celular lo calcula igual, con SHA-256)."""
    limpio = re.sub(r"[^A-Z0-9]", "", codigo.upper())
    return "yureval-" + hashlib.sha256(("yureval:" + limpio).encode()).hexdigest()[:32]


def _archivo_descarga():
    sistema, maquina = platform.system(), platform.machine().lower()
    arm = maquina in ("arm64", "aarch64")
    if sistema == "Windows":
        return "cloudflared-windows-amd64.exe", "cloudflared.exe"
    if sistema == "Darwin":
        return ("cloudflared-darwin-arm64.tgz" if arm else "cloudflared-darwin-amd64.tgz"), "cloudflared"
    return ("cloudflared-linux-arm64" if arm else "cloudflared-linux-amd64"), "cloudflared"


class _Trabajo:
    """En Windows, ata cloudflared a Yureval: si se cierra la ventana de Yureval, el túnel se cierra también."""

    def __init__(self):
        self.h = None
        if platform.system() != "Windows":
            return
        try:
            import ctypes
            from ctypes import wintypes
            k32 = ctypes.WinDLL("kernel32", use_last_error=True)
            k32.CreateJobObjectW.restype = wintypes.HANDLE
            h = k32.CreateJobObjectW(None, None)

            class BASIC(ctypes.Structure):
                _fields_ = [("a", ctypes.c_int64), ("b", ctypes.c_int64), ("LimitFlags", wintypes.DWORD),
                            ("c", ctypes.c_size_t), ("d", ctypes.c_size_t), ("e", wintypes.DWORD),
                            ("f", ctypes.c_size_t), ("g", wintypes.DWORD), ("h", wintypes.DWORD)]

            class IO(ctypes.Structure):
                _fields_ = [(n, ctypes.c_uint64) for n in "abcdef"]

            class EXT(ctypes.Structure):
                _fields_ = [("Basic", BASIC), ("Io", IO), ("p", ctypes.c_size_t), ("j", ctypes.c_size_t),
                            ("pu", ctypes.c_size_t), ("ju", ctypes.c_size_t)]

            info = EXT()
            info.Basic.LimitFlags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
            k32.SetInformationJobObject(wintypes.HANDLE(h), 9, ctypes.byref(info), ctypes.sizeof(info))
            self.h, self.k32 = h, k32
        except Exception:
            self.h = None

    def agregar(self, proceso):
        if not self.h:
            return
        try:
            from ctypes import wintypes
            self.k32.OpenProcess.restype = wintypes.HANDLE
            hp = self.k32.OpenProcess(0x1F0FFF, False, proceso.pid)
            self.k32.AssignProcessToJobObject(wintypes.HANDLE(self.h), wintypes.HANDLE(hp))
        except Exception:
            pass


class Tunel:
    def __init__(self, carpeta_herramientas, puerto, codigo, agente):
        self.dir = Path(carpeta_herramientas)
        self.puerto = puerto
        self.codigo = codigo
        self.agente = agente
        self.url = None
        self.estado = "iniciando"   # iniciando | descargando | conectando | listo | error
        self.error = ""
        self.proceso = None
        self.trabajo = _Trabajo()
        self.publicado = 0
        self.fallos_cf = 0     # si Cloudflare falla seguido, se usa localhost.run (gratis, por SSH)
        self.intento = 0
        try:  # empezar con el que funcionó la última vez: así reconecta en segundos al reabrir
            if (self.dir / "tunel-ultimo.txt").read_text().strip() == "ssh":
                self.fallos_cf = 2
        except OSError:
            pass

    def info(self):
        return {"estado": self.estado, "url": self.url, "error": self.error, "codigo": self.codigo,
                "canal": canal(self.codigo)}

    def iniciar(self):
        threading.Thread(target=self._vigilar, daemon=True).start()

    # ---------- cloudflared ----------
    def _binario(self):
        en_path = shutil.which("cloudflared")
        if en_path:
            return en_path
        remoto, local = _archivo_descarga()
        destino = self.dir / local
        if destino.exists() and destino.stat().st_size > 1_000_000:
            return str(destino)
        self.estado = "descargando"
        self.dir.mkdir(parents=True, exist_ok=True)
        tmp = self.dir / (remoto + ".descarga")
        req = urllib.request.Request(BASE + remoto, headers=self.agente)
        with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
            shutil.copyfileobj(r, f, 1024 * 1024)
        if remoto.endswith(".tgz"):
            with tarfile.open(tmp) as t:
                miembro = next(m for m in t.getmembers() if m.name.endswith("cloudflared") and m.isfile())
                with t.extractfile(miembro) as src, open(destino, "wb") as dst:
                    shutil.copyfileobj(src, dst)
            tmp.unlink()
        else:
            os.replace(tmp, destino)
        destino.chmod(destino.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        return str(destino)

    def _abrir(self):
        self.intento += 1
        ssh = shutil.which("ssh") or (r"C:\Windows\System32\OpenSSH\ssh.exe" if os.path.exists(r"C:\Windows\System32\OpenSSH\ssh.exe") else None)
        if ssh and self.fallos_cf >= 2 and self.intento % 4 != 0:  # cada tanto se vuelve a probar Cloudflare
            self._abrir_ssh(ssh)
            self._recordar("ssh")
            return
        try:
            self._abrir_cloudflare()
            self.fallos_cf = 0
            self._recordar("cloudflare")
        except Exception:
            self.fallos_cf += 1
            raise

    def _recordar(self, cual):
        try:
            self.dir.mkdir(parents=True, exist_ok=True)
            (self.dir / "tunel-ultimo.txt").write_text(cual)
        except OSError:
            pass

    def _abrir_ssh(self, ssh):
        """Respaldo: localhost.run da una dirección https sin cuenta, con el SSH que ya trae Windows."""
        self.estado = "conectando"
        banderas = 0x08000000 if platform.system() == "Windows" else 0
        self.proceso = subprocess.Popen(
            [ssh, "-o", "StrictHostKeyChecking=accept-new", "-o", "ServerAliveInterval=30", "-o", "ServerAliveCountMax=3",
             "-o", "ExitOnForwardFailure=yes", "-o", "BatchMode=yes", "-T",
             "-R", f"80:127.0.0.1:{self.puerto}", "nokey@localhost.run"],
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, creationflags=banderas)
        self.trabajo.agregar(self.proceso)
        fin = time.time() + 45
        for linea in iter(self.proceso.stdout.readline, b""):
            t = linea.decode("utf-8", "replace")
            m = re.search(r"https://[a-z0-9-]+(?:\.[a-z0-9-]+)*\.lhr\.life", t)
            if m:
                self.url = m.group(0)
                break
            if time.time() > fin:
                break
        if not self.url:
            raise RuntimeError("El túnel de respaldo no dio una dirección.")
        threading.Thread(target=lambda: [None for _ in iter(self.proceso.stdout.readline, b"")], daemon=True).start()
        if not self._responde(40):
            raise RuntimeError("El túnel de respaldo no respondió. Reintentando…")
        self.estado = "listo"
        self.error = ""
        self._publicar()

    def _responde(self, segundos):
        fin = time.time() + segundos
        while time.time() < fin:
            try:
                with urllib.request.urlopen(urllib.request.Request(
                        self.url + "/api/info?k=" + self.codigo, headers=self.agente), timeout=10) as r:
                    if r.status == 200:
                        return True
            except Exception:
                pass
            if self.proceso and self.proceso.poll() is not None:
                return False
            time.sleep(3)
        return False

    def _abrir_cloudflare(self):
        binario = self._binario()
        self.estado = "conectando"
        banderas = 0x08000000 if platform.system() == "Windows" else 0  # CREATE_NO_WINDOW
        self.proceso = subprocess.Popen(
            [binario, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{self.puerto}"],
            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL,
            creationflags=banderas)
        self.trabajo.agregar(self.proceso)
        fin = time.time() + 60
        for linea in iter(self.proceso.stderr.readline, b""):
            m = URL_RE.search(linea.decode("utf-8", "replace"))
            if m:
                self.url = m.group(0)
                break
            if time.time() > fin:
                break
        if not self.url:
            raise RuntimeError("Cloudflare no dio una dirección para el túnel.")
        threading.Thread(target=lambda: [None for _ in iter(self.proceso.stderr.readline, b"")], daemon=True).start()
        # esperar a que Cloudflare publique la dirección (si no, el celular recibiría una dirección muerta)
        if not self._activo(90):
            raise RuntimeError("Cloudflare no activó la dirección del túnel. Reintentando con otra…")
        for _ in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(
                        self.url + "/api/info?k=" + self.codigo, headers=self.agente), timeout=10) as r:
                    if r.status == 200:
                        break
            except Exception:
                time.sleep(3)
        self.estado = "listo"
        self.error = ""
        self._publicar()

    def _activo(self, segundos):
        """Pregunta a un DNS público (sin la caché de Windows) si el nombre del túnel ya existe."""
        nombre = self.url.split("//", 1)[1]
        fin = time.time() + segundos
        time.sleep(3)
        while time.time() < fin:
            for dns in ("https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"):
                try:
                    req = urllib.request.Request(f"{dns}?name={nombre}&type=A",
                                                 headers=dict(self.agente, Accept="application/dns-json"))
                    with urllib.request.urlopen(req, timeout=8) as r:
                        d = json.loads(r.read().decode("utf-8", "replace"))
                    if d.get("Status") == 0 and d.get("Answer"):
                        return True
                    break
                except Exception:
                    continue
            if self.proceso and self.proceso.poll() is not None:
                return False
            time.sleep(4)
        return False

    def _publicar(self):
        try:
            req = urllib.request.Request("https://ntfy.sh/" + canal(self.codigo), data=self.url.encode(),
                                         headers=dict(self.agente, **{"Title": "Yureval"}), method="POST")
            urllib.request.urlopen(req, timeout=20).read()
            self.publicado = time.time()
        except Exception:
            self.publicado = time.time() - 5 * 3600  # reintentar en una hora

    def _vigilar(self):
        espera = 5
        while True:
            try:
                if not self.proceso or self.proceso.poll() is not None:
                    self.url = None
                    self._abrir()
                    espera = 5
                elif time.time() - self.publicado > 6 * 3600:  # ntfy.sh guarda los mensajes 12 horas
                    self._publicar()
            except Exception as e:  # noqa: BLE001
                self.estado = "error"
                self.error = str(e)[:200]
                if self.proceso and self.proceso.poll() is None:
                    self.proceso.kill()
                self.proceso = None
                time.sleep(espera)
                espera = min(espera * 2, 300)
                continue
            time.sleep(15)

    def cerrar(self):
        if self.proceso and self.proceso.poll() is None:
            self.proceso.kill()
