/* Mi Rincón — Búsqueda de fuentes en Torrentio y análisis de cada enlace
   (calidad, tamaño, seeds, idioma, nombre de archivo y marca debrid), además de
   orden y filtro según el ajuste «Idioma al buscar fuentes».
   ES5/ES6 básico para Chromium 68+ (sin optional chaining, ?? ni replaceAll). */
(function (root) {
  "use strict";

  var TORRENTIO_BASE = "https://torrentio.strem.fun/stream/";
  var VIDEO_EXTS = /\.(mkv|mp4|avi|m4v|webm)$/i;

  function makeError(message, status, code) {
    var err = new Error(message);
    err.status = status || 0;
    err.code = code || "network";
    return err;
  }

  function trimStr(value) {
    return String(value === null || value === undefined ? "" : value).replace(/^\s+|\s+$/g, "");
  }

  function getFetch(options) {
    if (options && typeof options.fetch === "function") return options.fetch;
    if (root && typeof root.fetch === "function") return root.fetch;
    if (typeof fetch === "function") return fetch;
    return null;
  }

  function torrentioUrl(mediaType, imdbId, season, episode) {
    var extra = typeof window !== "undefined" ? window.MiRinconDebridExtra : null;
    var cfg = extra ? extra.getTorrentioDebridParam() : "";
    var base = cfg ? (TORRENTIO_BASE + "/" + cfg) : TORRENTIO_BASE;
    var id = trimStr(imdbId);
    if (!id) return "";
    if (mediaType === "tv") {
      var s = parseInt(season, 10);
      var e = parseInt(episode, 10);
      if (isNaN(s)) s = 1;
      if (isNaN(e)) e = 1;
      return TORRENTIO_BASE + "series/" + encodeURIComponent(id) + ":" + String(s) + ":" + String(e) + ".json";
    }
    return TORRENTIO_BASE + "movie/" + encodeURIComponent(id) + ".json";
  }

  function fetchTorrentioStreams(url, options) {
    options = options || {};
    var fetchFn = getFetch(options);
    return new Promise(function (resolve, reject) {
      if (!url) {
        reject(makeError("URL de Torrentio vacía", 0, "bad_url"));
        return;
      }
      if (!fetchFn) {
        reject(makeError("fetch no disponible", 0, "network"));
        return;
      }
      var done = false;
      var ctrl = null;
      var opts = {
        method: "GET",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      };
      if (options.headers && typeof options.headers === "object") {
        for (var hk in options.headers) {
          if (Object.prototype.hasOwnProperty.call(options.headers, hk)) {
            opts.headers[hk] = options.headers[hk];
          }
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
        reject(makeError("timeout", 0, "network"));
      }, typeof options.timeoutMs === "number" ? options.timeoutMs : 20000);
      function finish(fn, value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        fn(value);
      }
      try {
        Promise.resolve(fetchFn(url, opts)).then(function (resp) {
          if (done) return;
          var status = resp && typeof resp.status === "number" ? resp.status : 0;
          var ok = !!(resp && (resp.ok === true || (status >= 200 && status < 300)));
          if (!ok) {
            finish(reject, makeError("HTTP " + status, status, status === 0 ? "network" : "http"));
            return;
          }
          var bodyPromise;
          try {
            bodyPromise = resp.json();
          } catch (e3) {
            finish(reject, makeError("Respuesta no válida de Torrentio", status, "bad_json"));
            return;
          }
          Promise.resolve(bodyPromise).then(function (data) {
            if (data === null) {
              finish(resolve, []);
              return;
            }
            if (data && !Array.isArray(data) && Array.isArray(data.streams)) data = data.streams;
            if (!Array.isArray(data)) {
              finish(reject, makeError("Respuesta no válida de Torrentio", status, "bad_json"));
              return;
            }
            finish(resolve, data);
          }, function () {
            finish(reject, makeError("Respuesta no válida de Torrentio", 0, "bad_json"));
          });
        }, function (err) {
          finish(reject, makeError(err && err.message ? err.message : "network", 0, "network"));
        });
      } catch (e4) {
        finish(reject, makeError(e4 && e4.message ? e4.message : "network", 0, "network"));
      }
    });
  }

  // ---------- Análisis de calidad, tamaño, seeds, idioma, nombre y marca ----------

  function detectQuality(text) {
    var t = String(text || "").toLowerCase();
    if (t.indexOf("2160p") !== -1 || /(^|[^a-z0-9])4k([^a-z0-9]|$)/.test(t)) {
      return { label: "4K", rank: 4 };
    }
    if (t.indexOf("1080p") !== -1) return { label: "1080p", rank: 3 };
    if (t.indexOf("720p") !== -1) return { label: "720p", rank: 2 };
    if (t.indexOf("480p") !== -1) return { label: "480p", rank: 1 };
    return { label: "Otra", rank: 0 };
  }

  function detectSize(text) {
    var t = String(text || "");
    var m = /💾\uFE0F?\s*([0-9]+(?:[.,][0-9]+)?\s*(?:TB|GB|MB|KB))/i.exec(t);
    if (m) return m[1].replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
    var m2 = /(^|[^a-z0-9])([0-9]+(?:[.,][0-9]+)?\s*(?:TB|GB|MB|KB))([^a-z0-9]|$)/i.exec(t);
    if (m2) return m2[2].replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
    return "";
  }

  function detectSeeds(text) {
    var t = String(text || "");
    var m = /👤\uFE0F?\s*([0-9]+)/.exec(t);
    if (m) return parseInt(m[1], 10);
    var m2 = /(?:seeders?|seeds?)\s*[:=]?\s*([0-9]+)/i.exec(t);
    if (m2) return parseInt(m2[1], 10);
    return null;
  }

  function normalizeForLang(text) {
    return String(text || "").toLowerCase().replace(/[._\-\[\](){}\/\\,;:|+]+/g, " ");
  }

  function detectLanguages(text) {
    var raw = String(text || "");
    var lower = raw.toLowerCase();
    var norm = normalizeForLang(raw);
    var out = [];
    var castellano = lower.indexOf("🇪🇸") !== -1 ||
      /(^|[^a-z0-9])(spanish|espanol|español|castellano|cast|esp)([^a-z0-9]|$)/i.test(norm);
    if (castellano) out.push("Castellano");
    var latino = lower.indexOf("🇲🇽") !== -1 ||
      /(^|[^a-z0-9])(latino|lat)([^a-z0-9]|$)/i.test(norm);
    if (latino) out.push("Latino");
    var vose = /(^|[^a-z0-9])(vose|vos|sub|subs|subtitulad[oa]s?)([^a-z0-9]|$)/i.test(norm);
    if (vose) out.push("VOSE");
    return out;
  }

  function firstLine(text) {
    var lines = String(text || "").split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = trimStr(lines[i]);
      if (line) return line;
    }
    return "";
  }

  function extractFilename(stream) {
    var hints = stream && stream.behaviorHints;
    var hintName = hints && typeof hints.filename === "string" ? trimStr(hints.filename) : "";
    if (hintName) return hintName;
    return firstLine(stream && stream.title ? stream.title : "");
  }

  function detectBadge(name) {
    var s = String(name || "");
    if (/\[RD\+\]/i.test(s)) return "[RD+]";
    if (/\[AD\+\]/i.test(s)) return "[AD+]";
    return "";
  }

  /** Las LG de 2020 a 2022 (webOS 5, 6 y 22: Chromium 68 a 93) no admiten audio DTS. */
  function tvLacksDts(userAgent) {
    var m = /Chrome\/(\d+)/.exec(String(userAgent || ""));
    var version = m ? parseInt(m[1], 10) : 0;
    return version >= 68 && version < 94;
  }

  /**
   * Riesgo de que la tele no pueda abrir el archivo, según lo que dice su nombre:
   * 0 = nada en contra, 1 = dudoso (REMUX sin audio compatible indicado), 2 = probable
   * (TrueHD, DTS o AVI/XviD). El audio solo cuenta en las teles sin DTS: en las demás no se
   * relega ninguna fuente de más calidad. Solo sirve para ordenar: no descarta fuentes.
   */
  function detectRisk(text, userAgent) {
    var t = normalizeForLang(text);
    var compatibleAudio = /(^|[^a-z0-9])(aac|ac3|e ?ac3|ddp?\+?|ddpa?[257] [01]|dd\+?[257] [01])([^a-z0-9]|$)/.test(t);
    var badAudio = /(^|[^a-z0-9])(true ?hd|dts)/.test(t);
    if (/(^|[^a-z0-9])(avi|xvid|divx)([^a-z0-9]|$)/.test(t)) return 2;
    if (!tvLacksDts(userAgent)) return 0;
    if (badAudio) return compatibleAudio ? 1 : 2;
    if (/(^|[^a-z0-9])(bd)?remux([^a-z0-9]|$)/.test(t) && !compatibleAudio) return 1;
    return 0;
  }

  function parseSource(stream) {
    if (!stream || typeof stream !== "object") return null;
    var rawHash = stream.infoHash;
    var hash = trimStr(rawHash);
    if (!hash) return null;
    var name = String(stream.name || "");
    var title = String(stream.title || "");
    var combined = name + "\n" + title;
    var quality = detectQuality(combined);
    var languages = detectLanguages(combined);
    return {
      infoHash: hash,
      fileIdx: stream.fileIdx,
      name: name,
      title: title,
      quality: quality.label,
      qualityRank: quality.rank,
      size: detectSize(combined),
      seeds: detectSeeds(combined),
      languages: languages,
      isSpanish: languages.indexOf("Castellano") !== -1,
      filename: extractFilename(stream),
      risk: detectRisk(combined + "\n" + extractFilename(stream), root.navigator && root.navigator.userAgent),
      badge: detectBadge(name)
    };
  }

  function parseStreams(streams) {
    var out = [];
    if (!Array.isArray(streams)) return out;
    for (var i = 0; i < streams.length; i++) {
      var parsed = parseSource(streams[i]);
      if (parsed) out.push(parsed);
    }
    return out;
  }

  // ---------- Orden y filtro ----------

  function qualityRankOf(src) {
    if (src && typeof src.qualityRank === "number" && isFinite(src.qualityRank)) return src.qualityRank;
    var q = src && src.quality ? String(src.quality) : "";
    if (/4k|2160p/i.test(q)) return 4;
    if (/1080p/i.test(q)) return 3;
    if (/720p/i.test(q)) return 2;
    if (/480p/i.test(q)) return 1;
    return 0;
  }

  function isSpanishOf(src) {
    if (src && typeof src.isSpanish === "boolean") return src.isSpanish;
    if (src && Array.isArray(src.languages)) return src.languages.indexOf("Castellano") !== -1;
    if (src && typeof src.languages === "string") return /castellano/i.test(src.languages);
    return false;
  }

  function seedsOf(src) {
    if (src && typeof src.seeds === "number" && isFinite(src.seeds)) return src.seeds;
    return -1;
  }

  var avoid4k = false;

  /** Las teles Full HD no abren vídeo 4K: con true, esas fuentes cuentan como poco compatibles. */
  function setAvoid4k(value) {
    avoid4k = value === true;
  }

  function riskOf(src) {
    if (avoid4k && qualityRankOf(src) === 4) return 2;
    return src && typeof src.risk === "number" ? src.risk : 0;
  }

  function compareQualityLevel(a, b) {
    if (riskOf(a) !== riskOf(b)) return riskOf(a) - riskOf(b);
    var qa = qualityRankOf(a);
    var qb = qualityRankOf(b);
    if (qa !== qb) return qb - qa;
    var sa = isSpanishOf(a) ? 0 : 1;
    var sb = isSpanishOf(b) ? 0 : 1;
    if (sa !== sb) return sa - sb;
    var seA = seedsOf(a);
    var seB = seedsOf(b);
    if (seA !== seB) return seB - seA;
    return 0;
  }

  function compareSpanishFirst(a, b) {
    var sa = isSpanishOf(a) ? 0 : 1;
    var sb = isSpanishOf(b) ? 0 : 1;
    if (sa !== sb) return sa - sb;
    if (riskOf(a) !== riskOf(b)) return riskOf(a) - riskOf(b);
    var qa = qualityRankOf(a);
    var qb = qualityRankOf(b);
    if (qa !== qb) return qb - qa;
    var seA = seedsOf(a);
    var seB = seedsOf(b);
    if (seA !== seB) return seB - seA;
    return 0;
  }

  /**
   * Devuelve una lista nueva ordenada y, en modo spanish_only, filtrada.
   * mode: "quality" | "spanish" | "spanish_only" (por defecto "spanish").
   */
  function sortAndFilter(sources, mode) {
    var list = Array.isArray(sources) ? sources : [];
    var m = mode === "quality" || mode === "spanish_only" ? mode : "spanish";
    var filtered = [];
    var extra = typeof window !== "undefined" ? window.MiRinconDebridExtra : null;
    for (var i = 0; i < list.length; i++) {
      if (!list[i]) continue;
      if (m === "spanish_only" && !isSpanishOf(list[i])) continue;
      if (extra && extra.isExcludedSource(list[i])) continue;
      if (extra && extra.isBrokenSource(list[i].infoHash)) continue;
      filtered.push({ src: list[i], idx: i });
    }
    filtered.sort(function (a, b) {
      var cmp = m === "quality" ? compareQualityLevel(a.src, b.src) : compareSpanishFirst(a.src, b.src);
      if (cmp !== 0) return cmp;
      return a.idx - b.idx;
    });
    var out = [];
    for (var j = 0; j < filtered.length; j++) out.push(filtered[j].src);
    return out;
  }

  /** Siguiente fuente que probar tras un fallo: la primera de la lista sin probar y del mismo idioma
   * (con castellano elegido no se pasa a otro idioma). Devuelve -1 si no queda ninguna. */
  function nextSourceIndex(list, tried, current) {
    for (var i = 0; i < list.length; i++) {
      if (tried.indexOf(list[i]) !== -1) continue;
      if (isSpanishOf(list[i]) !== isSpanishOf(current)) continue;
      return i;
    }
    return -1;
  }

  var api = {
    TORRENTIO_BASE: TORRENTIO_BASE,
    VIDEO_EXTS: VIDEO_EXTS,
    torrentioUrl: torrentioUrl,
    fetchTorrentioStreams: fetchTorrentioStreams,
    detectQuality: detectQuality,
    detectSize: detectSize,
    detectSeeds: detectSeeds,
    detectLanguages: detectLanguages,
    extractFilename: extractFilename,
    detectBadge: detectBadge,
    detectRisk: detectRisk,
    riskOf: riskOf,
    setAvoid4k: setAvoid4k,
    nextSourceIndex: nextSourceIndex,
    parseSource: parseSource,
    parseStreams: parseStreams,
    sortAndFilter: sortAndFilter
  };

  root.MiRinconSources = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
