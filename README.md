# Yureval

Tu música sin conexión, en la laptop y en el celular.

- **Laptop (Windows, Mac o Linux):** descarga `Iniciar Yureval` y ábrelo. Busca canciones, pega enlaces o playlists de YouTube y Spotify, convierte videos a MP3 y escucha tu biblioteca con playlists por género.
- **Escucha en línea:** en *Buscar*, ▶ reproduce cualquier canción sin descargarla y después siguen canciones parecidas (mismo artista o estilo). *Descargar* pregunta en qué playlist guardarla.
- **Migrar música:** trae playlists de Spotify, Apple Music y YouTube Music, por enlace o con el archivo que exporta cada app (Exportify, datos de Spotify, Exportar playlist de Apple Music, Google Takeout).
- **Celular:** en iPhone abre https://aldeano-script.github.io/Yureval/ en **Safari** → Compartir → *Agregar a pantalla de inicio*. Escribe el código de *Pasar al celular* y desde el teléfono buscas, escuchas y descargas directo, desde cualquier lugar (la laptop hace la descarga por un túnel seguro de Cloudflare; debe estar prendida con Yureval abierto).

La carpeta `web/` es la app (la misma en ambos). En el celular guarda la música dentro del teléfono (IndexedDB) y funciona sin internet.

Usa Yureval con música tuya, libre o con permiso del autor.

## Instalador para Windows

[Descargar Yureval-Instalador.exe](https://github.com/Aldeano-script/Yureval/releases/latest/download/Yureval-Instalador.exe)

Se arma solo en GitHub Actions al subir una etiqueta `v*` (`escritorio.py` + PyInstaller + Inno Setup).
La app abre en su propia ventana (WebView2), se ancla a la barra de tareas y actualiza yt-dlp al abrirse.
