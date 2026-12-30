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

var service = new Service(SERVICE_NAME);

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
  var parsedReq;
  try {
    parsedReq = urlMod.parse(req.url, true);
  } catch (e) {
    sendText(res, 400, "Petición no válida");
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
  startProxy(function (err, port) {
    if (err) {
      message.respond({ returnValue: false, errorText: String(err.message || err) });
    } else {
      message.respond({ returnValue: true, port: port });
    }
  });
});

module.exports = {
  rewritePlaylist: rewritePlaylist,
  proxyUrlFor: proxyUrlFor,
  resolveAllowed: resolveAllowed,
  isUrlAllowed: isUrlAllowed,
  _internal: function () {
    return {
      allowedHosts: allowedHosts,
      serverPort: serverPort,
      server: server
    };
  }
};
