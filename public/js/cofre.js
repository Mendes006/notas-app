// Cofre de senhas. Roda no navegador (e no Node, para os testes) com a Web Crypto nativa.
// A senha mestra e as senhas abertas nunca saem do navegador: o servidor e o GitHub
// só veem o cofre.enc já criptografado.
//
// Formato do cofre.enc (JSON):
// { "v": 1, "kdf": { "alg": "PBKDF2-SHA256", "iteracoes": 600000, "sal": "<base64>" },
//   "iv": "<base64>", "dados": "<base64 AES-256-GCM de {\"nome\": \"senha\", ...}>" }

const ITERACOES = 600_000;
const texto = new TextEncoder();
const deTexto = new TextDecoder();

function paraBase64(bytes) {
  let binario = '';
  for (const b of new Uint8Array(bytes)) binario += String.fromCharCode(b);
  return btoa(binario);
}
const deBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export class ErroCofre extends Error {}

async function derivarChave(senhaMestra, sal, iteracoes) {
  const base = await crypto.subtle.importKey('raw', texto.encode(senhaMestra), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteracoes },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Cofre aberto: guarda a chave e as entradas só em memória. */
export class Cofre {
  #chave;
  #sal;
  #iteracoes;
  #entradas;

  constructor(chave, sal, iteracoes, entradas) {
    this.#chave = chave;
    this.#sal = sal;
    this.#iteracoes = iteracoes;
    this.#entradas = entradas;
  }

  static async criar(senhaMestra, iteracoes = ITERACOES) {
    if (!senhaMestra || senhaMestra.length < 8) throw new ErroCofre('A senha mestra precisa de pelo menos 8 caracteres.');
    const sal = crypto.getRandomValues(new Uint8Array(16));
    return new Cofre(await derivarChave(senhaMestra, sal, iteracoes), sal, iteracoes, {});
  }

  static async abrir(senhaMestra, arquivo) {
    const dados = typeof arquivo === 'string' ? JSON.parse(arquivo) : arquivo;
    if (dados?.v !== 1 || dados.kdf?.alg !== 'PBKDF2-SHA256') throw new ErroCofre('Formato de cofre desconhecido.');
    const sal = deBase64(dados.kdf.sal);
    const chave = await derivarChave(senhaMestra, sal, dados.kdf.iteracoes);
    let aberto;
    try {
      aberto = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(dados.iv) }, chave, deBase64(dados.dados));
    } catch {
      throw new ErroCofre('Senha mestra incorreta.');
    }
    return new Cofre(chave, sal, dados.kdf.iteracoes, JSON.parse(deTexto.decode(aberto)));
  }

  /** Gera o conteúdo do cofre.enc. Um IV novo a cada gravação. */
  async exportar() {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cifrado = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      this.#chave,
      texto.encode(JSON.stringify(this.#entradas)),
    );
    return JSON.stringify({
      v: 1,
      kdf: { alg: 'PBKDF2-SHA256', iteracoes: this.#iteracoes, sal: paraBase64(this.#sal) },
      iv: paraBase64(iv),
      dados: paraBase64(cifrado),
    }, null, 2) + '\n';
  }

  nomes() {
    return Object.keys(this.#entradas).sort();
  }

  tem(nome) {
    return Object.hasOwn(this.#entradas, nome);
  }

  ler(nome) {
    if (!this.tem(nome)) throw new ErroCofre(`"${nome}" não está no cofre.`);
    return this.#entradas[nome];
  }

  guardar(nome, senha) {
    if (!/^[a-z0-9][a-z0-9._-]{0,59}$/i.test(nome)) throw new ErroCofre('Nome inválido: use letras, números, ponto, hífen ou _.');
    this.#entradas[nome] = senha;
  }

  remover(nome) {
    delete this.#entradas[nome];
  }
}
