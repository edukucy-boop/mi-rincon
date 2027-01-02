/* Mi Rincón webOS — Mi lista local (sin Trakt) + sincronización con Trakt + valoraciones y listas. ES5 (Chromium 68+). */
(function (global) {
  "use strict";

  var KEY_LIST = "mirincon_watchlist_v1";
  var KEY_RATINGS = "mirincon_ratings_v1";

  function profilePrefix() {
    if (global.MiRinconProfiles && typeof global.MiRinconProfiles.getActiveId === "function") {
      var id = global.MiRinconProfiles.getActiveId();
      return id && id !== "default" ? ("p_" + id + "_") : "";
    }
    return "";
  }

  function safeGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) {} }

  function loadList() {
    var raw = safeGet(profilePrefix() + KEY_LIST);
    if (!raw) return [];
    try {
      var arr = JSON.parse(raw);
      return Object.prototype.toString.call(arr) === "[object Array]" ? arr : [];
    } catch (e) { return []; }
  }

  function saveList(arr) {
    try { safeSet(profilePrefix() + KEY_LIST, JSON.stringify(arr || [])); } catch (e) {}
  }

  function itemKey(mediaType, id) {
    return (mediaType === "tv" ? "tv:" : "movie:") + String(id);
  }

  function has(mediaType, id) {
    var k = itemKey(mediaType, id);
    var arr = loadList();
    for (var i = 0; i < arr.length; i++) {
      if (itemKey(arr[i].mediaType, arr[i].id) === k) return true;
    }
    return false;
  }

  function add(item) {
    if (!item || !item.id || !item.mediaType) return;
    var k = itemKey(item.mediaType, item.id);
    var arr = loadList();
    for (var i = 0; i < arr.length; i++) {
      if (itemKey(arr[i].mediaType, arr[i].id) === k) return;
    }
    arr.unshift({
      id: item.id,
      mediaType: item.mediaType,
      title: item.title || "",
      posterPath: item.posterPath || "",
      backdropPath: item.backdropPath || "",
      year: item.year || "",
      rating: typeof item.rating === "number" ? item.rating : null,
      releaseDate: item.releaseDate || "",
      addedAt: Date.now()
    });
    saveList(arr);
  }

  function remove(mediaType, id) {
    var k = itemKey(mediaType, id);
    var arr = loadList();
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      if (itemKey(arr[i].mediaType, arr[i].id) !== k) out.push(arr[i]);
    }
    saveList(out);
  }

  function toggle(item) {
    if (has(item.mediaType, item.id)) {
      remove(item.mediaType, item.id);
      return false;
    }
    add(item);
    return true;
  }

  function getMerged(traktItems) {
    var local = loadList();
    var seen = {};
    var out = [];
    for (var i = 0; i < local.length; i++) {
      var k = itemKey(local[i].mediaType, local[i].id);
      seen[k] = true;
      out.push(local[i]);
    }
    if (traktItems && traktItems.length) {
      for (var j = 0; j < traktItems.length; j++) {
        var t = traktItems[j];
        if (!t || !t.id || !t.mediaType) continue;
        var tk = itemKey(t.mediaType, t.id);
        if (seen[tk]) continue;
        seen[tk] = true;
        out.push(t);
      }
    }
    return out;
  }

  function filterAndSort(items, opts) {
    var typeFilter = (opts && opts.type) || "all";
    var sortBy = (opts && opts.sort) || "recent";
    var hideWatched = !!(opts && opts.hideWatched);
    var Watched = global.MiRinconWatched;
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (typeFilter === "movie" && it.mediaType !== "movie") continue;
      if (typeFilter === "tv" && it.mediaType !== "tv") continue;
      if (hideWatched && Watched && it.mediaType === "movie" && Watched.isMovieWatched(it.id)) continue;
      out.push(it);
    }
    if (sortBy === "title") {
      out.sort(function (a, b) {
        return String(a.title || "").localeCompare(String(b.title || ""), "es");
      });
    } else if (sortBy === "rating") {
      out.sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });
    } else if (sortBy === "year") {
      out.sort(function (a, b) { return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0); });
    }
    return out;
  }

  function getRating(mediaType, id) {
    var raw = safeGet(profilePrefix() + KEY_RATINGS);
    if (!raw) return 0;
    try {
      var obj = JSON.parse(raw);
      return (obj && obj[itemKey(mediaType, id)]) || 0;
    } catch (e) { return 0; }
  }

  function setRating(mediaType, id, score) {
    var raw = safeGet(profilePrefix() + KEY_RATINGS);
    var obj = {};
    try { if (raw) obj = JSON.parse(raw) || {}; } catch (e) { obj = {}; }
    var k = itemKey(mediaType, id);
    if (!score || score < 1) delete obj[k];
    else obj[k] = Math.min(10, Math.max(1, Math.round(score)));
    try { safeSet(profilePrefix() + KEY_RATINGS, JSON.stringify(obj)); } catch (e2) {}
  }

  global.MiRinconWatchlist = {
    has: has,
    add: add,
    remove: remove,
    toggle: toggle,
    getLocal: loadList,
    getMerged: getMerged,
    filterAndSort: filterAndSort,
    getRating: getRating,
    setRating: setRating
  };
})(window);
