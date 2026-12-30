/* Mi Rincón — TDT: análisis de tdt_tv.json, filas, vista curada y utilidades de fuentes.
   Paridad con TdtRepository.kt (Android v1.0.11.1). ES5/ES6 básico para Chromium 68+. */
(function (root) {
  "use strict";

  var YT_PREFIX = "yt:";
  var WEB_PREFIX = "web:";

  var HIDDEN_MAIN_NAMES = [
    "Squirrel", "Squirrel 2", "El Toro TV", "Real Madrid TV", "Euronews",
    "La Séptima", "RNE Accesible"
  ];

  var MURCIA_KEEP_NAMES = ["La 7+", "La 7 Más", "7 Más", "7+", "La siete más"];

  var MAIN_BROADCASTERS_NAMES = [
    "Antena 3", "laSexta", "Neox", "Nova", "Mega", "Atreseries",
    "Cuatro", "Telecinco", "FDF", "Energy", "Divinity", "Be Mad", "Boing"
  ];

  var ATRESMEDIA = [
    { name: "Antena 3", slug: "antena3" },
    { name: "laSexta", slug: "lasexta" },
    { name: "Neox", slug: "neox" },
    { name: "Nova", slug: "nova" },
    { name: "Mega", slug: "mega" },
    { name: "Atreseries", slug: "atreseries" }
  ];

  var MAIN_PRIORITY = [
    "La 1", "La 2", "Antena 3", "Cuatro", "Telecinco", "laSexta", "24h",
    "Teledeporte", "Clan", "TRECE", "BOM Cine", "Squirrel", "Squirrel2",
    "El Toro TV", "Real Madrid TV", "Euronews"
  ];

  var MEDIASET_CODES = {
    telecinco: "T5",
    cuatro: "CT",
    fdf: "FD",
    energy: "EN",
    divinity: "DV",
    bemad: "BM",
    boing: "BO"
  };

  function normalize(name) {
    var s = String(name == null ? "" : name);
    if (typeof s.normalize === "function") s = s.normalize("NFD");
    s = s.replace(/[\u0300-\u036f]/g, "");
    s = s.toLowerCase();
    s = s.replace(/\+/g, "mas");
    s = s.replace(/[^a-z0-9]/g, "");
    return s;
  }

  function normalizedSet(list) {
    var out = {};
    for (var i = 0; i < list.length; i++) out[normalize(list[i])] = true;
    return out;
  }

  var HIDDEN_MAIN = normalizedSet(HIDDEN_MAIN_NAMES);
  var MURCIA_KEEP = normalizedSet(MURCIA_KEEP_NAMES);
  var MAIN_BROADCASTERS = [];
  for (var bi = 0; bi < MAIN_BROADCASTERS_NAMES.length; bi++) {
    MAIN_BROADCASTERS.push(normalize(MAIN_BROADCASTERS_NAMES[bi]));
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function distinct(list) {
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!hasOwn(seen, v)) {
        seen[v] = true;
        out.push(v);
      }
    }
    return out;
  }

  function withAtresmedia(generalistas) {
    var out = generalistas.slice();
    for (var i = 0; i < ATRESMEDIA.length; i++) {
      var entry = ATRESMEDIA[i];
      var exists = false;
      for (var j = 0; j < out.length; j++) {
        if (String(out[j].name).toLowerCase() === entry.name.toLowerCase()) {
          exists = true;
          break;
        }
      }
      if (exists) continue;
      out.push({
        id: "Generalistas::" + entry.name,
        name: entry.name,
        logo: null,
        category: "Generalistas",
        urls: [WEB_PREFIX + "https://www.atresplayer.com/directos/" + entry.slug + "/"],
        badge: "Web"
      });
    }
    return out;
  }

  function parseRows(raw) {
    var text = raw;
    if (typeof text === "string") {
      text = text.replace(/^\uFEFF/, "");
      text = JSON.parse(text);
    }
    var rootObj = text;
    if (!rootObj || !rootObj.countries || typeof rootObj.countries.length !== "number") {
      return [];
    }
    var countries = rootObj.countries;

    // España primero y después el resto de países (Internacional).
    var ordered = [];
    for (var i = 0; i < countries.length; i++) {
      var c = countries[i];
      if (!c || typeof c !== "object") continue;
      var countryName = String(c.name || "");
      var low = countryName.toLowerCase();
      if (low === "spain" || low === "españa") ordered.unshift(c);
      else ordered.push(c);
    }

    var ambits = [];
    for (var ci = 0; ci < ordered.length; ci++) {
      var arrAmbits = ordered[ci].ambits;
      if (!arrAmbits || typeof arrAmbits.length !== "number") continue;
      for (var ai = 0; ai < arrAmbits.length; ai++) {
        if (arrAmbits[ai] && typeof arrAmbits[ai] === "object") ambits.push(arrAmbits[ai]);
      }
    }

    var byAmbit = {};
    var ambitOrder = [];
    for (var a = 0; a < ambits.length; a++) {
      var ambit = ambits[a];
      var ambitName = String(ambit.name || "").trim();
      var arrChannels = ambit.channels;
      if (!arrChannels || typeof arrChannels.length !== "number") continue;
      var channels = [];
      for (var j = 0; j < arrChannels.length; j++) {
        var ch = arrChannels[j];
        if (!ch || typeof ch !== "object") continue;
        var name = String(ch.name || "").trim();
        if (!name) continue;
        var logo = String(ch.logo || "");
        if (logo.indexOf("http") !== 0) logo = null;

        var options = ch.options || [];
        var m3u8 = [];
        var youtube = [];
        var stream = [];
        for (var k = 0; k < (options.length || 0); k++) {
          var opt = options[k];
          if (!opt || typeof opt !== "object") continue;
          var fmt = String(opt.format || "").toLowerCase();
          var url = String(opt.url || "").trim();
          if (url.indexOf("http") !== 0) continue;
          if (fmt === "m3u8" || url.toLowerCase().indexOf(".m3u8") !== -1) {
            m3u8.push(url);
          } else if (fmt === "youtube" || url.toLowerCase().indexOf("youtu") !== -1) {
            youtube.push(YT_PREFIX + url);
          } else {
            stream.push(WEB_PREFIX + url);
          }
        }
        // Sin m3u8, YouTube ni stream: la web oficial del canal.
        var web = String(ch.web || "").trim();
        if (m3u8.length === 0 && youtube.length === 0 && stream.length === 0 && web.indexOf("http") === 0) {
          stream.push(WEB_PREFIX + web);
        }
        // Preferencia: m3u8 primero; si falla, se pasa a la siguiente fuente.
        var urls = distinct(m3u8.concat(youtube, stream));
        if (urls.length === 0) continue;
        var badge = null;
        if (m3u8.length > 0) badge = null;
        else if (youtube.length > 0) badge = "YouTube";
        else badge = "Web";
        channels.push({
          id: ambitName + "::" + name,
          name: name,
          logo: logo,
          category: ambitName,
          urls: urls,
          badge: badge
        });
      }
      if (channels.length > 0) {
        if (!hasOwn(byAmbit, ambitName)) ambitOrder.push(ambitName);
        byAmbit[ambitName] = channels;
      }
    }

    // Antena 3, laSexta, Neox, Nova, Mega y Atreseries ya no están en TDTChannels:
    // se abren en su directo oficial de Atresplayer.
    if (!hasOwn(byAmbit, "Generalistas")) ambitOrder.push("Generalistas");
    byAmbit["Generalistas"] = withAtresmedia(byAmbit["Generalistas"] || []);

    var allChannels = [];
    for (var oi = 0; oi < ambitOrder.length; oi++) {
      var listA = byAmbit[ambitOrder[oi]] || [];
      for (var li = 0; li < listA.length; li++) allChannels.push(listA[li]);
    }

    var mainChannels = [];
    var usedIds = {};
    for (var pi = 0; pi < MAIN_PRIORITY.length; pi++) {
      var priorityName = MAIN_PRIORITY[pi].toLowerCase();
      var match = null;
      for (var mi = 0; mi < allChannels.length; mi++) {
        var cand = allChannels[mi];
        if (String(cand.name).toLowerCase() === priorityName && !usedIds[cand.id]) {
          match = cand;
          break;
        }
      }
      if (match) {
        mainChannels.push(match);
        usedIds[match.id] = true;
      }
    }
    var generalistas = byAmbit["Generalistas"] || [];
    for (var gi = 0; gi < generalistas.length; gi++) {
      var gch = generalistas[gi];
      if (!usedIds[gch.id]) {
        usedIds[gch.id] = true;
        mainChannels.push(gch);
      }
    }

    var rows = [];
    if (mainChannels.length > 0) {
      rows.push({ id: "tdt_main", title: "En directo — Principales", channels: mainChannels });
    }

    var extraAmbits = [
      { key: "R. de Murcia", title: "En directo — Región de Murcia" },
      { key: "Informativos", title: "En directo — Informativos" },
      { key: "Deportivos", title: "En directo — Deportes" },
      { key: "Infantiles", title: "En directo — Infantiles" }
    ];
    for (var ei = 0; ei < extraAmbits.length; ei++) {
      var ex = extraAmbits[ei];
      var exList = byAmbit[ex.key] || [];
      var filtered = [];
      for (var fj = 0; fj < exList.length; fj++) {
        if (!usedIds[exList[fj].id]) filtered.push(exList[fj]);
      }
      if (filtered.length > 0) {
        rows.push({ id: "tdt_" + ex.key, title: ex.title, channels: filtered });
      }
    }

    // El resto de ámbitos (otras comunidades, internacionales...).
    for (var ri = 0; ri < ambitOrder.length; ri++) {
      var ambitName2 = ambitOrder[ri];
      if (ambitName2 === "Generalistas") continue;
      var listB = byAmbit[ambitName2] || [];
      var rest = [];
      for (var rj = 0; rj < listB.length; rj++) {
        if (!usedIds[listB[rj].id]) rest.push(listB[rj]);
      }
      if (rest.length === 0) continue;
      var rowId = "tdt_" + ambitName2;
      var already = false;
      for (var rx = 0; rx < rows.length; rx++) {
        if (rows[rx].id === rowId) {
          already = true;
          break;
        }
      }
      if (already) continue;
      for (var rk = 0; rk < rest.length; rk++) usedIds[rest[rk].id] = true;
      var cleanName = ambitName2.indexOf("Int. ") === 0 ? ambitName2.slice(5) : ambitName2;
      rows.push({ id: rowId, title: "En directo — " + cleanName, channels: rest });
    }

    return rows;
  }

  function findRow(rows, id) {
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === id) return rows[i];
    }
    return null;
  }

  /** Vista por defecto: Principales seleccionados, La 7+ de Murcia e Infantiles. */
  function curated(rows) {
    var mainRow = findRow(rows, "tdt_main");
    var mainSource = mainRow ? mainRow.channels : [];
    var main = [];
    for (var i = 0; i < mainSource.length; i++) {
      if (!HIDDEN_MAIN[normalize(mainSource[i].name)]) main.push(mainSource[i]);
    }

    var murciaRow = findRow(rows, "tdt_R. de Murcia");
    var murcia = murciaRow ? murciaRow.channels : [];
    var murciaKeep = null;
    for (var m = 0; m < murcia.length; m++) {
      if (MURCIA_KEEP[normalize(murcia[m].name)]) {
        murciaKeep = murcia[m];
        break;
      }
    }
    if (!murciaKeep) {
      for (var m2 = 0; m2 < murcia.length; m2++) {
        var n = normalize(murcia[m2].name);
        if ((n.indexOf("7") !== -1 || n.indexOf("siete") !== -1) && n.slice(-3) === "mas") {
          murciaKeep = murcia[m2];
          break;
        }
      }
    }

    var kidsRow = findRow(rows, "tdt_Infantiles");
    var kids = kidsRow ? kidsRow.channels : [];

    // Si una cadena cambia de categoría en TDTChannels, se mantiene visible en Principales.
    for (var b = 0; b < MAIN_BROADCASTERS.length; b++) {
      var wanted = MAIN_BROADCASTERS[b];
      var already = false;
      for (var a1 = 0; a1 < main.length; a1++) {
        if (normalize(main[a1].name) === wanted) {
          already = true;
          break;
        }
      }
      if (!already) {
        for (var a2 = 0; a2 < kids.length; a2++) {
          if (normalize(kids[a2].name) === wanted) {
            already = true;
            break;
          }
        }
      }
      if (already) continue;
      var found = null;
      for (var r = 0; r < rows.length && !found; r++) {
        var list = rows[r].channels || [];
        for (var c = 0; c < list.length; c++) {
          if (normalize(list[c].name) === wanted) {
            found = list[c];
            break;
          }
        }
      }
      if (found) main.push(found);
    }

    var out = [];
    if (main.length > 0) out.push({ id: "tdt_main", title: "En directo — Principales", channels: main });
    if (murciaKeep) out.push({ id: "tdt_R. de Murcia", title: "En directo — Región de Murcia", channels: [murciaKeep] });
    if (kids.length > 0) out.push({ id: "tdt_Infantiles", title: "En directo — Infantiles", channels: kids });
    return out;
  }

  function stripSourcePrefix(source) {
    if (typeof source !== "string") return "";
    if (source.indexOf(WEB_PREFIX) === 0) return source.slice(WEB_PREFIX.length);
    if (source.indexOf(YT_PREFIX) === 0) return source.slice(YT_PREFIX.length);
    return source;
  }

  function atresSlugFromUrl(url) {
    var m = /atresplayer\.com\/directos\/([^/?#]+)/i.exec(String(url || ""));
    return m ? m[1] : null;
  }

  function mediasetSlugFromUrl(url) {
    var m = /(?:mediasetinfinity\.es|mitele\.es)\/directo\/([^/?#]+)/i.exec(String(url || ""));
    return m ? m[1] : null;
  }

  function isAtresSource(source) {
    return typeof source === "string" && source.indexOf(WEB_PREFIX) === 0 && atresSlugFromUrl(source) !== null;
  }

  function isMediasetSource(source) {
    return typeof source === "string" && source.indexOf(WEB_PREFIX) === 0 && mediasetSlugFromUrl(source) !== null;
  }

  function youtubeEmbedUrl(source) {
    var url = String(source || "");
    if (url.indexOf(YT_PREFIX) === 0) url = url.slice(YT_PREFIX.length);
    var channel = /youtube\.com\/channel\/(UC[\w-]{22})/i.exec(url);
    if (channel) {
      return "https://www.youtube.com/embed/live_stream?channel=" + channel[1] + "&autoplay=1";
    }
    var video = /(?:youtube\.com\/(?:live\/|watch\?v=)|youtu\.be\/)([\w-]{11})/i.exec(url);
    if (video) {
      return "https://www.youtube.com/embed/" + video[1] + "?autoplay=1";
    }
    return null;
  }

  function mediasetCode(slug) {
    var key = String(slug || "").toLowerCase();
    return hasOwn(MEDIASET_CODES, key) ? MEDIASET_CODES[key] : null;
  }

  var api = {
    normalize: normalize,
    parseRows: parseRows,
    curated: curated,
    stripSourcePrefix: stripSourcePrefix,
    atresSlugFromUrl: atresSlugFromUrl,
    mediasetSlugFromUrl: mediasetSlugFromUrl,
    isAtresSource: isAtresSource,
    isMediasetSource: isMediasetSource,
    youtubeEmbedUrl: youtubeEmbedUrl,
    mediasetCode: mediasetCode,
    YT_PREFIX: YT_PREFIX,
    WEB_PREFIX: WEB_PREFIX
  };

  root.MiRinconTdt = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
