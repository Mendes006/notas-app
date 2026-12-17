// O servidor só guarda o cofre.enc já criptografado pelo navegador; nunca vê a senha mestra.
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ErroNota } from './notas.js';

/** Confere só a estrutura: o conteúdo é opaco para o servidor. */
export function validarCofre(conteudo) {
  let dados;
  try {
    dados = JSON.parse(conteudo);
  } catch {
    throw new ErroNota('Cofre inválido', 400);
  }
  const b64 = (v) => typeof v === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(v);
  const ok = dados?.v === 1
    && dados.kdf?.alg === 'PBKDF2-SHA256'
    && Number.isInteger(dados.kdf.iteracoes) && dados.kdf.iteracoes >= 100_000
    && b64(dados.kdf.sal) && b64(dados.iv) && b64(dados.dados)
    && !('senha' in dados) && Object.keys(dados).length === 4;
  if (!ok) throw new ErroNota('Cofre inválido', 400);
  return conteudo;
}

export function criarArquivoCofre(caminho) {
  return {
    async ler() {
      try {
        return await readFile(caminho, 'utf8');
      } catch (erro) {
        if (erro.code === 'ENOENT') return null;
        throw erro;
      }
    },
    async salvar(conteudo) {
      validarCofre(conteudo);
      await mkdir(dirname(caminho), { recursive: true });
      // Grava num temporário e renomeia, para nunca deixar um cofre pela metade.
      await writeFile(`${caminho}.tmp`, conteudo, 'utf8');
      await rename(`${caminho}.tmp`, caminho);
    },
  };
}
