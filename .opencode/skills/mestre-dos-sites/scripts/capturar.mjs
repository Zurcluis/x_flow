#!/usr/bin/env node
// Mestre dos Sites · captura.
// Abre o site num Chrome sem janela e traz, em segundos, tudo o que a página tem: textos na ordem,
// fotos (baixadas e padronizadas), logo, cores, fontes, contatos, retratos do "antes" e os problemas.
// Uso: node capturar.mjs <endereço do site> [--saida <pasta>] [--so-esta-pagina] [--sem-abrir]
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { abrirNavegador, dormir } from './navegador.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opcao = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const SO_ESTA = args.includes('--so-esta-pagina'), SEM_ABRIR = args.includes('--sem-abrir');
let endereco = args.find(a => !a.startsWith('--') && a !== opcao('--saida'));
if (!endereco) { console.error('Faltou o endereço do site. Uso: node capturar.mjs https://site.com.br'); process.exit(2); }
if (!/^https?:\/\//i.test(endereco)) endereco = 'https://' + endereco;
const ORIGINAL = endereco;
const T0 = Date.now(), seg = () => ((Date.now() - T0) / 1000).toFixed(1);
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_CEL = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// ------------------------------------------------------------------ funções que rodam dentro da página
function ACEITAR() {   // fecha o aviso de cookies, para ele não sair no retrato
  const re = /^(aceit|accept|concord|ok\b|entendi|permitir|allow|fechar|got it|prosseguir|continuar|estou ciente)/i; let n = 0;
  for (const b of document.querySelectorAll('button, a, [role=button], input[type=button]')) {
    const t = (b.innerText || b.value || '').trim(); if (!t || t.length > 28 || !re.test(t)) continue;
    if (!b.closest('[class*="cookie" i],[id*="cookie" i],[class*="consent" i],[id*="consent" i],[class*="lgpd" i],[id*="lgpd" i],[class*="gdpr" i],[aria-label*="cookie" i]')) continue;
    try { b.click(); n++; } catch { /* */ }
  }
  return n;
}
async function ROLAR(teto) {   // desce a página para as fotos preguiçosas carregarem
  const h = Math.min(document.documentElement.scrollHeight, teto);
  for (let y = 0; y < h; y += 800) { scrollTo(0, y); await new Promise(r => setTimeout(r, 110)); }
  scrollTo(0, 0); await new Promise(r => setTimeout(r, 260));
  return document.documentElement.scrollHeight;
}
function ABRIR() {   // abre as sanfonas (dúvidas, detalhes) para o texto escondido também ser lido. Roda depois dos retratos.
  let n = 0;
  document.querySelectorAll('details').forEach(d => { if (!d.open) { d.open = true; n++; } });
  document.querySelectorAll('[aria-expanded="false"][aria-controls]').forEach(b => {
    if (n > 40 || b.closest('header, nav, [class*="menu" i], [class*="navbar" i], [role=navigation], [class*="cart" i], [class*="search" i], [class*="lang" i]')) return;
    const painel = document.getElementById(b.getAttribute('aria-controls')); if (!painel || painel.closest('header, nav')) return;
    try { b.click(); n++; } catch { /* */ }
  });
  // painéis que continuam escondidos mesmo depois do clique: mostra à força
  document.querySelectorAll('[class*="accordion" i] [hidden], [class*="faq" i] [hidden], [class*="accordion" i] [style*="display: none"], [class*="faq" i] [style*="display: none"]')
    .forEach(p => { if (p.closest('header, nav')) return; p.hidden = false; p.style.display = 'block'; p.style.height = 'auto'; p.style.maxHeight = 'none'; p.style.visibility = 'visible'; p.style.opacity = '1'; });
  return n;
}
function LER() {
  const q = (s, r = document) => [...r.querySelectorAll(s)];
  const limpa = t => String(t || '').replace(/\s+/g, ' ').trim();
  const abs = u => { try { return new URL(u, location.href).href; } catch { return ''; } };
  const hex = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (p.length > 3 && p[3] < 0.5) return null; return '#' + p.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); };
  const exibido = e => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const Y = e => Math.round(e.getBoundingClientRect().top + scrollY);
  const classe = e => (typeof e.className === 'string' ? e.className : '') + ' ' + (e.id || '');
  const RUIDO = 'script,style,noscript,template,svg,select,option,iframe,[hidden],[aria-hidden="true"]';
  const AVISO = /cookie|consent|lgpd|gdpr/i;
  const noAviso = e => { for (let p = e, i = 0; p && p !== document.body && i < 8; p = p.parentElement, i++) if (AVISO.test(classe(p))) return true; return false; };
  const LIXO = /^(archives?|categories|categorias|nenhuma categoria|meta|search|buscar|pesquisar|anterior|pr[óo]ximo|previous|next|carregar mais|load more|leia mais|read more|you are here:?|skip to content|pular para o conte[úu]do|name \*?|message \*?|e-?mail \*?|telephone \*?|telefone \*?|nome \*?|mensagem \*?|enviar|submit|projetado por .*|desenvolvido por:? .*|powered by .*|criado com .*|feito com .*|\d{1,2})$/i;
  const lum = h => { const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
  const sat = h => { const n = parseInt(h.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };

  // ---- textos, na ordem em que aparecem
  const BLOCO = /^(block|list-item|flex|grid|table-cell|flow-root|table-caption|inline-block)$/;
  const blocos = [], vistos = new Set(), textos = new Set();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let voltas = 0;
  for (let n; (n = w.nextNode()) && voltas < 8000;) {
    voltas++;
    if (!n.nodeValue || !n.nodeValue.trim()) continue;
    const e = n.parentElement; if (!e || e.closest(RUIDO)) continue;
    let b = e, sobe = 0;
    while (b && b !== document.body && sobe++ < 12 && !BLOCO.test(getComputedStyle(b).display)) b = b.parentElement;
    if (!b || b === document.body) b = e;
    const tit = b.closest('h1,h2,h3,h4,h5,h6,[role=heading]');
    let inteiro = false;
    if (tit) { b = tit; inteiro = true; } else { const li = b.closest('li'); if (li && limpa(li.innerText).length <= 420) { b = li; inteiro = true; } }
    if (vistos.has(b)) continue;
    // caixa que tem outros blocos dentro: vale só o texto solto dela (o dos filhos entra na vez deles)
    const caixa = !inteiro && [...b.children].some(f => BLOCO.test(getComputedStyle(f).display) && limpa(f.innerText).length > 1);
    if (!caixa) vistos.add(b);
    if (!exibido(b) || noAviso(b)) continue;
    let t = caixa ? limpa(n.nodeValue) : limpa(b.innerText);
    if (t.length > 1100) t = limpa(n.nodeValue);
    if (t.length < 2 || textos.has(t) || LIXO.test(t)) continue;
    if (b.closest('aside .widget, [class*="sidebar" i], [class*="pagination" i], [class*="breadcrumb" i], form label')) continue;
    const s = getComputedStyle(b), fs = parseFloat(s.fontSize) || 16, peso = parseInt(s.fontWeight) || 400;
    let tag = 'p';
    if (tit) tag = /^H[1-6]$/.test(tit.tagName) ? tit.tagName.toLowerCase() : 'h3';
    else if (t.length > 40 && b.closest('blockquote,[class*="testimon" i],[class*="depoiment" i],[class*="review" i]')) tag = 'depoimento';
    else if (b.tagName === 'LI' || b.closest('li')) tag = 'li';
    else if (t.length <= 40 && b.closest('a,button,[role=button]')) tag = 'botao';
    else if (fs >= 30 && t.length <= 140) tag = 'h2';
    else if (fs >= 21 && peso >= 600 && t.length <= 120) tag = 'h3';
    const zona = b.closest('nav,[role=navigation],header [class*="menu" i],[class*="navbar" i]') ? 'menu' : b.closest('footer,[class*="footer" i],[id*="footer" i],[class*="rodape" i]') ? 'rodape'
      : b.closest('[class*="insta" i],[id*="insta" i],[class*="sbi_" i],[class*="elfsight" i]') ? 'instagram' : 'corpo';
    textos.add(t); blocos.push({ tag, t: t.length > 1000 ? t.slice(0, 1000) + '…' : t, y: Y(b), zona });
    if (blocos.length >= 360) break;
  }
  // texto que mora dentro de componentes fechados (selo de avaliação do Google, widgets): o innerText não enxerga
  const sombras = []; q('*').slice(0, 6000).forEach(el => { if (el.shadowRoot) { const t = limpa(el.shadowRoot.textContent); if (t.length > 3 && t.length < 400) sombras.push(t); } });
  const tituloAntes = y => { let t = ''; for (const b of blocos) { if (/^h[1-3]$/.test(b.tag) && b.y <= y + 40 && b.zona === 'corpo') t = b.t; } return t.slice(0, 70); };

  // ---- cores e fontes
  const fundos = {}, dest = {}, vw = innerWidth;
  const doDegrade = bg => { if (!bg || !bg.includes('gradient')) return null; const m = bg.match(/rgba?\([^)]+\)/); return m ? hex(m[0]) : null; };
  q('body, body > *, main > *, section, header, footer, [class*="section" i], [class*="hero" i], [class*="banner" i]').slice(0, 700).forEach(e => {
    const s = getComputedStyle(e), c = hex(s.backgroundColor) || doDegrade(s.backgroundImage); if (!c) return; const r = e.getBoundingClientRect();
    if (r.width < vw * .6 || r.height < 60) return; fundos[c] = (fundos[c] || 0) + r.width * Math.min(r.height, 3000); });
  const fundoPagina = Object.entries(fundos).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || hex(getComputedStyle(document.body).backgroundColor) || '#ffffff';
  q('a, button, [role=button], input[type=submit], [class*="btn" i], [class*="button" i]').slice(0, 1400).forEach(e => {
    if (!exibido(e)) return; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (r.width > 480 || r.height > 120 || r.width < 40) return;
    const b = hex(s.backgroundColor) || doDegrade(s.backgroundImage), c = hex(s.color);
    if (b && sat(b) > .22 && lum(b) > .03 && lum(b) < .92) dest[b] = (dest[b] || 0) + 6;
    else if (c && sat(c) > .3 && lum(c) > .03 && lum(c) < .9) dest[c] = (dest[c] || 0) + 1; });
  q('h1, h2, h3, h1 *, h2 *, h3 *, [class*="highlight" i], [class*="destaque" i]').slice(0, 500).forEach(e => {
    if (!exibido(e)) return; const c = hex(getComputedStyle(e).color); if (c && sat(c) > .3 && lum(c) > .03 && lum(c) < .9) dest[c] = (dest[c] || 0) + 2; });
  const longos = q('p').filter(p => exibido(p) && limpa(p.innerText).length > 80).slice(0, 14), votos = {};
  longos.forEach(p => { const c = hex(getComputedStyle(p).color); if (c) votos[c] = (votos[c] || 0) + 1; });
  const pLongo = longos[0] || document.body;
  const cores = { fundo: fundoPagina, fundos: Object.entries(fundos).sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 4),
    texto: Object.entries(votos).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || hex(getComputedStyle(pLongo).color) || '#222222',
    destaques: Object.entries(dest).sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 5), escuro: lum(fundoPagina) < .18 };
  const fam = e => { if (!e) return ''; const f = getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim(); return /^wfont_|^[a-f0-9_-]{16,}$/i.test(f) ? 'fonte própria da plataforma' : f; };
  const todasFontes = new Set(); q('h1,h2,h3,p,a,button,li').slice(0, 400).forEach(e => todasFontes.add(fam(e)));
  const fontes = { titulos: fam(document.querySelector('h1,h2,h3')), texto: fam(pLongo), quantas: todasFontes.size };

  // ---- imagens
  const imgs = [], urls = new Set();
  const maiorDoSrcset = ss => { let melhor = '', mw = 0;      // o endereço pode ter vírgula (Wix): só vale a vírgula que vem depois do "640w" ou "2x"
    for (const m of String(ss || '').matchAll(/(\S+)\s+(\d+(?:\.\d+)?)[wx]\s*(?:,|$)/g)) { const v = parseFloat(m[2]) || 0; if (v >= mw) { mw = v; melhor = m[1]; } } return melhor; };
  const SOCIAL = /facebook|instagram|whats|youtube|linkedin|tiktok|twitter|pinterest|e-?mail|envelope|phone|fone|telefone|\bic[o_-]|icon|menu|busca|search|cart|sacola|arrow|seta|close|fechar|play|star|estrela/;
  const paraHome = a => { try { return !!a && new URL(a.href).hostname === location.hostname && new URL(a.href).pathname.replace(/\/(index\.\w+)?$/, '') === ''; } catch { return false; } };
  // legenda: a foto que ilustra um cartão (um serviço, um quarto, um produto) vale mais que foto de enfeite
  const legendaDe = el => { let p = el.parentElement; for (let i = 0; i < 4 && p && p !== document.body; i++, p = p.parentElement) {
      const t = limpa(p.innerText); if (t.length >= 6 && t.length <= 260 && p.querySelectorAll('img').length <= 1) return t.split(/\s{2,}|\n/)[0].slice(0, 70); if (t.length > 260) break; } return ''; };
  const poe = (src, o) => { src = abs(src); if (!src || !/^https?:/.test(src) || urls.has(src)) return; if (/\.gif(\?|$)/i.test(src) && !o.logo) return; urls.add(src); imgs.push({ src, ...o }); };
  q('img').forEach(i => {
    if (i.closest('noscript')) return;
    const r = i.getBoundingClientRect(), y = Y(i);
    const bruto = i.currentSrc || i.src || '', guardado = i.getAttribute('data-src') || i.getAttribute('data-lazy-src') || i.getAttribute('data-original') || i.getAttribute('data-lazyload') || '';
    const src = (!bruto || /^data:/.test(bruto)) && guardado ? guardado : bruto;
    const pic = i.closest('picture'), fonte = pic && pic.querySelector('source[srcset]');
    const ss = maiorDoSrcset(i.getAttribute('srcset') || i.getAttribute('data-srcset') || (fonte ? fonte.getAttribute('srcset') : ''));
    const nw = i.naturalWidth || 0, nh = i.naturalHeight || 0;
    const arquivo = src.split('?')[0].split('/').pop().toLowerCase();
    const pista = (classe(i) + ' ' + (i.alt || '') + ' ' + arquivo).toLowerCase(), elo = i.closest('a');
    const noTopo = !!i.closest('header,nav,[class*="header" i],[class*="navbar" i],[class*="topo" i]') && y < 320;
    const logo = !SOCIAL.test(pista) && r.width >= 48 && r.height > 12 && (/logo|logotipo|brand|marca/.test(pista + ' ' + classe(elo || i.parentElement || i)) || (noTopo && paraHome(elo) && r.height <= 190 && r.width < 560));
    const svg = /\.svg(\?|$)/i.test(src) || /^data:image\/svg/.test(src);
    if (!logo && (svg || (nw && nw < 200) || (nh && nh < 140) || (r.width && r.width < 90))) return;
    if (/^data:/.test(src) && !ss) return;
    poe(/^data:/.test(src) ? ss : src, { maior: ss ? abs(ss) : '', w: nw, h: nh, rw: Math.round(r.width), rh: Math.round(r.height), alt: limpa(i.alt).slice(0, 110), y, logo, svg, arquivo,
      zona: i.closest('footer') ? 'rodape' : noTopo ? 'topo' : y < 950 ? 'abertura' : 'corpo', contexto: tituloAntes(y), legenda: logo ? '' : legendaDe(i), fundo: false });
  });
  // imagens de fundo: em seções, cartões, títulos e também nas lâminas escondidas de carrossel
  q('section,div,header,main,article,a,figure,li,h1,h2,h3,aside,span,picture').slice(0, 7000).forEach(e => {
    const bg = getComputedStyle(e).backgroundImage; if (!bg || bg === 'none' || !bg.includes('url(')) return;
    const r = e.getBoundingClientRect(), lamina = /slide|carousel|swiper|banner|hero|slick/i.test(classe(e));
    if ((r.width < 300 || r.height < 180) && !(lamina && r.width === 0)) return;
    const m = bg.match(/url\(["']?(.*?)["']?\)/); if (!m || /^data:/.test(m[1]) || /\.svg(\?|$)/i.test(m[1])) return;
    const y = Y(e);
    poe(m[1], { maior: '', w: 0, h: 0, rw: Math.round(r.width) || 1200, rh: Math.round(r.height) || 600, alt: '', y, logo: false, svg: false, arquivo: m[1].split('?')[0].split('/').pop().toLowerCase(),
      zona: y < 950 ? 'abertura' : 'corpo', contexto: tituloAntes(y), legenda: legendaDe(e), fundo: true });
  });
  q('video[poster]').forEach(v => poe(v.getAttribute('poster'), { maior: '', w: 0, h: 0, rw: Math.round(v.getBoundingClientRect().width), rh: Math.round(v.getBoundingClientRect().height), alt: 'capa de vídeo', y: Y(v), logo: false, svg: false, arquivo: '', zona: 'corpo', contexto: tituloAntes(Y(v)), legenda: '', fundo: true }));
  const meta = n => (document.querySelector(`meta[property="${n}"],meta[name="${n}"]`) || {}).content || '';
  if (meta('og:image')) poe(meta('og:image'), { maior: '', w: 0, h: 0, rw: 1200, rh: 630, alt: 'imagem de compartilhamento', y: 99999, logo: false, svg: false, arquivo: '', zona: 'og', contexto: '', legenda: '', fundo: false });

  // ---- links, contatos e botões
  const links = q('a[href]').map(a => ({ h: a.href, t: limpa(a.innerText || a.getAttribute('aria-label') || a.title).slice(0, 60), e: a }));
  const corpo = (document.body.innerText || '') + '\n' + sombras.join('\n');
  const unico = a => [...new Set(a.filter(Boolean))];
  const so = (re, n = 2) => unico(links.filter(l => re.test(l.h) && !/sharer|share\?|intent\/tweet|\/share\b/i.test(l.h)).map(l => l.h)).slice(0, n);
  const linhas = corpo.split('\n').map(limpa).filter(l => l.length > 5 && l.length < 170);
  const quadros = q('iframe').map(f => f.src || f.getAttribute('data-src') || '').filter(Boolean);
  const fora = h => { try { return new URL(h).hostname.replace(/^www\./, '') !== location.hostname.replace(/^www\./, ''); } catch { return false; } };
  const contatos = {
    whatsapp: so(/wa\.me\/|api\.whatsapp\.com|whatsapp\.com\/send|wa\.link|web\.whatsapp/i),
    telefone_links: so(/^tel:/i, 3),
    telefones: unico(corpo.match(/(?:\+?55\s?)?\(?\b\d{2}\)?[\s.-]?9?\s?\d{4}[\s.-]?\d{4}\b/g) || []).map(limpa).slice(0, 4),
    email: unico(links.filter(l => /^mailto:/i.test(l.h)).map(l => { try { return decodeURIComponent(l.h.replace(/^mailto:/i, '').split('?')[0]); } catch { return ''; } })
      .concat(corpo.match(/[\w.+-]+@[\w-]+\.[\w.-]*[a-z]/gi) || [])).slice(0, 3),
    instagram: so(/instagram\.com\/[\w.]+/i, 1), facebook: so(/facebook\.com\/[^/?]+/i, 1), youtube: so(/youtube\.com\/(@|c\/|channel|user)/i, 1),
    linkedin: so(/linkedin\.com\/(company|in)\//i, 1), tiktok: so(/tiktok\.com\/@/i, 1),
    agendar: unico(links.filter(l => /agend|calendly|doctoralia|booking|reserv|ifood|pedido|delivery|or[cç]amento|matr[ií]cul|comprar|loja|roomfy|sympla|hotmart/i.test(l.h + ' ' + l.t) && /^https?:/i.test(l.h) && fora(l.h) && !/wa\.me|whatsapp|instagram|facebook/i.test(l.h)).map(l => l.h)).slice(0, 3),
    mapa_link: so(/google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl|waze\.com/i, 1),
    mapa_iframe: unico(quadros.filter(s => /google\.[a-z.]+\/maps|maps\.google/i.test(s))).slice(0, 1),
    videos: unico(quadros.filter(s => /youtube(-nocookie)?\.com\/embed|player\.vimeo\.com/i.test(s))).slice(0, 2),
    endereco: unico(linhas.filter(l => (/\b(rua|r\.|av\.|avenida|rodovia|rod\.|alameda|travessa|praça|estrada|servidão|largo)\s+\S/i.test(l) && /\d/.test(l)) || /\b\d{5}-\d{3}\b/.test(l))).slice(0, 3),
    horario: unico(linhas.filter(l => /(seg|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]b|domingo|hor[áa]rio|atendimento|aberto|funcionamento)/i.test(l) && /\d{1,2}\s?(h\b|hs\b|:\d{2}|horas)/i.test(l))).slice(0, 3),
    registro: unico((corpo.match(/\b(?:CRN|CRM|CRO|CRP|CREF|CREFITO|CREA|CAU|OAB|CRMV|CRECI|CRC|CRF)[\s\-/:.ºN°n]*[A-Z]{0,2}[\s\-/]*\d[\d.\-/]*(?:\s?[/-]\s?[A-Z]{2})?|CNPJ[:\s]*\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g) || []).map(limpa)).slice(0, 4),
    avaliacao: unico(linhas.filter(l => /\b[3-5][.,]\d\b/.test(l) && /(google|avalia[çc]|reviews?|estrelas|★)/i.test(l) && l.length < 90)).slice(0, 2),
  };
  const botoes = [], bv = new Set(), PULA = /^(skip to|pular para|ir para o conte)/i;
  links.forEach(l => {
    if (!l.t || l.t.length < 3 || l.t.length > 40 || bv.has(l.t.toLowerCase()) || !exibido(l.e) || l.e.closest('nav ul, footer') || PULA.test(l.t)) return;
    const s = getComputedStyle(l.e), b = hex(s.backgroundColor);
    if (!(/btn|button|botao|cta/i.test(classe(l.e) + ' ' + (l.e.getAttribute('role') || '')) || (b && b !== fundoPagina && parseFloat(s.paddingLeft) >= 10))) return;
    bv.add(l.t.toLowerCase()); botoes.push({ t: l.t, h: l.h });
  });
  // botões sem endereço próprio que são a porta de entrada do negócio (login, cadastro, reserva, loja)
  q('button, [role=button]').forEach(b => { const t = limpa(b.innerText); if (!t || t.length > 34 || bv.has(t.toLowerCase()) || b.closest('a[href]') || !exibido(b)) return;
    if (/login|entrar|cadastr|[áa]rea do (cliente|aluno|paciente)|minha conta|comece|reserv|comprar|carrinho|assinar|matricul/i.test(t)) { bv.add(t.toLowerCase()); botoes.push({ t, h: '', semLink: true }); } });
  const menu = [], mv = new Set();
  q('nav a[href], header a[href], [class*="menu" i] a[href]').forEach(a => { const t = limpa(a.innerText); if (!t || t.length < 2 || t.length > 30 || /^\d+$/.test(t) || mv.has(t.toLowerCase()) || PULA.test(t)) return;
    mv.add(t.toLowerCase()); menu.push({ t, h: a.href, sub: !!a.closest('li ul li, .sub-menu, [class*="dropdown" i], [class*="submenu" i]') }); });

  // ---- medidas para apontar os problemas
  const html = document.documentElement.outerHTML.slice(0, 600000), todas = q('img');
  const acao = /agend|marc|consulta|contato|whats|fale|convers|or[cç]amento|ligue|come[cç]|quero|saiba|reserv|pe[cç]a|compr|matricul/i;
  const medidas = {
    viewport: !!document.querySelector('meta[name=viewport]'), https: location.protocol === 'https:',
    palavras: (document.body.innerText || '').trim().split(/\s+/).filter(Boolean).length, h1: q('h1').filter(exibido).length,
    imagens: todas.length, quebradas: todas.filter(i => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src)).length, semAlt: todas.filter(i => !i.alt).length,
    naDobra: q('a,button').filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight && r.width > 60 && (acao.test(e.innerText || '') || /wa\.me|whatsapp|calendly|^tel:/i.test(e.getAttribute('href') || '')); }).length,
    pequenos: q('p,li').slice(0, 300).filter(e => { const f = parseFloat(getComputedStyle(e).fontSize); return f && f < 14 && (e.innerText || '').length > 40; }).length,
    ano: ((document.body.innerText || '').match(/(?:©|copyright|todos os direitos)[^\n]{0,80}?(20\d\d)/i) || [])[1] || '',
    tabelas: q('table table, td > table').length, formulario: q('form').length, altura: document.documentElement.scrollHeight,
    estoura: document.documentElement.scrollWidth > innerWidth + 6, videoDeFundo: q('video').filter(v => v.getBoundingClientRect().width > 500).length,
    spam: blocos.filter(b => /\b(casino|kasyn|cassino|slots?|bets?\b|betting|scommesse|roulette|jackpot|roobet|bullibet|viagra|porn)/i.test(b.t)).length,
    plataforma: /wixstatic|wix\.com/i.test(html) ? 'Wix' : /squarespace/i.test(html) ? 'Squarespace' : /lovable/i.test(html) ? 'Lovable' : /webnode/i.test(html) ? 'Webnode'
      : /site123/i.test(html) ? 'Site123' : /et_pb_|\bdivi\b/i.test(html) ? 'WordPress com Divi' : /elementor/i.test(html) ? 'WordPress com Elementor' : /wp-content|wordpress/i.test(html) ? 'WordPress' : /framerusercontent|framer\.com/i.test(html) ? 'Framer'
      : /webflow/i.test(html) ? 'Webflow' : /googleusercontent\.com\/sites|sites\.google/i.test(html) ? 'Google Sites' : /shopify/i.test(html) ? 'Shopify' : /nuvemshop|tiendanube/i.test(html) ? 'Nuvemshop'
      : /hotmart/i.test(html) ? 'Hotmart' : (meta('generator') || '').slice(0, 40),
  };
  const logoAlt = (imgs.find(i => i.logo && i.alt) || {}).alt || '';
  return { url: location.href, titulo: limpa(document.title), descricao: limpa(meta('description') || meta('og:description')), nome_do_site: limpa(meta('og:site_name')), logo_alt: logoAlt,
    idioma: document.documentElement.lang || '', blocos, sombras, imgs, cores, fontes, contatos, botoes: botoes.slice(0, 10), menu: menu.slice(0, 24), medidas };
}
const CONVERSOR = `window.__conv = async (b64, teto, manterAlfa) => {
  const blob = await (await fetch('data:application/octet-stream;base64,' + b64)).blob();
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, teto / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const mini = new OffscreenCanvas(16, 16), mx = mini.getContext('2d', { willReadFrequently: true });
  mx.drawImage(bmp, 0, 0, 16, 16); const px = mx.getImageData(0, 0, 16, 16).data;
  let alfa = false, soma = 0, opacos = 0, mn = 255, mxl = 0; const cinza = [];
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 245) alfa = true; const l = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000; if (px[i + 3] > 40) { soma += l; opacos++; mn = Math.min(mn, l); mxl = Math.max(mxl, l); } cinza.push(px[i + 3] > 40 ? l : 255); }
  const media = cinza.reduce((a, b) => a + b, 0) / cinza.length;
  const assinatura = cinza.filter((_, i) => i % 4 === 0).map(v => (v > media ? 1 : 0)).join('');
  const tela = new OffscreenCanvas(w, h), x = tela.getContext('2d');
  const comAlfa = alfa && manterAlfa !== 'nunca';
  if (!comAlfa) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
  x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, w, h);
  const tipo = comAlfa ? (manterAlfa === 'png' ? 'image/png' : 'image/webp') : 'image/jpeg';
  const saida = await tela.convertToBlob({ type: tipo, quality: comAlfa ? 0.9 : 0.85 });
  const dado = await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(saida); });
  return { w, h, ow: bmp.width, oh: bmp.height, alfa: comAlfa, tipo, luz: opacos ? Math.round(soma / opacos) : 255, contraste: opacos ? Math.round(mxl - mn) : 0, assinatura, b64: dado };
};`;

// ------------------------------------------------------------------ ajudas deste lado
const slug = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function maior(src) {   // pede a mesma foto em tamanho maior quando o endereço traz o tamanho (Wix, Squarespace, WordPress)
  const m = src.match(/(static\.wixstatic\.com\/media\/[^/]+\/v1\/(?:crop\/[^/]*?w_(\d+),h_(\d+)\/)?fill\/)w_(\d+),h_(\d+)/);
  if (m) {
    const w = +m[4], h = +m[5], teto = Math.min((+m[2] || 99999) / w, (+m[3] || 99999) / h, 1700 / Math.max(w, h));
    let s = src; if (teto > 1.15) s = s.replace(`fill/w_${w},h_${h}`, `fill/w_${Math.floor(w * teto)},h_${Math.floor(h * teto)}`);
    return s.replace(',enc_avif', '').replace(',quality_auto', '').replace(/,blur_\d+/, '');
  }
  const wx = src.match(/^(https:\/\/static\.wixstatic\.com\/media\/[^/]+)\/v1\/fit\//);      // galeria do Wix: pede a versão de 1600 px
  if (wx) return wx[1] + '/v1/fit/w_1600,h_1600,q_85/foto.jpg';
  if (src.includes('squarespace-cdn.com') && /format=\d+w/.test(src)) return src.replace(/format=\d+w/, 'format=1500w');
  return src.replace(/-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp))(\?.*)?$/i, '$1');
}
async function baixar(url, referencia, limite = 7000) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Referer: referencia, Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' }, signal: AbortSignal.timeout(limite), redirect: 'follow' });
  if (!r.ok) throw new Error('resposta ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 700 || buf.length > 26e6) throw new Error('tamanho fora do esperado');
  return { buf, tipo: r.headers.get('content-type') || '' };
}
async function emLotes(itens, n, fn) { const fila = [...itens.entries()], saida = []; await Promise.all(Array.from({ length: n }, async () => { for (let p; (p = fila.shift());) { try { saida[p[0]] = await fn(p[1], p[0]); } catch { saida[p[0]] = null; } } })); return saida; }
const prazo = (promessa, ms, reserva) => Promise.race([promessa, dormir(ms).then(() => reserva)]);
const diferenca = (a, b) => { let d = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) d++; return d; };

// cores: de hexadecimal para matiz, saturação e luz, e de volta
const paraHsl = h => { const n = parseInt(h.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(hh * 60 + 360) % 360, s, l]; };
const deHsl = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join(''); };
const luz = h => { const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
const contraste = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const entre = (v, a, b) => Math.max(a, Math.min(b, v));
function paleta(cores) {
  const zapVerde = h => { const [m, s, l] = paraHsl(h); return m > 128 && m < 152 && s > .55 && l > .38 && l < .6; };
  const cand = (cores.destaques || []).filter(c => paraHsl(c)[1] >= .22);
  const escolhida = cand.find(c => !zapVerde(c)) || cand[0];
  let tema = cores.escuro ? 'escuro' : 'claro';
  if (!escolhida) return { tema, base: null, css: '' };
  let [m, s, l] = paraHsl(escolhida);
  const quente = m >= 16 && m <= 68 && s > .5;      // laranja e amarelo: escurecidos viram marrom. Ficam vivos, com texto escuro por cima.
  if (tema === 'claro' && luz(escolhida) > .5 && !quente) {      // cor de marca clara (lima, ciano): em texto sobre branco some. Usa a escura da marca ou vira tema escuro.
    const escuraDaMarca = cand.find(c => !zapVerde(c) && luz(c) < .3);
    if (escuraDaMarca) [m, s, l] = paraHsl(escuraDaMarca); else tema = 'escuro';
  }
  const fundos = cores.fundos || [];
  const ref = tema === 'escuro' ? fundos.find(c => luz(c) < .12 && paraHsl(c)[1] >= .12) : fundos.find(c => luz(c) > .7 && luz(c) < .97 && paraHsl(c)[1] >= .08);
  const [mf, sf] = ref ? paraHsl(ref) : [m, null];
  const v = {};
  if (tema === 'claro') {
    const fundo = deHsl(mf, sf == null ? .24 : entre(sf, .14, .42), .972);
    const escuroDoSite = fundos.find(c => luz(c) < .1 && paraHsl(c)[1] >= .2) || cand.find(c => luz(c) < .12 && Math.abs(paraHsl(c)[0] - m) > 40);
    const [me, se] = escuroDoSite ? paraHsl(escuroDoSite) : [m, s * .85];
    if (quente) {
      const cor = deHsl(m, entre(s, .7, .95), entre(l, .48, .56)); let Lt = .44, texto = deHsl(m, entre(s, .7, .95), Lt);
      while (contraste(texto, fundo) < 3.3 && Lt > .26) { Lt -= .02; texto = deHsl(m, entre(s, .7, .95), Lt); }
      Object.assign(v, { '--cor': cor, '--cor-texto': texto, '--cor-forte': escuroDoSite ? deHsl(me, entre(se, .25, .55), .14) : deHsl(m, .2, .09), '--cor-suave': deHsl(m, .7, .945), '--fundo': fundo, '--papel': '#ffffff',
        '--tinta': deHsl(mf, .16, .1), '--tinta-suave': deHsl(mf, .08, .37), '--sobre-cor': deHsl(m, .5, .09) });
    } else {
      let L = entre(l, .26, .42), cor = deHsl(m, entre(s, .32, .64), L);
      while (contraste(cor, '#ffffff') < 4.6 && L > .2) { L -= .02; cor = deHsl(m, entre(s, .32, .64), L); }
      Object.assign(v, { '--cor': cor, '--cor-forte': deHsl(me, entre(se, .25, .55), .15), '--cor-suave': deHsl(m, entre(s * .6, .2, .45), .94), '--fundo': fundo, '--papel': '#ffffff',
        '--tinta': deHsl(mf, .18, .1), '--tinta-suave': deHsl(mf, .09, .37), '--sobre-cor': '#ffffff' });
    }
  } else {
    const cor = deHsl(m, entre(s, .4, .88), entre(l, .5, .66)), sb = sf == null ? .14 : entre(sf, .12, .36);
    Object.assign(v, { '--cor': cor, '--cor-forte': deHsl(mf, entre(sb * 1.6, .2, .4), .12), '--cor-suave': deHsl(mf, entre(sb * 1.3, .16, .34), .135), '--fundo': deHsl(mf, sb, .065), '--papel': deHsl(mf, sb * .9, .105),
      '--tinta': deHsl(mf, .14, .95), '--tinta-suave': deHsl(mf, .08, .68), '--sobre-cor': contraste(cor, '#ffffff') >= 4.5 ? '#ffffff' : deHsl(m, .3, .08) });
  }
  return { tema, base: escolhida, css: ':root{ ' + Object.entries(v).map(([k, x]) => `${k}:${x}`).join('; ') + ' }' };
}

// ------------------------------------------------------------------ plano B: sem navegador, lê só o HTML
async function capturaSimples(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9' }, signal: AbortSignal.timeout(15000), redirect: 'follow' });
  const html = await r.text(), base = r.url;
  const abs = u => { try { return new URL(u, base).href; } catch { return ''; } };
  const sem = t => t.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
  const corpo = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ');
  const blocos = [], vt = new Set();
  for (const m of corpo.matchAll(/<(h[1-4]|p|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi)) { const t = sem(m[2]); if (t.length < 3 || t.length > 1000 || vt.has(t)) continue; vt.add(t); blocos.push({ tag: m[1].toLowerCase() === 'blockquote' ? 'depoimento' : m[1].toLowerCase(), t, y: blocos.length * 100, zona: 'corpo' }); }
  const imgs = []; const vu = new Set();
  for (const m of corpo.matchAll(/<img\b[^>]*>/gi)) { const src = (m[0].match(/\b(?:data-src|data-lazy-src|src)=["']([^"']+)["']/i) || [])[1], alt = (m[0].match(/\balt=["']([^"']*)["']/i) || [])[1] || ''; const u = abs(src || '');
    if (!u || !/^https?:/.test(u) || vu.has(u) || /\.(svg|gif)(\?|$)/i.test(u)) continue; vu.add(u); imgs.push({ src: u, maior: '', w: 0, h: 0, rw: 600, rh: 400, alt: sem(alt).slice(0, 110), y: imgs.length * 300, logo: /logo/i.test(m[0]), svg: false, arquivo: '', zona: imgs.length < 2 ? 'abertura' : 'corpo', contexto: '', legenda: '', fundo: false }); }
  const links = [...corpo.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m => ({ h: abs(m[1]) || m[1], t: sem(m[2]).slice(0, 60) }));
  const texto = sem(corpo), unico = a => [...new Set(a.filter(Boolean))];
  const so = (re, n = 2) => unico(links.filter(l => re.test(l.h)).map(l => l.h)).slice(0, n);
  const meta = n => (html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${n}["'][^>]+content=["']([^"']*)["']`, 'i')) || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${n}["']`, 'i')) || [])[1] || '';
  return { url: base, titulo: sem((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || ''), descricao: sem(meta('description') || meta('og:description')), nome_do_site: sem(meta('og:site_name')), logo_alt: '', idioma: '',
    blocos: blocos.slice(0, 300), sombras: [], imgs, cores: { fundo: '#ffffff', fundos: [], texto: '#222222', destaques: [], escuro: false }, fontes: { titulos: '', texto: '', quantas: 0 },
    contatos: { whatsapp: so(/wa\.me\/|api\.whatsapp|whatsapp\.com\/send/i), telefone_links: so(/^tel:/i, 3), telefones: unico(texto.match(/\(?\b\d{2}\)?[\s.-]?9?\s?\d{4}[\s.-]?\d{4}\b/g) || []).slice(0, 4),
      email: unico(texto.match(/[\w.+-]+@[\w-]+\.[\w.-]*[a-z]/gi) || []).slice(0, 3), instagram: so(/instagram\.com\/[\w.]+/i, 1), facebook: so(/facebook\.com\/[^/?]+/i, 1), youtube: so(/youtube\.com\/(@|c\/|channel)/i, 1),
      linkedin: so(/linkedin\.com\/(company|in)\//i, 1), tiktok: so(/tiktok\.com\/@/i, 1), agendar: [], mapa_link: so(/google\.[a-z.]+\/maps|goo\.gl\/maps/i, 1), mapa_iframe: [], videos: [], endereco: [], horario: [], registro: [], avaliacao: [] },
    botoes: [], menu: [], medidas: { viewport: /<meta[^>]+name=["']viewport/i.test(html), https: base.startsWith('https'), palavras: texto.split(/\s+/).length, h1: (corpo.match(/<h1\b/gi) || []).length, imagens: imgs.length,
      quebradas: 0, semAlt: 0, naDobra: 1, pequenos: 0, ano: (texto.match(/(?:©|copyright)[^.]{0,60}?(20\d\d)/i) || [])[1] || '', tabelas: 0, formulario: 0, altura: 0, estoura: false, videoDeFundo: 0, spam: 0, plataforma: /wix/i.test(html) ? 'Wix' : /wp-content/i.test(html) ? 'WordPress' : '' } };
}

// ------------------------------------------------------------------ a captura
const nav = await abrirNavegador();
let dados, tempoAbrir = 0, celular = null, extras = [];
const comNavegador = !!nav;
let pasta, cap, host, aba, fotosBrutas = [];
const preparaPasta = urlFinal => {
  const h = new URL(urlFinal).hostname.replace(/^www\./, '');
  // site em hospedagem grátis (conta.wixsite.com/nome): o nome do site entra na pasta, senão dois clientes da mesma conta caem juntos
  const caminho = /wixsite\.com|wixstudio\.com|canva\.site|godaddysites\.com|webnode|blogspot|wordpress\.com|weebly|carrd\.co|squarespace\.com|netlify\.app|vercel\.app|github\.io/i.test(h) ? new URL(urlFinal).pathname.split('/').filter(Boolean)[0] || '' : '';
  pasta = resolve(opcao('--saida') || join('sites-melhorados', slug(h + (caminho ? '-' + caminho : ''))));
  cap = join(pasta, 'captura');
  for (const d of [cap, join(pasta, 'img')]) rmSync(d, { recursive: true, force: true });
  for (const d of [pasta, cap, join(pasta, 'img'), join(pasta, 'kit')]) mkdirSync(d, { recursive: true });
  // rodada nova no mesmo site: o que era da rodada anterior sai do caminho (o conteúdo antigo fica guardado em captura/)
  for (const a of ['site.json', 'index.html']) if (existsSync(join(pasta, a))) { try { copyFileSync(join(pasta, a), join(cap, 'anterior-' + a)); } catch { /* */ } }
  for (const a of ['site.json', 'index.html', 'antes-e-depois.html', 'site-novo.zip']) rmSync(join(pasta, a), { force: true });
  const kit = join(AQUI, '..', 'kit');
  if (existsSync(kit)) for (const a of readdirSync(kit)) copyFileSync(join(kit, a), join(pasta, 'kit', a));
  return h;
};
try {
  if (nav) {
    aba = await nav.aba({ largura: 1440, altura: 900 });
    const t = Date.now();
    // tenta o endereço como veio; se não abrir, com www e depois sem o cadeado (http)
    const u = new URL(endereco), comWww = u.hostname.startsWith('www.') ? null : endereco.replace('://', '://www.');
    const tentativas = [endereco, comWww, endereco.replace(/^https:/i, 'http:'), comWww && comWww.replace(/^https:/i, 'http:')].filter((x, i, a) => x && a.indexOf(x) === i);
    let erro = null;
    for (const alvo of tentativas) { try { await aba.ir(alvo, { limite: 15000, calma: 4000 }); erro = null; endereco = alvo; break; } catch (e) { erro = e; } }
    if (erro) throw erro;
    tempoAbrir = (Date.now() - t) / 1000;
    await aba.avaliar(ACEITAR).catch(() => 0); await dormir(250);
    await aba.avaliar(ROLAR, 14000).catch(() => 0); await aba.redeCalma(1500);
    const urlFinal = await aba.avaliar(() => location.href);
    host = preparaPasta(urlFinal);
    writeFileSync(join(cap, 'antes-desktop.jpg'), await aba.foto({ qualidade: 80 }));
    writeFileSync(join(cap, 'antes-inteira.jpg'), await aba.foto({ qualidade: 70, inteira: true, escalaFoto: 0.5 }));
    await aba.avaliar(ABRIR).catch(() => 0); await dormir(350);      // só depois dos retratos: abre as sanfonas para ler as respostas
    dados = await aba.avaliar(LER);
    if (/just a moment|attention required|access denied|verifying you are human|verifique que você é humano|are you a robot/i.test(dados.titulo + ' ' + dados.blocos.slice(0, 4).map(b => b.t).join(' ')) && dados.medidas.palavras < 120) throw new Error('BARRADO');
  } else {
    dados = await capturaSimples(endereco);
    host = preparaPasta(dados.url);
  }
} catch (e) {
  if (nav) await nav.fechar();
  const m = String(e.message);
  const motivo = /NAME_NOT_RESOLVED/.test(m) ? 'esse endereço não existe na internet (o domínio não responde). Confira se o link está escrito certo.'
    : /BARRADO/.test(m) ? 'o site barra leitura automática (pede para provar que é uma pessoa). Tente outro site.'
    : /CONNECTION_REFUSED|CONNECTION_RESET|CONNECTION_CLOSED|EMPTY_RESPONSE/.test(m) ? 'o servidor do site recusou a conexão. O site pode estar fora do ar.'
    : /TIMED_OUT|sem resposta/.test(m) ? 'o site não respondeu a tempo. Pode estar fora do ar ou muito lento.'
    : /INTERNET_DISCONNECTED|NETWORK_CHANGED/.test(m) ? 'este computador está sem internet.'
    : 'o site não abriu (' + m.replace(/^não consegui abrir \S+ /, '').slice(0, 120) + ').';
  console.error(`NÃO DEU PARA LER O SITE ${ORIGINAL}: ${motivo}`); process.exit(1);
}
const origem = new URL(dados.url);
const mesmoSite = u => { try { return new URL(u).hostname.replace(/^www\./, '') === host; } catch { return false; } };

// em paralelo: o retrato no celular, as páginas vizinhas (sobre, serviços, contato...) e as fotos
const tarefaCelular = !nav ? null : (async () => {
  const a = await nav.aba({ largura: 390, altura: 844, escala: 2, celular: true });
  try {
    // apresenta-se como um iPhone: há plataformas (Wix) que só entregam o desenho de celular para quem se identifica como celular
    await a.cmd('Network.setUserAgentOverride', { userAgent: UA_CEL, acceptLanguage: 'pt-BR,pt;q=0.9', platform: 'iPhone' }).catch(() => {});
    await a.cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {});
    await a.ir(dados.url, { limite: 9000, calma: 2500 }); await a.avaliar(ACEITAR).catch(() => 0); await dormir(300);
    writeFileSync(join(cap, 'antes-celular.jpg'), await a.foto({ qualidade: 72 }));
    return await a.avaliar(() => ({ estoura: document.documentElement.scrollWidth > innerWidth + 6,
      pequenos: [...document.querySelectorAll('p,li')].slice(0, 300).filter(e => { const f = parseFloat(getComputedStyle(e).fontSize); return f && f < 13 && (e.innerText || '').length > 40; }).length }));
  } finally { a.fechar(); }
})().catch(() => null);

const GRUPOS = [/sobre|quem somos|a cl[ií]nica|a empresa|o escrit[óo]rio|hist[óo]ria|institucional|conhe[çc]a|equipe|about/i,
  /servi[çc]os|tratamentos|especialidades|procedimentos|produtos|card[áa]pio|\bmenu\b|modalidades|atua[çc][ãa]o|solu[çc][õo]es|[áa]reas|services/i,
  /acomoda|quartos|su[ií]tes|studios|apartamentos|consult[óo]rios|espa[çc]o|estrutura|portf[óo]lio|projetos|galeria|fotos/i,
  /como funciona|planos|pre[çc]os|valores|pacotes/i, /d[úu]vidas|faq|perguntas/i, /contato|localiza[çc][ãa]o|onde estamos|fale conosco|contact/i];
const PESSOAS = GRUPOS[0];
const vizinhas = [];
if (nav && !SO_ESTA) {
  const serve = m => mesmoSite(m.h) && !/\.(pdf|jpg|png|zip)(\?|$)/i.test(m.h) && !/blog|receita|not[ií]cia|artigo|post|login|carrinho|cart|checkout|minha-conta/i.test(m.h + ' ' + m.t)
    && new URL(m.h).pathname.replace(/\/$/, '') !== origem.pathname.replace(/\/$/, '') && !vizinhas.some(v => v.h.split('#')[0] === m.h.split('#')[0]);
  for (const re of GRUPOS) { const l = dados.menu.find(m => re.test(m.t) && serve(m)); if (l && vizinhas.length < 5) vizinhas.push(l); }
  for (const l of dados.menu.filter(m => m.sub && serve(m))) if (vizinhas.length < 6) vizinhas.push(l);      // páginas filhas do menu: cada serviço, cada especialidade
}
// página montada por programa (Wix, React...) demora a mostrar o miolo: espera o texto parar de crescer
const ASSENTAR = async teto => { const t0 = Date.now(); let antes = -1, parado = 0; while (Date.now() - t0 < teto) { const n = document.body.innerText.length; if (n > 700 && n === antes) { if (++parado >= 2) break; } else parado = 0; antes = n; await new Promise(r => setTimeout(r, 300)); } };
const lidasVizinhas = [];
const tarefaVizinhas = prazo(Promise.all(vizinhas.map(async v => {
  const a = await nav.aba({ largura: 1280, altura: 900 });
  try { await a.ir(v.h.split('#')[0], { limite: 7000, calma: 1500 }); await a.avaliar(ASSENTAR, 3500).catch(() => 0); await a.avaliar(ROLAR, 6000).catch(() => 0); await a.avaliar(ABRIR).catch(() => 0); const d = await a.avaliar(LER); lidasVizinhas.push({ nome: v.t, dePessoas: PESSOAS.test(v.t), ...d }); }
  catch { /* página vizinha que não abriu não atrapalha */ } finally { a.fechar(); }
})), 12000, null).catch(() => null).then(() => lidasVizinhas.slice());

// fotos: escolhe as que valem, baixa em paralelo e padroniza (JPEG de até 1800 px; recorte sem fundo vira WebP)
const pontos = i => (i.w && i.h ? i.w * i.h : i.rw * i.rh * 1.2) * ({ abertura: 1.6, corpo: 1, og: .7, rodape: .35, topo: .3 }[i.zona] || 1) * (i.legenda ? 4 : 1) * (i.dePessoas ? 2.5 : i.pagina ? .9 : 1)
  * (/foto|retrato|perfil|equipe|dra?[-_.]|doutor|team|about|sobre/i.test(i.arquivo || '') ? 2 : 1);
const proporcaoBoa = i => { const w = i.w || i.rw, h = i.h || i.rh; return !w || !h || (w / h < 5 && w / h > .2); };
// variedade: fotos de mesma proporção na mesma seção são uma série (carrossel); entram no máximo porGrupo de cada série
const variadas = (lista, porGrupo, total) => { const conta = {}, fica = []; for (const i of lista) { const g = `${Math.round((i.w || i.rw || 1) / (i.h || i.rh || 1) * 5)}|${i.legenda ? 'L' : i.contexto || Math.round(i.y / 400)}|${i.pagina || ''}`; conta[g] = (conta[g] || 0) + 1; if (conta[g] <= (i.legenda ? 8 : porGrupo)) fica.push(i); if (fica.length >= total) break; } return fica; };
async function uma(im, referencia) {
  const tentativas = [...new Set([im.maior, maior(im.src), im.src].filter(Boolean))];
  for (const u of tentativas) { try { const r = await baixar(u, referencia); return { ...im, ...r, veio: u }; } catch { /* tenta o próximo */ } }
  if (aba) {   // o navegador já tem a imagem guardada: pega de lá
    try { const arvore = await aba.cmd('Page.getResourceTree'); const r = await aba.cmd('Page.getResourceContent', { frameId: arvore.frameTree.frame.id, url: im.src });
      const buf = Buffer.from(r.content, r.base64Encoded ? 'base64' : 'utf8'); if (buf.length > 700) return { ...im, buf, tipo: '', veio: im.src }; } catch { /* sem a imagem */ }
  }
  return null;
}
async function trazer(lista, referencia, limiteMs = 11000) {
  const chegaram = [];
  const tudo = emLotes(lista, 6, async im => { const r = await uma(im, referencia); if (r) chegaram.push(r); return r; });
  await prazo(tudo, limiteMs, null);
  return chegaram.slice();      // prazo estourado: fica o que já chegou
}
const candidatasLogo = dados.imgs.filter(i => i.logo).sort((a, b) => (a.zona === 'topo' ? 0 : 1) - (b.zona === 'topo' ? 0 : 1) || (b.rw * b.rh) - (a.rw * a.rh)).slice(0, 3);
const ordenadas = dados.imgs.filter(i => !i.logo && proporcaoBoa(i)).sort((a, b) => pontos(b) - pontos(a));
const candidatas = variadas([...ordenadas.filter(i => i.legenda).slice(0, 8), ...ordenadas.filter(i => !i.legenda)], 4, vizinhas.length ? 11 : 14);
const tarefaFotos = trazer([...candidatasLogo, ...candidatas], dados.url, 11000);

const [resCel, resViz, baixadas] = await Promise.all([tarefaCelular, tarefaVizinhas, tarefaFotos]);
celular = resCel; extras = (resViz || []).filter(Boolean);
fotosBrutas = baixadas || [];
// fotos das páginas vizinhas: as de gente (sobre, equipe) têm lugar garantido
const jaTem = new Set(dados.imgs.map(i => i.src));
let dasVizinhas = extras.flatMap(e => e.imgs.filter(i => !i.logo && !jaTem.has(i.src) && proporcaoBoa(i) && i.zona !== 'og').map(i => ({ ...i, pagina: e.nome, dePessoas: e.dePessoas, contexto: i.contexto || e.nome })))
  .filter((i, n, a) => a.findIndex(x => x.src === i.src) === n).sort((a, b) => pontos(b) - pontos(a));
dasVizinhas = variadas(dasVizinhas, 3, 7);
if (dasVizinhas.length) fotosBrutas.push(...await trazer(dasVizinhas, dados.url, 7000));

// padroniza e grava
const fotos = []; let logo = null;
if (nav && fotosBrutas.length) {
  const oficina = await nav.aba({ largura: 1560, altura: 900 });
  await oficina.avaliar(CONVERSOR);
  const prontas = await emLotes(fotosBrutas, 3, async f => {
    if (f.logo && (f.svg || /svg/.test(f.tipo) || f.buf.subarray(0, 300).toString('utf8').includes('<svg'))) return { ...f, svgBruto: true };
    const r = await oficina.cmd('Runtime.evaluate', { expression: `__conv("${f.buf.toString('base64')}", ${f.logo ? 900 : 1800}, "${f.logo ? 'png' : 'webp'}")`, awaitPromise: true, returnByValue: true }, 20000);
    if (r.exceptionDetails || !r.result?.value) return null;
    return { ...f, ...r.result.value };
  });
  const area = f => (f.w || f.rw || 0) * (f.h || f.rh || 0);
  // logo: sem fundo vem antes; depois, o maior. Logo "em branco" (claro achatado sobre branco) não serve.
  const logos = prontas.filter(f => f && f.logo && (f.svgBruto ? f.rw >= 48 : f.w >= 60 && f.h >= 16 && !(!f.alfa && f.luz > 242 && f.contraste < 40)))
    .sort((a, b) => ((b.alfa || b.svgBruto ? 1e9 : 0) + area(b)) - ((a.alfa || a.svgBruto ? 1e9 : 0) + area(a)));
  if (logos[0]) { const f = logos[0];
    if (f.svgBruto) { writeFileSync(join(pasta, 'img', 'logo.svg'), f.buf); logo = { arquivo: 'img/logo.svg', w: f.rw, h: f.rh, alt: f.alt, clara: null, transparente: true, dataUrl: 'data:image/svg+xml;base64,' + f.buf.toString('base64') }; }
    else { const ext = f.tipo === 'image/png' ? 'png' : 'jpg'; writeFileSync(join(pasta, 'img', 'logo.' + ext), Buffer.from(f.b64, 'base64'));
      logo = { arquivo: 'img/logo.' + ext, w: f.w, h: f.h, alt: f.alt, clara: f.alfa && f.luz > 205, escura: f.alfa && f.luz < 70, transparente: f.alfa, dataUrl: `data:${f.tipo};base64,${f.b64}` }; } }
  const assinaturas = [];
  for (const f of prontas.filter(f => f && !f.logo).sort((a, b) => pontos(b) - pontos(a))) {
    if (f.w < 300 || f.h < 200 || assinaturas.some(a => diferenca(a, f.assinatura) <= 4)) continue;      // mesma foto em outro tamanho não entra duas vezes
    assinaturas.push(f.assinatura); fotos.push(f);
  }
  const deGente = fotos.filter(f => f.dePessoas).slice(0, 3), resto = fotos.filter(f => !deGente.includes(f));
  const escolhidas = [...variadas(resto, 4, 12 - deGente.length), ...deGente].sort((a, b) => (a.pagina ? 1 : 0) - (b.pagina ? 1 : 0) || a.y - b.y);
  fotos.splice(0, fotos.length, ...escolhidas);
  fotos.forEach((f, i) => { f.arquivo = `img/foto-${String(i + 1).padStart(2, '0')}.${f.alfa ? 'webp' : 'jpg'}`; writeFileSync(join(pasta, f.arquivo), Buffer.from(f.b64, 'base64'));
    f.formato = f.h > f.w * 1.12 ? 'em pé' : f.w > f.h * 1.7 ? 'panorâmica' : f.w > f.h * 1.12 ? 'deitada' : 'quadrada'; });

  // recorte da pessoa (só no Mac, com o recurso do próprio sistema): a foto ganha uma versão sem fundo, para a abertura com a pessoa "saltando" da forma
  const recortador = join(AQUI, 'recortar.swift');
  if (process.platform === 'darwin' && existsSync(recortador) && !args.includes('--sem-recorte')) {
    const alvos = fotos.filter(f => !f.alfa && f.w >= 500 && f.h >= 500 && f.w / f.h < 1.9).slice(0, 10);
    if (alvos.length) {
      try {
        const r = spawnSync('swift', ['-O', recortador, ...alvos.flatMap(f => [join(pasta, f.arquivo), join(pasta, f.arquivo.replace(/\.jpg$/, '-recorte.png'))])], { encoding: 'utf8', timeout: 60000 });
        for (const l of String(r.stdout || '').split('\n')) { const m = l.match(/^OK (.+) cobertura=([\d.]+) topo=([\d.]+) laterais=([\d.]+)/); if (!m) continue;
          const f = alvos.find(x => join(pasta, x.arquivo.replace(/\.jpg$/, '-recorte.png')) === m[1]); if (!f) continue;
          const cobertura = +m[2], topo = +m[3], laterais = +m[4];
          // vale como recorte de pessoa: ocupa uma parte razoável da foto, não encosta no topo (cabeça inteira) nem enche as laterais
          if (cobertura > .12 && cobertura < .97) {
            // o recorte sai em PNG pesado: vira WebP leve (fundo transparente mantido)
            let nomeFinal = f.arquivo.replace(/\.jpg$/, '-recorte.png');
            try { const c = await oficina.cmd('Runtime.evaluate', { expression: `__conv("${readFileSync(m[1]).toString('base64')}", 1500, "webp")`, awaitPromise: true, returnByValue: true }, 20000);
              if (c.result?.value?.b64 && c.result.value.tipo === 'image/webp') { nomeFinal = f.arquivo.replace(/\.jpg$/, '-recorte.webp'); writeFileSync(join(pasta, nomeFinal), Buffer.from(c.result.value.b64, 'base64')); rmSync(m[1], { force: true }); } } catch { /* fica em PNG */ }
            f.recorte = nomeFinal; f.recorteBom = laterais < .5 && topo < .35;
          } else rmSync(m[1], { force: true });
        }
      } catch { /* sem recorte: a foto entra como está */ }
    }
  }

  // folha de contato: o antes e todas as fotos numa imagem só, para escolher com os olhos
  const b64 = arq => existsSync(arq) ? 'data:image/jpeg;base64,' + readFileSync(arq).toString('base64') : '';
  const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pal0 = paleta(dados.cores);
  const amostras = [dados.cores.fundo, dados.cores.texto, ...dados.cores.destaques.slice(0, 3)].map(c => `<i style="background:${c}"></i>`).join('');
  const folha = `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}body{width:1560px;background:#101214;color:#e9edf0;font:500 15px/1.3 -apple-system,Helvetica,Arial,sans-serif;padding:18px}
    h2{font-size:14px;letter-spacing:.14em;color:#8fa3b3;margin:0 0 8px;font-weight:700}
    .antes{display:flex;gap:16px;align-items:flex-start;margin-bottom:18px}.antes img{display:block;border:1px solid #333;border-radius:6px}
    .dados{flex:1;font-size:14.5px;color:#c9d3da;display:grid;gap:7px}.dados b{color:#fff}
    .cores{display:flex;gap:6px;margin-top:4px}.cores i{width:42px;height:28px;border-radius:5px;border:1px solid #555}
    .grade{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}
    figure{background:#1b1f23;border:1px solid #2c3238;border-radius:7px;overflow:hidden}
    figure div{height:186px;display:grid;place-items:center;background:repeating-conic-gradient(#2a2e33 0 25%,#22262a 0 50%) 0 0/18px 18px}
    figure img{max-width:100%;max-height:186px;display:block}
    figcaption{padding:6px 8px 8px;font-size:12.5px;color:#aeb9c2}figcaption b{display:block;color:#fff;font-size:15.5px}figcaption em{font-style:normal;color:#7fd6a4}
  </style>
  <h2>SITE ATUAL · ${esc(host)}</h2>
  <div class="antes"><img src="${b64(join(cap, 'antes-desktop.jpg'))}" width="720"><img src="${b64(join(cap, 'antes-celular.jpg'))}" height="450">
    <div class="dados"><div><b>${esc(dados.titulo).slice(0, 90)}</b></div><div>Plataforma: ${esc(dados.medidas.plataforma || 'não identificada')}</div>
      <div>Fontes: ${esc(dados.fontes.titulos)} / ${esc(dados.fontes.texto)}</div><div>Cores (fundo, texto, destaques):<div class="cores">${amostras}</div></div>
      ${pal0.css ? `<div>Paleta sugerida: tema ${pal0.tema}</div>` : ''}${logo ? `<div>Logo (${logo.arquivo.replace('img/', '')}):<br><img src="${logo.dataUrl}" style="max-width:260px;max-height:110px;background:repeating-conic-gradient(#666 0 25%,#999 0 50%) 0 0/14px 14px;padding:6px;border-radius:5px"></div>` : '<div>Sem logo em imagem</div>'}</div></div>
  <h2>FOTOS BAIXADAS (pasta img/)</h2>
  <div class="grade">${fotos.map(f => `<figure><div><img src="data:${f.tipo};base64,${f.b64}"></div><figcaption><b>${f.arquivo.replace('img/', '')}</b>${f.w}×${f.h} · ${f.formato}${f.alfa ? ' · sem fundo' : ''}${f.recorte ? ' · tem recorte' : ''}${f.legenda ? `<br><em>${esc(f.legenda.slice(0, 34))}</em>` : f.pagina ? `<br><em>pág. ${esc(f.pagina.slice(0, 28))}</em>` : ''}</figcaption></figure>`).join('')}</div>`;
  try {
    await oficina.cmd('Page.setDocumentContent', { frameId: (await oficina.cmd('Page.getFrameTree')).frameTree.frame.id, html: folha });
    await oficina.avaliar(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))));
    writeFileSync(join(cap, 'folha.jpg'), await oficina.foto({ qualidade: 76, inteira: true, tetoAltura: 2400 }));
  } catch (e) { console.error('(a folha de fotos não saiu: ' + e.message + ')'); }
}
if (nav) await nav.fechar();

// ------------------------------------------------------------------ o resumo que o Claude lê
const m = dados.medidas, ct = dados.contatos, anoAtual = new Date().getFullYear();
// junta o que as páginas vizinhas trouxeram de contato
for (const e of extras) for (const [k, v] of Object.entries(e.contatos || {})) if (Array.isArray(v) && Array.isArray(ct[k]) && !ct[k].length && v.length) ct[k] = v;
// o mesmo link escrito de dois jeitos (com &amp; e com &) conta uma vez só
for (const k of Object.keys(ct)) if (Array.isArray(ct[k])) ct[k] = [...new Set(ct[k].map(v => (typeof v === 'string' ? v.replace(/&amp;/g, '&').trim() : v)))];
// mapa: sem iframe no site, monta um a partir das coordenadas do link ou do endereço que o próprio site mostra
let mapaMontado = false;
if (!ct.mapa_iframe.length) {
  const coord = (ct.mapa_link[0] || '').match(/@(-?\d{1,2}\.\d{3,}),(-?\d{1,3}\.\d{3,})/);
  if (coord) { ct.mapa_iframe = [`https://www.google.com/maps?q=${coord[1]},${coord[2]}&z=16&output=embed`]; mapaMontado = true; }
  else if (ct.endereco.length) { ct.mapa_iframe = ['https://www.google.com/maps?q=' + encodeURIComponent(ct.endereco[0]) + '&output=embed']; mapaMontado = true; }
}
const tituloGenerico = /^(home|in[ií]cio|p[áa]gina inicial|bem[- ]vindo)\b/i.test(dados.titulo) || dados.titulo.replace(/[\s|·-]/g, '').toLowerCase() === host.replace(/\W/g, '') || dados.titulo.length < 6;
const problemas = [];
if (m.spam >= 3) problemas.push('O site foi invadido: há textos de cassino e apostas publicados nele (spam). É o problema mais grave e o dono provavelmente não sabe.');
if (!m.viewport) problemas.push('Não foi preparado para celular (falta a configuração de tela pequena).');
if (celular?.estoura || m.estoura) problemas.push('No celular a página passa da largura da tela: precisa arrastar para o lado.');
if ((celular?.pequenos || 0) + m.pequenos >= 6) problemas.push('Letra pequena demais em vários trechos.');
if (!m.naDobra) problemas.push('A primeira tela não tem botão de contato.');
const linksTodos = [...dados.botoes, ...dados.menu].map(b => (b.h || '') + ' ' + (b.t || ''));
if (!ct.whatsapp.length && !linksTodos.some(l => /whats|wa\.me|\bzap\b/i.test(l))) problemas.push('Não tem botão de WhatsApp.');
if (/(este site foi criado no wix|this site was designed with the wix|criado no wix|built with wix)/i.test(JSON.stringify(dados.blocos || []))) problemas.push('Faixa de propaganda do Wix no topo ("Este site foi criado no Wix").');
// botões de contato e agendamento que não abrem (encurtador que saiu do ar, página apagada)
{ const alvos = [...new Set(dados.botoes.map(b => b.h).filter(h => /^https?:/i.test(h || '') && !mesmoSite(h) && !/instagram|facebook|youtube|tiktok|linkedin|google\.[a-z.]+\/maps|wa\.me|api\.whatsapp|hotmart|wix\.com|wixsite\.com\/(?!.*\/)/i.test(h)))].slice(0, 5);
  const mortos = (await Promise.all(alvos.map(async h => { try { const r = await fetch(h, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(5000) }); return r.status >= 400 ? h : null; } catch { return h; } }))).filter(Boolean);
  const porDominio = {};
  for (const h of mortos) { const d = new URL(h).hostname.replace(/^www\./, ''); (porDominio[d] ||= []).push(...dados.botoes.filter(b => b.h === h).map(b => b.t).filter(Boolean));
    for (const k of Object.keys(ct)) if (Array.isArray(ct[k])) ct[k] = ct[k].filter(v => v !== h); }
  for (const [d, nomes] of Object.entries(porDominio)) { const n = [...new Set(nomes)].sort((a, b) => b.length - a.length).slice(0, 2).map(x => `"${x}"`);
    problemas.unshift(`${n.length > 1 ? `Os botões ${n.join(' e ')} levam` : `O botão ${n[0] || ''} leva`} a um link que não abre (${d}): quem clica não chega ao contato.`); } }
// link de compra de produto (curso, e-book) não é agendamento: vai para a lista de produtos
ct.produto = ct.agendar.filter(h => /hotmart|kiwify|eduzz|monetizze|pay\.|checkout|sympla/i.test(h)); ct.agendar = ct.agendar.filter(h => !ct.produto.includes(h));
if (m.h1 === 0) problemas.push('Não tem título principal.'); else if (m.h1 > 1) problemas.push(`Tem ${m.h1} títulos principais disputando atenção.`);
if (tituloGenerico) problemas.push(`O título que aparece no Google é genérico: "${dados.titulo}".`);
if (m.quebradas) problemas.push(`${m.quebradas} ${m.quebradas === 1 ? 'imagem quebrada' : 'imagens quebradas'}.`);
if (m.ano && +m.ano < anoAtual - 1) problemas.push(`O rodapé parou em ${m.ano}.`);
if (dados.fontes.quantas >= 5) problemas.push(`Mistura ${dados.fontes.quantas} fontes diferentes.`);
if (!dados.descricao) problemas.push('Não tem descrição para aparecer no Google.');
if (!m.https) problemas.push('Abre sem o cadeado de segurança (http).');
if (tempoAbrir > 5) problemas.push(`Demorou ${tempoAbrir.toFixed(1).replace('.', ',')} s para abrir.`);
if (m.palavras < 120) problemas.push('Quase não tem texto: não explica o que o negócio faz.');
if (m.imagens && m.semAlt / m.imagens > .6) problemas.push('A maioria das imagens está sem descrição.');
if (m.tabelas) problemas.push('Montado com tabelas, técnica antiga.');

const SPAM = /\b(casino|kasyn|cassino|slots?|bets?\b|betting|scommesse|roulette|jackpot|roobet|bullibet|viagra|porn)/i;
const marca = { h1: '# ', h2: '## ', h3: '### ', h4: '### ', h5: '### ', h6: '### ', li: '- ', depoimento: '> ', botao: '[botão] ', p: '' };
const emTexto = (blocos, teto) => { let saida = '', usado = 0; for (const b of blocos) { if (b.zona === 'menu' || (m.spam >= 3 && SPAM.test(b.t))) continue; const l = (marca[b.tag] ?? '') + (b.zona === 'instagram' ? '(do Instagram) ' : '') + b.t;
  if (usado + l.length > teto) { saida += '\n(…texto cortado aqui para caber. O resto está em captura/dados.json)'; break; } saida += '\n' + (b.tag.startsWith('h') ? '\n' : '') + l; usado += l.length + 1; } return saida.trim(); };
const jaLido = new Set(dados.blocos.map(b => b.t));
const linha = (rotulo, v) => (v && v.length ? `- ${rotulo}: ${Array.isArray(v) ? v.join(' · ') : v}` : '');
const pal = paleta(dados.cores);
const rel = relative(process.cwd(), pasta) || '.';
const nomeProvavel = [dados.logo_alt, dados.nome_do_site, dados.titulo.replace(/^(home|in[ií]cio)\s*[-|·:]\s*/i, '').split(/\s[|·–-]\s/)[0]].filter(x => x && x.length > 2).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
const notaFoto = f => [f.recorte ? `tem recorte sem fundo (${f.recorte})${f.recorteBom ? '' : ', mas a pessoa encosta nas bordas da foto: na abertura use "moldura": "janela"'}` : '', f.w < 700 ? 'PEQUENA: só em cartão, nunca na abertura' : '',
  /banner|arte|post|story|flyer|selo|promo|cartaz|capa|campanha/i.test((f.src || '').split('?')[0].split('/').pop() + ' ' + f.alt) || f.w / f.h > 2.6 ? 'pode ser arte com texto: confira na folha' : '',
  f.dePessoas ? `veio da página ${f.pagina}: provável foto real da pessoa ou da equipe` : ''].filter(Boolean).join(' · ');
const comMiolo = e => (e.blocos || []).filter(b => b.zona === 'corpo').length >= 3;
const resumo = `# CAPTURA · ${host}
Pasta do site novo: ${rel}  (escreva o conteúdo em ${rel}/site.json)
Página lida: ${dados.url}${extras.some(comMiolo) ? '  + páginas vizinhas: ' + extras.filter(comMiolo).map(e => e.nome).join(', ') : ''}
Título atual: "${dados.titulo}"${nomeProvavel.length ? ` · nome provável do negócio: ${nomeProvavel.map(x => '"' + x + '"').join(' ou ')} (confira no logo da folha)` : ''}
Descrição atual: ${dados.descricao ? '"' + dados.descricao.slice(0, 420) + '"' : '(não tem)'}
Plataforma: ${m.plataforma || 'não identificada'} · ${m.palavras} palavras · ${comNavegador ? 'lido em ' + seg().replace('.', ',') + ' s' : 'LIDO SEM NAVEGADOR (sem retratos, sem cores e sem medidas)'}${m.videoDeFundo ? ' · a abertura do site atual é um vídeo' : ''}

## Identidade visual do site atual
- Logo: ${logo ? `${logo.arquivo} (${logo.w}×${logo.h}${logo.clara ? ', CLARO: só aparece sobre fundo escuro' : logo.escura ? ', escuro: use sobre fundo claro' : logo.transparente === false ? ', TEM FUNDO PRÓPRIO: só use se o fundo dele for igual ao do topo; na dúvida deixe sem logo' : ''}${logo.w / logo.h < 1.8 ? ', quadrado ou em pé: o nome aparece escrito ao lado' : ''})` : 'não há logo em imagem: o nome aparece escrito'}
- Cores: fundo ${dados.cores.fundo} · texto ${dados.cores.texto} · destaques ${dados.cores.destaques.join(', ') || '(nenhuma cor clara de marca)'} · site ${dados.cores.escuro ? 'ESCURO' : 'claro'}
- Fontes: títulos "${dados.fontes.titulos}", texto "${dados.fontes.texto}"
${pal.css ? `- Paleta sugerida a partir de ${pal.base} (tema ${pal.tema}). Copie em "cores":\n  ${pal.css}` : '- Sem cor de marca clara no site: escolha a paleta pelo tipo de negócio e pelas fotos.'}

## Contatos e links (no site.json use os atalhos entre parênteses; eles puxam o endereço exato)
${[linha('WhatsApp (@whatsapp)', ct.whatsapp.slice(0, 1)), linha('Telefone (@telefone)', ct.telefones.slice(0, 3)), linha('E-mail (@email)', ct.email),
  linha('Instagram (@instagram)', ct.instagram), linha('Facebook (@facebook)', ct.facebook), linha('YouTube (@youtube)', ct.youtube), linha('LinkedIn (@linkedin)', ct.linkedin), linha('TikTok (@tiktok)', ct.tiktok),
  linha('Agendar ou reservar (@agendar)', ct.agendar.slice(0, 2)), linha('Produtos à venda: curso, e-book (@produto, @produto2...)', ct.produto.slice(0, 4)), linha('Endereço', ct.endereco), linha('Horário', ct.horario), linha('Registro profissional ou CNPJ', ct.registro),
  linha('Nota de avaliação que aparece no site', ct.avaliacao), linha(`Mapa (@mapa)${mapaMontado ? ', montado a partir do endereço do site' : ''}`, ct.mapa_iframe.length ? ['disponível'] : []),
  linha('Vídeo do site (@video)', ct.videos.length ? [ct.videos.length + (ct.videos.length === 1 ? ' vídeo' : ' vídeos')] : []),
  linha('Botões do site atual', dados.botoes.map(b => b.semLink ? `"${b.t}" (abre no próprio site atual: use @site)` : `"${b.t}"`)), linha('Menu atual', dados.menu.map(x => x.t).slice(0, 16))].filter(Boolean).join('\n') || '- Nenhum contato encontrado na página.'}
- Endereço do site atual (@site): ${dados.url}

## Fotos baixadas (veja todas em ${rel}/captura/folha.jpg antes de escolher)
${fotos.length ? fotos.map(f => `- ${f.arquivo} · ${f.w}×${f.h} · ${f.formato}${f.alfa ? ' · recorte sem fundo' : ''} · ${f.legenda ? `ilustra "${f.legenda}"` : f.pagina ? 'da página ' + f.pagina : f.zona === 'abertura' ? 'estava na abertura' : f.zona === 'og' ? 'imagem de compartilhamento' : f.fundo ? 'era fundo de seção' : 'no meio da página'}${!f.legenda && f.contexto ? ` (perto de "${f.contexto}")` : ''}${f.alt && !/\.(jpe?g|png|webp)|^_|^img|^dsc|^\d+$/i.test(f.alt) ? ` · descrição: "${f.alt}"` : ''}${notaFoto(f) ? ' · ' + notaFoto(f) : ''}`).join('\n') : '- Nenhuma foto aproveitável. Use a abertura sem foto.'}

## Problemas do site atual
${problemas.length ? problemas.map(p => '- ' + p).join('\n') : '- Nenhum problema técnico grave. O ganho é de clareza, hierarquia e acabamento.'}

## Textos do site atual, na ordem (só o que está aqui e na folha pode entrar no site novo)
${emTexto(dados.blocos, 9500)}${dados.sombras.length ? '\n\n(selos e widgets da página) ' + dados.sombras.slice(0, 4).join(' · ') : ''}
${extras.map(e => { const novos = e.blocos.filter(b => b.zona === 'corpo' && !jaLido.has(b.t)); novos.forEach(b => jaLido.add(b.t)); return novos.length ? `\n\n### Página vizinha: ${e.nome} (${e.url})\n${emTexto(novos, extras.length > 3 ? 2000 : 3000)}` : ''; }).join('')}
`;
const limpo = ({ buf, b64, dataUrl, assinatura, ...resto }) => resto;

// ------------------------------------------------------------------ raio-x: o que foi lido, numa página para mostrar enquanto o site novo é escrito
{
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tem = a => existsSync(join(cap, a));
  const cor = c => `<i style="background:${e(c)}" title="${e(c)}"></i>`;
  const novas = pal.css ? [...pal.css.matchAll(/--(?:cor|cor-forte|cor-suave|fundo|tinta):(#[0-9a-f]{6})/gi)].map(x => x[1]) : [];
  const achados = [['WhatsApp', ct.whatsapp.length], ['Telefone', ct.telefones.length + ct.telefone_links.length], ['E-mail', ct.email.length], ['Instagram', ct.instagram.length],
    ['Endereço', ct.endereco.length], ['Horário', ct.horario.length], ['Mapa', ct.mapa_iframe.length + ct.mapa_link.length], ['Vídeo', ct.videos.length], ['Registro', ct.registro.length]];
  writeFileSync(join(cap, 'raio-x.html'), `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Raio-x · ${e(host)}</title>
<style>
*{box-sizing:border-box;margin:0}body{background:#0d0f11;color:#e8ecef;font:400 16px/1.5 -apple-system,"Segoe UI",Inter,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
header{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:18px clamp(16px,3vw,40px);border-bottom:1px solid #22272c;position:sticky;top:0;background:rgba(13,15,17,.92);backdrop-filter:blur(12px);z-index:5}
header b{font-size:17px}header>span{color:#8b98a3;font-size:14px}
.estado{margin-left:auto;display:flex;align-items:center;gap:12px;font-size:14.5px;color:#c9d3da}
.estado i{width:10px;height:10px;border-radius:50%;background:#f5b547;animation:pulsa 1.4s infinite}
.estado.pronto i{background:#3fd68a;animation:none;box-shadow:0 0 12px #3fd68a}
.estado a{display:none;padding:10px 18px;border-radius:999px;font-weight:600;text-decoration:none;background:#3fd68a;color:#04160c}.estado.pronto a{display:inline-block}
@keyframes pulsa{0%{box-shadow:0 0 0 0 rgba(245,181,71,.6)}70%{box-shadow:0 0 0 12px rgba(245,181,71,0)}100%{box-shadow:0 0 0 0 rgba(245,181,71,0)}}
main{max-width:1500px;margin:0 auto;padding:clamp(18px,3vw,40px);display:grid;gap:36px}
h2{font-size:12.5px;letter-spacing:.2em;color:#8b98a3;font-weight:700;margin:0 0 14px}
.numeros{display:flex;gap:12px;flex-wrap:wrap}.numeros div{padding:14px 20px;border:1px solid #262c32;border-radius:12px;background:#14171a;min-width:150px}
.numeros b{display:block;font-size:28px;line-height:1.1;letter-spacing:-.02em}.numeros span{font-size:13px;color:#8b98a3}
.topo{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:28px;align-items:start}
.telas{position:relative;padding-bottom:26px}.telas .pc{width:100%;display:block;border-radius:12px;border:1px solid #2a3037;box-shadow:0 40px 90px -50px #000}
.telas .cel{position:absolute;right:-10px;bottom:0;width:21%;border-radius:16px;border:3px solid #0d0f11;outline:1px solid #2a3037;box-shadow:0 20px 50px -18px #000}
ul.p{list-style:none;display:grid;gap:9px;font-size:15.5px;color:#d3dbe1}ul.p li{padding-left:24px;position:relative}ul.p li::before{content:"×";position:absolute;left:0;color:#ff6b81;font-weight:700}
.cores{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cores i{width:40px;height:40px;border-radius:9px;border:1px solid #3a4148;display:block}.cores em{font-style:normal;color:#8b98a3;margin:0 6px}
.linha{font-size:14.5px;color:#aeb9c2;margin-top:10px}
.selos{display:flex;gap:8px;flex-wrap:wrap}.selos span{padding:7px 13px;border-radius:999px;border:1px solid #2a3037;font-size:13.5px;color:#6f7b85}.selos span.tem{color:#e8ecef;border-color:#3fd68a55;background:#3fd68a14}
.fotos{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.fotos figure{border:1px solid #262c32;border-radius:10px;overflow:hidden;background:#14171a}.fotos img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.fotos figcaption{padding:8px 11px;font-size:12.5px;color:#8b98a3}
@media (max-width:900px){.topo{grid-template-columns:1fr}}
</style></head><body>
<header><b>${e(host)}</b><span>raio-x do site atual</span>
  <div class="estado" id="estado"><i></i><span id="estado-txt">Escrevendo o site novo…</span><a href="../antes-e-depois.html">Ver o antes e depois</a></div></header>
<main>
<div class="numeros"><div><b>${seg().replace('.', ',')} s</b><span>para ler o site</span></div><div><b>${m.palavras.toLocaleString('pt-BR')}</b><span>palavras lidas</span></div>
  ${extras.length ? `<div><b>${extras.length + 1}</b><span>páginas lidas</span></div>` : ''}<div><b>${fotos.length}</b><span>${fotos.length === 1 ? 'foto baixada' : 'fotos baixadas'}</span></div><div><b>${problemas.length}</b><span>${problemas.length === 1 ? 'problema encontrado' : 'problemas encontrados'}</span></div>
  ${m.plataforma ? `<div><b style="font-size:20px;line-height:1.55">${e(m.plataforma)}</b><span>plataforma atual</span></div>` : ''}</div>
<div class="topo">
  <div><h2>COMO ESTÁ HOJE</h2><div class="telas">${tem('antes-desktop.jpg') ? '<img class="pc" src="antes-desktop.jpg" alt="Site atual no computador">' : ''}${tem('antes-celular.jpg') ? '<img class="cel" src="antes-celular.jpg" alt="Site atual no celular">' : ''}</div></div>
  <div style="display:grid;gap:30px">
    <div><h2>PROBLEMAS</h2><ul class="p">${(problemas.length ? problemas : ['Nenhum problema técnico grave: o ganho é de clareza e acabamento.']).map(x => `<li>${e(x)}</li>`).join('')}</ul></div>
    <div><h2>IDENTIDADE</h2><div class="cores">${[dados.cores.fundo, dados.cores.texto, ...dados.cores.destaques.slice(0, 3)].map(cor).join('')}${novas.length ? `<em>→</em>${novas.map(cor).join('')}` : ''}</div>
      <p class="linha">Fontes atuais: ${e(dados.fontes.titulos || 'não identificada')}${dados.fontes.texto && dados.fontes.texto !== dados.fontes.titulos ? ' e ' + e(dados.fontes.texto) : ''}${logo ? ' · logo encontrado' : ' · sem logo em imagem'}</p></div>
    <div><h2>O QUE FOI ENCONTRADO</h2><div class="selos">${achados.map(([n, q]) => `<span class="${q ? 'tem' : ''}">${n}</span>`).join('')}</div></div>
  </div>
</div>
${fotos.length ? `<div><h2>FOTOS BAIXADAS</h2><div class="fotos">${fotos.map(f => `<figure><img src="../${e(f.arquivo)}" alt=""><figcaption>${f.w}×${f.h} · ${f.formato}${f.legenda ? ' · ' + e(f.legenda.slice(0, 30)) : ''}</figcaption></figure>`).join('')}</div></div>` : ''}
</main>
<script>
// quando o site novo fica pronto, esta página avisa
const pronto = () => { document.getElementById('estado').classList.add('pronto'); document.getElementById('estado-txt').textContent = 'Site novo pronto.'; };
(function olhar() { const i = new Image(); i.onload = pronto; i.onerror = () => setTimeout(olhar, 2000); i.src = 'depois-desktop.jpg?' + Date.now(); })();
</script></body></html>`);
  if (!SEM_ABRIR && comNavegador) {
    const alvo = join(cap, 'raio-x.html');
    const [exe, a] = process.platform === 'darwin' ? ['open', [alvo]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', alvo]] : ['xdg-open', [alvo]];
    try { spawn(exe, a, { detached: true, stdio: 'ignore' }).unref(); } catch { /* sem navegador para abrir: segue */ }
  }
}

writeFileSync(join(cap, 'dados.json'), JSON.stringify({ ...dados, celular, tempo_abrir_s: +tempoAbrir.toFixed(2), problemas, paleta: pal, logo: logo ? limpo(logo) : null, fotos: fotos.map(limpo),
  vizinhas: extras.map(e => ({ nome: e.nome, url: e.url, blocos: e.blocos, contatos: e.contatos })) }, null, 1));
writeFileSync(join(cap, 'resumo.md'), resumo);
process.stdout.write(`${resumo}\n---\nCAPTURA PRONTA em ${seg().replace('.', ',')} s.${SEM_ABRIR || !comNavegador ? '' : ' O raio-x do site atual abriu no navegador.'} Próximo passo: abra ${rel}/captura/folha.jpg (uma imagem só) e escreva ${rel}/site.json.\n`, () => process.exit(0));
