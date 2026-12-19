# Mi Rincón (v1.0.9)

Aplicación de streaming y televisión para **Android TV** y **Amazon Fire TV** (compatible desde Android 5.0 / API 21, probada en Fire TV Stick 4K con Fire OS / API 25).

## Licencia y créditos

**Mi Rincón** es un fork modificado de **[grodri99/bambi](https://github.com/grodri99/bambi)**, distribuido bajo la licencia **GNU General Public License v3.0 (GPL-3.0)**.

Todo el código fuente de este repositorio se publica respetando los términos de la licencia GPL-3.0. Puedes consultar el texto completo en el archivo [`LICENSE`](./LICENSE).

---

## Principales modificaciones en Mi Rincón v1.0.9

- **Identidad y diseño MR:** nuevo branding *Mi Rincón*, icono de lanzador y banner 16:9 limpio **MR** (PNGs nativos compatibles con Fire OS API 25).
- **Catálogo filtrado por disponibilidad en España (TMDB ES):**
  - *Películas* y *En cartelera / Estrenos* consultan TMDB filtrando por disponibilidad digital en España (`watch_region=ES`, `flatrate|rent|buy`).
  - *Series* mantiene las tendencias semanales de TMDB filtradas en paralelo contra `/tv/{id}/watch/providers` para mostrar solo series disponibles en España (con caché en memoria).
- **4 filas de plataformas deduplicadas:** Netflix, HBO, Prime Video y Disney+ sin títulos repetidos entre sí por TMDB ID.
- **Pestaña TDT integrada con respaldo offline:** canales de TDT en abierto con carga instantánea desde snapshot local embebido (`res/raw/tdt_tv.json`) y refresco en segundo plano para resistir bloqueos temporales de red.
- **Optimización para Fire TV:** caché de disco de imágenes limitada a 50 MB en dispositivos de gama ligera y limpieza automática diaria de cachés temporales (subtítulos, actualizaciones, temporales e imágenes) sin tocar nunca los datos del usuario.
- **Arranque limpio:** intro de vídeo sin parpadeos en rojo/negro y ajustes simplificados.

---

## Compilación

### Requisitos
- JDK 17
- Android SDK (API 35 / compileSdk 37 según `app/build.gradle.kts`)

### Pasos
```bash
git clone https://github.com/edukucy-boop/mi-rincon.git
cd mi-rincon
./gradlew :app:assembleRelease
```

### Firma de la APK (opcional)
Este repositorio **no incluye ningún keystore ni contraseñas**. Si compilas sin configurar firma de release, Gradle usará automáticamente la firma `debug` para generar el APK.

Si deseas firmar con tu propio keystore, crea un archivo `local.properties` (ignorado por Git) o define estas variables de entorno:

```properties
releaseStoreFile=ruta/a/tu.keystore
releaseStorePassword=TU_PASSWORD
releaseKeyAlias=TU_ALIAS
releaseKeyPassword=TU_PASSWORD_ALIAS
```

*(Variables de entorno equivalentes: `RELEASE_STORE_FILE`, `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, `RELEASE_KEY_PASSWORD`.)*

### Claves de API
Las claves de TMDB, Real-Debrid, Trakt o subtítulos **no están incluidas en el código** y se configuran directamente desde los **Ajustes** dentro de la propia aplicación en la TV.
