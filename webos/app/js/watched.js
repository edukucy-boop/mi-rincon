/* Mi Rincón webOS — Vistos locales, progreso, spoilers y perfil activo. ES5 (Chromium 68+). */
(function (global) {
  "use strict";

  var KEY_WATCHED = "mirincon_watched_v1";
  var KEY_PROGRESS = "mirincon_progress_v1";
  var KEY_HIDE_SPOILERS = "mirincon_hide_spoilers";

  function profilePrefix() {
    if (global.MiRinconProfiles && typeof global.MiRinconProfiles.getActiveId === "function") {
      var id = global.MiRinconProfiles.getActiveId();
      return id && id !== "default" ? ("p_" + id + "_") : "";
    }
    return "";
  }

  function safeGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) {} }

  function loadJson(baseKey) {
    var raw = safeGet(profilePrefix() + baseKey);
    if (!raw) return {};
    try {
      var obj = JSON.parse(raw);
      return (obj && typeof obj === "object") ? obj : {};
    } catch (e) { return {}; }
  }

  function saveJson(baseKey, obj) {
    try { safeSet(profilePrefix() + baseKey, JSON.stringify(obj)); } catch (e) {}
  }

  function movieKey(tmdbId) { return "movie:" + String(tmdbId); }
  function epKey(tmdbId, season, ep) { return "tv:" + String(tmdbId) + ":s" + String(season) + "e" + String(ep); }

  function isMovieWatched(tmdbId) {
    return !!loadJson(KEY_WATCHED)[movieKey(tmdbId)];
  }
  function setMovieWatched(tmdbId, watched, meta) {
    var map = loadJson(KEY_WATCHED);
    var k = movieKey(tmdbId);
    if (watched) {
      map[k] = {
        at: Date.now(),
        title: (meta && meta.title) || "",
        posterPath: (meta && meta.posterPath) || "",
        mediaType: "movie",
        id: tmdbId
      };
    } else {
      delete map[k];
    }
    saveJson(KEY_WATCHED, map);
  }

  function isEpisodeWatched(tmdbId, season, ep) {
    return !!loadJson(KEY_WATCHED)[epKey(tmdbId, season, ep)];
  }
  function setEpisodeWatched(tmdbId, season, ep, watched, meta) {
    var map = loadJson(KEY_WATCHED);
    var k = epKey(tmdbId, season, ep);
    if (watched) {
      map[k] = {
        at: Date.now(),
        title: (meta && meta.title) || "",
        posterPath: (meta && meta.posterPath) || "",
        mediaType: "tv",
        id: tmdbId,
        season: season,
        episode: ep
      };
    } else {
      delete map[k];
    }
    saveJson(KEY_WATCHED, map);
  }

  function isSeasonWatched(tmdbId, season, episodeNumbers) {
    if (!episodeNumbers || !episodeNumbers.length) return false;
    var map = loadJson(KEY_WATCHED);
    for (var i = 0; i < episodeNumbers.length; i++) {
      if (!map[epKey(tmdbId, season, episodeNumbers[i])]) return false;
    }
    return true;
  }

  function setSeasonWatched(tmdbId, season, episodeNumbers, watched, meta) {
    var map = loadJson(KEY_WATCHED);
    var now = Date.now();
    for (var i = 0; i < episodeNumbers.length; i++) {
      var k = epKey(tmdbId, season, episodeNumbers[i]);
      if (watched) {
        map[k] = {
          at: now,
          title: (meta && meta.title) || "",
          posterPath: (meta && meta.posterPath) || "",
          mediaType: "tv",
          id: tmdbId,
          season: season,
          episode: episodeNumbers[i]
        };
      } else {
        delete map[k];
      }
    }
    saveJson(KEY_WATCHED, map);
  }

  function recordProgress(item, percent) {
    if (!item || !item.id || !item.mediaType) return;
    var map = loadJson(KEY_PROGRESS);
    var k = item.mediaType === "tv" ? ("tv:" + item.id) : ("movie:" + item.id);
    if (percent >= 90) {
      delete map[k];
      if (item.mediaType === "movie") setMovieWatched(item.id, true, item);
      else if (item.season && item.episode) setEpisodeWatched(item.id, item.season, item.episode, true, item);
    } else if (percent >= 1) {
      map[k] = {
        id: item.id,
        mediaType: item.mediaType,
        title: item.title || "",
        posterPath: item.posterPath || "",
        backdropPath: item.backdropPath || "",
        year: item.year || "",
        season: item.season || null,
        episode: item.episode || null,
        progress: Math.round(percent),
        at: Date.now()
      };
    }
    saveJson(KEY_PROGRESS, map);
  }

  function removeContinueWatching(mediaType, id) {
    var map = loadJson(KEY_PROGRESS);
    delete map[mediaType + ":" + String(id)];
    saveJson(KEY_PROGRESS, map);
  }

  function getContinueWatching() {
    var map = loadJson(KEY_PROGRESS);
    var out = [];
    for (var k in map) {
      if (map.hasOwnProperty(k) && map[k]) out.push(map[k]);
    }
    out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return out.slice(0, 20);
  }

  function getRecentWatched() {
    var map = loadJson(KEY_WATCHED);
    var out = [];
    for (var k in map) {
      if (map.hasOwnProperty(k) && map[k] && map[k].id) out.push(map[k]);
    }
    out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return out;
  }

  function getUpNextShows() {
    var recent = getRecentWatched();
    var byShow = {};
    var out = [];
    for (var i = 0; i < recent.length; i++) {
      var r = recent[i];
      if (r.mediaType !== "tv" || !r.season || !r.episode) continue;
      if (byShow[r.id]) continue;
      byShow[r.id] = true;
      out.push({
        id: r.id,
        mediaType: "tv",
        title: r.title || "",
        posterPath: r.posterPath || "",
        season: r.season,
        episode: r.episode + 1,
        subtitle: "Siguiente: T" + r.season + "·E" + (r.episode + 1)
      });
      if (out.length >= 12) break;
    }
    return out;
  }

  function isHideSpoilers() {
    return safeGet(KEY_HIDE_SPOILERS) === "1";
  }
  function setHideSpoilers(v) {
    safeSet(KEY_HIDE_SPOILERS, v ? "1" : "0");
  }

  global.MiRinconWatched = {
    isMovieWatched: isMovieWatched,
    setMovieWatched: setMovieWatched,
    isEpisodeWatched: isEpisodeWatched,
    setEpisodeWatched: setEpisodeWatched,
    isSeasonWatched: isSeasonWatched,
    setSeasonWatched: setSeasonWatched,
    recordProgress: recordProgress,
    removeContinueWatching: removeContinueWatching,
    getContinueWatching: getContinueWatching,
    getRecentWatched: getRecentWatched,
    getUpNextShows: getUpNextShows,
    isHideSpoilers: isHideSpoilers,
    setHideSpoilers: setHideSpoilers
  };
})(window);
