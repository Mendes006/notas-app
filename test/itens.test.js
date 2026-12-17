import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extrairItens, temSenha, trocarPorReferencia } from '../public/js/itens.js';

test('acha link, login e senha marcados', () => {
  const texto = 'Conta do GitHub\nlink: https://github.com\nLogin: mendes\n  senha:  s3gr3do  \ntexto solto';
  assert.deepEqual(extrairItens(texto), [
    { tipo: 'link', valor: 'https://github.com', linha: 2 },
    { tipo: 'login', valor: 'mendes', linha: 3 },
    { tipo: 'senha', valor: 's3gr3do', linha: 4 },
  ]);
});

test('ignora linhas sem marcação ou sem valor', () => {
  assert.deepEqual(extrairItens('meu link: x\nsenha:\nlinks: y'), []);
});

test('aceita valor com dois-pontos e quebras de linha do Windows', () => {
  assert.deepEqual(extrairItens('link: https://a.com:8080/x\r\nlogin: a:b'), [
    { tipo: 'link', valor: 'https://a.com:8080/x', linha: 1 },
    { tipo: 'login', valor: 'a:b', linha: 2 },
  ]);
});

test('temSenha', () => {
  assert.equal(temSenha('login: x'), false);
  assert.equal(temSenha('login: x\nsenha: y'), true);
});

test('senha com referência ao cofre não conta como texto puro', () => {
  const [item] = extrairItens('senha: {{github}}');
  assert.equal(item.cofre, 'github');
  assert.equal(temSenha('senha: {{github}}'), false);
  assert.equal(temSenha('senha: {{github}}\nsenha: puro'), true);
});

test('trocarPorReferencia troca só a linha certa', () => {
  const texto = 'GitHub\r\n  Senha: abc\r\nsenha: outra';
  assert.equal(trocarPorReferencia(texto, 2, 'github'), 'GitHub\r\n  Senha: {{github}}\r\nsenha: outra');
});
