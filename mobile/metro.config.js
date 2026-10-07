const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");
const config = getDefaultConfig(__dirname);
// The catalog has no React/native dependencies and is shared with the API/web app.
config.watchFolders = [path.resolve(__dirname, "../shared")];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];
// `npm run mobile:tunnel` forwards /api to the local API, so the phone reaches both
// the bundle and the API through Metro's single public tunnel.
const apiProxy = process.env.SITEFLOW_API_PROXY;
if (apiProxy) {
  const http = require("node:http");
  const target = new URL(apiProxy);
  config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
    if (!req.url.startsWith("/api/")) return middleware(req, res, next);
    const upstream = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: req.url,
        method: req.method,
        headers: req.headers,
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
  };
}
module.exports = config;
