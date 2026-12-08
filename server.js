#!/usr/bin/env node
/* Impressione sonora · server per la mappa
   Gira sul computer in aula. Riceve le impressioni dai telefoni e le restituisce alla mappa.
   Nessuna dipendenza: basta Node 18 o più recente.

   Avvio:      node server.js            (porta 8080)
               PORT=9000 node server.js  (altra porta)
   Dati:       cartella ./dati (impressioni.json e i file audio in ./dati/audio)
   Pagine:     il server serve anche il sito: /  (app per i telefoni)  e  /mappa.html  (mappa per l'iPad)

   Il microfono dei telefoni funziona solo su HTTPS: per renderlo raggiungibile usa un tunnel,
   per esempio  cloudflared tunnel --url http://localhost:8080  (vedi MAPPA.md). */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT) || 8080;
const ROOT = __dirname;
const DATA = path.join(ROOT, 'dati');
const AUDIO = path.join(DATA, 'audio');
const DB = path.join(DATA, 'impressioni.json');
const MAX_BODY = 25 * 1024 * 1024;   // un mix di 20 s in WAV stereo sta abbondantemente sotto
/* cancellazione dalla mappa: attiva solo se il server ha un PIN (variabile d'ambiente CANCELLA_PIN).
   Le impressioni cancellate non spariscono: finiscono in dati/cancellate/ e in dati/cancellate.json, recuperabili a mano. */
const PIN = String(process.env.CANCELLA_PIN || '').trim();
const BIN = path.join(DATA, 'cancellate');
const BIN_DB = path.join(DATA, 'cancellate.json');

fs.mkdirSync(AUDIO, { recursive: true });
let list = [];
try { list = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch (e) { list = []; }
function save(){ const tmp = DB + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(list, null, 1)); fs.renameSync(tmp, DB); }
let bin = []; try { bin = JSON.parse(fs.readFileSync(BIN_DB, 'utf8')); } catch (e) { bin = []; }
/* i numeri non si riusano: una nuova impressione non prende mai il numero di una cancellata */
let lastIssued = Math.max(0, ...list.map((x) => x.id), ...bin.map((x) => x.id));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };

function cors(res){ res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Pin'); }
function json(res, code, obj){ cors(res); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
const num = (v, a, b) => (typeof v === 'number' && isFinite(v) && v >= a && v <= b) ? v : null;

/* tiene solo i campi attesi, con tipi e intervalli controllati */
function clean(meta){
  const KEYS = ['tonica', 'segnale', 'soundmark'];
  const geo = meta && meta.geo && num(meta.geo.lat, -90, 90) !== null && num(meta.geo.lon, -180, 180) !== null
    ? { lat: meta.geo.lat, lon: meta.geo.lon, acc: num(meta.geo.acc, 0, 100000) } : null;
  const layers = {};
  for (const k of KEYS){ const l = meta && meta.layers && meta.layers[k]; if (!l) continue;
    layers[k] = { on: !!l.on, frac: num(l.frac, 0, 1) || 0,
      pad: l.pad && num(l.pad.x, 0, 1) !== null && num(l.pad.y, 0, 1) !== null ? { x: l.pad.x, y: l.pad.y } : null,
      fig: l.fig && typeof l.fig === 'object' ? JSON.parse(JSON.stringify(l.fig).slice(0, 2000)) : null,
      /* punto e direzione (gradi dal nord) della singola traccia: servono al percorso del cono sulla mappa */
      geo: l.geo && num(l.geo.lat, -90, 90) !== null && num(l.geo.lon, -180, 180) !== null
        ? { lat: l.geo.lat, lon: l.geo.lon, acc: num(l.geo.acc, 0, 100000), hdg: num(l.geo.hdg, 0, 360) } : null }; }
  return { post: meta && (meta.post === 'cono' || meta.post === 'cuscino') ? meta.post : null, geo, layers, dur: num(meta && meta.dur, 0, 120) };
}

function serveFile(req, res, rel){
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403); return res.end(); }
  const base = path.basename(file);
  if (base.startsWith('.') || base === 'server.js' || file.startsWith(DATA + path.sep) && !file.startsWith(AUDIO + path.sep)) { res.writeHead(404); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('non trovato'); }
    cors(res); res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); return res.end(); }

  if (url.pathname === '/api/ping') return json(res, 200, { ok: true, n: list.length });

  if (url.pathname === '/api/impressioni' && req.method === 'GET') {
    const dopo = Number(url.searchParams.get('dopo')) || 0;
    return json(res, 200, { impressioni: list.filter((x) => x.id > dopo), totale: list.length, ids: list.map((x) => x.id), cancella: !!PIN });
  }

  const del = /^\/api\/impressioni\/(\d+)$/.exec(url.pathname);
  if (del && req.method === 'DELETE') {
    if (!PIN) return json(res, 403, { errore: 'cancellazione non attiva: manca CANCELLA_PIN sul server' });
    if (String(req.headers['x-pin'] || '') !== PIN) return json(res, 403, { errore: 'PIN errato' });
    const id = Number(del[1]), i = list.findIndex((x) => x.id === id);
    if (i < 0) return json(res, 404, { errore: 'impressione non trovata' });
    const item = list[i]; fs.mkdirSync(BIN, { recursive: true });
    try { fs.renameSync(path.join(AUDIO, id + '.wav'), path.join(BIN, id + '.wav')); } catch (e) {}
    bin.push(Object.assign({}, item, { cancellata: new Date().toISOString() }));
    const tmp = BIN_DB + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(bin, null, 1)); fs.renameSync(tmp, BIN_DB);
    list.splice(i, 1); save();
    console.log('impressione n. ' + id + ' cancellata (spostata in ' + BIN + ')');
    return json(res, 200, { ok: true, id });
  }

  if (url.pathname === '/api/impressioni' && req.method === 'POST') {
    let size = 0; const parts = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { json(res, 413, { errore: 'troppo grande' }); req.destroy(); } else parts.push(c); });
    req.on('end', () => {
      if (res.writableEnded) return;
      let body; try { body = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch (e) { return json(res, 400, { errore: 'JSON non valido' }); }
      const wav = typeof body.wav === 'string' ? Buffer.from(body.wav, 'base64') : null;
      if (!wav || wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF') return json(res, 400, { errore: 'audio mancante' });
      const id = ++lastIssued;
      fs.writeFileSync(path.join(AUDIO, id + '.wav'), wav);
      const item = Object.assign({ id, ora: new Date().toISOString(), audio: 'dati/audio/' + id + '.wav' }, clean(body.meta || {}));
      list.push(item); save();
      console.log('impressione n. ' + id + (item.geo ? ' · ' + item.geo.lat.toFixed(5) + ', ' + item.geo.lon.toFixed(5) : ' · senza posizione'));
      return json(res, 201, { id });
    });
    return;
  }

  if (req.method === 'GET') return serveFile(req, res, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
  res.writeHead(405); res.end();
});

server.listen(PORT, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log('\nImpressione sonora · server attivo sulla porta ' + PORT);
  console.log('  su questo computer:  http://localhost:' + PORT + '/   e   http://localhost:' + PORT + '/mappa.html');
  ips.forEach((ip) => console.log('  nella rete locale:   http://' + ip + ':' + PORT + '/mappa.html'));
  console.log('  impressioni salvate: ' + list.length + '  (cartella ' + DATA + ')');
  console.log('  cancellazione dalla mappa: ' + (PIN ? 'attiva (CANCELLA_PIN impostato)' : 'non attiva (imposta CANCELLA_PIN per attivarla)'));
  console.log('\nPer i telefoni serve HTTPS: in un altro terminale  cloudflared tunnel --url http://localhost:' + PORT + '\n');
});
