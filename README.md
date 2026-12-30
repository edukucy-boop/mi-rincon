<p align="center">
  <img src="docs/logo-mr.jpg" alt="Logo Mi Rincón" width="160" />
</p>

<h1 align="center">Mi Rincón</h1>

<p align="center">
  <strong>Tu centro de cine, series y TDT para Android TV y Fire TV, pensado para usar con el mando desde el sofá.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Plataforma-Android%20TV%20%7C%20Fire%20TV-E50914?style=flat-square" alt="Android TV y Fire TV" />
  <img src="https://img.shields.io/badge/Android-API%2025%2B-3DDC84?style=flat-square" alt="Android API 25+" />
  <img src="https://img.shields.io/badge/Stack-Kotlin%20%C2%B7%20Compose%20%C2%B7%20Media3-7F52FF?style=flat-square" alt="Kotlin Compose Media3" />
  <img src="https://img.shields.io/badge/Licencia-GNU%20GPL%20v3.0-blue?style=flat-square" alt="GPL-3.0" />
</p>

---

<p align="center">
  <img src="docs/screenshot-home.jpg" alt="Captura de Mi Rincón en Fire TV" width="820" />
</p>

## ¿Qué archivo descargo?

Los archivos están en [la última versión publicada](https://github.com/edukucy-boop/mi-rincon/releases/latest).

| Dispositivo | Archivo | Cómo se actualiza |
| --- | --- | --- |
| Fire TV / Android TV | **.apk** (`MiRincon-FireTV-AndroidTV-v….apk`) | Desde la propia app, en Ajustes |
| Tele LG con webOS | **.ipk** (`MiRincon-LG-webOS-v….ipk`) | A mano, instalando el nuevo IPK con Developer Mode |

Para instalar la versión de LG (primera versión mínima: Inicio y TDT), sigue las instrucciones de [webos/LEEME.txt](webos/LEEME.txt). Ambas versiones se distribuyen bajo la licencia GPL-3.0.

## ¿Qué es Mi Rincón?

**Mi Rincón** es una aplicación gratuita y de código abierto para **Android TV** y **Amazon Fire TV** (basada en [grodri99/bambi](https://github.com/grodri99/bambi)) diseñada para reunir en una sola interfaz rápida, limpia y pensada para el mando a distancia todo lo que ves a diario: **películas, series, catálogos por plataforma y canales de la TDT en abierto**.

Está especialmente pulida para usuarios en **España** y para dispositivos con almacenamiento ajustado como el **Fire TV Stick 4K**, evitando menús recargados, títulos que aún no existen en castellano y acumulaciones innecesarias de caché.

---

## Todo lo que incluye

### Catálogo filtrado para España
- **Películas y estrenos disponibles en España:** las filas de Top 10, Populares y Estrenos recientes consultan TMDB filtrando por región España (`watch_region=ES`) y disponibilidad digital (`flatrate`, `rent`, `buy`), eliminando estrenos que todavía solo están en cines o sin edición digital en España.
- **Series actuales listas en España:** las tendencias semanales de series se comprueban en paralelo contra proveedores disponibles en España para mostrar series actuales en lugar de relleno antiguo.
- **4 filas de plataformas sin títulos repetidos:** filas dedicadas de **Netflix**, **HBO**, **Prime Video** y **Disney+** disponibles en *Inicio*, *Series* y *Películas*, con deduplicación automática por ID de TMDB (`Netflix > HBO > Prime Video > Disney+`).

### Pestaña TDT integrada
- **Televisión en abierto sin salir de la app:** la barra superior integra directamente **Inicio · Series · Películas · Mi lista · TDT**.
- **Lista embebida con respaldo offline:** incluye copia local de canales abiertos de TDTChannels para cargar al instante incluso si hay bloqueos temporales de red, actualizándose en segundo plano cuando hay conexión directa.

### Reproducción y experiencia de salón
- **Motor Media3 / ExoPlayer:** reproducción fluida con soporte para múltiples pistas de audio, subtítulos y códecs modernos (incluyendo AV1).
- **Compatible con tus fuentes:** integración con **Real-Debrid**, **AllDebrid** y addons como **Torrentio**, además de sincronización opcional con **Trakt** (con tolerancia a fallos para que nunca bloquee la portada).
- **Configuración cómoda desde el móvil:** puedes introducir tus claves y ajustes escaneando o abriendo la página local desde el teléfono sin pelearte con el teclado de la tele.
- **Perfiles y Mi lista:** guarda tus películas y series pendientes por perfil para retomarlas cuando quieras.

### Optimizada para Fire TV Stick (API 25+)
- **Arranque directo sin parpadeos:** transición limpia al abrir la app sin pantallazos en negro.
- **Caché controlada:** límite de caché de pósteres ajustado a **50 MB** en Fire TV (manteniendo mayor capacidad en dispositivos como NVIDIA Shield).
- **Limpieza automática diaria:** borrado automático en segundo plano cada 24 horas de archivos temporales, subtítulos antiguos y caché de imágenes sin tocar tus perfiles, tu lista ni tus credenciales.

---

## Cómo funciona paso a paso

1. **Descarga el APK:** entra en la sección de [Releases](https://github.com/edukucy-boop/mi-rincon/releases/latest) y descarga el archivo **.apk** `MiRincon-FireTV-AndroidTV-v….apk` (el nombre incluye la versión).
2. **Instálalo en tu tele o Fire TV:** puedes instalarlo mediante *Downloader*, *Send Files to TV* o por ADB (`adb install -r MiRincon-FireTV-AndroidTV-v1.0.11.apk`).
3. **Añade tus claves en Ajustes:**
   - Tu clave gratuita de **TMDB** para cargar fichas, carátulas y disponibilidad en España.
   - Tu proveedor de reproducción (**Real-Debrid** / **AllDebrid**) y tus addons (como **Torrentio**) si quieres reproducir fuentes bajo demanda.
   - *(Opcional)* Tu cuenta de **Trakt** para seguimiento de vistos.
4. **Disfruta con el mando:** muévete entre **Inicio**, **Series**, **Películas**, **Mi lista** y **TDT** desde la barra superior.

---

## Compilación desde código fuente

El repositorio no incluye claves privadas, tokens ni *keystores* personales. Para compilarlo en tu equipo:

```bash
./gradlew :app:assembleRelease
```

Si quieres firmar el APK de *release* con tu propio certificado, configura opcionalmente estas propiedades en `local.properties` o como variables de entorno:

- `RELEASE_STORE_FILE`
- `RELEASE_STORE_PASSWORD`
- `RELEASE_KEY_ALIAS`
- `RELEASE_KEY_PASSWORD`

Si no se especifican, Gradle usa automáticamente la firma de depuración para facilitar pruebas locales.

---

## Licencia y créditos

Este proyecto se distribuye bajo la licencia **GNU General Public License v3.0 (GPL-3.0)**. Consulta el archivo [LICENSE](LICENSE) para ver el texto completo.

**Mi Rincón** es un proyecto derivado de **[grodri99/bambi](https://github.com/grodri99/bambi)**, manteniendo su licencia GPL-3.0 y sus avisos de autoría originales.

### Principales cambios respecto a Bambi
- Identidad visual propia (**Mi Rincón**) con icono y banner MR adaptados a Fire OS / Android TV.
- Filtrado de catálogo de películas, estrenos y series por disponibilidad digital en España (TMDB `ES`).
- Filas de plataformas (Netflix, HBO, Prime Video y Disney+) extendidas a Inicio y Series con deduplicación automática.
- Sustitución de la pestaña *Episodios* por **TDT** integrada con respaldo offline y refresco en segundo plano.
- Gestión de caché adaptada a Fire TV (50 MB) y limpieza automática diaria de temporales.
- Arranque optimizado sin parpadeo inicial y ajustes simplificados.
