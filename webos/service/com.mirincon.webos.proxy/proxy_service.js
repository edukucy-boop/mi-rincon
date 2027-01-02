/* Mi Rincón webOS — servicio local (Node) que hace de proxy HTTP en 127.0.0.1 para
   los directos de Mediaset: su CDN exige Referer y un navegador no puede ponerlo.
   Solo acepta hosts de Mediaset (directos.mediasetinfinity.es y los que aparezcan en
   sus listas m3u8) y reescribe las listas para que todo pase por el proxy. */
"use strict";

var http = require("http");
var https = require("https");
var urlMod = require("url");
var Service = require("webos-service");

var SERVICE_NAME = "com.mirincon.webos.proxy";
var BASE_PORT = 39871;
var MAX_PORT = 39920;
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
var DEFAULT_REFERER = "https://www.mediasetinfinity.es/";
var MAX_PLAYLIST_BYTES = 5 * 1024 * 1024;
var MAX_ERROR_BYTES = 64 * 1024;
var RD_ALLOWED_HOST = "api.real-debrid.com";
var RD_ALLOWED_HOSTS = {
  "api.real-debrid.com": true,
  "api.alldebrid.com": true,
  "api.torbox.app": true,
  "api.introdb.app": true
};
var MAX_RD_BODY_BYTES = 64 * 1024;
var MAX_RD_RESPONSE_BYTES = 2 * 1024 * 1024;
var RD_TIMEOUT_MS = 25000;
var ACTIVITY_TIMEOUT_SECONDS = 60;

var service = new Service(SERVICE_NAME);

function touchActivity() {
  try {
    if (service && service.activityManager) {
      service.activityManager.idleTimeout = ACTIVITY_TIMEOUT_SECONDS;
    }
  } catch (e) {}
}
touchActivity();

var allowedHosts = { "directos.mediasetinfinity.es": true };
var server = null;
var serverPort = 0;
var pendingCallbacks = null;

function isBlockedHost(host) {
  var h = String(host || "").toLowerCase();
  if (!h) return true;
  if (h === "localhost" || h.indexOf("127.") === 0 || h === "::1" || h === "[::1]") return true;
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

function isHttpUrl(parsed) {
  return !!parsed && (parsed.protocol === "http:" || parsed.protocol === "https:");
}

function isUrlAllowed(parsed) {
  if (!isHttpUrl(parsed)) return false;
  var host = String(parsed.hostname || "").toLowerCase();
  if (!host || isBlockedHost(host)) return false;
  return allowedHosts[host] === true;
}

function allowHostFromUrl(parsed) {
  if (!isHttpUrl(parsed)) return false;
  var host = String(parsed.hostname || "").toLowerCase();
  if (!host || isBlockedHost(host)) return false;
  allowedHosts[host] = true;
  return true;
}

function proxyUrlFor(absUrl, referer, port) {
  return "http://127.0.0.1:" + port + "/p?u=" + encodeURIComponent(absUrl) +
    "&r=" + encodeURIComponent(referer || DEFAULT_REFERER);
}

function resolveAllowed(rawUrl, baseUrl) {
  var abs;
  try {
    abs = urlMod.resolve(baseUrl, rawUrl);
  } catch (e) {
    return null;
  }
  var parsed = urlMod.parse(abs);
  if (!isHttpUrl(parsed)) return null;
  if (isBlockedHost(parsed.hostname)) return null;
  return abs;
}

function rewritePlaylist(text, baseUrl, referer, port) {
  var outPort = port || serverPort || 0;
  var ref = referer || DEFAULT_REFERER;
  var lines = text.split(/\r?\n/);
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (!line) {
      out.push(line);
      continue;
    }
    if (line.charAt(0) === "#") {
      var rewritten = line.replace(/URI="([^"]+)"/g, function (match, raw) {
        var abs = resolveAllowed(raw, baseUrl);
        if (!abs) return match;
        allowHostFromUrl(urlMod.parse(abs));
        return 'URI="' + proxyUrlFor(abs, ref, outPort) + '"';
      });
      rewritten = rewritten.replace(/URI='([^']+)'/g, function (match, raw) {
        var abs = resolveAllowed(raw, baseUrl);
        if (!abs) return match;
        allowHostFromUrl(urlMod.parse(abs));
        return "URI='" + proxyUrlFor(abs, ref, outPort) + "'";
      });
      out.push(rewritten);
      continue;
    }
    var trimmed = line.replace(/^\s+|\s+$/g, "");
    if (!trimmed) {
      out.push(line);
      continue;
    }
    var absLine = resolveAllowed(trimmed, baseUrl);
    if (absLine) {
      allowHostFromUrl(urlMod.parse(absLine));
      out.push(proxyUrlFor(absLine, ref, outPort));
    } else {
      out.push(line);
    }
  }
  return out.join("\n");
}

function baseHeaders(extra) {
  var headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Range, Content-Type",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Content-Type",
    "Cache-Control": "no-store"
  };
  if (extra) {
    for (var k in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, k)) headers[k] = extra[k];
    }
  }
  return headers;
}

function sendText(res, status, text) {
  var body = Buffer.from ? Buffer.from(String(text || ""), "utf8") : new Buffer(String(text || ""), "utf8");
  var headers = baseHeaders({
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": body.length
  });
  try {
    res.writeHead(status, headers);
    res.end(body);
  } catch (e) {}
}

// ---------- Proxy para servicios debrid (/rd y alias /ad) ----------
// Solo admite https://api.real-debrid.com y https://api.alldebrid.com (host exacto)
// para evitar que el proxy sirva como intermediario hacia cualquier otro destino.
// No registra URL, cabeceras ni cuerpos (pueden contener tokens o códigos de dispositivo).

function rdCorsHeaders(extra) {
  var headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Expose-Headers": "Content-Type, Content-Length",
    "Cache-Control": "no-store"
  };
  if (extra) {
    for (var k in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, k)) headers[k] = extra[k];
    }
  }
  return headers;
}

function sendRdText(res, status, text) {
  var body = Buffer.from ? Buffer.from(String(text || ""), "utf8") : new Buffer(String(text || ""), "utf8");
  var headers = rdCorsHeaders({
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": body.length
  });
  try {
    res.writeHead(status, headers);
    res.end(body);
  } catch (e) {}
}

function sendRdRaw(res, status, contentType, text) {
  var body = Buffer.from ? Buffer.from(String(text || ""), "utf8") : new Buffer(String(text || ""), "utf8");
  var headers = rdCorsHeaders({
    "Content-Type": contentType || "application/json; charset=utf-8",
    "Content-Length": body.length
  });
  try {
    res.writeHead(status, headers);
    res.end(body);
  } catch (e) {}
}

function isRdUrlAllowed(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  var parsed;
  try {
    parsed = urlMod.parse(rawUrl);
  } catch (e) {
    return false;
  }
  if (!parsed || parsed.protocol !== "https:") return false;
  if (parsed.auth) return false;
  // host incluye el puerto si se indicó; se exige exactamente el dominio, sin puerto.
  var host = String(parsed.host || "").toLowerCase();
  var hostname = String(parsed.hostname || "").toLowerCase();
  if (host !== hostname) return false;
  if (RD_ALLOWED_HOSTS[hostname] !== true) return false;
  return true;
}

function rdServiceName(hostname) {
  if (String(hostname || "").toLowerCase() === "api.alldebrid.com") return "AllDebrid";
  return "Real-Debrid";
}

function headerValue(headers, lowerName) {
  if (!headers) return "";
  for (var k in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, k) && String(k).toLowerCase() === lowerName) {
      return headers[k];
    }
  }
  return "";
}

function forwardRdRequest(method, target, inHeaders, body, callback) {
  var targetParsed = urlMod.parse(target);
  var targetHost = String(targetParsed.hostname || "").toLowerCase();
  var serviceLabel = rdServiceName(targetHost);
  var headers = {
    "User-Agent": UA,
    "Accept": "application/json"
  };
  if (inHeaders) {
    var authValue = headerValue(inHeaders, "authorization");
    var contentTypeValue = headerValue(inHeaders, "content-type");
    if (authValue) {
      headers["Authorization"] = String(authValue).replace(/[\r\n]/g, "");
    }
    if (contentTypeValue) {
      headers["Content-Type"] = String(contentTypeValue).replace(/[\r\n]/g, "");
    }
  }
  if (body && body.length) headers["Content-Length"] = body.length;
  else if (method === "POST") headers["Content-Length"] = 0;

  var settled = false;
  function finish(errStatus, errText, result) {
    if (settled) return;
    settled = true;
    callback(errStatus, errText, result);
  }

  var upReq;
  try {
    upReq = https.request({
      protocol: "https:",
      hostname: targetHost,
      port: 443,
      path: targetParsed.path || "/",
      method: method,
      headers: headers
    }, function (upRes) {
      if (settled) {
        try { upRes.resume(); } catch (e) {}
        return;
      }
      var status = upRes.statusCode || 0;
      var contentType = String(upRes.headers["content-type"] || "application/json; charset=utf-8");
      var chunks = [];
      var total = 0;
      upRes.on("data", function (chunk) {
        if (settled) return;
        total += chunk.length;
        if (total > MAX_RD_RESPONSE_BYTES) {
          try { upRes.destroy(); } catch (e2) {}
          finish(502, "Respuesta demasiado grande", null);
          return;
        }
        chunks.push(chunk);
      });
      upRes.on("end", function () {
        if (settled) return;
        var buf = Buffer.concat(chunks);
        finish(null, null, {
          status: status,
          contentType: contentType,
          text: buf.toString("utf8")
        });
      });
      upRes.on("error", function () {
        finish(502, "No se pudo conectar con " + serviceLabel, null);
      });
    });
  } catch (e3) {
    finish(502, "No se pudo conectar con " + serviceLabel, null);
    return;
  }

  upReq.on("error", function () {
    finish(502, "No se pudo conectar con " + serviceLabel, null);
  });
  upReq.setTimeout(RD_TIMEOUT_MS, function () {
    try { upReq.abort(); } catch (e4) {}
    finish(504, "Tiempo de espera agotado", null);
  });
  try {
    upReq.end(body && body.length ? body : undefined);
  } catch (e5) {
    finish(502, "No se pudo conectar con " + serviceLabel, null);
  }
}

function handleRdRequest(req, res, parsedReq) {
  if (req.method === "OPTIONS") {
    try {
      res.writeHead(204, rdCorsHeaders({}));
      res.end();
    } catch (e) {}
    return;
  }
  if (req.method !== "GET" && req.method !== "POST") {
    sendRdText(res, 405, "Método no permitido");
    return;
  }
  var target = parsedReq && parsedReq.query ? parsedReq.query.u : null;
  if (!target || typeof target !== "string") {
    sendRdText(res, 400, "Falta la URL (u)");
    return;
  }
  if (!isRdUrlAllowed(target)) {
    sendRdText(res, 403, "URL no permitida");
    return;
  }

  function forward(body) {
    forwardRdRequest(req.method, target, req.headers, body, function (errStatus, errText, result) {
      if (errStatus) {
        sendRdText(res, errStatus, errText);
        return;
      }
      sendRdRaw(res, result.status, result.contentType, result.text);
    });
  }

  if (req.method === "POST") {
    var chunks = [];
    var total = 0;
    var tooBig = false;
    req.on("data", function (chunk) {
      if (tooBig) return;
      total += chunk.length;
      if (total > MAX_RD_BODY_BYTES) {
        tooBig = true;
        chunks = [];
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", function () {
      if (tooBig) {
        sendRdText(res, 413, "Cuerpo demasiado grande");
        return;
      }
      forward(Buffer.concat(chunks));
    });
    req.on("error", function () {
      sendRdText(res, 400, "Petición no válida");
    });
  } else {
    forward(null);
  }
}

function lunaPayloadOf(message) {
  if (!message) return null;
  var payload = message.payload !== undefined ? message.payload : message;
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch (e) { return null; }
  }
  return payload && typeof payload === "object" ? payload : null;
}

function respondLuna(message, obj) {
  try {
    if (message && typeof message.respond === "function") message.respond(obj);
  } catch (e) {}
}

function handleLunaRequest(message) {
  touchActivity();
  var payload = lunaPayloadOf(message);
  if (!payload) {
    respondLuna(message, { returnValue: false, status: 400, errorText: "Petición no válida" });
    return;
  }
  var method = String(payload.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "POST") {
    respondLuna(message, { returnValue: false, status: 405, errorText: "Método no permitido" });
    return;
  }
  var target = payload.url;
  if (!target || typeof target !== "string") {
    respondLuna(message, { returnValue: false, status: 400, errorText: "Falta la URL" });
    return;
  }
  if (!isRdUrlAllowed(target)) {
    respondLuna(message, { returnValue: false, status: 403, errorText: "URL no permitida" });
    return;
  }
  var headers = payload.headers && typeof payload.headers === "object" ? payload.headers : {};
  var body = null;
  if (typeof payload.body === "string") {
    body = Buffer.from ? Buffer.from(payload.body, "utf8") : new Buffer(payload.body, "utf8");
    if (body.length > MAX_RD_BODY_BYTES) {
      respondLuna(message, { returnValue: false, status: 413, errorText: "Cuerpo demasiado grande" });
      return;
    }
  }
  forwardRdRequest(method, target, headers, body, function (errStatus, errText, result) {
    if (errStatus) {
      respondLuna(message, {
        returnValue: true,
        status: errStatus,
        contentType: "text/plain; charset=utf-8",
        text: String(errText || "")
      });
      return;
    }
    respondLuna(message, {
      returnValue: true,
      status: result.status,
      contentType: result.contentType,
      text: result.text
    });
  });
}

function handleProxyGet(req, res, targetUrl, referer, redirectsLeft) {
  var parsed = urlMod.parse(targetUrl);
  var lib = parsed.protocol === "https:" ? https : http;
  var headers = {
    "User-Agent": UA,
    "Referer": String(referer || DEFAULT_REFERER).replace(/[\r\n]/g, ""),
    "Accept": "*/*",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8"
  };
  if (req.headers && req.headers.range) headers["Range"] = req.headers.range;

  var settled = false;

  function fail(status, msg) {
    if (settled) return;
    settled = true;
    sendText(res, status, msg);
  }

  var upReq;
  try {
    upReq = lib.request({
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
      path: parsed.path || "/",
      method: "GET",
      headers: headers
    }, function (upRes) {
      var status = upRes.statusCode || 0;
      if (status >= 300 && status < 400 && upRes.headers && upRes.headers.location && redirectsLeft > 0) {
        upRes.resume();
        var nextUrl;
        try {
          nextUrl = urlMod.resolve(targetUrl, upRes.headers.location);
        } catch (e) {
          fail(502, "Redirección no válida");
          return;
        }
        var nextParsed = urlMod.parse(nextUrl);
        if (!isHttpUrl(nextParsed) || isBlockedHost(nextParsed.hostname)) {
          fail(502, "Redirección no permitida");
          return;
        }
        allowHostFromUrl(nextParsed);
        settled = true;
        handleProxyGet(req, res, nextUrl, referer, redirectsLeft - 1);
        return;
      }

      var contentType = String(upRes.headers["content-type"] || "");
      var isPlaylist = /\.m3u8(\?|#|$)/i.test(targetUrl) || /mpegurl/i.test(contentType);

      if (status < 200 || status >= 300) {
        var errChunks = [];
        var errTotal = 0;
        upRes.on("data", function (chunk) {
          if (errTotal < MAX_ERROR_BYTES) {
            errChunks.push(chunk);
            errTotal += chunk.length;
          }
        });
        upRes.on("end", function () {
          if (settled) return;
          settled = true;
          var body = Buffer.concat(errChunks);
          if (body.length > MAX_ERROR_BYTES) body = body.slice(0, MAX_ERROR_BYTES);
          var errHeaders = baseHeaders({
            "Content-Type": contentType || "text/plain; charset=utf-8",
            "Content-Length": body.length
          });
          try {
            res.writeHead(status, errHeaders);
            res.end(req.method === "HEAD" ? undefined : body);
          } catch (e) {}
        });
        upRes.on("error", function () { fail(502, "Error de lectura del canal"); });
        return;
      }

      if (isPlaylist) {
        var chunks = [];
        var total = 0;
        var tooBig = false;
        upRes.on("data", function (chunk) {
          if (tooBig) return;
          total += chunk.length;
          if (total > MAX_PLAYLIST_BYTES) {
            tooBig = true;
            try { upRes.destroy(); } catch (e) {}
            fail(502, "Lista demasiado grande");
            return;
          }
          chunks.push(chunk);
        });
        upRes.on("end", function () {
          if (settled || tooBig) return;
          settled = true;
          var text = Buffer.concat(chunks).toString("utf8");
          if (text.indexOf("#EXTM3U") !== -1) {
            text = rewritePlaylist(text, targetUrl, referer, serverPort);
          }
          var out = Buffer.from ? Buffer.from(text, "utf8") : new Buffer(text, "utf8");
          var headersOut = baseHeaders({
            "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
            "Content-Length": out.length
          });
          try {
            res.writeHead(200, headersOut);
            res.end(req.method === "HEAD" ? undefined : out);
          } catch (e) {}
        });
        upRes.on("error", function () { fail(502, "Error de lectura de la lista"); });
        return;
      }

      settled = true;
      var headersOut2 = baseHeaders({
        "Content-Type": contentType || "application/octet-stream"
      });
      if (upRes.headers["content-length"]) headersOut2["Content-Length"] = upRes.headers["content-length"];
      if (upRes.headers["content-range"]) headersOut2["Content-Range"] = upRes.headers["content-range"];
      if (upRes.headers["accept-ranges"]) headersOut2["Accept-Ranges"] = upRes.headers["accept-ranges"];
      try {
        res.writeHead(status, headersOut2);
      } catch (e) {}
      if (req.method === "HEAD") {
        upRes.resume();
        try { res.end(); } catch (e2) {}
        return;
      }
      upRes.pipe(res);
      upRes.on("error", function () {
        try { res.end(); } catch (e3) {}
      });
    });
  } catch (e4) {
    fail(502, "No se pudo conectar con el canal");
    return;
  }

  upReq.on("error", function () {
    fail(502, "No se pudo conectar con el canal");
  });
  upReq.setTimeout(20000, function () {
    try { upReq.abort(); } catch (e) {}
    fail(504, "Tiempo de espera agotado");
  });
  upReq.end();
}

function handleRequest(req, res) {
  var parsedReq;
  try {
    parsedReq = urlMod.parse(req.url, true);
  } catch (e) {
    sendText(res, 400, "Petición no válida");
    return;
  }
  if (parsedReq.pathname === "/rd" || parsedReq.pathname === "/ad") {
    handleRdRequest(req, res, parsedReq);
    return;
  }
  if (req.method === "OPTIONS") {
    try {
      res.writeHead(204, baseHeaders({}));
      res.end();
    } catch (e) {}
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 405, "Método no permitido");
    return;
  }
  if (parsedReq.pathname !== "/p") {
    sendText(res, 404, "No encontrado");
    return;
  }
  var target = parsedReq.query && parsedReq.query.u;
  if (!target || typeof target !== "string") {
    sendText(res, 400, "Falta la URL (u)");
    return;
  }
  var targetParsed = urlMod.parse(target);
  if (!isUrlAllowed(targetParsed)) {
    sendText(res, 403, "URL no permitida");
    return;
  }
  var referer = parsedReq.query && parsedReq.query.r ? String(parsedReq.query.r) : DEFAULT_REFERER;
  handleProxyGet(req, res, target, referer, 5);
}

function listenPort(port, cb) {
  var candidate = http.createServer(handleRequest);
  var done = false;
  function onError(err) {
    if (done) return;
    done = true;
    candidate.removeListener("listening", onListening);
    try { candidate.close(); } catch (e) {}
    if (err && err.code === "EADDRINUSE" && port < MAX_PORT) {
      listenPort(port + 1, cb);
    } else {
      cb(err || new Error("No se pudo abrir el proxy"));
    }
  }
  function onListening() {
    if (done) return;
    done = true;
    candidate.removeListener("error", onError);
    candidate.on("error", function () {});
    server = candidate;
    serverPort = port;
    cb(null, port);
  }
  candidate.once("error", onError);
  candidate.once("listening", onListening);
  try {
    candidate.listen(port, "127.0.0.1");
  } catch (e) {
    onError(e);
  }
}

function startProxy(cb) {
  if (server && server.listening) {
    cb(null, serverPort);
    return;
  }
  if (pendingCallbacks) {
    pendingCallbacks.push(cb);
    return;
  }
  pendingCallbacks = [cb];
  listenPort(BASE_PORT, function (err, port) {
    var cbs = pendingCallbacks || [];
    pendingCallbacks = null;
    for (var i = 0; i < cbs.length; i++) {
      try { cbs[i](err, port); } catch (e) {}
    }
  });
}

service.register("start", function (message) {
  touchActivity();
  startProxy(function (err, port) {
    if (err) {
      message.respond({ returnValue: false, errorText: String(err.message || err) });
    } else {
      message.respond({ returnValue: true, port: port });
    }
  });
});

service.register("request", function (message) {
  handleLunaRequest(message);
});

module.exports = {
  rewritePlaylist: rewritePlaylist,
  proxyUrlFor: proxyUrlFor,
  resolveAllowed: resolveAllowed,
  isUrlAllowed: isUrlAllowed,
  handleRequest: handleRequest,
  isRdUrlAllowed: isRdUrlAllowed,
  RD_ALLOWED_HOST: RD_ALLOWED_HOST,
  RD_ALLOWED_HOSTS: RD_ALLOWED_HOSTS,
  _internal: function () {
    return {
      allowedHosts: allowedHosts,
      serverPort: serverPort,
      server: server
    };
  }
};
