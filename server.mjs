import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
const root = fileURLToPath(new URL("./dist/", import.meta.url));
const cfg = JSON.parse(
  await readFile(new URL("./src/backend.public.json", import.meta.url), "utf8"),
);
const api = new URL(process.env.VITE_SUPABASE_URL || cfg.url).origin;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};
await stat(path.join(root, "index.html"));
http
  .createServer(async (req, res) => {
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' ${api}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    try {
      if (!["GET", "HEAD"].includes(req.method)) {
        res.writeHead(405, { Allow: "GET, HEAD" });
        return res.end();
      }
      const url = new URL(req.url, "http://localhost");
      const pathname = decodeURIComponent(url.pathname);
      const asset = pathname === "/" ? "index.html" : pathname.slice(1);
      if (
        !/^(index\.html|mark\.svg|Manrope\.ttf|OFL\.txt|InstrumentSerif-Regular\.ttf|InstrumentSerif-OFL\.txt|daybook-campus\.webp|assets\/[\w.-]+)$/.test(
          asset,
        )
      ) {
        res.writeHead(404);
        return res.end();
      }
      const file = path.join(root, asset),
        info = await stat(file);
      res.writeHead(200, {
        "Content-Type": types[path.extname(file)] || "application/octet-stream",
        "Content-Length": info.size,
        "Cache-Control": asset.startsWith("assets/")
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      });
      if (req.method === "HEAD") return res.end();
      await pipeline(createReadStream(file), res);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  })
  .listen(
    Number(process.env.PORT || 4173),
    process.env.HOST || "127.0.0.1",
    () => console.log("Schoolday web server listening"),
  );
