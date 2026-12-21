import http from 'http'; import { readFileSync, existsSync, statSync } from 'fs'; import { join, extname } from 'path'
const [root, port] = process.argv.slice(2)
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' }
http.createServer((q, s) => { let p = join(root, decodeURIComponent(q.url.split(/[?#]/)[0])); if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html'); if (!existsSync(p)) { s.writeHead(404); return s.end() } s.writeHead(200, { 'content-type': T[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(readFileSync(p)) }).listen(Number(port), '127.0.0.1')
