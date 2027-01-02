/* Mi Rincón webOS — Perfiles con PIN infantil, temas (Mi Rincón / OLED / Cristal), modo ligero, salvapantallas, intro, idioma UI, filas y copia/caché. ES5 (Chromium 68+). */
(function (global) {
  "use strict";

  var KEY_PROFILES = "mirincon_profiles_v1";
  var KEY_ACTIVE_PROFILE = "mirincon_active_profile";
  var KEY_THEME = "mirincon_theme";
  var KEY_LIGHTWEIGHT = "mirincon_lightweight";
  var KEY_SCREENSAVER = "mirincon_screensaver_min";
  var KEY_INTRO_ALWAYS = "mirincon_intro_always";
  var KEY_ONBOARDED = "mirincon_onboarded_v1";
  var KEY_UI_LANG = "mirincon_ui_lang";
  var KEY_HOME_ROWS = "mirincon_home_rows_v1";

  var DEFAULT_PROFILES = [
    { id: "default", name: "Principal", avatar: "MR", color: "#e53935", kids: false, pin: "" }
  ];

  function safeGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) {} }
  function safeRemove(k) { try { global.localStorage.removeItem(k); } catch (e) {} }

  function getProfiles() {
    var raw = safeGet(KEY_PROFILES);
    if (!raw) return DEFAULT_PROFILES.slice();
    try {
      var arr = JSON.parse(raw);
      if (Object.prototype.toString.call(arr) === "[object Array]" && arr.length) return arr;
    } catch (e) {}
    return DEFAULT_PROFILES.slice();
  }

  function saveProfiles(arr) {
    safeSet(KEY_PROFILES, JSON.stringify(arr && arr.length ? arr : DEFAULT_PROFILES));
  }

  function getActiveId() {
    return safeGet(KEY_ACTIVE_PROFILE) || "default";
  }

  function getActiveProfile() {
    var id = getActiveId();
    var list = getProfiles();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return list[0];
  }

  function setActiveProfile(id) {
    safeSet(KEY_ACTIVE_PROFILE, id || "default");
  }

  function addProfile(name, kids, pin) {
    var list = getProfiles();
    var colors = ["#e53935", "#1e88e5", "#43a047", "#fb8c00", "#8e24aa", "#00acc1"];
    var id = "p" + Date.now();
    var cleanName = String(name || "Perfil").trim().slice(0, 20) || "Perfil";
    var p = {
      id: id,
      name: cleanName,
      avatar: cleanName.slice(0, 2).toUpperCase(),
      color: colors[list.length % colors.length],
      kids: !!kids,
      pin: String(pin || "").replace(/\D/g, "").slice(0, 4)
    };
    list.push(p);
    saveProfiles(list);
    return p;
  }

  function deleteProfile(id) {
    if (!id || id === "default") return false;
    var list = getProfiles();
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id !== id) out.push(list[i]);
    }
    saveProfiles(out);
    if (getActiveId() === id) setActiveProfile("default");
    return true;
  }

  function getTheme() { return safeGet(KEY_THEME) || "mirincon"; }
  function setTheme(t) {
    var v = (t === "oled" || t === "cristal") ? t : "mirincon";
    safeSet(KEY_THEME, v);
    applyTheme();
  }
  function isLightweight() { return safeGet(KEY_LIGHTWEIGHT) === "1"; }
  function setLightweight(v) {
    safeSet(KEY_LIGHTWEIGHT, v ? "1" : "0");
    applyTheme();
  }
  function applyTheme() {
    var body = global.document && global.document.body;
    if (!body) return;
    body.setAttribute("data-theme", getTheme());
    body.setAttribute("data-lightweight", isLightweight() ? "1" : "0");
  }

  function getScreensaverMin() {
    var v = parseInt(safeGet(KEY_SCREENSAVER), 10);
    return isNaN(v) ? 5 : v;
  }
  function setScreensaverMin(min) {
    safeSet(KEY_SCREENSAVER, String(min));
  }

  function isIntroAlways() {
    var v = safeGet(KEY_INTRO_ALWAYS);
    return v === null ? true : (v === "1");
  }
  function setIntroAlways(v) {
    safeSet(KEY_INTRO_ALWAYS, v ? "1" : "0");
  }

  function isOnboarded() { return safeGet(KEY_ONBOARDED) === "1"; }
  function setOnboarded(v) { safeSet(KEY_ONBOARDED, v ? "1" : "0"); }

  function getUiLang() { return safeGet(KEY_UI_LANG) === "en" ? "en" : "es"; }
  function setUiLang(lang) { safeSet(KEY_UI_LANG, lang === "en" ? "en" : "es"); }

  function getHomeRowPrefs() {
    var raw = safeGet(KEY_HOME_ROWS);
    var def = { hero: true, top10: true, platforms: true, recommendations: true };
    if (!raw) return def;
    try {
      var o = JSON.parse(raw) || {};
      return {
        hero: o.hero !== false,
        top10: o.top10 !== false,
        platforms: o.platforms !== false,
        recommendations: o.recommendations !== false
      };
    } catch (e) { return def; }
  }
  function setHomeRowPref(k, v) {
    var p = getHomeRowPrefs();
    p[k] = !!v;
    safeSet(KEY_HOME_ROWS, JSON.stringify(p));
  }

  function clearCaches() {
    var keys = ["mirincon_tdt_json", "mirincon_imdb_cache_v1"];
    for (var i = 0; i < keys.length; i++) safeRemove(keys[i]);
  }

  function exportSettings() {
    var out = {};
    var include = [
      "mirincon_source_lang", "mirincon_max_quality", "mirincon_show_all_tdt",
      "mirincon_only_released", "mirincon_auto_skip_intro", "mirincon_hide_spoilers",
      "mirincon_theme", "mirincon_lightweight", "mirincon_screensaver_min",
      "mirincon_intro_always", "mirincon_ui_lang", "mirincon_home_rows_v1",
      "mirincon_source_exclusions_v1", "mirincon_extra_addons_v1", "mirincon_debrid_backup"
    ];
    for (var i = 0; i < include.length; i++) {
      var v = safeGet(include[i]);
      if (v !== null) out[include[i]] = v;
    }
    return JSON.stringify(out);
  }

  function importSettings(jsonStr) {
    var obj = JSON.parse(String(jsonStr || "{}"));
    if (!obj || typeof obj !== "object") return 0;
    var count = 0;
    for (var k in obj) {
      if (obj.hasOwnProperty(k) && k.indexOf("mirincon_") === 0 && typeof obj[k] === "string") {
        safeSet(k, obj[k]);
        count++;
      }
    }
    applyTheme();
    return count;
  }

  global.MiRinconProfiles = {
    getProfiles: getProfiles, getActiveId: getActiveId, getActiveProfile: getActiveProfile,
    setActiveProfile: setActiveProfile, addProfile: addProfile, deleteProfile: deleteProfile,
    getTheme: getTheme, setTheme: setTheme, isLightweight: isLightweight, setLightweight: setLightweight, applyTheme: applyTheme,
    getScreensaverMin: getScreensaverMin, setScreensaverMin: setScreensaverMin,
    isIntroAlways: isIntroAlways, setIntroAlways: setIntroAlways,
    isOnboarded: isOnboarded, setOnboarded: setOnboarded,
    getUiLang: getUiLang, setUiLang: setUiLang,
    getHomeRowPrefs: getHomeRowPrefs, setHomeRowPref: setHomeRowPref,
    clearCaches: clearCaches, exportSettings: exportSettings, importSettings: importSettings
  };
})(window);
