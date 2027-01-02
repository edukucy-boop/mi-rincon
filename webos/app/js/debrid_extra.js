/* Mi Rincón webOS — TorBox, Premiumize, Debrid-Link, Offcloud, Debrid de respaldo, Addons Stremio extra, exclusiones y fuentes rotas. ES5 (Chromium 68+). */
(function (global) {
  "use strict";

  var TORBOX_API = "https://api.torbox.app/v1/api";
  var KEY_TORBOX = "mirincon_torbox_key";
  var KEY_PREMIUMIZE = "mirincon_premiumize_key";
  var KEY_DEBRIDLINK = "mirincon_debridlink_key";
  var KEY_OFFCLOUD = "mirincon_offcloud_key";
  var KEY_BACKUP = "mirincon_debrid_backup";
  var KEY_EXCLUSIONS = "mirincon_source_exclusions_v1";
  var KEY_BROKEN = "mirincon_broken_sources_v1";
  var KEY_ADDONS = "mirincon_extra_addons_v1";

  function safeGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) {} }
  function safeRemove(k) { try { global.localStorage.removeItem(k); } catch (e) {} }

  function getKey(storageKey) {
    var v = safeGet(storageKey);
    return v ? String(v).trim() : "";
  }
  function setKey(storageKey, val) {
    var s = String(val || "").trim();
    if (!s) safeRemove(storageKey);
    else safeSet(storageKey, s);
  }

  function getTorBoxKey() { return getKey(KEY_TORBOX); }
  function setTorBoxKey(v) { setKey(KEY_TORBOX, v); }
  function getPremiumizeKey() { return getKey(KEY_PREMIUMIZE); }
  function setPremiumizeKey(v) { setKey(KEY_PREMIUMIZE, v); }
  function getDebridLinkKey() { return getKey(KEY_DEBRIDLINK); }
  function setDebridLinkKey(v) { setKey(KEY_DEBRIDLINK, v); }
  function getOffcloudKey() { return getKey(KEY_OFFCLOUD); }
  function setOffcloudKey(v) { setKey(KEY_OFFCLOUD, v); }

  function getBackupDebrid() { return safeGet(KEY_BACKUP) || "none"; }
  function setBackupDebrid(v) { safeSet(KEY_BACKUP, v || "none"); }

  function torboxRequest(method, path, bodyObj) {
    var key = getTorBoxKey();
    if (!key) return Promise.reject(new Error("TorBox sin configurar"));
    var url = TORBOX_API + path;
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        try { xhr.abort(); } catch (e) {}
        reject(new Error("TorBox tiempo agotado"));
      }, 20000);
      xhr.open(method, url, true);
      xhr.setRequestHeader("Authorization", "Bearer " + key);
      if (bodyObj) xhr.setRequestHeader("Content-Type", "application/json");
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || done) return;
        done = true;
        clearTimeout(timer);
        var data = null;
        try { data = JSON.parse(xhr.responseText || "{}"); } catch (e) {}
        if (xhr.status >= 200 && xhr.status < 300 && data && data.success !== false) {
          resolve(data);
        } else {
          reject(new Error((data && (data.detail || data.error)) || ("TorBox HTTP " + xhr.status)));
        }
      };
      xhr.onerror = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(new Error("Error de red con TorBox"));
      };
      try { xhr.send(bodyObj ? JSON.stringify(bodyObj) : null); } catch (e2) {
        if (!done) { done = true; clearTimeout(timer); reject(e2); }
      }
    });
  }

  function verifyTorBoxKey(key) {
    var prev = getTorBoxKey();
    setTorBoxKey(key);
    return torboxRequest("GET", "/user/me", null).then(function (data) {
      return (data && data.data && data.data.email) || "Conectado";
    }, function (err) {
      setTorBoxKey(prev);
      throw err;
    });
  }

  function resolveWithTorBox(source) {
    var key = getTorBoxKey();
    if (!key) return Promise.reject(new Error("TorBox sin configurar"));
    var hash = String(source.infoHash || "").toLowerCase();
    var magnet = "magnet:?xt=urn:btih:" + hash;
    return torboxRequest("POST", "/torrents/createtorrent", { magnet: magnet, seed: 1, allow_zip: false })
      .then(function (created) {
        var tid = created && created.data && (created.data.torrent_id || created.data.id);
        if (!tid) throw new Error("TorBox no devolvió ID de torrent");
        return torboxRequest("GET", "/torrents/mylist?id=" + encodeURIComponent(String(tid)), null).then(function (info) {
          var t = (info && info.data && (info.data.id ? info.data : info.data[0])) || null;
          var files = (t && t.files) || [];
          if (!files.length) throw new Error("TorBox aún descargando el torrent");
          var chosen = files[0];
          for (var i = 0; i < files.length; i++) {
            if ((files[i].size || 0) > (chosen.size || 0)) chosen = files[i];
          }
          return torboxRequest("GET", "/torrents/requestdl?token=" + encodeURIComponent(key) +
            "&torrent_id=" + encodeURIComponent(String(tid)) +
            "&file_id=" + encodeURIComponent(String(chosen.id)) + "&zip_link=false", null);
        });
      })
      .then(function (dl) {
        var url = dl && dl.data;
        if (!url || typeof url !== "string") throw new Error("TorBox no devolvió enlace directo");
        return url;
      });
  }

  function getTorrentioDebridParam() {
    if (getPremiumizeKey()) return "premiumize=" + encodeURIComponent(getPremiumizeKey());
    if (getDebridLinkKey()) return "debridlink=" + encodeURIComponent(getDebridLinkKey());
    if (getOffcloudKey()) return "offcloud=" + encodeURIComponent(getOffcloudKey());
    return "";
  }

  function getExclusions() {
    var raw = safeGet(KEY_EXCLUSIONS);
    var def = { no4k: false, noHdr: false, noHevc: false, noDts: false, noCam: true };
    if (!raw) return def;
    try {
      var o = JSON.parse(raw) || {};
      return {
        no4k: !!o.no4k,
        noHdr: !!o.noHdr,
        noHevc: !!o.noHevc,
        noDts: !!o.noDts,
        noCam: o.noCam === undefined ? true : !!o.noCam
      };
    } catch (e) { return def; }
  }

  function setExclusion(key, val) {
    var ex = getExclusions();
    ex[key] = !!val;
    safeSet(KEY_EXCLUSIONS, JSON.stringify(ex));
  }

  function isExcludedSource(src) {
    if (!src) return false;
    var ex = getExclusions();
    var text = String((src.title || "") + " " + (src.name || "") + " " + (src.filename || "")).toLowerCase();
    if (ex.no4k && /(^|[^a-z0-9])(2160p|4k|uhd)([^a-z0-9]|$)/.test(text)) return true;
    if (ex.noHdr && /(^|[^a-z0-9])(hdr|hdr10|dolby\s*vision|dovi|dv)([^a-z0-9]|$)/.test(text)) return true;
    if (ex.noHevc && /(^|[^a-z0-9])(hevc|h\.?265|x265)([^a-z0-9]|$)/.test(text)) return true;
    if (ex.noDts && /(^|[^a-z0-9])(dts|truehd)([^a-z0-9]|$)/.test(text)) return true;
    if (ex.noCam && /(^|[^a-z0-9])(cam|hdcam|ts|telesync|hdts|tc|telecine|screener|scr)([^a-z0-9]|$)/.test(text)) return true;
    return false;
  }

  function getBrokenMap() {
    var raw = safeGet(KEY_BROKEN);
    if (!raw) return {};
    try { return JSON.parse(raw) || {}; } catch (e) { return {}; }
  }
  function isBrokenSource(infoHash) {
    if (!infoHash) return false;
    return !!getBrokenMap()[String(infoHash).toLowerCase()];
  }
  function markBrokenSource(infoHash) {
    if (!infoHash) return;
    var m = getBrokenMap();
    m[String(infoHash).toLowerCase()] = Date.now();
    safeSet(KEY_BROKEN, JSON.stringify(m));
  }
  function clearBrokenSources() {
    safeRemove(KEY_BROKEN);
  }
  function countBrokenSources() {
    return Object.keys(getBrokenMap()).length;
  }

  function getExtraAddons() {
    var raw = safeGet(KEY_ADDONS);
    if (!raw) return [];
    try {
      var arr = JSON.parse(raw);
      return Object.prototype.toString.call(arr) === "[object Array]" ? arr : [];
    } catch (e) { return []; }
  }
  function saveExtraAddons(arr) {
    safeSet(KEY_ADDONS, JSON.stringify(arr || []));
  }
  function addExtraAddon(manifestUrl) {
    var u = String(manifestUrl || "").trim().replace(/\/manifest\.json$/i, "").replace(/\/+$/, "");
    if (!u || (u.indexOf("http://") !== 0 && u.indexOf("https://") !== 0)) return false;
    var arr = getExtraAddons();
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].url === u) return true;
    }
    var host = u.replace(/^https?:\/\//i, "").split("/")[0];
    arr.push({ url: u, name: host, enabled: true });
    saveExtraAddons(arr);
    return true;
  }
  function removeExtraAddon(url) {
    var arr = getExtraAddons();
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].url !== url) out.push(arr[i]);
    }
    saveExtraAddons(out);
  }

  global.MiRinconDebridExtra = {
    getTorBoxKey: getTorBoxKey, setTorBoxKey: setTorBoxKey, verifyTorBoxKey: verifyTorBoxKey, resolveWithTorBox: resolveWithTorBox,
    getPremiumizeKey: getPremiumizeKey, setPremiumizeKey: setPremiumizeKey,
    getDebridLinkKey: getDebridLinkKey, setDebridLinkKey: setDebridLinkKey,
    getOffcloudKey: getOffcloudKey, setOffcloudKey: setOffcloudKey,
    getBackupDebrid: getBackupDebrid, setBackupDebrid: setBackupDebrid,
    getTorrentioDebridParam: getTorrentioDebridParam,
    getExclusions: getExclusions, setExclusion: setExclusion, isExcludedSource: isExcludedSource,
    isBrokenSource: isBrokenSource, markBrokenSource: markBrokenSource, clearBrokenSources: clearBrokenSources, countBrokenSources: countBrokenSources,
    getExtraAddons: getExtraAddons, addExtraAddon: addExtraAddon, removeExtraAddon: removeExtraAddon
  };
})(window);
