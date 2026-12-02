// Peça "livros": produtos digitais (e-book, guia, curso, aula) como objetos 3D em CSS.
// Item com capa vira um livro de verdade (lombada, páginas na lateral, brilho, sombra no chão).
// Item sem capa (ou com tipo "aula") vira um ingresso escuro com a cor da marca e o selo "Aula online".
// Dados (site.json): { olho, titulo, texto, fundo: "escura" | "areia", itens: [ { titulo, texto, capa, foco, alt, selo, link: [rotulo, link] }, { tipo: "aula", titulo, texto, selo, link } ] }

const TEMPOS = [6.6, 7.6, 8.4, 7.1, 6.9, 8];
const FASES = [0, 2.3, 4.1, 1.2, 3.4, 5.2];

const dois = n => String(n).padStart(2, '0');

function ehLinkExterno(link) { return /^https?:/i.test(String(link || '')); }

function botao(x, h) {
  if (!Array.isArray(x.link) || !x.link[1]) return '';
  let html = h.botao(x.link[0] || 'Saiba mais', x.link[1], 'p-livros-botao');
  if (ehLinkExterno(x.link[1]) && !/target=/.test(html)) html = html.replace('<a ', '<a target="_blank" rel="noopener" ');
  return html;
}

function livro(item, i, h) {
  const capa = item.capa || item.foto;
  const alt = item.alt || ('Capa de ' + String(item.titulo || '').replace(/\*/g, ''));
  const foco = item.foco || '50% 50%';
  const prop = item.proporcao ? ` data-prop="${Number(item.proporcao) || .8}"` : '';
  return `<div class="p-livros-livro"${prop}>
        <div class="p-livros-face p-livros-frente">${h.img(capa, alt, foco, ' class="p-livros-capa" decoding="async"')}<i class="p-livros-brilho" aria-hidden="true"></i></div>
        <div class="p-livros-face p-livros-lombada" aria-hidden="true">${h.img(capa, '', '0% 50%', ' decoding="async"')}</div>
        <div class="p-livros-face p-livros-paginas" aria-hidden="true"></div>
        <div class="p-livros-face p-livros-topo" aria-hidden="true"></div>
        <div class="p-livros-face p-livros-verso" aria-hidden="true"></div>
      </div>`;
}

function ingresso(item, i, h, selo, id) {
  const anel = (selo + ' · ').repeat(3);
  return `<div class="p-livros-ingresso" role="img" aria-label="${h.e(selo)}: ${h.e(String(item.titulo || '').replace(/\*/g, ''))}">
        <div class="p-livros-face p-livros-frente">
          <div class="p-livros-selo-gira" aria-hidden="true"><svg viewBox="0 0 100 100"><defs><path id="p-livros-arco-${id}-${i}" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0"/></defs><text><textPath href="#p-livros-arco-${id}-${i}" textLength="230">${h.e(anel)}</textPath></text></svg><b></b></div>
          <span class="p-livros-play" aria-hidden="true"><i></i></span>
          <strong class="p-livros-ingresso-titulo" aria-hidden="true">${h.t(item.titulo || '')}</strong>
          <span class="p-livros-canhoto" aria-hidden="true"><em>Nº ${dois(i + 1)}</em><i></i></span>
          <i class="p-livros-brilho" aria-hidden="true"></i>
        </div>
        <div class="p-livros-face p-livros-borda-e" aria-hidden="true"></div>
        <div class="p-livros-face p-livros-borda-d" aria-hidden="true"></div>
        <div class="p-livros-face p-livros-topo" aria-hidden="true"></div>
        <div class="p-livros-face p-livros-verso" aria-hidden="true"></div>
      </div>`;
}

export function secao(x, h, ctx = {}) {
  x = x || {};
  const id = ctx.id || x.id || 'conteudos';
  const itens = (x.itens || []).filter(Boolean);
  const n = itens.length || 1;
  const fundo = x.fundo === 'areia' ? ' areia' : '';

  const lis = itens.map((item, i) => {
    const capa = item.capa || item.foto;
    const temCapa = item.tipo !== 'aula' && capa && (typeof h.foto !== 'function' || h.foto(capa, 'livros'));
    const tipo = temCapa ? 'livro' : 'aula';
    const selo = item.selo || (tipo === 'aula' ? 'Aula online' : 'E-book');
    const tempo = item.tempo || TEMPOS[i % TEMPOS.length];
    const luz = i % 2 ? 'var(--cor-2)' : 'var(--cor)';
    // os objetos olham para o centro da composição: o da esquerda mostra a lombada, o da direita as páginas
    let giro = item.giro ?? (n > 1 ? Math.round(18 - 36 * i / (n - 1)) : -14);
    if (Math.abs(giro) < 7) giro = -11;
    return `
  <li class="p-livros-item ${tipo}" style="--k:${i};--luz:${luz};--giro:${giro}deg" data-giro="${giro}" data-tempo="${tempo}" data-fase="${FASES[i % FASES.length]}">
    <div class="p-livros-objeto p-livros-entra">
      <i class="p-livros-halo" aria-hidden="true"></i>
      <div class="p-livros-palco">
      ${tipo === 'livro' ? livro({ ...item, capa }, i, h) : ingresso(item, i, h, selo, h.e(id))}
      </div>
      <i class="p-livros-sombra" aria-hidden="true"></i>
    </div>
    <div class="p-livros-texto p-livros-entra">
      <span class="p-livros-marca"><b>${dois(i + 1)}</b><i></i>${h.e(selo)}</span>
      <h3>${h.t(item.titulo || '')}</h3>
      ${item.texto ? `<p>${h.t(item.texto)}</p>` : ''}
      ${botao(item, h)}
    </div>
  </li>`;
  }).join('');

  return `<section class="p-livros${fundo}" id="${h.e(id)}" style="--n:${n}">
  <div class="m-dentro">
    <div class="p-livros-cabeca">
      <div>
        ${x.olho ? `<span class="p-livros-olho p-livros-entra"><i></i>${h.e(x.olho)}</span>` : ''}
        ${x.titulo ? `<h2 class="p-livros-entra">${h.t(x.titulo)}</h2>` : ''}
      </div>
      ${x.texto ? `<p class="p-livros-entra">${h.t(x.texto)}</p>` : ''}
    </div>
    <ul class="p-livros-lista" role="list">${lis}
    </ul>
    <div class="p-livros-passos" aria-hidden="true"><span><b>01</b> / ${dois(n)}</span><i><u></u></i><em>arraste para o lado</em></div>
  </div>
</section>`;
}

export default secao;
