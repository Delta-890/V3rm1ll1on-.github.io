import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("./site/", import.meta.url));
const port = 8000;
const types = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".xml": "application/xml; charset=utf-8",
  ".zip": "application/zip",
};

createServer((request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    let requested = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    let file = normalize(join(root, requested));
    if (relative(root, file).startsWith("..")) throw new Error("Outside site root");
    if (statSync(file).isDirectory()) {
      if (!url.pathname.endsWith("/")) {
        response.writeHead(301, {Location: "/" + url.pathname.replace(/^\/+/, "") + "/" + url.search});
        response.end();
        return;
      }
      file = join(file, "index.html");
    }
    if (!statSync(file).isFile()) throw new Error("File unavailable");
    response.writeHead(200, {
      "Content-Type": types[extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    createReadStream(file).on("error", () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Vermillion is running at http://127.0.0.1:${port}/`);
  console.log("Keep this window open. Press Ctrl+C to stop.");
});

