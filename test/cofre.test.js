import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cofre, ErroCofre } from '../public/js/cofre.js';
import { validarCofre } from '../src/cofre-arquivo.js';

const ITER = 100_000; // menor que o padrão só para o teste ser rápido

test('guarda, exporta e reabre com a senha mestra', async () => {
  const cofre = await Cofre.criar('senha-mestra-123', ITER);
  cofre.guardar('github', 's3gr3do');
  const arquivo = await cofre.exportar();

  assert.doesNotMatch(arquivo, /s3gr3do|github|senha-mestra/);
  assert.equal(validarCofre(arquivo), arquivo);

  const reaberto = await Cofre.abrir('senha-mestra-123', arquivo);
  assert.equal(reaberto.ler('github'), 's3gr3do');
  assert.deepEqual(reaberto.nomes(), ['github']);
});

test('senha mestra errada falha', async () => {
  const cofre = await Cofre.criar('senha-mestra-123', ITER);
  const arquivo = await cofre.exportar();
  await assert.rejects(Cofre.abrir('outra-senha', arquivo), ErroCofre);
});

test('cada exportação usa IV novo', async () => {
  const cofre = await Cofre.criar('senha-mestra-123', ITER);
  const a = JSON.parse(await cofre.exportar());
  const b = JSON.parse(await cofre.exportar());
  assert.notEqual(a.iv, b.iv);
  assert.equal(a.kdf.sal, b.kdf.sal);
});

test('arquivo adulterado falha', async () => {
  const cofre = await Cofre.criar('senha-mestra-123', ITER);
  cofre.guardar('x', 'y');
  const dados = JSON.parse(await cofre.exportar());
  const bytes = Buffer.from(dados.dados, 'base64');
  bytes[0] ^= 1;
  dados.dados = bytes.toString('base64');
  await assert.rejects(Cofre.abrir('senha-mestra-123', dados), /incorreta/);
});

test('regras de nome e senha mestra', async () => {
  await assert.rejects(Cofre.criar('curta'), ErroCofre);
  const cofre = await Cofre.criar('senha-mestra-123', ITER);
  assert.throws(() => cofre.guardar('com espaço', 'x'), ErroCofre);
  assert.throws(() => cofre.ler('nao-existe'), ErroCofre);
});

test('servidor recusa cofre em texto puro ou malformado', () => {
  for (const ruim of ['{}', 'x', '{"github":"s3gr3do"}',
    JSON.stringify({ v: 1, kdf: { alg: 'PBKDF2-SHA256', iteracoes: 1000, sal: 'AA==' }, iv: 'AA==', dados: 'AA==' })]) {
    assert.throws(() => validarCofre(ruim), { status: 400 });
  }
});
