// Uso: npm run gerar-hash
// Pede a senha de acesso e mostra a linha para colar no .env.
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { gerarHash } from '../src/acesso.js';

const rl = createInterface({ input: stdin, output: stdout });
const senha = await rl.question('Senha de acesso: ');
rl.close();
if (senha.length < 8) {
  console.error('Use pelo menos 8 caracteres.');
  process.exit(1);
}
console.log(`\nCole no .env:\nACESSO_HASH=${await gerarHash(senha)}`);
