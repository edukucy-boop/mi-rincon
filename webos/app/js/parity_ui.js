/* Mi Rincón webOS — Controlador UI completo de paridad Android TV (Bloques 1-7). ES5 estricto (Chromium 68+). */
(function (global) {
  "use strict";

  var bridge = null;
  function $(id) { return document.getElementById(id); }
  function show(el) { if (el) el.classList.remove("hidden"); }
  function hide(el) { if (el) el.classList.add("hidden"); }
  function isVisible(el) { return !!(el && !el.classList.contains("hidden")); }

  function toast(msg) {
    if (bridge && typeof bridge.showToast === "function") bridge.showToast(msg);
  }

  // ======================================================================
  //  BLOQUE 1: Menú del Reproductor (Audio, Subtítulos, Sincro, Apagado)
  // ======================================================================
  var pmOpen = false;
  var pmTab = "audio"; // audio | subs | sync | sleep
  var pmTabsOrder = ["audio", "subs", "sync", "sleep"];
  var pmIndex = 0;
  var pmItems = [];
  var activeSubCues = null;
  var activeSubLabel = "";
  var subOffsetMs = 0;
  var externalSubsCache = null;
  var externalSubsLoading = false;
  var sleepTimerId = null;
  var sleepMinutes = 0;

  function clearSubtitles() {
    activeSubCues = null;
    activeSubLabel = "";
    subOffsetMs = 0;
    externalSubsCache = null;
    externalSubsLoading = false;
    var el = $("subOverlayText");
    if (el) el.textContent = "";
    var video = $("video");
    if (video && global.MiRinconSubtitles) global.MiRinconSubtitles.selectBuiltinTextTrack(video, -1);
  }

  function updateSubtitleOverlay() {
    var el = $("subOverlayText");
    if (!el) return;
    if (!activeSubCues || !activeSubCues.length) {
      if (el.textContent) el.textContent = "";
      return;
    }
    var video = $("video");
    var t = video && typeof video.currentTime === "number" ? video.currentTime : 0;
    var txt = global.MiRinconSubtitles.getActiveCueText(activeSubCues, t, subOffsetMs);
    if (el.textContent !== txt) el.textContent = txt;
  }

  function setSleepTimer(min) {
    clearTimeout(sleepTimerId);
    sleepTimerId = null;
    sleepMinutes = min || 0;
    if (sleepMinutes > 0) {
      sleepTimerId = setTimeout(function () {
        sleepMinutes = 0;
        var video = $("video");
        if (video) { try { video.pause(); } catch (e) {} }
        if (bridge && bridge.backFromPlayer) bridge.backFromPlayer();
        toast("Temporizador de apagado cumplido");
      }, sleepMinutes * 60000);
      toast("Apagado automático en " + sleepMinutes + " min");
    } else {
      toast("Temporizador de apagado desactivado");
    }
  }

  function renderPlayerMenu() {
    var tabs = document.querySelectorAll("#playerMenu .pmTab");
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i].getAttribute("data-pm-tab");
      if (t === pmTab) tabs[i].classList.add("active");
      else tabs[i].classList.remove("active");
    }
    var listEl = $("pmList");
    if (!listEl) return;
    listEl.innerHTML = "";
    pmItems = [];
    var video = $("video");
    var Subs = global.MiRinconSubtitles;

    if (pmTab === "audio") {
      var tracks = Subs ? Subs.listAudioTracks(video) : [];
      if (!tracks.length) {
        pmItems.push({ label: "Pista por defecto del contenedor", sub: "El navegador de esta tele no expone pistas múltiples para este archivo", active: true, action: function () {} });
      } else {
        for (var a = 0; a < tracks.length; a++) {
          (function (tr) {
            pmItems.push({
              label: tr.label,
              sub: tr.enabled ? "Activa ahora" : "Pulsa OK para cambiar",
              active: tr.enabled,
              action: function () {
                Subs.selectAudioTrack(video, tr.index);
                toast("Audio: " + tr.label);
                renderPlayerMenu();
              }
            });
          })(tracks[a]);
        }
      }
    } else if (pmTab === "subs") {
      pmItems.push({
        label: "Desactivados",
        sub: (!activeSubCues ? "Estado actual" : "Quitar subtítulos"),
        active: !activeSubCues,
        action: function () {
          clearSubtitles();
          toast("Subtítulos desactivados");
          renderPlayerMenu();
        }
      });
      var builtin = Subs ? Subs.listBuiltinTextTracks(video) : [];
      for (var b = 0; b < builtin.length; b++) {
        (function (bt) {
          pmItems.push({
            label: "Integrado: " + bt.label,
            sub: bt.active ? "Activo" : "Pista del archivo",
            active: bt.active,
            action: function () {
              activeSubCues = null;
              var el = $("subOverlayText"); if (el) el.textContent = "";
              Subs.selectBuiltinTextTrack(video, bt.index);
              toast("Subtítulo: " + bt.label);
              renderPlayerMenu();
            }
          });
        })(builtin[b]);
      }
      pmItems.push({
        label: externalSubsLoading ? "Buscando en OpenSubtitles / SubDL…" : "Buscar subtítulos externos (Español)",
        sub: "OpenSubtitles gratis sin clave" + (Subs && Subs.getSubdlKey() ? " + SubDL" : ""),
        active: false,
        action: function () {
          if (externalSubsLoading || !Subs) return;
          var ctx = bridge && bridge.getSourcesContext ? bridge.getSourcesContext() : null;
          if (!ctx || !ctx.imdbId) { toast("Sin IMDb ID para buscar subtítulos"); return; }
          externalSubsLoading = true;
          renderPlayerMenu();
          Subs.searchAll(ctx, "es").then(function (results) {
            externalSubsLoading = false;
            externalSubsCache = results || [];
            if (!externalSubsCache.length) toast("No se encontraron subtítulos en español");
            renderPlayerMenu();
          }, function () {
            externalSubsLoading = false;
            toast("Error buscando subtítulos");
            renderPlayerMenu();
          });
        }
      });
      if (externalSubsCache && externalSubsCache.length) {
        for (var s = 0; s < externalSubsCache.length; s++) {
          (function (sub) {
            pmItems.push({
              label: "[" + sub.provider + "] " + sub.release,
              sub: activeSubLabel === sub.id ? "Activo ahora" : "Pulsa OK para cargar",
              active: activeSubLabel === sub.id,
              action: function () {
                toast("Descargando subtítulo…");
                Subs.loadSubtitleUrl(sub.url).then(function (cues) {
                  Subs.selectBuiltinTextTrack(video, -1);
                  activeSubCues = cues;
                  activeSubLabel = sub.id;
                  updateSubtitleOverlay();
                  toast("Subtítulo cargado (" + cues.length + " líneas)");
                  renderPlayerMenu();
                }, function (err) {
                  toast("No se pudo cargar: " + (err && err.message ? err.message : "error"));
                });
              }
            });
          })(externalSubsCache[s]);
        }
      }
    } else if (pmTab === "sync") {
      var steps = [
        { label: "Adelantar -1 s (-1000 ms)", delta: -1000 },
        { label: "Adelantar -50 ms", delta: -50 },
        { label: "Restablecer a 0 ms (actual: " + (subOffsetMs >= 0 ? "+" : "") + subOffsetMs + " ms)", delta: null },
        { label: "Retrasar +50 ms", delta: 50 },
        { label: "Retrasar +1 s (+1000 ms)", delta: 1000 }
      ];
      for (var k = 0; k < steps.length; k++) {
        (function (st) {
          pmItems.push({
            label: st.label,
            sub: "Desfase actual: " + (subOffsetMs >= 0 ? "+" : "") + subOffsetMs + " ms",
            active: st.delta === null && subOffsetMs === 0,
            action: function () {
              subOffsetMs = st.delta === null ? 0 : (subOffsetMs + st.delta);
              updateSubtitleOverlay();
              toast("Sincro subtítulos: " + (subOffsetMs >= 0 ? "+" : "") + subOffsetMs + " ms");
              renderPlayerMenu();
            }
          });
        })(steps[k]);
      }
    } else if (pmTab === "sleep") {
      var mins = [0, 15, 30, 60, 90];
      for (var m = 0; m < mins.length; m++) {
        (function (mm) {
          pmItems.push({
            label: mm === 0 ? "Desactivado" : (mm + " minutos"),
            sub: sleepMinutes === mm ? "Activo" : "",
            active: sleepMinutes === mm,
            action: function () {
              setSleepTimer(mm);
              renderPlayerMenu();
            }
          });
        })(mins[m]);
      }
    }

    if (pmIndex >= pmItems.length) pmIndex = Math.max(0, pmItems.length - 1);
    for (var idx = 0; idx < pmItems.length; idx++) {
      var it = pmItems[idx];
      var div = document.createElement("div");
      div.className = "pmItem" + (it.active ? " active" : "") + (idx === pmIndex ? " focused" : "");
      div.textContent = it.label;
      if (it.sub) {
        var subDiv = document.createElement("div");
        subDiv.className = "pmSub";
        subDiv.textContent = it.sub;
        div.appendChild(subDiv);
      }
      (function (itemIdx) {
        div.addEventListener("click", function () {
          pmIndex = itemIdx;
          if (pmItems[itemIdx] && pmItems[itemIdx].action) pmItems[itemIdx].action();
        });
      })(idx);
      listEl.appendChild(div);
    }
    var focusedEl = listEl.querySelector(".pmItem.focused");
    if (focusedEl && focusedEl.scrollIntoView) {
      try { focusedEl.scrollIntoView({ block: "nearest" }); } catch (e) {}
    }
  }

  function openPlayerMenu() {
    pmOpen = true;
    pmIndex = 0;
    show($("playerMenu"));
    renderPlayerMenu();
  }
  function closePlayerMenu() {
    pmOpen = false;
    hide($("playerMenu"));
  }

  function handlePlayerMenuKey(k) {
    if (!pmOpen) return false;
    if (k === 461 || k === 27 || k === 8) { closePlayerMenu(); return true; }
    if (k === 37 || k === 39) {
      var ti = pmTabsOrder.indexOf(pmTab);
      ti = (ti + (k === 39 ? 1 : -1) + pmTabsOrder.length) % pmTabsOrder.length;
      pmTab = pmTabsOrder[ti];
      pmIndex = 0;
      renderPlayerMenu();
      return true;
    }
    if (k === 38) { if (pmIndex > 0) pmIndex--; renderPlayerMenu(); return true; }
    if (k === 40) { if (pmIndex < pmItems.length - 1) pmIndex++; renderPlayerMenu(); return true; }
    if (k === 13) {
      if (pmItems[pmIndex] && pmItems[pmIndex].action) pmItems[pmIndex].action();
      return true;
    }
    return true;
  }

  // ======================================================================
  //  BLOQUE 2: Omitir Intro/Resumen (IntroDB) + Siguiente Episodio
  // ======================================================================
  var currentSegments = null;
  var activeSkipSegment = null;
  var autoSkippedKeys = {};
  var nextEpVisible = false;
  var nextEpTimer = null;
  var nextEpCountdown = 10;
  var nextEpTarget = null;
  var nextEpFocusIdx = 0; // 0 = play, 1 = cancel

  function resetPlaybackExtras() {
    clearSubtitles();
    closePlayerMenu();
    currentSegments = null;
    activeSkipSegment = null;
    autoSkippedKeys = {};
    hide($("skipIntroBtn"));
    hideNextEpisode();
  }

  function onStreamStart(ctx) {
    resetPlaybackExtras();
    if (!ctx || ctx.mediaType !== "tv" || !ctx.imdbId || !ctx.season || !ctx.episode) return;
    if (global.MiRinconIntroDb) {
      global.MiRinconIntroDb.fetchSegments(ctx.imdbId, ctx.season, ctx.episode).then(function (segs) {
        currentSegments = segs;
      });
    }
  }

  function hideNextEpisode() {
    nextEpVisible = false;
    clearInterval(nextEpTimer);
    nextEpTimer = null;
    nextEpTarget = null;
    hide($("nextEpOverlay"));
  }

  function showNextEpisode(target) {
    if (!target || nextEpVisible) return;
    nextEpTarget = target;
    nextEpVisible = true;
    nextEpCountdown = 10;
    nextEpFocusIdx = 0;
    $("nextEpTitle").textContent = "Siguiente episodio: T" + target.season + "·E" + target.episode;
    $("nextEpSub").textContent = (target.name ? (target.name + " · ") : "") + "Empieza en " + nextEpCountdown + " s";
    $("nextEpPlay").classList.add("focused");
    $("nextEpCancel").classList.remove("focused");
    show($("nextEpOverlay"));
    clearInterval(nextEpTimer);
    nextEpTimer = setInterval(function () {
      nextEpCountdown--;
      if (nextEpCountdown <= 0) {
        triggerNextEpisode();
      } else {
        $("nextEpSub").textContent = (target.name ? (target.name + " · ") : "") + "Empieza en " + nextEpCountdown + " s";
      }
    }, 1000);
  }

  function triggerNextEpisode() {
    var target = nextEpTarget;
    hideNextEpisode();
    if (!target || !bridge || !bridge.playNextEpisode) return;
    bridge.playNextEpisode(target);
  }

  function onStreamTimeUpdate() {
    updateSubtitleOverlay();
    var video = $("video");
    if (!video || !isFinite(video.currentTime)) return;
    var curMs = video.currentTime * 1000;
    var dur = isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

    // Guardar progreso local
    var ctx = bridge && bridge.getSourcesContext ? bridge.getSourcesContext() : null;
    if (ctx && dur > 30 && global.MiRinconWatched) {
      var pct = (video.currentTime / dur) * 100;
      if (Math.floor(video.currentTime) % 15 === 0) {
        global.MiRinconWatched.recordProgress({
          id: ctx.tmdbId, mediaType: ctx.mediaType, title: ctx.title || "",
          posterPath: ctx.posterPath || "", backdropPath: ctx.backdropPath || "",
          season: ctx.season, episode: ctx.episode
        }, pct);
      }
    }

    // IntroDB: Omitir intro / resumen
    var found = null;
    var label = "";
    var segKey = "";
    if (currentSegments) {
      if (currentSegments.recap && curMs >= currentSegments.recap.startMs && curMs < currentSegments.recap.endMs - 1000) {
        found = currentSegments.recap; label = "Omitir resumen"; segKey = "recap";
      } else if (currentSegments.intro && curMs >= currentSegments.intro.startMs && curMs < currentSegments.intro.endMs - 1000) {
        found = currentSegments.intro; label = "Omitir intro"; segKey = "intro";
      }
    }
    var btn = $("skipIntroBtn");
    if (found) {
      if (global.MiRinconIntroDb && global.MiRinconIntroDb.isAutoSkipEnabled() && !autoSkippedKeys[segKey]) {
        autoSkippedKeys[segKey] = true;
        try { video.currentTime = found.endMs / 1000; } catch (e) {}
        toast(label + " automático");
        activeSkipSegment = null;
        hide(btn);
      } else {
        activeSkipSegment = found;
        if (btn) { btn.textContent = label + " (OK)"; show(btn); }
      }
    } else {
      activeSkipSegment = null;
      hide(btn);
    }

    // Siguiente episodio en los últimos 45s o durante outro
    if (ctx && ctx.mediaType === "tv" && dur > 120 && !nextEpVisible && bridge && bridge.getNextEpisodeTarget) {
      var inOutro = currentSegments && currentSegments.outro && curMs >= currentSegments.outro.startMs;
      var nearEnd = (dur - video.currentTime) <= 45;
      if (inOutro || nearEnd) {
        var nextTarget = bridge.getNextEpisodeTarget();
        if (nextTarget) showNextEpisode(nextTarget);
      }
    }
  }

  function skipActiveSegment() {
    if (!activeSkipSegment) return false;
    var video = $("video");
    try { video.currentTime = activeSkipSegment.endMs / 1000; } catch (e) {}
    activeSkipSegment = null;
    hide($("skipIntroBtn"));
    return true;
  }

  function handleNextEpKey(k) {
    if (!nextEpVisible) return false;
    if (k === 37 || k === 39) {
      nextEpFocusIdx = nextEpFocusIdx === 0 ? 1 : 0;
      $("nextEpPlay").classList.toggle("focused", nextEpFocusIdx === 0);
      $("nextEpCancel").classList.toggle("focused", nextEpFocusIdx === 1);
      return true;
    }
    if (k === 13) {
      if (nextEpFocusIdx === 0) triggerNextEpisode();
      else hideNextEpisode();
      return true;
    }
    if (k === 461 || k === 27 || k === 8) {
      hideNextEpisode();
      return true;
    }
    return false;
  }

  // ======================================================================
  //  BLOQUE 3: Pestaña dedicada «Mi lista»
  // ======================================================================
  var mlType = "all"; // all | movie | tv
  var mlSort = "recent"; // recent | title | rating | year
  var mlSortOrder = ["recent", "title", "rating", "year"];
  var mlSortLabels = { recent: "Reciente", title: "Título A-Z", rating: "Mejor valoradas", year: "Año" };
  var mlHideWatched = false;
  var mlItems = [];
  var mlFocusArea = "grid"; // filters | grid
  var mlFilterIdx = 0;
  var mlGridIdx = 0;

  function renderMyList() {
    var grid = $("myListGrid");
    if (!grid || !global.MiRinconWatchlist) return;
    var traktList = bridge && bridge.getTraktWatchlist ? bridge.getTraktWatchlist() : [];
    var merged = global.MiRinconWatchlist.getMerged(traktList);
    mlItems = global.MiRinconWatchlist.filterAndSort(merged, {
      type: mlType, sort: mlSort, hideWatched: mlHideWatched
    });

    // Actualizar chips
    var chips = document.querySelectorAll("#myListFilters .mlChip");
    for (var i = 0; i < chips.length; i++) {
      var t = chips[i].getAttribute("data-ml-type");
      if (t) chips[i].classList.toggle("active", t === mlType);
      chips[i].classList.toggle("focused", mlFocusArea === "filters" && i === mlFilterIdx);
    }
    $("mlSortBtn").textContent = "Orden: " + (mlSortLabels[mlSort] || "Reciente");
    $("mlHideWatchedBtn").textContent = "Ocultar vistas: " + (mlHideWatched ? "Sí" : "No");

    grid.innerHTML = "";
    if (!mlItems.length) {
      var empty = document.createElement("div");
      empty.className = "mlEmpty";
      empty.textContent = "Tu lista está vacía. Añade películas o series desde su ficha con «+ Mi lista».";
      grid.appendChild(empty);
      return;
    }
    if (mlGridIdx >= mlItems.length) mlGridIdx = mlItems.length - 1;
    var Tmdb = global.MiRinconTmdb;
    var Watched = global.MiRinconWatched;
    for (var j = 0; j < mlItems.length; j++) {
      var it = mlItems[j];
      var card = document.createElement("div");
      card.className = "posterCard focusable" + (mlFocusArea === "grid" && j === mlGridIdx ? " focused" : "");
      card.setAttribute("tabindex", "-1");
      var box = document.createElement("div");
      box.className = "posterBox";
      if (it.posterPath && Tmdb) {
        var img = document.createElement("img");
        img.src = Tmdb.posterUrl(it.posterPath);
        img.alt = it.title || "";
        box.appendChild(img);
      }
      if (Watched && it.mediaType === "movie" && Watched.isMovieWatched(it.id)) {
        var wb = document.createElement("span");
        wb.className = "watchedBadge";
        wb.textContent = "✓";
        box.appendChild(wb);
      }
      var title = document.createElement("div");
      title.className = "posterTitle";
      title.textContent = it.title || "";
      card.appendChild(box);
      card.appendChild(title);
      (function (item, idx) {
        card.addEventListener("click", function () {
          mlFocusArea = "grid";
          mlGridIdx = idx;
          if (bridge && bridge.openDetail) bridge.openDetail(item);
        });
      })(it, j);
      grid.appendChild(card);
    }
    var foc = grid.querySelector(".posterCard.focused");
    if (foc && foc.scrollIntoView) { try { foc.scrollIntoView({ block: "nearest" }); } catch (e) {} }
  }

  function handleMyListDir(dir) {
    var chips = document.querySelectorAll("#myListFilters .mlChip");
    if (mlFocusArea === "filters") {
      if (dir === "left" && mlFilterIdx > 0) { mlFilterIdx--; renderMyList(); return true; }
      if (dir === "right" && mlFilterIdx < chips.length - 1) { mlFilterIdx++; renderMyList(); return true; }
      if (dir === "down" && mlItems.length) { mlFocusArea = "grid"; mlGridIdx = 0; renderMyList(); return true; }
      if (dir === "up") return false; // vuelve a pestañas
      return true;
    }
    var cols = 6;
    if (dir === "left" && mlGridIdx > 0) { mlGridIdx--; renderMyList(); return true; }
    if (dir === "right" && mlGridIdx < mlItems.length - 1) { mlGridIdx++; renderMyList(); return true; }
    if (dir === "down" && mlGridIdx + cols < mlItems.length) { mlGridIdx += cols; renderMyList(); return true; }
    if (dir === "up") {
      if (mlGridIdx >= cols) { mlGridIdx -= cols; renderMyList(); return true; }
      mlFocusArea = "filters";
      renderMyList();
      return true;
    }
    return true;
  }

  function handleMyListOk() {
    var chips = document.querySelectorAll("#myListFilters .mlChip");
    if (mlFocusArea === "filters" && chips[mlFilterIdx]) {
      var chip = chips[mlFilterIdx];
      var t = chip.getAttribute("data-ml-type");
      if (t) mlType = t;
      else if (chip.id === "mlSortBtn") {
        var si = (mlSortOrder.indexOf(mlSort) + 1) % mlSortOrder.length;
        mlSort = mlSortOrder[si];
      } else if (chip.id === "mlHideWatchedBtn") {
        mlHideWatched = !mlHideWatched;
      }
      renderMyList();
      return true;
    }
    if (mlFocusArea === "grid" && mlItems[mlGridIdx] && bridge && bridge.openDetail) {
      bridge.openDetail(mlItems[mlGridIdx]);
      return true;
    }
    return false;
  }

  // ======================================================================
  //  BLOQUE 4: Ficha enriquecida (IMDb, Edad, Tráiler, Reparto, Persona, Colección)
  // ======================================================================
  var detailTrailerKey = null;
  var personOpen = false;
  var personItems = [];
  var personIdx = 0;

  function pickYoutubeTrailer(videos) {
    var list = (videos && videos.results) || [];
    var fallback = null;
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v || v.site !== "YouTube" || !v.key) continue;
      if (v.type === "Trailer") return v.key;
      if (!fallback && (v.type === "Teaser" || v.type === "Clip")) fallback = v.key;
    }
    return fallback;
  }

  function enrichDetail(item, rawDetail) {
    if (!item || !rawDetail) return;
    var Imdb = global.MiRinconImdb;
    var Tmdb = global.MiRinconTmdb;
    var Watched = global.MiRinconWatched;
    var Watchlist = global.MiRinconWatchlist;

    // 1. Edad recomendada + IMDb
    var metaEl = $("detailMeta");
    var age = null;
    if (Imdb) {
      age = item.mediaType === "tv" ? Imdb.extractTvAgeRating(rawDetail.content_ratings) : Imdb.extractMovieAgeRating(rawDetail.release_dates);
    }
    if (age && metaEl) {
      var ageSpan = document.createElement("span");
      ageSpan.className = "badgeAge";
      ageSpan.textContent = age;
      metaEl.insertBefore(ageSpan, metaEl.firstChild);
    }
    var imdbId = (rawDetail.external_ids && rawDetail.external_ids.imdb_id) || rawDetail.imdb_id || "";
    if (imdbId && Imdb && metaEl) {
      Imdb.fetchImdbRating(item.mediaType, imdbId).then(function (rating) {
        if (!rating || !metaEl) return;
        var existing = metaEl.querySelector(".badgeImdb");
        if (existing) existing.parentNode.removeChild(existing);
        var span = document.createElement("span");
        span.className = "badgeImdb";
        span.textContent = "IMDb " + rating;
        metaEl.insertBefore(span, metaEl.firstChild);
      });
    }

    // 2. Tráiler
    detailTrailerKey = pickYoutubeTrailer(rawDetail.videos);
    if (detailTrailerKey) show($("detailTrailer"));
    else hide($("detailTrailer"));

    // 3. Episodio al azar (solo series)
    if (item.mediaType === "tv") show($("detailRandomEp"));
    else hide($("detailRandomEp"));

    // 4. Botón Mi lista siempre visible (local + Trakt)
    show($("detailList"));
    var inList = Watchlist && Watchlist.has(item.mediaType, item.id);
    $("detailList").textContent = inList ? "✓ En mi lista" : "+ Mi lista";

    // 5. Botón Marcar visto + Valorar
    var watchedBtn = $("detailWatched");
    if (watchedBtn && Watched) {
      if (item.mediaType === "movie") {
        watchedBtn.textContent = Watched.isMovieWatched(item.id) ? "✓ Vista" : "Marcar vista";
        show(watchedBtn);
      } else {
        hide(watchedBtn);
      }
    }
    var rateBtn = $("detailRate");
    if (rateBtn && Watchlist) {
      var r = Watchlist.getRating(item.mediaType, item.id);
      rateBtn.textContent = r ? ("Nota: ★ " + r + "/10") : "Valorar";
    }

    // 6. Reparto y equipo
    var castSec = $("detailCastSection");
    var castStrip = $("detailCastStrip");
    if (castSec && castStrip) {
      castStrip.innerHTML = "";
      var credits = rawDetail.credits || rawDetail.aggregate_credits || {};
      var cast = credits.cast || [];
      var crew = credits.crew || [];
      var people = [];
      var seenP = {};
      for (var c = 0; c < crew.length && people.length < 2; c++) {
        var job = crew[c].job || (crew[c].jobs && crew[c].jobs[0] && crew[c].jobs[0].job) || "";
        if (job === "Director" || job === "Creator" || job === "Executive Producer") {
          if (!seenP[crew[c].id]) { seenP[crew[c].id] = true; people.push({ id: crew[c].id, name: crew[c].name, role: job === "Director" ? "Dirección" : "Creación", profile: crew[c].profile_path }); }
        }
      }
      for (var k = 0; k < cast.length && people.length < 14; k++) {
        var p = cast[k];
        if (!p || !p.id || seenP[p.id]) continue;
        seenP[p.id] = true;
        var role = p.character || (p.roles && p.roles[0] && p.roles[0].character) || "";
        people.push({ id: p.id, name: p.name, role: role, profile: p.profile_path });
      }
      if (people.length) {
        for (var pi = 0; pi < people.length; pi++) {
          (function (person) {
            var card = document.createElement("div");
            card.className = "castCard focusable";
            card.setAttribute("tabindex", "-1");
            var img = document.createElement("img");
            img.className = "castAvatar";
            if (person.profile && Tmdb) img.src = Tmdb.posterUrl(person.profile);
            img.alt = person.name || "";
            var n = document.createElement("div");
            n.className = "castName";
            n.textContent = person.name || "";
            var rl = document.createElement("div");
            rl.className = "castRole";
            rl.textContent = person.role || "";
            card.appendChild(img);
            card.appendChild(n);
            card.appendChild(rl);
            card.addEventListener("click", function () { openPersonScreen(person.id, person.name); });
            castStrip.appendChild(card);
          })(people[pi]);
        }
        show(castSec);
      } else {
        hide(castSec);
      }
    }

    // 7. Colección / Saga (solo películas)
    var colSec = $("detailCollectionSection");
    var colStrip = $("detailCollectionStrip");
    if (colSec && colStrip) {
      colStrip.innerHTML = "";
      hide(colSec);
      var col = rawDetail.belongs_to_collection;
      var apiKey = bridge && bridge.getTmdbKey ? bridge.getTmdbKey() : "";
      if (col && col.id && apiKey && Tmdb && Tmdb.fetchCollection) {
        $("detailCollectionTitle").textContent = col.name || "Colección";
        Tmdb.fetchCollection(apiKey, col.id).then(function (data) {
          var parts = (data && data.parts) || [];
          if (parts.length < 2) return;
          parts.sort(function (a, b) { return String(a.release_date || "").localeCompare(String(b.release_date || "")); });
          colStrip.innerHTML = "";
          for (var i = 0; i < parts.length; i++) {
            (function (pt) {
              var norm = Tmdb.normalizeItem(pt, "movie");
              var card = document.createElement("div");
              card.className = "posterCard focusable";
              card.style.marginRight = "16px";
              var box = document.createElement("div");
              box.className = "posterBox";
              if (norm.posterPath) {
                var im = document.createElement("img");
                im.src = Tmdb.posterUrl(norm.posterPath);
                box.appendChild(im);
              }
              var tt = document.createElement("div");
              tt.className = "posterTitle";
              tt.textContent = norm.title + (norm.year ? (" (" + norm.year + ")") : "");
              card.appendChild(box);
              card.appendChild(tt);
              card.addEventListener("click", function () { if (bridge && bridge.openDetail) bridge.openDetail(norm); });
              colStrip.appendChild(card);
            })(parts[i]);
          }
          show(colSec);
        }, function () {});
      }
    }
  }

  function openTrailer(title) {
    if (!detailTrailerKey) { toast("No hay tráiler disponible"); return; }
    $("trailerTitle").textContent = "Tráiler · " + (title || "");
    $("trailerFrame").src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(detailTrailerKey) + "?autoplay=1&rel=0";
    show($("trailerOverlay"));
  }
  function closeTrailer() {
    $("trailerFrame").src = "about:blank";
    hide($("trailerOverlay"));
  }

  function openPersonScreen(personId, fallbackName) {
    var apiKey = bridge && bridge.getTmdbKey ? bridge.getTmdbKey() : "";
    var Tmdb = global.MiRinconTmdb;
    if (!apiKey || !Tmdb || !Tmdb.fetchPerson) return;
    personOpen = true;
    personItems = [];
    personIdx = 0;
    $("personName").textContent = fallbackName || "Cargando…";
    $("personMeta").textContent = "";
    $("personBio").textContent = "Cargando biografía y filmografía…";
    $("personPhoto").src = "";
    $("personCredits").innerHTML = "";
    show($("personOverlay"));
    Tmdb.fetchPerson(apiKey, personId).then(function (data) {
      if (!personOpen || !data) return;
      $("personName").textContent = data.name || fallbackName || "";
      var meta = [];
      if (data.known_for_department) meta.push(data.known_for_department);
      if (data.birthday) meta.push("Nac.: " + data.birthday);
      if (data.place_of_birth) meta.push(data.place_of_birth);
      $("personMeta").textContent = meta.join(" · ");
      $("personBio").textContent = data.biography || "Sin biografía disponible en español.";
      if (data.profile_path) $("personPhoto").src = Tmdb.posterUrl(data.profile_path);
      var cast = (data.combined_credits && data.combined_credits.cast) || [];
      var seen = {};
      cast.sort(function (a, b) { return (b.popularity || 0) - (a.popularity || 0); });
      for (var i = 0; i < cast.length && personItems.length < 30; i++) {
        var c = cast[i];
        var mt = c.media_type === "tv" ? "tv" : "movie";
        var k = mt + ":" + c.id;
        if (!c.id || seen[k]) continue;
        seen[k] = true;
        personItems.push(Tmdb.normalizeItem(c, mt));
      }
      renderPersonCredits();
    }, function () {
      $("personBio").textContent = "No se pudo cargar la información de la persona.";
    });
  }

  function renderPersonCredits() {
    var grid = $("personCredits");
    var Tmdb = global.MiRinconTmdb;
    if (!grid) return;
    grid.innerHTML = "";
    for (var i = 0; i < personItems.length; i++) {
      (function (it, idx) {
        var card = document.createElement("div");
        card.className = "posterCard focusable" + (idx === personIdx ? " focused" : "");
        var box = document.createElement("div");
        box.className = "posterBox";
        if (it.posterPath && Tmdb) {
          var img = document.createElement("img");
          img.src = Tmdb.posterUrl(it.posterPath);
          box.appendChild(img);
        }
        var tt = document.createElement("div");
        tt.className = "posterTitle";
        tt.textContent = it.title || "";
        card.appendChild(box);
        card.appendChild(tt);
        card.addEventListener("click", function () {
          closePersonScreen();
          if (bridge && bridge.openDetail) bridge.openDetail(it);
        });
        grid.appendChild(card);
      })(personItems[i], i);
    }
    var foc = grid.querySelector(".posterCard.focused");
    if (foc && foc.scrollIntoView) { try { foc.scrollIntoView({ block: "nearest" }); } catch (e) {} }
  }

  function closePersonScreen() {
    personOpen = false;
    hide($("personOverlay"));
  }

  function handlePersonKey(k) {
    if (!personOpen) return false;
    if (k === 461 || k === 27 || k === 8) { closePersonScreen(); return true; }
    var cols = 6;
    if (k === 37 && personIdx > 0) { personIdx--; renderPersonCredits(); return true; }
    if (k === 39 && personIdx < personItems.length - 1) { personIdx++; renderPersonCredits(); return true; }
    if (k === 38 && personIdx >= cols) { personIdx -= cols; renderPersonCredits(); return true; }
    if (k === 40 && personIdx + cols < personItems.length) { personIdx += cols; renderPersonCredits(); return true; }
    if (k === 13 && personItems[personIdx]) {
      var chosen = personItems[personIdx];
      closePersonScreen();
      if (bridge && bridge.openDetail) bridge.openDetail(chosen);
      return true;
    }
    return true;
  }

  // ======================================================================
  //  BLOQUE 5: Hero/Billboard, Categorías infinitas, Menú contextual (OK largo)
  // ======================================================================
  var heroItems = [];
  var heroIndex = 0;
  var heroTimer = null;
  var heroPool = [];

  function setHeroItems(rows) {
    var prefs = global.MiRinconProfiles ? global.MiRinconProfiles.getHomeRowPrefs() : { hero: true };
    heroItems = [];
    heroPool = [];
    if (!rows || !rows.length) { hide($("heroCarousel")); return; }
    for (var r = 0; r < rows.length; r++) {
      var items = rows[r].items || [];
      for (var i = 0; i < items.length; i++) {
        heroPool.push(items[i]);
        if (heroItems.length < 6 && items[i].backdropPath) heroItems.push(items[i]);
      }
    }
    if (!prefs.hero || !heroItems.length) { hide($("heroCarousel")); return; }
    heroIndex = 0;
    renderHeroSlide();
    show($("heroCarousel"));
    clearInterval(heroTimer);
    heroTimer = setInterval(function () {
      if (isVisible($("heroCarousel")) && heroItems.length > 1) {
        heroIndex = (heroIndex + 1) % heroItems.length;
        renderHeroSlide();
      }
    }, 10000);
  }

  function renderHeroSlide() {
    var item = heroItems[heroIndex];
    var Tmdb = global.MiRinconTmdb;
    if (!item || !Tmdb) return;
    var el = $("heroCarousel");
    if (item.backdropPath) el.style.backgroundImage = "url('" + Tmdb.backdropUrl(item.backdropPath) + "')";
    $("heroTitle").textContent = item.title || "";
    var meta = [];
    if (item.year) meta.push(item.year);
    if (typeof item.rating === "number" && item.rating > 0) meta.push("★ " + item.rating.toFixed(1));
    meta.push(item.mediaType === "tv" ? "Serie" : "Película");
    $("heroMeta").textContent = meta.join(" · ");
    $("heroOverview").textContent = item.overview || "";
    var inList = global.MiRinconWatchlist && global.MiRinconWatchlist.has(item.mediaType, item.id);
    $("heroList").textContent = inList ? "✓ En mi lista" : "+ Mi lista";
    var dots = $("heroDots");
    dots.innerHTML = "";
    for (var i = 0; i < heroItems.length; i++) {
      var d = document.createElement("span");
      d.className = "heroDot" + (i === heroIndex ? " active" : "");
      dots.appendChild(d);
    }
  }

  function surpriseMe() {
    if (!heroPool.length) { toast("Carga primero el catálogo de Inicio"); return; }
    var pick = heroPool[Math.floor(Math.random() * heroPool.length)];
    if (pick && bridge && bridge.openDetail) bridge.openDetail(pick);
  }

  // Categoría infinita
  var catOpen = false;
  var catRowId = "";
  var catPage = 1;
  var catTotalPages = 1;
  var catLoading = false;
  var catItems = [];
  var catIdx = 0;

  function openCategory(rowId, title, initialItems) {
    catOpen = true;
    catRowId = rowId;
    catPage = 1;
    catTotalPages = 5;
    catLoading = false;
    catItems = (initialItems || []).slice();
    catIdx = 0;
    $("categoryTitle").textContent = title || "Explorar";
    show($("categoryOverlay"));
    renderCategoryGrid();
    loadMoreCategory();
  }

  function loadMoreCategory() {
    if (catLoading || catPage >= catTotalPages) return;
    var apiKey = bridge && bridge.getTmdbKey ? bridge.getTmdbKey() : "";
    var Tmdb = global.MiRinconTmdb;
    if (!apiKey || !Tmdb || !Tmdb.fetchCategoryPage) return;
    catLoading = true;
    $("categoryStatus").textContent = "Cargando página " + (catPage + 1) + "…";
    Tmdb.fetchCategoryPage(apiKey, catRowId, catPage + 1).then(function (res) {
      catLoading = false;
      catPage++;
      catTotalPages = Math.min(20, (res && res.totalPages) || catPage);
      var seen = {};
      for (var i = 0; i < catItems.length; i++) seen[catItems[i].mediaType + ":" + catItems[i].id] = true;
      var more = (res && res.items) || [];
      for (var j = 0; j < more.length; j++) {
        var k = more[j].mediaType + ":" + more[j].id;
        if (!seen[k]) { seen[k] = true; catItems.push(more[j]); }
      }
      renderCategoryGrid();
    }, function () {
      catLoading = false;
      $("categoryStatus").textContent = catItems.length + " títulos · Atrás para volver";
    });
  }

  function renderCategoryGrid() {
    var grid = $("categoryGrid");
    var Tmdb = global.MiRinconTmdb;
    if (!grid) return;
    grid.innerHTML = "";
    for (var i = 0; i < catItems.length; i++) {
      (function (it, idx) {
        var card = document.createElement("div");
        card.className = "posterCard focusable" + (idx === catIdx ? " focused" : "");
        var box = document.createElement("div");
        box.className = "posterBox";
        if (it.posterPath && Tmdb) {
          var img = document.createElement("img");
          img.src = Tmdb.posterUrl(it.posterPath);
          box.appendChild(img);
        }
        var tt = document.createElement("div");
        tt.className = "posterTitle";
        tt.textContent = it.title || "";
        card.appendChild(box);
        card.appendChild(tt);
        card.addEventListener("click", function () {
          closeCategory();
          if (bridge && bridge.openDetail) bridge.openDetail(it);
        });
        grid.appendChild(card);
      })(catItems[i], i);
    }
    $("categoryStatus").textContent = catItems.length + " títulos (pág. " + catPage + ") · Flechas para cargar más · Atrás para volver";
    var foc = grid.querySelector(".posterCard.focused");
    if (foc && foc.scrollIntoView) { try { foc.scrollIntoView({ block: "nearest" }); } catch (e) {} }
  }

  function closeCategory() {
    catOpen = false;
    hide($("categoryOverlay"));
  }

  function handleCategoryKey(k) {
    if (!catOpen) return false;
    if (k === 461 || k === 27 || k === 8) { closeCategory(); return true; }
    var cols = 6;
    if (k === 37 && catIdx > 0) { catIdx--; renderCategoryGrid(); return true; }
    if (k === 39 && catIdx < catItems.length - 1) { catIdx++; renderCategoryGrid(); return true; }
    if (k === 38 && catIdx >= cols) { catIdx -= cols; renderCategoryGrid(); return true; }
    if (k === 40) {
      if (catIdx + cols < catItems.length) { catIdx += cols; renderCategoryGrid(); }
      if (catIdx >= catItems.length - cols * 2) loadMoreCategory();
      return true;
    }
    if (k === 13 && catItems[catIdx]) {
      var chosen = catItems[catIdx];
      closeCategory();
      if (bridge && bridge.openDetail) bridge.openDetail(chosen);
      return true;
    }
    return true;
  }

  // Menú contextual (pulsación larga OK)
  var ctxOpen = false;
  var ctxActions = [];
  var ctxIdx = 0;

  function openContextMenu(title, actions) {
    if (!actions || !actions.length) return;
    ctxOpen = true;
    ctxActions = actions;
    ctxIdx = 0;
    $("ctxTitle").textContent = title || "Opciones";
    renderContextMenu();
    show($("contextMenu"));
  }
  function closeContextMenu() {
    ctxOpen = false;
    hide($("contextMenu"));
  }
  function renderContextMenu() {
    var box = $("ctxButtons");
    box.innerHTML = "";
    for (var i = 0; i < ctxActions.length; i++) {
      (function (act, idx) {
        var btn = document.createElement("button");
        btn.className = "ctxBtn" + (idx === ctxIdx ? " focused" : "");
        btn.textContent = act.label;
        btn.addEventListener("click", function () {
          closeContextMenu();
          if (act.action) act.action();
        });
        box.appendChild(btn);
      })(ctxActions[i], i);
    }
  }
  function handleContextKey(k) {
    if (!ctxOpen) return false;
    if (k === 461 || k === 27 || k === 8) { closeContextMenu(); return true; }
    if (k === 38 && ctxIdx > 0) { ctxIdx--; renderContextMenu(); return true; }
    if (k === 40 && ctxIdx < ctxActions.length - 1) { ctxIdx++; renderContextMenu(); return true; }
    if (k === 13) {
      var act = ctxActions[ctxIdx];
      closeContextMenu();
      if (act && act.action) act.action();
      return true;
    }
    return true;
  }

  // ======================================================================
  //  BLOQUE 7: Intro del perro, Onboarding, Salvapantallas, Perfiles
  // ======================================================================
  var introRunning = false;
  function playDogIntro(force) {
    var Prof = global.MiRinconProfiles;
    if (!force && Prof && !Prof.isIntroAlways()) return;
    var ov = $("introOverlay");
    var vid = $("introVideo");
    if (!ov || !vid) return;
    introRunning = true;
    ov.classList.remove("fadeOut");
    show(ov);
    function finishIntro() {
      if (!introRunning) return;
      introRunning = false;
      ov.classList.add("fadeOut");
      setTimeout(function () {
        hide(ov);
        try { vid.pause(); } catch (e) {}
      }, 620);
    }
    vid.onended = finishIntro;
    vid.onerror = finishIntro;
    try {
      vid.currentTime = 0;
      var p = vid.play();
      if (p && p["catch"]) p["catch"](finishIntro);
    } catch (e) { finishIntro(); }
    setTimeout(finishIntro, 8000);
  }

  // Onboarding 4 pasos
  var obOpen = false;
  var obStepIdx = 0;
  var obBtnIdx = 0;
  var OB_STEPS = [
    { title: "1. Catálogo con TMDB", body: "Introduce tu clave gratuita de TMDB para ver portadas, filas por plataformas (Netflix, HBO, Prime, Disney+), Top 10 en España y fichas completas." },
    { title: "2. Servicio Debrid", body: "Conecta Real-Debrid, AllDebrid o TorBox en Ajustes para reproducir películas y series en alta calidad con filtro «Solo castellano»." },
    { title: "3. Trakt y Subtítulos", body: "Opcionalmente conecta Trakt para sincronizar «Continuar viendo» y «Mi lista». Los subtítulos de OpenSubtitles ya funcionan gratis sin clave." },
    { title: "4. Todo listo", body: "Ya puedes navegar por Inicio, Series, Películas, Mi lista y la TDT española curada. ¡Disfruta de Mi Rincón!" }
  ];

  function openOnboarding() {
    obOpen = true;
    obStepIdx = 0;
    obBtnIdx = 1;
    renderOnboarding();
    show($("onboardingOverlay"));
  }
  function closeOnboarding() {
    obOpen = false;
    if (global.MiRinconProfiles) global.MiRinconProfiles.setOnboarded(true);
    hide($("onboardingOverlay"));
  }
  function renderOnboarding() {
    var st = OB_STEPS[obStepIdx];
    $("obStep").textContent = "Paso " + (obStepIdx + 1) + " de " + OB_STEPS.length;
    $("obTitle").textContent = st.title;
    $("obBody").textContent = st.body;
    $("obNext").textContent = obStepIdx === OB_STEPS.length - 1 ? "Empezar" : "Siguiente";
    var btns = [$("obAction"), $("obNext"), $("obSkip")];
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle("focused", i === obBtnIdx);
  }
  function handleOnboardingKey(k) {
    if (!obOpen) return false;
    if (k === 461 || k === 27 || k === 8) { closeOnboarding(); return true; }
    if (k === 37 && obBtnIdx > 0) { obBtnIdx--; renderOnboarding(); return true; }
    if (k === 39 && obBtnIdx < 2) { obBtnIdx++; renderOnboarding(); return true; }
    if (k === 13) {
      if (obBtnIdx === 0) {
        closeOnboarding();
        if (bridge && bridge.switchTab) bridge.switchTab("settings");
      } else if (obBtnIdx === 1) {
        if (obStepIdx < OB_STEPS.length - 1) { obStepIdx++; renderOnboarding(); }
        else closeOnboarding();
      } else {
        closeOnboarding();
      }
      return true;
    }
    return true;
  }

  // Salvapantallas ambiente
  var ssOpen = false;
  var ssIdleTimer = null;
  var ssRotateTimer = null;
  var ssIndex = 0;

  function resetIdleTimer() {
    if (ssOpen) hideScreensaver();
    clearTimeout(ssIdleTimer);
    var Prof = global.MiRinconProfiles;
    var mins = Prof ? Prof.getScreensaverMin() : 5;
    if (!mins || mins <= 0) return;
    ssIdleTimer = setTimeout(function () {
      var player = $("player");
      if (player && !player.classList.contains("hidden")) return;
      showScreensaver();
    }, mins * 60000);
  }

  function showScreensaver() {
    ssOpen = true;
    show($("screensaverOverlay"));
    updateScreensaverSlide();
    clearInterval(ssRotateTimer);
    ssRotateTimer = setInterval(updateScreensaverSlide, 12000);
  }
  function hideScreensaver() {
    ssOpen = false;
    clearInterval(ssRotateTimer);
    ssRotateTimer = null;
    hide($("screensaverOverlay"));
  }
  function updateScreensaverSlide() {
    var d = new Date();
    var hh = d.getHours() < 10 ? ("0" + d.getHours()) : String(d.getHours());
    var mm = d.getMinutes() < 10 ? ("0" + d.getMinutes()) : String(d.getMinutes());
    $("ssClock").textContent = hh + ":" + mm;
    var Tmdb = global.MiRinconTmdb;
    if (heroItems.length && Tmdb) {
      var it = heroItems[ssIndex % heroItems.length];
      ssIndex++;
      $("ssTitle").textContent = it.title || "Mi Rincón";
      if (it.backdropPath) $("screensaverOverlay").style.backgroundImage = "url('" + Tmdb.backdropUrl(it.backdropPath) + "')";
    }
  }

  // Perfiles
  var profOpen = false;
  var profIdx = 0;

  function updateProfileChip() {
    var Prof = global.MiRinconProfiles;
    if (!Prof) return;
    var active = Prof.getActiveProfile();
    var dot = $("profileChipDot");
    var name = $("profileChipName");
    if (dot) { dot.textContent = active.avatar || "MR"; dot.style.background = active.color || "#e53935"; }
    if (name) name.textContent = active.name + (active.kids ? " (Infantil)" : "");
  }

  function openProfiles() {
    profOpen = true;
    profIdx = 0;
    renderProfiles();
    show($("profilesOverlay"));
  }
  function closeProfiles() {
    profOpen = false;
    hide($("profilesOverlay"));
  }
  function renderProfiles() {
    var Prof = global.MiRinconProfiles;
    var grid = $("profilesGrid");
    if (!Prof || !grid) return;
    var list = Prof.getProfiles();
    var activeId = Prof.getActiveId();
    grid.innerHTML = "";
    for (var i = 0; i < list.length; i++) {
      (function (p, idx) {
        var card = document.createElement("div");
        card.className = "profileCard focusable" + (idx === profIdx ? " focused" : "");
        var av = document.createElement("div");
        av.className = "profileAvatar";
        av.style.background = p.color || "#e53935";
        av.textContent = p.avatar || "MR";
        var nm = document.createElement("div");
        nm.className = "profileName";
        nm.textContent = p.name;
        var tg = document.createElement("div");
        tg.className = "profileTag";
        tg.textContent = (p.id === activeId ? "Activo" : "") + (p.kids ? " · Infantil" : "") + (p.pin ? " · PIN" : "");
        card.appendChild(av);
        card.appendChild(nm);
        card.appendChild(tg);
        card.addEventListener("click", function () { selectProfile(p); });
        grid.appendChild(card);
      })(list[i], i);
    }
  }
  function selectProfile(p) {
    var Prof = global.MiRinconProfiles;
    if (!Prof || !p) return;
    var current = Prof.getActiveProfile();
    if (current && current.kids && !p.kids && current.pin) {
      var entered = global.prompt ? global.prompt("Introduce el PIN de 4 dígitos para salir del perfil infantil:") : "";
      if (String(entered || "").trim() !== current.pin) {
        toast("PIN incorrecto");
        return;
      }
    }
    Prof.setActiveProfile(p.id);
    updateProfileChip();
    closeProfiles();
    toast("Perfil activo: " + p.name);
    if (bridge && bridge.reloadHome) bridge.reloadHome();
  }
  function handleProfilesKey(k) {
    if (!profOpen) return false;
    var list = global.MiRinconProfiles ? global.MiRinconProfiles.getProfiles() : [];
    if (k === 461 || k === 27 || k === 8) { closeProfiles(); return true; }
    if (k === 37 && profIdx > 0) { profIdx--; renderProfiles(); return true; }
    if (k === 39 && profIdx < list.length - 1) { profIdx++; renderProfiles(); return true; }
    if (k === 13 && list[profIdx]) { selectProfile(list[profIdx]); return true; }
    return true;
  }

  // Idioma de interfaz (etiquetas principales)
  function applyUiLanguage() {
    var lang = global.MiRinconProfiles ? global.MiRinconProfiles.getUiLang() : "es";
    var labels = lang === "en"
      ? { search: "Search", home: "Home", series: "Series", movies: "Movies", mylist: "My List", tdt: "Live TV", settings: "Settings" }
      : { search: "Buscar", home: "Inicio", series: "Series", movies: "Películas", mylist: "Mi lista", tdt: "TDT", settings: "Ajustes" };
    var tabs = document.querySelectorAll("#tabs .tab");
    for (var i = 0; i < tabs.length; i++) {
      var id = tabs[i].getAttribute("data-tab");
      if (labels[id]) tabs[i].textContent = labels[id];
    }
  }

  // ======================================================================
  //  Inicialización y enrutamiento global de teclas de overlays
  // ======================================================================
  function init(appBridge) {
    bridge = appBridge;
    if (global.MiRinconProfiles) {
      global.MiRinconProfiles.applyTheme();
      updateProfileChip();
      applyUiLanguage();
    }

    // Clicks de botones de overlays
    if ($("profileChip")) $("profileChip").addEventListener("click", openProfiles);
    if ($("closeProfilesBtn")) $("closeProfilesBtn").addEventListener("click", closeProfiles);
    if ($("addProfileBtn")) $("addProfileBtn").addEventListener("click", function () {
      var name = global.prompt ? global.prompt("Nombre del nuevo perfil:") : "Invitado";
      if (name && global.MiRinconProfiles) {
        global.MiRinconProfiles.addProfile(name, false, "");
        renderProfiles();
      }
    });
    if ($("addKidsProfileBtn")) $("addKidsProfileBtn").addEventListener("click", function () {
      var name = global.prompt ? global.prompt("Nombre del perfil infantil:") : "Peques";
      var pin = global.prompt ? global.prompt("PIN de 4 dígitos para salir del perfil infantil:") : "1234";
      if (name && global.MiRinconProfiles) {
        global.MiRinconProfiles.addProfile(name, true, pin || "1234");
        renderProfiles();
      }
    });

    if ($("heroPlay")) $("heroPlay").addEventListener("click", function () {
      if (heroItems[heroIndex] && bridge && bridge.openDetail) bridge.openDetail(heroItems[heroIndex]);
    });
    if ($("heroInfo")) $("heroInfo").addEventListener("click", function () {
      if (heroItems[heroIndex] && bridge && bridge.openDetail) bridge.openDetail(heroItems[heroIndex]);
    });
    if ($("heroList")) $("heroList").addEventListener("click", function () {
      var it = heroItems[heroIndex];
      if (!it || !global.MiRinconWatchlist) return;
      var added = global.MiRinconWatchlist.toggle(it);
      renderHeroSlide();
      toast(added ? "Añadido a Mi lista" : "Quitado de Mi lista");
    });
    if ($("heroSurprise")) $("heroSurprise").addEventListener("click", surpriseMe);

    if ($("skipIntroBtn")) $("skipIntroBtn").addEventListener("click", skipActiveSegment);
    if ($("nextEpPlay")) $("nextEpPlay").addEventListener("click", triggerNextEpisode);
    if ($("nextEpCancel")) $("nextEpCancel").addEventListener("click", hideNextEpisode);

    if ($("detailTrailer")) $("detailTrailer").addEventListener("click", function () {
      openTrailer($("detailTitle") ? $("detailTitle").textContent : "");
    });
    if ($("detailWatched")) $("detailWatched").addEventListener("click", function () {
      var item = bridge && bridge.getDetailItem ? bridge.getDetailItem() : null;
      if (!item || !global.MiRinconWatched) return;
      var next = !global.MiRinconWatched.isMovieWatched(item.id);
      global.MiRinconWatched.setMovieWatched(item.id, next, item);
      $("detailWatched").textContent = next ? "✓ Vista" : "Marcar vista";
      toast(next ? "Marcada como vista" : "Marcada como no vista");
    });
    if ($("detailRate")) $("detailRate").addEventListener("click", function () {
      var item = bridge && bridge.getDetailItem ? bridge.getDetailItem() : null;
      if (!item || !global.MiRinconWatchlist) return;
      var cur = global.MiRinconWatchlist.getRating(item.mediaType, item.id) || 0;
      var next = cur >= 10 ? 0 : (cur + 1);
      global.MiRinconWatchlist.setRating(item.mediaType, item.id, next);
      $("detailRate").textContent = next ? ("Nota: ★ " + next + "/10") : "Valorar";
      toast(next ? ("Valoración guardada: " + next + "/10") : "Valoración borrada");
    });
    if ($("detailRandomEp")) $("detailRandomEp").addEventListener("click", function () {
      if (bridge && bridge.playRandomEpisode) bridge.playRandomEpisode();
    });
    if ($("seasonWatchedBtn")) $("seasonWatchedBtn").addEventListener("click", function () {
      if (bridge && bridge.toggleSeasonWatched) bridge.toggleSeasonWatched();
    });

    // Clicks en filtros Mi lista
    var mlChips = document.querySelectorAll("#myListFilters .mlChip");
    for (var i = 0; i < mlChips.length; i++) {
      (function (idx) {
        mlChips[idx].addEventListener("click", function () {
          mlFocusArea = "filters";
          mlFilterIdx = idx;
          handleMyListOk();
        });
      })(i);
    }

    // Onboarding clicks
    if ($("obAction")) $("obAction").addEventListener("click", function () { obBtnIdx = 0; handleOnboardingKey(13); });
    if ($("obNext")) $("obNext").addEventListener("click", function () { obBtnIdx = 1; handleOnboardingKey(13); });
    if ($("obSkip")) $("obSkip").addEventListener("click", function () { obBtnIdx = 2; handleOnboardingKey(13); });

    // Pestañas del menú del reproductor con ratón
    var pmTabs = document.querySelectorAll("#playerMenu .pmTab");
    for (var p = 0; p < pmTabs.length; p++) {
      (function (tabEl) {
        tabEl.addEventListener("click", function () {
          pmTab = tabEl.getAttribute("data-pm-tab") || "audio";
          pmIndex = 0;
          renderPlayerMenu();
        });
      })(pmTabs[p]);
    }

    // Actividad para salvapantallas
    document.addEventListener("mousemove", resetIdleTimer);
    resetIdleTimer();
  }

  // Intercepta teclas antes que app.js cuando hay un overlay activo
  function handleOverlayKey(e) {
    var k = e.keyCode;
    resetIdleTimer();
    if (introRunning) {
      e.preventDefault();
      var ov = $("introOverlay");
      introRunning = false;
      if (ov) { ov.classList.add("fadeOut"); setTimeout(function () { hide(ov); }, 300); }
      return true;
    }
    if (ssOpen) { e.preventDefault(); hideScreensaver(); return true; }
    if (ctxOpen) { e.preventDefault(); return handleContextKey(k); }
    if (obOpen) { e.preventDefault(); return handleOnboardingKey(k); }
    if (profOpen) { e.preventDefault(); return handleProfilesKey(k); }
    if (isVisible($("trailerOverlay"))) {
      if (k === 461 || k === 27 || k === 8) { e.preventDefault(); closeTrailer(); return true; }
      return true;
    }
    if (personOpen) { e.preventDefault(); return handlePersonKey(k); }
    if (catOpen) { e.preventDefault(); return handleCategoryKey(k); }
    if (pmOpen) { e.preventDefault(); return handlePlayerMenuKey(k); }
    if (nextEpVisible && (k === 37 || k === 39 || k === 13 || k === 461 || k === 27 || k === 8)) {
      e.preventDefault();
      return handleNextEpKey(k);
    }
    if (activeSkipSegment && k === 13) {
      e.preventDefault();
      return skipActiveSegment();
    }
    return false;
  }

  global.MiRinconParity = {
    init: init,
    handleOverlayKey: handleOverlayKey,
    openPlayerMenu: openPlayerMenu,
    closePlayerMenu: closePlayerMenu,
    isPlayerMenuOpen: function () { return pmOpen; },
    onStreamStart: onStreamStart,
    onStreamTimeUpdate: onStreamTimeUpdate,
    resetPlaybackExtras: resetPlaybackExtras,
    renderMyList: renderMyList,
    handleMyListDir: handleMyListDir,
    handleMyListOk: handleMyListOk,
    enrichDetail: enrichDetail,
    openTrailer: openTrailer,
    openPersonScreen: openPersonScreen,
    setHeroItems: setHeroItems,
    surpriseMe: surpriseMe,
    openCategory: openCategory,
    openContextMenu: openContextMenu,
    playDogIntro: playDogIntro,
    openOnboarding: openOnboarding,
    showScreensaver: showScreensaver,
    openProfiles: openProfiles,
    applyUiLanguage: applyUiLanguage,
    updateProfileChip: updateProfileChip
  };
})(window);
