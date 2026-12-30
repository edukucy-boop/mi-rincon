/* Mi Rincón — Cliente de AllDebrid: flujo oficial de PIN, sesión en localStorage
   y obtención reutilizable de la clave guardada.
   Todas las peticiones pasan por el proxy local (/rd), igual que Real-Debrid.
   ES5/ES6 básico para Chromium 68+ (sin ?., ?? ni replaceAll). */
(function (root) {
  "use strict";

  var STORAGE_KEY = "mirincon_alldebrid";
  var AGENT = "mirincon";
  var PIN_URL = "https://api.alldebrid.com/v4.1/pin/get?agent=" + AGENT;
  var CHECK_URL = "https://api.alldebrid.com/v4/pin/check";
  var USER_URL = "https://api.alldebrid.com/v4/user";
  var NO_SERVICE = "AllDebrid necesita el servicio interno de la app, disponible en la tele LG.";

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
    if (!parsed.apikey) return null;
    return parsed;
  }

  function saveSession(session) {
    if (!session || typeof session !== "object" || !session.apikey) return false;
    return storageSet(JSON.stringify(session));
  }

  function clearSession() {
    storageRemove();
  }

  /** Función reutilizable para la fase 4: devuelve la clave guardada o null. */
  function getApiKey() {
    var session = getSession();
    if (!session || !session.apikey) return null;
    return String(session.apikey);
  }

  /** Petición a AllDebrid a través del servicio local /rd. */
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

  function errorCodeFrom(payload) {
    if (!payload || typeof payload !== "object") return "";
    var candidates = [payload.error, payload.data && payload.data.error];
    for (var i = 0; i < candidates.length; i++) {
      var err = candidates[i];
      if (err && typeof err === "object" && err.code) return String(err.code);
      if (typeof err === "string" && err) return err;
    }
    return "";
  }

  /** a) Pide un PIN de dispositivo: pin, check, expires_in y user_url. */
  function requestPin() {
    return apiRequest(PIN_URL, { method: "GET", timeoutMs: 15000 }).then(function (resp) {
      var payload = resp.data;
      if (!resp.ok || !payload) {
        throw makeError("No se pudo iniciar la conexión con AllDebrid", resp.status, "http");
      }
      var code = errorCodeFrom(payload);
      if (payload.status === "error" || code) {
        throw makeError("No se pudo iniciar la conexión con AllDebrid", resp.status, code || "http");
      }
      var data = payload.data && typeof payload.data === "object" ? payload.data : payload;
      if (!data.pin || !data.check) {
        throw makeError("Respuesta no válida de AllDebrid", resp.status, "http");
      }
      return {
        pin: String(data.pin),
        check: String(data.check),
        expires_in: data.expires_in,
        user_url: data.user_url || "https://alldebrid.com/pin"
      };
    });
  }

  /** c) Comprueba el PIN. Resuelve { activated, apikey, expired }. */
  function checkPin(pin, check) {
    var body = "pin=" + encodeURIComponent(String(pin || "")) +
      "&check=" + encodeURIComponent(String(check || ""));
    return apiRequest(CHECK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body,
      timeoutMs: 15000
    }).then(function (resp) {
      var payload = resp.data || {};
      var data = payload.data && typeof payload.data === "object" ? payload.data : payload;
      var code = errorCodeFrom(payload);
      if (code === "PIN_EXPIRED" || code === "PIN_EXPIRATION") {
        return { activated: false, apikey: "", expired: true, code: code, status: resp.status };
      }
      var activated = data.activated;
      if (activated === undefined && payload.activated !== undefined) activated = payload.activated;
      var apikey = data.apikey || payload.apikey || "";
      if (activated === true && apikey) {
        return { activated: true, apikey: String(apikey), expired: false, code: "", status: resp.status };
      }
      return {
        activated: false,
        apikey: "",
        expired: false,
        code: code,
        status: resp.status
      };
    });
  }

  function toBool(value) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0 || value === null || value === undefined) return false;
    var s = String(value).toLowerCase();
    return s === "true" || s === "1";
  }

  function toPremiumUntil(value) {
    var n = Number(value);
    if (!isFinite(n) || n <= 0) return 0;
    return Math.floor(n);
  }

  /** d) Datos del usuario: username, isPremium y premiumUntil (segundos epoch). */
  function fetchUser(apikey) {
    return apiRequest(USER_URL, {
      method: "GET",
      headers: { "Authorization": "Bearer " + String(apikey || "") },
      timeoutMs: 15000
    }).then(function (resp) {
      var payload = resp.data;
      if (!resp.ok || !payload) {
        throw makeError("No se pudieron obtener los datos de AllDebrid", resp.status, "http");
      }
      var code = errorCodeFrom(payload);
      if (payload.status === "error" || code) {
        throw makeError("No se pudieron obtener los datos de AllDebrid", resp.status, code || "http");
      }
      var data = payload.data && typeof payload.data === "object" ? payload.data : payload;
      var user = data.user && typeof data.user === "object" ? data.user : data;
      return {
        username: user && user.username ? String(user.username) : "",
        isPremium: toBool(user ? user.isPremium : false),
        premiumUntil: toPremiumUntil(user ? user.premiumUntil : 0)
      };
    });
  }

  /** Construye el objeto que se guarda en localStorage mirincon_alldebrid. */
  function buildSession(apikey, user) {
    return {
      apikey: String(apikey || ""),
      username: user && user.username ? String(user.username) : "",
      isPremium: toBool(user ? user.isPremium : false),
      premiumUntil: toPremiumUntil(user ? user.premiumUntil : 0)
    };
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    NO_SERVICE: NO_SERVICE,
    apiRequest: apiRequest,
    requestPin: requestPin,
    checkPin: checkPin,
    fetchUser: fetchUser,
    buildSession: buildSession,
    getSession: getSession,
    saveSession: saveSession,
    clearSession: clearSession,
    getApiKey: getApiKey,
    getStoredApiKey: getApiKey
  };

  root.MiRinconAllDebrid = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
