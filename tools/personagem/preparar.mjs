// Prepara um lutador novo: FBX da Mixamo -> tools/models_src/<nome>_mixamo.glb, pronto para o build.
// Uso: node tools/personagem/preparar.mjs <arquivo.fbx> <nome> [--saida=arquivo.glb] [--blend=arquivo.blend] [--malha=original.glb] [--trocar]
// Blender em outro lugar: variável BLENDER.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.join(AQUI, '../..');
const args = process.argv.slice(2), opc = (n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const [fbx, nome] = args.filter((a) => !a.startsWith('--'));
if (!fbx || !/^[a-z0-9_]+$/.test(nome || '')) {
  console.error('Uso: node tools/personagem/preparar.mjs <arquivo.fbx> <nome_em_minusculas> [--saida=] [--blend=] [--malha=] [--trocar]');
  process.exit(2);
}
const saida = path.resolve(opc('saida') || path.join(RAIZ, 'tools/models_src', `${nome}_mixamo.glb`));
if (fs.existsSync(saida) && !args.includes('--trocar')) {
  console.error(`${saida} já existe. Use --trocar para substituir.`); process.exit(2);
}
const pastas = 'C:/Program Files/Blender Foundation';
const blender = process.env.BLENDER
  || (fs.existsSync(pastas) ? fs.readdirSync(pastas).sort().reverse().map((d) => `${pastas}/${d}/blender.exe`).find((f) => fs.existsSync(f)) : null) || 'blender';
const roda = (cmd, a, o = {}) => {
  const r = spawnSync(cmd, a, { encoding: 'utf8', ...o });
  if (r.error || r.status) { console.error(r.error?.message || r.stdout + r.stderr); process.exit(1); }
  return r.stdout;
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lutador-')), passo = path.join(tmp, 'passo.glb');
try {
  const blend = opc('blend'), malha = opc('malha');
  const log = roda(blender, ['-b', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '-P', path.join(AQUI, 'preparar.py'), '--',
    path.resolve(fbx), passo, ...(blend || malha ? [blend ? path.resolve(blend) : '-'] : []), ...(malha ? [path.resolve(malha)] : [])]);
  console.log(log.split('\n').filter((l) => /^(PREPARAR|ERRO)/.test(l)).join('\n'));
  console.log(roda(process.execPath, ['match_rig.mjs', passo, saida], { cwd: path.join(RAIZ, 'tools/optimize') }).trim());
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
const v = spawnSync(process.execPath, [path.join(AQUI, 'verificar.mjs'), saida], { stdio: 'inherit' });
process.exit(v.status);
