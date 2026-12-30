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

  function pickRdLargestVideoIndex(files, linkCount) {
    if (!Array.isArray(files) || !files.length || linkCount <= 0) return -1;
    var anySelectedFlag = false;
    for (var i = 0; i < files.length; i++) {
      var f0 = files[i];
      if (f0 && (hasOwn(f0, "selected") || f0.selected !== undefined)) {
        if (f0.selected === 0 || f0.selected === 1 || f0.selected === true || f0.selected === false) {
          anySelectedFlag = true;
          break;
        }
      }
    }
    var selected = [];
    for (var j = 0; j < files.length; j++) {
      var f = files[j];
      if (!f || typeof f !== "object") continue;
      if (anySelectedFlag) {
        if (!(f.selected === 1 || f.selected === true)) continue;
      }
      selected.push(f);
    }
    if (selected.length !== linkCount) return -1;
    var bestIdx = -1;
    var bestBytes = -1;
    for (var k = 0; k < selected.length; k++) {
      var item = selected[k];
      var path = String(item && (item.path || item.filename || item.name) || "");
      if (!isVideoFilename(path)) continue;
      var bytes = Number(item && item.bytes);
      if (!isFinite(bytes)) bytes = 0;
      if (bestIdx === -1 || bytes > bestBytes) {
        bestIdx = k;
        bestBytes = bytes;
      }
    }
    return bestIdx;
  }

  function chooseRdLink(info, usedAll) {
    var links = info && Array.isArray(info.links) ? info.links : [];
    if (!links.length) return null;
    if (usedAll && links.length > 1 && info && Array.isArray(info.files)) {
      var idx = pickRdLargestVideoIndex(info.files, links.length);
      if (idx >= 0 && idx < links.length) return links[idx];
    }
    return links[0];
  }

  function pollRdTorrent(rd, token, torrentId, options) {
    var interval = pollInterval(options);
    var limit = maxWait(options);
    var start = nowMs(options);
    function query() {
      var url = RD_API + "/torrents/info/" + encodeURIComponent(torrentId);
      return rdRequest(rd, token, url, "GET", null, options).then(function (resp) {
        if (!resp || !resp.ok || !resp.data) {
          throw makeError("No se pudo consultar el estado en Real-Debrid", resp ? resp.status : 0, "http");
        }
        var info = resp.data;
        var status = String(info.status || "").toLowerCase();
        if (status === "downloaded") {
          if (!Array.isArray(info.links) || !info.links.length) {
            throw makeError("Real-Debrid no devolvió enlaces", 0, "no_links");
          }
          return info;
        }
        if (status === "error" || status === "magnet_error" || status === "virus" || status === "dead") {
          throw makeError("Real-Debrid: " + status, 0, "rd_status");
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
            throw makeError("No se pudo añadir el imán a Real-Debrid", resp ? resp.status : 0, "http");
          }
          var torrentId = String(resp.data.id);
          var numericFile = isNumericFileIdx(source.fileIdx);
          var filesParam = numericFile ? String(source.fileIdx).replace(/^\s+|\s+$/g, "") : "all";
          var selectUrl = RD_API + "/torrents/selectFiles/" + encodeURIComponent(torrentId);
          return rdRequest(rd, token, selectUrl, "POST", "files=" + encodeURIComponent(filesParam), options)
            .then(function (selResp) {
              if (!selResp || !selResp.ok) {
                throw makeError("No se pudo seleccionar el archivo en Real-Debrid", selResp ? selResp.status : 0, "http");
              }
              return pollRdTorrent(rd, token, torrentId, options);
            })
            .then(function (info) {
              var link = chooseRdLink(info, !numericFile);
              if (!link) throw makeError("Real-Debrid no devolvió enlaces", 0, "no_links");
              var unUrl = RD_API + "/unrestrict/link";
              return rdRequest(rd, token, unUrl, "POST", "link=" + encodeURIComponent(String(link)), options)
                .then(function (unResp) {
                  if (!unResp || !unResp.ok || !unResp.data || !unResp.data.download) {
                    throw makeError("No se pudo desbloquear el enlace en Real-Debrid", unResp ? unResp.status : 0, "http");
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
    if (typeof magnets === "object") return magnets;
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
          throw makeError("No se pudo consultar el estado en AllDebrid", resp ? resp.status : 0, "http");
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

  function flattenAdFiles(node, out) {
    if (!node) return;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) flattenAdFiles(node[i], out);
      return;
    }
    if (typeof node !== "object") return;
    if (typeof node.link === "string" && node.link) {
      out.push({
        id: node.id,
        name: String(node.name || node.filename || node.path || ""),
        size: Number(node.size) || 0,
        link: node.link
      });
    }
    if (Array.isArray(node.e)) flattenAdFiles(node.e, out);
    else if (node.e && typeof node.e === "object") flattenAdFiles(node.e, out);
    if (Array.isArray(node.files)) flattenAdFiles(node.files, out);
    else if (node.files && typeof node.files === "object") flattenAdFiles(node.files, out);
    if (Array.isArray(node.magnets)) flattenAdFiles(node.magnets, out);
    else if (node.magnets && typeof node.magnets === "object") flattenAdFiles(node.magnets, out);
    // Algunas respuestas agrupan los archivos en objetos indexados por id: recorre
    // cualquier colección anidada que no sea una de las claves ya visitadas.
    for (var key in node) {
      if (!hasOwn(node, key)) continue;
      if (key === "e" || key === "files" || key === "magnets" || key === "link") continue;
      var child = node[key];
      if (child && typeof child === "object") flattenAdFiles(child, out);
    }
  }

  function fetchAdFiles(ad, key, magnetId, options) {
    var url = AD_API + "/v4/magnet/files";
    var body = "id[]=" + encodeURIComponent(String(magnetId));
    return adRequest(ad, key, url, "POST", body, options).then(function (resp) {
      if (!resp || !resp.ok || !resp.data) {
        throw makeError("No se pudieron obtener los archivos de AllDebrid", resp ? resp.status : 0, "http");
      }
      var payload = resp.data;
      var error = adPayloadError(payload);
      if (error) throw makeError("AllDebrid: " + String(error.code || "error"), resp.status, "ad_error");
      var data = adData(payload);
      var out = [];
      flattenAdFiles(data, out);
      if (!out.length) throw makeError("AllDebrid no devolvió archivos", 0, "no_links");
      return out;
    });
  }

  function chooseAdFile(files, source) {
    if (!Array.isArray(files) || !files.length) return null;
    var videoFiles = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!f || !f.link) continue;
      if (isVideoFilename(f.name)) videoFiles.push(f);
    }
    if (isNumericFileIdx(source && source.fileIdx)) {
      var idx = parseInt(String(source.fileIdx).replace(/^\s+|\s+$/g, ""), 10);
      if (!isNaN(idx) && idx >= 0 && idx < videoFiles.length) return videoFiles[idx];
    }
    if (videoFiles.length) {
      var best = videoFiles[0];
      for (var j = 1; j < videoFiles.length; j++) {
        var bytes = Number(videoFiles[j].size) || 0;
        var bestBytes = Number(best.size) || 0;
        if (bytes > bestBytes) best = videoFiles[j];
      }
      return best;
    }
    return files[0];
  }

  function unlockAd(ad, key, link, options) {
    var url = AD_API + "/v4/link/unlock?agent=mirincon&link=" + encodeURIComponent(String(link || ""));
    return adRequest(ad, key, url, "GET", null, options).then(function (resp) {
      if (!resp || !resp.ok || !resp.data) {
        throw makeError("No se pudo desbloquear el enlace en AllDebrid", resp ? resp.status : 0, "http");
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
        throw makeError("No se pudo añadir el imán a AllDebrid", resp ? resp.status : 0, "http");
      }
      var payload = resp.data;
      var error = adPayloadError(payload);
      if (error) throw makeError("AllDebrid: " + String(error.code || "error"), resp.status, "ad_error");
      var data = adData(payload);
      var first = pickAdMagnet(data ? data.magnets : null, null);
      if (!first || !first.id) throw makeError("AllDebrid no devolvió el imán", resp.status, "ad_error");
      var magnetId = String(first.id);
      return pollAdStatus(ad, String(key), magnetId, options).then(function () {
        return fetchAdFiles(ad, String(key), magnetId, options);
      }).then(function (files) {
        var chosen = chooseAdFile(files, source);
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
    pickRdLargestVideoIndex: pickRdLargestVideoIndex,
    chooseRdLink: chooseRdLink,
    chooseAdFile: chooseAdFile,
    flattenAdFiles: flattenAdFiles,
    resolveRealDebrid: resolveRealDebrid,
    resolveAllDebrid: resolveAllDebrid,
    resolveSource: resolveSource
  };

  root.MiRinconDebrid = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
