// Liga um Chrome sem janela e conversa com ele pelo protocolo de depuração (CDP), por um cano direto.
// Não instala nada: usa o Chrome (ou Edge, Brave, Chromium) que já está na máquina e o Node.
import { spawn, execSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const LUGARES = {
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Arc.app/Contents/MacOS/Arc'],
  win32: ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA || ''}/Google/Chrome/Application/chrome.exe`, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'],
  linux: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'],
};

export function acharChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  for (const c of LUGARES[process.platform] || LUGARES.linux) {
    if (c.includes('/') || c.includes('\\')) { if (existsSync(c)) return c; continue; }
    try { const p = execSync(`command -v ${c}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); if (p) return p; } catch { /* segue */ }
  }
  return null;
}

export const dormir = ms => new Promise(r => setTimeout(r, ms));

export async function abrirNavegador() {
  const exe = acharChrome();
  if (!exe) return null;
  const perfil = mkdtempSync(join(tmpdir(), 'mestre-sites-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check',
    '--use-mock-keychain', '--password-store=basic', '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--lang=pt-BR',
    '--window-size=1440,900', '--disable-sync', '--disable-background-networking', '--disable-component-update',
    '--disable-features=Translate,MediaRouter,OptimizationHints,AutofillServerCommunication', '--allow-file-access-from-files', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const entra = proc.stdio[3], sai = proc.stdio[4];
  entra.on('error', () => {});
  let n = 0, vivo = true;
  const esperando = new Map(), ouvintes = [];
  let pedacos = [];
  sai.on('data', d => {
    let ini = 0;
    for (let i = d.indexOf(0); i >= 0; i = d.indexOf(0, ini)) {
      pedacos.push(d.subarray(ini, i)); ini = i + 1;
      let msg; try { msg = JSON.parse(Buffer.concat(pedacos).toString('utf8')); } catch { msg = null; }
      pedacos = [];
      if (!msg) continue;
      if (msg.id && esperando.has(msg.id)) {
        const p = esperando.get(msg.id); esperando.delete(msg.id); clearTimeout(p.t);
        msg.error ? p.nao(new Error(`${p.metodo}: ${msg.error.message}`)) : p.sim(msg.result);
      } else if (msg.method) for (const o of ouvintes) { try { o(msg); } catch { /* ouvinte com erro não derruba */ } }
    }
    if (ini < d.length) pedacos.push(d.subarray(ini));
  });
  proc.on('exit', () => { vivo = false; for (const p of esperando.values()) { clearTimeout(p.t); p.nao(new Error('o navegador fechou')); } esperando.clear(); });

  const cmd = (metodo, params = {}, sessionId, limite = 30000) => new Promise((sim, nao) => {
    if (!vivo) return nao(new Error('o navegador fechou'));
    const id = ++n;
    const t = setTimeout(() => { esperando.delete(id); nao(new Error(`${metodo}: sem resposta em ${limite / 1000} s`)); }, limite);
    esperando.set(id, { sim, nao, t, metodo });
    entra.write(JSON.stringify({ id, method: metodo, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
  });

  async function aba({ largura = 1440, altura = 900, escala = 1, celular = false } = {}) {
    const { targetId } = await cmd('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cmd('Target.attachToTarget', { targetId, flatten: true });
    const c = (m, p, limite) => cmd(m, p, sessionId, limite);
    const eventos = [];
    const ouvir = msg => { if (msg.sessionId === sessionId) for (const e of eventos) if (e.metodo === msg.method) e.fn(msg.params); };
    ouvintes.push(ouvir);
    const em = (metodo, fn) => { const e = { metodo, fn }; eventos.push(e); return () => eventos.splice(eventos.indexOf(e), 1); };
    await Promise.all([c('Page.enable'), c('Network.enable'), c('Runtime.enable')]);
    await c('Security.setIgnoreCertificateErrors', { ignore: true }).catch(() => {});
    const { userAgent } = await cmd('Browser.getVersion');
    await c('Network.setUserAgentOverride', { userAgent: userAgent.replace('HeadlessChrome', 'Chrome'), acceptLanguage: 'pt-BR,pt;q=0.9,en;q=0.6' }).catch(() => {});
    em('Page.javascriptDialogOpening', () => c('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}));
    let emCurso = 0, ultimoPedido = Date.now();
    em('Network.requestWillBeSent', () => { emCurso++; ultimoPedido = Date.now(); });
    const acabou = () => { emCurso = Math.max(0, emCurso - 1); ultimoPedido = Date.now(); };
    em('Network.loadingFinished', acabou); em('Network.loadingFailed', acabou);
    const erros = [];
    em('Runtime.exceptionThrown', p => erros.push(String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '').split('\n')[0].slice(0, 200)));

    const tamanho = (l, a, e = 1, cel = false) => c('Emulation.setDeviceMetricsOverride', { width: l, height: a, deviceScaleFactor: e, mobile: cel });
    await tamanho(largura, altura, escala, celular);

    // espera a rede sossegar: no máximo 2 pedidos pendurados por 500 ms seguidos
    const redeCalma = async (teto = 5000) => {
      const fim = Date.now() + teto;
      while (Date.now() < fim) { if (emCurso <= 2 && Date.now() - ultimoPedido > 500) return true; await dormir(100); }
      return false;
    };
    async function ir(url, { limite = 15000, calma = 5000 } = {}) {
      let soltar; const carregou = new Promise(r => { soltar = em('Page.loadEventFired', r); });
      const r = await c('Page.navigate', { url }, limite + 5000);
      if (r.errorText && !/ERR_ABORTED/.test(r.errorText)) { soltar(); throw new Error(`não consegui abrir ${url} (${r.errorText})`); }
      const noPrazo = await Promise.race([carregou.then(() => true), dormir(limite).then(() => false)]);
      soltar();
      await redeCalma(noPrazo ? calma : 1500);
      return noPrazo;
    }
    async function avaliar(fn, ...args) {
      const expression = typeof fn === 'function' ? `(${fn})(...${JSON.stringify(args)})` : String(fn);
      const r = await c('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }, 40000);
      if (r.exceptionDetails) throw new Error('na página: ' + String(r.exceptionDetails.exception?.description || r.exceptionDetails.text).split('\n')[0]);
      return r.result?.value;
    }
    async function foto({ qualidade = 78, inteira = false, tetoAltura = 12000, escalaFoto = 1 } = {}) {
      const p = { format: 'jpeg', quality: qualidade, optimizeForSpeed: true };
      if (inteira) {
        const m = await c('Page.getLayoutMetrics');
        const t = m.cssContentSize || m.contentSize;
        p.captureBeyondViewport = true;
        p.clip = { x: 0, y: 0, width: Math.ceil(t.width), height: Math.min(Math.ceil(t.height), tetoAltura), scale: escalaFoto };
      }
      const r = await c('Page.captureScreenshot', p, 40000);
      return Buffer.from(r.data, 'base64');
    }
    return { cmd: c, em, ir, avaliar, foto, tamanho, redeCalma, erros, fechar: () => cmd('Target.closeTarget', { targetId }).catch(() => {}) };
  }

  async function fechar() {
    try { await Promise.race([cmd('Browser.close'), dormir(1500)]); } catch { /* já fechou */ }
    try { proc.kill('SIGKILL'); } catch { /* */ }
    await dormir(120);
    try { rmSync(perfil, { recursive: true, force: true, maxRetries: 3 }); } catch { /* fica no temporário */ }
  }
  process.once('exit', () => { try { proc.kill('SIGKILL'); } catch { /* */ } });
  return { aba, fechar, exe };
}
