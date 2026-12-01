import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 5179);
const types = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".json":"application/json; charset=utf-8", ".svg":"image/svg+xml" };

createServer((req,res) => {
  const pathname = decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  const relative = normalize(pathname).replace(/^([/\\\\]|\\.\\.(?:[/\\\\]|$))+/,"");
  const file = join(root,relative || "index.html");
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404,{"content-type":"text/plain; charset=utf-8"}); res.end("Not found"); return;
  }
  res.writeHead(200,{"content-type":types[extname(file)] || "application/octet-stream"});
  createReadStream(file).pipe(res);
}).listen(port,() => process.stdout.write(`NOIR listening at http://localhost:${port}\\n`));
