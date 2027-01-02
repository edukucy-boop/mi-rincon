/* Mi Rincón — Cliente de Trakt: código de dispositivo, sesión, progreso (scrobble) y lista de pendientes.
   Paridad con TraktRepositoryImpl.kt (Android). api.trakt.tv admite CORS: no pasa por el proxy local.
   ES5/ES6 básico para Chromium 68+ (sin optional chaining, ?? ni replaceAll). */
(function (root) {
  "use strict";

  var API = "https://api.trakt.tv";
  var STORAGE_KEY = "mirincon_trakt";
  var APP_KEY = "mirincon_trakt_app";
  var REDIRECT_URI = "urn:ietf:wg:oauth:2.0:oob";
  var TIMEOUT_MS = 15000;
  var REFRESH_MARGIN_MS = 60 * 60 * 1000;
  var DEFAULT_EXPIRES_S = 24 * 3600;
  var PAGE_LIMIT = 100;
  var MAX_PAGES = 20;
  // Trakt da por visto lo que se deja a partir de aquí y lo quita de «a medias».
  var WATCHED_PERCENT = 80;
  var MIN_PERCENT = 1;

  var refreshPromise = null;
  var sendQueue = Promise.resolve();

  function makeError(message, status) {
    var err = new Error(message);
    err.status = status || 0;
    return err;
  }

  /** Clave escrita en Ajustes, si la hay: { clientId, clientSecret }. */
  function getAppKey() {
    try {
      var k = JSON.parse(root.localStorage.getItem(APP_KEY));
      return k && k.clientId ? k : null;
    } catch (e) {
      return null;
    }
  }

  function saveAppKey(clientId, clientSecret) {
    try {
      root.localStorage.setItem(APP_KEY, JSON.stringify({ clientId: clientId, clientSecret: clientSecret }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearAppKey() {
    try { root.localStorage.removeItem(APP_KEY); } catch (e) {}
  }

  /** La clave de Ajustes manda sobre la que pueda traer el IPK. */
  function config() {
    return getAppKey() || root.MiRinconTraktConfig || {};
  }

  function isConfigured() {
    return !!config().clientId;
  }

  function getSession() {
    try {
      var s = JSON.parse(root.localStorage.getItem(STORAGE_KEY));
      return s && s.access_token ? s : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(tokens, username) {
    var created = Number(tokens.created_at) > 0 ? Number(tokens.created_at) * 1000 : Date.now();
    var session = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token || "",
      expires_at: created + (Number(tokens.expires_in) || DEFAULT_EXPIRES_S) * 1000,
      username: username || ""
    };
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      return session;
    } catch (e) {
      return null;
    }
  }

  function clearSession() {
    try { root.localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  }

  function withCredentials(body) {
    body.client_id = config().clientId;
    if (config().clientSecret) body.client_secret = config().clientSecret;
    return body;
  }

  /** Resuelve con { status, ok, body, pageCount } también con códigos de error; solo rechaza si falla la red. */
  function request(method, path, body, token, keepalive, clientId) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(makeError("timeout")); }, TIMEOUT_MS);
      var headers = {
        "Content-Type": "application/json",
        "trakt-api-version": "2",
        "trakt-api-key": clientId || config().clientId
      };
      if (token) headers.Authorization = "Bearer " + token;
      var opts = { method: method, headers: headers, cache: "no-store" };
      if (body) opts.body = JSON.stringify(body);
      if (keepalive) opts.keepalive = true;
      root.fetch(API + path, opts).then(function (resp) {
        return resp.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) {}
          clearTimeout(timer);
          resolve({
            status: resp.status,
            ok: resp.ok,
            body: data,
            pageCount: parseInt(resp.headers.get("X-Pagination-Page-Count"), 10) || 1
          });
        });
      }).then(null, function () {
        clearTimeout(timer);
        reject(makeError("network"));
      });
    });
  }

  // ---------- Conexión ----------

  /** Con clientId se prueba esa clave sin guardarla: Trakt responde 401 si no existe. */
  function requestDeviceCode(clientId) {
    var id = clientId || config().clientId;
    return request("POST", "/oauth/device/code", { client_id: id }, null, false, id).then(function (r) {
      if (!r.ok || !r.body || !r.body.device_code || !r.body.user_code) throw makeError("HTTP " + r.status, r.status);
      return r.body;
    });
  }

  /** Estado del código: connected (con session), pending, slow, expired, denied o failed (con status). */
  function pollDeviceToken(deviceCode) {
    return request("POST", "/oauth/device/token", withCredentials({ code: deviceCode })).then(function (r) {
      if (r.ok && r.body && r.body.access_token) {
        return request("GET", "/users/settings", null, r.body.access_token).then(function (u) {
          return u.body && u.body.user && u.body.user.username ? String(u.body.user.username) : "";
        }, function () { return ""; }).then(function (username) {
          return { state: "connected", tokens: r.body, username: username };
        });
      }
      var states = { 400: "pending", 429: "slow", 410: "expired", 418: "denied" };
      return { state: states[r.status] || "failed", status: r.status };
    });
  }

  function disconnect() {
    var s = getSession();
    clearSession();
    if (!s) return Promise.resolve();
    return request("POST", "/oauth/revoke", withCredentials({ token: s.access_token }), s.access_token)
      .then(function () {}, function () {});
  }

  /** Token válido o null si no hay sesión. Renueva una sola vez aunque lo pidan varios: el refresh token se gasta. */
  function getValidToken() {
    var s = getSession();
    if (!s) return Promise.resolve(null);
    if (s.expires_at - Date.now() > REFRESH_MARGIN_MS) return Promise.resolve(s.access_token);
    if (refreshPromise) return refreshPromise;
    var stillValid = function () { return s.expires_at > Date.now() ? s.access_token : null; };
    refreshPromise = request("POST", "/oauth/token", withCredentials({
      refresh_token: s.refresh_token,
      redirect_uri: REDIRECT_URI,
      grant_type: "refresh_token"
    })).then(function (r) {
      var current = getSession();
      // Mientras tanto se ha desconectado o vuelto a conectar: no se pisa.
      if (!current || current.refresh_token !== s.refresh_token) return current ? current.access_token : null;
      if (r.ok && r.body && r.body.access_token) {
        saveSession(r.body, s.username);
        return r.body.access_token;
      }
      if (r.status === 400 || r.status === 401) {
        clearSession();
        return null;
      }
      return stillValid();
    }, stillValid).then(function (token) {
      refreshPromise = null;
      return token;
    });
    return refreshPromise;
  }

  /** Petición con la sesión. Rechaza con err.status si Trakt no responde 2xx (401 = sin sesión). */
  function authed(method, path, body, keepalive) {
    return getValidToken().then(function (token) {
      if (!token) throw makeError("sin sesión", 401);
      return request(method, path, body, token, keepalive);
    }).then(function (r) {
      if (!r.ok) throw makeError("HTTP " + r.status, r.status);
      return r;
    });
  }

  function getAll(path) {
    var all = [];
    function page(n) {
      return authed("GET", path + "?page=" + n + "&limit=" + PAGE_LIMIT).then(function (r) {
        var items = Array.isArray(r.body) ? r.body : [];
        all = all.concat(items);
        return items.length && n < r.pageCount && n < MAX_PAGES ? page(n + 1) : all;
      });
    }
    return page(1);
  }

  // ---------- Títulos ----------

  /** Referencia a un título: { mediaType: "movie" | "tv", id (TMDB), season, episode }. */
  function keyOf(ref) {
    return ref.mediaType === "tv" ? "tv:" + ref.id + ":" + ref.season + ":" + ref.episode : "movie:" + ref.id;
  }

  function tmdbId(media) {
    return media && media.ids && media.ids.tmdb ? media.ids.tmdb : null;
  }

  /** Lo que está a medias, lo más reciente primero: [{ mediaType, id, season, episode, percent, at }]. */
  function fetchPlayback() {
    return Promise.all([getAll("/sync/playback/movies"), getAll("/sync/playback/episodes")]).then(function (res) {
      var out = [];
      res[0].concat(res[1]).forEach(function (raw) {
        var percent = Number(raw.progress);
        if (!(percent >= MIN_PERCENT && percent < 100)) return;
        var at = Date.parse(raw.paused_at) || 0;
        if (tmdbId(raw.movie)) {
          out.push({ mediaType: "movie", id: tmdbId(raw.movie), percent: percent, at: at });
        } else if (tmdbId(raw.show) && raw.episode && typeof raw.episode.season === "number" && typeof raw.episode.number === "number") {
          out.push({
            mediaType: "tv", id: tmdbId(raw.show), season: raw.episode.season, episode: raw.episode.number,
            percent: percent, at: at
          });
        }
      });
      return out.sort(function (a, b) { return b.at - a.at; });
    });
  }

  /** Lista de pendientes, lo último añadido primero: [{ mediaType, id, at }]. */
  function fetchWatchlist() {
    return Promise.all([getAll("/sync/watchlist/movies"), getAll("/sync/watchlist/shows")]).then(function (res) {
      var out = [];
      res[0].concat(res[1]).forEach(function (raw) {
        var movie = tmdbId(raw.movie);
        var id = movie || tmdbId(raw.show);
        if (id) out.push({ mediaType: movie ? "movie" : "tv", id: id, at: Date.parse(raw.listed_at) || 0 });
      });
      return out.sort(function (a, b) { return b.at - a.at; });
    });
  }

  function setWatchlisted(mediaType, id, listed) {
    var body = {};
    var kind = mediaType === "tv" ? "shows" : "movies";
    body[kind] = [{ ids: { tmdb: Number(id) } }];
    return authed("POST", listed ? "/sync/watchlist" : "/sync/watchlist/remove", body).then(function (r) {
      // Trakt responde bien aunque no conozca el título: entonces viene en not_found.
      var missing = r.body && r.body.not_found && r.body.not_found[kind];
      if (listed && missing && missing.length) throw makeError("not_found", 404);
    });
  }

  /** action: start | pause | stop. Los envíos van en orden; un fallo no detiene los siguientes. */
  function scrobble(action, ref, percent, keepalive) {
    var body = { progress: Math.max(0, Math.min(100, Math.round(percent * 100) / 100)) };
    if (ref.mediaType === "tv") {
      body.show = { ids: { tmdb: Number(ref.id) } };
      body.episode = { season: ref.season, number: ref.episode };
    } else {
      body.movie = { ids: { tmdb: Number(ref.id) } };
    }
    var send = function () {
      return authed("POST", "/scrobble/" + action, body, keepalive).then(function () {}, function () {});
    };
    // Al cerrarse la app no hay tiempo de esperar a los anteriores.
    sendQueue = keepalive ? Promise.all([sendQueue, send()]).then(function () {}) : sendQueue.then(send);
    return sendQueue;
  }

  root.MiRinconTrakt = {
    WATCHED_PERCENT: WATCHED_PERCENT,
    MIN_PERCENT: MIN_PERCENT,
    isConfigured: isConfigured,
    getAppKey: getAppKey,
    saveAppKey: saveAppKey,
    clearAppKey: clearAppKey,
    getSession: getSession,
    saveSession: saveSession,
    requestDeviceCode: requestDeviceCode,
    pollDeviceToken: pollDeviceToken,
    disconnect: disconnect,
    getValidToken: getValidToken,
    keyOf: keyOf,
    fetchPlayback: fetchPlayback,
    fetchWatchlist: fetchWatchlist,
    setWatchlisted: setWatchlisted,
    scrobble: scrobble,
    whenSent: function () { return sendQueue; }
  };
})(window);
