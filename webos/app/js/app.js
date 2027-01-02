/* Mi Rincón webOS 1.6.0 — Pestañas Buscar | Inicio | Series | Películas | TDT | Ajustes,
   catálogo TMDB con ficha de detalle, TDT curada, Ajustes completos, lista de
   fuentes de Torrentio, resolución con Real-Debrid/AllDebrid y reproductor HTML5.
   JavaScript ES5/ES6 básico para Chromium 68+ (sin optional chaining, ?? ni replaceAll). */
(function () {
  "use strict";

  // ---------- Referencias del DOM ----------
  var appEl = document.getElementById("app");
  var subTitle = document.getElementById("subTitle");
  var tabsEl = document.getElementById("tabs");
  var catalogView = document.getElementById("catalogView");
  var catalogStatus = document.getElementById("catalogStatus");
  var catalogStatusText = document.getElementById("catalogStatusText");
  var catalogStatusBtn = document.getElementById("catalogStatusBtn");
  var catalogRowsEl = document.getElementById("catalogRows");
  var myListView = document.getElementById("myListView");
  var tdtView = document.getElementById("tdtView");
  var Parity = window.MiRinconParity;
  var rowsEl = document.getElementById("rows");
  var settingsView = document.getElementById("settingsView");
  var settingsListEl = document.getElementById("settingsList");
  var settingsMsg = document.getElementById("settingsMsg");
  var tmdbDialogEl = document.getElementById("tmdbDialog");
  var tmdbInput = document.getElementById("tmdbInput");
  var tmdbDialogTitle = document.getElementById("tmdbDialogTitle");
  var tmdbDialogDesc = document.getElementById("tmdbDialogDesc");
  var searchInput = document.getElementById("searchInput");
  var tmdbMsg = document.getElementById("tmdbMsg");
  var tmdbSave = document.getElementById("tmdbSave");
  var tmdbSaveAnyway = document.getElementById("tmdbSaveAnyway");
  var tmdbCancel = document.getElementById("tmdbCancel");
  var rdCodeEl = document.getElementById("rdCode");
  var rdUserCodeEl = document.getElementById("rdUserCode");
  var rdCodeStatus = document.getElementById("rdCodeStatus");
  var rdCodeCancel = document.getElementById("rdCodeCancel");
  var traktCodeEl = document.getElementById("traktCode");
  var traktUserCodeEl = document.getElementById("traktUserCode");
  var traktCodeStatus = document.getElementById("traktCodeStatus");
  var traktCodeCancel = document.getElementById("traktCodeCancel");
  var adCodeEl = document.getElementById("adCode");
  var adUserCodeEl = document.getElementById("adUserCode");
  var adCodeStatus = document.getElementById("adCodeStatus");
  var adCodeCancel = document.getElementById("adCodeCancel");

  var detailEl = document.getElementById("detail");
  var detailBg = document.getElementById("detailBg");
  var detailScroll = document.getElementById("detailScroll");
  var detailPoster = document.getElementById("detailPoster");
  var detailPosterFallback = document.getElementById("detailPosterFallback");
  var detailTitle = document.getElementById("detailTitle");
  var detailMeta = document.getElementById("detailMeta");
  var detailGenres = document.getElementById("detailGenres");
  var detailOverview = document.getElementById("detailOverview");
  var detailProviders = document.getElementById("detailProviders");
  var detailSources = document.getElementById("detailSources");
  var detailPlay = document.getElementById("detailPlay");
  var detailList = document.getElementById("detailList");
  var detailMsg = document.getElementById("detailMsg");
  var seasonBox = document.getElementById("seasonBox");
  var seasonSelector = document.getElementById("seasonSelector");
  var episodesWrap = document.getElementById("episodesWrap");
  var episodesTitle = document.getElementById("episodesTitle");
  var episodesStatus = document.getElementById("episodesStatus");
  var episodesEl = document.getElementById("episodes");
  var detailLoading = document.getElementById("detailLoading");
  var detailError = document.getElementById("detailError");
  var detailErrorText = document.getElementById("detailErrorText");

  var sourcesEl = document.getElementById("sources");
  var sourcesTitle = document.getElementById("sourcesTitle");
  var sourcesSub = document.getElementById("sourcesSub");
  var sourcesFilter = document.getElementById("sourcesFilter");
  var sourcesMessage = document.getElementById("sourcesMessage");
  var sourcesStatus = document.getElementById("sourcesStatus");
  var sourcesList = document.getElementById("sourcesList");

  var playerEl = document.getElementById("player");
  var video = document.getElementById("video");
  var frame = document.getElementById("frame");
  var frameWarn = document.getElementById("frameWarn");
  var osd = document.getElementById("osd");
  var streamInfo = document.getElementById("streamInfo");
  var streamName = document.getElementById("streamName");
  var streamTime = document.getElementById("streamTime");
  var streamHint = document.getElementById("streamHint");
  var streamProgress = document.getElementById("streamProgress");
  var loadingEl = document.getElementById("loading");
  var loadingText = document.getElementById("loadingText");
  var errorEl = document.getElementById("error");
  var errorTitle = document.getElementById("errorTitle");
  var errorText = document.getElementById("errorText");
  var errorHint = document.getElementById("errorHint");
  var exitEl = document.getElementById("exit");
  var exitNo = document.getElementById("exitNo");
  var exitYes = document.getElementById("exitYes");

  var TDT = window.MiRinconTdt;
  var Official = window.MiRinconOfficial;
  var Tmdb = window.MiRinconTmdb;
  var Rd = window.MiRinconRd;
  var Ad = window.MiRinconAllDebrid;
  var Sources = window.MiRinconSources;
  var Debrid = window.MiRinconDebrid;
  var Trakt = window.MiRinconTrakt;

  var KEY_JSON = "mirincon_tdt_json";
  var KEY_SHOW_ALL = "mirincon_tdt_show_all";
  var KEY_SOURCE_LANG = "mirincon_source_lang";
  var KEY_MAX_QUALITY = "mirincon_max_quality";
  var KEY_DEBRID_PRIMARY = "mirincon_debrid_primary";
  var TDT_JSON_URLS = [
    "https://www.tdtchannels.com/lists/tv.json",
    "https://tdtchannels.com/lists/tv.json"
  ];
  var LOAD_TIMEOUT_MS = 20000;
  var NO_KEY_TEXT = "Para ver el catálogo de películas y series necesitas añadir tu clave gratuita de TMDB en Ajustes. Mientras tanto puedes ver la TDT.";
  var INVALID_KEY_TEXT = "La clave de TMDB no es válida. Revísala en Ajustes.";
  var RD_NO_SERVICE_TEXT = "Real-Debrid necesita el servicio interno de la app, disponible en la tele LG.";
  var AD_NO_SERVICE_TEXT = "AllDebrid necesita el servicio interno de la app, disponible en la tele LG.";
  var DEBRID_POLL_MAX_FAILURES = 3;
  var DEBRID_CONNECT_TIMEOUT_MS = 30000;
  var NO_DEBRID_TEXT = "Para reproducir películas y series conecta Real-Debrid, AllDebrid o TorBox en Ajustes.";
  var NO_IMDB_TEXT = "No hay identificador para buscar fuentes.";
  var SEARCHING_SOURCES_TEXT = "Buscando fuentes…";
  var NO_SOURCES_TEXT = "No se han encontrado fuentes.";
  var SOURCES_NETWORK_ERROR_TEXT = "No se pudieron cargar las fuentes. Comprueba tu conexión y pulsa OK para reintentar.";
  var NO_SPANISH_SOURCES_TEXT = "No hay fuentes en castellano. Puedes cambiar «Idioma al buscar fuentes» en Ajustes.";
  var RESOLVE_FAILED_TEXT = "No se pudo preparar esta fuente. Prueba con otra.";
  var PREPARING_PLAYBACK_TEXT = "Preparando reproducción…";
  // Se muestra en Ajustes. Debe coincidir con appinfo.json (empaquetar.ps1 lo comprueba).
  var APP_VERSION = "1.7.0";
  var STREAM_ERROR_TEXT = "Este archivo no se puede reproducir en esta tele. Prueba otra fuente.";
  var STREAM_INFO_HIDE_MS = 4000;
  var STREAM_LOAD_TIMEOUT_MS = 30000;
  // Si la tele no puede abrir una fuente se prueban otras, hasta este total; en ellas se espera menos al debrid.
  var MAX_SOURCE_ATTEMPTS = 4;
  var NEXT_SOURCE_WAIT_MS = 10000;
  var SOURCE_FETCH_TIMEOUT_MS = 20000;
  // Al retomar un vídeo, durante este tiempo Arriba lo empieza desde el principio.
  var RESUME_HINT_MS = 12000;
  var TRAKT_ROW_MAX = 20;
  var TRAKT_RELOAD_MS = 5 * 60 * 1000;
  var TDT_ERROR_TITLE = "No se puede reproducir este canal";
  var TDT_ERROR_HINT = "Pulsa OK o Atrás para volver a la TDT";
  var STREAM_ERROR_TITLE = "No se puede reproducir este archivo";
  var STREAM_ERROR_HINT = "Pulsa OK o Atrás para volver a la lista de fuentes";
  var MAX_QUALITY_VALUES = ["auto", "1080p", "4k"];
  var SOURCE_LANG_VALUES = ["quality", "spanish", "spanish_only"];
  var SOURCE_LANG_LABELS = {
    quality: "Calidad, luego castellano",
    spanish: "Castellano, luego calidad",
    spanish_only: "Solo castellano"
  };
  var SOURCE_LANG_DEFAULT = "spanish";

  // ---------- Pestañas y estado general ----------
  var tabOrder = ["search", "home", "series", "movies", "mylist", "tdt", "settings"];
  var tabMap = {};
  var tabLabels = {
    search: "Buscar películas y series",
    home: "Catálogo de cine y series · TDT",
    series: "Series",
    movies: "Películas",
    mylist: "Mi lista",
    tdt: "Televisión en directo · TDT",
    settings: "Opciones de Mi Rincón"
  };
  var tabNodes = tabsEl.querySelectorAll(".tab");
  for (var ti = 0; ti < tabNodes.length; ti++) {
    var tabId = tabNodes[ti].getAttribute("data-tab");
    if (tabId) tabMap[tabId] = tabNodes[ti];
  }

  var screen = "main";     // main | detail | player | exit
  var activeTab = "home";
  var mainFocus = "tab";   // tab | content | input (cuadro del buscador)

  // ---------- TDT (fase 1) ----------
  var allRows = [];        // filas completas analizadas de tdt_tv.json
  var tdtRows = [];        // filas visibles con su DOM [{ id, title, channels, cards, strip, el, pos }]
  var tdtCur = { r: 0, c: 0 };
  var stateShowAll = false;
  var settingEls = [];
  var settingsIndex = 0;
  var settingsOptions = [];
  var settingsFocusId = null;
  var settingsMsgTimer = null;

  // ---------- Ajustes: clave TMDB, Real-Debrid, AllDebrid e idioma de fuentes ----------
  var sourceLang = SOURCE_LANG_DEFAULT;
  var maxQuality = "auto";
  var tvInfo = { model: "", uhd: null }; // uhd: true, false o null si la tele no lo dice
  var tmdbBusy = false;
  var tmdbCheckToken = 0;
  var tmdbFocus = "input";
  // El mismo cuadro sirve para la clave de TMDB y, en dos pasos, para la de Trakt: tmdb | traktId | traktSecret
  var keyDialogMode = "tmdb";
  var traktNewId = "";
  var rdFlow = null;
  var adFlow = null;
  var traktFlow = null;

  // ---------- Catálogo TMDB ----------
  var catalogCache = { home: null, series: null, movies: null, search: null };
  var catalogLoadSeq = { home: 0, series: 0, movies: 0, search: 0 };
  var searchTimer = null;
  var catalogPos = {
    search: { r: 0, c: 0 },
    home: { r: 0, c: 0 },
    series: { r: 0, c: 0 },
    movies: { r: 0, c: 0 }
  };
  var catalogRows = [];     // filas renderizadas actualmente
  var catalogUiMode = "none"; // none | loading | notice | error | rows
  var catalogStatusAction = null;

  // ---------- Trakt ----------
  var traktRows = [];           // «Continuar viendo» y «Mi lista de Trakt», delante de las filas de Inicio
  var traktSeq = 0;
  var traktLoadedAt = 0;
  var traktDirty = false;       // se ha visto algo o ha cambiado la lista desde la última carga
  var traktResume = {};         // clave del título -> porcentaje visto
  var traktListed = null;       // clave de la lista -> true; null hasta que se carga
  var traktListBusy = false;
  var traktWatching = null;     // lo que se está viendo: { ref, playing, seen (ha llegado a verse) }
  var homeShownRows = null;     // filas de Inicio tal como se pintaron, para conservar el foco
  var traktShownRows = null;    // las filas de Trakt que hay pintadas
  var resumeHintUntil = 0;

  // ---------- Ficha de detalle ----------
  var detailItem = null;
  var detailData = null;
  var detailProviderNames = [];
  var detailToken = 0;
  var detailSeasonSeq = 0;
  var detailSeason = 1;
  var detailSeasons = 1;
  var detailEpisodes = [];
  var detailEpisodeEls = [];
  var detailEpisodeIndex = 0;
  var detailFocus = "sources"; // sources | play | list | season | episode
  var detailOrigin = { tab: "home", r: 0, c: 0 };
  var detailMsgTimer = null;
  var detailResumeUsed = false; // ya se ha colocado en el episodio a medias

  // ---------- Lista de fuentes (fase 4) ----------
  var sourcesContext = null;
  var sourcesRaw = [];
  var sourcesVisible = [];
  var sourcesRowEls = [];
  var sourcesMode = "idle"; // idle | loading | error | notice | empty | list
  var sourcesFocus = "filter"; // filter | row
  var sourcesIndex = 0;
  var sourcesToken = 0;
  var sourcesCurrentIndex = 0;
  var sourcesCurrentSource = null;
  var sourcesTried = [];
  var sourcesReturnFocus = "sources";
  var sourcesReturnEpisodeIndex = 0;

  // ---------- Reproductor ----------
  var exitFocus = exitNo;
  var hls = null;
  var playToken = 0;
  var playerMode = "tdt"; // tdt | stream
  var watchdog = null;
  var osdTimer = null;
  var streamInfoTimer = null;
  var warnTimer = null;
  var frameLoadTimer = null;

  function show(el) { if (el) el.classList.remove("hidden"); }
  function hide(el) { if (el) el.classList.add("hidden"); }

  function safeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeSet(key, val) {
    try { window.localStorage.setItem(key, val); return true; } catch (e) { return false; }
  }
  function getTmdbKey() {
    var k = safeGet(Tmdb.KEY_STORAGE);
    if (!k) return null;
    k = String(k).trim();
    return k ? k : null;
  }

  function clearFocus() {
    var f = document.querySelectorAll(".focused");
    for (var i = 0; i < f.length; i++) f[i].classList.remove("focused");
  }

  // ======================================================================
  //  TDT (fase 1)
  // ======================================================================

  function tryApplyRows(text) {
    if (!text || typeof text !== "string") return false;
    var parsed = null;
    try {
      parsed = TDT.parseRows(text);
    } catch (e) {
      parsed = null;
    }
    if (!parsed || !parsed.length) return false;
    allRows = parsed;
    buildTdt();
    return true;
  }

  function xhrGetText(url, timeoutMs, onSuccess, onError) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", url, true);
      xhr.timeout = timeoutMs || 15000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var status = xhr.status;
        var text = xhr.responseText;
        if (((status >= 200 && status < 300) || (status === 0 && text && text.length)) && text) {
          onSuccess(text);
        } else {
          onError();
        }
      };
      xhr.onerror = function () { onError(); };
      xhr.ontimeout = function () { onError(); };
      xhr.send();
    } catch (e) {
      onError();
    }
  }

  function fetchRemoteTdt() {
    function tryUrl(i) {
      if (i >= TDT_JSON_URLS.length) return;
      xhrGetText(TDT_JSON_URLS[i], 15000, function (text) {
        if (text.indexOf("\"countries\"") === -1) {
          tryUrl(i + 1);
          return;
        }
        var parsed = null;
        try { parsed = TDT.parseRows(text); } catch (e) { parsed = null; }
        if (!parsed || !parsed.length) {
          tryUrl(i + 1);
          return;
        }
        allRows = parsed;
        safeSet(KEY_JSON, text);
        buildTdt();
      }, function () {
        tryUrl(i + 1);
      });
    }
    tryUrl(0);
  }

  function getDisplayRows() {
    if (stateShowAll) return allRows;
    return TDT.curated(allRows);
  }

  function addInitials(pic, name) {
    var s = document.createElement("span");
    s.className = "ini";
    s.textContent = String(name || "").replace(/[^A-Za-zÁÉÍÓÚÑ0-9 ]/g, "").split(/\s+/).map(function (w) { return w.charAt(0); }).join("").slice(0, 3).toUpperCase();
    pic.appendChild(s);
  }

  function buildTdt() {
    var prevId = null;
    if (tdtRows.length && tdtRows[tdtCur.r] && tdtRows[tdtCur.r].channels[tdtCur.c]) {
      prevId = tdtRows[tdtCur.r].channels[tdtCur.c].id;
    }
    var prevR = tdtCur.r;
    var prevC = tdtCur.c;

    rowsEl.innerHTML = "";
    tdtRows = [];
    var data = getDisplayRows();
    for (var i = 0; i < data.length; i++) {
      var rowEl = document.createElement("section");
      rowEl.className = "row";
      var h = document.createElement("h2");
      h.textContent = data[i].title;
      var strip = document.createElement("div");
      strip.className = "strip";
      rowEl.appendChild(h);
      rowEl.appendChild(strip);
      var cards = [];
      for (var j = 0; j < data[i].channels.length; j++) {
        var ch = data[i].channels[j];
        var card = document.createElement("div");
        card.className = "card focusable";
        card.setAttribute("tabindex", "-1");
        card.setAttribute("data-r", String(i));
        card.setAttribute("data-c", String(j));
        if (ch.badge) {
          var badge = document.createElement("div");
          badge.className = "badge";
          badge.textContent = ch.badge;
          card.appendChild(badge);
        }
        var pic = document.createElement("div");
        pic.className = "pic";
        if (ch.logo) {
          var img = document.createElement("img");
          img.alt = "";
          img.onerror = (function (p, name) { return function () { p.innerHTML = ""; addInitials(p, name); }; })(pic, ch.name);
          img.src = ch.logo;
          pic.appendChild(img);
        } else {
          addInitials(pic, ch.name);
        }
        var nm = document.createElement("div");
        nm.className = "name";
        nm.textContent = ch.name;
        card.appendChild(pic);
        card.appendChild(nm);
        strip.appendChild(card);
        cards.push(card);
      }
      rowsEl.appendChild(rowEl);
      tdtRows.push({ id: data[i].id || ("row" + i), title: data[i].title, channels: data[i].channels, cards: cards, strip: strip, el: rowEl, pos: 0 });
    }

    if (tdtRows.length) {
      var newR = prevR;
      var newC = prevC;
      var found = false;
      if (prevId) {
        for (var r = 0; r < tdtRows.length && !found; r++) {
          for (var c = 0; c < tdtRows[r].channels.length; c++) {
            if (tdtRows[r].channels[c].id === prevId) {
              newR = r;
              newC = c;
              found = true;
              break;
            }
          }
        }
      }
      if (newR < 0) newR = 0;
      if (newR >= tdtRows.length) newR = tdtRows.length - 1;
      if (newC < 0) newC = 0;
      if (newC >= tdtRows[newR].cards.length) newC = tdtRows[newR].cards.length - 1;
      tdtCur.r = newR;
      tdtCur.c = newC;
    } else {
      tdtCur.r = 0;
      tdtCur.c = 0;
    }

    if (screen === "main" && activeTab === "tdt" && mainFocus === "content") {
      if (tdtRows.length) focusTdtCard(tdtCur.r, tdtCur.c);
      else focusTab("tdt");
    }
  }

  function focusTdtCard(r, c) {
    if (!tdtRows.length) {
      focusTab("tdt");
      return;
    }
    if (r < 0) r = 0;
    if (r >= tdtRows.length) r = tdtRows.length - 1;
    if (c < 0) c = 0;
    if (c >= tdtRows[r].cards.length) c = tdtRows[r].cards.length - 1;
    tdtCur.r = r;
    tdtCur.c = c;
    mainFocus = "content";
    clearFocus();
    var card = tdtRows[r].cards[c];
    card.classList.add("focused");
    try { card.focus(); } catch (e) {}
    scrollRowIntoView(tdtRows[r]);
    scrollTdtCardIntoView(tdtRows[r], c);
  }

  function scrollTdtCardIntoView(row, c) {
    var card = row.cards[c];
    var left = card.offsetLeft - 80;
    var right = card.offsetLeft + card.offsetWidth + 80;
    var view = row.strip.clientWidth;
    var pos = row.pos;
    if (left < pos) pos = left;
    else if (right > pos + view) pos = right - view;
    if (c === 0) pos = 0;
    row.pos = Math.max(0, pos);
    row.strip.scrollLeft = row.pos;
  }

  function scrollRowIntoView(row) {
    var rowEl = row.el;
    var top = rowEl.offsetTop;
    var bottom = top + rowEl.offsetHeight;
    var view = rowsEl.clientHeight;
    var st = rowsEl.scrollTop;
    var index = tdtRows.indexOf(row);
    if (index === 0) st = 0;
    else if (top < st) st = top;
    else if (bottom > st + view) st = bottom - view;
    if (index === tdtRows.length - 1) st = Math.max(0, rowsEl.scrollHeight - view);
    rowsEl.scrollTop = st;
  }

  // ======================================================================
  //  Pestañas y navegación principal
  // ======================================================================

  function updateTabHighlight() {
    for (var i = 0; i < tabOrder.length; i++) {
      var id = tabOrder[i];
      var el = tabMap[id];
      if (!el) continue;
      if (id === activeTab) {
        el.classList.add("active");
        el.setAttribute("aria-selected", "true");
      } else {
        el.classList.remove("active");
        el.setAttribute("aria-selected", "false");
      }
    }
  }

  function focusTab(tab) {
    if (!tabMap[tab]) return;
    mainFocus = "tab";
    clearFocus();
    var el = tabMap[tab];
    el.classList.add("focused");
    try { el.focus(); } catch (e) {}
  }

  function isCatalogTab(tab) {
    return tab === "home" || tab === "series" || tab === "movies" || tab === "search";
  }

  /** De la pestaña al contenido. En Buscar se entra siempre por el cuadro de texto. */
  function enterContent() {
    if (activeTab === "search" && getTmdbKey()) {
      focusSearchInput();
      return;
    }
    if (!canFocusContent()) return;
    mainFocus = "content";
    focusMainContent();
  }

  function canFocusContent() {
    if (activeTab === "tdt") return tdtRows.length > 0;
    if (activeTab === "settings") return settingEls.length > 0;
    if (catalogUiMode === "rows") return catalogRows.length > 0;
    if (catalogUiMode === "notice" || catalogUiMode === "error") {
      return !catalogStatusBtn.classList.contains("hidden");
    }
    return false;
  }

  function focusMainContent() {
    if (screen !== "main") return;
    if (activeTab === "tdt") {
      if (tdtRows.length) focusTdtCard(tdtCur.r, tdtCur.c);
      return;
    }
    if (activeTab === "settings") {
      if (settingEls.length) focusSetting(settingsIndex);
      return;
    }
    if (catalogUiMode === "rows" && catalogRows.length) {
      var p = catalogPos[activeTab] || { r: 0, c: 0 };
      focusCatalogCard(p.r, p.c);
    } else if ((catalogUiMode === "notice" || catalogUiMode === "error") && !catalogStatusBtn.classList.contains("hidden")) {
      focusStatusBtn();
    }
  }

  function switchTab(tab, opts) {
    if (!tabMap[tab]) return;
    opts = opts || {};
    if (screen === "main" && tab !== "settings") {
      if (rdFlow) finishRdFlow();
      if (adFlow) finishAdFlow();
      if (traktFlow) finishTraktFlow();
    }
    activeTab = tab;
    mainFocus = opts.focusContent ? "content" : "tab";
    updateTabHighlight();
    subTitle.textContent = tabLabels[tab] || "";
    hide(catalogView);
    if (myListView) hide(myListView);
    hide(tdtView);
    hide(settingsView);
    if (tab !== "home") { var hc = document.getElementById("heroCarousel"); if (hc) hide(hc); }
    if (tab === "search") catalogView.classList.add("searching");
    else catalogView.classList.remove("searching");
    if (tab === "mylist") {
      if (myListView) show(myListView);
      if (Parity) Parity.renderMyList();
    } else if (tab === "tdt") {
      show(tdtView);
      if (!tdtRows.length) buildTdt();
    } else if (tab === "settings") {
      show(settingsView);
      renderSettings();
      updateSettingValues();
    } else {
      show(catalogView);
    }
    if (isCatalogTab(tab)) {
      activateCatalogTab(tab);
    }
    if (mainFocus === "tab") focusTab(tab);
    else focusMainContent();
  }

  function moveMainDir(dir) {
    if (mainFocus === "tab") {
      if (dir === "left" || dir === "right") {
        var idx = tabOrder.indexOf(activeTab);
        var next = dir === "left" ? idx - 1 : idx + 1;
        if (next >= 0 && next < tabOrder.length) {
          switchTab(tabOrder[next], { focusContent: false });
        }
      } else if (dir === "down") {
        enterContent();
      }
      return;
    }
    if (activeTab === "mylist") {
      if (Parity && !Parity.handleMyListDir(dir)) focusTab("mylist");
    } else if (activeTab === "tdt") moveTdt(dir);
    else if (activeTab === "settings") moveSettings(dir);
    else moveCatalog(dir);
  }

  function moveTdt(dir) {
    if (!tdtRows.length) {
      if (dir === "up") focusTab("tdt");
      return;
    }
    var r = tdtCur.r;
    var c = tdtCur.c;
    if (dir === "up" && r === 0) {
      focusTab("tdt");
      return;
    }
    if (dir === "left" && c > 0) c--;
    else if (dir === "right" && c < tdtRows[r].cards.length - 1) c++;
    else if (dir === "up" && r > 0) { r--; c = Math.min(c, tdtRows[r].cards.length - 1); }
    else if (dir === "down" && r < tdtRows.length - 1) { r++; c = Math.min(c, tdtRows[r].cards.length - 1); }
    focusTdtCard(r, c);
  }

  // ======================================================================
  //  Catálogo TMDB
  // ======================================================================

  function goToTdt() {
    switchTab("tdt", { focusContent: true });
  }

  function focusStatusBtn() {
    mainFocus = "content";
    clearFocus();
    catalogStatusBtn.classList.add("focused");
    try { catalogStatusBtn.focus(); } catch (e) {}
  }

  function showCatalogStatus(mode, text, btnLabel, action) {
    catalogUiMode = mode;
    catalogStatusAction = action || null;
    hide(catalogRowsEl);
    show(catalogStatus);
    catalogStatusText.textContent = text;
    if (btnLabel) {
      catalogStatusBtn.textContent = btnLabel;
      show(catalogStatusBtn);
    } else {
      hide(catalogStatusBtn);
    }
    if (screen === "main" && activeTab !== "tdt" && activeTab !== "settings" && mainFocus === "content") {
      if (btnLabel) focusStatusBtn();
      else clearFocus();
    }
  }

  function invalidateCatalog() {
    catalogCache = { home: null, series: null, movies: null, search: null };
    catalogLoadSeq.home++;
    catalogLoadSeq.series++;
    catalogLoadSeq.movies++;
    catalogLoadSeq.search++;
    catalogUiMode = "none";
    catalogStatusAction = null;
    catalogRows = [];
    catalogRowsEl.innerHTML = "";
    hide(catalogStatus);
    hide(catalogRowsEl);
  }

  function reloadCatalogAfterKeyChange() {
    invalidateCatalog();
    if (isCatalogTab(activeTab)) {
      activateCatalogTab(activeTab);
    } else {
      // Precarga Inicio mientras el usuario sigue en Ajustes.
      loadCatalog("home");
    }
  }

  function activateCatalogTab(tab) {
    var key = getTmdbKey();
    if (!key) {
      showCatalogStatus("notice", NO_KEY_TEXT, "Ir a la TDT", goToTdt);
      return;
    }
    var cached = catalogCache[tab];
    if (cached && cached.key === key) {
      showCatalogRows(cached.rows, tab);
      if (tab === "home") refreshTrakt();
      return;
    }
    if (tab === "search") {
      runSearch(false);
      return;
    }
    loadCatalog(tab);
  }

  // ---------- Buscador ----------

  function searchQuery() {
    return String(searchInput.value || "").replace(/\s+/g, " ").replace(/^ | $/g, "");
  }

  function focusSearchInput() {
    mainFocus = "input";
    clearFocus();
    searchInput.classList.add("focused");
    try { searchInput.focus(); } catch (e) {}
  }

  /** Busca lo escrito. Con focusResults (OK en el teclado) el foco pasa al primer resultado. */
  function runSearch(focusResults) {
    clearTimeout(searchTimer);
    var key = getTmdbKey();
    if (!key) {
      showCatalogStatus("notice", NO_KEY_TEXT, "Ir a la TDT", goToTdt);
      return;
    }
    var query = searchQuery();
    var seq = ++catalogLoadSeq.search;
    if (query.length < 2) {
      catalogCache.search = null;
      if (Tmdb && Tmdb.fetchTrendingToday) {
        showCatalogStatus("loading", "Cargando lo más visto hoy…", null, null);
        Tmdb.fetchTrendingToday(key, { timeoutMs: 12000 }).then(function (rows) {
          if (seq !== catalogLoadSeq.search || activeTab !== "search") return;
          if (rows && rows.length) showCatalogRows(rows, "search");
          else showCatalogStatus("info", "Escribe al menos dos letras del título.", null, null);
        }, function () {
          if (seq !== catalogLoadSeq.search || activeTab !== "search") return;
          showCatalogStatus("info", "Escribe al menos dos letras del título.", null, null);
        });
      } else {
        showCatalogStatus("info", "Escribe al menos dos letras del título.", null, null);
      }
      return;
    }
    var cached = catalogCache.search;
    if (cached && cached.key === key && cached.query === query) {
      showCatalogRows(cached.rows, "search");
      if (focusResults) focusCatalogCard(0, 0);
      return;
    }
    catalogCache.search = null;
    showCatalogStatus("loading", "Buscando…", null, null);
    Tmdb.buildSearchRows(key, query, { timeoutMs: 15000 }).then(function (rows) {
      if (seq !== catalogLoadSeq.search) return;
      catalogPos.search = { r: 0, c: 0 };
      if (rows.length) catalogCache.search = { key: key, query: query, rows: rows };
      if (activeTab !== "search") return;
      if (!rows.length) {
        showCatalogStatus("info", "No hay resultados para «" + query + "».", null, null);
        return;
      }
      showCatalogRows(rows, "search");
      if (focusResults && screen === "main" && mainFocus === "input") focusCatalogCard(0, 0);
    }, function (err) {
      if (seq !== catalogLoadSeq.search || activeTab !== "search") return;
      showCatalogStatus("error", err && err.status === 401 ? INVALID_KEY_TEXT : "No se pudo buscar. Comprueba tu conexión a internet.",
        "Reintentar", function () { runSearch(false); });
    });
  }

  /** Teclas con el cuadro del buscador enfocado. Devuelve true si la tecla ya está atendida. */
  function searchInputKey(k) {
    if (k === 461 || k === 27) {
      switchTab("home", { focusContent: true });
    } else if (k === 13) {
      runSearch(true);
    } else if (k === 38) {
      focusTab("search");
    } else if (k === 40) {
      if (canFocusContent()) {
        mainFocus = "content";
        focusMainContent();
      }
    } else {
      return false;
    }
    return true;
  }

  function loadCatalog(tab) {
    var seq = ++catalogLoadSeq[tab];
    var key = getTmdbKey();
    if (!key) {
      showCatalogStatus("notice", NO_KEY_TEXT, "Ir a la TDT", goToTdt);
      return;
    }
    if (tab === "home") loadTrakt();
    showCatalogStatus("loading", "Cargando…", null, null);
    var builder = Tmdb.buildHomeRows;
    if (tab === "movies") builder = Tmdb.buildMoviesRows;
    else if (tab === "series") builder = Tmdb.buildSeriesRows;
    var promise;
    try {
      promise = builder(key, { timeoutMs: 18000 });
    } catch (e) {
      promise = Promise.reject(e);
    }
    promise.then(function (rowsData) {
      if (seq !== catalogLoadSeq[tab]) return;
      catalogCache[tab] = { key: key, rows: rowsData || [] };
      if (activeTab === tab) showCatalogRows(catalogCache[tab].rows, tab);
    }, function (err) {
      if (seq !== catalogLoadSeq[tab]) return;
      if (activeTab !== tab) return;
      if (err && err.status === 401) {
        showCatalogStatus("error", INVALID_KEY_TEXT, "Reintentar", function () { loadCatalog(tab); });
      } else {
        showCatalogStatus("error", "No se pudo cargar el catálogo. Comprueba tu conexión a internet y pulsa OK para reintentar.", "Reintentar", function () { loadCatalog(tab); });
      }
    });
  }

  function showCatalogRows(rowsData, tab) {
    if (!rowsData || !rowsData.length) {
      showCatalogStatus("error", "No hay contenido disponible ahora mismo. Pulsa OK para reintentar.", "Reintentar", function () { loadCatalog(tab); });
      return;
    }
    if (tab === "home") {
      var extraHomeRows = [];
      var hasTraktCw = false;
      for (var ti = 0; ti < traktRows.length; ti++) {
        if (traktRows[ti].id === "trakt_continue") hasTraktCw = true;
      }
      if (!hasTraktCw && window.MiRinconWatched) {
        var localCw = window.MiRinconWatched.getContinueWatching();
        if (localCw.length) extraHomeRows.push({ id: "local_continue", title: "Continuar viendo", style: "normal", items: localCw });
      }
      if (window.MiRinconWatched) {
        var upNext = window.MiRinconWatched.getUpNextShows();
        if (upNext.length) extraHomeRows.push({ id: "local_up_next", title: "A continuación", style: "normal", items: upNext });
      }
      var rowPrefs = window.MiRinconProfiles ? window.MiRinconProfiles.getHomeRowPrefs() : { top10: true, platforms: true, recommendations: true };
      var filteredBase = [];
      for (var ri = 0; ri < rowsData.length; ri++) {
        var r0 = rowsData[ri];
        if (!rowPrefs.top10 && r0.style === "top10") continue;
        if (!rowPrefs.platforms && r0.id && r0.id.indexOf("plat_") === 0) continue;
        filteredBase.push(r0);
      }
      rowsData = traktRows.concat(extraHomeRows, filteredBase);
      keepHomePosition(rowsData);
      if (Parity) Parity.setHeroItems(filteredBase);
      // Fila «Porque viste…» asíncrona si hay historial o lista
      if (rowPrefs.recommendations && window.MiRinconWatched && Tmdb && Tmdb.fetchRecommendations) {
        var seed = window.MiRinconWatched.getRecentWatched()[0] || (window.MiRinconWatchlist ? window.MiRinconWatchlist.getLocal()[0] : null);
        var apiK = getTmdbKey();
        if (seed && seed.id && apiK && !window._mirinconBecauseLoaded) {
          window._mirinconBecauseLoaded = seed.mediaType + ":" + seed.id;
          Tmdb.fetchRecommendations(apiK, seed.mediaType, seed.id, { timeoutMs: 10000 }).then(function (recs) {
            if (recs && recs.length && activeTab === "home" && catalogRows.length) {
              var exists = false;
              for (var k = 0; k < catalogRows.length; k++) if (catalogRows[k].id === "because_you_watched") exists = true;
              if (!exists) {
                var newRow = { id: "because_you_watched", title: "Porque viste " + (seed.title || "esto"), style: "normal", items: recs.slice(0, 15) };
                if (catalogCache.home && catalogCache.home.rows) catalogCache.home.rows.push(newRow);
              }
            }
          }, function () {});
        }
      }
    }
    catalogUiMode = "rows";
    catalogStatusAction = null;
    hide(catalogStatus);
    show(catalogRowsEl);
    renderCatalogRows(rowsData, tab);
    if (screen === "main" && activeTab === tab && mainFocus === "content") {
      var p = catalogPos[tab] || { r: 0, c: 0 };
      focusCatalogCard(p.r, p.c);
    }
  }

  function makePosterBox(item) {
    var box = document.createElement("div");
    box.className = "posterBox";
    var title = item && item.title ? item.title : "Sin título";
    var url = Tmdb.posterUrl(item ? item.posterPath : null);
    if (url) {
      var img = document.createElement("img");
      img.alt = "";
      try { img.setAttribute("loading", "lazy"); } catch (e) {}
      img.onerror = (function (boxEl, name) {
        return function () {
          boxEl.innerHTML = "";
          boxEl.classList.add("noPoster");
          var sp = document.createElement("span");
          sp.className = "posterFallback";
          sp.textContent = name;
          boxEl.appendChild(sp);
        };
      })(box, title);
      img.src = url;
      box.appendChild(img);
    } else {
      box.classList.add("noPoster");
      var sp = document.createElement("span");
      sp.className = "posterFallback";
      sp.textContent = title;
      box.appendChild(sp);
    }
    if (window.MiRinconWatched && item && item.mediaType === "movie" && window.MiRinconWatched.isMovieWatched(item.id)) {
      var wb = document.createElement("span");
      wb.className = "watchedBadge";
      wb.textContent = "✓";
      box.appendChild(wb);
    }
    return box;
  }

  function renderCatalogRows(rowsData, tab) {
    catalogRowsEl.innerHTML = "";
    catalogRows = [];
    for (var i = 0; i < rowsData.length; i++) {
      var rowData = rowsData[i];
      var rowEl = document.createElement("section");
      rowEl.className = "row";
      var h = document.createElement("h2");
      h.className = "rowTitleClickable";
      h.textContent = rowData.title;
      if (rowData.id && rowData.id.indexOf("search_") !== 0 && rowData.id.indexOf("trakt_") !== 0 && rowData.id.indexOf("local_") !== 0) {
        var vh = document.createElement("span");
        vh.className = "verTodoHint";
        vh.textContent = "Ver todo ›";
        h.appendChild(vh);
        (function (rd) {
          h.addEventListener("click", function () {
            if (Parity) Parity.openCategory(rd.id, rd.title, rd.items);
          });
        })(rowData);
      }
      var strip = document.createElement("div");
      strip.className = "strip catalogStrip";
      rowEl.appendChild(h);
      rowEl.appendChild(strip);
      var cards = [];
      var items = rowData.items || [];
      var isTop10 = rowData.style === "top10";
      for (var j = 0; j < items.length; j++) {
        var item = items[j];
        var card = document.createElement("div");
        card.className = "posterCard focusable" + (isTop10 ? " top10" : "");
        card.setAttribute("tabindex", "-1");
        card.setAttribute("data-r", String(i));
        card.setAttribute("data-c", String(j));
        if (isTop10) {
          var rank = document.createElement("div");
          rank.className = "rank";
          rank.textContent = String(j + 1);
          card.appendChild(rank);
        }
        var col = document.createElement("div");
        col.className = "posterCol";
        col.appendChild(makePosterBox(item));
        var titleEl = document.createElement("div");
        titleEl.className = "itemTitle";
        titleEl.textContent = item.title || "Sin título";
        if (item.resume) {
          var bar = document.createElement("div");
          bar.className = "resumeBar";
          var fill = document.createElement("div");
          fill.className = "resumeFill";
          fill.style.width = Math.round(item.resume.percent) + "%";
          bar.appendChild(fill);
          col.appendChild(bar);
          if (item.mediaType === "tv") {
            titleEl.textContent = "T" + item.resume.season + " E" + item.resume.episode + " · " + titleEl.textContent;
          }
        }
        col.appendChild(titleEl);
        card.appendChild(col);
        strip.appendChild(card);
        cards.push(card);
      }
      catalogRowsEl.appendChild(rowEl);
      catalogRows.push({
        id: rowData.id || ("cat_row_" + i),
        title: rowData.title,
        style: rowData.style || "normal",
        items: items,
        cards: cards,
        strip: strip,
        el: rowEl,
        pos: 0
      });
    }

    var pos = catalogPos[tab] || { r: 0, c: 0 };
    if (!catalogRows.length) {
      pos = { r: 0, c: 0 };
    } else {
      if (pos.r < 0) pos.r = 0;
      if (pos.r >= catalogRows.length) pos.r = catalogRows.length - 1;
      if (pos.c < 0) pos.c = 0;
      if (pos.c >= catalogRows[pos.r].cards.length) pos.c = catalogRows[pos.r].cards.length - 1;
    }
    catalogPos[tab] = pos;
  }

  function focusCatalogCard(r, c) {
    if (!catalogRows.length) {
      focusTab(activeTab);
      return;
    }
    if (r < 0) r = 0;
    if (r >= catalogRows.length) r = catalogRows.length - 1;
    if (c < 0) c = 0;
    if (c >= catalogRows[r].cards.length) c = catalogRows[r].cards.length - 1;
    catalogPos[activeTab] = { r: r, c: c };
    mainFocus = "content";
    clearFocus();
    var card = catalogRows[r].cards[c];
    card.classList.add("focused");
    try { card.focus(); } catch (e) {}
    scrollCatalogRowIntoView(r);
    scrollCatalogCardIntoView(catalogRows[r], c);
  }

  function scrollCatalogCardIntoView(row, c) {
    var card = row.cards[c];
    var left = card.offsetLeft - 70;
    var right = card.offsetLeft + card.offsetWidth + 70;
    var view = row.strip.clientWidth;
    var pos = row.pos;
    if (left < pos) pos = left;
    else if (right > pos + view) pos = right - view;
    if (c === 0) pos = 0;
    row.pos = Math.max(0, pos);
    row.strip.scrollLeft = row.pos;
  }

  function scrollCatalogRowIntoView(r) {
    if (!catalogRows.length) return;
    var row = catalogRows[r].el;
    var top = row.offsetTop;
    var bottom = top + row.offsetHeight;
    var view = catalogRowsEl.clientHeight;
    var st = catalogRowsEl.scrollTop;
    if (r === 0) st = 0;
    else if (top < st) st = top;
    else if (bottom > st + view) st = bottom - view;
    if (r === catalogRows.length - 1) st = Math.max(0, catalogRowsEl.scrollHeight - view);
    catalogRowsEl.scrollTop = st;
  }

  function leaveCatalogUp() {
    if (activeTab === "search" && getTmdbKey()) focusSearchInput();
    else focusTab(activeTab);
  }

  function moveCatalog(dir) {
    if (catalogUiMode !== "rows" || !catalogRows.length) {
      if (dir === "up") leaveCatalogUp();
      return;
    }
    var pos = catalogPos[activeTab] || { r: 0, c: 0 };
    var r = pos.r;
    var c = pos.c;
    if (dir === "up" && r === 0) {
      leaveCatalogUp();
      return;
    }
    if (dir === "left" && c > 0) c--;
    else if (dir === "right" && c < catalogRows[r].cards.length - 1) c++;
    else if (dir === "up" && r > 0) { r--; c = Math.min(c, catalogRows[r].cards.length - 1); }
    else if (dir === "down" && r < catalogRows.length - 1) { r++; c = Math.min(c, catalogRows[r].cards.length - 1); }
    focusCatalogCard(r, c);
  }

  // ======================================================================
  //  Ajustes
  // ======================================================================

  function setShowAll(value) {
    stateShowAll = !!value;
    safeSet(KEY_SHOW_ALL, stateShowAll ? "1" : "0");
    updateSettingValues();
    buildTdt();
  }

  function safeRemove(key) {
    try { window.localStorage.removeItem(key); return true; } catch (e) { return false; }
  }

  function loadSourceLang() {
    var saved = safeGet(KEY_SOURCE_LANG);
    if (saved && Object.prototype.hasOwnProperty.call(SOURCE_LANG_LABELS, saved)) return saved;
    return SOURCE_LANG_DEFAULT;
  }

  function sourceLangLabel(value) {
    if (Object.prototype.hasOwnProperty.call(SOURCE_LANG_LABELS, value)) return SOURCE_LANG_LABELS[value];
    return SOURCE_LANG_LABELS[SOURCE_LANG_DEFAULT];
  }

  function setSourceLang(value) {
    if (SOURCE_LANG_VALUES.indexOf(value) === -1) return;
    sourceLang = value;
    safeSet(KEY_SOURCE_LANG, value);
    updateSettingValues();
    showSettingsToast("Guardado ✓", 2500);
  }

  function applyMaxQuality() {
    Sources.setAvoid4k(maxQuality === "1080p" || (maxQuality === "auto" && tvInfo.uhd === false));
  }

  function maxQualityLabel() {
    if (maxQuality === "1080p") return "1080p";
    if (maxQuality === "4k") return "4K";
    if (tvInfo.uhd === null) return "Automática (no detectada)";
    return tvInfo.uhd ? "Automática (4K)" : "Automática (1080p)";
  }

  function cycleMaxQuality(step) {
    var len = MAX_QUALITY_VALUES.length;
    var idx = (MAX_QUALITY_VALUES.indexOf(maxQuality) + step + len) % len;
    maxQuality = MAX_QUALITY_VALUES[idx];
    safeSet(KEY_MAX_QUALITY, maxQuality);
    applyMaxQuality();
    updateSettingValues();
    showSettingsToast("Guardado ✓");
  }

  /** Pregunta a webOS el modelo y si la pantalla es 4K. Si no responde, se queda sin detectar. */
  function detectTv() {
    var Bridge = window.WebOSServiceBridge || window.PalmServiceBridge;
    if (typeof Bridge !== "function") return;
    try {
      // En window para que el recolector de basura no elimine el puente antes de la respuesta.
      var bridge = window.__mirinconTvBridge = new Bridge();
      bridge.onservicecallback = function (msg) {
        window.__mirinconTvBridge = null;
        var data = msg;
        try { if (typeof msg === "string") data = JSON.parse(msg); } catch (e) { return; }
        if (!data || data.returnValue === false) return;
        if (data.modelName) tvInfo.model = String(data.modelName);
        if (data.UHD !== undefined && data.UHD !== null && data.UHD !== "") tvInfo.uhd = String(data.UHD).toLowerCase() === "true";
        applyMaxQuality();
        updateSettingValues();
      };
      bridge.call("luna://com.webos.service.tv.systemproperty/getSystemInfo", JSON.stringify({ keys: ["modelName", "UHD"] }));
    } catch (e2) {}
  }

  function cycleSourceLang(step) {
    var idx = SOURCE_LANG_VALUES.indexOf(sourceLang);
    if (idx < 0) idx = SOURCE_LANG_VALUES.indexOf(SOURCE_LANG_DEFAULT);
    var len = SOURCE_LANG_VALUES.length;
    var delta = typeof step === "number" ? step : 1;
    idx = ((idx + delta) % len + len) % len;
    setSourceLang(SOURCE_LANG_VALUES[idx]);
  }

  function tmdbStatusText() {
    var key = getTmdbKey();
    if (!key) return "Sin configurar";
    var tail = key.length <= 4 ? key : key.slice(-4);
    return "Configurada (termina en " + tail + ")";
  }

  function formatRdExpiration(value) {
    if (!value) return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
    if (m) return m[3] + "/" + m[2] + "/" + m[1];
    var d = new Date(value);
    if (isNaN(d.getTime())) return "";
    var day = d.getDate();
    var month = d.getMonth() + 1;
    return (day < 10 ? "0" + day : String(day)) + "/" + (month < 10 ? "0" + month : String(month)) + "/" + d.getFullYear();
  }

  function getRdSession() {
    if (!Rd) return null;
    var s = Rd.getSession();
    if (!s || typeof s !== "object") return null;
    if (!s.access_token && !s.refresh_token) return null;
    return s;
  }

  function rdStatusText() {
    var s = getRdSession();
    if (!s) return "Sin conectar";
    if (s.username) return "Conectado como " + String(s.username);
    return "Conectado";
  }

  function rdStatusDescription() {
    var s = getRdSession();
    if (!s) return "Conecta tu cuenta de Real-Debrid para reproducir enlaces.";
    if (String(s.type || "").toLowerCase() === "premium") {
      var dateText = formatRdExpiration(s.expiration);
      if (dateText) return "Premium hasta " + dateText;
      return "Cuenta premium";
    }
    return "Cuenta gratuita";
  }

  function formatAdPremiumDate(value) {
    var sec = Number(value);
    if (!isFinite(sec) || sec <= 0) return "";
    return formatRdExpiration(new Date(sec * 1000));
  }

  function getAdSession() {
    if (!Ad) return null;
    var s = Ad.getSession();
    if (!s || typeof s !== "object") return null;
    if (!s.apikey) return null;
    return s;
  }

  function adStatusText() {
    var s = getAdSession();
    if (!s) return "Sin conectar";
    if (s.username) return "Conectado como " + String(s.username);
    return "Conectado";
  }

  function adStatusDescription() {
    var s = getAdSession();
    if (!s) return "Conecta tu cuenta de AllDebrid para reproducir enlaces.";
    if (s.isPremium === true || s.isPremium === 1 || s.isPremium === "true" || s.isPremium === "1") {
      var dateText = formatAdPremiumDate(s.premiumUntil);
      if (dateText) return "Premium hasta " + dateText;
      return "Cuenta premium";
    }
    return "Cuenta gratuita";
  }

  function getStoredDebridPrimary() {
    var v = safeGet(KEY_DEBRID_PRIMARY);
    if (v === "realdebrid" || v === "alldebrid") return v;
    return null;
  }

  function getDebridPrimary() {
    var hasRd = !!getRdSession();
    var hasAd = !!getAdSession();
    if (hasRd && hasAd) {
      return getStoredDebridPrimary() === "alldebrid" ? "alldebrid" : "realdebrid";
    }
    if (hasAd) return "alldebrid";
    if (hasRd) return "realdebrid";
    return getStoredDebridPrimary() || "realdebrid";
  }

  function syncDebridPrimaryStorage() {
    var hasRd = !!getRdSession();
    var hasAd = !!getAdSession();
    if (hasRd && hasAd) return;
    if (hasAd) safeSet(KEY_DEBRID_PRIMARY, "alldebrid");
    else if (hasRd) safeSet(KEY_DEBRID_PRIMARY, "realdebrid");
  }

  function debridPrimaryLabel() {
    return getDebridPrimary() === "alldebrid" ? "AllDebrid" : "Real-Debrid";
  }

  function cycleDebridPrimary() {
    var connected = [];
    if (getRdSession()) connected.push("realdebrid");
    if (getAdSession()) connected.push("alldebrid");
    if (!connected.length) return;
    var current = getDebridPrimary();
    var idx = connected.indexOf(current);
    if (idx < 0) idx = 0;
    var next = connected[(idx + 1) % connected.length];
    safeSet(KEY_DEBRID_PRIMARY, next);
    updateSettingValues();
    showSettingsToast("Guardado ✓", 2500);
  }

  function buildSettingsModel() {
    var entries = [];
    entries.push({ type: "section", title: "CATÁLOGO" });
    entries.push({
      type: "option",
      id: "tmdbKey",
      title: "Clave de TMDB",
      description: "Clave gratuita de The Movie Database para cargar el catálogo.",
      getValue: tmdbStatusText,
      action: openTmdbDialog
    });
    if (getTmdbKey()) {
      entries.push({
        type: "option",
        id: "tmdbClear",
        title: "Borrar clave de TMDB",
        description: "Borra la clave guardada en este dispositivo.",
        getValue: function () { return ""; },
        action: clearTmdbKey
      });
    }
    entries.push({ type: "section", title: "SERVICIOS" });
    var rd = getRdSession();
    entries.push({
      type: "option",
      id: "rdStatus",
      title: "Real-Debrid",
      description: rdStatusDescription(),
      getValue: rdStatusText,
      action: rd ? null : function () { startRdConnect(); }
    });
    if (rd) {
      entries.push({
        type: "option",
        id: "rdDisconnect",
        title: "Desconectar Real-Debrid",
        description: "Borra la sesión de Real-Debrid guardada en este dispositivo.",
        getValue: function () { return ""; },
        action: disconnectRd
      });
    } else {
      entries.push({
        type: "option",
        id: "rdConnect",
        title: "Conectar Real-Debrid",
        description: "Inicia sesión con un código desde https://real-debrid.com/device.",
        getValue: function () { return ""; },
        action: startRdConnect
      });
    }
    var ad = getAdSession();
    entries.push({
      type: "option",
      id: "adStatus",
      title: "AllDebrid",
      description: adStatusDescription(),
      getValue: adStatusText,
      action: ad ? null : function () { startAdConnect(); }
    });
    if (ad) {
      entries.push({
        type: "option",
        id: "adDisconnect",
        title: "Desconectar AllDebrid",
        description: "Borra la sesión de AllDebrid guardada en este dispositivo.",
        getValue: function () { return ""; },
        action: disconnectAd
      });
    } else {
      entries.push({
        type: "option",
        id: "adConnect",
        title: "Conectar AllDebrid",
        description: "Inicia sesión con un PIN desde https://alldebrid.com/pin",
        getValue: function () { return ""; },
        action: startAdConnect
      });
    }
    if (rd && ad) {
      entries.push({
        type: "option",
        id: "debridPrimary",
        title: "Servicio debrid principal",
        description: "Se usa primero para reproducir. Si falla y el otro servicio está conectado, se prueba con él.",
        getValue: debridPrimaryLabel,
        action: function () { cycleDebridPrimary(); },
        onLeft: function () { cycleDebridPrimary(); },
        onRight: function () { cycleDebridPrimary(); }
      });
    }
    var trakt = Trakt.getSession();
    entries.push({
      type: "option",
      id: "traktStatus",
      title: "Trakt",
      description: !Trakt.isConfigured()
        ? "Guarda por dónde vas y tu lista. Pulsa OK para escribir la clave de tu aplicación de Trakt."
        : (trakt ? "Guarda lo que ves y añade «Continuar viendo» y tu lista a Inicio."
          : "Conecta tu cuenta para seguir por donde ibas y ver tu lista en Inicio."),
      getValue: function () {
        var s = Trakt.getSession();
        if (!Trakt.isConfigured()) return "Sin configurar";
        if (!s) return "Sin conectar";
        return s.username ? "Conectado como " + s.username : "Conectado";
      },
      action: trakt ? null : function () {
        if (Trakt.isConfigured()) startTraktConnect();
        else openKeyDialog("traktId");
      }
    });
    if (!trakt && Trakt.isConfigured()) {
      entries.push({
        type: "option",
        id: "traktKey",
        title: "Cambiar clave de Trakt",
        description: "Client ID y Client Secret de tu aplicación de Trakt.",
        getValue: function () { return ""; },
        action: function () { openKeyDialog("traktId"); }
      });
    }
    if (!trakt && Trakt.getAppKey()) {
      entries.push({
        type: "option",
        id: "traktKeyClear",
        title: "Borrar clave de Trakt",
        description: "Borra la clave guardada en este dispositivo.",
        getValue: function () { return ""; },
        action: clearTraktKey
      });
    }
    if (trakt) {
      entries.push({
        type: "option",
        id: "traktDisconnect",
        title: "Desconectar Trakt",
        description: "Borra la sesión de Trakt guardada en este dispositivo. No borra nada de tu cuenta.",
        getValue: function () { return ""; },
        action: disconnectTrakt
      });
    }
    entries.push({ type: "section", title: "IDIOMA Y FUENTES" });
    entries.push({
      type: "option",
      id: "sourceLang",
      title: "Idioma al buscar fuentes",
      description: "Elige qué enlaces se priorizan o filtran al pulsar «Fuentes» o «Reproducir» en una película o serie.",
      getValue: function () { return sourceLangLabel(sourceLang); },
      action: function () { cycleSourceLang(1); },
      onLeft: function () { cycleSourceLang(-1); },
      onRight: function () { cycleSourceLang(1); }
    });
    entries.push({
      type: "option",
      id: "maxQuality",
      title: "Calidad máxima de la tele",
      description: "Elige 1080p si tu tele no reproduce 4K: esas fuentes pasan al final de la lista.",
      getValue: maxQualityLabel,
      action: function () { cycleMaxQuality(1); },
      onLeft: function () { cycleMaxQuality(-1); },
      onRight: function () { cycleMaxQuality(1); }
    });
    entries.push({ type: "section", title: "TDT" });
    entries.push({
      type: "option",
      id: "showAll",
      title: "Mostrar todos los canales de la TDT",
      description: "Desactivado: solo Principales seleccionados, La 7+ y los canales infantiles.",
      getValue: function () { return stateShowAll ? "Activado" : "Desactivado"; },
      action: function () { setShowAll(!stateShowAll); }
    });
    entries.push({ type: "section", title: "CATÁLOGO Y REPRODUCCIÓN" });
    entries.push({
      type: "option", id: "onlyReleased", title: "Solo lo que ya se puede ver",
      description: "Oculta películas y series futuras que aún no se han estrenado.",
      getValue: function () { return (window.MiRinconImdb && window.MiRinconImdb.isOnlyReleased()) ? "Activado" : "Desactivado"; },
      action: function () { if (window.MiRinconImdb) { window.MiRinconImdb.setOnlyReleased(!window.MiRinconImdb.isOnlyReleased()); invalidateCatalog(); renderSettings("onlyReleased"); } }
    });
    entries.push({
      type: "option", id: "autoSkipIntro", title: "Saltar la intro automáticamente",
      description: "Salta intro y resumen sin pulsar OK cuando IntroDB tiene los tiempos.",
      getValue: function () { return (window.MiRinconIntroDb && window.MiRinconIntroDb.isAutoSkipEnabled()) ? "Activado" : "Desactivado"; },
      action: function () { if (window.MiRinconIntroDb) { window.MiRinconIntroDb.setAutoSkipEnabled(!window.MiRinconIntroDb.isAutoSkipEnabled()); renderSettings("autoSkipIntro"); } }
    });
    entries.push({
      type: "option", id: "hideSpoilers", title: "Ocultar spoilers",
      description: "Oculta sinopsis de episodios no vistos en las fichas de series.",
      getValue: function () { return (window.MiRinconWatched && window.MiRinconWatched.isHideSpoilers()) ? "Activado" : "Desactivado"; },
      action: function () { if (window.MiRinconWatched) { window.MiRinconWatched.setHideSpoilers(!window.MiRinconWatched.isHideSpoilers()); renderSettings("hideSpoilers"); } }
    });
    entries.push({ type: "section", title: "DEBRID EXTRA, SUBTÍTULOS Y EXCLUSIONES" });
    entries.push({
      type: "option", id: "torboxKey", title: "TorBox (API key)",
      description: "Opcional. Introduce tu clave de TorBox para usarlo como debrid principal o de respaldo.",
      getValue: function () { var k = window.MiRinconDebridExtra ? window.MiRinconDebridExtra.getTorBoxKey() : ""; return k ? ("Configurada (…" + k.slice(-4) + ")") : "Sin configurar"; },
      action: function () { var k = window.prompt ? window.prompt("Clave API de TorBox (vacío para borrar):", window.MiRinconDebridExtra.getTorBoxKey()) : null; if (k !== null) { window.MiRinconDebridExtra.setTorBoxKey(k); renderSettings("torboxKey"); showSettingsToast(k ? "TorBox guardado" : "TorBox borrado"); } }
    });
    entries.push({
      type: "option", id: "premiumizeKey", title: "Premiumize / Debrid-Link / Offcloud",
      description: "Opcional. Clave de Premiumize para resolver directamente vía Torrentio.",
      getValue: function () { var k = window.MiRinconDebridExtra ? window.MiRinconDebridExtra.getPremiumizeKey() : ""; return k ? ("Premiumize (…" + k.slice(-4) + ")") : "Sin configurar"; },
      action: function () { var k = window.prompt ? window.prompt("API key de Premiumize (vacío para borrar):", window.MiRinconDebridExtra.getPremiumizeKey()) : null; if (k !== null) { window.MiRinconDebridExtra.setPremiumizeKey(k); renderSettings("premiumizeKey"); } }
    });
    entries.push({
      type: "option", id: "backupDebrid", title: "Debrid de respaldo",
      description: "Si el servicio principal falla, se intenta automáticamente con este.",
      getValue: function () { var b = window.MiRinconDebridExtra ? window.MiRinconDebridExtra.getBackupDebrid() : "none"; return b === "none" ? "Ninguno" : b; },
      action: function () { var opts = ["none", "realdebrid", "alldebrid", "torbox"]; var cur = window.MiRinconDebridExtra.getBackupDebrid(); var nxt = opts[(opts.indexOf(cur) + 1) % opts.length]; window.MiRinconDebridExtra.setBackupDebrid(nxt); renderSettings("backupDebrid"); }
    });
    entries.push({
      type: "option", id: "subdlKey", title: "Subtítulos extra · SubDL (opcional)",
      description: "OpenSubtitles ya funciona gratis sin clave. Con SubDL salen más subtítulos.",
      getValue: function () { var k = window.MiRinconSubtitles ? window.MiRinconSubtitles.getSubdlKey() : ""; return k ? ("Configurada (…" + k.slice(-4) + ")") : "Sin configurar"; },
      action: function () { var k = window.prompt ? window.prompt("API key gratuita de SubDL (vacío para borrar):", window.MiRinconSubtitles.getSubdlKey()) : null; if (k !== null) { window.MiRinconSubtitles.setSubdlKey(k); renderSettings("subdlKey"); } }
    });
    entries.push({
      type: "option", id: "extraAddons", title: "Addons adicionales de Stremio",
      description: "Añade URL de manifest.json de addons extra de fuentes.",
      getValue: function () { var a = window.MiRinconDebridExtra ? window.MiRinconDebridExtra.getExtraAddons() : []; return a.length ? (a.length + " añadido(s)") : "Solo Torrentio"; },
      action: function () { var u = window.prompt ? window.prompt("URL del addon Stremio (https://.../manifest.json):") : null; if (u && window.MiRinconDebridExtra.addExtraAddon(u)) { renderSettings("extraAddons"); showSettingsToast("Addon añadido"); } }
    });
    entries.push({
      type: "option", id: "exclHdr", title: "Excluir fuentes HDR / Dolby Vision",
      description: "Oculta fuentes HDR/DV en teles que las muestran con colores raros.",
      getValue: function () { return (window.MiRinconDebridExtra && window.MiRinconDebridExtra.getExclusions().noHdr) ? "Sí" : "No"; },
      action: function () { var ex = window.MiRinconDebridExtra.getExclusions(); window.MiRinconDebridExtra.setExclusion("noHdr", !ex.noHdr); renderSettings("exclHdr"); }
    });
    entries.push({
      type: "option", id: "exclDts", title: "Excluir fuentes DTS / TrueHD",
      description: "Útil en teles LG 2020-2022 que no decodifican audio DTS.",
      getValue: function () { return (window.MiRinconDebridExtra && window.MiRinconDebridExtra.getExclusions().noDts) ? "Sí" : "No"; },
      action: function () { var ex = window.MiRinconDebridExtra.getExclusions(); window.MiRinconDebridExtra.setExclusion("noDts", !ex.noDts); renderSettings("exclDts"); }
    });
    entries.push({
      type: "option", id: "exclCam", title: "Excluir grabaciones CAM / TS",
      description: "Oculta copias grabadas en cine de mala calidad.",
      getValue: function () { return (window.MiRinconDebridExtra && window.MiRinconDebridExtra.getExclusions().noCam) ? "Sí" : "No"; },
      action: function () { var ex = window.MiRinconDebridExtra.getExclusions(); window.MiRinconDebridExtra.setExclusion("noCam", !ex.noCam); renderSettings("exclCam"); }
    });
    entries.push({ type: "section", title: "APARIENCIA Y PERFILES" });
    entries.push({
      type: "option", id: "theme", title: "Tema visual",
      description: "Elige entre Mi Rincón, OLED (negro puro) o Cristal.",
      getValue: function () { var t = window.MiRinconProfiles ? window.MiRinconProfiles.getTheme() : "mirincon"; return t === "oled" ? "OLED" : (t === "cristal" ? "Cristal" : "Mi Rincón"); },
      action: function () { var order = ["mirincon", "oled", "cristal"]; var cur = window.MiRinconProfiles.getTheme(); window.MiRinconProfiles.setTheme(order[(order.indexOf(cur) + 1) % 3]); renderSettings("theme"); }
    });
    entries.push({
      type: "option", id: "lightweight", title: "Modo ligero",
      description: "Desactiva animaciones y sombras para teles LG más antiguas.",
      getValue: function () { return (window.MiRinconProfiles && window.MiRinconProfiles.isLightweight()) ? "Activado" : "Desactivado"; },
      action: function () { window.MiRinconProfiles.setLightweight(!window.MiRinconProfiles.isLightweight()); renderSettings("lightweight"); }
    });
    entries.push({
      type: "option", id: "screensaver", title: "Salvapantallas ambiente",
      description: "Muestra fondos y reloj tras un tiempo sin tocar el mando.",
      getValue: function () { var m = window.MiRinconProfiles ? window.MiRinconProfiles.getScreensaverMin() : 5; return m ? (m + " min") : "Desactivado"; },
      action: function () { var opts = [0, 3, 5, 10]; var cur = window.MiRinconProfiles.getScreensaverMin(); window.MiRinconProfiles.setScreensaverMin(opts[(opts.indexOf(cur) + 1) % opts.length]); renderSettings("screensaver"); }
    });
    entries.push({
      type: "option", id: "introAlways", title: "Intro siempre (vídeo del perro)",
      description: "Reproduce el vídeo de bienvenida al abrir Mi Rincón.",
      getValue: function () { return (window.MiRinconProfiles && window.MiRinconProfiles.isIntroAlways()) ? "Activado" : "Desactivado"; },
      action: function () { window.MiRinconProfiles.setIntroAlways(!window.MiRinconProfiles.isIntroAlways()); renderSettings("introAlways"); }
    });
    entries.push({
      type: "option", id: "uiLang", title: "Idioma de interfaz",
      description: "Cambia las pestañas entre Español e English.",
      getValue: function () { return (window.MiRinconProfiles && window.MiRinconProfiles.getUiLang() === "en") ? "English" : "Español"; },
      action: function () { var nxt = window.MiRinconProfiles.getUiLang() === "en" ? "es" : "en"; window.MiRinconProfiles.setUiLang(nxt); if (Parity) Parity.applyUiLanguage(); renderSettings("uiLang"); }
    });
    entries.push({
      type: "option", id: "homeHero", title: "Carrusel destacado en Inicio",
      description: "Muestra u oculta el banner superior de destacados en Inicio.",
      getValue: function () { return (window.MiRinconProfiles && window.MiRinconProfiles.getHomeRowPrefs().hero) ? "Visible" : "Oculto"; },
      action: function () { var p = window.MiRinconProfiles.getHomeRowPrefs(); window.MiRinconProfiles.setHomeRowPref("hero", !p.hero); invalidateCatalog(); renderSettings("homeHero"); }
    });
    entries.push({
      type: "option", id: "profiles", title: "Perfiles y control infantil (PIN)",
      description: "Crea perfiles independientes o activa un perfil infantil protegido con PIN.",
      getValue: function () { return window.MiRinconProfiles ? window.MiRinconProfiles.getActiveProfile().name : "Principal"; },
      action: function () { if (Parity) Parity.openProfiles(); }
    });
    entries.push({ type: "section", title: "MANTENIMIENTO" });
    entries.push({
      type: "option", id: "onboarding", title: "Asistente inicial de configuración",
      description: "Vuelve a abrir la guía paso a paso (TMDB, Debrid, Trakt y subtítulos).",
      getValue: function () { return "Abrir"; },
      action: function () { if (Parity) Parity.openOnboarding(); }
    });
    entries.push({
      type: "option", id: "clearCache", title: "Limpiar caché",
      description: "Borra caché local de TDT, IMDb y recarga el catálogo.",
      getValue: function () { return "Limpiar"; },
      action: function () { if (window.MiRinconProfiles) window.MiRinconProfiles.clearCaches(); invalidateCatalog(); showSettingsToast("Caché limpiada"); }
    });
    entries.push({
      type: "option", id: "clearBroken", title: "Restablecer fuentes rotas",
      description: "Vuelve a mostrar fuentes que hayas marcado como rotas.",
      getValue: function () { var c = window.MiRinconDebridExtra ? window.MiRinconDebridExtra.countBrokenSources() : 0; return c + " oculta(s)"; },
      action: function () { if (window.MiRinconDebridExtra) window.MiRinconDebridExtra.clearBrokenSources(); renderSettings("clearBroken"); showSettingsToast("Fuentes rotas restablecidas"); }
    });
    entries.push({
      type: "option", id: "exportSettings", title: "Exportar / Importar ajustes",
      description: "Copia o pega tus preferencias en JSON para llevarlas a otra tele.",
      getValue: function () { return "JSON"; },
      action: function () { var exp = window.MiRinconProfiles.exportSettings(); var inp = window.prompt ? window.prompt("Ajustes actuales (puedes copiarlos o pegar otros para importar):", exp) : null; if (inp && inp !== exp) { try { var n = window.MiRinconProfiles.importSettings(inp); showSettingsToast("Importados " + n + " ajustes"); renderSettings("exportSettings"); } catch (e) { showSettingsToast("JSON no válido"); } } }
    });
    entries.push({
      type: "option",
      id: "version",
      title: "Versión instalada",
      getValue: function () { return APP_VERSION; }
    });
    entries.push({
      type: "option",
      id: "tvModel",
      title: "Modelo de la tele",
      getValue: function () {
        var screenType = tvInfo.uhd === null ? "" : (tvInfo.uhd ? " · 4K" : " · no 4K");
        return (tvInfo.model || "No detectado") + screenType;
      }
    });
    return entries;
  }

  function renderSettings(focusId) {
    var currentId = focusId;
    if (!currentId && settingOptionsExists(settingsIndex)) {
      currentId = settingsOptions[settingsIndex].id;
    }
    var entries = buildSettingsModel();
    settingsListEl.innerHTML = "";
    settingsOptions = [];
    settingEls = [];
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      if (entry.type === "section") {
        var section = document.createElement("h2");
        section.className = "settingSection";
        section.textContent = entry.title;
        settingsListEl.appendChild(section);
        continue;
      }
      var idx = settingsOptions.length;
      var el = document.createElement("div");
      el.className = "setting focusable";
      el.setAttribute("tabindex", "-1");
      el.setAttribute("data-index", String(idx));
      var info = document.createElement("div");
      info.className = "settingInfo";
      var title = document.createElement("div");
      title.className = "settingTitle";
      title.textContent = entry.title;
      info.appendChild(title);
      if (entry.description) {
        var desc = document.createElement("div");
        desc.className = "settingDesc";
        desc.textContent = entry.description;
        info.appendChild(desc);
      }
      var val = document.createElement("div");
      val.className = "settingValue";
      el.appendChild(info);
      el.appendChild(val);
      settingsListEl.appendChild(el);
      settingsOptions.push(entry);
      settingEls.push({ el: el, value: val, option: entry });
    }
    var newIdx = 0;
    if (currentId) {
      for (var j = 0; j < settingsOptions.length; j++) {
        if (settingsOptions[j].id === currentId) {
          newIdx = j;
          break;
        }
      }
    }
    if (newIdx >= settingsOptions.length) newIdx = Math.max(0, settingsOptions.length - 1);
    settingsIndex = newIdx;
    updateSettingValues();
    if (screen === "main" && activeTab === "settings" && mainFocus === "content" && settingEls.length) {
      focusSetting(settingsIndex);
    }
  }

  function updateSettingValues() {
    for (var i = 0; i < settingEls.length; i++) {
      var item = settingEls[i];
      var v = typeof item.option.getValue === "function" ? item.option.getValue() : "";
      item.value.textContent = v;
      if (v) show(item.value);
      else hide(item.value);
    }
  }

  function scrollSettingIntoView(el) {
    if (!settingsView || !el) return;
    var viewRect = settingsView.getBoundingClientRect();
    var elRect = el.getBoundingClientRect();
    if (elRect.bottom > viewRect.bottom - 20) {
      settingsView.scrollTop += (elRect.bottom - viewRect.bottom + 20);
    } else if (elRect.top < viewRect.top + 20) {
      settingsView.scrollTop -= (viewRect.top + 20 - elRect.top);
    }
  }

  function focusSetting(index) {
    if (!settingEls.length) return;
    if (index < 0) index = 0;
    if (index >= settingEls.length) index = settingEls.length - 1;
    settingsIndex = index;
    settingsFocusId = settingEls[index].option.id;
    mainFocus = "content";
    clearFocus();
    settingEls[index].el.classList.add("focused");
    try { settingEls[index].el.focus(); } catch (e) {}
    scrollSettingIntoView(settingEls[index].el);
  }

  function settingIndexById(id) {
    for (var i = 0; i < settingsOptions.length; i++) {
      if (settingsOptions[i].id === id) return i;
    }
    return -1;
  }

  function focusSettingById(id) {
    var idx = settingIndexById(id);
    if (idx < 0) return false;
    focusSetting(idx);
    return true;
  }

  function moveSettings(dir) {
    if (!settingEls.length) {
      if (dir === "up") focusTab("settings");
      return;
    }
    if (dir === "up") {
      if (settingsIndex === 0) {
        focusTab("settings");
        return;
      }
      focusSetting(settingsIndex - 1);
    } else if (dir === "down") {
      if (settingsIndex < settingEls.length - 1) focusSetting(settingsIndex + 1);
    } else if (dir === "left" || dir === "right") {
      if (!settingOptionsExists(settingsIndex)) return;
      var opt = settingsOptions[settingsIndex];
      if (dir === "left" && typeof opt.onLeft === "function") opt.onLeft();
      else if (dir === "right" && typeof opt.onRight === "function") opt.onRight();
    }
  }

  function toggleCurrentSetting() {
    if (!settingOptionsExists(settingsIndex)) return;
    var opt = settingsOptions[settingsIndex];
    if (typeof opt.action === "function") opt.action();
  }

  function settingOptionsExists(index) {
    return index >= 0 && index < settingsOptions.length;
  }

  function showSettingsToast(text, ms) {
    if (!settingsMsg) return;
    settingsMsg.textContent = text || "";
    if (!text) {
      hide(settingsMsg);
      return;
    }
    show(settingsMsg);
    clearTimeout(settingsMsgTimer);
    settingsMsgTimer = setTimeout(function () { hide(settingsMsg); }, ms || 6000);
  }

  // ---------- Clave de TMDB: cuadro con input ----------

  function setTmdbMsg(text) {
    if (!tmdbMsg) return;
    tmdbMsg.textContent = text || "";
    if (text) show(tmdbMsg);
    else hide(tmdbMsg);
  }

  function openTmdbDialog() {
    openKeyDialog("tmdb");
  }

  function openKeyDialog(mode) {
    if (!tmdbDialogEl) return;
    keyDialogMode = mode;
    if (mode === "traktId") {
      tmdbDialogTitle.textContent = "Clave de Trakt (1 de 2): Client ID";
      tmdbDialogDesc.textContent = "Crea una aplicación en trakt.tv/oauth/applications (Redirect uri: urn:ietf:wg:oauth:2.0:oob) y copia aquí su Client ID.";
    } else if (mode === "traktSecret") {
      tmdbDialogTitle.textContent = "Clave de Trakt (2 de 2): Client Secret";
      tmdbDialogDesc.textContent = "El Client ID es correcto. Ahora escribe el Client Secret de la misma aplicación.";
    } else {
      tmdbDialogTitle.textContent = "Clave de TMDB";
      tmdbDialogDesc.textContent = "Escribe tu clave gratuita de TMDB y pulsa Guardar.";
    }
    tmdbInput.setAttribute("aria-label", tmdbDialogTitle.textContent);
    tmdbSave.textContent = mode === "traktId" ? "Siguiente" : "Guardar";
    tmdbBusy = false;
    tmdbCheckToken++;
    tmdbInput.value = "";
    tmdbSave.classList.remove("focused");
    tmdbSaveAnyway.classList.add("hidden");
    tmdbSaveAnyway.classList.remove("focused");
    tmdbCancel.classList.remove("focused");
    setTmdbMsg("");
    clearFocus();
    screen = "tmdbDialog";
    tmdbFocus = "input";
    show(tmdbDialogEl);
    tmdbInput.value = "";
    tmdbInput.classList.add("focused");
    try { tmdbInput.focus(); } catch (e) {}
  }

  function tmdbButtonKey(el) {
    if (el === tmdbSave) return "save";
    if (el === tmdbSaveAnyway) return "saveAnyway";
    return "cancel";
  }

  function tmdbVisibleButtons() {
    var arr = [tmdbSave];
    if (!tmdbSaveAnyway.classList.contains("hidden")) arr.push(tmdbSaveAnyway);
    arr.push(tmdbCancel);
    return arr;
  }

  function focusTmdbInput() {
    if (screen !== "tmdbDialog") return;
    tmdbFocus = "input";
    clearFocus();
    tmdbInput.classList.add("focused");
    try { tmdbInput.focus(); } catch (e) {}
  }

  function focusTmdbButton(keyOrIndex) {
    var btns = tmdbVisibleButtons();
    var el = null;
    if (typeof keyOrIndex === "number") {
      var idx = keyOrIndex;
      if (idx < 0) idx = btns.length - 1;
      if (idx >= btns.length) idx = 0;
      el = btns[idx];
    } else {
      for (var i = 0; i < btns.length; i++) {
        if (tmdbButtonKey(btns[i]) === keyOrIndex) {
          el = btns[i];
          break;
        }
      }
    }
    if (!el) return;
    tmdbFocus = tmdbButtonKey(el);
    clearFocus();
    tmdbInput.classList.remove("focused");
    el.classList.add("focused");
    try { el.focus(); } catch (e) {}
  }

  function moveTmdbButton(dir) {
    var btns = tmdbVisibleButtons();
    var idx = 0;
    for (var i = 0; i < btns.length; i++) {
      if (tmdbButtonKey(btns[i]) === tmdbFocus) {
        idx = i;
        break;
      }
    }
    if (dir === "right") idx = (idx + 1) % btns.length;
    else idx = (idx - 1 + btns.length) % btns.length;
    focusTmdbButton(idx);
  }

  function closeTmdbDialog() {
    tmdbCheckToken++;
    tmdbBusy = false;
    tmdbInput.value = "";
    hide(tmdbDialogEl);
    setTmdbMsg("");
    hide(tmdbSaveAnyway);
    tmdbInput.classList.remove("focused");
    tmdbSave.classList.remove("focused");
    tmdbSaveAnyway.classList.remove("focused");
    tmdbCancel.classList.remove("focused");
    if (screen === "tmdbDialog") screen = "main";
    clearFocus();
    if (activeTab === "settings") {
      mainFocus = "content";
      if (!focusSettingById(keyDialogMode === "tmdb" ? "tmdbKey" : "traktStatus")) focusMainContent();
    }
  }

  function tmdbDialogOnOk() {
    if (tmdbFocus === "save" || tmdbFocus === "input") {
      submitTmdbKey(false);
    } else if (tmdbFocus === "saveAnyway") {
      submitTmdbKey(true);
    } else if (tmdbFocus === "cancel") {
      closeTmdbDialog();
    }
  }

  function showTmdbNetworkError() {
    setTmdbMsg("No se pudo comprobar la clave. Revisa la conexión.");
    show(tmdbSaveAnyway);
    focusTmdbButton("saveAnyway");
  }

  function persistTmdbKey(key) {
    tmdbBusy = false;
    tmdbCheckToken++;
    var saved = safeSet(Tmdb.KEY_STORAGE, key);
    if (!saved) {
      setTmdbMsg("No se pudo guardar la clave en este dispositivo.");
      focusTmdbInput();
      return;
    }
    tmdbInput.value = "";
    hide(tmdbDialogEl);
    setTmdbMsg("");
    hide(tmdbSaveAnyway);
    tmdbInput.classList.remove("focused");
    tmdbSave.classList.remove("focused");
    tmdbSaveAnyway.classList.remove("focused");
    tmdbCancel.classList.remove("focused");
    screen = "main";
    clearFocus();
    reloadCatalogAfterKeyChange();
    renderSettings("tmdbKey");
    focusSettingById("tmdbKey");
    showSettingsToast("Clave guardada ✓", 5000);
  }

  function submitTmdbKey(force) {
    if (tmdbBusy) return;
    if (keyDialogMode !== "tmdb") {
      submitTraktKey(force);
      return;
    }
    var key = String(tmdbInput.value || "").replace(/\s+/g, "");
    if (!key) {
      setTmdbMsg("Escribe la clave de TMDB.");
      hide(tmdbSaveAnyway);
      focusTmdbInput();
      return;
    }
    if (force) {
      persistTmdbKey(key);
      return;
    }
    tmdbBusy = true;
    var token = ++tmdbCheckToken;
    setTmdbMsg("Comprobando…");
    hide(tmdbSaveAnyway);
    var url = "https://api.themoviedb.org/3/configuration?api_key=" + encodeURIComponent(key);
    Official.fetchWithTimeout(url, { method: "GET", cache: "no-store" }, 12000).then(function (resp) {
      if (token !== tmdbCheckToken || screen !== "tmdbDialog") return;
      var status = resp && typeof resp.status === "number" ? resp.status : 0;
      if (status === 200) {
        tmdbBusy = false;
        persistTmdbKey(key);
      } else if (status === 401) {
        tmdbBusy = false;
        setTmdbMsg("La clave de TMDB no es válida.");
        hide(tmdbSaveAnyway);
        focusTmdbInput();
      } else {
        tmdbBusy = false;
        showTmdbNetworkError();
      }
    }, function () {
      if (token !== tmdbCheckToken || screen !== "tmdbDialog") return;
      tmdbBusy = false;
      showTmdbNetworkError();
    });
  }

  function clearTmdbKey() {
    safeRemove(Tmdb.KEY_STORAGE);
    invalidateCatalog();
    if (isCatalogTab(activeTab)) {
      activateCatalogTab(activeTab);
    }
    renderSettings("tmdbKey");
    focusSettingById("tmdbKey");
    showSettingsToast("Clave borrada", 3000);
  }

  // ---------- Trakt: clave de la aplicación ----------

  function submitTraktKey(force) {
    var value = String(tmdbInput.value || "").replace(/\s+/g, "");
    hide(tmdbSaveAnyway);
    if (!value) {
      setTmdbMsg(keyDialogMode === "traktId" ? "Escribe el Client ID." : "Escribe el Client Secret.");
      focusTmdbInput();
      return;
    }
    if (keyDialogMode === "traktSecret") {
      var saved = Trakt.saveAppKey(traktNewId, value);
      if (!saved) {
        setTmdbMsg("No se pudo guardar la clave en este dispositivo.");
        focusTmdbInput();
        return;
      }
      closeTmdbDialog();
      renderSettings("traktStatus");
      // El Client Secret solo se puede comprobar conectando la cuenta.
      startTraktConnect();
      return;
    }
    if (force) {
      traktNewId = value;
      openKeyDialog("traktSecret");
      tmdbDialogDesc.textContent = "Ahora escribe el Client Secret de la misma aplicación.";
      return;
    }
    tmdbBusy = true;
    var token = ++tmdbCheckToken;
    setTmdbMsg("Comprobando…");
    Trakt.requestDeviceCode(value).then(function () {
      if (token !== tmdbCheckToken || screen !== "tmdbDialog") return;
      traktNewId = value;
      openKeyDialog("traktSecret");
    }, function (err) {
      if (token !== tmdbCheckToken || screen !== "tmdbDialog") return;
      tmdbBusy = false;
      if (err && err.status >= 400 && err.status < 500 && err.status !== 429) {
        setTmdbMsg("Trakt no reconoce ese Client ID (" + value.length + " caracteres escritos). Revísalo.");
        focusTmdbInput();
      } else {
        showTmdbNetworkError();
      }
    });
  }

  function clearTraktKey() {
    Trakt.clearAppKey();
    renderSettings("traktStatus");
    showSettingsToast("Clave de Trakt borrada", 3000);
  }

  // ---------- Trakt: conexión ----------

  function finishTraktFlow() {
    if (traktFlow) clearTimeout(traktFlow.timer);
    traktFlow = null;
    hide(traktCodeEl);
    traktUserCodeEl.textContent = "";
    traktCodeCancel.classList.remove("focused");
    if (screen === "traktCode") screen = "main";
    clearFocus();
  }

  function cancelTraktFlow() {
    finishTraktFlow();
    if (activeTab === "settings") {
      mainFocus = "content";
      focusSettingById("traktStatus");
    }
  }

  function startTraktConnect() {
    if (traktFlow || rdFlow || adFlow) return;
    var flow = { timer: null, failures: 0, interval: 5000, deadline: 0, code: "" };
    traktFlow = flow;
    Trakt.requestDeviceCode().then(function (data) {
      if (traktFlow !== flow) return;
      flow.code = data.device_code;
      flow.interval = Math.max(5, Number(data.interval) || 5) * 1000;
      flow.deadline = Date.now() + (Number(data.expires_in) || 600) * 1000;
      traktUserCodeEl.textContent = String(data.user_code);
      if (data.verification_url) document.getElementById("traktCodeUrl").textContent = String(data.verification_url);
      traktCodeStatus.textContent = "Esperando autorización…";
      show(traktCodeEl);
      screen = "traktCode";
      clearFocus();
      traktCodeCancel.classList.add("focused");
      try { traktCodeCancel.focus(); } catch (e) {}
      flow.timer = setTimeout(function () { pollTraktFlow(flow); }, flow.interval);
    }, function (err) {
      if (traktFlow !== flow) return;
      traktFlow = null;
      showSettingsToast(err && (err.status === 401 || err.status === 403)
        ? "Trakt no reconoce la clave. Cámbiala en «Cambiar clave de Trakt»."
        : "No se pudo iniciar la conexión con Trakt. Revisa la conexión.", 7000);
    });
  }

  function pollTraktFlow(flow) {
    if (traktFlow !== flow) return;
    if (Date.now() >= flow.deadline) {
      traktCodeStatus.textContent = "El código ha caducado. Vuelve a intentarlo.";
      return;
    }
    function again() {
      flow.timer = setTimeout(function () { pollTraktFlow(flow); }, flow.interval);
    }
    Trakt.pollDeviceToken(flow.code).then(function (res) {
      if (traktFlow !== flow) return;
      if (res.state === "connected") {
        var session = Trakt.saveSession(res.tokens, res.username);
        if (!session) {
          traktCodeStatus.textContent = "No se pudo guardar la sesión de Trakt.";
          return;
        }
        finishTraktFlow();
        mainFocus = "content";
        renderSettings("traktStatus");
        showSettingsToast("Conectado como " + (session.username || "usuario"), 5000);
        loadTrakt();
      } else if (res.state === "pending") {
        flow.failures = 0;
        again();
      } else if (res.state === "slow") {
        flow.interval += 5000;
        again();
      } else if (res.state === "expired") {
        traktCodeStatus.textContent = "El código ha caducado. Vuelve a intentarlo.";
      } else if (res.state === "denied") {
        traktCodeStatus.textContent = "Has rechazado la conexión en Trakt.";
      } else if (res.status >= 500 && ++flow.failures < DEBRID_POLL_MAX_FAILURES) {
        again();
      } else {
        traktCodeStatus.textContent = res.status === 401 || res.status === 403
          ? "Trakt no acepta la clave. Revisa el Client Secret en «Cambiar clave de Trakt»."
          : "No se pudo completar la conexión con Trakt (" + res.status + ").";
      }
    }, function () {
      if (traktFlow !== flow) return;
      if (++flow.failures < DEBRID_POLL_MAX_FAILURES) again();
      else traktCodeStatus.textContent = "No se pudo comprobar la autorización con Trakt. Vuelve a intentarlo.";
    });
  }

  function forgetTraktData() {
    traktSeq++;
    traktRows = [];
    traktResume = {};
    traktListed = null;
    traktLoadedAt = 0;
    traktDirty = false;
    showTraktRows();
  }

  function disconnectTrakt() {
    Trakt.disconnect();
    forgetTraktData();
    renderSettings("traktStatus");
    showSettingsToast("Trakt desconectado.", 3000);
  }

  // ---------- Trakt: filas de Inicio ----------

  function traktListKey(mediaType, id) {
    return mediaType + ":" + id;
  }

  /** Vuelve a cargar si se ha visto algo o si los datos ya son viejos. */
  function refreshTrakt() {
    if (traktDirty || Date.now() - traktLoadedAt > TRAKT_RELOAD_MS) loadTrakt();
  }

  function loadTrakt() {
    var key = getTmdbKey();
    if (!Trakt.getSession() || !key) return;
    var seq = ++traktSeq;
    var firstLoad = !traktLoadedAt;
    traktDirty = false;
    traktLoadedAt = Date.now();
    // Primero termina de enviarse lo último que se ha visto.
    Trakt.whenSent().then(function () {
      return Promise.all([Trakt.fetchPlayback(), Trakt.fetchWatchlist()]);
    }).then(function (res) {
      if (seq !== traktSeq) return null;
      traktResume = {};
      res[0].forEach(function (p) { traktResume[Trakt.keyOf(p)] = p.percent; });
      traktListed = {};
      res[1].forEach(function (p) { traktListed[traktListKey(p.mediaType, p.id)] = true; });
      updateDetailList();
      // De cada serie, solo el último episodio que se dejó a medias.
      var seen = {};
      var playback = res[0].filter(function (p) {
        var id = traktListKey(p.mediaType, p.id);
        if (seen[id]) return false;
        seen[id] = true;
        return true;
      });
      return Promise.all([traktItems(key, playback, true), traktItems(key, res[1], false)]);
    }).then(function (items) {
      if (!items || seq !== traktSeq) return;
      traktRows = [
        { id: "trakt_continue", title: "Continuar viendo", style: "normal", items: items[0] },
        { id: "trakt_watchlist", title: "Mi lista de Trakt", style: "normal", items: items[1] }
      ].filter(function (row) { return row.items.length > 0; });
      showTraktRows();
    }).then(null, function (err) {
      if (seq !== traktSeq) return;
      if (!Trakt.getSession()) {
        forgetTraktData();
        if (activeTab === "settings") renderSettings();
        showSettingsToast("La sesión de Trakt ha caducado. Vuelve a conectarla en Ajustes.", 7000);
        return;
      }
      traktDirty = true;
      if (firstLoad) showSettingsToast("No se pudo cargar Trakt" + (err && err.status ? " (" + err.status + ")" : "") + ".", 5000);
    });
  }

  /** Título y póster de TMDB para lo que devuelve Trakt. Lo que TMDB no conozca se omite. */
  function traktItems(key, refs, withResume) {
    return Tmdb.mapLimit(refs.slice(0, TRAKT_ROW_MAX), 6, function (ref) {
      return Tmdb.fetchDetails(key, ref.mediaType, ref.id, { timeoutMs: 15000 }).then(function (data) {
        var item = Tmdb.normalizeItem(data, ref.mediaType);
        if (item && withResume) item.resume = ref;
        return item;
      }, function () { return null; });
    }).then(function (items) {
      return items.filter(function (item) { return !!item; });
    });
  }

  /** Repinta Inicio si se está viendo; si no, se pintará al volver. */
  function showTraktRows() {
    if (screen !== "main" || activeTab !== "home" || catalogUiMode !== "rows" || !catalogCache.home) return;
    showCatalogRows(catalogCache.home.rows, "home");
  }

  /** Las filas de Trakt aparecen y cambian: el foco sigue en el mismo título y no en la misma posición. */
  function keepHomePosition(rows) {
    var pos = catalogPos.home;
    var old = homeShownRows && homeShownRows[pos.r];
    homeShownRows = rows;
    traktShownRows = traktRows;
    if (!old || (pos.r === 0 && pos.c === 0)) return;
    for (var r = 0; r < rows.length; r++) {
      if (rows[r].id !== old.id) continue;
      var item = old.items[pos.c];
      var c = pos.c;
      for (var i = 0; item && i < rows[r].items.length; i++) {
        if (rows[r].items[i].id === item.id && rows[r].items[i].mediaType === item.mediaType) c = i;
      }
      catalogPos.home = { r: r, c: c };
      return;
    }
    catalogPos.home = { r: 0, c: 0 };
  }

  // ---------- Trakt: progreso ----------

  function streamPercent() {
    var dur = video.duration;
    if (!(dur > 0) || !isFinite(dur)) return 0;
    return Math.min(100, (video.currentTime / dur) * 100);
  }

  function traktPlaying() {
    if (!traktWatching || traktWatching.playing) return;
    traktWatching.playing = true;
    traktWatching.seen = true;
    Trakt.scrobble("start", traktWatching.ref, streamPercent());
  }

  /** Pausa (o app en segundo plano, con keepalive). */
  function traktPaused(keepalive) {
    if (!traktWatching || !traktWatching.playing) return;
    traktWatching.playing = false;
    var percent = streamPercent();
    if (percent < Trakt.MIN_PERCENT) return;
    Trakt.scrobble("pause", traktWatching.ref, percent, keepalive);
  }

  /** Deja de verse, a medias o terminado. Se llama antes de soltar el vídeo, que borra la posición. */
  function traktStopped(percent) {
    var watching = traktWatching;
    traktWatching = null;
    if (!watching || !watching.seen) return;
    if (percent === undefined) percent = streamPercent();
    if (percent < Trakt.MIN_PERCENT) return;
    var key = Trakt.keyOf(watching.ref);
    if (percent >= Trakt.WATCHED_PERCENT) delete traktResume[key];
    else traktResume[key] = percent;
    traktDirty = true;
    Trakt.scrobble("stop", watching.ref, percent);
  }

  // ---------- Trakt: botón de la lista en la ficha ----------

  function updateDetailList() {
    if (!detailItem) { hide(detailList); return; }
    var localIn = !!(window.MiRinconWatchlist && window.MiRinconWatchlist.has(detailItem.mediaType, detailItem.id));
    var traktIn = !!(Trakt.getSession() && traktListed && traktListed[traktListKey(detailItem.mediaType, detailItem.id)]);
    var listed = localIn || traktIn;
    detailList.textContent = listed ? "✓ En mi lista" : "+ Mi lista";
    show(detailList);
  }

  function toggleDetailList() {
    if (!detailItem || traktListBusy) return;
    var add = true;
    if (window.MiRinconWatchlist) {
      add = window.MiRinconWatchlist.toggle(detailItem);
    }
    updateDetailList();
    if (!Trakt.getSession() || !traktListed) {
      if (screen === "detail") showDetailMessage(add ? "Añadido a Mi lista." : "Quitado de Mi lista.");
      return;
    }
    var key = traktListKey(detailItem.mediaType, detailItem.id);
    traktListBusy = true;
    Trakt.setWatchlisted(detailItem.mediaType, detailItem.id, add).then(function () {
      traktListBusy = false;
      traktDirty = true;
      if (traktListed) {
        if (add) traktListed[key] = true;
        else delete traktListed[key];
      }
      updateDetailList();
      if (screen === "detail") showDetailMessage(add ? "Añadida a tu lista de Trakt." : "Quitada de tu lista de Trakt.");
    }, function (err) {
      traktListBusy = false;
      updateDetailList();
      if (screen !== "detail") return;
      showDetailMessage(err && err.status === 404 ? "Trakt no conoce este título."
        : "No se pudo cambiar tu lista de Trakt" + (err && err.status ? " (" + err.status + ")" : "") + ".");
    });
  }

  function focusDetailList() {
    detailFocus = "list";
    clearFocus();
    detailList.classList.add("focused");
    try { detailList.focus(); } catch (e) {}
    scrollDetailTo(detailList);
  }

  // ---------- Real-Debrid: flujo de código de dispositivo ----------

  function clearFlowTimers(flow) {
    if (!flow) return;
    if (flow.timer) {
      clearTimeout(flow.timer);
      flow.timer = null;
    }
    if (flow.expireTimer) {
      clearTimeout(flow.expireTimer);
      flow.expireTimer = null;
    }
    if (flow.connectTimer) {
      clearTimeout(flow.connectTimer);
      flow.connectTimer = null;
    }
  }

  function showRdOverlay(codeData) {
    rdUserCodeEl.textContent = String(codeData.user_code || "");
    rdCodeStatus.textContent = "Esperando autorización…";
    show(rdCodeEl);
    screen = "rdCode";
    clearFocus();
    rdCodeCancel.classList.add("focused");
    try { rdCodeCancel.focus(); } catch (e) {}
  }

  function finishRdFlow() {
    if (rdFlow) {
      rdFlow.cancelled = true;
      rdFlow.done = true;
      clearFlowTimers(rdFlow);
      rdFlow = null;
    }
    if (rdCodeEl) hide(rdCodeEl);
    if (rdUserCodeEl) rdUserCodeEl.textContent = "";
    if (rdCodeStatus) rdCodeStatus.textContent = "";
    if (rdCodeCancel) rdCodeCancel.classList.remove("focused");
    if (screen === "rdCode") screen = "main";
    clearFocus();
  }

  function showRdExpired(flow) {
    if (!flow || flow.cancelled || flow.done || rdFlow !== flow) return;
    flow.done = true;
    clearFlowTimers(flow);
    rdCodeStatus.textContent = "El código ha caducado. Vuelve a intentarlo.";
  }

  function showRdError(flow, message) {
    if (!flow || flow.cancelled || flow.done || rdFlow !== flow) return;
    flow.done = true;
    clearFlowTimers(flow);
    rdCodeStatus.textContent = message;
  }

  function failRdStart(flow, message) {
    if (!flow || flow.cancelled || rdFlow !== flow) return;
    flow.cancelled = true;
    clearFlowTimers(flow);
    rdFlow = null;
    showSettingsToast(message, 7000);
  }

  function scheduleRdPoll(flow) {
    if (!flow || flow.cancelled || flow.done || rdFlow !== flow) return;
    if (Date.now() >= flow.deadline) {
      showRdExpired(flow);
      return;
    }
    var wait = Math.min(flow.interval, Math.max(500, flow.deadline - Date.now()));
    flow.timer = setTimeout(function () { pollRdFlow(flow); }, wait);
  }

  function registerRdFailure(flow, message) {
    if (!flow || flow.cancelled || flow.done || rdFlow !== flow) return;
    flow.failCount = (flow.failCount || 0) + 1;
    if (flow.failCount >= DEBRID_POLL_MAX_FAILURES) {
      showRdError(flow, message);
      return;
    }
    scheduleRdPoll(flow);
  }

  function completeRdConnect(flow, creds) {
    if (!flow || flow.cancelled || flow.done || rdFlow !== flow) return;
    var clientId = creds.client_id;
    var clientSecret = creds.client_secret;
    rdCodeStatus.textContent = "Conectando…";
    if (flow.expireTimer) {
      clearTimeout(flow.expireTimer);
      flow.expireTimer = null;
    }
    if (flow.connectTimer) clearTimeout(flow.connectTimer);
    flow.connectTimer = setTimeout(function () {
      showRdError(flow, "No se pudo completar la conexión con Real-Debrid. Vuelve a intentarlo.");
    }, DEBRID_CONNECT_TIMEOUT_MS);
    Rd.exchangeDeviceCode(clientId, clientSecret, flow.deviceCode).then(function (tokens) {
      if (flow.cancelled || flow.done || rdFlow !== flow) return null;
      if (!tokens || !tokens.access_token) throw new Error("token");
      return Promise.resolve().then(function () {
        return Rd.fetchUser(tokens.access_token);
      }).then(function (user) {
        return user || null;
      }, function () {
        return null;
      }).then(function (user) {
        if (flow.cancelled || flow.done || rdFlow !== flow) return;
        var session = Rd.buildSession(clientId, clientSecret, tokens, user);
        if (!Rd.saveSession(session)) {
          showRdError(flow, "No se pudo guardar la sesión de Real-Debrid.");
          return;
        }
        finishRdFlow();
        syncDebridPrimaryStorage();
        renderSettings("rdStatus");
        focusSettingById("rdStatus");
        showSettingsToast("Conectado como " + (session.username || "usuario"), 5000);
      });
    }, function () {
      showRdError(flow, "No se pudo completar la conexión con Real-Debrid. Vuelve a intentarlo.");
    }).then(null, function () {
      showRdError(flow, "No se pudo completar la conexión con Real-Debrid. Vuelve a intentarlo.");
    });
  }

  function pollRdFlow(flow) {
    if (!flow || flow.cancelled || flow.done || rdFlow !== flow) return;
    flow.timer = null;
    if (Date.now() >= flow.deadline) {
      showRdExpired(flow);
      return;
    }
    Rd.checkDeviceCredentials(flow.deviceCode).then(function (res) {
      if (!flow || flow.cancelled || flow.done || rdFlow !== flow) return;
      if (res && res.authorized && res.credentials) {
        completeRdConnect(flow, res.credentials);
        return;
      }
      if (res && typeof res.status === "number" && res.status >= 500) {
        registerRdFailure(flow, "No se pudo comprobar la autorización con Real-Debrid. Vuelve a intentarlo.");
        return;
      }
      flow.failCount = 0;
      scheduleRdPoll(flow);
    }, function () {
      if (!flow || flow.cancelled || flow.done || rdFlow !== flow) return;
      registerRdFailure(flow, "No se pudo comprobar la autorización con Real-Debrid. Vuelve a intentarlo.");
    });
  }

  function startRdConnect() {
    if (!Rd || rdFlow || adFlow || traktFlow) return;
    var flow = {
      cancelled: false,
      done: false,
      timer: null,
      expireTimer: null,
      connectTimer: null,
      deadline: 0,
      interval: 5000,
      failCount: 0,
      deviceCode: ""
    };
    rdFlow = flow;
    // No se exige que el arranque inicial del proxy funcione: apiRequest usará
    // el comando Luna "request" o el fetch directo como alternativas.
    Rd.requestDeviceCode().then(function (codeData) {
      if (flow.cancelled || rdFlow !== flow) return;
      if (!codeData || !codeData.device_code || !codeData.user_code) {
        failRdStart(flow, "No se pudo iniciar la conexión con Real-Debrid. Revisa la conexión.");
        return;
      }
      flow.deviceCode = String(codeData.device_code);
      var intervalSec = parseInt(codeData.interval, 10);
      if (isNaN(intervalSec) || intervalSec < 1) intervalSec = 5;
      flow.interval = intervalSec * 1000;
      var expiresSec = parseInt(codeData.expires_in, 10);
      if (isNaN(expiresSec) || expiresSec < 1) expiresSec = 600;
      flow.deadline = Date.now() + expiresSec * 1000;
      showRdOverlay(codeData);
      flow.expireTimer = setTimeout(function () { showRdExpired(flow); }, expiresSec * 1000);
      flow.timer = setTimeout(function () { pollRdFlow(flow); }, flow.interval);
    }, function (err) {
      if (flow.cancelled || rdFlow !== flow) return;
      if (err && err.code === "no_service") failRdStart(flow, RD_NO_SERVICE_TEXT);
      else failRdStart(flow, "No se pudo iniciar la conexión con Real-Debrid. Revisa la conexión.");
    });
  }

  function cancelRdFlow() {
    finishRdFlow();
    if (activeTab === "settings") {
      mainFocus = "content";
      if (!focusSettingById("rdConnect")) focusSettingById("rdStatus");
    }
  }

  function disconnectRd() {
    if (!Rd) return;
    Rd.clearSession();
    syncDebridPrimaryStorage();
    renderSettings("rdStatus");
    focusSettingById("rdStatus");
    showSettingsToast("Real-Debrid desconectado.", 3000);
  }

  // ---------- AllDebrid: flujo de PIN ----------

  function showAdOverlay(pinData) {
    adUserCodeEl.textContent = String(pinData.pin || "");
    adCodeStatus.textContent = "Esperando autorización…";
    show(adCodeEl);
    screen = "adCode";
    clearFocus();
    adCodeCancel.classList.add("focused");
    try { adCodeCancel.focus(); } catch (e) {}
  }

  function finishAdFlow() {
    if (adFlow) {
      adFlow.cancelled = true;
      adFlow.done = true;
      clearFlowTimers(adFlow);
      adFlow = null;
    }
    if (adCodeEl) hide(adCodeEl);
    if (adUserCodeEl) adUserCodeEl.textContent = "";
    if (adCodeStatus) adCodeStatus.textContent = "";
    if (adCodeCancel) adCodeCancel.classList.remove("focused");
    if (screen === "adCode") screen = "main";
    clearFocus();
  }

  function showAdExpired(flow) {
    if (!flow || flow.cancelled || flow.done || adFlow !== flow) return;
    flow.done = true;
    clearFlowTimers(flow);
    adCodeStatus.textContent = "El PIN ha caducado. Vuelve a intentarlo.";
  }

  function showAdError(flow, message) {
    if (!flow || flow.cancelled || flow.done || adFlow !== flow) return;
    flow.done = true;
    clearFlowTimers(flow);
    adCodeStatus.textContent = message;
  }

  function failAdStart(flow, message) {
    if (!flow || flow.cancelled || adFlow !== flow) return;
    flow.cancelled = true;
    clearFlowTimers(flow);
    adFlow = null;
    showSettingsToast(message, 7000);
  }

  function scheduleAdPoll(flow) {
    if (!flow || flow.cancelled || flow.done || adFlow !== flow) return;
    if (Date.now() >= flow.deadline) {
      showAdExpired(flow);
      return;
    }
    var wait = Math.min(flow.interval, Math.max(500, flow.deadline - Date.now()));
    flow.timer = setTimeout(function () { pollAdFlow(flow); }, wait);
  }

  function registerAdFailure(flow, message) {
    if (!flow || flow.cancelled || flow.done || adFlow !== flow) return;
    flow.failCount = (flow.failCount || 0) + 1;
    if (flow.failCount >= DEBRID_POLL_MAX_FAILURES) {
      showAdError(flow, message);
      return;
    }
    scheduleAdPoll(flow);
  }

  function completeAdConnect(flow, apikey) {
    if (!flow || flow.cancelled || flow.done || adFlow !== flow) return;
    adCodeStatus.textContent = "Conectando…";
    if (flow.expireTimer) {
      clearTimeout(flow.expireTimer);
      flow.expireTimer = null;
    }
    if (flow.connectTimer) clearTimeout(flow.connectTimer);
    flow.connectTimer = setTimeout(function () {
      showAdError(flow, "No se pudo completar la conexión con AllDebrid. Vuelve a intentarlo.");
    }, DEBRID_CONNECT_TIMEOUT_MS);
    Ad.fetchUser(apikey).then(function (user) {
      return user || null;
    }, function () {
      return null;
    }).then(function (user) {
      if (flow.cancelled || flow.done || adFlow !== flow) return;
      var session = Ad.buildSession(apikey, user);
      if (!Ad.saveSession(session)) {
        showAdError(flow, "No se pudo guardar la sesión de AllDebrid.");
        return;
      }
      finishAdFlow();
      syncDebridPrimaryStorage();
      renderSettings("adStatus");
      focusSettingById("adStatus");
      showSettingsToast("Conectado como " + (session.username || "usuario"), 5000);
    }).then(null, function () {
      showAdError(flow, "No se pudo completar la conexión con AllDebrid. Vuelve a intentarlo.");
    });
  }

  function pollAdFlow(flow) {
    if (!flow || flow.cancelled || flow.done || adFlow !== flow) return;
    flow.timer = null;
    if (Date.now() >= flow.deadline) {
      showAdExpired(flow);
      return;
    }
    Ad.checkPin(flow.pin, flow.check).then(function (res) {
      if (!flow || flow.cancelled || flow.done || adFlow !== flow) return;
      if (!res) {
        registerAdFailure(flow, "No se pudo comprobar el PIN de AllDebrid. Vuelve a intentarlo.");
        return;
      }
      if (res.expired || res.code === "PIN_EXPIRED" || res.code === "PIN_EXPIRATION") {
        showAdExpired(flow);
        return;
      }
      if (res.code === "PIN_INVALID") {
        showAdError(flow, "El PIN no es válido. Vuelve a intentarlo.");
        return;
      }
      if (res.code) {
        showAdError(flow, "No se pudo comprobar el PIN (" + String(res.code) + "). Vuelve a intentarlo.");
        return;
      }
      if (res.activated && res.apikey) {
        completeAdConnect(flow, res.apikey);
        return;
      }
      if (typeof res.status === "number" && res.status >= 400) {
        registerAdFailure(flow, "No se pudo comprobar el PIN de AllDebrid. Vuelve a intentarlo.");
        return;
      }
      flow.failCount = 0;
      scheduleAdPoll(flow);
    }, function () {
      if (!flow || flow.cancelled || flow.done || adFlow !== flow) return;
      registerAdFailure(flow, "No se pudo comprobar el PIN de AllDebrid. Vuelve a intentarlo.");
    });
  }

  function startAdConnect() {
    if (!Ad || adFlow || rdFlow || traktFlow) return;
    var flow = {
      cancelled: false,
      done: false,
      timer: null,
      expireTimer: null,
      connectTimer: null,
      deadline: 0,
      interval: 5000,
      failCount: 0,
      pin: "",
      check: ""
    };
    adFlow = flow;
    // No se exige que el arranque inicial del proxy funcione: apiRequest usará
    // el comando Luna "request" o el fetch directo como alternativas.
    Ad.requestPin().then(function (pinData) {
      if (flow.cancelled || adFlow !== flow) return;
      if (!pinData || !pinData.pin || !pinData.check) {
        failAdStart(flow, "No se pudo iniciar la conexión con AllDebrid. Revisa la conexión.");
        return;
      }
      flow.pin = String(pinData.pin);
      flow.check = String(pinData.check);
      flow.interval = 5000;
      var expiresSec = parseInt(pinData.expires_in, 10);
      if (isNaN(expiresSec) || expiresSec < 1) expiresSec = 600;
      flow.deadline = Date.now() + expiresSec * 1000;
      showAdOverlay(pinData);
      flow.expireTimer = setTimeout(function () { showAdExpired(flow); }, expiresSec * 1000);
      flow.timer = setTimeout(function () { pollAdFlow(flow); }, flow.interval);
    }, function (err) {
      if (flow.cancelled || adFlow !== flow) return;
      if (err && err.code === "no_service") failAdStart(flow, AD_NO_SERVICE_TEXT);
      else failAdStart(flow, "No se pudo iniciar la conexión con AllDebrid. Revisa la conexión.");
    });
  }

  function cancelAdFlow() {
    finishAdFlow();
    if (activeTab === "settings") {
      mainFocus = "content";
      if (!focusSettingById("adConnect")) focusSettingById("adStatus");
    }
  }

  function disconnectAd() {
    if (!Ad) return;
    Ad.clearSession();
    syncDebridPrimaryStorage();
    renderSettings("adStatus");
    focusSettingById("adStatus");
    showSettingsToast("AllDebrid desconectado.", 3000);
  }

  // ======================================================================
  //  Ficha de detalle
  // ======================================================================

  function formatDateEs(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
    if (!m) return "";
    return m[3] + "/" + m[2] + "/" + m[1];
  }

  function openDetail(item) {
    if (!item) return;
    if (item.mediaType === "person" && Parity) { Parity.openPersonScreen(item.id, item.title); return; }
    var p = catalogPos[activeTab] || { r: 0, c: 0 };
    detailOrigin = { tab: activeTab, r: p.r, c: p.c };
    detailItem = item;
    detailData = null;
    detailProviderNames = [];
    detailEpisodes = [];
    detailEpisodeEls = [];
    detailSeason = 1;
    detailSeasons = 1;
    detailEpisodeIndex = 0;
    detailResumeUsed = false;
    detailFocus = "sources";
    detailToken++;
    detailSeasonSeq++;
    var token = detailToken;
    screen = "detail";
    clearTimeout(detailMsgTimer);
    detailMsgTimer = null;
    hide(detailMsg);
    hide(detailError);
    hide(exitEl);
    hide(appEl);
    show(detailEl);
    clearFocus();
    hide(episodesWrap);
    hide(seasonBox);
    updateDetailList();
    detailBg.style.backgroundImage = "none";
    episodesEl.innerHTML = "";
    detailTitle.textContent = "";
    detailMeta.textContent = "";
    detailGenres.textContent = "";
    detailOverview.textContent = "";
    detailProviders.textContent = "";
    show(detailLoading);
    loadDetail(item, token);
  }

  function loadDetail(item, token) {
    var key = getTmdbKey();
    hide(detailError);
    show(detailLoading);
    if (!key) {
      showDetailError("Para ver los detalles necesitas añadir tu clave gratuita de TMDB en Ajustes.");
      return;
    }
    var detailPromise = Tmdb.fetchDetails(key, item.mediaType, item.id, { timeoutMs: 15000 });
    var providersPromise = Tmdb.fetchSpainFlatrateProviders(key, item.mediaType, item.id, { timeoutMs: 15000 })
      .then(function (names) { return names; }, function () { return []; });
    Promise.all([detailPromise, providersPromise]).then(function (res) {
      if (token !== detailToken) return;
      detailData = res[0] || {};
      detailProviderNames = res[1] || [];
      hide(detailLoading);
      renderDetail();
      if (item.mediaType === "tv") loadSeason(token, item.resume ? item.resume.season : 1);
      if (item.resume) {
        focusDetailPlay();
        return;
      }
      detailFocus = "sources";
      focusDetailSources();
    }, function (err) {
      if (token !== detailToken) return;
      hide(detailLoading);
      if (err && err.status === 401) showDetailError(INVALID_KEY_TEXT);
      else showDetailError("No se pudo cargar la ficha. Comprueba tu conexión a internet.");
    });
  }

  function showDetailError(msg) {
    hide(detailLoading);
    detailErrorText.textContent = msg;
    show(detailError);
  }

  function renderDetail() {
    if (!detailData || !detailItem) return;
    var d = detailData;
    var isTv = detailItem.mediaType === "tv";
    var title = d.title || d.name || detailItem.title || "Sin título";
    detailTitle.textContent = title;

    var meta = [];
    var date = d.release_date || d.first_air_date || detailItem.date || "";
    if (date && String(date).length >= 4) meta.push(String(date).slice(0, 4));
    var vote = typeof d.vote_average === "number" ? d.vote_average : detailItem.voteAverage;
    if (typeof vote === "number" && vote > 0) {
      meta.push("Nota TMDB: " + vote.toFixed(1).replace(".", ","));
    }
    if (isTv) {
      var seasons = typeof d.number_of_seasons === "number" && d.number_of_seasons > 0
        ? d.number_of_seasons
        : ((d.seasons && d.seasons.length) || 1);
      detailSeasons = seasons;
      meta.push(seasons === 1 ? "1 temporada" : seasons + " temporadas");
    } else if (typeof d.runtime === "number" && d.runtime > 0) {
      meta.push(d.runtime + " min");
    }
    detailMeta.textContent = meta.join(" · ");

    var genreNames = [];
    if (d.genres && typeof d.genres.length === "number") {
      for (var gi = 0; gi < d.genres.length; gi++) {
        if (d.genres[gi] && d.genres[gi].name) genreNames.push(String(d.genres[gi].name));
      }
    }
    detailGenres.textContent = genreNames.length ? genreNames.join(", ") : "Sin géneros";

    var overview = d.overview ? String(d.overview).trim() : "";
    detailOverview.textContent = overview ? overview : "Sin sinopsis disponible.";

    if (detailProviderNames.length) {
      detailProviders.textContent = "Dónde verla en España: " + detailProviderNames.join(", ");
    } else {
      detailProviders.textContent = "No consta en streaming por suscripción en España.";
    }

    var posterPath = d.poster_path || detailItem.posterPath || null;
    var poster = Tmdb.posterUrl(posterPath);
    detailPoster.onerror = function () {
      detailPoster.classList.add("hidden");
      detailPosterFallback.textContent = title;
      detailPosterFallback.classList.remove("hidden");
    };
    detailPosterFallback.classList.add("hidden");
    detailPoster.classList.remove("hidden");
    if (poster) {
      detailPoster.src = poster;
    } else {
      detailPoster.removeAttribute("src");
      detailPoster.classList.add("hidden");
      detailPosterFallback.textContent = title;
      detailPosterFallback.classList.remove("hidden");
    }
    var bgUrl = Tmdb.backdropUrl(d.backdrop_path || null) || poster;
    detailBg.style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : "none";

    updateDetailList();
    if (Parity) Parity.enrichDetail(detailItem, d);
    if (isTv) {
      show(seasonBox);
      show(episodesWrap);
      updateSeasonSelector();
      renderEpisodes();
    } else {
      hide(seasonBox);
      hide(episodesWrap);
      detailEpisodes = [];
      detailEpisodeEls = [];
      episodesEl.innerHTML = "";
    }
  }

  function updateSeasonSelector() {
    if (!detailItem || detailItem.mediaType !== "tv") return;
    seasonSelector.textContent = "Temporada " + detailSeason + " de " + detailSeasons;
  }

  function loadSeason(token, seasonNumber) {
    detailSeason = seasonNumber;
    detailEpisodes = [];
    detailEpisodeEls = [];
    var seq = ++detailSeasonSeq;
    updateSeasonSelector();
    show(episodesWrap);
    episodesTitle.textContent = "Episodios — Temporada " + detailSeason;
    episodesEl.innerHTML = "";
    episodesStatus.textContent = "Cargando episodios…";
    show(episodesStatus);
    if (detailFocus === "episode") focusDetailSeason();
    var key = getTmdbKey();
    if (!key || !detailItem) {
      hide(episodesStatus);
      return;
    }
    Tmdb.fetchSeasonEpisodes(key, detailItem.id, seasonNumber, { timeoutMs: 15000 }).then(function (eps) {
      if (token !== detailToken || seq !== detailSeasonSeq) return;
      detailEpisodes = eps || [];
      var resume = detailItem.resume;
      if (resume && resume.season === seasonNumber && !detailResumeUsed) {
        detailResumeUsed = true;
        for (var ri = 0; ri < detailEpisodes.length; ri++) {
          if (episodeNumberAt(ri) === resume.episode) detailEpisodeIndex = ri;
        }
      }
      hide(episodesStatus);
      renderEpisodes();
      if (detailFocus === "episode" && detailEpisodes.length) {
        if (detailEpisodeIndex >= detailEpisodes.length) detailEpisodeIndex = detailEpisodes.length - 1;
        if (detailEpisodeIndex < 0) detailEpisodeIndex = 0;
        focusDetailEpisode(detailEpisodeIndex);
      }
    }, function (err) {
      if (token !== detailToken || seq !== detailSeasonSeq) return;
      detailEpisodes = [];
      detailEpisodeEls = [];
      hide(episodesStatus);
      episodesEl.innerHTML = "";
      var msg = document.createElement("div");
      msg.className = "episodesError";
      msg.textContent = (err && err.status === 401) ? INVALID_KEY_TEXT : "No se pudieron cargar los episodios.";
      episodesEl.appendChild(msg);
      if (detailFocus === "episode") focusDetailSeason();
    });
  }

  function renderEpisodes() {
    episodesEl.innerHTML = "";
    detailEpisodeEls = [];
    episodesTitle.textContent = "Episodios — Temporada " + detailSeason;
    if (!detailEpisodes.length) {
      var empty = document.createElement("div");
      empty.className = "episodesStatus";
      empty.textContent = "No hay episodios disponibles para esta temporada.";
      episodesEl.appendChild(empty);
      return;
    }
    for (var i = 0; i < detailEpisodes.length; i++) {
      var ep = detailEpisodes[i];
      var epNumCheck = typeof ep.episodeNumber === "number" ? ep.episodeNumber : (i + 1);
      var isEpWatched = !!(window.MiRinconWatched && detailItem && window.MiRinconWatched.isEpisodeWatched(detailItem.id, detailSeason, epNumCheck));
      var hideSp = !!(window.MiRinconWatched && window.MiRinconWatched.isHideSpoilers() && !isEpWatched);
      var el = document.createElement("div");
      el.className = "episode focusable" + (isEpWatched ? " watched" : "");
      el.setAttribute("tabindex", "-1");
      el.setAttribute("data-index", String(i));
      var num = document.createElement("div");
      num.className = "epNum";
      var epNum = typeof ep.episodeNumber === "number" ? ep.episodeNumber : (i + 1);
      num.textContent = String(epNum);
      var info = document.createElement("div");
      info.className = "epInfo";
      var t = document.createElement("div");
      t.className = "epTitle";
      t.textContent = ep.name || ("Episodio " + epNum);
      var m = document.createElement("div");
      m.className = "epMeta";
      var fecha = formatDateEs(ep.airDate);
      m.textContent = fecha ? ("Fecha de emisión: " + fecha) : "Fecha de emisión no disponible";
      info.appendChild(t);
      info.appendChild(m);
      if (ep.overview) {
        var ov = document.createElement("div");
        ov.className = "epOverview" + (hideSp ? " epSpoilerBlur" : "");
        ov.textContent = hideSp ? "Sinopsis oculta para evitar spoilers." : ep.overview;
        info.appendChild(ov);
      }
      el.appendChild(num);
      el.appendChild(info);
      episodesEl.appendChild(el);
      detailEpisodeEls.push(el);
    }
  }

  function changeSeason(n) {
    if (n < 1) n = 1;
    if (n > detailSeasons) n = detailSeasons;
    if (n === detailSeason && detailEpisodes.length) return;
    loadSeason(detailToken, n);
    focusDetailSeason();
  }

  function scrollDetailTo(el) {
    if (!el) return;
    var c = detailScroll.getBoundingClientRect();
    var r = el.getBoundingClientRect();
    if (r.bottom > c.bottom - 90) detailScroll.scrollTop += (r.bottom - c.bottom + 90);
    else if (r.top < c.top + 20) detailScroll.scrollTop -= (c.top + 20 - r.top);
  }

  function focusDetailSources() {
    detailFocus = "sources";
    clearFocus();
    detailSources.classList.add("focused");
    try { detailSources.focus(); } catch (e) {}
    scrollDetailTo(detailSources);
  }

  function focusDetailPlay() {
    detailFocus = "play";
    clearFocus();
    detailPlay.classList.add("focused");
    try { detailPlay.focus(); } catch (e) {}
    scrollDetailTo(detailPlay);
  }

  function focusDetailSeason() {
    if (!seasonBox || seasonBox.classList.contains("hidden")) return;
    detailFocus = "season";
    clearFocus();
    seasonSelector.classList.add("focused");
    try { seasonSelector.focus(); } catch (e) {}
    scrollDetailTo(seasonSelector);
  }

  function focusDetailEpisode(index) {
    if (!detailEpisodeEls.length) {
      focusDetailSeason();
      return;
    }
    if (index < 0) index = 0;
    if (index >= detailEpisodeEls.length) index = detailEpisodeEls.length - 1;
    detailEpisodeIndex = index;
    detailFocus = "episode";
    clearFocus();
    var el = detailEpisodeEls[index];
    el.classList.add("focused");
    try { el.focus(); } catch (e) {}
    scrollDetailTo(el);
  }

  function showDetailMessage(text) {
    detailMsg.textContent = text;
    show(detailMsg);
    clearTimeout(detailMsgTimer);
    detailMsgTimer = setTimeout(function () { hide(detailMsg); }, 8000);
  }

  function moveDetail(dir) {
    if (!detailError.classList.contains("hidden")) return;
    if (!detailLoading.classList.contains("hidden")) return;
    if (detailFocus === "sources" || detailFocus === "play" || detailFocus === "list") {
      if (dir === "left" && detailFocus === "play") focusDetailSources();
      else if (dir === "left" && detailFocus === "list") focusDetailPlay();
      else if (dir === "right" && detailFocus === "play" && !detailList.classList.contains("hidden")) focusDetailList();
      else if (dir === "right" && detailFocus === "sources") focusDetailPlay();
      else if (dir === "down") {
        if (detailItem && detailItem.mediaType === "tv" && !seasonBox.classList.contains("hidden")) {
          focusDetailSeason();
        }
      }
    } else if (detailFocus === "season") {
      if (dir === "left") {
        if (detailSeason > 1) changeSeason(detailSeason - 1);
      } else if (dir === "right") {
        if (detailSeason < detailSeasons) changeSeason(detailSeason + 1);
      } else if (dir === "up") {
        focusDetailPlay();
      } else if (dir === "down") {
        if (detailEpisodes.length) focusDetailEpisode(0);
      }
    } else if (detailFocus === "episode") {
      if (dir === "up") {
        if (detailEpisodeIndex > 0) focusDetailEpisode(detailEpisodeIndex - 1);
        else focusDetailSeason();
      } else if (dir === "down") {
        if (detailEpisodeIndex < detailEpisodeEls.length - 1) focusDetailEpisode(detailEpisodeIndex + 1);
      }
    }
  }

  function detailOnOk() {
    if (!detailLoading.classList.contains("hidden")) return;
    if (!detailError.classList.contains("hidden")) {
      detailToken++;
      detailSeasonSeq++;
      loadDetail(detailItem, detailToken);
      return;
    }
    if (detailFocus === "sources") {
      openSources(false);
    } else if (detailFocus === "play") {
      openSources(true);
    } else if (detailFocus === "list") {
      toggleDetailList();
    } else if (detailFocus === "season") {
      if (detailSeason < detailSeasons) changeSeason(detailSeason + 1);
    } else if (detailFocus === "episode") {
      if (detailEpisodes.length && detailEpisodeIndex >= 0 && detailEpisodeIndex < detailEpisodes.length) {
        var ep = detailEpisodes[detailEpisodeIndex];
        openSources(false, detailSeason, episodeNumberAt(detailEpisodeIndex), ep && ep.name ? ep.name : "");
      }
    }
  }

  function closeDetail() {
    detailToken++;
    detailSeasonSeq++;
    clearTimeout(detailMsgTimer);
    detailMsgTimer = null;
    hide(detailEl);
    hide(detailError);
    hide(detailLoading);
    show(appEl);
    screen = "main";
    detailItem = null;
    detailData = null;
    clearFocus();
    activeTab = detailOrigin.tab;
    updateTabHighlight();
    subTitle.textContent = tabLabels[activeTab] || "";
    hide(catalogView);
    hide(tdtView);
    hide(settingsView);
    if (activeTab === "tdt") show(tdtView);
    else if (activeTab === "settings") show(settingsView);
    else show(catalogView);
    mainFocus = "content";
    if (isCatalogTab(activeTab)) {
      if (catalogUiMode === "rows" && catalogRows.length) {
        catalogPos[activeTab] = { r: detailOrigin.r, c: detailOrigin.c };
        focusCatalogCard(detailOrigin.r, detailOrigin.c);
        if (activeTab === "home") {
          // Lo que haya llegado de Trakt mientras se veía la ficha, y lo que se acaba de ver.
          if (traktShownRows !== traktRows) showTraktRows();
          refreshTrakt();
        }
      } else {
        activateCatalogTab(activeTab);
        focusMainContent();
      }
    } else {
      focusMainContent();
    }
  }

  // ======================================================================
  //  Lista de fuentes y resolución (fase 4)
  // ======================================================================

  function episodeNumberAt(index) {
    if (detailEpisodes && detailEpisodes.length && index >= 0 && index < detailEpisodes.length) {
      var ep = detailEpisodes[index];
      if (ep && typeof ep.episodeNumber === "number") return ep.episodeNumber;
    }
    return index + 1;
  }

  function selectedEpisodeInfo() {
    var season = detailSeason || 1;
    if (detailEpisodes && detailEpisodes.length) {
      var idx = detailEpisodeIndex;
      if (idx < 0 || idx >= detailEpisodes.length) idx = 0;
      var ep = detailEpisodes[idx];
      return {
        season: season,
        episode: episodeNumberAt(idx),
        name: ep && ep.name ? String(ep.name) : ""
      };
    }
    // Episodios aún sin cargar: el que se dejó a medias, si se viene de «Continuar viendo».
    var resume = detailItem && detailItem.resume;
    return { season: season, episode: resume && resume.season === season ? resume.episode : 1, name: "" };
  }

  /** Servicios debrid conectados, con el principal delante y el otro como respaldo. */
  function getDebridServicesOrder() {
    var hasRd = !!getRdSession();
    var hasAd = !!getAdSession();
    var hasTb = !!(window.MiRinconDebridExtra && window.MiRinconDebridExtra.getTorBoxKey());
    if (!hasRd && !hasAd && !hasTb) return [];
    var preferred = getDebridPrimary();
    var first = null;
    var second = null;
    if (preferred === "alldebrid" && hasAd) {
      first = "alldebrid";
      if (hasRd) second = "realdebrid";
    } else if (preferred === "realdebrid" && hasRd) {
      first = "realdebrid";
      if (hasAd) second = "alldebrid";
    } else if (hasRd) {
      first = "realdebrid";
      if (hasAd) second = "alldebrid";
    } else if (hasAd) {
      first = "alldebrid";
      if (hasRd) second = "realdebrid";
    }
    var order = [];
    if (first) order.push(first);
    if (second) order.push(second);
    if (window.MiRinconDebridExtra && window.MiRinconDebridExtra.getTorBoxKey() && order.indexOf("torbox") === -1) {
      order.push("torbox");
    }
    var backup = window.MiRinconDebridExtra ? window.MiRinconDebridExtra.getBackupDebrid() : "none";
    if (backup && backup !== "none" && order.indexOf(backup) === -1) order.push(backup);
    return order;
  }

  function updateSourcesFilterLabel() {
    if (!sourcesFilter) return;
    sourcesFilter.textContent = "Filtro: " + sourceLangLabel(sourceLang);
  }

  function setSourcesStatus(text) {
    if (!sourcesStatus) return;
    if (text) {
      sourcesStatus.textContent = text;
      show(sourcesStatus);
    } else {
      sourcesStatus.textContent = "";
      hide(sourcesStatus);
    }
  }

  function setSourcesMessage(text) {
    if (!sourcesMessage) return;
    if (text) {
      sourcesMessage.textContent = text;
      show(sourcesMessage);
    } else {
      sourcesMessage.textContent = "";
      hide(sourcesMessage);
    }
  }

  function focusSourcesFilter() {
    if (screen !== "sources") return;
    sourcesFocus = "filter";
    clearFocus();
    sourcesFilter.classList.add("focused");
    try { sourcesFilter.focus(); } catch (e) {}
  }

  function scrollSourceRowIntoView(el) {
    if (!el || !sourcesList) return;
    var viewRect = sourcesList.getBoundingClientRect();
    var elRect = el.getBoundingClientRect();
    if (elRect.bottom > viewRect.bottom - 18) {
      sourcesList.scrollTop += (elRect.bottom - viewRect.bottom + 18);
    } else if (elRect.top < viewRect.top + 18) {
      sourcesList.scrollTop -= (viewRect.top + 18 - elRect.top);
    }
  }

  function focusSourceRow(index) {
    if (screen !== "sources") return;
    if (!sourcesRowEls.length) {
      focusSourcesFilter();
      return;
    }
    if (index < 0) index = 0;
    if (index >= sourcesRowEls.length) index = sourcesRowEls.length - 1;
    sourcesIndex = index;
    sourcesFocus = "row";
    clearFocus();
    var el = sourcesRowEls[index];
    el.classList.add("focused");
    try { el.focus(); } catch (e) {}
    scrollSourceRowIntoView(el);
  }

  function buildSourceRow(src, index) {
    var row = document.createElement("div");
    row.className = "sourceRow focusable";
    row.setAttribute("tabindex", "-1");
    row.setAttribute("data-index", String(index));
    var top = document.createElement("div");
    top.className = "sourceRowTop";

    var quality = document.createElement("span");
    quality.className = "srcQuality";
    quality.textContent = src.quality || "Otra";
    top.appendChild(quality);

    var lang = document.createElement("span");
    lang.className = "srcLang";
    lang.textContent = (src.languages && src.languages.length) ? src.languages.join(" · ") : "Idioma no indicado";
    top.appendChild(lang);

    var size = document.createElement("span");
    size.className = "srcMeta";
    size.textContent = src.size ? ("💾 " + src.size) : "💾 —";
    top.appendChild(size);

    var seeds = document.createElement("span");
    seeds.className = "srcMeta";
    seeds.textContent = (typeof src.seeds === "number" && isFinite(src.seeds)) ? ("👤 " + src.seeds) : "👤 —";
    top.appendChild(seeds);

    if (src.badge) {
      var badge = document.createElement("span");
      badge.className = "srcBadge";
      badge.textContent = src.badge;
      top.appendChild(badge);
    }

    var riskLevel = Sources.riskOf(src);
    if (riskLevel) {
      var risk = document.createElement("span");
      risk.className = "srcBadge";
      risk.textContent = riskLevel > 1 ? "Poco compatible" : "Compatibilidad dudosa";
      top.appendChild(risk);
    }

    var name = document.createElement("div");
    name.className = "sourceName";
    name.textContent = src.filename || "Sin nombre";
    row.appendChild(top);
    row.appendChild(name);
    return row;
  }

  function renderSourcesForFilter(isInitial) {
    if (!sourcesContext) return;
    sourcesVisible = Sources.sortAndFilter(sourcesRaw, sourceLang);
    sourcesRowEls = [];
    sourcesList.innerHTML = "";
    updateSourcesFilterLabel();

    if (!sourcesVisible.length) {
      hide(sourcesList);
      sourcesIndex = 0;
      sourcesFocus = "filter";
      if (sourceLang === "spanish_only" && sourcesRaw.length) {
        sourcesMode = "empty";
        setSourcesStatus(NO_SPANISH_SOURCES_TEXT);
      } else {
        sourcesMode = "notice";
        setSourcesStatus(NO_SOURCES_TEXT);
      }
      focusSourcesFilter();
      if (isInitial) sourcesContext.autoPlay = false;
      return;
    }

    sourcesMode = "list";
    setSourcesStatus("");
    show(sourcesList);
    for (var i = 0; i < sourcesVisible.length; i++) {
      var row = buildSourceRow(sourcesVisible[i], i);
      sourcesList.appendChild(row);
      sourcesRowEls.push(row);
    }
    if (sourcesIndex < 0) sourcesIndex = 0;
    if (sourcesIndex >= sourcesVisible.length) sourcesIndex = 0;

    if (isInitial && sourcesContext.autoPlay) {
      sourcesContext.autoPlay = false;
      focusSourceRow(0);
      playSource(sourcesVisible[0], 0);
      return;
    }
    if (isInitial) {
      focusSourceRow(0);
      return;
    }
    if (sourcesFocus === "row" && sourcesRowEls.length) {
      focusSourceRow(Math.min(sourcesIndex, sourcesRowEls.length - 1));
    } else {
      focusSourcesFilter();
    }
  }

  function runSourcesSearch() {
    if (!sourcesContext) return;
    var ctx = sourcesContext;
    var token = ++sourcesToken;
    sourcesMode = "loading";
    sourcesRaw = [];
    sourcesVisible = [];
    sourcesRowEls = [];
    sourcesList.innerHTML = "";
    sourcesIndex = 0;
    hide(sourcesList);
    setSourcesMessage("");
    updateSourcesFilterLabel();
    setSourcesStatus(SEARCHING_SOURCES_TEXT);
    focusSourcesFilter();

    function failSources(err) {
      if (token !== sourcesToken || screen !== "sources") return;
      sourcesMode = "error";
      hide(sourcesList);
      if (err && err.status === 401) {
        setSourcesStatus(INVALID_KEY_TEXT + " Pulsa OK para reintentar.");
      } else {
        setSourcesStatus(SOURCES_NETWORK_ERROR_TEXT);
      }
      focusSourcesFilter();
    }

    var key = getTmdbKey();
    if (!key) {
      sourcesMode = "notice";
      setSourcesStatus("Para buscar fuentes necesitas añadir tu clave gratuita de TMDB en Ajustes.");
      focusSourcesFilter();
      return;
    }

    Tmdb.fetchExternalIds(key, ctx.mediaType, ctx.tmdbId, { timeoutMs: 15000 }).then(function (imdbId) {
      if (token !== sourcesToken || screen !== "sources") return null;
      if (!imdbId) {
        sourcesMode = "notice";
        setSourcesStatus(NO_IMDB_TEXT);
        hide(sourcesList);
        focusSourcesFilter();
        return null;
      }
      var url = Sources.torrentioUrl(ctx.mediaType, imdbId, ctx.season, ctx.episode);
      return Sources.fetchTorrentioStreams(url, { timeoutMs: SOURCE_FETCH_TIMEOUT_MS }).then(function (streams) {
        if (token !== sourcesToken || screen !== "sources") return;
        sourcesRaw = Sources.parseStreams(streams);
        if (!sourcesRaw.length) {
          sourcesMode = "notice";
          hide(sourcesList);
          setSourcesStatus(NO_SOURCES_TEXT);
          focusSourcesFilter();
          return;
        }
        renderSourcesForFilter(true);
      });
    }).then(null, failSources);
  }

  function openSources(autoPlay, epSeason, epEpisode, epName) {
    if (screen !== "detail" || !detailItem || !detailData) return;
    var isTv = detailItem.mediaType === "tv";
    var title = detailData.title || detailData.name || detailItem.title || "Sin título";
    var season = 0;
    var episode = 0;
    var episodeName = "";
    if (isTv) {
      if (typeof epSeason === "number" && typeof epEpisode === "number") {
        season = epSeason;
        episode = epEpisode;
        episodeName = epName ? String(epName) : "";
      } else {
        var sel = selectedEpisodeInfo();
        season = sel.season;
        episode = sel.episode;
        episodeName = sel.name;
      }
    }

    sourcesReturnFocus = detailFocus;
    sourcesReturnEpisodeIndex = detailEpisodeIndex;
    sourcesContext = {
      item: detailItem,
      mediaType: isTv ? "tv" : "movie",
      tmdbId: detailItem.id,
      title: String(title),
      season: season,
      episode: episode,
      episodeName: episodeName,
      autoPlay: !!autoPlay
    };
    sourcesRaw = [];
    sourcesVisible = [];
    sourcesRowEls = [];
    sourcesMode = "idle";
    sourcesFocus = "filter";
    sourcesIndex = 0;
    sourcesCurrentIndex = 0;
    sourcesCurrentSource = null;

    clearTimeout(detailMsgTimer);
    detailMsgTimer = null;
    hide(detailMsg);
    hide(errorEl);
    hide(loadingEl);
    hide(playerEl);
    hideStreamInfo();
    setSourcesMessage("");
    sourcesTitle.textContent = sourcesContext.title;
    if (isTv) {
      var sub = "Temporada " + season + " · Episodio " + episode;
      if (episodeName) sub += " — " + episodeName;
      sourcesSub.textContent = sub;
      show(sourcesSub);
    } else {
      sourcesSub.textContent = "";
      hide(sourcesSub);
    }
    sourcesList.innerHTML = "";
    hide(sourcesList);
    updateSourcesFilterLabel();
    show(sourcesFilter);
    clearFocus();
    hide(detailEl);
    hide(exitEl);
    show(sourcesEl);
    screen = "sources";
    sourcesToken++;

    var hasExtraDebrid = !!(window.MiRinconDebridExtra && (window.MiRinconDebridExtra.getTorBoxKey() || window.MiRinconDebridExtra.getTorrentioDebridParam()));
    if (!getRdSession() && !getAdSession() && !hasExtraDebrid) {
      sourcesMode = "notice";
      sourcesContext.autoPlay = false;
      setSourcesStatus(NO_DEBRID_TEXT);
      focusSourcesFilter();
      return;
    }
    runSourcesSearch();
  }

  function closeSources() {
    sourcesToken++;
    hide(sourcesEl);
    hide(playerEl);
    hide(errorEl);
    hide(loadingEl);
    hideStreamInfo();
    setSourcesMessage("");
    setSourcesStatus("");
    sourcesContext = null;
    sourcesRaw = [];
    sourcesVisible = [];
    sourcesRowEls = [];
    sourcesMode = "idle";
    screen = "detail";
    show(detailEl);
    clearFocus();
    if (sourcesReturnFocus === "episode") {
      if (detailEpisodeEls.length) focusDetailEpisode(sourcesReturnEpisodeIndex);
      else focusDetailSeason();
    } else if (sourcesReturnFocus === "play") {
      focusDetailPlay();
    } else {
      focusDetailSources();
    }
  }

  function cycleSourcesFilter(step) {
    var idx = SOURCE_LANG_VALUES.indexOf(sourceLang);
    if (idx < 0) idx = SOURCE_LANG_VALUES.indexOf(SOURCE_LANG_DEFAULT);
    var len = SOURCE_LANG_VALUES.length;
    var delta = typeof step === "number" ? step : 1;
    idx = ((idx + delta) % len + len) % len;
    var next = SOURCE_LANG_VALUES[idx];
    sourceLang = next;
    safeSet(KEY_SOURCE_LANG, next);
    updateSettingValues();
    updateSourcesFilterLabel();
    if (sourcesRaw.length) {
      sourcesFocus = "filter";
      renderSourcesForFilter(false);
    } else {
      focusSourcesFilter();
    }
  }

  function moveSources(dir) {
    if (screen !== "sources") return;
    if (sourcesMode !== "list" || !sourcesRowEls.length) {
      if (sourcesFocus === "filter" && (dir === "left" || dir === "right")) {
        cycleSourcesFilter(dir === "right" ? 1 : -1);
      }
      return;
    }
    if (dir === "left" || dir === "right") {
      if (sourcesFocus === "filter") cycleSourcesFilter(dir === "right" ? 1 : -1);
      return;
    }
    if (dir === "up") {
      if (sourcesFocus === "row") {
        if (sourcesIndex > 0) focusSourceRow(sourcesIndex - 1);
        else focusSourcesFilter();
      } else {
        focusSourcesFilter();
      }
    } else if (dir === "down") {
      if (sourcesFocus === "filter") focusSourceRow(0);
      else if (sourcesFocus === "row" && sourcesIndex < sourcesRowEls.length - 1) {
        focusSourceRow(sourcesIndex + 1);
      }
    }
  }

  function sourcesOnOk() {
    if (screen !== "sources") return;
    if (sourcesMode === "error") {
      runSourcesSearch();
      return;
    }
    if (sourcesMode === "loading") return;
    if (sourcesFocus === "filter") {
      cycleSourcesFilter(1);
      return;
    }
    if (sourcesMode === "list" && sourcesVisible[sourcesIndex]) {
      playSource(sourcesVisible[sourcesIndex], sourcesIndex);
    }
  }

  /** Por qué ha fallado el vídeo, en una línea para la pantalla de error. Sin enlaces: dan acceso al archivo. */
  function describePlaybackFailure(timedOut, startedAt, source) {
    var parts = [];
    var err = video && video.error;
    var names = { 1: "carga cancelada", 2: "fallo de red", 3: "no se pudo decodificar", 4: "formato no admitido o enlace no accesible" };
    if (timedOut) parts.push("no ha empezado en " + Math.round(STREAM_LOAD_TIMEOUT_MS / 1000) + " s");
    else if (err) parts.push((names[err.code] || "error") + " (código " + err.code + ")");
    else parts.push("la tele no ha dado detalles");
    if (err && err.message) parts.push(String(err.message).replace(/https?:\/\/\S+/gi, "[enlace]").slice(0, 160));
    if (!timedOut) parts.push("a los " + Math.round((Date.now() - startedAt) / 1000) + " s");
    parts.push(video && video.readyState > 0 ? "vídeo reconocido" : "vídeo sin reconocer");
    var chrome = /Chrome\/(\d+)/.exec(navigator.userAgent || "");
    if (chrome) parts.push("Chromium " + chrome[1]);
    return "Motivo: " + parts.join(" · ") + "." + (source && source.filename ? " Archivo: " + source.filename : "");
  }

  function showStreamPlaybackError(reason) {
    clearTimeout(watchdog);
    watchdog = null;
    playToken++;
    cleanupVideo();
    hide(loadingEl);
    hideStreamInfo();
    hide(osd);
    if (errorTitle) errorTitle.textContent = STREAM_ERROR_TITLE;
    errorText.textContent = STREAM_ERROR_TEXT + (reason ? " " + reason : "");
    if (errorHint) errorHint.textContent = STREAM_ERROR_HINT;
    show(errorEl);
    screen = "player";
    playerMode = "stream";
  }

  function returnToSourcesFromPlayer() {
    playToken++;
    cleanupVideo();
    clearTimeout(watchdog);
    watchdog = null;
    hideStreamInfo();
    clearTimeout(warnTimer);
    warnTimer = null;
    clearTimeout(frameLoadTimer);
    frameLoadTimer = null;
    hide(frame);
    hide(frameWarn);
    hide(loadingEl);
    hide(errorEl);
    hide(osd);
    hide(playerEl);
    screen = "sources";
    playerMode = "";
    show(sourcesEl);
    if (sourcesMode === "list" && sourcesRowEls.length) {
      var idx = sourcesCurrentIndex;
      if (idx < 0 || idx >= sourcesRowEls.length) idx = 0;
      focusSourceRow(idx);
    } else {
      focusSourcesFilter();
    }
  }

  /** Prueba otra fuente cuando la tele no puede abrir la actual. Devuelve false si ya no quedan. */
  function tryNextSource() {
    if (!sourcesContext || sourcesTried.length >= MAX_SOURCE_ATTEMPTS) return false;
    var next = Sources.nextSourceIndex(sourcesVisible, sourcesTried, sourcesCurrentSource);
    if (next < 0) return false;
    playSource(sourcesVisible[next], next, true);
    return true;
  }

  function playSource(source, index, isRetry) {
    if (!source || !sourcesContext) return;
    if (isRetry !== true) sourcesTried = [];
    sourcesTried.push(source);
    var preparingText = isRetry === true
      ? "La tele no puede abrir esa fuente. Probando otra (" + sourcesTried.length + " de " + MAX_SOURCE_ATTEMPTS + ")…"
      : PREPARING_PLAYBACK_TEXT;
    sourcesCurrentSource = source;
    sourcesCurrentIndex = index;
    setSourcesMessage("");
    var token = ++playToken;
    playerMode = "stream";
    screen = "player";
    hide(errorEl);
    show(playerEl);
    resetMedia();
    hide(errorEl);
    hide(frame);
    hide(frameWarn);
    hide(osd);
    hideStreamInfo();
    loadingText.textContent = preparingText;
    show(loadingEl);

    var services = getDebridServicesOrder();
    if (!services.length && !(source && source.directUrl)) {
      setSourcesMessage(RESOLVE_FAILED_TEXT);
      returnToSourcesFromPlayer();
      return;
    }
    var resolveOptions = { services: services };
    if (isRetry === true) resolveOptions.maxWaitMs = NEXT_SOURCE_WAIT_MS;
    Debrid.resolveSource(source, resolveOptions).then(function (url) {
      if (token !== playToken || screen !== "player" || playerMode !== "stream") return;
      if (!url) throw new Error("URL vacía");
      startStreamPlayback(url, source, token, preparingText);
    }).then(null, function (err) {
      if (token !== playToken || screen !== "player" || playerMode !== "stream") return;
      if (isRetry === true && tryNextSource()) return;
      setSourcesMessage(RESOLVE_FAILED_TEXT + (err && err.message ? " Motivo: " + err.message + "." : ""));
      returnToSourcesFromPlayer();
    });
  }

  function applyPreferredAudioTrack() {
    try {
      var tracks = video && video.audioTracks;
      if (!tracks || typeof tracks.length !== "number" || tracks.length < 2) return;
      var spanish = /(^|[^a-z0-9])(es|es[-_][a-z]+|spa|spanish|espanol|español|castellano|cast|esp)([^a-z0-9]|$)/i;
      var chosen = -1;
      for (var i = 0; i < tracks.length; i++) {
        var tr = tracks[i];
        if (!tr) continue;
        var label = String(tr.language || "") + " " + String(tr.label || "") + " " + String(tr.name || "");
        if (spanish.test(label)) {
          chosen = i;
          break;
        }
      }
      if (chosen < 0) return;
      for (var j = 0; j < tracks.length; j++) {
        if (!tracks[j]) continue;
        try { tracks[j].enabled = (j === chosen); } catch (e) {}
      }
    } catch (e2) {}
  }

  function formatStreamTime(seconds) {
    var total = Math.floor(seconds || 0);
    if (!isFinite(total) || total < 0) total = 0;
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) {
      return h + ":" + (m < 10 ? "0" + m : String(m)) + ":" + (s < 10 ? "0" + s : String(s));
    }
    return m + ":" + (s < 10 ? "0" + s : String(s));
  }

  function updateStreamInfo() {
    if (!streamTime || !streamProgress) return;
    var cur = video && typeof video.currentTime === "number" && isFinite(video.currentTime) ? video.currentTime : 0;
    var dur = video && typeof video.duration === "number" && isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (cur < 0) cur = 0;
    if (dur > 0 && cur > dur) cur = dur;
    streamTime.textContent = formatStreamTime(cur) + " / " + (dur > 0 ? formatStreamTime(dur) : "0:00");
    var pct = dur > 0 ? (cur / dur) * 100 : 0;
    if (!isFinite(pct)) pct = 0;
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    streamProgress.style.width = pct.toFixed(1) + "%";
  }

  function hideStreamInfo() {
    clearTimeout(streamInfoTimer);
    streamInfoTimer = null;
    if (streamInfo) hide(streamInfo);
  }

  function showStreamInfo() {
    if (screen !== "player" || playerMode !== "stream") return;
    if (!errorEl.classList.contains("hidden")) return;
    updateStreamInfo();
    var hintMs = resumeHintUntil - Date.now();
    if (hintMs > 0) show(streamHint);
    else hide(streamHint);
    show(streamInfo);
    clearTimeout(streamInfoTimer);
    streamInfoTimer = setTimeout(function () {
      streamInfoTimer = null;
      hide(streamInfo);
    }, Math.max(STREAM_INFO_HIDE_MS, hintMs));
  }

  function seekStreamBy(delta) {
    if (screen !== "player" || playerMode !== "stream") return;
    if (!errorEl.classList.contains("hidden")) return;
    var dur = video && typeof video.duration === "number" && isFinite(video.duration) ? video.duration : 0;
    if (dur <= 0) {
      showStreamInfo();
      return;
    }
    var cur = video && typeof video.currentTime === "number" && isFinite(video.currentTime) ? video.currentTime : 0;
    var target = cur + delta;
    if (target < 0) target = 0;
    if (target > dur) target = dur;
    try { video.currentTime = target; } catch (e) {}
    showStreamInfo();
  }

  function toggleStreamPause() {
    if (screen !== "player" || playerMode !== "stream") return;
    if (!errorEl.classList.contains("hidden")) return;
    if (!loadingEl.classList.contains("hidden")) return;
    try {
      if (video.paused) {
        var p = video.play();
        if (p && p["catch"]) p["catch"](function () {});
      } else {
        video.pause();
      }
    } catch (e) {}
    showStreamInfo();
  }

  function startStreamPlayback(url, source, token, preparingText) {
    if (token !== playToken) return;
    cleanupVideo();
    hide(errorEl);
    hide(osd);
    loadingText.textContent = preparingText;
    show(loadingEl);
    if (streamName) {
      streamName.textContent = (source && source.filename) ? source.filename : (sourcesTitle.textContent || "");
    }
    if (streamTime) streamTime.textContent = "0:00 / 0:00";
    if (streamProgress) streamProgress.style.width = "0%";
    if (Parity) Parity.onStreamStart(sourcesContext);

    traktWatching = null;
    resumeHintUntil = 0;
    var resumePercent = 0;
    if (Trakt.getSession() && sourcesContext) {
      var ref = {
        mediaType: sourcesContext.mediaType,
        id: sourcesContext.tmdbId,
        season: sourcesContext.season,
        episode: sourcesContext.episode
      };
      traktWatching = { ref: ref, playing: false };
      resumePercent = traktResume[Trakt.keyOf(ref)] || 0;
    }

    var failed = false;
    var hasPlayed = false;
    var startedAt = Date.now();
    function failPlayback(timedOut) {
      if (failed || token !== playToken || playerMode !== "stream") return;
      failed = true;
      // Antes de limpiar el vídeo, que borra el error.
      var reason = describePlaybackFailure(timedOut === true, startedAt, source);
      // Si ya se estaba viendo no se cambia de fuente sin avisar.
      if (!hasPlayed && tryNextSource()) return;
      if (sourcesTried.length > 1) reason = "Se han probado " + sourcesTried.length + " fuentes. " + reason;
      showStreamPlaybackError(reason);
    }

    clearTimeout(watchdog);
    watchdog = setTimeout(function () {
      if (token !== playToken) return;
      failPlayback(true);
    }, STREAM_LOAD_TIMEOUT_MS);

    video.onloadedmetadata = function () {
      if (token !== playToken) return;
      applyPreferredAudioTrack();
      if (resumePercent > 0 && video.duration > 0 && isFinite(video.duration)) {
        try {
          video.currentTime = video.duration * resumePercent / 100;
          resumeHintUntil = Date.now() + RESUME_HINT_MS;
        } catch (e) {}
        resumePercent = 0;
      }
      updateStreamInfo();
    };
    video.ondurationchange = function () {
      if (token !== playToken) return;
      updateStreamInfo();
    };
    video.ontimeupdate = function () {
      if (token !== playToken) return;
      updateStreamInfo();
      if (Parity) Parity.onStreamTimeUpdate();
    };
    video.onplaying = function () {
      if (token !== playToken) return;
      clearTimeout(watchdog);
      watchdog = null;
      if (!hasPlayed && resumeHintUntil) resumeHintUntil = Date.now() + RESUME_HINT_MS;
      hasPlayed = true;
      traktPlaying();
      applyPreferredAudioTrack();
      hide(loadingEl);
      showStreamInfo();
    };
    video.onwaiting = function () {
      if (token !== playToken) return;
      if (errorEl.classList.contains("hidden")) {
        loadingText.textContent = "Cargando…";
        show(loadingEl);
      }
    };
    video.onerror = function () {
      if (token !== playToken) return;
      failPlayback();
    };
    video.onpause = function () {
      if (token !== playToken || video.ended) return;
      traktPaused(false);
    };
    video.onended = function () {
      if (token !== playToken) return;
      traktStopped(100);
      returnToSourcesFromPlayer();
    };
    video.onplay = function () {
      if (token !== playToken) return;
      showStreamInfo();
    };

    try {
      video.src = url;
    } catch (e) {
      failPlayback();
      return;
    }
    var playPromise;
    try {
      playPromise = video.play();
    } catch (e2) {
      failPlayback();
      return;
    }
    if (playPromise && playPromise["catch"]) {
      playPromise["catch"](function () {});
    }
  }

  // ======================================================================
  //  Reproductor (fase 1)
  // ======================================================================

  function cleanupVideo() {
    if (Parity) Parity.resetPlaybackExtras();
    traktStopped();
    resumeHintUntil = 0;
    clearTimeout(watchdog);
    watchdog = null;
    hideStreamInfo();
    if (video) {
      video.onplaying = null;
      video.onwaiting = null;
      video.onerror = null;
      video.onloadedmetadata = null;
      video.ondurationchange = null;
      video.ontimeupdate = null;
      video.onended = null;
      video.onplay = null;
      video.onpause = null;
      video.oncanplay = null;
    }
    if (hls) {
      try { hls.destroy(); } catch (e) {}
      hls = null;
    }
    try { video.pause(); } catch (e2) {}
    try {
      video.removeAttribute("src");
      video.load();
    } catch (e3) {}
  }

  function resetMedia() {
    cleanupVideo();
    clearTimeout(warnTimer);
    warnTimer = null;
    clearTimeout(frameLoadTimer);
    frameLoadTimer = null;
    if (frame) {
      frame.onload = null;
      try { frame.src = "about:blank"; } catch (e) {}
    }
    hide(frame);
    hide(frameWarn);
  }

  function showLoading(ch) {
    loadingText.textContent = "Cargando " + ch.name + "…";
    show(loadingEl);
  }

  function openChannel(ch) {
    if (!ch) return;
    playToken++;
    var token = playToken;
    playerMode = "tdt";
    screen = "player";
    hide(appEl);
    hide(detailEl);
    hide(sourcesEl);
    hide(exitEl);
    show(playerEl);
    resetMedia();
    hide(errorEl);
    hide(streamInfo);
    show(osd);
    osd.textContent = ch.name;
    osd.classList.remove("fade");
    clearTimeout(osdTimer);
    osdTimer = setTimeout(function () { osd.classList.add("fade"); }, 4000);
    trySource(ch, 0, token);
  }

  function trySource(ch, index, token) {
    if (token !== playToken) return;
    if (index >= ch.urls.length) {
      showError(ch, null);
      return;
    }
    var source = ch.urls[index];
    function nextSource() {
      if (token !== playToken) return;
      trySource(ch, index + 1, token);
    }

    if (source.indexOf(TDT.YT_PREFIX) === 0) {
      var embed = TDT.youtubeEmbedUrl(source);
      if (!embed) {
        nextSource();
        return;
      }
      openFrame(ch, embed, true, token, nextSource);
      return;
    }

    if (source.indexOf(TDT.WEB_PREFIX) === 0) {
      var rawUrl = source.slice(TDT.WEB_PREFIX.length);
      var atresSlug = TDT.atresSlugFromUrl(rawUrl);
      if (atresSlug !== null) {
        resolveAtresAndPlay(ch, atresSlug, token, nextSource);
        return;
      }
      var mediasetSlug = TDT.mediasetSlugFromUrl(rawUrl);
      if (mediasetSlug !== null) {
        resolveMediasetAndPlay(ch, mediasetSlug, token, nextSource);
        return;
      }
      if (rawUrl.indexOf("http") !== 0) {
        nextSource();
        return;
      }
      openFrame(ch, rawUrl, false, token, nextSource);
      return;
    }

    cleanupVideo();
    playHlsList(ch, [source], token, nextSource);
  }

  function resolveAtresAndPlay(ch, slug, token, onFailed) {
    cleanupVideo();
    hide(frame);
    clearTimeout(warnTimer);
    clearTimeout(frameLoadTimer);
    hide(frameWarn);
    hide(errorEl);
    showLoading(ch);
    Official.resolveAtresmedia(slug).then(function (result) {
      if (token !== playToken) return;
      var candidates = [];
      if (result && result.urls && result.urls.length) candidates = result.urls;
      else if (result && result.url) candidates = [result.url];
      if (!candidates.length) {
        onFailed();
        return;
      }
      playHlsList(ch, candidates, token, onFailed);
    }, function () {
      if (token !== playToken) return;
      onFailed();
    });
  }

  function resolveMediasetAndPlay(ch, slug, token, onFailed) {
    cleanupVideo();
    hide(frame);
    clearTimeout(warnTimer);
    clearTimeout(frameLoadTimer);
    hide(frameWarn);
    hide(errorEl);
    showLoading(ch);
    Official.startProxy().then(function (port) {
      if (token !== playToken) return;
      if (!port) {
        showError(ch, Official.MEDIASET_NO_SERVICE);
        return;
      }
      return Official.resolveMediaset(slug).then(function (manifestUrl) {
        if (token !== playToken) return;
        var proxyUrl = Official.buildProxyUrl(port, manifestUrl, Official.MEDIASET_REFERER);
        playHlsList(ch, [proxyUrl], token, onFailed);
      });
    }, function () {
      if (token !== playToken) return;
      onFailed();
    }).then(null, function () {
      if (token !== playToken) return;
      onFailed();
    });
  }

  function playHlsList(ch, urls, token, onAllFailed) {
    function tryCandidate(i) {
      if (token !== playToken) return;
      if (i >= urls.length) {
        onAllFailed();
        return;
      }
      cleanupVideo();
      hide(frame);
      hide(frameWarn);
      hide(errorEl);
      showLoading(ch);
      var url = urls[i];
      var failed = false;
      function fail() {
        if (failed || token !== playToken) return;
        failed = true;
        cleanupVideo();
        tryCandidate(i + 1);
      }
      clearTimeout(watchdog);
      watchdog = setTimeout(fail, LOAD_TIMEOUT_MS);
      video.onplaying = function () {
        if (token !== playToken) return;
        clearTimeout(watchdog);
        hide(loadingEl);
      };
      video.onwaiting = function () {
        if (token === playToken && errorEl.classList.contains("hidden") && frame.classList.contains("hidden")) {
          show(loadingEl);
        }
      };
      video.onerror = fail;

      var nativeHls = video.canPlayType("application/vnd.apple.mpegurl") || video.canPlayType("application/x-mpegURL");
      if (nativeHls) {
        video.src = url;
      } else if (window.Hls && window.Hls.isSupported()) {
        hls = new window.Hls({
          enableWorker: true,
          manifestLoadingMaxRetry: 3,
          manifestLoadingRetryDelay: 700,
          levelLoadingMaxRetry: 3,
          levelLoadingRetryDelay: 700,
          fragLoadingMaxRetry: 3,
          fragLoadingRetryDelay: 700
        });
        hls.on(window.Hls.Events.ERROR, function (ev, data) {
          if (data && data.fatal) fail();
        });
        hls.loadSource(url);
        hls.attachMedia(video);
      } else {
        video.src = url;
      }
      var p = video.play();
      if (p && p["catch"]) p["catch"](function () {});
    }
    tryCandidate(0);
  }

  function openFrame(ch, url, isYoutube, token) {
    if (token !== playToken) return;
    resetMedia();
    hide(errorEl);
    showLoading(ch);
    hide(frameWarn);
    frame.onload = function () {
      if (token !== playToken) return;
      hide(loadingEl);
    };
    clearTimeout(frameLoadTimer);
    frameLoadTimer = setTimeout(function () {
      if (token !== playToken) return;
      hide(loadingEl);
    }, 6000);
    frame.src = url;
    show(frame);
    if (!isYoutube) {
      clearTimeout(warnTimer);
      warnTimer = setTimeout(function () {
        if (token !== playToken) return;
        show(frameWarn);
      }, 8000);
    }
  }

  function showError(ch, customMessage) {
    playToken++;
    resetMedia();
    hide(loadingEl);
    hide(frame);
    hide(frameWarn);
    hideStreamInfo();
    hide(osd);
    if (errorTitle) errorTitle.textContent = TDT_ERROR_TITLE;
    if (errorHint) errorHint.textContent = TDT_ERROR_HINT;
    if (customMessage) {
      errorText.textContent = customMessage;
    } else {
      errorText.textContent = "«" + ch.name + "» no responde ahora mismo. Puede que el canal esté caído o que no haya conexión a internet.";
    }
    show(errorEl);
    screen = "player";
  }

  function backFromPlayer() {
    if (playerMode === "stream") {
      returnToSourcesFromPlayer();
      return;
    }
    playToken++;
    resetMedia();
    hide(errorEl);
    hide(loadingEl);
    hide(playerEl);
    show(appEl);
    screen = "main";
    mainFocus = "content";
    hide(catalogView);
    hide(tdtView);
    hide(settingsView);
    if (activeTab === "tdt") {
      show(tdtView);
      if (tdtRows.length) focusTdtCard(tdtCur.r, tdtCur.c);
      else focusTab("tdt");
    } else if (activeTab === "settings") {
      show(settingsView);
      focusMainContent();
    } else {
      show(catalogView);
      focusMainContent();
    }
  }

  // ======================================================================
  //  Diálogo de salida
  // ======================================================================

  function askExit() {
    screen = "exit";
    show(exitEl);
    setExitFocus(exitNo);
  }
  function setExitFocus(btn) {
    exitFocus = btn;
    clearFocus();
    btn.classList.add("focused");
    try { btn.focus(); } catch (e) {}
  }
  function cancelExit() {
    hide(exitEl);
    screen = "main";
    if (mainFocus === "tab") focusTab(activeTab);
    else {
      clearFocus();
      focusMainContent();
    }
  }
  function quit() {
    // En webOS cierra la app; en navegador intenta cerrar la ventana.
    try { if (window.PalmSystem && window.PalmSystem.platformBack) { window.close(); return; } } catch (e) {}
    try { window.close(); } catch (e2) {}
    cancelExit();
  }

  // ======================================================================
  //  Atrás / OK
  // ======================================================================

  function onBack() {
    if (screen === "tmdbDialog") {
      closeTmdbDialog();
    } else if (screen === "adCode") {
      cancelAdFlow();
    } else if (screen === "rdCode") {
      cancelRdFlow();
    } else if (screen === "traktCode") {
      cancelTraktFlow();
    } else if (screen === "player") {
      backFromPlayer();
    } else if (screen === "sources") {
      closeSources();
    } else if (screen === "detail") {
      closeDetail();
    } else if (screen === "exit") {
      cancelExit();
    } else {
      if (activeTab !== "home") {
        switchTab("home", { focusContent: mainFocus === "content" });
      } else {
        askExit();
      }
    }
  }

  function onOk() {
    if (screen === "tmdbDialog") {
      tmdbDialogOnOk();
    } else if (screen === "adCode") {
      cancelAdFlow();
    } else if (screen === "rdCode") {
      cancelRdFlow();
    } else if (screen === "traktCode") {
      cancelTraktFlow();
    } else if (screen === "main") {
      if ((isCatalogTab(activeTab)) &&
          catalogUiMode === "error" && catalogStatusAction) {
        catalogStatusAction();
        return;
      }
      if (mainFocus === "tab") {
        enterContent();
        return;
      }
      if (activeTab === "mylist") {
        if (Parity) Parity.handleMyListOk();
      } else if (activeTab === "tdt") {
        if (tdtRows.length && tdtRows[tdtCur.r] && tdtRows[tdtCur.r].channels[tdtCur.c]) {
          openChannel(tdtRows[tdtCur.r].channels[tdtCur.c]);
        }
      } else if (activeTab === "settings") {
        toggleCurrentSetting();
      } else {
        if (catalogUiMode === "notice" || catalogUiMode === "error") {
          if (catalogStatusAction) catalogStatusAction();
        } else if (catalogUiMode === "rows" && catalogRows.length) {
          var pos = catalogPos[activeTab] || { r: 0, c: 0 };
          var row = catalogRows[pos.r];
          if (row && row.items[pos.c]) openDetail(row.items[pos.c]);
        }
      }
    } else if (screen === "detail") {
      detailOnOk();
    } else if (screen === "sources") {
      sourcesOnOk();
    } else if (screen === "player") {
      if (playerMode === "stream") {
        if (!errorEl.classList.contains("hidden")) returnToSourcesFromPlayer();
        else toggleStreamPause();
      } else if (!errorEl.classList.contains("hidden")) {
        backFromPlayer();
      }
    } else if (screen === "exit") {
      if (exitFocus === exitYes) quit();
      else cancelExit();
    }
  }

  // ======================================================================
  //  Teclado y puntero (mando webOS)
  // ======================================================================

  var longOkTimer = null;
  var longOkTriggered = false;
  document.addEventListener("keyup", function (e) {
    if (e.keyCode === 13) { clearTimeout(longOkTimer); longOkTimer = null; }
  });
  document.addEventListener("keydown", function (e) {
    if (Parity && Parity.handleOverlayKey(e)) return;
    var k = e.keyCode;
    if (k === 13 && !e.repeat && (screen === "main" || screen === "sources") && mainFocus === "content") {
      longOkTriggered = false;
      clearTimeout(longOkTimer);
      longOkTimer = setTimeout(function () {
        longOkTriggered = true;
        if (screen === "sources" && sourcesDisplayed && sourcesDisplayed[sourcesIndex] && window.MiRinconDebridExtra) {
          var s0 = sourcesDisplayed[sourcesIndex];
          Parity.openContextMenu("Fuente", [
            { label: "Reproducir ahora", action: function () { playSource(s0, sourcesIndex, false); } },
            { label: "Marcar fuente como rota (ocultar)", action: function () {
              if (s0.infoHash) window.MiRinconDebridExtra.markBrokenSource(s0.infoHash);
              renderSourcesForFilter();
              showSettingsToast("Fuente marcada como rota");
            } }
          ]);
        } else if (screen === "main" && isCatalogTab(activeTab) && catalogRows.length) {
          var pos0 = catalogPos[activeTab] || { r: 0, c: 0 };
          var it0 = catalogRows[pos0.r] && catalogRows[pos0.r].items[pos0.c];
          if (it0) {
            var inL = !!(window.MiRinconWatchlist && window.MiRinconWatchlist.has(it0.mediaType, it0.id));
            var actions = [
              { label: "Ver ficha", action: function () { openDetail(it0); } },
              { label: inL ? "Quitar de Mi lista" : "Añadir a Mi lista", action: function () {
                if (window.MiRinconWatchlist) window.MiRinconWatchlist.toggle(it0);
                showSettingsToast(inL ? "Quitado de Mi lista" : "Añadido a Mi lista");
              } }
            ];
            if (it0.mediaType === "movie" && window.MiRinconWatched) {
              var mw = window.MiRinconWatched.isMovieWatched(it0.id);
              actions.push({ label: mw ? "Marcar como no vista" : "Marcar como vista", action: function () {
                window.MiRinconWatched.setMovieWatched(it0.id, !mw, it0);
                showSettingsToast(mw ? "Marcada como no vista" : "Marcada como vista");
              } });
            }
            if (catalogRows[pos0.r].id === "local_continue" && window.MiRinconWatched) {
              actions.push({ label: "Quitar de Continuar viendo", action: function () {
                window.MiRinconWatched.removeContinueWatching(it0.mediaType, it0.id);
                invalidateCatalog(); loadCatalog("home");
              } });
            }
            Parity.openContextMenu(it0.title || "Opciones", actions);
          }
        }
      }, 550);
    }
    var dir = k === 37 ? "left" : k === 39 ? "right" : k === 38 ? "up" : k === 40 ? "down" : null;
    var isOk = k === 13;
    if (screen === "tmdbDialog") {
      var inputFocused = tmdbFocus === "input";
      if (k === 8 && inputFocused) return;
      var dlgBack = k === 461 || k === 27 || k === 8;
      if (dlgBack) {
        e.preventDefault();
        closeTmdbDialog();
        return;
      }
      if (isOk) {
        e.preventDefault();
        tmdbDialogOnOk();
        return;
      }
      if (dir) {
        if (inputFocused) {
          if (dir === "left" || dir === "right") return;
          e.preventDefault();
          if (dir === "down") focusTmdbButton(0);
          else if (dir === "up") focusTmdbButton(tmdbVisibleButtons().length - 1);
          return;
        }
        e.preventDefault();
        if (dir === "left" || dir === "right") moveTmdbButton(dir);
        else if (dir === "up") focusTmdbInput();
        return;
      }
      return;
    }
    if (screen === "rdCode") {
      var rdBack = k === 461 || k === 27 || k === 8;
      if (rdBack || isOk) {
        e.preventDefault();
        cancelRdFlow();
        return;
      }
      if (dir) e.preventDefault();
      return;
    }
    if (screen === "traktCode") {
      if (k === 461 || k === 27 || k === 8 || isOk) cancelTraktFlow();
      if (k === 461 || k === 27 || k === 8 || isOk || dir) e.preventDefault();
      return;
    }
    if (screen === "adCode") {
      var adBack = k === 461 || k === 27 || k === 8;
      if (adBack || isOk) {
        e.preventDefault();
        cancelAdFlow();
        return;
      }
      if (dir) e.preventDefault();
      return;
    }
    if (screen === "main" && mainFocus === "input") {
      if (searchInputKey(k)) e.preventDefault();
      return;
    }
    var isBack = k === 461 || k === 27 || k === 8;
    if (!dir && !isBack && !isOk) return;
    e.preventDefault();
    if (isBack) { onBack(); return; }
    if (isOk) { onOk(); return; }
    if (screen === "main") moveMainDir(dir);
    else if (screen === "detail") moveDetail(dir);
    else if (screen === "sources") moveSources(dir);
    else if (screen === "exit" && (dir === "left" || dir === "right")) setExitFocus(exitFocus === exitNo ? exitYes : exitNo);
    else if (screen === "player") {
      if (playerMode === "stream") {
        if (dir === "left") seekStreamBy(-10);
        else if (dir === "right") seekStreamBy(10);
        else if (dir === "up" && Date.now() < resumeHintUntil) {
          resumeHintUntil = 0;
          seekStreamBy(-Infinity);
        }
        else if (dir === "down" && Parity) {
          Parity.openPlayerMenu();
        }
        else showStreamInfo();
      } else {
        osd.classList.remove("fade");
        clearTimeout(osdTimer);
        osdTimer = setTimeout(function () { osd.classList.add("fade"); }, 4000);
      }
    }
  });

  // Ratón / puntero del mando Magic Remote (opcional)
  rowsEl.addEventListener("click", function (e) {
    var target = e.target;
    var card = target && target.closest ? target.closest(".card") : null;
    if (!card || screen !== "main" || activeTab !== "tdt") return;
    focusTdtCard(+card.getAttribute("data-r"), +card.getAttribute("data-c"));
    onOk();
  });

  catalogRowsEl.addEventListener("click", function (e) {
    var target = e.target;
    var card = target && target.closest ? target.closest(".posterCard") : null;
    if (!card || screen !== "main") return;
    if (!isCatalogTab(activeTab)) return;
    var r = parseInt(card.getAttribute("data-r"), 10);
    var c = parseInt(card.getAttribute("data-c"), 10);
    if (isNaN(r) || isNaN(c) || !catalogRows[r] || !catalogRows[r].items[c]) return;
    focusCatalogCard(r, c);
    openDetail(catalogRows[r].items[c]);
  });

  searchInput.addEventListener("input", function () {
    // Invalida ya lo que esté en camino y espera a que se deje de escribir.
    catalogLoadSeq.search++;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      if (activeTab === "search") runSearch(false);
    }, 500);
  });
  searchInput.addEventListener("focus", function () {
    if (screen === "main" && activeTab === "search" && mainFocus !== "input") focusSearchInput();
  });

  catalogStatusBtn.addEventListener("click", function () {
    if (screen === "main" && catalogStatusAction) catalogStatusAction();
  });

  tabsEl.addEventListener("click", function (e) {
    var target = e.target;
    var tab = target && target.closest ? target.closest(".tab") : null;
    if (!tab) return;
    var id = tab.getAttribute("data-tab");
    if (!id) return;
    switchTab(id, { focusContent: false });
  });

  settingsListEl.addEventListener("click", function (e) {
    var target = e.target;
    var item = target && target.closest ? target.closest(".setting") : null;
    if (!item || screen !== "main" || activeTab !== "settings") return;
    var idx = parseInt(item.getAttribute("data-index"), 10);
    if (!settingOptionsExists(idx)) return;
    focusSetting(idx);
    var opt = settingsOptions[idx];
    if (typeof opt.action === "function") opt.action();
  });

  detailSources.addEventListener("click", function () {
    if (screen !== "detail") return;
    focusDetailSources();
    openSources(false);
  });
  detailPlay.addEventListener("click", function () {
    if (screen !== "detail") return;
    focusDetailPlay();
    openSources(true);
  });
  detailList.addEventListener("click", function () {
    if (screen !== "detail") return;
    focusDetailList();
    toggleDetailList();
  });
  seasonSelector.addEventListener("click", function () {
    if (screen !== "detail") return;
    focusDetailSeason();
    if (detailSeasons > 1 && detailSeason < detailSeasons) changeSeason(detailSeason + 1);
  });
  episodesEl.addEventListener("click", function (e) {
    if (screen !== "detail") return;
    var target = e.target;
    var ep = target && target.closest ? target.closest(".episode") : null;
    if (!ep) return;
    var idx = parseInt(ep.getAttribute("data-index"), 10);
    if (!isNaN(idx)) {
      focusDetailEpisode(idx);
      if (detailEpisodes.length && idx >= 0 && idx < detailEpisodes.length) {
        var epData = detailEpisodes[idx];
        openSources(false, detailSeason, episodeNumberAt(idx), epData && epData.name ? epData.name : "");
      }
    }
  });

  sourcesFilter.addEventListener("click", function () {
    if (screen !== "sources") return;
    if (sourcesMode === "error") {
      runSourcesSearch();
      return;
    }
    cycleSourcesFilter(1);
  });
  sourcesList.addEventListener("click", function (e) {
    if (screen !== "sources") return;
    var target = e.target;
    var row = target && target.closest ? target.closest(".sourceRow") : null;
    if (!row) return;
    var idx = parseInt(row.getAttribute("data-index"), 10);
    if (isNaN(idx) || !sourcesVisible[idx]) return;
    focusSourceRow(idx);
    playSource(sourcesVisible[idx], idx);
  });

  exitNo.addEventListener("click", function () { if (screen === "exit") cancelExit(); });
  exitYes.addEventListener("click", function () { if (screen === "exit") quit(); });

  tmdbInput.addEventListener("click", function () {
    if (screen === "tmdbDialog") focusTmdbInput();
  });
  tmdbInput.addEventListener("focus", function () {
    if (screen === "tmdbDialog") tmdbFocus = "input";
  });
  tmdbSave.addEventListener("click", function () {
    if (screen !== "tmdbDialog") return;
    focusTmdbButton("save");
    submitTmdbKey(false);
  });
  tmdbSaveAnyway.addEventListener("click", function () {
    if (screen !== "tmdbDialog") return;
    focusTmdbButton("saveAnyway");
    submitTmdbKey(true);
  });
  tmdbCancel.addEventListener("click", function () {
    if (screen === "tmdbDialog") closeTmdbDialog();
  });
  rdCodeCancel.addEventListener("click", function () {
    if (screen === "rdCode") cancelRdFlow();
  });
  traktCodeCancel.addEventListener("click", function () {
    if (screen === "traktCode") cancelTraktFlow();
  });
  // Botón Inicio o apagado de la tele: se guarda por dónde iba.
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) traktPaused(true);
    else if (traktWatching && !video.paused) traktPlaying();
  });
  adCodeCancel.addEventListener("click", function () {
    if (screen === "adCode") cancelAdFlow();
  });

  // ======================================================================
  //  Arranque
  // ======================================================================

  stateShowAll = safeGet(KEY_SHOW_ALL) === "1";
  sourceLang = loadSourceLang();
  var savedMaxQuality = safeGet(KEY_MAX_QUALITY);
  if (MAX_QUALITY_VALUES.indexOf(savedMaxQuality) !== -1) maxQuality = savedMaxQuality;
  applyMaxQuality();
  renderSettings();
  detectTv();

  var cachedText = safeGet(KEY_JSON);
  var cacheOk = false;
  if (cachedText) cacheOk = tryApplyRows(cachedText);
  if (!cacheOk && window.TDT_FALLBACK_JSON) tryApplyRows(window.TDT_FALLBACK_JSON);
  if (!tdtRows.length) buildTdt();

  // Si no hay copia válida en localStorage, se puede refrescar la copia incluida por HTTP.
  if (!cacheOk && window.location && window.location.protocol !== "file:") {
    xhrGetText("tdt_tv.json", 12000, function (text) {
      tryApplyRows(text);
    }, function () {});
  }

  fetchRemoteTdt();

  if (Parity) {
    Parity.init({
      openDetail: openDetail,
      getTmdbKey: getTmdbKey,
      getDetailItem: function () { return detailItem; },
      getSourcesContext: function () { return sourcesContext; },
      showToast: showSettingsToast,
      backFromPlayer: backFromPlayer,
      switchTab: function (t) { switchTab(t, { focusContent: true }); },
      reloadHome: function () { invalidateCatalog(); switchTab("home", { focusContent: true }); },
      getTraktWatchlist: function () {
        for (var i = 0; i < traktRows.length; i++) if (traktRows[i].id === "trakt_watchlist") return traktRows[i].items || [];
        return [];
      },
      getNextEpisodeTarget: function () {
        if (!sourcesContext || sourcesContext.mediaType !== "tv") return null;
        var curS = sourcesContext.season || 1;
        var curE = sourcesContext.episode || 1;
        if (detailEpisodes && detailEpisodes.length) {
          for (var i = 0; i < detailEpisodes.length; i++) {
            if (episodeNumberAt(i) === curE && i + 1 < detailEpisodes.length) {
              return { season: curS, episode: episodeNumberAt(i + 1), name: detailEpisodes[i + 1].name || "" };
            }
          }
        }
        if (detailSeasons && curS < detailSeasons) return { season: curS + 1, episode: 1, name: "" };
        return null;
      },
      playNextEpisode: function (target) {
        if (!target) return;
        openSources(true, target.season, target.episode, target.name || "");
      },
      playRandomEpisode: function () {
        if (!detailEpisodes || !detailEpisodes.length) { showDetailMessage("Carga una temporada primero."); return; }
        var idx = Math.floor(Math.random() * detailEpisodes.length);
        openSources(true, detailSeason, episodeNumberAt(idx), detailEpisodes[idx].name || "");
      },
      toggleSeasonWatched: function () {
        if (!detailItem || !detailEpisodes.length || !window.MiRinconWatched) return;
        var nums = [];
        for (var i = 0; i < detailEpisodes.length; i++) nums.push(episodeNumberAt(i));
        var allW = window.MiRinconWatched.isSeasonWatched(detailItem.id, detailSeason, nums);
        window.MiRinconWatched.setSeasonWatched(detailItem.id, detailSeason, nums, !allW, detailItem);
        renderEpisodes();
        showDetailMessage(!allW ? "Temporada marcada como vista." : "Temporada marcada como no vista.");
      }
    });
  }
  updateTabHighlight();
  switchTab("home", { focusContent: true });
  if (Parity) {
    Parity.playDogIntro(false);
    if (window.MiRinconProfiles && !window.MiRinconProfiles.isOnboarded() && !getTmdbKey()) {
      setTimeout(function () { Parity.openOnboarding(); }, 600);
    }
  }
})();
