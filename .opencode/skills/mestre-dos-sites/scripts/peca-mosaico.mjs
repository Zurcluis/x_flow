// Peça "mosaico" do kit Mestre dos Sites: serviços com foto em grade assimétrica (3 a 6 itens).
// Substitui a grade de cartões brancos com ícone. Precisa de kit/peca-mosaico.css e kit/peca-mosaico.js na página.
//
// secao(x, h, ctx) devolve a <section> inteira.
//   x:   { olho, titulo, texto, itens: [{ titulo, texto, foto, alt, foco, link }], botao }
//        botao (opcional): ["Rótulo", "link"] ou { texto, link } ou só "Rótulo" (usa o link da ação principal)
//        link do item (opcional): para onde o cartão leva; sem ele, vai para a ação principal do site
//   h:   ajudantes do montador (e, t, img, botao, foto, acao)
//   ctx: { id } o id da seção
export function secao(x, h, ctx = {}) {
  const lista = v => (Array.isArray(v) ? v : v ? [v] : []);
  const par = v => { const a = Array.isArray(v) ? v : v && typeof v === 'object' ? [v.texto, v.link] : [v]; return [a[0] || '', a[1] || '']; };
  const externo = l => (/^https?:/i.test(l) ? ' target="_blank" rel="noopener"' : '');
  const acao = h.acao || {};
  const id = ctx.id || x.id || 'servicos';
  const itens = lista(x.itens).filter(i => i && i.titulo).slice(0, 6);
  const n = itens.length;
  // quais cartões são grandes em cada composição (o CSS posiciona; aqui só muda o tamanho do título)
  const grandes = { 1: [0], 2: [0, 1], 3: [0], 4: [0], 5: [0], 6: [0, 5] }[n] || [0];
  const seta = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8.5 7H17v8.5"/></svg>';

  const cartoes = itens.map((it, i) => {
    const src = it.foto ? h.foto(it.foto, `seção "${id}", item ${i + 1}`) : '';
    const l = it.link ? par(it.link)[1] || par(it.link)[0] : acao.link || '#';
    const num = String(i + 1).padStart(2, '0');
    return `<a class="p-mosaico-cartao${grandes.includes(i) ? ' grande' : ''}${src ? '' : ' sem-foto'}" data-i="${i}" href="${h.e(l)}"${externo(l)}>
      <div class="p-mosaico-foto">${src ? h.img(src, it.alt || it.titulo, it.foco, ' decoding="async"') : ''}</div>
      <div class="p-mosaico-cima"><span class="p-mosaico-num">${num}</span><span class="p-mosaico-seta">${seta}</span></div>
      <div class="p-mosaico-corpo"><h3>${h.t(it.titulo)}</h3>${it.texto ? `<div class="p-mosaico-mais"><div><p>${h.t(it.texto)}</p></div></div>` : ''}</div>
    </a>`;
  }).join('');

  // à direita do título: o índice dos cuidados (acende junto com o cartão) e o botão
  const b = x.botao ? par(x.botao) : null;
  const bLink = b ? b[1] || acao.link : '';
  const indice = n >= 3 && n <= 4 ? `<ol class="p-mosaico-indice" aria-hidden="true">${itens.map((it, i) => `<li data-i="${i}"><span>${String(i + 1).padStart(2, '0')}</span><b>${h.t(it.titulo)}</b><i></i></li>`).join('')}</ol>` : '';
  const botao = b && bLink ? h.botao(b[0] || acao.texto, bLink, '') : '';
  // com índice, o botão fecha a seção embaixo da grade; sem índice, fica à direita do título
  const lado = indice ? `<div class="p-mosaico-lado">${indice}</div>` : botao ? `<div class="p-mosaico-lado so-botao">${botao}</div>` : '';
  const pe = indice && botao ? `<div class="p-mosaico-pe">${botao}</div>` : '';

  return `<section class="m-secao p-mosaico" id="${h.e(id)}"><div class="m-dentro">
  <div class="p-mosaico-topo"><div class="m-cabeca">${x.olho ? `<span class="m-olho">${h.e(x.olho)}</span>` : ''}${x.titulo ? `<h2>${h.t(x.titulo)}</h2>` : ''}${x.texto ? `<p>${h.t(x.texto)}</p>` : ''}</div>${lado}</div>
  <div class="p-mosaico-grade" data-n="${n}">${cartoes}</div>${pe}
</div></section>`;
}
