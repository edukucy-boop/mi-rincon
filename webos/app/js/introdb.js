/* Mi Rincón webOS — IntroDB (Omitir intro / resumen / créditos). ES5 (Chromium 68+). */
(function (global) {
  "use strict";

  var BASE = "https://api.introdb.app/segments";
  var KEY_AUTO_SKIP = "mirincon_auto_skip_intro";
  var cache = {};

  function safeGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) {} }

  function isAutoSkipEnabled() {
    return safeGet(KEY_AUTO_SKIP) === "1";
  }
  function setAutoSkipEnabled(v) {
    safeSet(KEY_AUTO_SKIP, v ? "1" : "0");
  }

  function parseRange(obj) {
    if (!obj || typeof obj !== "object") return null;
    var start = typeof obj.start_ms === "number" ? obj.start_ms :
      (typeof obj.start_sec === "number" ? Math.round(obj.start_sec * 1000) : null);
    var end = typeof obj.end_ms === "number" ? obj.end_ms :
      (typeof obj.end_sec === "number" ? Math.round(obj.end_sec * 1000) : null);
    if (start === null || end === null || !isFinite(start) || !isFinite(end) || end <= start) return null;
    return { startMs: start, endMs: end };
  }

  function fetchSegments(imdbId, season, episode) {
    if (!imdbId || !season || !episode) return Promise.resolve(null);
    var key = imdbId + ":" + season + ":" + episode;
    if (cache.hasOwnProperty(key)) return Promise.resolve(cache[key]);
    var url = BASE + "?imdb_id=" + encodeURIComponent(imdbId) +
      "&season=" + encodeURIComponent(String(season)) +
      "&episode=" + encodeURIComponent(String(episode));
    return new Promise(function (resolve) {
      if (global.WebOSServiceBridge) {
        try {
          var b = new global.WebOSServiceBridge();
          var bDone = false;
          var bTimer = setTimeout(function () { if (!bDone) { bDone = true; resolve(null); } }, 6000);
          b.onservicecallback = function (msg) {
            if (bDone) return;
            bDone = true; clearTimeout(bTimer);
            try {
              var r = JSON.parse(msg || "{}");
              if (r && r.status === 200 && r.body) {
                var root = JSON.parse(r.body);
                var segs = { intro: parseRange(root.intro), recap: parseRange(root.recap), outro: parseRange(root.outro), postCredits: parseRange(root.post_credits) };
                cache[key] = segs; resolve(segs); return;
              }
            } catch (e) {}
            cache[key] = null; resolve(null);
          };
          b.call("luna://com.mirincon.webos.proxy/rdRequest", JSON.stringify({ method: "GET", url: url }));
          return;
        } catch (e0) {}
      }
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
        if (xhr.status === 200) {
          try {
            var root = JSON.parse(xhr.responseText || "{}");
            var segs = {
              intro: parseRange(root.intro),
              recap: parseRange(root.recap),
              outro: parseRange(root.outro),
              postCredits: parseRange(root.post_credits)
            };
            cache[key] = segs;
            resolve(segs);
            return;
          } catch (e) {}
        }
        cache[key] = null;
        resolve(null);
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

  global.MiRinconIntroDb = {
    fetchSegments: fetchSegments,
    isAutoSkipEnabled: isAutoSkipEnabled,
    setAutoSkipEnabled: setAutoSkipEnabled
  };
})(window);
