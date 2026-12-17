// Usado no navegador e no servidor: acha os itens copiáveis de uma nota.
// Formato de uma linha marcada:
//   link: https://...
//   login: usuario
//   senha: {{github}}     <- referência a uma entrada do cofre (vai ao GitHub)
//   senha: texto-puro     <- ainda fora do cofre (NÃO vai ao GitHub)

export const TIPOS = ['link', 'login', 'senha'];

const LINHA = /^\s*(link|login|senha)\s*:\s*(.+?)\s*$/i;
const REFERENCIA = /^\{\{\s*([a-z0-9][a-z0-9._-]{0,59})\s*\}\}$/i;

/** @returns {{tipo: string, valor: string, linha: number, cofre?: string}[]} */
export function extrairItens(texto) {
  const itens = [];
  texto.split(/\r?\n/).forEach((conteudo, i) => {
    const m = conteudo.match(LINHA);
    if (!m) return;
    const item = { tipo: m[1].toLowerCase(), valor: m[2], linha: i + 1 };
    const ref = item.tipo === 'senha' && item.valor.match(REFERENCIA);
    if (ref) item.cofre = ref[1];
    itens.push(item);
  });
  return itens;
}

/** true se a nota tem alguma senha em texto puro (fora do cofre). */
export function temSenha(texto) {
  return extrairItens(texto).some((item) => item.tipo === 'senha' && !item.cofre);
}

/** Troca a linha `linha` (1-based) por "senha: {{nome}}", mantendo o recuo e o rótulo. */
export function trocarPorReferencia(texto, linha, nome) {
  const quebra = texto.includes('\r\n') ? '\r\n' : '\n';
  const linhas = texto.split(/\r?\n/);
  linhas[linha - 1] = linhas[linha - 1].replace(/^(\s*senha\s*:\s*).*$/i, `$1{{${nome}}}`);
  return linhas.join(quebra);
}
