// Catálogo em imagem: o boneco mestre no instante do acerto de cada golpe da biblioteca.
// Uso: node tools/golpes/fotos.mjs <saida.jpg> [golpe ...]   (com golpes: cada um em 6 instantes, do começo ao fim)
import fs from 'node:fs';
import { GOLPES, tocar } from '../../src/render/golpes.js';
import { fotografar } from './medir.mjs';

const [, , saida, ...so] = process.argv;
if (!saida) { console.error('Uso: node tools/golpes/fotos.mjs <saida.jpg> [golpe ...]'); process.exit(2); }
for (const id of so) if (!GOLPES[id]) { console.error(`Golpe fora da biblioteca: ${id}`); process.exit(2); }

const ARTE = { boxe: 'Boxe', muaythai: 'Muay thai', taekwondo: 'Taekwondo', capoeira: 'Capoeira', mma: 'MMA', futebol: 'Futebol',
  rua: 'Rua', arma: 'Com objeto', poder: 'Poder', movimento: 'Movimento' };
const COR = { boxe: '#ff8a7a', muaythai: '#ffc46b', taekwondo: '#8fd0ff', capoeira: '#9be39b', mma: '#d7b2ff', futebol: '#fff08a',
  rua: '#ffb0d8', arma: '#c9d2dc', poder: '#7ff0e0', movimento: '#b0b4cc' };
const ficha = (id) => ({ toca: tocar(id), titulo: GOLPES[id].nome, cor: COR[GOLPES[id].arte] });

let itens, colunas = 8;
if (so.length) {
  colunas = 6;
  itens = so.flatMap((id) => {
    const [, t0, a0, a1, t3] = tocar(id);
    return [[t0, 'começo'], [(t0 + a0) / 2, 'preparação'], [a0, 'ACERTA'], [a1, 'ACERTA'], [(a1 + t3) / 2, 'volta'], [t3, 'fim']]
      .map(([t, fase]) => ({ ...ficha(id), t, sub: `${fase} · ${t.toFixed(2)} s` }));
  });
} else {
  const ordem = Object.keys(ARTE);
  itens = Object.keys(GOLPES).sort((a, b) => ordem.indexOf(GOLPES[a].arte) - ordem.indexOf(GOLPES[b].arte))
    .map((id) => { const [, , a0, a1] = tocar(id); return { ...ficha(id), t: (a0 + a1) / 2, sub: `${ARTE[GOLPES[id].arte]} · ${id}` }; });
}
fs.writeFileSync(saida, await fotografar(itens, { colunas }));
console.log(`${saida}: ${itens.length} fotos`);
