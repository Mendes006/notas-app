import { mkdir, readdir, readFile, writeFile, unlink, stat } from 'node:fs/promises';
import { join } from 'node:path';

const NOME_VALIDO = /^[a-z0-9][a-z0-9-]{0,79}$/;

export class ErroNota extends Error {
  constructor(mensagem, status) {
    super(mensagem);
    this.status = status;
  }
}

/** Transforma um título livre em nome de arquivo: "Minhas Senhas!" -> "minhas-senhas" */
export function paraNome(titulo) {
  return String(titulo)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function validarNome(nome) {
  if (!NOME_VALIDO.test(nome)) throw new ErroNota('Nome de nota inválido', 400);
  return nome;
}

export function criarRepositorioNotas(dir) {
  const caminho = (nome) => join(dir, `${validarNome(nome)}.md`);

  return {
    async listar() {
      await mkdir(dir, { recursive: true });
      const arquivos = (await readdir(dir)).filter((a) => a.endsWith('.md'));
      const notas = await Promise.all(arquivos.map(async (arquivo) => {
        const info = await stat(join(dir, arquivo));
        return { nome: arquivo.slice(0, -3), alteradaEm: info.mtime.toISOString() };
      }));
      return notas.sort((a, b) => a.nome.localeCompare(b.nome));
    },

    async ler(nome) {
      try {
        return await readFile(caminho(nome), 'utf8');
      } catch (erro) {
        if (erro.code === 'ENOENT') throw new ErroNota('Nota não encontrada', 404);
        throw erro;
      }
    },

    async salvar(nome, conteudo) {
      if (typeof conteudo !== 'string') throw new ErroNota('Conteúdo inválido', 400);
      await mkdir(dir, { recursive: true });
      await writeFile(caminho(nome), conteudo, 'utf8');
    },

    async apagar(nome) {
      try {
        await unlink(caminho(nome));
      } catch (erro) {
        if (erro.code === 'ENOENT') throw new ErroNota('Nota não encontrada', 404);
        throw erro;
      }
    },
  };
}
