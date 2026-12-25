// Roda um módulo no Chrome sem janela, com os arquivos do jogo servidos só nesta máquina, e devolve o que ele retornar.
// `codigo` é o corpo de uma função async que recebe `dados`; `arquivos` liga um endereço a um arquivo de fora do site.
// Chrome em outro lugar: variável CHROME (na nuvem do Claude ele é achado sozinho).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TIPO = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json',
  '.wasm': 'application/wasm', '.png': 'image/png', '.glb': 'model/gltf-binary' };
const NUVEM = '/opt/pw-browsers/chromium';
const CHROME = process.env.CHROME || (fs.existsSync(NUVEM) ? NUVEM : 'C:/Program Files/Google/Chrome/Application/chrome.exe');
// Windows desenha com Direct3D; Linux e Mac (sem placa de vídeo, como na nuvem) com SwiftShader.
export const CHROME_GL = process.platform === 'win32' ? ['--use-angle=d3d11']
  : ['--use-gl=angle', '--use-angle=swiftshader', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])];

export function noNavegador(codigo, dados = {}, { arquivos = {}, limite = 180000 } = {}) {
  const pagina = `<!doctype html><meta charset=utf-8><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.min.js","three/addons/":"/vendor/three/addons/"}}</script>
<script type="module">
const responder = (r) => fetch('/resposta', { method: 'POST', body: JSON.stringify(r) });
try {
  const dados = await (await fetch('/dados')).json();
  responder({ ok: await (async () => { ${codigo} })() });
} catch (e) { responder({ erro: e.stack || String(e) }); }
</script>`;
  return new Promise((resolver, rejeitar) => {
    const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'golpes-'));
    let chrome = null, acabou = false;
    const fim = (f, v) => {
      if (acabou) return;
      acabou = true;
      clearTimeout(relogio);
      const sair = () => { try { fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* fica na pasta temporária */ } f(v); };
      srv.close(); srv.closeAllConnections?.();
      if (chrome && chrome.exitCode === null) { chrome.once('exit', sair); chrome.kill(); } else sair();
    };
    const relogio = setTimeout(() => fim(rejeitar, new Error('O Chrome não respondeu a tempo')), limite);
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      if (u === '/resposta' && q.method === 'POST') {
        const b = [];
        q.on('data', (x) => b.push(x));
        q.on('end', () => { r.end(); const j = JSON.parse(Buffer.concat(b)); if (j.erro) fim(rejeitar, new Error(j.erro)); else fim(resolver, j.ok); });
        return;
      }
      if (u === '/pagina.html') { r.setHeader('content-type', 'text/html'); r.end(pagina); return; }
      if (u === '/dados') { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(dados)); return; }
      const arq = arquivos[u] || path.join(RAIZ, u);
      if (!arquivos[u] && path.relative(RAIZ, arq).startsWith('..')) { r.statusCode = 403; r.end(); return; }
      fs.readFile(arq, (e, d) => {
        if (e) { r.statusCode = 404; r.end(); return; }
        r.setHeader('content-type', TIPO[path.extname(arq)] || 'application/octet-stream');
        r.end(d);
      });
    });
    srv.listen(0, '127.0.0.1', () => {
      chrome = spawn(CHROME, ['--headless=new', ...CHROME_GL, '--enable-unsafe-swiftshader', '--no-first-run', '--mute-audio',
        `--user-data-dir=${perfil}`, `http://127.0.0.1:${srv.address().port}/pagina.html`], { stdio: 'ignore' });
      chrome.on('error', (e) => fim(rejeitar, e));
    });
  });
}
