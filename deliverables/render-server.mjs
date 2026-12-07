import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = join(root, 'metro-koi-user-guide-bn-female.webm');
const server = createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/finish') {
      const parts = [];
      for await (const part of req) parts.push(part);
      const video = Buffer.concat(parts);
      await writeFile(output, video);
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
      console.log(`Saved ${output} (${video.length} bytes)`);
      setTimeout(() => server.close(), 1000);
      return;
    }
    const rel = req.url === '/' ? 'video-renderer.html' : decodeURIComponent(req.url.slice(1));
    const file = normalize(join(root, rel));
    if (!file.toLowerCase().startsWith(root.toLowerCase())) { res.writeHead(403).end(); return; }
    const data = await readFile(file);
    const ext = extname(file).toLowerCase();
    const type = ext === '.html' ? 'text/html; charset=utf-8' : ext === '.json' ? 'application/json' : ext === '.mp3' ? 'audio/mpeg' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' }).end(data);
  } catch (e) {
    res.writeHead(404).end(String(e));
  }
});
server.listen(4177, '127.0.0.1', () => console.log('User-guide video renderer ready at http://127.0.0.1:4177/'));
