import { extrairItens, trocarPorReferencia } from './itens.js';
import { Cofre, ErroCofre } from './cofre.js';

const $ = (id) => document.getElementById(id);
const el = {
  lista: $('lista'), texto: $('texto'), titulo: $('titulo'), itens: $('itens'), status: $('status'), aviso: $('aviso'),
  nova: $('nova'), salvar: $('salvar'), apagar: $('apagar'), sair: $('sair'), cofre: $('cofre'),
  dialogo: $('dialogo-senha'), dialogoTitulo: $('dialogo-titulo'), dialogoTexto: $('dialogo-texto'),
  dialogoCampo: $('dialogo-campo'), dialogoConfirma: $('dialogo-confirma'), dialogoErro: $('dialogo-erro'), dialogoOk: $('dialogo-ok'),
};

const TRANCAR_APOS_MS = 10 * 60 * 1000;
const MASCARA = '••••••••';

let atual = null;      // nome da nota aberta
let salvo = '';        // conteúdo como está no servidor
let cofre = null;      // Cofre aberto (só em memória)
let timerCofre;

async function api(caminho, opcoes = {}) {
  const resp = await fetch(caminho, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json', ...opcoes.headers },
  });
  if (resp.status === 401) {
    location.href = '/login.html';
    throw new Error('Sessão expirada');
  }
  const dados = await resp.json();
  if (!resp.ok) throw new Error(dados.erro || `Erro ${resp.status}`);
  return dados;
}

function mostrarStatus(texto) {
  el.status.textContent = texto;
}

const alterada = () => atual !== null && el.texto.value !== salvo;

// --- Cópia ---------------------------------------------------------------

/** O Clipboard API só existe em HTTPS ou localhost; fora disso usa o método antigo. */
async function copiar(valor) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(valor);
  } else {
    const area = document.createElement('textarea');
    area.value = valor;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  el.aviso.hidden = false;
  clearTimeout(copiar.timer);
  copiar.timer = setTimeout(() => { el.aviso.hidden = true; }, 1200);
}

// --- Cofre ---------------------------------------------------------------

/** Abre o diálogo de senha mestra. Resolve com a senha, ou null se cancelar. */
function pedirSenhaMestra({ criando }) {
  el.dialogoTitulo.textContent = criando ? 'Criar cofre' : 'Abrir cofre';
  el.dialogoTexto.textContent = criando
    ? 'Escolha a senha mestra. Ela não é guardada em lugar nenhum: se esquecer, as senhas do cofre não voltam.'
    : 'Digite a senha mestra.';
  el.dialogoOk.textContent = criando ? 'Criar' : 'Abrir';
  el.dialogoConfirma.hidden = !criando;
  el.dialogoConfirma.required = criando;
  el.dialogoCampo.value = '';
  el.dialogoConfirma.value = '';
  el.dialogoErro.textContent = '';
  el.dialogo.showModal();

  return new Promise((resolve) => {
    el.dialogo.onclose = () => {
      const ok = el.dialogo.returnValue === 'ok';
      const senha = el.dialogoCampo.value;
      el.dialogoCampo.value = '';
      el.dialogoConfirma.value = '';
      resolve(ok ? senha : null);
    };
  });
}

el.dialogoOk.addEventListener('click', (e) => {
  if (!el.dialogoConfirma.hidden && el.dialogoCampo.value !== el.dialogoConfirma.value) {
    e.preventDefault();
    el.dialogoErro.textContent = 'As senhas não conferem.';
  }
});

function renovarTimerCofre() {
  clearTimeout(timerCofre);
  timerCofre = setTimeout(trancarCofre, TRANCAR_APOS_MS);
}

function trancarCofre() {
  cofre = null;
  clearTimeout(timerCofre);
  el.cofre.textContent = '🔒 Cofre trancado';
  el.cofre.classList.remove('aberto');
  desenharItens();
}

/** Devolve o cofre aberto, pedindo a senha mestra se preciso. null se o usuário cancelar. */
async function obterCofre() {
  if (cofre) {
    renovarTimerCofre();
    return cofre;
  }
  const { conteudo } = await api('/api/cofre');
  const criando = !conteudo;
  for (;;) {
    const senha = await pedirSenhaMestra({ criando });
    if (senha === null) return null;
    try {
      cofre = criando ? await Cofre.criar(senha) : await Cofre.abrir(senha, conteudo);
      break;
    } catch (erro) {
      if (!(erro instanceof ErroCofre)) throw erro;
      mostrarStatus(erro.message);
    }
  }
  mostrarStatus('');
  if (criando) await gravarCofre();
  el.cofre.textContent = '🔓 Trancar cofre';
  el.cofre.classList.add('aberto');
  renovarTimerCofre();
  desenharItens();
  return cofre;
}

async function gravarCofre() {
  const { github } = await api('/api/cofre', { method: 'PUT', body: JSON.stringify({ conteudo: await cofre.exportar() }) });
  return github;
}

async function senhaDoCofre(nome) {
  const aberto = await obterCofre();
  if (!aberto) return null;
  try {
    return aberto.ler(nome);
  } catch (erro) {
    mostrarStatus(erro.message);
    return null;
  }
}

async function guardarNoCofre(item) {
  const aberto = await obterCofre();
  if (!aberto) return;
  const sugestao = atual || 'senha';
  const nome = prompt('Nome desta senha no cofre (ex.: github, banco, email-trabalho):', sugestao)?.trim();
  if (!nome) return;
  if (aberto.tem(nome) && !confirm(`Já existe "${nome}" no cofre. Substituir?`)) return;
  try {
    aberto.guardar(nome, item.valor);
  } catch (erro) {
    mostrarStatus(erro.message);
    return;
  }
  await gravarCofre();
  el.texto.value = trocarPorReferencia(el.texto.value, item.linha, nome);
  desenharItens();
  await salvar();
}

el.cofre.addEventListener('click', () => (cofre ? trancarCofre() : obterCofre()));

// --- Itens copiáveis -----------------------------------------------------

function botao(rotulo, acao) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = rotulo;
  b.addEventListener('click', acao);
  return b;
}

function desenharItens() {
  const itens = extrairItens(el.texto.value);
  el.itens.replaceChildren();
  if (!itens.length) {
    const li = document.createElement('li');
    li.className = 'vazio';
    li.textContent = 'Nenhum item marcado com link:, login: ou senha:';
    el.itens.append(li);
    return;
  }
  for (const item of itens) {
    const li = document.createElement('li');
    li.className = 'item';

    const tipo = document.createElement('span');
    tipo.className = 'tipo';
    tipo.textContent = item.tipo;

    const valor = document.createElement('span');
    valor.className = 'valor';
    li.append(tipo, valor);

    if (item.tipo === 'senha' && item.cofre) {
      valor.textContent = MASCARA;
      valor.title = `Cofre: ${item.cofre}`;
      const ver = botao('Ver', async () => {
        if (valor.textContent !== MASCARA) {
          valor.textContent = MASCARA;
          ver.textContent = 'Ver';
          return;
        }
        const senha = await senhaDoCofre(item.cofre);
        if (senha === null) return;
        valor.textContent = senha;
        ver.textContent = 'Ocultar';
      });
      li.append(ver, botao('Copiar', async () => {
        const senha = await senhaDoCofre(item.cofre);
        if (senha !== null) await copiar(senha);
      }));
    } else if (item.tipo === 'senha') {
      li.classList.add('fora-do-cofre');
      valor.textContent = MASCARA;
      const alerta = document.createElement('span');
      alerta.className = 'alerta';
      alerta.textContent = 'fora do cofre';
      li.append(alerta, botao('Guardar no cofre', () => guardarNoCofre(item)), botao('Copiar', () => copiar(item.valor)));
    } else {
      valor.textContent = item.valor;
      valor.title = item.valor;
      if (item.tipo === 'link' && /^https?:\/\//i.test(item.valor)) {
        const abrir = document.createElement('a');
        abrir.href = item.valor;
        abrir.target = '_blank';
        abrir.rel = 'noopener noreferrer';
        abrir.textContent = '↗';
        abrir.title = 'Abrir link';
        li.append(abrir);
      }
      li.append(botao('Copiar', () => copiar(item.valor)));
    }
    el.itens.append(li);
  }
}

// --- Notas ---------------------------------------------------------------

async function carregarLista() {
  const notas = await api('/api/notas');
  el.lista.replaceChildren(...notas.map(({ nome }) => {
    const li = document.createElement('li');
    const b = botao(nome, () => abrir(nome));
    b.setAttribute('aria-current', String(nome === atual));
    li.append(b);
    return li;
  }));
}

async function abrir(nome) {
  if (alterada() && !confirm('Há alterações não salvas. Descartar?')) return;
  const { conteudo } = await api(`/api/notas/${encodeURIComponent(nome)}`);
  atual = nome;
  salvo = conteudo;
  el.texto.value = conteudo;
  el.texto.disabled = false;
  el.titulo.textContent = `${nome}.md`;
  el.salvar.disabled = true;
  el.apagar.disabled = false;
  mostrarStatus('');
  desenharItens();
  await carregarLista();
  el.texto.focus();
}

async function salvar() {
  if (!alterada()) return;
  const conteudo = el.texto.value;
  mostrarStatus('Salvando…');
  try {
    const { github } = await api(`/api/notas/${encodeURIComponent(atual)}`, {
      method: 'PUT',
      body: JSON.stringify({ conteudo }),
    });
    salvo = conteudo;
    el.salvar.disabled = !alterada();
    mostrarStatus(github.enviada ? 'Salvo e enviado ao GitHub' : `Salvo no notebook. ${github.motivo}`);
  } catch (erro) {
    mostrarStatus(`Erro ao salvar: ${erro.message}`);
  }
}

el.texto.addEventListener('input', () => {
  el.salvar.disabled = !alterada();
  mostrarStatus(alterada() ? 'Não salvo' : '');
  desenharItens();
});

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    salvar();
  }
});

window.addEventListener('beforeunload', (e) => {
  if (alterada()) e.preventDefault();
});

el.salvar.addEventListener('click', salvar);

el.nova.addEventListener('click', async () => {
  const titulo = prompt('Nome da nota:');
  if (!titulo) return;
  try {
    const { nome } = await api('/api/notas', { method: 'POST', body: JSON.stringify({ titulo }) });
    await abrir(nome);
  } catch (erro) {
    mostrarStatus(erro.message);
  }
});

el.apagar.addEventListener('click', async () => {
  if (!atual || !confirm(`Apagar a nota "${atual}"? (as senhas no cofre continuam lá)`)) return;
  await api(`/api/notas/${encodeURIComponent(atual)}`, { method: 'DELETE' });
  atual = null;
  salvo = '';
  el.texto.value = '';
  el.texto.disabled = true;
  el.titulo.textContent = 'Escolha ou crie uma nota';
  el.apagar.disabled = true;
  el.salvar.disabled = true;
  desenharItens();
  await carregarLista();
});

el.sair.addEventListener('click', async () => {
  trancarCofre();
  await api('/api/logout', { method: 'POST' });
  location.href = '/login.html';
});

if (!window.isSecureContext) {
  el.cofre.disabled = true;
  el.cofre.title = 'O cofre precisa de HTTPS ou localhost (a criptografia do navegador fica desligada em HTTP pela rede).';
}

desenharItens();
carregarLista().catch((erro) => mostrarStatus(erro.message));
