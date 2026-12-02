#!/usr/bin/env node
// Mestre dos Sites · conferência e entrega.
// Abre o site novo num Chrome sem janela, confere (imagens, links, celular, texto), tira os retratos do "depois",
// monta a página de antes e depois e abre tudo no navegador.
// Uso: node finalizar.mjs <pasta do site> [--sem-abrir]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { abrirNavegador, dormir } from './navegador.mjs';
import { montar } from './montar.mjs';

const args = process.argv.slice(2);
const pasta = resolve(args.find(a => !a.startsWith('--')) || '.');
const SEM_ABRIR = args.includes('--sem-abrir');
const indice = join(pasta, 'index.html'), cap = join(pasta, 'captura');
const T0 = Date.now();
const problemas = [], avisos = [];
const temFicha = existsSync(join(pasta, 'site.json'));
const ONDE = temFicha ? 'site.json' : 'index.html';
if (temFicha) {      // o site.json é a fonte: o index.html é montado dele a cada rodada
  const r = montar(pasta);
  if (!r.ok) { console.log(`CONSERTE NO site.json (${r.erros.length}):\n` + r.erros.map(x => '- ' + x).join('\n') + `\n\nCorrija com edições pontuais no site.json e rode este comando de novo.`); process.exit(1); }
  avisos.push(...r.avisos);
} else if (!existsSync(indice)) { console.error(`Não achei ${join(pasta, 'site.json')}. Escreva o site.json antes de finalizar.`); process.exit(2); }
const html = readFileSync(indice, 'utf8');
const dados = existsSync(join(cap, 'dados.json')) ? JSON.parse(readFileSync(join(cap, 'dados.json'), 'utf8')) : null;

// ---- conferência do arquivo
const locais = new Set([...html.matchAll(/(?:src|href|poster)=["']((?:img|kit)\/[^"'#?]+)/g)].map(m => m[1]).concat([...html.matchAll(/url\(["']?((?:img|kit)\/[^"')#?]+)/g)].map(m => m[1])));
for (const a of locais) if (!existsSync(join(pasta, a))) problemas.push(`O arquivo ${a} não existe na pasta. Use só os arquivos listados na captura.`);
if (!/kit\/mestre\.css/.test(html)) problemas.push('Falta carregar kit/mestre.css.');
if (!/kit\/mestre\.js/.test(html)) problemas.push('Falta carregar kit/mestre.js no fim do <body>.');
if (!/kit\/tom-[a-z]+\.css/.test(html)) avisos.push('Nenhum tom carregado (kit/tom-*.css): os títulos estão com a fonte padrão.');
const semTags = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
for (const [re, oque] of [[/\bLINK\b|NOME DO NEG[ÓO]CIO|\bXXXX+\b|\{\{|\}\}/, 'texto de exemplo que ficou sem trocar'], [/lorem ipsum/i, 'texto de enchimento (lorem ipsum)']]) { const m = semTags.match(re) || html.match(/href=["']LINK["']/); if (m) problemas.push(`Ficou ${oque}: "${m[0]}".`); }
const botoesMortos = [...html.matchAll(/<a\b[^>]*class=["'][^"']*m-(?:botao|zap)[^"']*["'][^>]*>/g)].filter(m => !/href=["'][^"'#][^"']*["']/.test(m[0]) && !/href=["']#[\w-]+["']/.test(m[0]));
if (botoesMortos.length) problemas.push(`${botoesMortos.length} botão(ões) sem link de verdade (href vazio ou "#").`);
if (/—/.test(semTags)) avisos.push('Há travessão no texto. Troque por vírgula, dois-pontos ou ponto.');
if (/vanguarda/i.test(semTags)) avisos.push('A palavra "vanguarda" aparece no texto. Troque.');
if (dados) {   // contato inventado é o erro mais grave: todo WhatsApp, telefone e e-mail tem de existir no site original
  const c = dados.contatos || {}, viz = (dados.vizinhas || []).map(v => v.contatos || {});
  const tudo = k => [c, ...viz].flatMap(x => x[k] || []);
  const digitos = t => String(t).replace(/\D/g, '').replace(/^55/, '').replace(/^0/, '');
  const numeros = new Set([...tudo('whatsapp'), ...tudo('telefone_links'), ...tudo('telefones')].map(digitos).filter(n => n.length >= 8));
  const emails = new Set(tudo('email').map(e => e.toLowerCase()));
  const bate = n => [...numeros].some(x => x.endsWith(n.slice(-8)) || n.endsWith(x.slice(-8)));
  for (const m of html.matchAll(/href=["']((?:https?:\/\/(?:wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)[^"']*)|tel:[^"']+)["']/gi)) { const n = digitos(decodeURIComponent(m[1]).replace(/text=.*/, '')); if (n.length >= 8 && !bate(n)) problemas.push(`Número que não está no site original: ${m[1].slice(0, 60)}. Use só os contatos da captura.`); }
  for (const m of html.matchAll(/href=["']mailto:([^"'?]+)/gi)) if (emails.size && !emails.has(m[1].toLowerCase())) problemas.push(`E-mail que não está no site original: ${m[1]}.`);
}

// ---- conferência na tela e retratos do depois
const nav = await abrirNavegador();
let medidas = null;
if (nav) {
  const ver = () => {
    const q = s => [...document.querySelectorAll(s)];
    document.documentElement.classList.add('sem-animacao');
    return { quebradas: q('img').filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')), estoura: document.documentElement.scrollWidth > innerWidth + 4,
      h1: q('h1').length, vazias: q('.m-secao').filter(s => (s.innerText || '').trim().length < 20 && !s.querySelector('img,iframe')).length,
      semAlt: q('img:not([alt])').length, altura: document.documentElement.scrollHeight, kit: !!document.querySelector('.m-dentro'), secoes: q('section').length,
      fonte: getComputedStyle(document.querySelector('h1') || document.body).fontFamily.split(',')[0].replace(/["']/g, '') };
  };
  const url = pathToFileURL(indice).href;
  const pc = await nav.aba({ largura: 1440, altura: 900 });
  await pc.ir(url, { limite: 10000, calma: 2500 });
  await pc.avaliar(() => Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))])).catch(() => {});
  medidas = await pc.avaliar(ver); await dormir(150);
  writeFileSync(join(cap, 'depois-desktop.jpg'), await pc.foto({ qualidade: 82 }));
  // desce a página uma vez para o mapa, o vídeo e as fotos preguiçosas entrarem no retrato da página inteira
  await pc.avaliar(async () => { document.querySelectorAll('iframe[loading=lazy],img[loading=lazy]').forEach(e => { e.loading = 'eager'; });
    for (let y = 0; y < document.documentElement.scrollHeight; y += 900) { scrollTo(0, y); await new Promise(r => setTimeout(r, 70)); } scrollTo(0, 0); }).catch(() => {});
  await pc.redeCalma(1800); await dormir(200);
  // mapa embutido sai em branco na foto da página inteira: só para a foto, entra um desenho de mapa com o pino
  await pc.avaliar(() => document.querySelectorAll('.m-mapa iframe').forEach(f => { const d = document.createElement('div');
    d.style.cssText = 'width:100%;height:100%;min-height:380px;background:linear-gradient(90deg,rgba(0,0,0,.05) 1px,transparent 1px) 0 0/46px 46px,linear-gradient(rgba(0,0,0,.05) 1px,transparent 1px) 0 0/46px 46px,linear-gradient(135deg,#eef1ec,#e3e8e2);display:grid;place-items:center';
    d.innerHTML = '<svg width="54" height="54" viewBox="0 0 24 24" fill="#d93a3a"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2z"/></svg>'; f.replaceWith(d); })).catch(() => {});
  writeFileSync(join(cap, 'depois-inteira.jpg'), await pc.foto({ qualidade: 72, inteira: true, escalaFoto: 0.5, tetoAltura: 16000 }));
  const cel = await nav.aba({ largura: 390, altura: 844, escala: 2, celular: true });
  await cel.ir(url, { limite: 8000, calma: 1500 });
  const mc = await cel.avaliar(ver); await dormir(150);
  writeFileSync(join(cap, 'depois-celular.jpg'), await cel.foto({ qualidade: 76 }));
  for (const e of [...new Set(pc.erros)].slice(0, 3)) avisos.push('Erro de script na página: ' + e);
  if (medidas.quebradas.length) problemas.push(`Imagem que não abriu: ${medidas.quebradas.join(', ')}.`);
  if (medidas.estoura) problemas.push('No computador a página passa da largura da tela.');
  if (mc.estoura) problemas.push('No celular a página passa da largura da tela (algum bloco não quebra de linha).');
  if (medidas.h1 !== 1) problemas.push(`A página tem ${medidas.h1} títulos principais (h1). Precisa ter exatamente um.`);
  if (medidas.vazias) problemas.push(`${medidas.vazias} seção(ões) vazia(s).`);
  if (!medidas.kit) problemas.push('A página não usa as classes do kit (m-dentro, m-secao...). Refaça sobre o kit.');
  if (medidas.semAlt) avisos.push(`${medidas.semAlt} imagem(ns) sem texto alternativo (alt).`);
  if (medidas.secoes < 4) avisos.push('Página curta: menos de 4 seções.');
  await nav.fechar();
} else avisos.push('Sem Chrome nesta máquina: não deu para conferir na tela nem tirar os retratos do depois.');

// ---- página de antes e depois
const tem = a => existsSync(join(cap, a));
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const host = dados ? new URL(dados.url).hostname.replace(/^www\./, '') : pasta.split(/[\\/]/).pop();
if (tem('antes-desktop.jpg') && tem('depois-desktop.jpg')) {
  // cores da marca para a página de antes e depois (sem marca: verde neutro)
  let corMarca = '#3fd68a', corLuz = '#3fd68a', corSobre = '#04160c';
  try { const sj = readFileSync(join(pasta, 'site.json'), 'utf8'), pega = n => (sj.match(new RegExp('--' + n + '\\s*:\\s*(#[0-9a-fA-F]{3,8})')) || [])[1];
    if (pega('cor')) { corMarca = pega('cor'); corLuz = pega('cor-2') || `color-mix(in srgb,${corMarca} 55%,#fff)`; corSobre = pega('sobre-cor') || '#fff'; } } catch { /* sem site.json: cores neutras */ }
  writeFileSync(join(pasta, 'antes-e-depois.html'), `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Antes e depois · ${esc(host)}</title>
<style>
*{box-sizing:border-box;margin:0}body{background:#0d0f11;color:#e8ecef;font:400 16px/1.5 -apple-system,"Segoe UI",Inter,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
header{display:flex;align-items:center;gap:18px;padding:18px clamp(16px,3vw,40px);border-bottom:1px solid #22272c;position:sticky;top:0;background:rgba(13,15,17,.9);backdrop-filter:blur(12px);z-index:5}
header b{font-size:17px;letter-spacing:-.01em}header span{color:#8b98a3;font-size:14px}header nav{margin-left:auto;display:flex;gap:10px;flex-wrap:wrap}
a.b{display:inline-block;padding:11px 18px;border-radius:999px;font-weight:600;font-size:14.5px;text-decoration:none;color:#e8ecef;border:1px solid #333a41}
a.b.f{background:${corMarca};border-color:${corMarca};color:${corSobre}}
main{max-width:1500px;margin:0 auto;padding:clamp(18px,3vw,40px)}
h2{font-size:12.5px;letter-spacing:.2em;color:#8b98a3;font-weight:700;margin:0 0 14px}
.comp{position:relative;margin:0 auto;max-width:min(100%,calc((100vh - 200px) * 1.6));border-radius:14px;overflow:hidden;border:1px solid #2a3037;aspect-ratio:1440/900;cursor:ew-resize;user-select:none;touch-action:none;--c:50%;box-shadow:0 40px 90px -50px #000}
.comp img{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
.comp .a{clip-path:inset(0 calc(100% - var(--c)) 0 0)}
.comp i{position:absolute;top:0;bottom:0;left:var(--c);width:2px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.25)}
.comp i::after{content:"‹ ›";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;background:#fff;color:#111;display:grid;place-items:center;font:700 17px/1 system-ui;letter-spacing:2px;box-shadow:0 8px 24px rgba(0,0,0,.4)}
.comp em{position:absolute;top:14px;padding:6px 12px;border-radius:999px;font:700 11.5px/1 system-ui;letter-spacing:.14em;font-style:normal;background:rgba(0,0,0,.72);color:#fff}
.comp em.ea{left:14px}.comp em.ed{right:14px;background:${corMarca};color:${corSobre}}
.lado{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:44px}
.lado figure{border:1px solid #2a3037;border-radius:12px;overflow:hidden;background:#15181b}
.lado figcaption{padding:12px 16px;font:700 12px/1 system-ui;letter-spacing:.16em;color:#8b98a3;border-bottom:1px solid #2a3037;display:flex;justify-content:space-between}
.lado figcaption.d{color:${corLuz}}.lado img{width:100%;display:block}
.cel{display:flex;gap:26px;justify-content:center;margin-top:44px;flex-wrap:wrap}.cel figure{width:min(300px,42vw)}.cel img{width:100%;border-radius:26px;border:1px solid #2a3037;display:block}.cel figcaption{text-align:center;margin-top:10px;font:700 12px/1 system-ui;letter-spacing:.16em;color:#8b98a3}
ul.p{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:8px 26px;margin:0 0 40px;color:#b9c4cc;font-size:15px}ul.p li::before{content:"×";color:#ff6b81;font-weight:700;margin-right:9px}
@media (max-width:800px){.lado{grid-template-columns:1fr}header nav a:not(.f){display:none}}
</style></head><body>
<header><b>${esc(host)}</b><span>antes e depois</span><nav><a class="b" href="${esc(dados?.url || '#')}" target="_blank" rel="noopener">Abrir o site atual</a><a class="b f" href="index.html" target="_blank">Abrir o site novo</a></nav></header>
<main>
<h2>PRIMEIRA TELA · ARRASTE A BARRA</h2>
<div class="comp" id="comp"><img src="captura/depois-desktop.jpg" alt="Depois"><img class="a" src="captura/antes-desktop.jpg" alt="Antes"><i></i><em class="ea">ANTES</em><em class="ed">DEPOIS</em></div>
${dados?.problemas?.length ? `<h2 style="margin-top:44px">O QUE DÁ PARA MELHORAR NO SITE ATUAL</h2><ul class="p">${dados.problemas.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
${tem('antes-celular.jpg') && tem('depois-celular.jpg') ? `<div class="cel"><figure><img src="captura/antes-celular.jpg" alt=""><figcaption>CELULAR · ANTES</figcaption></figure><figure><img src="captura/depois-celular.jpg" alt=""><figcaption style="color:${corLuz}">CELULAR · DEPOIS</figcaption></figure></div>` : ''}
${tem('antes-inteira.jpg') && tem('depois-inteira.jpg') ? `<div class="lado"><figure><figcaption>ANTES · PÁGINA INTEIRA</figcaption><img src="captura/antes-inteira.jpg" alt=""></figure><figure><figcaption class="d">DEPOIS · PÁGINA INTEIRA</figcaption><img src="captura/depois-inteira.jpg" alt=""></figure></div>` : ''}
</main>
<script>
const c = document.getElementById('comp'); let puxando = false;
const mover = e => { const r = c.getBoundingClientRect(); c.style.setProperty('--c', Math.max(2, Math.min(98, (e.clientX - r.left) / r.width * 100)) + '%'); };
c.addEventListener('pointerdown', e => { puxando = true; c.setPointerCapture(e.pointerId); mover(e); });
c.addEventListener('pointermove', e => { if (puxando) mover(e); }); c.addEventListener('pointerup', () => { puxando = false; });
// ao abrir, a barra passeia uma vez para mostrar a diferença
// ao abrir: mostra o site atual inteiro e a barra varre até revelar o site novo (depois é só arrastar)
c.style.setProperty('--c', '98%');
let t0; const passeio = t => { t0 ??= t; const k = Math.min(1, (t - t0) / 1900), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; if (!puxando) c.style.setProperty('--c', (98 - 92 * e) + '%'); if (k < 1 && !puxando) requestAnimationFrame(passeio); };
setTimeout(() => requestAnimationFrame(passeio), 900);
</script></body></html>`);
}

// ---- pacote para mandar ao dono do site
let pacote = '';
try { const r = spawnSync('zip', ['-r', '-q', '-X', 'site-novo.zip', 'index.html', 'img', 'kit'], { cwd: pasta }); if (r.status === 0) pacote = 'site-novo.zip'; } catch { /* sem zip: segue sem o pacote */ }

// ---- abre no navegador de quem está usando
const abrir = arq => { const alvo = join(pasta, arq); if (!existsSync(alvo)) return;
  const [exe, a] = process.platform === 'darwin' ? ['open', [alvo]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', alvo]] : ['xdg-open', [alvo]];
  try { spawn(exe, a, { detached: true, stdio: 'ignore' }).unref(); } catch { /* */ } };
if (!SEM_ABRIR && !problemas.length) { abrir('antes-e-depois.html'); await dormir(700); abrir('index.html'); }

const rel = relative(process.cwd(), pasta) || '.';
const linhas = [];
if (problemas.length) {
  linhas.push(`CONSERTE ANTES DE ENTREGAR (${problemas.length}):`, ...problemas.map(p => '- ' + p), '', `Corrija no ${rel}/${ONDE} com edições pontuais e rode este comando de novo. O navegador só abre quando estiver tudo certo.`);
} else {
  linhas.push(`TUDO CERTO em ${((Date.now() - T0) / 1000).toFixed(1).replace('.', ',')} s.${SEM_ABRIR ? '' : ' Abri o site novo e o antes e depois no navegador.'}`,
    `- Site novo: ${rel}/index.html${medidas ? ` (${medidas.secoes} seções, títulos em ${medidas.fonte})` : ''}`,
    existsSync(join(pasta, 'antes-e-depois.html')) ? `- Antes e depois: ${rel}/antes-e-depois.html` : '', pacote ? `- Pacote para enviar: ${rel}/${pacote}` : '',
    existsSync(join(cap, 'depois-desktop.jpg')) ? `- Retratos: ${rel}/captura/depois-desktop.jpg e depois-celular.jpg` : '');
}
if (avisos.length) linhas.push('', 'Avisos (não impedem a entrega):', ...avisos.map(a => '- ' + a));
process.stdout.write(linhas.filter(l => l !== '').join('\n').replace(/\n(Avisos|Corrija)/, '\n\n$1') + '\n', () => process.exit(problemas.length ? 1 : 0));
