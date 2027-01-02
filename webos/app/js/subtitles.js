/* Mi Rincón webOS — Subtítulos externos (OpenSubtitles sin clave + SubDL opcional), pistas de audio y sincronización. ES5 (Chromium 68+). */
(function (global) {
  "use strict";

  var OPENSUBTITLES_BASE = "https://opensubtitles-v3.strem.io";
  var SUBDL_API = "https://api.subdl.com/api/v1/subtitles";
  var SUBDL_DL = "https://dl.subdl.com";
  var KEY_SUBDL = "mirincon_subdl_key";
  var KEY_SUB_LANG = "mirincon_sub_lang";
  var LATIN_SPANISH = { spl: true, spn: true, ea: true };

  var LANG_NAMES = {
    es: "Español", spa: "Español", spl: "Español (Latino)", spn: "Español (Latino)",
    en: "Inglés", eng: "Inglés",
    ca: "Catalán", cat: "Catalán",
    eu: "Euskera", baq: "Euskera", eus: "Euskera",
    gl: "Gallego", glg: "Gallego",
    fr: "Francés", fre: "Francés", fra: "Francés",
    de: "Alemán", ger: "Alemán", deu: "Alemán",
    it: "Italiano", ita: "Italiano",
    pt: "Portugués", por: "Portugués", pob: "Portugués (BR)",
    ja: "Japonés", jpn: "Japonés",
    ko: "Coreano", kor: "Coreano",
    und: "Sin idioma"
  };

  function safeGet(k) {
    try { return global.localStorage.getItem(k); } catch (e) { return null; }
  }
  function safeSet(k, v) {
    try { global.localStorage.setItem(k, v); } catch (e) {}
  }
  function safeRemove(k) {
    try { global.localStorage.removeItem(k); } catch (e) {}
  }

  function getSubdlKey() {
    var k = safeGet(KEY_SUBDL);
    return k ? String(k).trim() : "";
  }
  function setSubdlKey(v) {
    var s = String(v || "").trim();
    if (!s) safeRemove(KEY_SUBDL);
    else safeSet(KEY_SUBDL, s);
  }
  function getPreferredSubLang() {
    return safeGet(KEY_SUB_LANG) || "es";
  }
  function setPreferredSubLang(code) {
    safeSet(KEY_SUB_LANG, code || "es");
  }

  function toIso1(code) {
    var c = String(code || "").toLowerCase().trim();
    if (c === "spa" || c === "spl" || c === "spn" || c === "es" || c === "ea" || c.indexOf("es-") === 0 || c.indexOf("es_") === 0) return "es";
    if (c === "eng" || c === "en" || c.indexOf("en-") === 0) return "en";
    if (c === "cat" || c === "ca") return "ca";
    if (c === "fre" || c === "fra" || c === "fr") return "fr";
    if (c === "ita" || c === "it") return "it";
    if (c === "por" || c === "pob" || c === "pt" || c === "pb") return "pt";
    if (c === "ger" || c === "deu" || c === "de") return "de";
    return c.slice(0, 2) || "";
  }

  function friendlyLang(code) {
    var c = String(code || "").toLowerCase().trim();
    if (!c) return "Desconocido";
    if (LANG_NAMES[c]) return LANG_NAMES[c];
    var base = c.split(/[-_]/)[0];
    if (LANG_NAMES[base]) return LANG_NAMES[base] + " (" + c + ")";
    return c.toUpperCase();
  }

  function xhrText(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        try { xhr.abort(); } catch (e) {}
        reject(new Error("Tiempo agotado"));
      }, timeoutMs || 12000);
      xhr.open("GET", url, true);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || done) return;
        done = true;
        clearTimeout(timer);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(xhr.responseText || "");
        } else {
          reject(new Error("HTTP " + xhr.status));
        }
      };
      xhr.onerror = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(new Error("Error de red"));
      };
      try { xhr.send(); } catch (e2) {
        if (!done) { done = true; clearTimeout(timer); reject(e2); }
      }
    });
  }

  function searchOpenSubtitles(media, lang) {
    if (!media || !media.imdbId) return Promise.resolve([]);
    var type = (media.mediaType === "tv" && media.season && media.episode) ? "series" : "movie";
    var id = type === "series" ? (media.imdbId + ":" + media.season + ":" + media.episode) : media.imdbId;
    var url = OPENSUBTITLES_BASE + "/subtitles/" + type + "/" + encodeURIComponent(id) + ".json";
    return xhrText(url, 12000).then(function (body) {
      var data;
      try { data = JSON.parse(body); } catch (e) { return []; }
      var subs = (data && data.subtitles) || [];
      var target = toIso1(lang || "es");
      var out = [];
      for (var i = 0; i < subs.length; i++) {
        var s = subs[i];
        if (!s || !s.url) continue;
        var iso = toIso1(s.lang);
        if (target && iso !== target) continue;
        var rawLang = String(s.lang || "").toLowerCase();
        var latino = !!LATIN_SPANISH[rawLang];
        var rel = String(s.subtitleFileName || s.movieReleaseName || ("OpenSubtitles #" + (out.length + 1)));
        if (latino && rel.toLowerCase().indexOf("latino") === -1) rel = "(Latino) " + rel;
        out.push({
          provider: "OpenSubtitles",
          id: String(s.id || s.url),
          release: rel,
          language: iso || rawLang,
          latino: latino,
          url: s.url
        });
      }
      // Castellano de España primero, latino después
      out.sort(function (a, b) {
        if (a.latino !== b.latino) return a.latino ? 1 : -1;
        return 0;
      });
      return out.slice(0, 25);
    }, function () { return []; });
  }

  function searchSubdl(media, lang) {
    var apiKey = getSubdlKey();
    if (!apiKey || !media) return Promise.resolve([]);
    var target = toIso1(lang || "es").toUpperCase() || "ES";
    var qs = "api_key=" + encodeURIComponent(apiKey) +
      "&languages=" + encodeURIComponent(target) +
      "&subs_per_page=20";
    if (media.imdbId) qs += "&imdb_id=" + encodeURIComponent(media.imdbId);
    else if (media.title) qs += "&film_name=" + encodeURIComponent(media.title);
    if (media.mediaType === "tv") {
      qs += "&type=tv";
      if (media.season) qs += "&season_number=" + encodeURIComponent(String(media.season));
      if (media.episode) qs += "&episode_number=" + encodeURIComponent(String(media.episode));
    } else {
      qs += "&type=movie";
    }
    return xhrText(SUBDL_API + "?" + qs, 12000).then(function (body) {
      var data;
      try { data = JSON.parse(body); } catch (e) { return []; }
      var items = (data && data.subtitles) || [];
      var out = [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (!it || !it.url) continue;
        var dlUrl = it.url.indexOf("http") === 0 ? it.url : (SUBDL_DL + it.url);
        out.push({
          provider: "SubDL",
          id: String(it.url),
          release: String(it.release_name || ("SubDL #" + (out.length + 1))) + (it.hi ? " [HI]" : ""),
          language: target.toLowerCase(),
          latino: false,
          url: dlUrl
        });
      }
      return out.slice(0, 20);
    }, function () { return []; });
  }

  function searchAll(media, lang) {
    return Promise.all([
      searchOpenSubtitles(media, lang),
      searchSubdl(media, lang)
    ]).then(function (lists) {
      var merged = [];
      var seen = {};
      for (var g = 0; g < lists.length; g++) {
        var arr = lists[g] || [];
        for (var i = 0; i < arr.length; i++) {
          if (seen[arr[i].url]) continue;
          seen[arr[i].url] = true;
          merged.push(arr[i]);
        }
      }
      return merged;
    });
  }

  function parseTimestamp(str) {
    var m = String(str || "").trim().match(/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/);
    if (!m) return NaN;
    var h = m[1] ? parseInt(m[1], 10) : 0;
    var min = parseInt(m[2], 10);
    var sec = parseInt(m[3], 10);
    var msStr = m[4];
    while (msStr.length < 3) msStr += "0";
    var ms = parseInt(msStr, 10);
    return h * 3600 + min * 60 + sec + ms / 1000;
  }

  function cleanCueText(raw) {
    return String(raw || "")
      .replace(/<[^>]+>/g, "")
      .replace(/{\\[^}]*}/g, "")
      .replace(/\r/g, "")
      .trim();
  }

  function parseSubtitleText(text) {
    var clean = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    var blocks = clean.split(/\n{2,}/);
    var cues = [];
    for (var i = 0; i < blocks.length; i++) {
      var lines = blocks[i].split("\n");
      var timeIdx = -1;
      for (var j = 0; j < lines.length; j++) {
        if (lines[j].indexOf("-->") !== -1) { timeIdx = j; break; }
      }
      if (timeIdx < 0) continue;
      var parts = lines[timeIdx].split("-->");
      var start = parseTimestamp(parts[0]);
      var end = parseTimestamp((parts[1] || "").trim().split(/\s+/)[0]);
      if (isNaN(start) || isNaN(end) || end <= start) continue;
      var txt = cleanCueText(lines.slice(timeIdx + 1).join("\n"));
      if (!txt) continue;
      cues.push({ start: start, end: end, text: txt });
    }
    cues.sort(function (a, b) { return a.start - b.start; });
    return cues;
  }

  function loadSubtitleUrl(url) {
    return xhrText(url, 15000).then(function (body) {
      var cues = parseSubtitleText(body);
      if (!cues.length) throw new Error("Subtítulo vacío o formato comprimido no soportado");
      return cues;
    });
  }

  function getActiveCueText(cues, currentTimeSec, offsetMs) {
    if (!cues || !cues.length) return "";
    var t = currentTimeSec + (offsetMs || 0) / 1000;
    var lines = [];
    for (var i = 0; i < cues.length; i++) {
      var c = cues[i];
      if (c.start > t) break;
      if (t >= c.start && t <= c.end) lines.push(c.text);
    }
    return lines.join("\n");
  }

  function listAudioTracks(video) {
    var out = [];
    try {
      var tracks = video && video.audioTracks;
      if (tracks && typeof tracks.length === "number" && tracks.length > 0) {
        for (var i = 0; i < tracks.length; i++) {
          var tr = tracks[i];
          if (!tr) continue;
          var label = tr.label || friendlyLang(tr.language) || ("Pista " + (i + 1));
          if (tr.language && tr.label && tr.label.toLowerCase().indexOf(tr.language.toLowerCase()) === -1) {
            label = tr.label + " (" + friendlyLang(tr.language) + ")";
          }
          out.push({ index: i, label: label, language: tr.language || "", enabled: !!tr.enabled });
        }
      }
    } catch (e) {}
    return out;
  }

  function selectAudioTrack(video, index) {
    try {
      var tracks = video && video.audioTracks;
      if (!tracks || index < 0 || index >= tracks.length) return false;
      for (var i = 0; i < tracks.length; i++) {
        try { tracks[i].enabled = (i === index); } catch (e) {}
      }
      return true;
    } catch (e2) { return false; }
  }

  function listBuiltinTextTracks(video) {
    var out = [];
    try {
      var tracks = video && video.textTracks;
      if (tracks && typeof tracks.length === "number" && tracks.length > 0) {
        for (var i = 0; i < tracks.length; i++) {
          var tr = tracks[i];
          if (!tr) continue;
          var label = tr.label || friendlyLang(tr.language) || ("Subtítulo " + (i + 1));
          out.push({ index: i, label: label, language: tr.language || "", active: tr.mode === "showing" });
        }
      }
    } catch (e) {}
    return out;
  }

  function selectBuiltinTextTrack(video, index) {
    try {
      var tracks = video && video.textTracks;
      if (!tracks) return;
      for (var i = 0; i < tracks.length; i++) {
        try { tracks[i].mode = (i === index) ? "showing" : "disabled"; } catch (e) {}
      }
    } catch (e2) {}
  }

  global.MiRinconSubtitles = {
    getSubdlKey: getSubdlKey,
    setSubdlKey: setSubdlKey,
    getPreferredSubLang: getPreferredSubLang,
    setPreferredSubLang: setPreferredSubLang,
    friendlyLang: friendlyLang,
    searchAll: searchAll,
    searchOpenSubtitles: searchOpenSubtitles,
    parseSubtitleText: parseSubtitleText,
    loadSubtitleUrl: loadSubtitleUrl,
    getActiveCueText: getActiveCueText,
    listAudioTracks: listAudioTracks,
    selectAudioTrack: selectAudioTrack,
    listBuiltinTextTracks: listBuiltinTextTracks,
    selectBuiltinTextTrack: selectBuiltinTextTrack
  };
})(window);
