// Envia notas e o cofre ao repositório privado pela API de conteúdo do GitHub.
import { temSenha } from '../public/js/itens.js';

const API = 'https://api.github.com';
export const CAMINHO_COFRE = 'cofre.enc';

export function criarSincronizador({ token, repo, branch, pasta }, fetchFn = fetch) {
  const caminhoNota = (nome) => (pasta ? `${pasta}/${nome}.md` : `${nome}.md`);
  const url = (caminho) => `${API}/repos/${repo}/contents/${encodeURI(caminho)}`;
  const cabecalhos = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'notas-app',
  };

  async function shaAtual(caminho) {
    const resp = await fetchFn(`${url(caminho)}?ref=${encodeURIComponent(branch)}`, { headers: cabecalhos });
    if (resp.status === 404) return null;
    if (!resp.ok) throw new Error(`GitHub respondeu ${resp.status} ao ler ${caminho}`);
    return (await resp.json()).sha;
  }

  async function gravar(caminho, conteudo, mensagem) {
    const sha = await shaAtual(caminho);
    const resp = await fetchFn(url(caminho), {
      method: 'PUT',
      headers: { ...cabecalhos, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `${sha ? 'Atualiza' : 'Cria'} ${mensagem}`,
        content: Buffer.from(conteudo, 'utf8').toString('base64'),
        branch,
        ...(sha && { sha }),
      }),
    });
    if (!resp.ok) throw new Error(`GitHub respondeu ${resp.status} ao enviar ${caminho}`);
    return { enviada: true };
  }

  return {
    async enviar(nome, conteudo) {
      // Regra do projeto: senha nunca vai em texto puro para o GitHub.
      if (temSenha(conteudo)) {
        return { enviada: false, motivo: 'A nota tem senha fora do cofre e não foi enviada ao GitHub.' };
      }
      return gravar(caminhoNota(nome), conteudo, `nota ${nome}`);
    },

    async enviarCofre(conteudo) {
      return gravar(CAMINHO_COFRE, conteudo, 'cofre');
    },

    async apagar(nome) {
      const caminho = caminhoNota(nome);
      const sha = await shaAtual(caminho);
      if (!sha) return { enviada: true };
      const resp = await fetchFn(url(caminho), {
        method: 'DELETE',
        headers: { ...cabecalhos, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: `Apaga nota ${nome}`, sha, branch }),
      });
      if (!resp.ok) throw new Error(`GitHub respondeu ${resp.status} ao apagar ${caminho}`);
      return { enviada: true };
    },
  };
}
