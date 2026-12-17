import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarApp } from '../src/app.js';
import { criarRepositorioNotas } from '../src/notas.js';
import { criarSessoes, gerarHash } from '../src/acesso.js';
import { criarArquivoCofre } from '../src/cofre-arquivo.js';
import { Cofre } from '../public/js/cofre.js';

let servidor, base, dir, cookie;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'notas-app-'));
  servidor = criarApp({
    notas: criarRepositorioNotas(dir),
    cofre: criarArquivoCofre(join(dir, 'cofre.enc')),
    sessoes: criarSessoes(),
    acessoHash: await gerarHash('senha-de-teste'),
    github: null,
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  servidor.close();
  await rm(dir, { recursive: true, force: true });
});

const req = (caminho, opcoes = {}) => fetch(base + caminho, {
  redirect: 'manual',
  ...opcoes,
  headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }), ...opcoes.headers },
});

test('sem login, API dá 401 e página redireciona', async () => {
  assert.equal((await req('/api/notas')).status, 401);
  const pagina = await req('/');
  assert.equal(pagina.status, 302);
  assert.equal(pagina.headers.get('location'), '/login.html');
  assert.equal((await req('/login.html')).status, 200);
});

test('senha errada é recusada', async () => {
  const r = await req('/api/login', { method: 'POST', body: JSON.stringify({ senha: 'errada' }) });
  assert.equal(r.status, 401);
});

test('login, cria, salva, lê e apaga nota', async () => {
  const login = await req('/api/login', { method: 'POST', body: JSON.stringify({ senha: 'senha-de-teste' }) });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  cookie = setCookie.split(';')[0];

  const criada = await req('/api/notas', { method: 'POST', body: JSON.stringify({ titulo: 'Contas Úteis' }) });
  assert.equal(criada.status, 201);
  assert.deepEqual(await criada.json(), { nome: 'contas-uteis' });

  const repetida = await req('/api/notas', { method: 'POST', body: JSON.stringify({ titulo: 'contas uteis' }) });
  assert.equal(repetida.status, 409);

  const salva = await req('/api/notas/contas-uteis', { method: 'PUT', body: JSON.stringify({ conteudo: 'link: https://x.com' }) });
  assert.equal(salva.status, 200);
  assert.equal((await salva.json()).github.enviada, false);

  const lida = await (await req('/api/notas/contas-uteis')).json();
  assert.equal(lida.conteudo, 'link: https://x.com');

  assert.equal((await req('/api/notas/..%2Fsegredo')).status, 400);
  assert.equal((await req('/api/notas/contas-uteis', { method: 'DELETE' })).status, 200);
  assert.equal((await req('/api/notas/contas-uteis')).status, 404);
});

test('serve a página e o módulo compartilhado', async () => {
  const pagina = await req('/');
  assert.equal(pagina.status, 200);
  assert.match(pagina.headers.get('content-type'), /text\/html/);
  const modulo = await req('/js/itens.js');
  assert.match(modulo.headers.get('content-type'), /javascript/);
});

test('cofre: começa vazio, guarda só criptografado', async () => {
  assert.deepEqual(await (await req('/api/cofre')).json(), { conteudo: null });
  assert.equal((await req('/api/cofre', { method: 'PUT', body: JSON.stringify({ conteudo: '{"github":"puro"}' }) })).status, 400);

  const cofre = await Cofre.criar('senha-mestra-123', 100_000);
  cofre.guardar('github', 's3gr3do');
  const conteudo = await cofre.exportar();
  const r = await req('/api/cofre', { method: 'PUT', body: JSON.stringify({ conteudo }) });
  assert.equal(r.status, 200);
  assert.equal((await (await req('/api/cofre')).json()).conteudo, conteudo);
});

test('logout encerra a sessão', async () => {
  assert.equal((await req('/api/logout', { method: 'POST' })).status, 200);
  assert.equal((await req('/api/notas')).status, 401);
});
