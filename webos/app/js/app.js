/* Mi Rincón webOS 1.0.0 — Inicio con canales TDT + reproductor HLS. ES5 para webOS antiguos. */
(function () {
  "use strict";

  var rowsEl = document.getElementById("rows");
  var homeEl = document.getElementById("home");
  var playerEl = document.getElementById("player");
  var video = document.getElementById("video");
  var osd = document.getElementById("osd");
  var loadingEl = document.getElementById("loading");
  var loadingText = document.getElementById("loadingText");
  var errorEl = document.getElementById("error");
  var errorText = document.getElementById("errorText");
  var exitEl = document.getElementById("exit");
  var exitNo = document.getElementById("exitNo");
  var exitYes = document.getElementById("exitYes");

  var rows = [];          // [{ title, channels, cards: [el], strip, pos }]
  var cur = { r: 0, c: 0 };
  var screen = "home";    // home | player | exit
  var exitFocus = exitNo;
  var hls = null;
  var playToken = 0;
  var watchdog = null;
  var osdTimer = null;
  var LOAD_TIMEOUT_MS = 20000;

  function show(el) { el.classList.remove("hidden"); }
  function hide(el) { el.classList.add("hidden"); }

  // ---------- Inicio ----------
  function buildHome() {
    var data = window.TDT_ROWS || [];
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
        card.setAttribute("data-r", i);
        card.setAttribute("data-c", j);
        var pic = document.createElement("div");
        pic.className = "pic";
        if (ch.logo) {
          var img = document.createElement("img");
          img.alt = "";
          img.onerror = (function (pic, name) { return function () { pic.innerHTML = ""; addInitials(pic, name); }; })(pic, ch.name);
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
      rows.push({ title: data[i].title, channels: data[i].channels, cards: cards, strip: strip, el: rowEl, pos: 0 });
    }
    if (rows.length) focusCard(0, 0);
  }

  function addInitials(pic, name) {
    var s = document.createElement("span");
    s.className = "ini";
    s.textContent = name.replace(/[^A-Za-zÁÉÍÓÚÑ0-9 ]/g, "").split(/\s+/).map(function (w) { return w.charAt(0); }).join("").slice(0, 3).toUpperCase();
    pic.appendChild(s);
  }

  function clearFocus() {
    var f = document.querySelectorAll(".focused");
    for (var i = 0; i < f.length; i++) f[i].classList.remove("focused");
  }

  function focusCard(r, c) {
    cur.r = r; cur.c = c;
    clearFocus();
    var card = rows[r].cards[c];
    card.classList.add("focused");
    try { card.focus(); } catch (e) {}
    scrollRowIntoView(r);
    scrollCardIntoView(rows[r], c);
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
    var r = cur.r, c = cur.c;
    if (dir === "left" && c > 0) c--;
    else if (dir === "right" && c < rows[r].cards.length - 1) c++;
    else if (dir === "up" && r > 0) { r--; c = Math.min(c, rows[r].cards.length - 1); }
    else if (dir === "down" && r < rows.length - 1) { r++; c = Math.min(c, rows[r].cards.length - 1); }
    focusCard(r, c);
  }

  // ---------- Reproductor ----------
  function openChannel(ch) {
    screen = "player";
    hide(homeEl);
    show(playerEl);
    hide(errorEl);
    osd.textContent = ch.name;
    osd.classList.remove("fade");
    clearTimeout(osdTimer);
    osdTimer = setTimeout(function () { osd.classList.add("fade"); }, 4000);
    playToken++;
    tryUrl(ch, 0, playToken);
  }

  function stopPlayback() {
    playToken++;
    clearTimeout(watchdog);
    if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
    try { video.pause(); } catch (e) {}
    video.removeAttribute("src");
    try { video.load(); } catch (e) {}
  }

  function tryUrl(ch, idx, token) {
    if (token !== playToken) return;
    if (idx >= ch.urls.length) {
      showError(ch);
      return;
    }
    if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
    show(loadingEl);
    loadingText.textContent = "Cargando " + ch.name + "…";
    var url = ch.urls[idx];
    var failed = false;
    function fail() {
      if (failed || token !== playToken) return;
      failed = true;
      clearTimeout(watchdog);
      tryUrl(ch, idx + 1, token);
    }
    clearTimeout(watchdog);
    watchdog = setTimeout(fail, LOAD_TIMEOUT_MS);

    video.onplaying = function () {
      if (token !== playToken) return;
      clearTimeout(watchdog);
      hide(loadingEl);
    };
    video.onwaiting = function () { if (token === playToken && errorEl.classList.contains("hidden")) show(loadingEl); };
    video.onerror = fail;

    var nativeHls = video.canPlayType("application/vnd.apple.mpegurl") || video.canPlayType("application/x-mpegURL");
    if (nativeHls) {
      video.src = url;
    } else if (window.Hls && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.on(Hls.Events.ERROR, function (ev, data) { if (data && data.fatal) fail(); });
      hls.loadSource(url);
      hls.attachMedia(video);
    } else {
      video.src = url;
    }
    var p = video.play();
    if (p && p["catch"]) p["catch"](function () {});
  }

  function showError(ch) {
    stopPlayback();
    hide(loadingEl);
    errorText.textContent = "«" + ch.name + "» no responde ahora mismo. Puede que el canal esté caído o que no haya conexión a internet.";
    show(errorEl);
  }

  function backToHome() {
    stopPlayback();
    hide(errorEl);
    hide(loadingEl);
    hide(playerEl);
    show(homeEl);
    screen = "home";
    focusCard(cur.r, cur.c);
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
    focusCard(cur.r, cur.c);
  }
  function quit() {
    // En webOS cierra la app; en navegador intenta cerrar la ventana.
    try { if (window.PalmSystem && window.PalmSystem.platformBack) { window.close(); return; } } catch (e) {}
    try { window.close(); } catch (e) {}
    cancelExit();
  }

  function onBack() {
    if (screen === "player") backToHome();
    else if (screen === "exit") cancelExit();
    else askExit();
  }

  function onOk() {
    if (screen === "home") openChannel(rows[cur.r].channels[cur.c]);
    else if (screen === "player") { if (!errorEl.classList.contains("hidden")) backToHome(); }
    else if (screen === "exit") { if (exitFocus === exitYes) quit(); else cancelExit(); }
  }

  // ---------- Teclas (mando webOS: flechas, OK=13, Atrás=461) ----------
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
    else if (screen === "exit" && (dir === "left" || dir === "right")) setExitFocus(exitFocus === exitNo ? exitYes : exitNo);
    else if (screen === "player") { osd.classList.remove("fade"); clearTimeout(osdTimer); osdTimer = setTimeout(function () { osd.classList.add("fade"); }, 4000); }
  });

  // Ratón / puntero del mando Magic Remote (opcional)
  rowsEl.addEventListener("click", function (e) {
    var card = e.target.closest ? e.target.closest(".card") : null;
    if (!card || screen !== "home") return;
    focusCard(+card.getAttribute("data-r"), +card.getAttribute("data-c"));
    onOk();
  });
  exitNo.addEventListener("click", function () { if (screen === "exit") cancelExit(); });
  exitYes.addEventListener("click", function () { if (screen === "exit") quit(); });

  buildHome();
})();
