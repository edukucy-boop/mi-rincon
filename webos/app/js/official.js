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

  /** Arranca el servicio local de proxy si hace falta y devuelve su puerto (o null). */
  function startProxy() {
    if (proxyPortCache) return Promise.resolve(proxyPortCache);
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () { finish(0); }, 5000);
      function finish(port) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (port > 0) {
          proxyPortCache = port;
          resolve(port);
        } else {
          resolve(null);
        }
      }
      function handleMessage(msg) {
        var data = msg;
        if (typeof data === "string") {
          try { data = JSON.parse(data); } catch (e) { finish(0); return; }
        }
        if (data && typeof data === "object") {
          var p = parseInt(data.port, 10);
          if (!isNaN(p) && p > 0) finish(p);
          else finish(0);
        } else {
          finish(0);
        }
      }
      try {
        var BridgeCtor = root.WebOSServiceBridge || (typeof WebOSServiceBridge !== "undefined" ? WebOSServiceBridge : null);
        if (typeof BridgeCtor === "function") {
          var bridge = new BridgeCtor();
          bridge.onservicecallback = function (msg) { handleMessage(msg); };
          bridge.call("luna://com.mirincon.webos.proxy/start", JSON.stringify({}));
          return;
        }
        if (root.webOS && root.webOS.service && typeof root.webOS.service.request === "function") {
          root.webOS.service.request("luna://com.mirincon.webos.proxy/", {
            method: "start",
            parameters: {},
            onSuccess: function (res) { handleMessage(res); },
            onFailure: function () { finish(0); }
          });
          return;
        }
        var Palm = root.PalmServiceBridge || (typeof PalmServiceBridge !== "undefined" ? PalmServiceBridge : null);
        if (typeof Palm === "function") {
          var palmBridge = new Palm();
          palmBridge.onservicecallback = function (msg) { handleMessage(msg); };
          palmBridge.call("luna://com.mirincon.webos.proxy/start", "{}");
          return;
        }
        finish(0);
      } catch (e) {
        finish(0);
      }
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
    buildProxyUrl: buildProxyUrl,
    clearProxyCache: clearProxyCache,
    fetchWithTimeout: fetchWithTimeout
  };

  root.MiRinconOfficial = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
