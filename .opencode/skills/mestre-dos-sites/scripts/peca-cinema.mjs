// Peça "cinema" · abertura escura de estúdio: luz quente atrás da pessoa recortada, palavra gigante de capa de revista
// entre a luz e a pessoa, título palavra por palavra, fichas de vidro escuro e provas numa linha fina.
// Precisa de kit/peca-cinema.css e kit/peca-cinema.js na página (o JS põe body.p-cinema-ativa e cuida do topo).
//
// abertura(ab, h) devolve a <section class="m-abertura p-cinema"> inteira.
// ab: { olho, titulo (com *destaque*), sub, palavra, foto, alt, foco, fichas: [[forte, explicacao]], provas: [[forte, explicacao]], segundo_botao: [rotulo, link] }
// h:  { e, t, img, botao, foto, acao }  (ajudantes do montador)

const item = k => Array.isArray(k) ? { forte: k[0], explicacao: k[1] }
  : k && typeof k === 'object' ? { forte: k.forte ?? k.titulo ?? k.numero, explicacao: k.explicacao ?? k.texto ?? k.legenda }
  : typeof k === 'string' ? { forte: k } : {};
const lista = v => Array.isArray(v) ? v : v ? [v] : [];
const par = v => Array.isArray(v) ? v : v && typeof v === 'object' ? [v.rotulo ?? v.texto, v.link] : null;

// a palavra gigante: a que veio em ab.palavra; se faltar, a primeira do *destaque*; se faltar, a última do título
export function palavraGigante(ab = {}) {
  const limpa = s => String(s || '').replace(/\*/g, '').replace(/[.,;:!?"“”()]/g, '').trim();
  if (ab.palavra) return limpa(ab.palavra).split(/\s+/)[0];
  const destaque = String(ab.titulo || '').match(/\*([^*]+)\*/);
  if (destaque) return limpa(destaque[1]).split(/\s+/)[0];
  const ps = limpa(ab.titulo).split(/\s+/);
  return ps[ps.length - 1] || '';
}

export function abertura(ab = {}, h) {
  const { e, t } = h;
  const acao = h.acao || {};
  const foto = ab.foto ? h.foto(ab.foto, 'abertura.foto') : '';
  const palavra = palavraGigante(ab);
  const fichas = lista(ab.fichas).map(item).filter(k => k.forte).slice(0, 3);
  const provas = lista(ab.provas).map(item).filter(k => k.forte).slice(0, 3);
  const seg = par(ab.segundo_botao);
  const letras = Math.max(4, [...palavra].length);

  const pessoa = foto ? `
  <div class="p-cinema-pessoa">
    ${h.img(foto, ab.alt || '', ab.foco || '50% 100%', ' class="p-cinema-foto" decoding="async" fetchpriority="high"')}
    ${fichas.length ? `<ul class="p-cinema-fichas">${fichas.map((k, i) => `<li class="p-cinema-ficha ${'abc'[i]}"><b>${e(k.forte)}</b>${k.explicacao ? `<span>${e(k.explicacao)}</span>` : ''}</li>`).join('')}</ul>` : ''}
  </div>` : '';

  return `<section class="m-abertura p-cinema${foto ? '' : ' sem-pessoa'}" style="--p-cinema-letras:${letras}">
  <div class="p-cinema-luz" aria-hidden="true"><i></i></div>
  ${palavra ? `<div class="p-cinema-gigante" aria-hidden="true"><span>${e(palavra)}</span></div>` : ''}
  <div class="p-cinema-vinheta" aria-hidden="true"></div>${pessoa}
  <div class="p-cinema-sombra" aria-hidden="true"></div>
  <div class="p-cinema-dentro">
    <div class="p-cinema-texto">
      ${ab.olho ? `<p class="p-cinema-olho">${e(ab.olho)}</p>` : ''}
      <h1>${t(ab.titulo || '')}</h1>
      ${ab.sub ? `<p class="p-cinema-sub">${t(ab.sub)}</p>` : ''}
      <div class="p-cinema-acoes">${acao.link ? h.botao(acao.texto || acao.curto || 'Fale comigo', acao.link, 'p-cinema-principal') : ''}${seg && seg[0] && seg[1] ? h.botao(seg[0], seg[1], 'claro p-cinema-segundo') : ''}</div>
      ${provas.length ? `<ul class="p-cinema-provas" style="--p-cinema-n:${provas.length}">${provas.map(k => `<li><b>${e(k.forte)}</b>${k.explicacao ? `<span>${e(k.explicacao)}</span>` : ''}</li>`).join('')}</ul>` : ''}
    </div>
  </div>
  <div class="p-cinema-grao" aria-hidden="true"></div>
</section>`;
}

export default abertura;
