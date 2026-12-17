import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ErroNota, paraNome } from './notas.js';
import { COOKIE, conferirSenha, cookieSessao, lerCookie } from './acesso.js';

const PUBLICO = fileURLToPath(new URL('../public/', import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
const LIVRES = new Set(['/login.html', '/css/style.css', '/api/login']);
const LIMITE_CORPO = 1024 * 1024;

function responderJson(res, status, dados, extras = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extras });
  res.end(JSON.stringify(dados));
}

async function lerJson(req) {
  let tamanho = 0;
  const partes = [];
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > LIMITE_CORPO) throw new ErroNota('Nota grande demais', 413);
    partes.push(parte);
  }
  try {
    return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}');
  } catch {
    throw new ErroNota('JSON inválido', 400);
  }
}

async function servirArquivo(res, caminhoUrl) {
  const relativo = normalize(caminhoUrl === '/' ? '/index.html' : caminhoUrl).replace(/^([/\\])+/, '');
  if (relativo.startsWith('..')) return responderJson(res, 404, { erro: 'Não encontrado' });
  try {
    const conteudo = await readFile(join(PUBLICO, relativo));
    res.writeHead(200, { 'Content-Type': TIPOS[extname(relativo)] || 'application/octet-stream' });
    res.end(conteudo);
  } catch {
    responderJson(res, 404, { erro: 'Não encontrado' });
  }
}

/**
 * @param {object} deps
 * @param {ReturnType<import('./notas.js').criarRepositorioNotas>} deps.notas
 * @param {ReturnType<import('./cofre-arquivo.js').criarArquivoCofre>} deps.cofre
 * @param {ReturnType<import('./acesso.js').criarSessoes>} deps.sessoes
 * @param {string} deps.acessoHash
 * @param {ReturnType<import('./github.js').criarSincronizador> | null} deps.github
 */
export function criarApp({ notas, cofre, sessoes, acessoHash, github }) {
  async function sincronizar(acao, ...args) {
    if (!github) return { enviada: false, motivo: 'GitHub não configurado.' };
    try {
      return await github[acao](...args);
    } catch (erro) {
      console.error(erro);
      return { enviada: false, motivo: erro.message };
    }
  }

  async function rotear(req, res) {
    const url = new URL(req.url, 'http://local');
    const rota = url.pathname;
    const metodo = req.method;

    if (rota === '/api/login' && metodo === 'POST') {
      const { senha } = await lerJson(req);
      if (!(await conferirSenha(senha, acessoHash))) {
        await new Promise((r) => setTimeout(r, 800)); // freia tentativas em série
        return responderJson(res, 401, { erro: 'Senha incorreta' });
      }
      return responderJson(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao(sessoes.abrir()) });
    }

    const token = lerCookie(req, COOKIE);
    if (!LIVRES.has(rota) && !sessoes.valida(token)) {
      if (rota.startsWith('/api/')) return responderJson(res, 401, { erro: 'Faça login' });
      res.writeHead(302, { Location: '/login.html' });
      return res.end();
    }

    if (rota === '/api/logout' && metodo === 'POST') {
      sessoes.fechar(token);
      return responderJson(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao('', 0) });
    }

    if (rota === '/api/cofre' && metodo === 'GET') {
      return responderJson(res, 200, { conteudo: await cofre.ler() });
    }

    if (rota === '/api/cofre' && metodo === 'PUT') {
      const { conteudo } = await lerJson(req);
      await cofre.salvar(conteudo);
      return responderJson(res, 200, { github: await sincronizar('enviarCofre', conteudo) });
    }

    if (rota === '/api/notas' && metodo === 'GET') {
      return responderJson(res, 200, await notas.listar());
    }

    if (rota === '/api/notas' && metodo === 'POST') {
      const { titulo } = await lerJson(req);
      const nome = paraNome(titulo || '');
      if (!nome) throw new ErroNota('Dê um nome à nota', 400);
      if ((await notas.listar()).some((n) => n.nome === nome)) throw new ErroNota('Já existe uma nota com esse nome', 409);
      await notas.salvar(nome, '');
      return responderJson(res, 201, { nome });
    }

    const m = rota.match(/^\/api\/notas\/([^/]+)$/);
    if (m) {
      const nome = decodeURIComponent(m[1]);
      if (metodo === 'GET') return responderJson(res, 200, { nome, conteudo: await notas.ler(nome) });
      if (metodo === 'PUT') {
        const { conteudo } = await lerJson(req);
        await notas.salvar(nome, conteudo);
        return responderJson(res, 200, { nome, github: await sincronizar('enviar', nome, conteudo) });
      }
      if (metodo === 'DELETE') {
        await notas.apagar(nome);
        return responderJson(res, 200, { nome, github: await sincronizar('apagar', nome) });
      }
    }

    if (rota.startsWith('/api/')) return responderJson(res, 404, { erro: 'Rota não encontrada' });
    if (metodo === 'GET') return servirArquivo(res, rota);
    return responderJson(res, 405, { erro: 'Método não permitido' });
  }

  return createServer(async (req, res) => {
    try {
      await rotear(req, res);
    } catch (erro) {
      if (erro instanceof ErroNota) return responderJson(res, erro.status, { erro: erro.message });
      console.error(erro);
      responderJson(res, 500, { erro: 'Erro interno' });
    }
  });
}
