import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarSincronizador } from '../src/github.js';

const config = { token: 't', repo: 'dono/minhas-notas', branch: 'main', pasta: 'notas' };

function fetchFalso(respostas) {
  const chamadas = [];
  const fn = async (url, opcoes = {}) => {
    chamadas.push({ url, ...opcoes });
    const [status, corpo] = respostas.shift();
    return { status, ok: status < 300, json: async () => corpo };
  };
  return { fn, chamadas };
}

test('não envia nota que tem senha', async () => {
  const { fn, chamadas } = fetchFalso([]);
  const r = await criarSincronizador(config, fn).enviar('contas', 'login: a\nsenha: b');
  assert.equal(r.enviada, false);
  assert.equal(chamadas.length, 0);
});

test('cria nota nova sem sha', async () => {
  const { fn, chamadas } = fetchFalso([[404, {}], [201, {}]]);
  const r = await criarSincronizador(config, fn).enviar('links', 'link: https://x.com');
  assert.equal(r.enviada, true);
  assert.equal(chamadas[1].url, 'https://api.github.com/repos/dono/minhas-notas/contents/notas/links.md');
  const corpo = JSON.parse(chamadas[1].body);
  assert.equal(corpo.sha, undefined);
  assert.equal(Buffer.from(corpo.content, 'base64').toString(), 'link: https://x.com');
});

test('atualiza nota existente com sha', async () => {
  const { fn, chamadas } = fetchFalso([[200, { sha: 'abc' }], [200, {}]]);
  await criarSincronizador(config, fn).enviar('links', 'x');
  assert.equal(JSON.parse(chamadas[1].body).sha, 'abc');
  assert.match(JSON.parse(chamadas[1].body).message, /^Atualiza/);
});

test('erro do GitHub vira exceção', async () => {
  const { fn } = fetchFalso([[404, {}], [403, {}]]);
  await assert.rejects(criarSincronizador(config, fn).enviar('x', 'y'), /403/);
});

test('envia nota com senha só por referência ao cofre', async () => {
  const { fn } = fetchFalso([[404, {}], [201, {}]]);
  const r = await criarSincronizador(config, fn).enviar('contas', 'login: a\nsenha: {{github}}');
  assert.equal(r.enviada, true);
});

test('envia o cofre na raiz do repositório', async () => {
  const { fn, chamadas } = fetchFalso([[404, {}], [201, {}]]);
  await criarSincronizador(config, fn).enviarCofre('{"v":1}');
  assert.equal(chamadas[1].url, 'https://api.github.com/repos/dono/minhas-notas/contents/cofre.enc');
  assert.equal(JSON.parse(chamadas[1].body).message, 'Cria cofre');
});
