/* Mi Rincón — Catálogo TMDB: peticiones, filas por pestaña, deduplicado de plataformas
   y datos para la ficha de detalle. Paridad con CatalogRepositoryImpl.kt (Android).
   ES5/ES6 básico para Chromium 68+ (sin optional chaining, ?? ni replaceAll). */
(function (root) {
  "use strict";

  var TMDB_BASE = "https://api.themoviedb.org/3";
  var IMG_BASE = "https://image.tmdb.org/t/p/";
  var POSTER_SIZE = "w342";
  var BACKDROP_SIZE = "w1280";
  var LANGUAGE = "es-ES";
  var KEY_STORAGE = "mirincon_tmdb_key";

  var PLATFORMS = [
    { id: "netflix", name: "Netflix", providers: "8", movieCompanies: "178464|145174|171251" },
    { id: "hbo", name: "HBO", providers: "1899|384", movieCompanies: "3268|7429" },
    { id: "prime", name: "Prime Video", providers: "119", movieCompanies: null },
    { id: "disney", name: "Disney+", providers: "337", movieCompanies: null }
  ];

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function nonEmpty(list) {
    return !!(list && typeof list.length === "number" && list.length > 0);
  }

  function buildUrl(path, apiKey, params) {
    var p = String(path || "");
    if (p.charAt(0) !== "/") p = "/" + p;
    var qs = [];
    qs.push("api_key=" + encodeURIComponent(String(apiKey || "")));
    qs.push("language=" + encodeURIComponent(LANGUAGE));
    var added = { api_key: true, language: true };
    if (params) {
      for (var k in params) {
        if (!hasOwn(params, k) || added[k]) continue;
        var v = params[k];
        if (v === null || v === undefined || v === "") continue;
        qs.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
      }
    }
    return TMDB_BASE + p + "?" + qs.join("&");
  }

  function makeError(message, status, code) {
    var err = new Error(message);
    err.status = status || 0;
    err.code = code || "network";
    return err;
  }

  function getFetch(options) {
    if (options && typeof options.fetch === "function") return options.fetch;
    if (typeof fetch === "function") return fetch;
    if (root && typeof root.fetch === "function") return root.fetch;
    return null;
  }

  function requestJson(apiKey, path, params, options) {
    options = options || {};
    var fetchFn = getFetch(options);
    if (!fetchFn) return Promise.reject(makeError("fetch no disponible", 0, "network"));
    var url = buildUrl(path, apiKey, params);
    return new Promise(function (resolve, reject) {
      var done = false;
      var ctrl = null;
      var opts = { method: "GET", cache: "no-store" };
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
      }, typeof options.timeoutMs === "number" ? options.timeoutMs : 15000);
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
            if (status === 401) finish(reject, makeError("HTTP 401", 401, "unauthorized"));
            else finish(reject, makeError("HTTP " + status, status, status === 0 ? "network" : "http"));
            return;
          }
          var bodyPromise;
          try {
            bodyPromise = resp.json();
          } catch (e3) {
            finish(reject, e3);
            return;
          }
          Promise.resolve(bodyPromise).then(function (data) {
            finish(resolve, data);
          }, function (err) {
            finish(reject, makeError(err && err.message ? err.message : "JSON no válido", 0, "network"));
          });
        }, function (err) {
          finish(reject, makeError(err && err.message ? err.message : "network", 0, "network"));
        });
      } catch (e4) {
        finish(reject, makeError(e4 && e4.message ? e4.message : "network", 0, "network"));
      }
    });
  }

  function normalizeItem(raw, mediaType) {
    if (!raw || typeof raw !== "object") return null;
    var title = "";
    if (mediaType === "tv") {
      title = raw.name || raw.original_name || raw.title || raw.original_title || "";
    } else {
      title = raw.title || raw.original_title || raw.name || raw.original_name || "";
    }
    var date = mediaType === "tv"
      ? (raw.first_air_date || "")
      : (raw.release_date || "");
    return {
      id: raw.id,
      mediaType: mediaType,
      title: String(title || ""),
      date: String(date || ""),
      posterPath: raw.poster_path || null,
      backdropPath: raw.backdrop_path || null,
      year: String(date || "").slice(0, 4),
      rating: typeof raw.vote_average === "number" ? raw.vote_average : 0,
      overview: String(raw.overview || ""),
      voteAverage: typeof raw.vote_average === "number" ? raw.vote_average : 0,
      popularity: typeof raw.popularity === "number" ? raw.popularity : 0,
      releaseDate: String(raw.release_date || raw.first_air_date || "")
    };
  }

  function resultsToItems(data, mediaType) {
    var results = data && data.results;
    if (!results || typeof results.length !== "number") return [];
    var out = [];
    for (var i = 0; i < results.length; i++) {
      var item = normalizeItem(results[i], mediaType);
      if (item && item.id !== null && item.id !== undefined) out.push(item);
    }
    return out;
  }

  function posterUrl(path) {
    if (!path) return null;
    var p = String(path);
    if (p.charAt(0) !== "/") p = "/" + p;
    return IMG_BASE + POSTER_SIZE + p;
  }

  function backdropUrl(path) {
    if (!path) return null;
    var p = String(path);
    if (p.charAt(0) !== "/") p = "/" + p;
    return IMG_BASE + BACKDROP_SIZE + p;
  }

  // ---------- Filas y deduplicado (lógica pura, comprobable con Node) ----------

  function interleave(movies, tv) {
    var out = [];
    var a = movies || [];
    var b = tv || [];
    var max = Math.max(a.length, b.length);
    for (var i = 0; i < max; i++) {
      if (i < a.length) out.push(a[i]);
      if (i < b.length) out.push(b[i]);
    }
    return out;
  }

  /**
   * Quita de cada fila de plataforma los títulos (tipo + id) que ya salieron en
   * una plataforma anterior. Conserva el orden y elimina filas que queden vacías.
   * rows: [{ id, title, style, items: [{ mediaType, id, ... }], ... }]
   */
  function deduplicatePlatforms(rows) {
    var seen = {};
    var out = [];
    var list = rows || [];
    for (var i = 0; i < list.length; i++) {
      var row = list[i];
      if (!row) continue;
      var items = row.items || [];
      var kept = [];
      for (var j = 0; j < items.length; j++) {
        var item = items[j];
        if (!item) continue;
        var key = String(item.mediaType || "movie") + ":" + String(item.id);
        if (hasOwn(seen, key)) continue;
        seen[key] = true;
        kept.push(item);
      }
      if (kept.length > 0) {
        out.push({
          id: row.id,
          title: row.title,
          style: row.style || "normal",
          items: kept
        });
      }
    }
    return out;
  }

  function dateYmd(date) {
    var d = date instanceof Date ? date : new Date();
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return String(y) + "-" + (m < 10 ? "0" + m : String(m)) + "-" + (day < 10 ? "0" + day : String(day));
  }

  function monthsAgoYmd(months, today) {
    var base = today instanceof Date ? today : new Date();
    var target = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    var day = target.getDate();
    target.setDate(1);
    target.setMonth(target.getMonth() - months);
    var lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, lastDay));
    return dateYmd(target);
  }

  function mapLimit(items, limit, worker) {
    return new Promise(function (resolve, reject) {
      var list = items || [];
      var results = new Array(list.length);
      var next = 0;
      var active = 0;
      var done = 0;
      var failed = false;
      if (list.length === 0) {
        resolve(results);
        return;
      }
      function launch() {
        if (failed) return;
        while (active < limit && next < list.length) {
          (function (idx) {
            active++;
            Promise.resolve().then(function () {
              return worker(list[idx], idx);
            }).then(function (value) {
              results[idx] = value;
              active--;
              done++;
              if (done === list.length) resolve(results);
              else launch();
            }, function (err) {
              failed = true;
              reject(err);
            });
          })(next);
          next++;
        }
      }
      launch();
    });
  }

  // ---------- Peticiones TMDB ----------

  function fetchDiscoverMovies(apiKey, extraParams, options) {
    var params = {
      include_adult: "false",
      sort_by: "popularity.desc",
      watch_region: "ES",
      with_watch_monetization_types: "flatrate|rent|buy",
      page: 1
    };
    if (extraParams) {
      for (var k in extraParams) {
        if (!hasOwn(extraParams, k)) continue;
        if (extraParams[k] === null || extraParams[k] === undefined) continue;
        params[k] = extraParams[k];
      }
    }
    return requestJson(apiKey, "/discover/movie", params, options).then(function (data) {
      return resultsToItems(data, "movie");
    });
  }

  function checkProvidersEs(tvId, apiKey, options) {
    return requestJson(apiKey, "/tv/" + encodeURIComponent(String(tvId)) + "/watch/providers", null, options)
      .then(function (data) {
        var es = data && data.results && data.results.ES;
        if (!es) return false;
        return nonEmpty(es.flatrate) || nonEmpty(es.rent) || nonEmpty(es.buy);
      }, function () {
        return null;
      });
  }

  function filterWithFallback(items, checks) {
    var allFailed = items.length > 0;
    for (var i = 0; i < checks.length; i++) {
      if (checks[i] !== null) {
        allFailed = false;
        break;
      }
    }
    if (allFailed) return items.slice();
    var out = [];
    for (var j = 0; j < items.length; j++) {
      if (checks[j] === true) out.push(items[j]);
    }
    return out;
  }

  function fetchTrendingPage(apiKey, page, options) {
    return requestJson(apiKey, "/trending/tv/week", { page: page }, options).then(function (data) {
      return resultsToItems(data, "tv");
    });
  }

  /**
   * Series en tendencia España (páginas 1 y 2) filtradas por proveedores ES
   * (flatrate, rent o buy no vacíos). Consultas en paralelo con máximo 6 a la vez.
   * Si todas las comprobaciones fallan por red, devuelve la lista sin filtrar.
   */
  function fetchTrendingSpain(apiKey, options) {
    options = options || {};
    return Promise.all([
      fetchTrendingPage(apiKey, 1, options),
      fetchTrendingPage(apiKey, 2, options)
    ]).then(function (pages) {
      var page1 = pages[0];
      var page2 = pages[1];
      var all = page1.concat(page2);
      return mapLimit(all, 6, function (item) {
        return checkProvidersEs(item.id, apiKey, options);
      }).then(function (checks) {
        var checks1 = checks.slice(0, page1.length);
        var checks2 = checks.slice(page1.length);
        return {
          top: filterWithFallback(page1, checks1),
          popular: filterWithFallback(page2, checks2)
        };
      });
    });
  }

  function fetchPlatformMovies(platform, apiKey, options) {
    var params = {
      with_watch_providers: platform.providers,
      watch_region: "ES",
      with_watch_monetization_types: "flatrate",
      include_adult: "false",
      sort_by: "popularity.desc",
      page: 1
    };
    if (platform.movieCompanies) params.with_companies = platform.movieCompanies;
    return requestJson(apiKey, "/discover/movie", params, options).then(function (data) {
      return resultsToItems(data, "movie");
    });
  }

  function fetchPlatformTv(platform, apiKey, options) {
    var params = {
      with_watch_providers: platform.providers,
      watch_region: "ES",
      with_watch_monetization_types: "flatrate",
      include_adult: "false",
      sort_by: "popularity.desc",
      page: 1
    };
    return requestJson(apiKey, "/discover/tv", params, options).then(function (data) {
      return resultsToItems(data, "tv");
    });
  }

  function fetchPlatformAll(platform, apiKey, options) {
    return Promise.all([
      fetchPlatformMovies(platform, apiKey, options),
      fetchPlatformTv(platform, apiKey, options)
    ]).then(function (parts) {
      return { platform: platform, items: interleave(parts[0], parts[1]) };
    });
  }

  function allPlatformsWith(fetcher, apiKey, options) {
    var tasks = [];
    for (var i = 0; i < PLATFORMS.length; i++) {
      tasks.push(fetcher(PLATFORMS[i], apiKey, options));
    }
    return Promise.all(tasks).then(function (results) {
      var rows = [];
      for (var j = 0; j < results.length; j++) {
        var r = results[j];
        rows.push({
          id: "platform_" + r.platform.id,
          title: r.platform.name,
          style: "normal",
          items: r.items
        });
      }
      return deduplicatePlatforms(rows);
    });
  }

  function allPlatformsAll(apiKey, options) {
    return allPlatformsWith(fetchPlatformAll, apiKey, options);
  }

  function allPlatformsMovies(apiKey, options) {
    return allPlatformsWith(function (platform, key, opts) {
      return fetchPlatformMovies(platform, key, opts).then(function (items) {
        return { platform: platform, items: items };
      });
    }, apiKey, options);
  }

  function allPlatformsTv(apiKey, options) {
    return allPlatformsWith(function (platform, key, opts) {
      return fetchPlatformTv(platform, key, opts).then(function (items) {
        return { platform: platform, items: items };
      });
    }, apiKey, options);
  }

  function todayFrom(options) {
    if (options && options.today instanceof Date) return options.today;
    return new Date();
  }

  function nowPlayingParams(options) {
    var today = todayFrom(options);
    return {
      "primary_release_date.gte": monthsAgoYmd(6, today),
      "primary_release_date.lte": dateYmd(today)
    };
  }

  function finalRows(rows) {
    var imdbMod = typeof window !== "undefined" ? window.MiRinconImdb : null;
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].items && rows[i].items.length > 0) out.push(rows[i]);
    }
    return out;
  }

  function buildHomeRows(apiKey, options) {
    options = options || {};
    var moviesTop = fetchDiscoverMovies(apiKey, null, options);
    var moviesPopular = fetchDiscoverMovies(apiKey, { "vote_count.gte": 200 }, options);
    var moviesNow = fetchDiscoverMovies(apiKey, nowPlayingParams(options), options);
    var trending = fetchTrendingSpain(apiKey, options);
    var platforms = allPlatformsAll(apiKey, options);
    return Promise.all([moviesTop, moviesPopular, moviesNow, trending, platforms]).then(function (res) {
      var rows = [
        { id: "home_top_movies", title: "Top 10 películas de la semana", style: "top10", items: res[0].slice(0, 10) },
        { id: "home_popular_movies", title: "Películas populares", style: "normal", items: res[1] },
        { id: "home_popular_series", title: "Series populares", style: "normal", items: res[3].popular },
        { id: "home_top_series", title: "Top 10 series de la semana", style: "top10", items: res[3].top.slice(0, 10) },
        { id: "home_now_playing", title: "Ahora en cines", style: "normal", items: res[2] }
      ];
      var platformRows = res[4];
      for (var i = 0; i < platformRows.length; i++) rows.push(platformRows[i]);
      return finalRows(rows);
    });
  }

  function buildMoviesRows(apiKey, options) {
    options = options || {};
    var moviesTop = fetchDiscoverMovies(apiKey, null, options);
    var moviesPopular = fetchDiscoverMovies(apiKey, { "vote_count.gte": 200 }, options);
    var moviesNow = fetchDiscoverMovies(apiKey, nowPlayingParams(options), options);
    var platforms = allPlatformsMovies(apiKey, options);
    return Promise.all([moviesTop, moviesPopular, moviesNow, platforms]).then(function (res) {
      var rows = [
        { id: "movies_top", title: "Top 10 películas de la semana", style: "top10", items: res[0].slice(0, 10) },
        { id: "movies_popular", title: "Populares", style: "normal", items: res[1] },
        { id: "movies_now", title: "Ahora en cines", style: "normal", items: res[2] }
      ];
      var platformRows = res[3];
      for (var i = 0; i < platformRows.length; i++) rows.push(platformRows[i]);
      return finalRows(rows);
    });
  }

  function buildSeriesRows(apiKey, options) {
    options = options || {};
    var trending = fetchTrendingSpain(apiKey, options);
    var platforms = allPlatformsTv(apiKey, options);
    return Promise.all([trending, platforms]).then(function (res) {
      var rows = [
        { id: "series_top", title: "Top 10 series de la semana", style: "top10", items: res[0].top.slice(0, 10) },
        { id: "series_popular", title: "Populares", style: "normal", items: res[0].popular }
      ];
      var platformRows = res[1];
      for (var i = 0; i < platformRows.length; i++) rows.push(platformRows[i]);
      return finalRows(rows);
    });
  }

  // ---------- Buscador ----------

  function searchWords(text) {
    var t = String(text || "").toLowerCase();
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    t = t.replace(/[^a-z0-9]+/g, " ").replace(/^ +| +$/g, "");
    return t ? t.split(" ") : [];
  }

  /** Parecido del título a lo escrito, como SearchRanking.kt: 4 empieza igual · 3 sus primeras palabras
   * empiezan por las escritas · 2 lo mismo en medio del título · 1 lo contiene · 0 nada. */
  function searchScore(title, words) {
    var own = searchWords(title);
    var joined = words.join(" ");
    var full = own.join(" ");
    if (!joined) return 0;
    if (full.indexOf(joined) === 0) return 4;
    for (var start = 0; start + words.length <= own.length; start++) {
      var all = true;
      for (var i = 0; i < words.length; i++) {
        if (own[start + i].indexOf(words[i]) !== 0) { all = false; break; }
      }
      if (all) return start === 0 ? 3 : 2;
    }
    return full.indexOf(joined) !== -1 ? 1 : 0;
  }

  function rankSearch(items, query) {
    var words = searchWords(query);
    return items.map(function (item, index) {
      return { item: item, index: index, score: searchScore(item.title, words) };
    }).sort(function (a, b) {
      return b.score - a.score || a.index - b.index;
    });
  }

  /** Filas «Películas» y «Series» de una búsqueda; primero la que tiene el resultado que mejor encaja. */
  function buildSearchRows(apiKey, query, options) {
    var params = { query: query, include_adult: "false", page: 1 };
    return Promise.all([
      requestJson(apiKey, "/search/movie", params, options),
      requestJson(apiKey, "/search/tv", params, options),
      searchPeople(apiKey, query, options)
    ]).then(function (res) {
      var rows = [
        { id: "search_movies", title: "Películas", ranked: rankSearch(resultsToItems(res[0], "movie"), query) },
        { id: "search_series", title: "Series", ranked: rankSearch(resultsToItems(res[1], "tv"), query) }
      ].filter(function (row) { return row.ranked.length > 0; });
      rows.sort(function (a, b) {
        return b.ranked[0].score - a.ranked[0].score || b.ranked[0].item.popularity - a.ranked[0].item.popularity;
      });
      var outRows = rows.map(function (row) {
        return { id: row.id, title: row.title, style: "normal", items: row.ranked.map(function (r) { return r.item; }) };
      });
      if (res[2] && res[2].length) outRows.push({ id: "search_people", title: "Personas (actores y directores)", style: "normal", items: res[2] });
      return outRows;
    });
  }

  // ---------- Ficha de detalle ----------

  function mediaPath(mediaType) {
    return mediaType === "tv" ? "tv" : "movie";
  }

  function fetchDetails(apiKey, mediaType, id, options) {
    var append = mediaType === "tv" ? "aggregate_credits,videos,content_ratings,external_ids" : "credits,videos,release_dates,external_ids";
    return requestJson(apiKey, "/" + mediaPath(mediaType) + "/" + encodeURIComponent(String(id)), { append_to_response: append }, options);
  }
  function fetchPerson(apiKey, personId, options) {
    return requestJson(apiKey, "/person/" + encodeURIComponent(String(personId)), { append_to_response: "combined_credits" }, options);
  }
  function fetchCollection(apiKey, collectionId, options) {
    return requestJson(apiKey, "/collection/" + encodeURIComponent(String(collectionId)), null, options);
  }
  function fetchRecommendations(apiKey, mediaType, id, options) {
    return requestJson(apiKey, "/" + mediaPath(mediaType) + "/" + encodeURIComponent(String(id)) + "/recommendations", { page: 1 }, options)
      .then(function (data) { return resultsToItems(data, mediaType); });
  }
  function fetchTrendingToday(apiKey, options) {
    return Promise.all([
      requestJson(apiKey, "/trending/movie/day", { page: 1 }, options),
      requestJson(apiKey, "/trending/tv/day", { page: 1 }, options)
    ]).then(function (res) {
      return finalRows([
        { id: "trending_movies_day", title: "Lo más visto hoy · Películas", style: "normal", items: resultsToItems(res[0], "movie") },
        { id: "trending_tv_day", title: "Lo más visto hoy · Series", style: "normal", items: resultsToItems(res[1], "tv") }
      ]);
    });
  }
  function fetchCategoryPage(apiKey, rowId, page, options) {
    var p = page || 1;
    var path = "/discover/movie";
    var mediaType = "movie";
    var params = { page: p, sort_by: "popularity.desc", watch_region: "ES" };
    if (rowId === "home_top_movies" || rowId === "movies_top") { path = "/trending/movie/week"; params = { page: p }; }
    else if (rowId === "home_top_series" || rowId === "series_top" || rowId === "series_popular") { path = "/trending/tv/week"; mediaType = "tv"; params = { page: p }; }
    else if (rowId === "movies_popular") { path = "/movie/popular"; params = { page: p, region: "ES" }; }
    else if (rowId === "movies_now") { path = "/movie/now_playing"; params = { page: p, region: "ES" }; }
    else if (rowId.indexOf("netflix") !== -1) { params.with_watch_providers = "8"; mediaType = rowId.indexOf("series") !== -1 ? "tv" : "movie"; path = "/discover/" + mediaType; }
    else if (rowId.indexOf("hbo") !== -1 || rowId.indexOf("max") !== -1) { params.with_watch_providers = "1899"; mediaType = rowId.indexOf("series") !== -1 ? "tv" : "movie"; path = "/discover/" + mediaType; }
    else if (rowId.indexOf("prime") !== -1) { params.with_watch_providers = "119"; mediaType = rowId.indexOf("series") !== -1 ? "tv" : "movie"; path = "/discover/" + mediaType; }
    else if (rowId.indexOf("disney") !== -1) { params.with_watch_providers = "337"; mediaType = rowId.indexOf("series") !== -1 ? "tv" : "movie"; path = "/discover/" + mediaType; }
    return requestJson(apiKey, path, params, options).then(function (data) {
      var items = resultsToItems(data, mediaType);
      var imdbMod = typeof window !== "undefined" ? window.MiRinconImdb : null;
      return { items: imdbMod ? imdbMod.filterReleased(items) : items, totalPages: (data && data.total_pages) || p };
    });
  }
  function searchPeople(apiKey, query, options) {
    return requestJson(apiKey, "/search/person", { query: query, include_adult: "false", page: 1 }, options).then(function (data) {
      var list = (data && data.results) || [];
      var out = [];
      for (var i = 0; i < list.length && out.length < 15; i++) {
        var p = list[i];
        if (!p || !p.id || !p.name) continue;
        out.push({ id: p.id, mediaType: "person", title: String(p.name), posterPath: p.profile_path || null, year: p.known_for_department || "", popularity: p.popularity || 0 });
      }
      return out;
    }, function () { return []; });
  }

  /** ID de IMDb (/movie/{id}/external_ids o /tv/{id}/external_ids), o "" si no lo tiene. */
  function fetchExternalIds(apiKey, mediaType, id, options) {
    return requestJson(apiKey, "/" + mediaPath(mediaType) + "/" + encodeURIComponent(String(id)) + "/external_ids", null, options)
      .then(function (data) {
        var imdb = data && data.imdb_id ? String(data.imdb_id).replace(/^\s+|\s+$/g, "") : "";
        return imdb;
      });
  }

  function fetchSpainFlatrateProviders(apiKey, mediaType, id, options) {
    return requestJson(apiKey, "/" + mediaPath(mediaType) + "/" + encodeURIComponent(String(id)) + "/watch/providers", null, options)
      .then(function (data) {
        var es = data && data.results && data.results.ES;
        var list = es && es.flatrate;
        if (!list || typeof list.length !== "number") return [];
        var names = [];
        var seen = {};
        for (var i = 0; i < list.length; i++) {
          var entry = list[i];
          var name = entry && entry.provider_name ? String(entry.provider_name) : "";
          if (!name || hasOwn(seen, name)) continue;
          seen[name] = true;
          names.push(name);
        }
        return names;
      });
  }

  function fetchSeasonEpisodes(apiKey, tvId, seasonNumber, options) {
    return requestJson(apiKey, "/tv/" + encodeURIComponent(String(tvId)) + "/season/" + encodeURIComponent(String(seasonNumber)), null, options)
      .then(function (data) {
        var eps = data && data.episodes;
        if (!eps || typeof eps.length !== "number") return [];
        var out = [];
        for (var i = 0; i < eps.length; i++) {
          var ep = eps[i];
          if (!ep) continue;
          out.push({
            episodeNumber: ep.episode_number,
            name: String(ep.name || ""),
            airDate: String(ep.air_date || ""),
            overview: String(ep.overview || ""),
            stillPath: ep.still_path || null
          });
        }
        return out;
      });
  }

  function isUnauthorized(err) {
    return !!(err && err.status === 401);
  }

  var api = {
    TMDB_BASE: TMDB_BASE,
    IMG_BASE: IMG_BASE,
    POSTER_SIZE: POSTER_SIZE,
    BACKDROP_SIZE: BACKDROP_SIZE,
    LANGUAGE: LANGUAGE,
    KEY_STORAGE: KEY_STORAGE,
    PLATFORMS: PLATFORMS,
    buildUrl: buildUrl,
    posterUrl: posterUrl,
    backdropUrl: backdropUrl,
    normalizeItem: normalizeItem,
    resultsToItems: resultsToItems,
    interleave: interleave,
    deduplicatePlatforms: deduplicatePlatforms,
    dateYmd: dateYmd,
    monthsAgoYmd: monthsAgoYmd,
    mapLimit: mapLimit,
    checkProvidersEs: checkProvidersEs,
    fetchDiscoverMovies: fetchDiscoverMovies,
    fetchTrendingSpain: fetchTrendingSpain,
    fetchPlatformMovies: fetchPlatformMovies,
    fetchPlatformTv: fetchPlatformTv,
    fetchPlatformAll: fetchPlatformAll,
    buildHomeRows: buildHomeRows,
    buildMoviesRows: buildMoviesRows,
    buildSeriesRows: buildSeriesRows,
    searchScore: searchScore,
    buildSearchRows: buildSearchRows,
    fetchDetails: fetchDetails,
    fetchPerson: fetchPerson,
    fetchCollection: fetchCollection,
    fetchRecommendations: fetchRecommendations,
    fetchTrendingToday: fetchTrendingToday,
    fetchCategoryPage: fetchCategoryPage,
    searchPeople: searchPeople,
    fetchExternalIds: fetchExternalIds,
    fetchSpainFlatrateProviders: fetchSpainFlatrateProviders,
    fetchSeasonEpisodes: fetchSeasonEpisodes,
    isUnauthorized: isUnauthorized,
    requestJson: requestJson
  };

  root.MiRinconTmdb = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
