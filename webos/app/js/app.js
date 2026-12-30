/* Mi Rincón webOS 1.1.0 — Inicio TDT (paridad Android v1.0.11.1), Ajustes y reproductor.
   JavaScript ES5/ES6 básico para Chromium 68+ (sin optional chaining, ?? ni replaceAll). */
(function () {
  "use strict";

  var rowsEl = document.getElementById("rows");
  var homeEl = document.getElementById("home");
  var settingsEl = document.getElementById("settings");
  var settingsListEl = document.getElementById("settingsList");
  var settingsBtn = document.getElementById("settingsBtn");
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

  var KEY_JSON = "mirincon_tdt_json";
  var KEY_SHOW_ALL = "mirincon_tdt_show_all";
  var TDT_JSON_URLS = [
    "https://www.tdtchannels.com/lists/tv.json",
    "https://tdtchannels.com/lists/tv.json"
  ];
  var LOAD_TIMEOUT_MS = 20000;

  var allRows = [];        // filas completas analizadas de tdt_tv.json
  var rows = [];           // filas visibles con su DOM [{ id, title, channels, cards, strip, el, pos }]
  var cur = { r: 0, c: 0 };
  var screen = "home";     // home | settings | player | exit
  var homeFocus = "card";  // card | settings
  var exitFocus = exitNo;
  var stateShowAll = false;
  var settingEls = [];
  var settingsIndex = 0;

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

  // ---------- Lista de canales ----------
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
    buildHome();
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
        buildHome();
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

  function buildHome() {
    var prevId = null;
    if (rows.length && rows[cur.r] && rows[cur.r].channels[cur.c]) {
      prevId = rows[cur.r].channels[cur.c].id;
    }
    var prevR = cur.r;
    var prevC = cur.c;

    rowsEl.innerHTML = "";
    rows = [];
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
      rows.push({ id: data[i].id || ("row" + i), title: data[i].title, channels: data[i].channels, cards: cards, strip: strip, el: rowEl, pos: 0 });
    }

    if (rows.length) {
      var newR = prevR;
      var newC = prevC;
      var found = false;
      if (prevId) {
        for (var r = 0; r < rows.length && !found; r++) {
          for (var c = 0; c < rows[r].channels.length; c++) {
            if (rows[r].channels[c].id === prevId) {
              newR = r;
              newC = c;
              found = true;
              break;
            }
          }
        }
      }
      if (newR < 0) newR = 0;
      if (newR >= rows.length) newR = rows.length - 1;
      if (newC < 0) newC = 0;
      if (newC >= rows[newR].cards.length) newC = rows[newR].cards.length - 1;
      cur.r = newR;
      cur.c = newC;
    } else {
      cur.r = 0;
      cur.c = 0;
    }

    if (screen === "home") {
      if (homeFocus === "settings" || rows.length === 0) focusSettingsButton();
      else focusCard(cur.r, cur.c);
    }
  }

  function clearFocus() {
    var f = document.querySelectorAll(".focused");
    for (var i = 0; i < f.length; i++) f[i].classList.remove("focused");
  }

  function focusCard(r, c) {
    if (!rows.length) {
      focusSettingsButton();
      return;
    }
    if (r < 0) r = 0;
    if (r >= rows.length) r = rows.length - 1;
    if (c < 0) c = 0;
    if (c >= rows[r].cards.length) c = rows[r].cards.length - 1;
    cur.r = r;
    cur.c = c;
    homeFocus = "card";
    clearFocus();
    var card = rows[r].cards[c];
    card.classList.add("focused");
    try { card.focus(); } catch (e) {}
    scrollRowIntoView(r);
    scrollCardIntoView(rows[r], c);
  }

  function focusSettingsButton() {
    homeFocus = "settings";
    clearFocus();
    settingsBtn.classList.add("focused");
    try { settingsBtn.focus(); } catch (e) {}
  }

  // Desplaza la fila horizontalmente para que la tarjeta enfocada quede visible.
  function scrollCardIntoView(row, c) {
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

  // Desplaza verticalmente la lista para que la fila enfocada quede visible.
  function scrollRowIntoView(r) {
    var row = rows[r].el;
    var top = row.offsetTop;
    var bottom = top + row.offsetHeight;
    var view = rowsEl.clientHeight;
    var st = rowsEl.scrollTop;
    if (r === 0) st = 0;
    else if (top < st) st = top;
    else if (bottom > st + view) st = bottom - view;
    if (r === rows.length - 1) st = Math.max(0, rowsEl.scrollHeight - view);
    rowsEl.scrollTop = st;
  }

  function moveHome(dir) {
    if (!rows.length) return;
    if (homeFocus === "settings") {
      if (dir === "down") focusCard(0, Math.min(cur.c, rows[0].cards.length - 1));
      return;
    }
    var r = cur.r;
    var c = cur.c;
    if (dir === "up" && r === 0) {
      focusSettingsButton();
      return;
    }
    if (dir === "left" && c > 0) c--;
    else if (dir === "right" && c < rows[r].cards.length - 1) c++;
    else if (dir === "up" && r > 0) { r--; c = Math.min(c, rows[r].cards.length - 1); }
    else if (dir === "down" && r < rows.length - 1) { r++; c = Math.min(c, rows[r].cards.length - 1); }
    focusCard(r, c);
  }

  // ---------- Ajustes ----------
  function setShowAll(value) {
    stateShowAll = !!value;
    safeSet(KEY_SHOW_ALL, stateShowAll ? "1" : "0");
    updateSettingValues();
    buildHome();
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
    clearFocus();
    settingEls[index].el.classList.add("focused");
    try { settingEls[index].el.focus(); } catch (e) {}
  }

  function openSettings() {
    screen = "settings";
    homeFocus = "settings";
    hide(homeEl);
    show(settingsEl);
    renderSettings();
    focusSetting(0);
  }

  function closeSettings() {
    hide(settingsEl);
    show(homeEl);
    screen = "home";
    if (rows.length) focusCard(cur.r, cur.c);
    else focusSettingsButton();
  }

  function moveSettings(dir) {
    if (!settingEls.length) return;
    if (dir === "up" && settingsIndex > 0) focusSetting(settingsIndex - 1);
    else if (dir === "down" && settingsIndex < settingEls.length - 1) focusSetting(settingsIndex + 1);
  }

  function toggleCurrentSetting() {
    if (!settingOptionsExists(settingsIndex)) return;
    settingsOptions[settingsIndex].toggle();
  }

  function settingOptionsExists(index) {
    return index >= 0 && index < settingsOptions.length;
  }

  // ---------- Reproductor ----------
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
    hide(homeEl);
    hide(settingsEl);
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

  function backToHome() {
    playToken++;
    resetMedia();
    hide(errorEl);
    hide(loadingEl);
    hide(playerEl);
    show(homeEl);
    screen = "home";
    homeFocus = "card";
    if (rows.length) focusCard(cur.r, cur.c);
    else focusSettingsButton();
  }

  // ---------- Salir ----------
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
    screen = "home";
    if (rows.length) focusCard(cur.r, cur.c);
    else focusSettingsButton();
  }
  function quit() {
    // En webOS cierra la app; en navegador intenta cerrar la ventana.
    try { if (window.PalmSystem && window.PalmSystem.platformBack) { window.close(); return; } } catch (e) {}
    try { window.close(); } catch (e) {}
    cancelExit();
  }

  function onBack() {
    if (screen === "player") backToHome();
    else if (screen === "settings") closeSettings();
    else if (screen === "exit") cancelExit();
    else askExit();
  }

  function onOk() {
    if (screen === "home") {
      if (homeFocus === "settings") {
        openSettings();
        return;
      }
      if (rows.length && rows[cur.r] && rows[cur.r].channels[cur.c]) {
        openChannel(rows[cur.r].channels[cur.c]);
      }
    } else if (screen === "settings") {
      toggleCurrentSetting();
    } else if (screen === "player") {
      if (!errorEl.classList.contains("hidden")) backToHome();
    } else if (screen === "exit") {
      if (exitFocus === exitYes) quit();
      else cancelExit();
    }
  }

  // ---------- Teclas (mando webOS: flechas, OK=13, Atrás=461/27/8) ----------
  document.addEventListener("keydown", function (e) {
    var k = e.keyCode;
    var dir = k === 37 ? "left" : k === 39 ? "right" : k === 38 ? "up" : k === 40 ? "down" : null;
    var isBack = k === 461 || k === 27 || k === 8;
    var isOk = k === 13;
    if (!dir && !isBack && !isOk) return;
    e.preventDefault();
    if (isBack) { onBack(); return; }
    if (isOk) { onOk(); return; }
    if (screen === "home") moveHome(dir);
    else if (screen === "settings") moveSettings(dir);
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
    if (!card || screen !== "home") return;
    focusCard(+card.getAttribute("data-r"), +card.getAttribute("data-c"));
    onOk();
  });
  settingsBtn.addEventListener("click", function () {
    if (screen === "home") openSettings();
  });
  settingsListEl.addEventListener("click", function (e) {
    var target = e.target;
    var item = target && target.closest ? target.closest(".setting") : null;
    if (!item || screen !== "settings") return;
    var idx = parseInt(item.getAttribute("data-index"), 10);
    if (!settingOptionsExists(idx)) return;
    focusSetting(idx);
    settingsOptions[idx].toggle();
  });
  exitNo.addEventListener("click", function () { if (screen === "exit") cancelExit(); });
  exitYes.addEventListener("click", function () { if (screen === "exit") quit(); });

  // ---------- Arranque ----------
  stateShowAll = safeGet(KEY_SHOW_ALL) === "1";

  var cachedText = safeGet(KEY_JSON);
  var cacheOk = false;
  if (cachedText) cacheOk = tryApplyRows(cachedText);
  if (!cacheOk && window.TDT_FALLBACK_JSON) tryApplyRows(window.TDT_FALLBACK_JSON);
  if (!rows.length) buildHome();

  // Si no hay copia válida en localStorage, se puede refrescar la copia incluida por HTTP.
  if (!cacheOk && window.location && window.location.protocol !== "file:") {
    xhrGetText("tdt_tv.json", 12000, function (text) {
      tryApplyRows(text);
    }, function () {});
  }

  fetchRemoteTdt();
})();
