/* Mi Rincón — Cliente de Real-Debrid: flujo oficial de código de dispositivo,
   sesión en localStorage y renovación reutilizable del token de acceso.
   Todas las peticiones pasan por el proxy local (/rd) porque api.real-debrid.com
   no envía cabeceras CORS. ES5/ES6 básico para Chromium 68+ (sin ?., ?? ni replaceAll). */
(function (root) {
  "use strict";

  var STORAGE_KEY = "mirincon_rd";
  var CLIENT_ID = "X245A4XAIBGVM";
  var OAUTH_BASE = "https://api.real-debrid.com/oauth/v2";
  var API_BASE = "https://api.real-debrid.com/rest/1.0";
  var GRANT_TYPE = "http://oauth.net/grant_type/device/1.0";
  var NO_SERVICE = "Real-Debrid necesita el servicio interno de la app, disponible en la tele LG.";
  var refreshPromise = null;

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function makeError(message, status, code) {
    var err = new Error(message);
    err.status = status || 0;
    err.code = code || "network";
    return err;
  }

  function getOfficial() {
    var official = root.MiRinconOfficial;
    if (!official && typeof window !== "undefined") official = window.MiRinconOfficial;
    return official || null;
  }

  function parseJson(text) {
    if (!text || typeof text !== "string") return null;
    try {
      return JSON.parse(text);
    } catch (e) {
      return null;
    }
  }

  function storageGet() {
    try {
      if (root.localStorage) return root.localStorage.getItem(STORAGE_KEY);
    } catch (e) {}
    return null;
  }

  function storageSet(value) {
    try {
      if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, value);
        return true;
      }
    } catch (e2) {}
    return false;
  }

  function storageRemove() {
    try {
      if (root.localStorage) root.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function getSession() {
    var raw = storageGet();
    if (!raw) return null;
    var parsed = parseJson(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  }

  function saveSession(session) {
    if (!session || typeof session !== "object") return false;
    return storageSet(JSON.stringify(session));
  }

  function clearSession() {
    storageRemove();
  }

  /** Petición a Real-Debrid a través del servicio local /rd. */
  function apiRequest(targetUrl, options) {
    options = options || {};
    var official = getOfficial();
    if (!official || typeof official.startProxy !== "function") {
      return Promise.reject(makeError(NO_SERVICE, 0, "no_service"));
    }
    return official.startProxy().then(function (port) {
      if (!port) throw makeError(NO_SERVICE, 0, "no_service");
      var proxyUrl = "http://127.0.0.1:" + port + "/rd?u=" + encodeURIComponent(targetUrl);
      var fetchOpts = {
        method: options.method || "GET",
        headers: {},
        cache: "no-store"
      };
      if (options.headers) {
        for (var k in options.headers) {
          if (hasOwn(options.headers, k)) fetchOpts.headers[k] = options.headers[k];
        }
      }
      if (options.body !== undefined && options.body !== null) {
        fetchOpts.body = options.body;
      }
      var timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 15000;
      return official.fetchWithTimeout(proxyUrl, fetchOpts, timeoutMs).then(function (resp) {
        var status = resp && typeof resp.status === "number" ? resp.status : 0;
        var textPromise;
        try {
          textPromise = resp && typeof resp.text === "function" ? resp.text() : Promise.resolve("");
        } catch (e) {
          textPromise = Promise.resolve("");
        }
        return Promise.resolve(textPromise).then(function (text) {
          return {
            status: status,
            ok: status >= 200 && status < 300,
            text: typeof text === "string" ? text : "",
            data: parseJson(text)
          };
        }, function () {
          return { status: status, ok: status >= 200 && status < 300, text: "", data: null };
        });
      });
    });
  }

  /** a) Código de dispositivo del flujo oficial. */
  function requestDeviceCode() {
    var url = OAUTH_BASE + "/device/code?client_id=" + encodeURIComponent(CLIENT_ID) + "&new_credentials=yes";
    return apiRequest(url, { method: "GET", timeoutMs: 15000 }).then(function (resp) {
      if (!resp.ok || !resp.data) {
        throw makeError("No se pudo iniciar la conexión con Real-Debrid", resp.status, "http");
      }
      var data = resp.data;
      if (!data.device_code || !data.user_code) {
        throw makeError("Respuesta no válida de Real-Debrid", resp.status, "http");
      }
      return data;
    });
  }

  /** c) Sondeo de credenciales. Resuelve authorized:false mientras no autorice. */
  function checkDeviceCredentials(deviceCode) {
    var url = OAUTH_BASE + "/device/credentials?client_id=" + encodeURIComponent(CLIENT_ID) +
      "&code=" + encodeURIComponent(String(deviceCode || ""));
    return apiRequest(url, { method: "GET", timeoutMs: 15000 }).then(function (resp) {
      var data = resp.data;
      if (data && data.client_id && data.client_secret) {
        return {
          authorized: true,
          credentials: {
            client_id: String(data.client_id),
            client_secret: String(data.client_secret)
          }
        };
      }
      return { authorized: false, status: resp.status };
    });
  }

  /** d) Canjea el código de dispositivo por access_token y refresh_token. */
  function exchangeDeviceCode(clientId, clientSecret, deviceCode) {
    var url = OAUTH_BASE + "/token?client_id=" + encodeURIComponent(String(clientId || "")) +
      "&client_secret=" + encodeURIComponent(String(clientSecret || "")) +
      "&code=" + encodeURIComponent(String(deviceCode || "")) +
      "&grant_type=" + encodeURIComponent(GRANT_TYPE);
    return apiRequest(url, { method: "GET", timeoutMs: 15000 }).then(function (resp) {
      if (!resp.ok || !resp.data || !resp.data.access_token) {
        throw makeError("No se pudo obtener el token de Real-Debrid", resp.status, "http");
      }
      return resp.data;
    });
  }

  /** e) Datos del usuario (username, type, expiration). */
  function fetchUser(accessToken) {
    var url = API_BASE + "/user";
    return apiRequest(url, {
      method: "GET",
      headers: { "Authorization": "Bearer " + String(accessToken || "") },
      timeoutMs: 15000
    }).then(function (resp) {
      if (!resp.ok || !resp.data) {
        throw makeError("No se pudieron obtener los datos de Real-Debrid", resp.status, "http");
      }
      return resp.data;
    });
  }

  function expiresInSeconds(value) {
    var n = Number(value);
    if (!isFinite(n) || n <= 0) return 3600;
    return n;
  }

  /** Construye el objeto que se guarda en localStorage mirincon_rd. */
  function buildSession(clientId, clientSecret, tokens, user) {
    return {
      client_id: String(clientId || ""),
      client_secret: String(clientSecret || ""),
      access_token: String((tokens && tokens.access_token) || ""),
      refresh_token: String((tokens && tokens.refresh_token) || ""),
      expires_at: Date.now() + expiresInSeconds(tokens ? tokens.expires_in : 0) * 1000,
      username: user && user.username ? String(user.username) : "",
      type: user && user.type ? String(user.type).toLowerCase() : "",
      expiration: user && user.expiration ? user.expiration : null
    };
  }

  /** Renovación con el refresh_token mediante POST al endpoint de token. */
  function refreshAccessToken() {
    if (refreshPromise) return refreshPromise;
    var session = getSession();
    if (!session || !session.refresh_token || !session.client_id || !session.client_secret) {
      return Promise.reject(makeError("Sin sesión de Real-Debrid para renovar", 0, "no_session"));
    }
    var body = "client_id=" + encodeURIComponent(String(session.client_id)) +
      "&client_secret=" + encodeURIComponent(String(session.client_secret)) +
      "&code=" + encodeURIComponent(String(session.refresh_token)) +
      "&grant_type=" + encodeURIComponent(GRANT_TYPE);
    refreshPromise = apiRequest(OAUTH_BASE + "/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body,
      timeoutMs: 15000
    }).then(function (resp) {
      if (!resp.ok || !resp.data || !resp.data.access_token) {
        throw makeError("No se pudo renovar el token de Real-Debrid", resp.status, "http");
      }
      var data = resp.data;
      var current = getSession() || session;
      var updated = {};
      for (var k in current) {
        if (hasOwn(current, k)) updated[k] = current[k];
      }
      updated.access_token = String(data.access_token);
      updated.refresh_token = data.refresh_token ? String(data.refresh_token) : String(current.refresh_token || "");
      updated.expires_at = Date.now() + expiresInSeconds(data.expires_in) * 1000;
      saveSession(updated);
      return updated;
    }).then(function (updated) {
      refreshPromise = null;
      return updated;
    }, function (err) {
      refreshPromise = null;
      throw err;
    });
    return refreshPromise;
  }

  /** Función reutilizable: devuelve un access_token válido (renovándolo si hace falta). */
  function getValidToken(options) {
    options = options || {};
    var margin = typeof options.marginMs === "number" ? options.marginMs : 60000;
    var session = getSession();
    if (!session) {
      return Promise.reject(makeError("Sin conexión con Real-Debrid", 0, "no_session"));
    }
    var now = Date.now();
    if (session.access_token && typeof session.expires_at === "number" && session.expires_at > now + margin) {
      return Promise.resolve(String(session.access_token));
    }
    if (!session.refresh_token) {
      return Promise.reject(makeError("No se pudo renovar la sesión de Real-Debrid", 0, "no_refresh"));
    }
    return refreshAccessToken().then(function (updated) {
      return String(updated.access_token);
    });
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    CLIENT_ID: CLIENT_ID,
    NO_SERVICE: NO_SERVICE,
    apiRequest: apiRequest,
    requestDeviceCode: requestDeviceCode,
    checkDeviceCredentials: checkDeviceCredentials,
    exchangeDeviceCode: exchangeDeviceCode,
    fetchUser: fetchUser,
    buildSession: buildSession,
    getSession: getSession,
    saveSession: saveSession,
    clearSession: clearSession,
    refreshAccessToken: refreshAccessToken,
    getValidToken: getValidToken
  };

  root.MiRinconRd = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
