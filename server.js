import { carregarConfig } from './src/config.js';
import { criarApp } from './src/app.js';
import { criarRepositorioNotas } from './src/notas.js';
import { criarSessoes } from './src/acesso.js';
import { criarSincronizador } from './src/github.js';
import { criarArquivoCofre } from './src/cofre-arquivo.js';

const config = carregarConfig();

if (!config.acessoHash) {
  console.error('Falta ACESSO_HASH no .env. Rode "npm run gerar-hash" e cole a linha no .env.');
  process.exit(1);
}

const app = criarApp({
  notas: criarRepositorioNotas(config.notasDir),
  cofre: criarArquivoCofre(config.cofreArquivo),
  sessoes: criarSessoes(),
  acessoHash: config.acessoHash,
  github: config.github && criarSincronizador(config.github),
});

app.listen(config.porta, config.host, () => {
  console.log(`Notas rodando em http://${config.host}:${config.porta}`);
  console.log(`Arquivos em ${config.notasDir}`);
  console.log(config.github ? `Enviando ao GitHub: ${config.github.repo}` : 'GitHub não configurado: notas só no notebook.');
});
