// Peça "jornada" do kit Mestre dos Sites: a explicação do serviço como cena fixa na rolagem.
// No computador a seção fica presa na tela enquanto se rola; cada etapa acende na lista e troca a foto do quadro.
// No celular (e na foto da página pronta) vira blocos empilhados, cada um com a sua foto, ligados por uma linha.
//
// site.json:
// { "tipo": "jornada", "id": "gestacao", "menu": "Gestação e parto",
//   "olho": "Da gestação ao pós-parto", "titulo": "Você está pronta para ser a *protagonista* do seu parto?",
//   "texto": "Frase curta de apoio.", "botao": ["Agende sua consulta", "@whatsapp"],
//   "itens": [ { "titulo": "Nome da etapa", "texto": "O que acontece nela", "nota": "Fase curta (1 palavra)",
//               "foto": "img/foto-04.jpg", "alt": "Descrição da foto", "foco": "50% 40%" }, ... ] }   (3 a 5 etapas)
// Sem "botao", usa o botão principal do site (acao). Com "botao": false, a seção fica sem botão.

const doisDigitos = k => String(k).padStart(2, '0');

// aceita { titulo, texto, nota, foto, alt, foco } ou ["titulo", "texto", "nota", "foto", "alt", "foco"]
const etapa = v => {
  if (Array.isArray(v)) { const [titulo, texto, nota, foto, alt, foco] = v; return { titulo, texto, nota, foto, alt, foco }; }
  return v && typeof v === 'object' ? v : { titulo: v };
};
const parBotao = v => { const a = Array.isArray(v) ? v : v && typeof v === 'object' ? [v.texto || v.rotulo, v.link] : [v]; return [a[0] || '', a[1] || '']; };

// o destaque curto do título ganha um traço que se desenha embaixo
const comTraco = html => html.replace(/<em>(.+?)<\/em>/, (m, dentro) => dentro.replace(/<[^>]+>/g, '').trim().split(/\s+/).length > 3 ? m
  : `<em>${dentro}<svg class="p-jornada-traco" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M1 7 C 22 1, 44 9, 62 4 S 90 3, 99 6"/></svg></em>`);

export function secao(x, h, ctx = {}) {
  const onde = ctx.onde || 'Seção jornada';
  const itens = (Array.isArray(x.itens) ? x.itens : []).map(etapa).filter(i => i && i.titulo);
  if (itens.length < 3 || itens.length > 5) throw new Error(`a jornada precisa de 3 a 5 etapas em "itens" (veio ${itens.length}).`);
  const n = itens.length;
  const id = h.e(ctx.id || x.id || 'jornada');
  const fotos = itens.map((it, k) => (it.foto ? h.foto(it.foto, `${onde}, etapa ${k + 1}`) : ''));
  const nota = it => it.nota || it.titulo;
  const [rotulo, link] = x.botao === false ? ['', ''] : x.botao ? parBotao(x.botao) : [h.acao?.texto || '', h.acao?.link || ''];
  const botao = rotulo && link ? h.botao(rotulo, link) : '';
  const foco = it => h.e(it.foco || '50% 40%');
  const quadroFoto = (k, extra) => fotos[k]
    ? h.img(fotos[k], itens[k].alt || itens[k].titulo, itens[k].foco || '50% 40%', extra)
    : `<span class="p-jornada-semfoto" aria-hidden="true">${doisDigitos(k + 1)}</span>`;

  const lista = itens.map((it, k) => `
            <li${k === 0 ? ' class="ativa"' : ''}><button type="button"><span class="p-jornada-num">${doisDigitos(k + 1)}</span><span class="p-jornada-nome">${h.e(it.titulo)}</span><small>${h.e(nota(it))}</small><i class="p-jornada-barra" aria-hidden="true"></i></button></li>`).join('');

  const figuras = itens.map((it, k) => `
            <figure class="p-jornada-foto${fotos[k] ? '' : ' sem-foto'}" style="--pj-foco:${foco(it)}">${quadroFoto(k, ' decoding="async"')}</figure>`).join('');

  const cartoes = itens.map((it, k) => `
              <div class="p-jornada-cartao${k === 0 ? ' ativa' : ''}"${k === 0 ? '' : ' aria-hidden="true"'}><div class="p-jornada-cartao-topo"><span>${h.e(nota(it))}</span><span>${k + 1} de ${n}</span></div><h3>${h.e(it.titulo)}</h3>${it.texto ? `<p>${h.t(it.texto)}</p>` : ''}</div>`).join('');

  // régua: cada fase é uma conta com a foto da etapa, ligadas por um fio que se preenche
  const regua = itens.map((it, k) => `<button type="button"><span class="p-jornada-conta" aria-hidden="true">${fotos[k] ? h.img(fotos[k], '', it.foco || '50% 40%', ' loading="lazy" decoding="async"') : `<b>${doisDigitos(k + 1)}</b>`}</span><span>${h.e(nota(it))}</span></button>`).join('');

  const blocos = itens.map((it, k) => `
      <article class="p-jornada-bloco" data-pj-surge style="--pj-i:${k}">
        <span class="p-jornada-marca" aria-hidden="true"></span>
        <figure class="p-jornada-bloco-foto${fotos[k] ? '' : ' sem-foto'}" style="--pj-foco:${foco(it)}">${quadroFoto(k, ' loading="lazy" decoding="async"')}</figure>
        <div class="p-jornada-bloco-texto"><small><b>${doisDigitos(k + 1)}</b>${h.e(nota(it))}</small><h3>${h.e(it.titulo)}</h3>${it.texto ? `<p>${h.t(it.texto)}</p>` : ''}</div>
      </article>`).join('');

  return `<section class="m-secao p-jornada" id="${id}" style="--pj-n:${n}"${x.titulo ? ` aria-labelledby="${id}-titulo"` : ''} data-fundo="${h.e(ctx.fundo || 'escura')}">
  <div class="p-jornada-trilho">
    <div class="p-jornada-palco">
      <div class="m-dentro p-jornada-grade">
        <div class="p-jornada-texto">
          ${x.olho ? `<span class="p-jornada-olho" data-pj-surge>${h.e(x.olho)}</span>` : ''}
          ${x.titulo ? `<h2 id="${id}-titulo" data-pj-surge style="--pj-i:1">${comTraco(h.t(x.titulo))}</h2>` : ''}
          ${x.texto ? `<p class="p-jornada-sub" data-pj-surge style="--pj-i:2">${h.t(x.texto)}</p>` : ''}
          <div class="p-jornada-lista" data-pj-surge style="--pj-i:3">
            <span class="p-jornada-fio" aria-hidden="true"><i></i></span><span class="p-jornada-ponto" aria-hidden="true"></span>
            <ol aria-label="Etapas">${lista}
            </ol>
          </div>
          ${botao ? `<div class="p-jornada-acoes" data-pj-surge style="--pj-i:4">${botao}</div>` : ''}
        </div>
        <div class="p-jornada-arte" data-pj-surge style="--pj-i:2">
          <div class="p-jornada-quadro">${figuras}
            <div class="p-jornada-vidro">${cartoes}
            </div>
          </div>
          <div class="p-jornada-regua" aria-label="Fases"><i aria-hidden="true"></i>${regua}</div>
        </div>
      </div>
    </div>
  </div>
  <div class="m-dentro p-jornada-pilha">
    <div class="p-jornada-blocos">
      <span class="p-jornada-risco" aria-hidden="true"><i></i></span>${blocos}
    </div>
    ${botao ? `<div class="p-jornada-acoes p-jornada-acoes-pilha" data-pj-surge>${botao}</div>` : ''}
  </div>
</section>`;
}
