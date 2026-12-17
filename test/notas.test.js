import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarRepositorioNotas, paraNome, validarNome } from '../src/notas.js';

test('paraNome gera nome de arquivo seguro', () => {
  assert.equal(paraNome('Minhas Senhas do Trabalho!'), 'minhas-senhas-do-trabalho');
  assert.equal(paraNome('  Ação & Função  '), 'acao-funcao');
  assert.equal(paraNome('../../etc'), 'etc');
});

test('validarNome barra caminhos', () => {
  for (const nome of ['../x', 'a/b', '', 'A', '-x']) {
    assert.throws(() => validarNome(nome), { status: 400 });
  }
});

test('salva, lista, lê e apaga', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'notas-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const notas = criarRepositorioNotas(join(dir, 'sub'));

  assert.deepEqual(await notas.listar(), []);
  await notas.salvar('b', 'segunda');
  await notas.salvar('a', 'primeira');
  assert.deepEqual((await notas.listar()).map((n) => n.nome), ['a', 'b']);
  assert.equal(await notas.ler('a'), 'primeira');
  await notas.apagar('a');
  await assert.rejects(notas.ler('a'), { status: 404 });
});
