// Peça "orbita": o serviço no centro e de 3 a 6 pilares em volta, como esferas de vidro numa órbita que gira devagar.
// Sem interação, os pilares acendem um por vez e o texto de cada um aparece num painel ao lado do título.
// Uso no montador: import { secao } from './peca-orbita.mjs'; secao(x, h, { id })
// x: { olho, titulo, paragrafos, centro, itens: [{ titulo, texto }] ou ["texto simples"], botao: [rotulo, link] | { texto, link } | true | false }
export function secao(x = {}, h, ctx = {}) {
  const id = String(ctx.id || x.id || 'orbita');
  const uid = id.replace(/[^\w-]/g, '') || 'orbita';
  const itens = (Array.isArray(x.itens) ? x.itens : [])
    .map(i => typeof i === 'string' ? { titulo: i, texto: '' } : { titulo: i?.titulo ?? i?.nome ?? '', texto: i?.texto ?? i?.descricao ?? '' })
    .filter(i => String(i.titulo).trim()).slice(0, 6);
  const n = itens.length;
  const paras = Array.isArray(x.paragrafos) ? x.paragrafos : x.paragrafos ? [x.paragrafos] : x.texto ? [x.texto] : [];
  const dois = v => String(v).padStart(2, '0');
  const r1 = v => Math.round(v * 100) / 100;

  // geometria (unidades do viewBox 0 0 100 100 = porcentagem da arte)
  const D = { 3: 26, 4: 25, 5: 24 }[n] || 23;   // diâmetro de cada esfera (com folga entre elas para a órbita aparecer)
  const R = 36.5, C = 14;                        // raio da órbita (o anel passa pelo meio das esferas) e raio do centro
  const pos = itens.map((_, k) => { const a = k / Math.max(n, 1) * Math.PI * 2; return { s: Math.sin(a), c: Math.cos(a) }; });

  let b = x.botao;
  if (b === undefined || b === true) b = h.acao ? [h.acao.texto, h.acao.link] : null;
  if (b && !Array.isArray(b)) b = [b.texto || b.rotulo, b.link];
  const botao = b && b[0] && b[1] ? h.botao(b[0], b[1], 'p-orbita-botao') : '';

  const linhas = pos.map((p, k) => {
    const d = `M${r1(50 + (C + 1.4) * p.s)} ${r1(50 - (C + 1.4) * p.c)} L${r1(50 + (R - D / 2 + .6) * p.s)} ${r1(50 - (R - D / 2 + .6) * p.c)}`;
    return `<g class="p-orbita-linha${k ? '' : ' ativo'}" style="--k:${k}"><path class="traco" pathLength="1" d="${d}"/><path class="luz" pathLength="1" d="${d}"/></g>`;
  }).join('');

  const pilares = itens.map((it, k) => {
    const p = pos[k];
    return `<button type="button" class="p-orbita-pilar${k ? '' : ' ativo'}" data-k="${k}" style="--k:${k};left:${r1(50 + R * p.s)}%;top:${r1(50 - R * p.c)}%" aria-label="${h.e(it.titulo)}${it.texto ? ': ' + h.e(it.texto) : ''}" aria-pressed="${k ? 'false' : 'true'}"><span class="p-orbita-giro"><span class="p-orbita-esfera"><span class="p-orbita-nome">${h.e(it.titulo)}</span><span class="p-orbita-numero" aria-hidden="true">${dois(k + 1)}</span></span></span></button>`;
  }).join('');

  const vezes = itens.map((it, k) => `<div class="p-orbita-vez${k ? '' : ' ativo'}" data-k="${k}"><span class="p-orbita-conta">${dois(k + 1)}<small> / ${dois(n)}</small></span><h3>${h.t(it.titulo)}</h3>${it.texto ? `<p>${h.t(it.texto)}</p>` : ''}</div>`).join('');

  const lista = itens.map((it, k) => `<li class="${k ? '' : 'ativo'}" data-k="${k}"><b>${dois(k + 1)}</b><div><h3>${h.t(it.titulo)}</h3>${it.texto ? `<p>${h.t(it.texto)}</p>` : ''}</div></li>`).join('');

  const g = `p-orbita-g-${uid}`;
  const aneis = `<svg class="p-orbita-aneis" viewBox="0 0 100 100" aria-hidden="true"><defs>
<linearGradient id="${g}1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--cor-2,#fff);stop-opacity:1"/><stop offset=".45" style="stop-color:var(--cor-2,#fff);stop-opacity:.08"/><stop offset=".75" style="stop-color:var(--cor,#fff);stop-opacity:.75"/><stop offset="1" style="stop-color:var(--cor-2,#fff);stop-opacity:.55"/></linearGradient>
<linearGradient id="${g}2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:#fff;stop-opacity:.42"/><stop offset=".5" style="stop-color:#fff;stop-opacity:0"/><stop offset="1" style="stop-color:var(--cor-2,#fff);stop-opacity:.5"/></linearGradient>
</defs>
<g class="p-orbita-volta v1"><circle class="p-orbita-anel a1" cx="50" cy="50" r="${R}" pathLength="1" stroke="url(#${g}1)"/></g>
<g class="p-orbita-volta v2"><circle class="p-orbita-anel a2" cx="50" cy="50" r="47" pathLength="1" stroke="url(#${g}2)"/></g>
<g class="p-orbita-volta v3"><circle class="p-orbita-marcas" cx="50" cy="50" r="43.2" pathLength="360"/></g>
<g class="p-orbita-volta v4"><circle class="p-orbita-anel a3" cx="50" cy="50" r="20.5" pathLength="1" stroke="url(#${g}2)"/></g>
</svg>`;

  return `<section class="m-secao escura p-orbita" id="${h.e(id)}" data-n="${n}" style="--n:${n};--d:${D}%">
<div class="p-orbita-fundo" aria-hidden="true"></div>
<div class="m-dentro p-orbita-grade">
  <div class="p-orbita-cabeca">${x.olho ? `<span class="m-olho" data-surge>${h.e(x.olho)}</span>` : ''}${x.titulo ? `<h2 data-surge>${h.t(x.titulo)}</h2>` : ''}${paras.map(p => `<p data-surge>${h.t(p)}</p>`).join('')}</div>
  <div class="p-orbita-arte" role="group" aria-label="${h.e(String(x.centro || x.titulo || '').replace(/\*/g, ''))}">
    ${aneis}
    <div class="p-orbita-brilho" aria-hidden="true"></div>
    <div class="p-orbita-roda"><svg class="p-orbita-linhas" viewBox="0 0 100 100" aria-hidden="true">${linhas}</svg>${pilares}</div>
    <div class="p-orbita-centro"><span>${h.t(x.centro || '')}</span></div>
  </div>
  ${n ? `<div class="p-orbita-painel" data-surge aria-live="polite"><div class="p-orbita-trilho" aria-hidden="true">${itens.map((_, k) => `<i class="${k ? '' : 'ativo'}"></i>`).join('')}</div><div class="p-orbita-vezes">${vezes}</div></div>
  <ol class="p-orbita-lista">${lista}</ol>` : ''}
  ${botao ? `<div class="p-orbita-acao" data-surge>${botao}</div>` : ''}
</div>
</section>`;
}
