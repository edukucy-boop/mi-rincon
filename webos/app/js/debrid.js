/* Mi Rincón — Resolución de una fuente Torrentio con Real-Debrid o AllDebrid.
   Real-Debrid usa MiRinconRd.getValidToken() y todas las peticiones pasan por el
   proxy local (/rd). AllDebrid usa MiRinconAllDebrid.getApiKey() y también pasa por
   el proxy local. No se borra ningún torrent de la cuenta del usuario.
   ES5/ES6 básico para Chromium 68+ (sin optional chaining, ?? ni replaceAll). */
(function (root) {
  "use strict";

  var RD_API = "https://api.real-debrid.com/rest/1.0";
  var AD_API = "https://api.alldebrid.com";
  var POLL_INTERVAL_MS = 3000;
  var MAX_WAIT_MS = 60000;
  var CACHE_ERROR_TEXT = "Esta fuente no está disponible en caché";
  var VIDEO_EXTS = ["mkv", "mp4", "avi", "m4v", "webm"];

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function makeError(message, status, code) {
    var err = new Error(message);
    err.status = status || 0;
    err.code = code || "network";
    return err;
  }

  function getRd(options) {
    if (options && options.Rd) return options.Rd;
    return root.MiRinconRd || null;
  }

  function getAd(options) {
    if (options && options.Ad) return options.Ad;
    return root.MiRinconAllDebrid || null;
  }

  function nowMs(options) {
    if (options && typeof options.now === "function") return options.now();
    return Date.now();
  }

  function sleep(delayMs, options) {
    if (options && typeof options.sleep === "function") return Promise.resolve(options.sleep(delayMs));
    return new Promise(function (resolve) { setTimeout(resolve, delayMs); });
  }

  function pollInterval(options) {
    return options && typeof options.pollIntervalMs === "number" ? options.pollIntervalMs : POLL_INTERVAL_MS;
  }

  function maxWait(options) {
    return options && typeof options.maxWaitMs === "number" ? options.maxWaitMs : MAX_WAIT_MS;
  }

  function isNumericFileIdx(value) {
    if (typeof value === "number") {
      return isFinite(value) && value >= 0 && Math.floor(value) === value;
    }
    if (typeof value === "string") {
      return /^\d+$/.test(value.replace(/^\s+|\s+$/g, ""));
    }
    return false;
  }

  function isVideoFilename(name) {
    var n = String(name || "");
    var q = n.indexOf("?");
    if (q !== -1) n = n.slice(0, q);
    for (var i = 0; i < VIDEO_EXTS.length; i++) {
      var ext = "." + VIDEO_EXTS[i];
      if (n.length > ext.length && n.slice(n.length - ext.length).toLowerCase() === ext) return true;
    }
    return false;
  }

  function baseName(path) {
    var parts = String(path || "").split("/");
    return parts[parts.length - 1].replace(/^\s+|\s+$/g, "").toLowerCase();
  }

  /** Elige el archivo de la fuente entre [{ id, name, size }], igual que Android: primero por nombre,
   * después por posición y, si no, el vídeo más grande. Los id empiezan en 1 y fileIdx (Torrentio) en 0. */
  function pickFile(files, source) {
    if (!Array.isArray(files) || !files.length) return null;
    var i;
    var videos = [];
    for (i = 0; i < files.length; i++) {
      if (isVideoFilename(files[i].name)) videos.push(files[i]);
    }
    if (!videos.length) videos = files;
    var wanted = baseName(source && source.filename);
    if (wanted) {
      for (i = 0; i < videos.length; i++) {
        if (baseName(videos[i].name) === wanted) return videos[i];
      }
    }
    if (isNumericFileIdx(source && source.fileIdx)) {
      var id = Number(source.fileIdx) + 1;
      for (i = 0; i < files.length; i++) {
        if (Number(files[i].id) === id) return files[i];
      }
    }
    var best = videos[0];
    for (i = 1; i < videos.length; i++) {
      if (videos[i].size > best.size) best = videos[i];
    }
    return best;
  }

  /** Estado HTTP y código de error de la API, para que el aviso en pantalla diga qué ha fallado. */
  function httpError(message, resp) {
    var status = resp && resp.status ? resp.status : 0;
    var code = resp && resp.data && (typeof resp.data.error_code === "number") ? resp.data.error_code : null;
    var detail = status ? " (HTTP " + status + (code !== null ? ", código " + code : "") + ")" : "";
    return makeError(message + detail, status, "http");
  }

  // ======================================================================
  //  Real-Debrid
  // ======================================================================

  function getRdToken(options) {
    var rd = getRd(options);
    if (!rd || typeof rd.getValidToken !== "function") {
      return Promise.reject(makeError("Real-Debrid no disponible", 0, "no_service"));
    }
    return Promise.resolve().then(function () {
      return rd.getValidToken();
    }).then(function (token) {
      if (!token) throw makeError("Token de Real-Debrid no válido", 0, "no_token");
      return String(token);
    });
  }

  function rdRequest(rd, token, url, method, body, options) {
    var headers = { "Authorization": "Bearer " + String(token || "") };
    if (method === "POST") headers["Content-Type"] = "application/x-www-form-urlencoded";
    var opts = {
      method: method,
      headers: headers,
      timeoutMs: options && typeof options.timeoutMs === "number" ? options.timeoutMs : 20000
    };
    if (method === "POST") opts.body = body || "";
    return rd.apiRequest(url, opts);
  }

  function rdFiles(info) {
    var out = [];
    var files = info && Array.isArray(info.files) ? info.files : [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!f) continue;
      out.push({
        id: f.id,
        name: String(f.path || ""),
        size: Number(f.bytes) || 0,
        selected: f.selected === 1 || f.selected === true
      });
    }
    return out;
  }

  /** Los enlaces de Real-Debrid siguen el orden de los archivos seleccionados. */
  function chooseRdLink(info, source) {
    var links = info && Array.isArray(info.links) ? info.links : [];
    if (!links.length) return null;
    var selected = rdFiles(info).filter(function (f) { return f.selected; });
    if (selected.length === links.length) {
      var index = selected.indexOf(pickFile(selected, source));
      if (index >= 0) return links[index];
    }
    return links[0];
  }

  /** Consulta el torrent hasta que done(estado) se cumpla. */
  function pollRdTorrent(rd, token, torrentId, done, options) {
    var interval = pollInterval(options);
    var limit = maxWait(options);
    var start = nowMs(options);
    function query() {
      var url = RD_API + "/torrents/info/" + encodeURIComponent(torrentId);
      return rdRequest(rd, token, url, "GET", null, options).then(function (resp) {
        if (!resp || !resp.ok || !resp.data) {
          throw httpError("No se pudo consultar el estado en Real-Debrid", resp);
        }
        var info = resp.data;
        var status = String(info.status || "").toLowerCase();
        if (status === "error" || status === "magnet_error" || status === "virus" || status === "dead") {
          throw makeError("Real-Debrid: " + status, 0, "rd_status");
        }
        if (done(status)) return info;
        var elapsed = nowMs(options) - start;
        if (elapsed >= limit) {
          throw makeError(CACHE_ERROR_TEXT, 0, "not_cached");
        }
        var wait = Math.min(interval, Math.max(0, limit - elapsed));
        return sleep(wait, options).then(query);
      });
    }
    return query();
  }

  function isRdDownloaded(status) {
    return status === "downloaded";
  }

  /** Real-Debrid solo admite elegir archivo cuando ha leído el imán (waiting_files_selection). */
  function isRdPastConversion(status) {
    return status !== "" && status !== "magnet_conversion";
  }

  function resolveRealDebrid(source, options) {
    options = options || {};
    var rd = getRd(options);
    if (!rd || typeof rd.apiRequest !== "function") {
      return Promise.reject(makeError("Real-Debrid no disponible", 0, "no_service"));
    }
    if (!source || !source.infoHash) {
      return Promise.reject(makeError("Fuente sin infoHash", 0, "bad_source"));
    }
    return getRdToken(options).then(function (token) {
      var magnet = "magnet:?xt=urn:btih:" + String(source.infoHash);
      var addUrl = RD_API + "/torrents/addMagnet";
      return rdRequest(rd, token, addUrl, "POST", "magnet=" + encodeURIComponent(magnet), options)
        .then(function (resp) {
          if (!resp || !resp.ok || !resp.data || !resp.data.id) {
            throw httpError("No se pudo añadir el imán a Real-Debrid", resp);
          }
          var torrentId = String(resp.data.id);
          return pollRdTorrent(rd, token, torrentId, isRdPastConversion, options)
            .then(function (converted) {
              if (String(converted.status).toLowerCase() !== "waiting_files_selection") return null;
              var target = pickFile(rdFiles(converted), source);
              if (!target) throw makeError("Real-Debrid no devolvió archivos", 0, "no_files");
              var selectUrl = RD_API + "/torrents/selectFiles/" + encodeURIComponent(torrentId);
              return rdRequest(rd, token, selectUrl, "POST", "files=" + encodeURIComponent(String(target.id)), options)
                .then(function (selResp) {
                  if (!selResp || !selResp.ok) {
                    throw httpError("No se pudo seleccionar el archivo en Real-Debrid", selResp);
                  }
                });
            })
            .then(function () {
              return pollRdTorrent(rd, token, torrentId, isRdDownloaded, options);
            })
            .then(function (info) {
              var link = chooseRdLink(info, source);
              if (!link) throw makeError("Real-Debrid no devolvió enlaces", 0, "no_links");
              var unUrl = RD_API + "/unrestrict/link";
              return rdRequest(rd, token, unUrl, "POST", "link=" + encodeURIComponent(String(link)), options)
                .then(function (unResp) {
                  if (!unResp || !unResp.ok || !unResp.data || !unResp.data.download) {
                    throw httpError("No se pudo desbloquear el enlace en Real-Debrid", unResp);
                  }
                  return String(unResp.data.download);
                });
            });
        });
    });
  }

  // ======================================================================
  //  AllDebrid
  // ======================================================================

  function adRequest(ad, key, url, method, body, options) {
    var headers = { "Authorization": "Bearer " + String(key || "") };
    if (method === "POST") headers["Content-Type"] = "application/x-www-form-urlencoded";
    var opts = {
      method: method,
      headers: headers,
      timeoutMs: options && typeof options.timeoutMs === "number" ? options.timeoutMs : 20000
    };
    if (method === "POST") opts.body = body || "";
    return ad.apiRequest(url, opts);
  }

  function adPayloadError(payload) {
    if (!payload || typeof payload !== "object") return null;
    if (payload.status === "error") {
      var err = payload.error;
      if (err && typeof err === "object") return err;
      return { code: "ERROR", message: "Error de AllDebrid" };
    }
    if (payload.error && typeof payload.error === "object" && payload.error.code) return payload.error;
    return null;
  }

  function adData(payload) {
    if (!payload || typeof payload !== "object") return null;
    if (payload.data && typeof payload.data === "object") return payload.data;
    return payload;
  }

  function pickAdMagnet(magnets, id) {
    if (!magnets) return null;
    if (Array.isArray(magnets)) {
      if (id !== undefined && id !== null) {
        for (var i = 0; i < magnets.length; i++) {
          var m = magnets[i];
          if (m && String(m.id) === String(id)) return m;
        }
      }
      return magnets.length ? magnets[0] : null;
    }
    if (typeof magnets === "object") {
      if (hasOwn(magnets, "id")) return magnets;
      // A veces llegan indexados por id: {"123": {...}}.
      var keys = Object.keys(magnets);
      if (id !== undefined && id !== null && hasOwn(magnets, String(id))) return magnets[String(id)];
      return keys.length && typeof magnets[keys[0]] === "object" ? magnets[keys[0]] : null;
    }
    return null;
  }

  function pollAdStatus(ad, key, magnetId, options) {
    var interval = pollInterval(options);
    var limit = maxWait(options);
    var start = nowMs(options);
    function query() {
      var url = AD_API + "/v4.1/magnet/status";
      var body = "id=" + encodeURIComponent(String(magnetId));
      return adRequest(ad, key, url, "POST", body, options).then(function (resp) {
        if (!resp || !resp.ok || !resp.data) {
          throw httpError("No se pudo consultar el estado en AllDebrid", resp);
        }
        var payload = resp.data;
        var error = adPayloadError(payload);
        if (error) throw makeError("AllDebrid: " + String(error.code || "error"), resp.status, "ad_error");
        var data = adData(payload);
        var magnet = pickAdMagnet(data ? data.magnets : null, magnetId);
        if (!magnet) throw makeError("AllDebrid no devolvió el imán", resp.status, "ad_error");
        var code = parseInt(magnet.statusCode, 10);
        if (!isNaN(code)) {
          if (code === 4) return magnet;
          if (code >= 5) throw makeError("AllDebrid: estado " + code, 0, "ad_status");
        }
        var elapsed = nowMs(options) - start;
        if (elapsed >= limit) {
          throw makeError(CACHE_ERROR_TEXT, 0, "not_cached");
        }
        var wait = Math.min(interval, Math.max(0, limit - elapsed));
        return sleep(wait, options).then(query);
      });
    }
    return query();
  }

  /** AllDebrid devuelve un árbol: n = nombre, s = tamaño, l = enlace, e = contenido de la carpeta. */
  function flattenAdFiles(nodes, parent, out) {
    if (!Array.isArray(nodes)) return out;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!node) continue;
      var path = parent ? parent + "/" + String(node.n || "") : String(node.n || "");
      if (Array.isArray(node.e)) {
        flattenAdFiles(node.e, path, out);
      } else {
        out.push({ id: out.length + 1, name: path, size: Number(node.s) || 0, link: node.l ? String(node.l) : "" });
      }
    }
    return out;
  }

  function fetchAdFiles(ad, key, magnetId, options) {
    var url = AD_API + "/v4/magnet/files";
    var body = "id[]=" + encodeURIComponent(String(magnetId));
    return adRequest(ad, key, url, "POST", body, options).then(function (resp) {
      if (!resp || !resp.ok || !resp.data) {
        throw httpError("No se pudieron obtener los archivos de AllDebrid", resp);
      }
      var payload = resp.data;
      var error = adPayloadError(payload);
      if (error) throw makeError("AllDebrid: " + String(error.code || "error"), resp.status, "ad_error");
      var data = adData(payload);
      var magnet = pickAdMagnet(data ? data.magnets : null, magnetId);
      if (magnet && magnet.error) throw makeError("AllDebrid: " + String(magnet.error.code || "error"), resp.status, "ad_error");
      var out = flattenAdFiles(magnet ? magnet.files : null, "", []);
      if (!out.length) throw makeError("AllDebrid no devolvió archivos", 0, "no_links");
      return out;
    });
  }

  function unlockAd(ad, key, link, options) {
    var url = AD_API + "/v4/link/unlock?agent=mirincon&link=" + encodeURIComponent(String(link || ""));
    return adRequest(ad, key, url, "GET", null, options).then(function (resp) {
      if (!resp || !resp.ok || !resp.data) {
        throw httpError("No se pudo desbloquear el enlace en AllDebrid", resp);
      }
      var payload = resp.data;
      var error = adPayloadError(payload);
      if (error) throw makeError("AllDebrid: " + String(error.code || "error"), resp.status, "ad_error");
      var data = adData(payload);
      if (!data || !data.link) throw makeError("AllDebrid no devolvió enlace", 0, "no_link");
      return String(data.link);
    });
  }

  function resolveAllDebrid(source, options) {
    options = options || {};
    var ad = getAd(options);
    if (!ad || typeof ad.apiRequest !== "function" || typeof ad.getApiKey !== "function") {
      return Promise.reject(makeError("AllDebrid no disponible", 0, "no_service"));
    }
    if (!source || !source.infoHash) {
      return Promise.reject(makeError("Fuente sin infoHash", 0, "bad_source"));
    }
    var key = ad.getApiKey();
    if (!key) return Promise.reject(makeError("Sin conexión con AllDebrid", 0, "no_api_key"));
    var magnet = "magnet:?xt=urn:btih:" + String(source.infoHash);
    var uploadUrl = AD_API + "/v4/magnet/upload";
    var body = "magnets[]=" + encodeURIComponent(magnet);
    return adRequest(ad, String(key), uploadUrl, "POST", body, options).then(function (resp) {
      if (!resp || !resp.ok || !resp.data) {
        throw httpError("No se pudo añadir el imán a AllDebrid", resp);
      }
      var payload = resp.data;
      var error = adPayloadError(payload);
      if (error) throw makeError("AllDebrid: " + String(error.code || "error"), resp.status, "ad_error");
      var data = adData(payload);
      var first = pickAdMagnet(data ? data.magnets : null, null);
      if (first && first.error) throw makeError("AllDebrid: " + String(first.error.code || "error"), resp.status, "ad_error");
      if (!first || !first.id) throw makeError("AllDebrid no devolvió el imán", resp.status, "ad_error");
      var magnetId = String(first.id);
      return pollAdStatus(ad, String(key), magnetId, options).then(function () {
        return fetchAdFiles(ad, String(key), magnetId, options);
      }).then(function (files) {
        var chosen = pickFile(files, source);
        if (!chosen || !chosen.link) throw makeError("AllDebrid no devolvió archivo", 0, "no_links");
        return unlockAd(ad, String(key), chosen.link, options);
      });
    });
  }

  // ======================================================================
  //  Orquestador principal + respaldo
  // ======================================================================

  function defaultServices(options) {
    options = options || {};
    var rd = getRd(options);
    var ad = getAd(options);
    var stored = null;
    try {
      if (root.localStorage) stored = root.localStorage.getItem("mirincon_debrid_primary");
    } catch (e) {}
    var hasRd = !!(rd && typeof rd.getSession === "function" && rd.getSession());
    var hasAd = !!(ad && typeof ad.getSession === "function" && ad.getSession());
    if (hasRd && hasAd) {
      return stored === "alldebrid" ? ["alldebrid", "realdebrid"] : ["realdebrid", "alldebrid"];
    }
    if (hasAd) return ["alldebrid"];
    if (hasRd) return ["realdebrid"];
    return [];
  }

  function resolveSource(source, options) {
    options = options || {};
    if (source && source.directUrl) return Promise.resolve(source.directUrl);
    var services = Array.isArray(options.services) ? options.services.slice() : defaultServices(options);
    if (!services.length) {
      return Promise.reject(makeError("Sin servicio debrid conectado", 0, "no_service"));
    }
    function tryAt(i, lastErr) {
      if (i >= services.length) {
        return Promise.reject(lastErr || makeError("No se pudo preparar la fuente", 0, "all_failed"));
      }
      var svc = services[i];
      var promise;
      if (svc === "realdebrid") promise = resolveRealDebrid(source, options);
      else if (svc === "alldebrid") promise = resolveAllDebrid(source, options);
      else if (svc === "torbox" && root.MiRinconDebridExtra) promise = root.MiRinconDebridExtra.resolveWithTorBox(source);
      else promise = Promise.reject(makeError("Servicio debrid desconocido", 0, "bad_service"));
      return promise.then(function (url) {
        return url;
      }, function (err) {
        return tryAt(i + 1, err);
      });
    }
    return tryAt(0, null);
  }

  var api = {
    RD_API: RD_API,
    AD_API: AD_API,
    POLL_INTERVAL_MS: POLL_INTERVAL_MS,
    MAX_WAIT_MS: MAX_WAIT_MS,
    CACHE_ERROR_TEXT: CACHE_ERROR_TEXT,
    isNumericFileIdx: isNumericFileIdx,
    isVideoFilename: isVideoFilename,
    pickFile: pickFile,
    chooseRdLink: chooseRdLink,
    flattenAdFiles: flattenAdFiles,
    resolveRealDebrid: resolveRealDebrid,
    resolveAllDebrid: resolveAllDebrid,
    resolveSource: resolveSource
  };

  root.MiRinconDebrid = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
