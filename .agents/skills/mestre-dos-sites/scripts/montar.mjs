#!/usr/bin/env node
// Mestre dos Sites · montagem.
// Lê o site.json (só o conteúdo e as escolhas) e escreve o index.html completo sobre o kit.
// Uso: node montar.mjs <pasta do site>      (o finalizar.mjs já chama isto sozinho)
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// peças extras do kit: cada scripts/peca-NOME.mjs traz um tipo de seção (ou de abertura) com o seu kit/peca-NOME.css e .js
const PASTA_SCRIPTS = fileURLToPath(new URL('.', import.meta.url));
const PECAS = {};
for (const arq of readdirSync(PASTA_SCRIPTS).filter(a => /^peca-[a-z]+\.mjs$/.test(a)).sort()) {
  try { PECAS[arq.slice(5, -4)] = await import(pathToFileURL(join(PASTA_SCRIPTS, arq)).href); }
  catch (x) { console.error(`(a peça ${arq} não carregou: ${String(x && x.message || x).split('\n')[0]})`); }
}

const TONS = ['refinado', 'moderno', 'acolhedor', 'editorial', 'classico', 'direto', 'marcante'];
const TIPOS = ['jornada', 'mosaico', 'livros', 'cartoes', 'processo', 'soma', 'orbita', 'medida', 'comparacao', 'citacao', 'sobre', 'equipe', 'galeria', 'imagem', 'numeros', 'depoimentos', 'linhas', 'precos', 'selos', 'video', 'duvidas', 'contato', 'texto', 'html'];
// ícones de traço (desenham-se sozinhos quando o cartão aparece)
const ICONES = {
  folha: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-14 14z"/><path d="M5 19l9-9"/>',
  balanca: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 9.5a5 5 0 0 1 7 0"/><path d="M12 9.5l1.5-2"/>',
  escudo: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  brilho: '<path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z"/><path d="M18 15v5M15.5 17.5h5"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  lua: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  coracao: '<path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10z"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-6-5.4-6-11a6 6 0 0 1 12 0c0 5.600-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
  telefone: '<path d="M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
  conversa: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>',
  estrela: '<path d="M12 3l2.7 5.6 6.1.8-4.500 4.200 1.100 6-5.400-3-5.400 3 1.100-6L3.200 9.400l6.100-.8z"/>',
  casa: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
  chave: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l2 2M14 9l2 2"/>',
  tesoura: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.500L20 18M8 15.500L20 6"/>',
  talheres: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10"/><path d="M17 3c-2 2-2.500 5-2.500 8H17zM17 11v10"/>',
  cafe: '<path d="M5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M17 10h1.500a2.500 2.500 0 0 1 0 5H17M8 3v3M12 3v3"/>',
  cama: '<path d="M3 18V7M3 13h18v5M21 13a4 4 0 0 0-4-4h-6v4"/><circle cx="7" cy="10.500" r="1.500"/>',
  halter: '<path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12"/>',
  livro: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v13"/>',
  documento: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  grafico: '<path d="M4 20V5M4 20h16"/><path d="M7 16l4-5 3 3 5-7"/>',
  pessoas: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.500 2.500-6 6-6s6 2.500 6 6"/><circle cx="17" cy="9" r="2.300"/><path d="M16 14c3 0 5 2 5 5"/>',
  calendario: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  carro: '<path d="M3 16v-3l2-5h14l2 5v3z"/><circle cx="7.500" cy="16.500" r="1.800"/><circle cx="16.500" cy="16.500" r="1.800"/><path d="M3 13h18"/>',
  caminhao: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="17.500" r="1.800"/><circle cx="17" cy="17.500" r="1.800"/>',
  ferramenta: '<path d="M15 4a5 5 0 0 0-4.800 6.300L4 16.500 7.500 20l6.200-6.200A5 5 0 0 0 20 9l-3 2-3-1-1-3z"/>',
  raio: '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>',
  gota: '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
  alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.200"/>',
  maleta: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  justica: '<path d="M12 4v16M7 20h10M5 7h14"/><path d="M5 7l-2.500 6a2.500 2.500 0 0 0 5 0zM19 7l-2.500 6a2.500 2.500 0 0 0 5 0z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5-6"/>',
  mundo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  camera: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.500" r="3.500"/><path d="M8 7l1.500-3h5L16 7"/>',
  cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  sacola: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  olho: '<path d="M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  musica: '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>',
  computador: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  celular: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  dente: '<path d="M7 3c2 0 3 1 5 1s3-1 5-1c2.500 0 4 2 4 5 0 4-2 5-2.500 9-.3 2-1 4-2 4s-1.500-2-2-4-1-3-2.500-3-2 1-2.500 3-1 4-2 4-1.700-2-2-4C5 13 3 12 3 8c0-3 1.500-5 4-5z"/>',
  pata: '<circle cx="7" cy="9" r="1.800"/><circle cx="12" cy="6.500" r="1.800"/><circle cx="17" cy="9" r="1.800"/><path d="M12 12c-3 0-5 2.500-5 5 0 1.500 1 2.500 2.500 2.500 1 0 1.500-.5 2.500-.5s1.500.5 2.500.5c1.500 0 2.500-1 2.500-2.500 0-2.500-2-5-5-5z"/>',
};
const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// texto corrido: *trecho* vira destaque em itálico (nos títulos é a cor da marca), **trecho** vira negrito
const t = s => e(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
const puro = s => String(s ?? '').replace(/\*/g, '');
const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const lista = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
// item que pode vir como objeto {titulo, texto} ou como lista ["Título", "Texto"]
const item = (x, campos) => { if (Array.isArray(x)) return Object.fromEntries(campos.map((c, i) => [c, x[i]])); if (x && typeof x === 'object') return x; return { [campos[0]]: x }; };
const par = v => { const a = Array.isArray(v) ? v : v && typeof v === 'object' ? [v.texto, v.link] : [v]; return [a[0] || '', a[1] || '']; };
const foco = f => (f ? ` style="object-position:${e(f)}"` : '');
const img = (src, alt, f, extra = '') => `<img src="${e(src)}" alt="${e(alt || '')}"${foco(f)}${extra}>`;
const ehRecorte = a => /-recorte\.(png|webp)$/i.test(a || '');

export function lerSite(pasta) {
  const arq = join(pasta, 'site.json');
  const txt = readFileSync(arq, 'utf8').replace(/^﻿/, '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(txt); } catch (erro) {
    try { return new Function('return (' + txt + '\n)')(); }      // aceita vírgula sobrando, aspas simples e chave sem aspas
    catch { const m = String(erro.message).match(/position (\d+)/); let onde = '';
      if (m) { const antes = txt.slice(0, +m[1]), linha = antes.split('\n').length; onde = ` Perto da linha ${linha}: ${txt.split('\n')[linha - 1]?.trim().slice(0, 120)}`; }
      throw new Error(`O site.json não está num formato que dá para ler (${erro.message.split('\n')[0]}).${onde}`); }
  }
}

// atalhos de contato: "@whatsapp", "@telefone", "@email", "@instagram", "@mapa", "@video", "@site"... viram o endereço exato que a captura guardou
function atalhos(pasta, erros) {
  let dados = null;
  try { dados = JSON.parse(readFileSync(join(pasta, 'captura', 'dados.json'), 'utf8')); } catch { /* site.json escrito à mão, sem captura: os atalhos ficam indisponíveis */ }
  const ct = dados?.contatos || {}, limpa = u => String(u || '').replace(/&amp;/g, '&').trim();
  const host = (() => { try { return new URL(dados.url).hostname.replace(/^www\./, '').split('.')[0]; } catch { return ''; } })();
  const comum = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) { let k = 0; while (a[i + k] && a[i + k] === b[j + k]) k++; if (k > m) m = k; } return m; };
  const emails = [...(ct.email || [])].sort((a, b) => comum(b.split('@')[0].toLowerCase(), host) - comum(a.split('@')[0].toLowerCase(), host));   // o e-mail com cara de ser do dono do site vem primeiro
  const fone = i => { const l = (ct.telefone_links || [])[i]; if (l) return l; const n = String((ct.telefones || [])[i] || '').replace(/\D/g, ''); return n ? 'tel:+' + (n.length <= 11 ? '55' + n : n) : ''; };
  const de = { whatsapp: i => limpa((ct.whatsapp || []).map(limpa).filter((v, k, a) => a.indexOf(v) === k)[i]), telefone: fone, email: i => (emails[i] ? 'mailto:' + emails[i] : ''),
    instagram: i => limpa((ct.instagram || [])[i]), facebook: i => limpa((ct.facebook || [])[i]), youtube: i => limpa((ct.youtube || [])[i]), linkedin: i => limpa((ct.linkedin || [])[i]), tiktok: i => limpa((ct.tiktok || [])[i]),
    agendar: i => limpa((ct.agendar || [])[i]) || limpa((ct.whatsapp || [])[0]), produto: i => limpa((ct.produto || [])[i]), mapa: i => limpa((ct.mapa_iframe || [])[i]), video: i => limpa((ct.videos || [])[i]), site: () => limpa(dados?.url) };
  const liga = (v, onde) => { const m = v.match(/^@([a-z]+)(\d)?$/); if (!m) return v; const f = de[m[1]];
    if (!f) return v;      // "@fulano" que não é atalho é texto comum (um perfil do Instagram, por exemplo)
    const r = f(m[2] ? +m[2] - 1 : 0); if (!r) erros.push(`${onde}: "${v}" não veio na captura deste site. Tire esse link ou use um contato que esteja na ficha.`); return r; };
  const andar = (x, onde) => typeof x === 'string' ? (/^@[a-z]+\d?$/.test(x.trim()) ? liga(x.trim(), onde) : x) : Array.isArray(x) ? x.map((v, i) => andar(v, onde)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'css' || k === 'html' ? v : andar(v, onde === 'site' ? k : onde + '.' + k)])) : x;
  return { dados, andar };
}

export function montar(pastaBruta) {
  const pasta = resolve(pastaBruta), erros = [], avisos = [];
  let s;
  try { s = lerSite(pasta); } catch (x) { return { ok: false, erros: [x.message], avisos }; }
  if (!s || typeof s !== 'object') return { ok: false, erros: ['O site.json precisa ser um objeto { ... }.'], avisos };
  const { dados, andar } = atalhos(pasta, erros);
  s = andar(s, 'site');
  const temArquivo = a => existsSync(join(pasta, a));
  const fotosDaPasta = existsSync(join(pasta, 'img')) ? readdirSync(join(pasta, 'img')).map(a => 'img/' + a) : [];
  const usadas = [];
  const foto = (src, onde, repete = false) => { if (!src) return ''; if (!temArquivo(src)) { erros.push(`${onde}: a foto "${src}" não existe. As que existem: ${fotosDaPasta.join(', ') || 'nenhuma'}.`); return ''; }
    if (usadas.includes(src) && !repete && !/logo/.test(src)) avisos.push(`A foto ${src} aparece mais de uma vez (${onde}).`); usadas.push(src); return src; };

  const nome = s.nome || '';
  if (!nome) erros.push('Falta "nome" (o nome do negócio).');
  const acao = s.acao && typeof s.acao === 'object' ? s.acao : {};
  if (!acao.link || !acao.texto) erros.push('Falta "acao": { "texto": "...", "link": "@whatsapp" }. É o botão principal do site.');
  const ab = s.abertura && typeof s.abertura === 'object' ? s.abertura : {};
  if (!ab.titulo) erros.push('Falta "abertura.titulo" (o título principal).');
  const tom = TONS.includes(s.tom) ? s.tom : (s.tom && avisos.push(`Tom "${s.tom}" não existe (use ${TONS.join(', ')}). Fiquei com moderno.`), 'moderno');
  const cores = typeof s.cores === 'string' ? s.cores.trim() : s.cores && typeof s.cores === 'object' ? ':root{ ' + Object.entries(s.cores).map(([k, v]) => `${k.startsWith('--') ? k : '--' + k}:${v}`).join('; ') + ' }' : '';
  if (!cores) avisos.push('Sem "cores": o site saiu com a paleta padrão do kit. Cole a paleta sugerida da ficha.');
  const externo = l => (/^https?:/i.test(l) ? ' target="_blank" rel="noopener"' : '');
  const botao = (rotulo, link, classe = '') => `<a class="m-botao${classe ? ' ' + classe : ''}" href="${e(link)}"${externo(link)}>${e(rotulo)}</a>`;
  const icone = (nomeI, onde) => { if (!nomeI) return ''; if (!ICONES[nomeI]) { avisos.push(`${onde}: o ícone "${nomeI}" não existe (os que existem: ${Object.keys(ICONES).join(', ')}).`); return ''; }
    return `<span class="m-icone"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[nomeI].replace(/<(path|circle|rect)/g, '<$1 pathLength="1"')}</svg></span>`; };
  // pessoa recortada sobre a forma, com anel em movimento e fichas flutuando
  // ajudantes que as peças extras recebem
  const pecasUsadas = new Set();
  let fotoDaAbertura = '';      // a abertura já conferiu a foto dela: a peça pode conferir de novo sem aviso de repetida
  const h = { e, t, img, botao, acao, foto: (src, onde) => foto(src, onde, !!src && src === fotoDaAbertura), lista, item, par, nome };
  const palco = (arquivo, alt, f, fichas = [], selo = null, enfeite = '', janela = false) => `<div class="m-palco${janela ? ' janela' : ''}">${enfeite ? `<img class="m-enfeite" src="${e(enfeite)}" alt="" data-fixo>` : ''}<div class="m-anel"></div><div class="m-forma"></div>
    <div class="m-pessoa">${img(arquivo, alt, f)}</div>${fichas.map((k, i) => `
    <div class="m-ficha ${'abc'[i]}"><span><b>${e(k.forte)}</b>${e(k.explicacao || '')}</span></div>`).join('')}${selo && selo.numero ? `
    <div class="m-selo"><b>${e(selo.numero)}</b><span><i>★★★★★</i>${e(selo.legenda || '')}</span></div>` : ''}</div>`;

  // ---- seções
  const secoes = lista(s.secoes).filter(x => x && typeof x === 'object');
  const ritmo = ['', 'papel', '', 'suave'];
  let passo = 0, anterior = '', jaEscura = false;
  const fundoDe = x => {
    let f = x.fundo;
    if (f == null) { if (['numeros', 'orbita'].includes(x.tipo) && !jaEscura) f = 'escura'; else { f = ritmo[passo % ritmo.length]; passo++; if (f === anterior) { f = ritmo[passo % ritmo.length]; passo++; } } }
    if (f === 'clara') f = '';
    if (f === 'escura') { if (jaEscura && x.fundo == null) f = 'suave'; jaEscura = true; }
    anterior = f; return f;
  };
  const olho = x => (x.olho ? `<span class="m-olho">${e(x.olho)}</span>` : '');
  const cabeca = (x, extra = '') => (x.olho || x.titulo || x.texto || extra) ? `<div class="m-cabeca${x.centro ? ' centro' : ''}">${olho(x)}${x.titulo ? `<h2>${t(x.titulo)}</h2>` : ''}${x.texto ? `<p>${t(x.texto)}</p>` : ''}${extra}</div>` : '';
  const acoes = (x, classe = 'depois') => (x.botao ? `<div class="m-acoes ${classe}">${botao(...par(x.botao))}</div>` : '');
  // bloco de texto das peças que explicam (texto de um lado, arte animada do outro)
  const bloco = x => `<div>${olho(x)}${x.titulo ? `<h2>${t(x.titulo)}</h2>` : ''}${lista(x.paragrafos || x.texto).map(p => `<p>${t(p)}</p>`).join('')}${lista(x.lista).length ? `<ul class="m-lista">${lista(x.lista).map(l => `<li>${t(l)}</li>`).join('')}</ul>` : ''}${x.botao ? botao(...par(x.botao)) : ''}</div>`;
  const menu = [];
  const corpo = [];
  let gradesDeTexto = 0;
  secoes.forEach((x, i) => {
    const onde = `Seção ${i + 1} (${x.tipo || 'sem tipo'})`;
    if (!TIPOS.includes(x.tipo)) { erros.push(`${onde}: tipo desconhecido. Use um destes: ${TIPOS.join(', ')}.`); return; }
    if (x.tipo === 'html') { corpo.push(String(x.html || '')); return; }
    const id = slug(x.id || x.menu || x.olho || x.tipo + '-' + (i + 1));
    if (x.menu && menu.length < 5) menu.push([x.menu, id]);
    // tipo que vem de uma peça extra (jornada, mosaico, livros, órbita premium...)
    const peca = PECAS[x.tipo] && typeof PECAS[x.tipo].secao === 'function' ? PECAS[x.tipo] : null;
    if (peca) {
      if (['jornada', 'mosaico', 'livros', 'orbita'].includes(x.tipo) && !lista(x.itens).length) { erros.push(`${onde}: falta "itens".`); return; }
      if (x.tipo === 'orbita' && !x.centro) { erros.push(`${onde}: precisa de "centro" (o nome do método ou da especialidade).`); return; }
      try { const f = fundoDe(x); corpo.push(peca.secao(x, h, { id, fundo: f, onde })); pecasUsadas.add(x.tipo); }
      catch (x2) { erros.push(`${onde}: ${String(x2 && x2.message || x2)}`); }
      return;
    }
    const itens = lista(x.itens);
    if (['cartoes', 'processo', 'depoimentos', 'precos', 'selos', 'duvidas', 'numeros', 'linhas', 'equipe', 'orbita'].includes(x.tipo) && !itens.length) { erros.push(`${onde}: falta "itens".`); return; }
    const lado = x.layout === 'lado' && ['processo', 'duvidas', 'precos', 'linhas', 'selos'].includes(x.tipo);
    let miolo = '', classeDentro = 'm-dentro', pronto = false;
    if (x.tipo === 'cartoes') {
      const cs = itens.map(k => item(k, ['titulo', 'texto', 'foto', 'alt', 'preco']));
      const comFoto = cs.some(c => c.foto), comIcone = cs.some(c => c.icone);
      if (!comFoto && !comIcone && ++gradesDeTexto > 1) avisos.push(`${onde}: é a segunda grade de cartões só de texto. Varie: dê "icone" aos cartões, ou troque por "linhas", "processo" ou "comparacao".`);
      const comNumero = !x.sem_numero && !comFoto && !comIcone;
      miolo = cabeca(x) + `<div class="m-cartoes">` + cs.map((c, n) => { const f = foto(c.foto, onde), l = c.link ? par(c.link) : null;
        if (c.destaque) return `<article class="m-cartao destaque"><div><h3>${t(c.titulo)}</h3>${c.texto ? `<p>${t(c.texto)}</p>` : ''}</div>${l && l[1] ? botao(l[0] || acao.texto, l[1]) : acao.link ? botao(acao.curto || acao.texto, acao.link) : ''}</article>`;
        return `<article class="m-cartao${f ? ' foto' : ''}">${f ? img(f, c.alt || puro(c.titulo), c.foco) : c.icone ? icone(c.icone, onde) : comNumero ? `<span class="m-num">${String(n + 1).padStart(2, '0')}</span>` : ''}<h3>${t(c.titulo)}</h3>${c.texto ? `<p>${t(c.texto)}</p>` : ''}${c.preco ? `<b class="m-preco">${e(c.preco)}</b>` : ''}${l && l[1] ? `<a class="m-ir" href="${e(l[1])}"${externo(l[1])}>${e(l[0] || 'Saiba mais')}</a>` : ''}</article>`; }).join('') + `</div>` + acoes(x);
    } else if (x.tipo === 'processo') {
      miolo = `<ol class="m-processo">` + itens.map(k => { const c = item(k, ['titulo', 'texto', 'nota']); return `<li><div><h3>${t(c.titulo)}</h3>${c.texto ? `<p>${t(c.texto)}</p>` : ''}${c.nota ? `<small>${e(c.nota)}</small>` : ''}</div></li>`; }).join('') + `</ol>`;
    } else if (x.tipo === 'soma') {
      if (!x.a || !x.b || !x.resultado) { erros.push(`${onde}: precisa de "a", "b" e "resultado" (as duas coisas que se somam e no que dá).`); return; }
      classeDentro = 'm-dentro m-soma'; pronto = true;
      const arte = `<div class="m-soma-arte" role="img" aria-label="${e(puro(x.a))} mais ${e(puro(x.b))}: ${e(puro(x.resultado))}"><i class="a">${e(x.a)}</i><i class="b">${e(x.b)}</i><b>${e(x.resultado)}</b></div>`;
      miolo = x.inverter ? arte + bloco(x) : bloco(x) + arte;
    } else if (x.tipo === 'orbita') {
      if (!x.centro) { erros.push(`${onde}: precisa de "centro" (o nome do método ou da ideia) e de 3 a 6 "itens" (os pilares).`); return; }
      const ps = itens.slice(0, 6).map(k => (typeof k === 'string' ? k : k.titulo || k[0]));
      classeDentro = 'm-dentro m-orbita-caixa'; pronto = true;
      const arte = `<div class="m-orbita" style="--n:${ps.length}" role="img" aria-label="${e(puro(x.centro))}: ${e(ps.join(', '))}"><div class="roda">${ps.map((p, k) => `<span style="--k:${k}"><i>${e(p)}</i></span>`).join('')}</div><div class="centro">${e(x.centro)}</div></div>`;
      miolo = x.inverter ? bloco(x) + arte : arte + bloco(x);
    } else if (x.tipo === 'medida') {
      if (!x.numero) { erros.push(`${onde}: precisa de "numero" (o número grande), "legenda" e de 3 a 8 "etiquetas" (o que ele mede ou inclui).`); return; }
      const es = lista(x.etiquetas).slice(0, 8);
      classeDentro = 'm-dentro m-medida'; pronto = true;
      const arte = `<div class="m-medida-arte" style="--n:${Math.max(1, es.length)}"><div class="m-medida-anel"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="tracos" cx="50" cy="50" r="47" pathLength="100"/><circle class="trilho" cx="50" cy="50" r="41"/><circle class="arco" cx="50" cy="50" r="41" pathLength="1"/></svg>
    <div class="miolo"><b data-conta="${e(x.numero)}" data-tempo="2200">${e(x.numero)}</b>${x.legenda ? `<span>${e(x.legenda)}</span>` : ''}</div></div><div class="m-medida-etqs">${es.map((k, n) => `<span class="etq" style="--k:${n}">${e(k)}</span>`).join('')}</div></div>`;
      miolo = x.inverter ? arte + bloco(x) : bloco(x) + arte;
    } else if (x.tipo === 'comparacao') {
      const A = x.a && typeof x.a === 'object' ? x.a : null, B = x.b && typeof x.b === 'object' ? x.b : null;
      if (!A || !B || !lista(A.itens).length || !lista(B.itens).length) { erros.push(`${onde}: precisa de "a" e "b", cada um com "titulo" e "itens". O "b" é o lado que o negócio defende.`); return; }
      const col = (c, sim) => `<div${sim ? ' class="sim"' : ''}>${c.rotulo ? `<small>${e(c.rotulo)}</small>` : ''}${c.titulo ? `<h3>${t(c.titulo)}</h3>` : ''}<ul>${lista(c.itens).map((l, k) => `<li style="--k:${k}">${t(l)}</li>`).join('')}</ul></div>`;
      miolo = cabeca(x) + `<div class="m-comparacao">${col(A, false)}${col(B, true)}</div>` + acoes(x);
    } else if (x.tipo === 'citacao') {
      if (!x.frase) { erros.push(`${onde}: precisa de "frase" (o depoimento ou a ideia central, palavra por palavra como está no site).`); return; }
      miolo = `<div class="m-citacao"><blockquote>${e(puro(x.frase))}</blockquote>${x.autor ? `<cite>${e(x.autor)}</cite>` : ''}${x.botao ? `<div class="m-acoes m-citacao-acoes">${botao(...par(x.botao === true ? [acao.texto, acao.link] : x.botao))}</div>` : ''}</div>`;
    } else if (x.tipo === 'sobre') {
      const f = foto(x.foto, onde); classeDentro = 'm-dentro m-sobre';
      const ls = lista(x.lista);
      miolo = (f ? (ehRecorte(f) ? palco(f, x.alt, x.foco, lista(x.fichas).map(k => item(k, ['forte', 'explicacao'])).filter(k => k.forte).slice(0, 2)) : `<div class="m-foto">${img(f, x.alt, x.foco)}</div>`) : '')
        + `<div>${olho(x)}${x.titulo ? `<h2>${t(x.titulo)}</h2>` : ''}${lista(x.paragrafos || x.texto).map(p => `<p>${t(p)}</p>`).join('')}${ls.length ? `<ul class="m-lista${ls.length > 5 ? ' duas' : ''}">${ls.map(l => `<li>${t(l)}</li>`).join('')}</ul>` : ''}${x.botao ? `<div class="m-acoes depois">${botao(...par(x.botao), 'claro')}</div>` : ''}</div>`;
    } else if (x.tipo === 'equipe') {
      miolo = cabeca(x) + `<div class="m-equipe">${itens.map(k => { const c = item(k, ['nome', 'cargo', 'texto', 'foto']), f = foto(c.foto, onde); return `<article>${f ? img(f, c.nome, c.foco) : ''}<h3>${e(c.nome)}</h3>${c.cargo ? `<small>${e(c.cargo)}</small>` : ''}${c.texto ? `<p>${t(c.texto)}</p>` : ''}</article>`; }).join('')}</div>` + acoes(x);
    } else if (x.tipo === 'galeria') {
      const fs = lista(x.fotos).map(k => item(k, ['foto', 'alt', 'foco'])).filter(k => foto(k.foto, onde));
      if (fs.length < 3) { erros.push(`${onde}: a galeria precisa de 3 a 8 fotos que existam.`); return; }
      miolo = cabeca(x) + `<div class="m-galeria">${fs.slice(0, 8).map(k => img(k.foto, k.alt, k.foco)).join('')}</div>` + acoes(x);
    } else if (x.tipo === 'imagem') {
      const f = foto(x.foto, onde); if (!f) { if (!x.foto) erros.push(`${onde}: falta "foto".`); return; }
      miolo = cabeca(x) + img(f, x.alt, x.foco, ' class="m-larga"') + acoes(x);
    } else if (x.tipo === 'numeros') {
      const f = foto(x.foto, onde);
      const ano = n => /^(19|20)\d\d$/.test(String(n).trim());      // ano não é contador: aparece parado
      const nums = `<ul class="m-numeros">${itens.map(k => { const c = item(k, ['numero', 'legenda']); return `<li><b${ano(c.numero) ? '' : ` data-conta="${e(c.numero)}"`}>${e(c.numero)}</b><span>${e(c.legenda)}</span></li>`; }).join('')}</ul>`;
      if (f) { classeDentro = 'm-dentro m-dupla'; miolo = `<div>${cabeca(x)}${nums}</div>${img(f, x.alt, x.foco)}`; } else miolo = cabeca(x) + nums;
      pronto = true;
    } else if (x.tipo === 'depoimentos') {
      miolo = cabeca(x) + `<div class="m-depoimentos">${itens.map(k => { const c = item(k, ['texto', 'autor']); return `<blockquote>${t(c.texto)}${c.autor ? `<cite>${e(c.autor)}</cite>` : ''}</blockquote>`; }).join('')}</div>`;
    } else if (x.tipo === 'linhas') {
      miolo = `<ul class="m-linhas">${itens.map(k => { const c = item(k, ['titulo', 'texto']); return `<li><b>${t(c.titulo)}</b>${c.texto ? `<span>${t(c.texto)}</span>` : ''}</li>`; }).join('')}</ul>`;
    } else if (x.tipo === 'precos') {
      miolo = `<ul class="m-precos">${itens.map(k => { const c = item(k, ['item', 'descricao', 'preco']); return `<li><span>${t(c.item)}${c.descricao ? `<small>${t(c.descricao)}</small>` : ''}</span>${c.preco ? `<b>${e(c.preco)}</b>` : ''}</li>`; }).join('')}</ul>`;
    } else if (x.tipo === 'selos') {
      miolo = `<ul class="m-selos">${itens.map(k => `<li>${e(typeof k === 'string' ? k : k.texto || k[0])}</li>`).join('')}</ul>`;
    } else if (x.tipo === 'video') {
      const v = String(x.video || x.iframe || ''), yt = v.match(/(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/), vm = v.match(/vimeo\.com\/(?:video\/)?(\d+)/);
      if (!yt && !vm) { if (v || !erros.some(k => k.includes('@video'))) erros.push(`${onde}: use "video": "@video" (o vídeo que a captura achou no site). Sem vídeo na ficha, tire esta seção.`); return; }
      const capa = x.foto ? foto(x.foto, onde) : '';
      // vídeo embutido não toca em página aberta direto do computador: entra a capa com o botão, e o clique abre o vídeo
      miolo = cabeca(x) + `<a class="m-video" href="${yt ? 'https://www.youtube.com/watch?v=' + yt[1] : 'https://vimeo.com/' + vm[1]}" target="_blank" rel="noopener" aria-label="Assistir ao vídeo">${capa ? img(capa, '') : yt ? `<img src="https://i.ytimg.com/vi/${yt[1]}/maxresdefault.jpg" data-reserva="https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg" alt="">` : ''}<span class="m-tocar"></span></a>`;
    } else if (x.tipo === 'duvidas') {
      miolo = `<div class="m-duvidas">${itens.map(k => { const c = item(k, ['pergunta', 'resposta']); return `<details><summary>${t(c.pergunta)}</summary><p>${t(c.resposta)}</p></details>`; }).join('')}</div>`;
    } else if (x.tipo === 'contato') {
      const f = foto(x.foto, onde), b = x.botao ? par(x.botao) : [acao.texto, acao.link]; classeDentro = 'm-dentro m-contato'; pronto = true;
      const ds = lista(x.dados).map(k => item(k, ['rotulo', 'valor', 'link'])).filter(k => k.valor);
      const mapa = /^https:\/\/(www\.)?google\.[a-z.]+\/maps/.test(x.mapa || '') ? x.mapa : '';
      if (x.mapa && !mapa) avisos.push(`${onde}: o mapa só entra com "mapa": "@mapa". Ficou sem mapa.`);
      miolo = `<div>${olho(x)}${x.titulo ? `<h2>${t(x.titulo)}</h2>` : ''}${x.texto ? `<p style="color:var(--tinta-suave);margin:-8px 0 24px">${t(x.texto)}</p>` : ''}<ul class="m-dados">${ds.map(k => `<li><b>${e(k.rotulo)}</b>${k.link ? `<a href="${e(k.link)}"${externo(k.link)}>${e(k.valor)}</a>` : t(k.valor)}</li>`).join('')}</ul>${b[1] ? botao(b[0], b[1]) : ''}</div>`
        + (mapa ? `<div class="m-mapa"><iframe src="${e(mapa)}" title="Mapa" loading="lazy"></iframe></div>` : f ? `<div class="m-mapa">${img(f, x.alt, x.foco)}</div>` : '');
      if (!mapa && !f) classeDentro = 'm-dentro';
    } else if (x.tipo === 'texto') {
      miolo = cabeca(x) + `<div style="max-width:760px">${lista(x.paragrafos).map(p => `<p style="margin-bottom:16px;color:var(--tinta-suave);font-size:18px">${t(p)}</p>`).join('')}${lista(x.lista).length ? `<ul class="m-lista">${lista(x.lista).map(l => `<li>${t(l)}</li>`).join('')}</ul>` : ''}</div>` + acoes(x);
      pronto = true;
    }
    // os tipos de lista aceitam "layout": "lado" (título que acompanha a rolagem de um lado, lista do outro)
    if (['processo', 'duvidas', 'precos', 'linhas', 'selos', 'depoimentos', 'citacao'].includes(x.tipo) && !pronto) {
      if (lado) { const fs = lista(x.fotos).map(k => item(k, ['foto', 'alt'])).filter(k => foto(k.foto, onde)).slice(0, 2);
        classeDentro = 'm-dentro m-lado';
        miolo = cabeca(x, (fs.length ? `<div class="m-pilha">${fs.map(k => img(k.foto, k.alt)).join('')}</div>` : '') + acoes(x, '')) + `<div>${miolo}</div>`;
      } else if (x.tipo !== 'citacao' && x.tipo !== 'depoimentos') miolo = cabeca(x) + miolo + acoes(x);
    }
    const f = fundoDe(x);
    corpo.push(`<section class="m-secao${f ? ' ' + f : ''}" id="${e(id)}"><div class="${classeDentro}">\n  ${miolo}\n</div></section>`);
  });

  // ---- abertura
  let tipoAb = ['cinema', 'retrato', 'recorte', 'cheia', 'larga', 'sem-foto'].includes(ab.tipo) ? ab.tipo : ab.foto ? 'retrato' : 'sem-foto';
  if (tipoAb === 'retrato' && ehRecorte(ab.foto)) tipoAb = 'recorte';
  if (tipoAb === 'recorte' && ab.foto && !ehRecorte(ab.foto) && !/\.(png|webp)$/i.test(ab.foto)) { avisos.push('Abertura "recorte" pede a versão sem fundo da foto (img/foto-NN-recorte...). Como veio a foto com fundo, ficou como "retrato".'); tipoAb = 'retrato'; }
  const fAb = tipoAb === 'sem-foto' ? '' : foto(ab.foto, 'Abertura');
  if (tipoAb !== 'sem-foto' && !fAb && !erros.some(x => x.startsWith('Abertura'))) erros.push(`Abertura do tipo "${tipoAb}" precisa de "foto". Sem foto boa, use "tipo": "sem-foto".`);
  const seg = ab.segundo_botao ? par(ab.segundo_botao) : menu[0] ? ['Ver ' + menu[0][0].toLowerCase(), '#' + menu[0][1]] : null;
  const provas = lista(ab.provas).map(k => item(k, ['forte', 'explicacao'])).filter(k => k.forte).slice(0, 4);
  const fichas = lista(ab.fichas).map(k => item(k, ['forte', 'explicacao'])).filter(k => k.forte).slice(0, 3);
  const selo = ab.selo ? item(ab.selo, ['numero', 'legenda']) : null;
  const enfeite = ab.enfeite ? foto(ab.enfeite, 'Abertura (enfeite)', true) : '';
  const textoAb = `<div>
    ${ab.olho ? `<span class="m-olho">${e(ab.olho)}</span>` : ''}
    <h1>${t(ab.titulo || nome)}</h1>
    ${ab.sub ? `<p class="m-sub">${t(ab.sub)}</p>` : ''}
    <div class="m-acoes">${acao.link ? botao(acao.texto, acao.link) : ''}${seg && seg[1] ? botao(seg[0], seg[1], 'claro') : ''}</div>
    ${provas.length ? `<ul class="m-provas">${provas.map(k => `<li><b>${e(k.forte)}</b>${e(k.explicacao || '')}</li>`).join('')}</ul>` : ''}
  </div>`;
  let aberturaPeca = '';
  if (tipoAb === 'cinema') {
    if (PECAS.cinema && typeof PECAS.cinema.abertura === 'function') {
      fotoDaAbertura = fAb;
      try { aberturaPeca = PECAS.cinema.abertura({ ...ab, foto: fAb, segundo_botao: seg, fichas: fichas.map(k => [k.forte, k.explicacao || '']), provas: provas.map(k => [k.forte, k.explicacao || '']) }, h); pecasUsadas.add('cinema'); }
      catch (x2) { erros.push(`Abertura (cinema): ${String(x2 && x2.message || x2)}`); }
    } else { avisos.push('A abertura "cinema" não está neste kit: ficou como "recorte".'); tipoAb = 'recorte'; }
  }
  const abertura = aberturaPeca ? aberturaPeca : tipoAb === 'cheia' ? `<section class="m-abertura cheia" style="background-image:url(${e(fAb)});background-position:${e(ab.foco || '50% 50%')}"><div class="m-dentro">${textoAb}</div></section>`
    : tipoAb === 'larga' ? `<section class="m-abertura larga"><div class="m-dentro">${textoAb}${img(fAb, ab.alt, ab.foco, ' class="m-vitrine"')}</div></section>`
    : tipoAb === 'sem-foto' ? `<section class="m-abertura sem-foto"><div class="m-dentro">${textoAb}</div></section>`
    : tipoAb === 'recorte' ? `<section class="m-abertura"><div class="m-dentro">${textoAb}
  ${palco(fAb, ab.alt, ab.foco, fichas, selo, enfeite, ab.moldura === 'janela')}
</div></section>`
    : `<section class="m-abertura"><div class="m-dentro">${textoAb}
  <div class="m-moldura${ab.moldura === 'reta' ? ' reta' : ab.moldura === 'larga' ? ' larga' : ''}">${img(fAb, ab.alt, ab.foco)}${selo && selo.numero ? `
    <div class="m-selo"><b>${e(selo.numero)}</b><span><i>★★★★★</i>${e(selo.legenda || '')}</span></div>` : ''}</div>
</div></section>`;

  // ---- topo, chamada, rodapé
  const logo = s.logo ? foto(s.logo, 'Logo') : '';
  const lg = dados?.logo && logo === dados.logo.arquivo ? dados.logo : null, escuro = s.tema === 'escuro';
  // logo de uma cor só que sumiria no fundo do site: ganha a versão escurecida (ou clareada) na hora
  const classeLogo = lg && lg.transparente ? (!escuro && lg.clara ? ' class="escurece"' : escuro && lg.escura ? ' class="clareia"' : '') : '';
  if (lg && !lg.transparente && ((!escuro && lg.clara) || (escuro && lg.escura))) avisos.push('O logo tem fundo próprio e pode destoar do topo. Se ficar estranho na foto do depois, tire "logo" e use o nome escrito.');
  const comNome = logo && lg && lg.w && lg.h && lg.w / lg.h < 1.6;      // logo quadrado ou em pé: o nome escrito vai ao lado
  const marca = (comSub = true) => `<a class="m-marca${comNome ? ' com-nome' : ''}" href="#">${logo ? `<img src="${e(logo)}" alt="${e(nome)}"${classeLogo}>${comNome ? `<span>${e(s.nome_curto || nome)}</span>` : ''}` : e(nome)}${comSub && s.sub_marca && !logo ? `<small>${e(s.sub_marca)}</small>` : ''}</a>`;
  const itensMenu = lista(s.menu).length ? lista(s.menu).map(par) : menu.map(([r, id]) => [r, '#' + id]);
  const ch = s.chamada && typeof s.chamada === 'object' ? s.chamada : null;
  const fCh = ch && ch.foto ? foto(ch.foto, 'Chamada') : '';
  if (fCh && !ehRecorte(fCh)) avisos.push('A foto da chamada fica melhor recortada (img/foto-NN-recorte...): a pessoa sai de dentro do cartão.');
  const rod = s.rodape && typeof s.rodape === 'object' ? s.rodape : {};
  const colunas = lista(rod.colunas).slice(0, 2).map(c => item(c, ['titulo', 'itens']));
  const seg2 = s.acao2 && typeof s.acao2 === 'object' && s.acao2.link ? s.acao2 : null;      // segunda ação do topo (entrar, cadastrar, área do cliente)
  const html = `<!doctype html>
<html lang="pt-BR"${escuro ? ' class="tema-escuro"' : ''}>
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${e(s.titulo_da_aba || nome)}</title>
<meta name="description" content="${e(s.descricao || '')}">
<link rel="stylesheet" href="kit/mestre.css"><link rel="stylesheet" href="kit/tom-${tom}.css">${[...pecasUsadas].filter(n => temArquivo(`kit/peca-${n}.css`)).map(n => `<link rel="stylesheet" href="kit/peca-${n}.css">`).join('')}
<style>
${cores}
${s.css || ''}
</style>
</head>
<body${s.previa === false ? '' : ` data-previa="${e(nome)}"`}>
<header class="m-topo"><div class="m-dentro">
  ${marca()}
  ${itensMenu.length ? `<ul class="m-menu">${itensMenu.map(([r, l]) => `<li><a href="${e(l)}">${e(r)}</a></li>`).join('')}</ul>` : ''}
  <div class="m-acoes-topo">${seg2 ? `<a class="m-entrar" href="${e(seg2.link)}"${externo(seg2.link)}>${e(seg2.texto || 'Entrar')}</a>` : ''}${acao.link ? botao(acao.curto || acao.texto, acao.link, 'pequeno') : ''}</div>
</div></header>

${abertura}
${lista(s.faixa).length >= 3 ? `\n<div class="m-corre"><div>${lista(s.faixa).slice(0, 8).map(x => `<span>${e(x)}</span>`).join('')}</div></div>\n` : ''}
${corpo.join('\n\n')}
${ch && ch.titulo ? `
<section class="m-secao"><div class="m-dentro">${fCh ? `<div class="m-chamada com-pessoa"><div class="m-chamada-fundo"></div>
  <div class="m-chamada-texto"><h2>${t(ch.titulo)}</h2>${ch.texto ? `<p>${t(ch.texto)}</p>` : ''}${acao.link ? botao(ch.botao || acao.texto, acao.link) : ''}</div>
  <div class="m-chamada-pessoa">${img(fCh, ch.alt || nome, ch.foco)}</div>` : `<div class="m-chamada">
  <div><h2>${t(ch.titulo)}</h2>${ch.texto ? `<p>${t(ch.texto)}</p>` : ''}</div>${acao.link ? botao(ch.botao || acao.texto, acao.link) : ''}`}
</div></div></section>` : ''}

<footer class="m-rodape"><div class="m-dentro">
  <div>${logo ? marca(false) : `<a class="m-marca" href="#">${e(nome)}${s.sub_marca ? `<small>${e(s.sub_marca)}</small>` : ''}</a>`}${rod.texto ? `<p class="m-rodape-texto">${t(rod.texto)}</p>` : ''}</div>
  ${colunas.map(c => `<div><h4>${e(c.titulo)}</h4><ul>${lista(c.itens).map(k => { const [r, l] = par(k); return `<li>${l ? `<a href="${e(l)}"${externo(l)}>${e(r)}</a>` : e(r)}</li>`; }).join('')}</ul></div>`).join('\n  ')}
  <div class="m-fim"><span>© <span data-ano></span> ${e(nome)}.${rod.fim ? ' ' + e(rod.fim) : ''}</span></div>
</div></footer>
${s.whatsapp ? `<a class="m-zap" href="${e(s.whatsapp)}" target="_blank" rel="noopener"></a>` : ''}
<script src="kit/mestre.js" defer></script>${[...pecasUsadas].filter(n => temArquivo(`kit/peca-${n}.js`)).map(n => `
<script src="kit/peca-${n}.js" defer></script>`).join('')}
</body>
</html>
`;
  if (secoes.length < 3) avisos.push('Página curta: menos de 3 seções além da abertura. Aproveite mais do que a ficha traz.');
  if (!ch && !secoes.some(x => x.tipo === 'citacao' && x.botao)) avisos.push('Sem "chamada": o site termina sem convite final.');
  if (!secoes.some(x => ['soma', 'orbita', 'medida', 'comparacao', 'processo', 'citacao'].includes(x.tipo))) avisos.push('Nenhuma peça animada que explica o negócio (processo, soma, orbita, medida, comparacao, citacao). Se o conteúdo permitir, use pelo menos uma.');
  for (const m of html.matchAll(/href="(@[^"]*)"/g)) erros.push(`O link "${m[1]}" não é um atalho que existe. Os que existem: @whatsapp, @telefone, @email, @instagram, @facebook, @youtube, @linkedin, @tiktok, @agendar, @mapa, @video, @site.`);
  if (erros.length) return { ok: false, erros: [...new Set(erros)], avisos };
  writeFileSync(join(pasta, 'index.html'), html);
  return { ok: true, erros, avisos, linhas: html.split('\n').length, secoes: secoes.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pasta = process.argv[2] || '.';
  if (!existsSync(join(pasta, 'site.json'))) { console.error(`Não achei ${join(pasta, 'site.json')}.`); process.exit(2); }
  const r = montar(pasta);
  if (!r.ok) { console.error('CONSERTE NO site.json:\n' + r.erros.map(x => '- ' + x).join('\n')); process.exit(1); }
  console.log(`index.html montado (${r.secoes} seções).` + (r.avisos.length ? '\nAvisos:\n' + r.avisos.map(x => '- ' + x).join('\n') : ''));
}
