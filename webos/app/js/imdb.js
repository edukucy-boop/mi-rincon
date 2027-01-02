/* Mi Rincón webOS — Notas IMDb (Cinemeta), edad recomendada (TMDB ES/US) y filtro «Solo lo que ya se puede ver». ES5 (Chromium 68+). */
(function (global) {
  "use strict";

  var KEY_ONLY_RELEASED = "mirincon_only_released";
  var KEY_IMDB_CACHE = "mirincon_imdb_cache_v1";
  var memCache = {};

  function safeGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) {} }

  function isOnlyReleased() {
    var v = safeGet(KEY_ONLY_RELEASED);
    // Por defecto activado, igual que en Android
    return v === null ? true : (v === "1");
  }
  function setOnlyReleased(v) {
    safeSet(KEY_ONLY_RELEASED, v ? "1" : "0");
  }

  function todayIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + "-" + (m < 10 ? "0" + m : String(m)) + "-" + (day < 10 ? "0" + day : String(day));
  }

  function isItemReleased(item) {
    if (!item) return true;
    var rd = item.releaseDate || item.release_date || item.first_air_date || "";
    if (!rd) return true;
    return String(rd).slice(0, 10) <= todayIso();
  }

  function filterReleased(items) {
    if (!isOnlyReleased() || !items) return items || [];
    var today = todayIso();
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var rd = it && (it.releaseDate || it.release_date || it.first_air_date || "");
      if (!rd || String(rd).slice(0, 10) <= today) out.push(it);
    }
    return out;
  }

  function normalizeAge(raw) {
    var c = String(raw || "").trim().toUpperCase();
    if (!c) return null;
    if (c === "A" || c === "TP" || c === "APTA" || c === "G" || c === "TV-G" || c === "TV-Y" || c === "ALL") return "Todos";
    if (/^\d+$/.test(c)) return c + "+";
    if (c === "PG" || c === "TV-Y7" || c === "TV-PG") return "7+";
    if (c === "PG-13" || c === "TV-14") return "13+";
    if (c === "R") return "16+";
    if (c === "NC-17" || c === "TV-MA") return "18+";
    return null;
  }

  function extractMovieAgeRating(releaseDates) {
    var results = (releaseDates && releaseDates.results) || [];
    var countries = ["ES", "US"];
    for (var ci = 0; ci < countries.length; ci++) {
      for (var i = 0; i < results.length; i++) {
        if (results[i] && results[i].iso_3166_1 === countries[ci]) {
          var list = results[i].release_dates || [];
          for (var j = 0; j < list.length; j++) {
            var norm = normalizeAge(list[j] && list[j].certification);
            if (norm) return norm;
          }
        }
      }
    }
    return null;
  }

  function extractTvAgeRating(contentRatings) {
    var results = (contentRatings && contentRatings.results) || [];
    var countries = ["ES", "US"];
    for (var ci = 0; ci < countries.length; ci++) {
      for (var i = 0; i < results.length; i++) {
        if (results[i] && results[i].iso_3166_1 === countries[ci]) {
          var norm = normalizeAge(results[i].rating);
          if (norm) return norm;
        }
      }
    }
    return null;
  }

  function loadDiskCache() {
    var raw = safeGet(KEY_IMDB_CACHE);
    if (!raw) return {};
    try { return JSON.parse(raw) || {}; } catch (e) { return {}; }
  }

  function saveDiskCache(key, val) {
    try {
      var obj = loadDiskCache();
      obj[key] = { v: val, at: Date.now() };
      var keys = Object.keys(obj);
      if (keys.length > 200) {
        keys.sort(function (a, b) { return (obj[a].at || 0) - (obj[b].at || 0); });
        for (var i = 0; i < keys.length - 150; i++) delete obj[keys[i]];
      }
      safeSet(KEY_IMDB_CACHE, JSON.stringify(obj));
    } catch (e) {}
  }

  function fetchImdbRating(mediaType, imdbId) {
    if (!imdbId) return Promise.resolve(null);
    var type = mediaType === "tv" ? "series" : "movie";
    var cacheKey = type + ":" + imdbId;
    if (memCache.hasOwnProperty(cacheKey)) return Promise.resolve(memCache[cacheKey]);
    var disk = loadDiskCache();
    if (disk[cacheKey] && (Date.now() - (disk[cacheKey].at || 0)) < 7 * 86400000) {
      memCache[cacheKey] = disk[cacheKey].v;
      return Promise.resolve(disk[cacheKey].v);
    }
    var url = "https://v3-cinemeta.strem.io/meta/" + type + "/" + encodeURIComponent(imdbId) + ".json";
    return new Promise(function (resolve) {
      var xhr = new XMLHttpRequest();
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        try { xhr.abort(); } catch (e) {}
        resolve(null);
      }, 6000);
      xhr.open("GET", url, true);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || done) return;
        done = true;
        clearTimeout(timer);
        var rating = null;
        if (xhr.status === 200) {
          try {
            var data = JSON.parse(xhr.responseText || "{}");
            var r = data && data.meta && parseFloat(data.meta.imdbRating);
            if (isFinite(r) && r > 0) rating = r.toFixed(1);
          } catch (e) {}
        }
        memCache[cacheKey] = rating;
        if (rating) saveDiskCache(cacheKey, rating);
        resolve(rating);
      };
      xhr.onerror = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(null);
      };
      try { xhr.send(); } catch (e2) {
        if (!done) { done = true; clearTimeout(timer); resolve(null); }
      }
    });
  }

  global.MiRinconImdb = {
    isOnlyReleased: isOnlyReleased,
    setOnlyReleased: setOnlyReleased,
    isItemReleased: isItemReleased,
    filterReleased: filterReleased,
    extractMovieAgeRating: extractMovieAgeRating,
    extractTvAgeRating: extractTvAgeRating,
    fetchImdbRating: fetchImdbRating
  };
})(window);
