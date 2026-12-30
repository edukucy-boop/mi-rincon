/* Mi Rincón webOS 1.2.0 — Pestañas Inicio | Series | Películas | TDT | Ajustes,
   catálogo TMDB con ficha de detalle y TDT curada (fase 1 conservada).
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
  var tdtView = document.getElementById("tdtView");
  var rowsEl = document.getElementById("rows");
  var settingsView = document.getElementById("settingsView");
  var settingsListEl = document.getElementById("settingsList");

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

  var playerEl = document.getElementById("player");
  var video = document.getElementById("video");
  var frame = document.getElementById("frame");
  var frameWarn = document.getElementById("frameWarn");
  var osd = document.getElementById("osd");
  var loadingEl = document.getElementById("loading");
  var loadingText = document.getElementById("loadingText");
  var errorEl = document.getElementById("error");
  var errorText = document.getElementById("errorText");
  var exitEl = document.getElementById("exit");
  var exitNo = document.getElementById("exitNo");
  var exitYes = document.getElementById("exitYes");

  var TDT = window.MiRinconTdt;
  var Official = window.MiRinconOfficial;
  var Tmdb = window.MiRinconTmdb;

  var KEY_JSON = "mirincon_tdt_json";
  var KEY_SHOW_ALL = "mirincon_tdt_show_all";
  var TDT_JSON_URLS = [
    "https://www.tdtchannels.com/lists/tv.json",
    "https://tdtchannels.com/lists/tv.json"
  ];
  var LOAD_TIMEOUT_MS = 20000;
  var NO_KEY_TEXT = "Para ver el catálogo de películas y series necesitas añadir tu clave gratuita de TMDB en Ajustes. Mientras tanto puedes ver la TDT.";
  var INVALID_KEY_TEXT = "La clave de TMDB no es válida. Revísala en Ajustes.";
  var SEARCH_LATER_TEXT = "La búsqueda de fuentes llegará en la siguiente actualización.";

  // ---------- Pestañas y estado general ----------
  var tabOrder = ["home", "series", "movies", "tdt", "settings"];
  var tabMap = {};
  var tabLabels = {
    home: "Catálogo de cine y series · TDT",
    series: "Series",
    movies: "Películas",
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
  var mainFocus = "tab";   // tab | content

  // ---------- TDT (fase 1) ----------
  var allRows = [];        // filas completas analizadas de tdt_tv.json
  var tdtRows = [];        // filas visibles con su DOM [{ id, title, channels, cards, strip, el, pos }]
  var tdtCur = { r: 0, c: 0 };
  var stateShowAll = false;
  var settingEls = [];
  var settingsIndex = 0;

  // ---------- Catálogo TMDB ----------
  var catalogCache = { home: null, series: null, movies: null };
  var catalogLoadSeq = { home: 0, series: 0, movies: 0 };
  var catalogPos = {
    home: { r: 0, c: 0 },
    series: { r: 0, c: 0 },
    movies: { r: 0, c: 0 }
  };
  var catalogRows = [];     // filas renderizadas actualmente
  var catalogUiMode = "none"; // none | loading | notice | error | rows
  var catalogStatusAction = null;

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
  var detailFocus = "sources"; // sources | play | season | episode
  var detailOrigin = { tab: "home", r: 0, c: 0 };
  var detailMsgTimer = null;

  // ---------- Reproductor ----------
  var exitFocus = exitNo;
  var hls = null;
  var playToken = 0;
  var watchdog = null;
  var osdTimer = null;
  var warnTimer = null;
  var frameLoadTimer = null;

  var settingsOptions = [
    {
      id: "showAll",
      title: "Mostrar todos los canales de la TDT",
      description: "Desactivado: solo Principales seleccionados, La 7+ y los canales infantiles.",
      isOn: function () { return stateShowAll; },
      toggle: function () { setShowAll(!stateShowAll); }
    }
  ];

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
    activeTab = tab;
    updateTabHighlight();
    subTitle.textContent = tabLabels[tab] || "";
    hide(catalogView);
    hide(tdtView);
    hide(settingsView);
    if (tab === "tdt") {
      show(tdtView);
      if (!tdtRows.length) buildTdt();
    } else if (tab === "settings") {
      show(settingsView);
      if (!settingEls.length) renderSettings();
      updateSettingValues();
    } else {
      show(catalogView);
    }
    mainFocus = opts.focusContent ? "content" : "tab";
    if (tab === "home" || tab === "series" || tab === "movies") {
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
        if (canFocusContent()) {
          mainFocus = "content";
          focusMainContent();
        }
      }
      return;
    }
    if (activeTab === "tdt") moveTdt(dir);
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

  function activateCatalogTab(tab) {
    var key = getTmdbKey();
    if (!key) {
      showCatalogStatus("notice", NO_KEY_TEXT, "Ir a la TDT", goToTdt);
      return;
    }
    var cached = catalogCache[tab];
    if (cached && cached.key === key) {
      showCatalogRows(cached.rows, tab);
      return;
    }
    loadCatalog(tab);
  }

  function loadCatalog(tab) {
    var seq = ++catalogLoadSeq[tab];
    var key = getTmdbKey();
    if (!key) {
      showCatalogStatus("notice", NO_KEY_TEXT, "Ir a la TDT", goToTdt);
      return;
    }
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
      h.textContent = rowData.title;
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

  function moveCatalog(dir) {
    if (catalogUiMode !== "rows" || !catalogRows.length) {
      if (dir === "up") focusTab(activeTab);
      return;
    }
    var pos = catalogPos[activeTab] || { r: 0, c: 0 };
    var r = pos.r;
    var c = pos.c;
    if (dir === "up" && r === 0) {
      focusTab(activeTab);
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

  function renderSettings() {
    settingsListEl.innerHTML = "";
    settingEls = [];
    for (var i = 0; i < settingsOptions.length; i++) {
      var opt = settingsOptions[i];
      var el = document.createElement("div");
      el.className = "setting focusable";
      el.setAttribute("tabindex", "-1");
      el.setAttribute("data-index", String(i));
      var info = document.createElement("div");
      info.className = "settingInfo";
      var title = document.createElement("div");
      title.className = "settingTitle";
      title.textContent = opt.title;
      info.appendChild(title);
      if (opt.description) {
        var desc = document.createElement("div");
        desc.className = "settingDesc";
        desc.textContent = opt.description;
        info.appendChild(desc);
      }
      var val = document.createElement("div");
      val.className = "settingValue";
      val.textContent = opt.isOn() ? "Activado" : "Desactivado";
      el.appendChild(info);
      el.appendChild(val);
      settingsListEl.appendChild(el);
      settingEls.push({ el: el, value: val, option: opt });
    }
  }

  function updateSettingValues() {
    for (var i = 0; i < settingEls.length; i++) {
      var item = settingEls[i];
      item.value.textContent = item.option.isOn() ? "Activado" : "Desactivado";
    }
  }

  function focusSetting(index) {
    if (!settingEls.length) return;
    if (index < 0) index = 0;
    if (index >= settingEls.length) index = settingEls.length - 1;
    settingsIndex = index;
    mainFocus = "content";
    clearFocus();
    settingEls[index].el.classList.add("focused");
    try { settingEls[index].el.focus(); } catch (e) {}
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
    }
  }

  function toggleCurrentSetting() {
    if (!settingOptionsExists(settingsIndex)) return;
    settingsOptions[settingsIndex].toggle();
  }

  function settingOptionsExists(index) {
    return index >= 0 && index < settingsOptions.length;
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
      if (item.mediaType === "tv") loadSeason(token, 1);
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
      var el = document.createElement("div");
      el.className = "episode focusable";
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
    if (detailFocus === "sources" || detailFocus === "play") {
      if (dir === "left" && detailFocus === "play") focusDetailSources();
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
    if (detailFocus === "sources" || detailFocus === "play") {
      showDetailMessage(SEARCH_LATER_TEXT);
    } else if (detailFocus === "season") {
      if (detailSeason < detailSeasons) changeSeason(detailSeason + 1);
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
    if (activeTab === "home" || activeTab === "series" || activeTab === "movies") {
      if (catalogUiMode === "rows" && catalogRows.length) {
        catalogPos[activeTab] = { r: detailOrigin.r, c: detailOrigin.c };
        focusCatalogCard(detailOrigin.r, detailOrigin.c);
      } else {
        activateCatalogTab(activeTab);
        focusMainContent();
      }
    } else {
      focusMainContent();
    }
  }

  // ======================================================================
  //  Reproductor (fase 1)
  // ======================================================================

  function cleanupVideo() {
    clearTimeout(watchdog);
    watchdog = null;
    if (video) {
      video.onplaying = null;
      video.onwaiting = null;
      video.onerror = null;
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
    screen = "player";
    hide(appEl);
    hide(detailEl);
    hide(exitEl);
    show(playerEl);
    resetMedia();
    hide(errorEl);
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
    if (customMessage) {
      errorText.textContent = customMessage;
    } else {
      errorText.textContent = "«" + ch.name + "» no responde ahora mismo. Puede que el canal esté caído o que no haya conexión a internet.";
    }
    show(errorEl);
    screen = "player";
  }

  function backFromPlayer() {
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
    if (screen === "player") {
      backFromPlayer();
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
    if (screen === "main") {
      if ((activeTab === "home" || activeTab === "series" || activeTab === "movies") &&
          catalogUiMode === "error" && catalogStatusAction) {
        catalogStatusAction();
        return;
      }
      if (mainFocus === "tab") {
        if (canFocusContent()) {
          mainFocus = "content";
          focusMainContent();
        }
        return;
      }
      if (activeTab === "tdt") {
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
    } else if (screen === "player") {
      if (!errorEl.classList.contains("hidden")) backFromPlayer();
    } else if (screen === "exit") {
      if (exitFocus === exitYes) quit();
      else cancelExit();
    }
  }

  // ======================================================================
  //  Teclado y puntero (mando webOS)
  // ======================================================================

  document.addEventListener("keydown", function (e) {
    var k = e.keyCode;
    var dir = k === 37 ? "left" : k === 39 ? "right" : k === 38 ? "up" : k === 40 ? "down" : null;
    var isBack = k === 461 || k === 27 || k === 8;
    var isOk = k === 13;
    if (!dir && !isBack && !isOk) return;
    e.preventDefault();
    if (isBack) { onBack(); return; }
    if (isOk) { onOk(); return; }
    if (screen === "main") moveMainDir(dir);
    else if (screen === "detail") moveDetail(dir);
    else if (screen === "exit" && (dir === "left" || dir === "right")) setExitFocus(exitFocus === exitNo ? exitYes : exitNo);
    else if (screen === "player") {
      osd.classList.remove("fade");
      clearTimeout(osdTimer);
      osdTimer = setTimeout(function () { osd.classList.add("fade"); }, 4000);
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
    if (activeTab !== "home" && activeTab !== "series" && activeTab !== "movies") return;
    var r = parseInt(card.getAttribute("data-r"), 10);
    var c = parseInt(card.getAttribute("data-c"), 10);
    if (isNaN(r) || isNaN(c) || !catalogRows[r] || !catalogRows[r].items[c]) return;
    focusCatalogCard(r, c);
    openDetail(catalogRows[r].items[c]);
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
    settingsOptions[idx].toggle();
  });

  detailSources.addEventListener("click", function () {
    if (screen !== "detail") return;
    focusDetailSources();
    showDetailMessage(SEARCH_LATER_TEXT);
  });
  detailPlay.addEventListener("click", function () {
    if (screen !== "detail") return;
    focusDetailPlay();
    showDetailMessage(SEARCH_LATER_TEXT);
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
    if (!isNaN(idx)) focusDetailEpisode(idx);
  });

  exitNo.addEventListener("click", function () { if (screen === "exit") cancelExit(); });
  exitYes.addEventListener("click", function () { if (screen === "exit") quit(); });

  // ======================================================================
  //  Arranque
  // ======================================================================

  stateShowAll = safeGet(KEY_SHOW_ALL) === "1";
  renderSettings();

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

  updateTabHighlight();
  switchTab("home", { focusContent: true });
})();
