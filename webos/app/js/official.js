/* Mi Rincón — Resolución de directos oficiales (Atresmedia y Mediaset) y puente con el
   servicio local de webOS para el Referer de Mediaset. Paridad con OfficialLiveResolver.kt. */
(function (root) {
  "use strict";

  var ATRES_REFERER = "https://www.atresplayer.com/";
  var MEDIASET_REFERER = "https://www.mediasetinfinity.es/";
  var NOWNEXT_URL = "https://services-ott-prod-fe.mediaset.net/esp/static/nownext/v3.0/nownext.json";
  var MEDIASET_NO_SERVICE = "Este canal necesita el servicio interno de la app, que solo funciona en la tele LG o en el simulador.";
  var ATRES_URL_BASE = "https://api.atresplayer.com/client/v1/url?href=/directos/";

  var MEDIASET_CODES = {
    telecinco: "T5",
    cuatro: "CT",
    fdf: "FD",
    energy: "EN",
    divinity: "DV",
    bemad: "BM",
    boing: "BO"
  };

  var ATRES_HLS_TYPES = {
    "application/vnd.apple.mpegurl": true,
    "application/hls+legacy": true,
    "application/hls+legacyv3": true
  };

  var proxyPortCache = 0;
  var pendingBridges = [];

  function parseJson(text) {
    if (!text || typeof text !== "string") return null;
    try {
      return JSON.parse(text);
    } catch (e) {
      return null;
    }
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function copyHeaders(headers) {
    var out = {};
    if (!headers) return out;
    for (var k in headers) {
      if (hasOwn(headers, k)) out[k] = headers[k];
    }
    return out;
  }

  function rememberBridge(bridge) {
    if (bridge) pendingBridges.push(bridge);
  }

  function forgetBridge(bridge) {
    if (!bridge) return;
    for (var i = pendingBridges.length - 1; i >= 0; i--) {
      if (pendingBridges[i] === bridge) {
        pendingBridges.splice(i, 1);
        return;
      }
    }
  }

  function getFetch() {
    if (typeof root.fetch === "function") return root.fetch;
    if (typeof fetch === "function") return fetch;
    return null;
  }

  function defaultSleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function isOk(resp) {
    if (!resp) return false;
    if (resp.ok === true) return true;
    return typeof resp.status === "number" && resp.status >= 200 && resp.status < 300;
  }

  function fetchWithTimeout(url, options, timeoutMs, fetchFn) {
    var fn = fetchFn || getFetch();
    return new Promise(function (resolve, reject) {
      if (!fn) {
        reject(new Error("fetch no disponible"));
        return;
      }
      var done = false;
      var ctrl = null;
      var opts = {};
      if (options) {
        for (var k in options) {
          if (Object.prototype.hasOwnProperty.call(options, k)) opts[k] = options[k];
        }
      }
      if (typeof AbortController !== "undefined") {
        try {
          ctrl = new AbortController();
          opts.signal = ctrl.signal;
        } catch (e) {
          ctrl = null;
        }
      }
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        if (ctrl) { try { ctrl.abort(); } catch (e2) {} }
        reject(new Error("timeout"));
      }, timeoutMs || 12000);
      function ok(v) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(v);
      }
      function ko(err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(err);
      }
      try {
        fn(url, opts).then(ok, ko);
      } catch (e3) {
        ko(e3);
      }
    });
  }

  /** Como fetchWithTimeout, pero el límite cubre también la lectura completa del cuerpo. */
  function fetchTextWithTimeout(url, options, timeoutMs, fetchFn) {
    var fn = fetchFn || getFetch();
    return new Promise(function (resolve, reject) {
      if (!fn) {
        reject(new Error("fetch no disponible"));
        return;
      }
      var done = false;
      var ctrl = null;
      var opts = {};
      if (options) {
        for (var k in options) {
          if (hasOwn(options, k)) opts[k] = options[k];
        }
      }
      if (typeof AbortController !== "undefined") {
        try {
          ctrl = new AbortController();
          opts.signal = ctrl.signal;
        } catch (e) {
          ctrl = null;
        }
      }
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        if (ctrl) { try { ctrl.abort(); } catch (e2) {} }
        reject(new Error("timeout"));
      }, timeoutMs || 12000);
      function ok(v) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(v);
      }
      function ko(err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(err);
      }
      function readBody(resp) {
        if (done) return;
        var textPromise;
        try {
          textPromise = resp && typeof resp.text === "function" ? resp.text() : Promise.resolve("");
        } catch (e4) {
          textPromise = Promise.resolve("");
        }
        Promise.resolve(textPromise).then(function (text) {
          if (done) return;
          var status = resp && typeof resp.status === "number" ? resp.status : 0;
          ok({
            status: status,
            ok: status >= 200 && status < 300,
            text: typeof text === "string" ? text : "",
            data: parseJson(typeof text === "string" ? text : "")
          });
        }, ko);
      }
      try {
        fn(url, opts).then(function (resp) {
          if (done) return;
          readBody(resp);
        }, ko);
      } catch (e3) {
        ko(e3);
      }
    });
  }

  function getJson(url, fetchFn, timeoutMs) {
    return fetchWithTimeout(url, { method: "GET", cache: "no-store" }, timeoutMs || 12000, fetchFn)
      .then(function (resp) {
        if (!isOk(resp)) throw new Error("HTTP " + (resp ? resp.status : 0));
        return resp.json();
      });
  }

  function probeAtresVariants(urls, fetchFn, sleep, retries, wait) {
    function tryVariant(index, attempt) {
      if (index >= urls.length) {
        return Promise.reject(new Error("Atresmedia sin manifiesto HLS disponible"));
      }
      var url = urls[index];
      function retryOrNext() {
        if (attempt < retries) {
          return sleep(wait).then(function () { return tryVariant(index, attempt + 1); });
        }
        return tryVariant(index + 1, 0);
      }
      return fetchWithTimeout(url, { method: "GET", cache: "no-store" }, 8000, fetchFn)
        .then(function (resp) {
          if (isOk(resp)) {
            var ordered = [url];
            for (var j = 0; j < urls.length; j++) {
              if (urls[j] !== url) ordered.push(urls[j]);
            }
            return { url: url, urls: ordered };
          }
          return retryOrNext();
        }, function () {
          return retryOrNext();
        });
    }
    return tryVariant(0, 0);
  }

  /**
   * Resuelve un directo de Atresmedia. Devuelve { url, urls } con las variantes HLS.
   * Reintenta cada variante hasta 4 intentos (3 esperas de ~700 ms) por el 492 intermitente.
   */
  function resolveAtresmedia(slug, options) {
    options = options || {};
    var fetchFn = options.fetch || getFetch();
    var sleep = options.sleep || defaultSleep;
    var retries = typeof options.retries === "number" ? options.retries : 3;
    var wait = typeof options.wait === "number" ? options.wait : 700;
    if (!slug) return Promise.reject(new Error("Atresmedia: falta el identificador"));
    var pageUrl = ATRES_URL_BASE + encodeURIComponent(slug) + "/";
    return getJson(pageUrl, fetchFn, 12000)
      .then(function (page) {
        var href = page && typeof page.href === "string" ? page.href : "";
        if (href.indexOf("http") !== 0) throw new Error("Atresmedia: href no válido");
        return getJson(href, fetchFn, 12000);
      })
      .then(function (video) {
        var urlVideo = video && typeof video.urlVideo === "string" ? video.urlVideo : "";
        if (urlVideo.indexOf("http") !== 0) throw new Error("Atresmedia: urlVideo no válida");
        var sep = urlVideo.indexOf("?") === -1 ? "?" : "&";
        return getJson(urlVideo + sep + "usp=true&device=desktop&NODRM=true", fetchFn, 12000);
      })
      .then(function (info) {
        var sources = info && info.sourcesLive;
        if (!sources || typeof sources.length !== "number") {
          throw new Error("Atresmedia: sin sourcesLive");
        }
        var urls = [];
        var seen = {};
        for (var i = 0; i < sources.length; i++) {
          var s = sources[i];
          if (!s) continue;
          var type = String(s.type || "").toLowerCase();
          if (!ATRES_HLS_TYPES[type]) continue;
          var src = String(s.src || "");
          if (src.indexOf("http") !== 0) continue;
          if (seen[src]) continue;
          seen[src] = true;
          urls.push(src);
        }
        if (urls.length === 0) throw new Error("Atresmedia: sin fuentes HLS");
        return probeAtresVariants(urls, fetchFn, sleep, retries, wait);
      });
  }

  function mediasetCode(slug) {
    var key = String(slug || "").toLowerCase();
    if (Object.prototype.hasOwnProperty.call(MEDIASET_CODES, key)) return MEDIASET_CODES[key];
    return null;
  }

  /** Obtiene el manifiesto HLS de Mediaset (requiere luego el proxy local por el Referer). */
  function resolveMediaset(slug, options) {
    options = options || {};
    var fetchFn = options.fetch || getFetch();
    var code = mediasetCode(slug);
    if (!code) return Promise.reject(new Error("Mediaset: canal no soportado"));
    return getJson(NOWNEXT_URL, fetchFn, 12000)
      .then(function (data) {
        var listings = data && data.response && data.response.listings;
        var entry = listings && listings[code];
        var stations = entry && entry.stations;
        if (!stations || typeof stations !== "object") throw new Error("Mediaset: sin emisoras");
        var keys = Object.keys(stations);
        var key = null;
        for (var i = 0; i < keys.length && !key; i++) {
          var st = stations[keys[i]];
          if (!st) continue;
          var map = st["mediasetstation$daiAssetKeyMap"];
          if (!map) continue;
          var raw = String(map["*|browser"] || "");
          if (!raw) raw = String(map["*|mobile"] || "");
          if (!raw) continue;
          var pos = raw.indexOf("|");
          key = pos >= 0 ? raw.slice(pos + 1) : raw;
        }
        if (!key) throw new Error("Mediaset: sin clave de emisión");
        var streamsUrl = "https://pubads.g.doubleclick.net/ssai/event/" + encodeURIComponent(key) + "/streams";
        return fetchWithTimeout(streamsUrl, { method: "POST", body: "" }, 12000, fetchFn)
          .then(function (resp) {
            if (!isOk(resp)) throw new Error("Mediaset: HTTP " + (resp ? resp.status : 0));
            return resp.json();
          });
      })
      .then(function (body) {
        var manifest = body && typeof body.stream_manifest === "string" ? body.stream_manifest : "";
        if (manifest.indexOf("http") !== 0) throw new Error("Mediaset: sin stream_manifest");
        return manifest;
      });
  }

  /** Llama a un comando Luna del servicio local conservando la referencia al puente
   * hasta que responde o caduca, para que el recolector de basura no lo elimine. */
  function callLuna(method, params, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var bridgeRef = null;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        forgetBridge(bridgeRef);
        var err = new Error("Tiempo de espera agotado con el servicio local");
        err.code = "luna_timeout";
        reject(err);
      }, timeoutMs || 5000);
      function settle() {
        if (settled) return false;
        settled = true;
        clearTimeout(timer);
        forgetBridge(bridgeRef);
        return true;
      }
      function onMessage(msg) {
        if (settled) return;
        var data = msg;
        if (typeof data === "string") {
          try {
            data = JSON.parse(data);
          } catch (e) {
            if (settle()) reject(new Error("Respuesta no válida del servicio local"));
            return;
          }
        }
        if (!data || typeof data !== "object") {
          if (settle()) reject(new Error("Respuesta no válida del servicio local"));
          return;
        }
        if (!settle()) return;
        resolve(data);
      }
      function onFailure(err) {
        if (!settle()) return;
        var e = new Error(err && err.errorText ? err.errorText : "Fallo del servicio local");
        e.code = "luna_unavailable";
        reject(e);
      }
      try {
        var BridgeCtor = root.WebOSServiceBridge || (typeof WebOSServiceBridge !== "undefined" ? WebOSServiceBridge : null);
        if (typeof BridgeCtor === "function") {
          var bridge = new BridgeCtor();
          bridgeRef = bridge;
          rememberBridge(bridge);
          bridge.onservicecallback = function (msg) { onMessage(msg); };
          bridge.call("luna://com.mirincon.webos.proxy/" + method, JSON.stringify(params || {}));
          return;
        }
        if (root.webOS && root.webOS.service && typeof root.webOS.service.request === "function") {
          root.webOS.service.request("luna://com.mirincon.webos.proxy/", {
            method: method,
            parameters: params || {},
            onSuccess: function (res) { onMessage(res); },
            onFailure: function (err) { onFailure(err); }
          });
          return;
        }
        var Palm = root.PalmServiceBridge || (typeof PalmServiceBridge !== "undefined" ? PalmServiceBridge : null);
        if (typeof Palm === "function") {
          var palmBridge = new Palm();
          bridgeRef = palmBridge;
          rememberBridge(palmBridge);
          palmBridge.onservicecallback = function (msg) { onMessage(msg); };
          palmBridge.call("luna://com.mirincon.webos.proxy/" + method, JSON.stringify(params || {}));
          return;
        }
        onFailure(new Error("Luna no disponible"));
      } catch (e) {
        onFailure(e);
      }
    });
  }

  /** Arranca el servicio local de proxy si hace falta y devuelve su puerto (o null).
   * Con { fresh: true } invoca siempre Luna para reactivar el servicio y obtener el puerto actual. */
  function startProxy(options) {
    options = options || {};
    if (!options.fresh && proxyPortCache) return Promise.resolve(proxyPortCache);
    var timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 5000;
    return callLuna("start", {}, timeoutMs).then(function (data) {
      if (data && data.returnValue === false) {
        proxyPortCache = 0;
        return null;
      }
      var p = parseInt(data && data.port, 10);
      if (!isNaN(p) && p > 0) {
        proxyPortCache = p;
        return p;
      }
      proxyPortCache = 0;
      return null;
    }, function () {
      proxyPortCache = 0;
      return null;
    });
  }

  /** Reactiva el servicio mediante Luna antes de cada petición debrid y reintenta una vez. */
  function activateProxy(options) {
    options = options || {};
    var retries = typeof options.retries === "number" ? options.retries : 1;
    var timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 5000;
    function attempt(remaining) {
      return startProxy({ fresh: true, timeoutMs: timeoutMs }).then(function (port) {
        if (port) return port;
        if (remaining <= 0) return null;
        return defaultSleep(200).then(function () { return attempt(remaining - 1); });
      });
    }
    return attempt(retries);
  }

  /** Petición debrid a través del comando Luna "request" del servicio local. */
  function lunaRequest(targetUrl, options, timeoutMs) {
    options = options || {};
    var params = {
      url: targetUrl,
      method: String(options.method || "GET").toUpperCase()
    };
    if (options.headers) params.headers = copyHeaders(options.headers);
    if (options.body !== undefined && options.body !== null) params.body = String(options.body);
    return callLuna("request", params, timeoutMs || 20000).then(function (data) {
      if (!data || data.returnValue === false) {
        var err = new Error(data && data.errorText ? data.errorText : "El servicio local rechazó la petición");
        err.code = "not_sent";
        err.status = data && typeof data.status === "number" ? data.status : 0;
        throw err;
      }
      var status = typeof data.status === "number" ? data.status : parseInt(data.status, 10);
      if (isNaN(status) || status <= 0) {
        var err2 = new Error("Respuesta no válida del servicio local");
        err2.code = "luna_invalid";
        err2.status = 0;
        throw err2;
      }
      var text = typeof data.text === "string" ? data.text : "";
      return {
        status: status,
        ok: status >= 200 && status < 300,
        text: text,
        data: parseJson(text)
      };
    });
  }

  function isDebridUrlAllowed(rawUrl) {
    if (typeof rawUrl !== "string") return false;
    var m = /^https:\/\/([^\/?#\\]+)([\/?#]|$)/i.exec(rawUrl);
    if (!m) return false;
    var host = m[1].toLowerCase();
    return host === "api.real-debrid.com" || host === "api.alldebrid.com";
  }

  function makeTransportError(message, status) {
    var err = new Error(message || "No se pudo conectar con el servicio debrid");
    err.status = status || 0;
    err.code = "network";
    return err;
  }

  /** 403 con JSON es una respuesta real de la API (p. ej. pendiente de Real-Debrid);
   * un 403 de texto plano del proxy sí es un fallo de transporte. */
  function isTransportResponse(resp) {
    if (!resp) return true;
    var status = resp.status;
    if (!status) return true;
    if (status >= 500) return true;
    if ((status === 400 || status === 405 || status === 413) && resp.data === null) return true;
    if (status === 403 && resp.data === null) return true;
    return false;
  }

  /** Petición debrid con servicio reactivado, proxy HTTP local, comando Luna "request"
   * y, como último recurso, fetch directo solo a los dos hosts oficiales. */
  function requestDebrid(targetUrl, options) {
    options = options || {};
    var method = String(options.method || "GET").toUpperCase();
    var headers = copyHeaders(options.headers);
    var body = options.body !== undefined && options.body !== null ? String(options.body) : undefined;
    var timeoutMs = typeof options.timeoutMs === "number" && options.timeoutMs > 0 ? options.timeoutMs : 15000;
    var repeatable = typeof options.repeatable === "boolean" ? options.repeatable : (method !== "POST");
    var allowed = isDebridUrlAllowed(targetUrl);
    var fetchOpts = { method: method, headers: headers, cache: "no-store" };
    if (body !== undefined) fetchOpts.body = body;

    function direct() {
      if (!allowed) return Promise.reject(makeTransportError("URL no permitida", 0));
      return fetchTextWithTimeout(targetUrl, fetchOpts, timeoutMs).then(function (res) {
        return {
          status: res.status,
          ok: res.status >= 200 && res.status < 300,
          text: res.text,
          data: res.data
        };
      }, function () {
        throw makeTransportError("No se pudo conectar con el servicio debrid", 0);
      });
    }

    function luna() {
      if (!allowed) return Promise.reject(makeTransportError("URL no permitida", 0));
      return lunaRequest(targetUrl, { method: method, headers: headers, body: body }, timeoutMs)
        .then(function (res) {
          if (isTransportResponse(res)) throw makeTransportError("Fallo del servicio local", res.status);
          return res;
        });
    }

    function lunaThenDirect() {
      return luna().then(function (res) {
        return res;
      }, function (err) {
        if (!repeatable && err && err.code !== "not_sent" && err.code !== "luna_unavailable") {
          throw err;
        }
        return direct();
      });
    }

    function viaHttp(port) {
      var proxyUrl = "http://127.0.0.1:" + port + "/rd?u=" + encodeURIComponent(targetUrl);
      return fetchTextWithTimeout(proxyUrl, fetchOpts, timeoutMs).then(function (res) {
        var out = {
          status: res.status,
          ok: res.status >= 200 && res.status < 300,
          text: res.text,
          data: res.data
        };
        if (isTransportResponse(out)) throw makeTransportError("Fallo del proxy local", out.status);
        return out;
      }, function () {
        throw makeTransportError("No se pudo conectar con el proxy local", 0);
      });
    }

    if (!repeatable) {
      return activateProxy().then(function (port) {
        if (!port) return lunaThenDirect();
        return viaHttp(port);
      });
    }

    return activateProxy().then(function (port) {
      if (!port) return lunaThenDirect();
      return viaHttp(port).then(function (res) {
        return res;
      }, function () {
        clearProxyCache();
        return activateProxy({ retries: 0 }).then(function (port2) {
          if (!port2) return lunaThenDirect();
          return viaHttp(port2).then(function (res2) {
            return res2;
          }, function () {
            clearProxyCache();
            return lunaThenDirect();
          });
        });
      });
    });
  }

  function buildProxyUrl(port, targetUrl, referer) {
    return "http://127.0.0.1:" + port + "/p?u=" + encodeURIComponent(targetUrl) +
      "&r=" + encodeURIComponent(referer || MEDIASET_REFERER);
  }

  function clearProxyCache() {
    proxyPortCache = 0;
  }

  var api = {
    ATRES_REFERER: ATRES_REFERER,
    MEDIASET_REFERER: MEDIASET_REFERER,
    MEDIASET_NO_SERVICE: MEDIASET_NO_SERVICE,
    resolveAtresmedia: resolveAtresmedia,
    resolveMediaset: resolveMediaset,
    mediasetCode: mediasetCode,
    startProxy: startProxy,
    activateProxy: activateProxy,
    lunaRequest: lunaRequest,
    buildProxyUrl: buildProxyUrl,
    clearProxyCache: clearProxyCache,
    fetchWithTimeout: fetchWithTimeout,
    fetchTextWithTimeout: fetchTextWithTimeout,
    isDebridUrlAllowed: isDebridUrlAllowed,
    requestDebrid: requestDebrid
  };

  root.MiRinconOfficial = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
