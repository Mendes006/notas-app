import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Lê um arquivo .env simples (CHAVE=valor) sem dependências. */
export function lerEnv(caminho) {
  let texto;
  try {
    texto = readFileSync(caminho, 'utf8');
  } catch {
    return {};
  }
  const env = {};
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return env;
}

export function carregarConfig(raiz = process.cwd()) {
  const env = { ...lerEnv(resolve(raiz, '.env')), ...process.env };
  return {
    host: env.HOST || '127.0.0.1',
    porta: Number(env.PORTA || 3000),
    acessoHash: env.ACESSO_HASH || '',
    notasDir: resolve(raiz, env.NOTAS_DIR || './dados/notas'),
    cofreArquivo: resolve(raiz, env.COFRE_ARQUIVO || './dados/cofre.enc'),
    github: env.GITHUB_TOKEN && env.GITHUB_REPO
      ? {
          token: env.GITHUB_TOKEN,
          repo: env.GITHUB_REPO,
          branch: env.GITHUB_BRANCH || 'main',
          pasta: (env.GITHUB_PASTA ?? 'notas').replace(/^\/+|\/+$/g, ''),
        }
      : null,
  };
}
