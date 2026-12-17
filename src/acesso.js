import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const DURACAO_SESSAO_MS = 7 * 24 * 60 * 60 * 1000;
export const COOKIE = 'notas_sessao';

/** Gera "scrypt$<sal>$<hash>" para colocar em ACESSO_HASH no .env. */
export async function gerarHash(senha) {
  const sal = randomBytes(16);
  const hash = await scryptAsync(senha, sal, 64);
  return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`;
}

export async function conferirSenha(senha, hashGuardado) {
  const [algoritmo, salHex, hashHex] = String(hashGuardado).split('$');
  if (algoritmo !== 'scrypt' || !salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, 'hex');
  const calculado = await scryptAsync(String(senha), Buffer.from(salHex, 'hex'), esperado.length);
  return timingSafeEqual(calculado, esperado);
}

export function lerCookie(req, nome) {
  for (const parte of (req.headers.cookie || '').split(';')) {
    const [chave, ...resto] = parte.trim().split('=');
    if (chave === nome) return decodeURIComponent(resto.join('='));
  }
  return null;
}

/** Sessões ficam em memória: reiniciar o servidor pede login de novo. */
export function criarSessoes(agora = () => Date.now()) {
  const sessoes = new Map();
  return {
    abrir() {
      const token = randomBytes(32).toString('hex');
      sessoes.set(token, agora() + DURACAO_SESSAO_MS);
      return token;
    },
    valida(token) {
      const expira = token && sessoes.get(token);
      if (!expira) return false;
      if (expira < agora()) {
        sessoes.delete(token);
        return false;
      }
      return true;
    },
    fechar(token) {
      sessoes.delete(token);
    },
  };
}

export function cookieSessao(token, maxAgeSeg = DURACAO_SESSAO_MS / 1000) {
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeg}`;
}
