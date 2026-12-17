# notas-app

App de notas no estilo Bloco de Notas, com cópia em um clique. Roda no Chrome, servido por um servidor Node pequeno (sem dependências) num notebook de casa. As notas são arquivos `.md` e podem ser enviadas a um repositório privado no GitHub.

## Como marcar itens copiáveis

Numa nota, qualquer linha neste formato ganha um botão de copiar na coluna da direita:

```
link: https://github.com
login: meu-usuario
senha: ********
```

## Cofre de senhas

Senhas não ficam no texto da nota. Ao lado de uma linha `senha: texto` aparece **Guardar no cofre**: a senha vai para o `cofre.enc` e a linha vira `senha: {{github}}`.

- O cofre é criptografado **no navegador** (AES-256-GCM, chave derivada da senha mestra com PBKDF2-SHA256, 600 mil iterações). O servidor e o GitHub só recebem o `cofre.enc` já cifrado.
- A senha mestra é separada da senha de acesso e não é guardada em lugar nenhum. Esqueceu, perdeu as senhas do cofre.
- O cofre tranca sozinho após 10 minutos sem uso, ou pelo botão.
- **Notas com senha em texto puro não são enviadas ao GitHub.**
- A criptografia do navegador (Web Crypto) só funciona em HTTPS ou `localhost`. Acessando por `http://IP`, o cofre fica desligado.

## Rodando

Requer Node 20 ou mais novo.

```bash
cp .env.example .env
npm run gerar-hash      # cria a senha de acesso; cole a linha no .env
npm start               # http://127.0.0.1:3000
npm test
```

## Acesso de outros aparelhos (Tailscale)

O servidor fica só em `127.0.0.1` (padrão do `.env`) e o Tailscale publica ele com HTTPS para os seus aparelhos, em casa ou fora. HTTPS é obrigatório para o cofre e para a cópia moderna funcionarem.

1. Instale o Tailscale no notebook e nos PCs/celular, todos na mesma conta.
2. No painel do Tailscale, em DNS, deixe o MagicDNS ligado e habilite os certificados HTTPS.
3. No notebook (terminal como Administrador no Windows):
   ```bash
   npm start
   tailscale serve --bg 3000
   ```
4. Abra no Chrome o endereço `https://<nome-do-notebook>.<sua-tailnet>.ts.net` que o comando mostra.

Para parar de publicar: `tailscale serve off`. Não use `tailscale funnel`, que abre para a internet inteira.

## GitHub

Preencha `GITHUB_TOKEN` (token fine-grained com Contents: Read and write só no repositório das notas) e `GITHUB_REPO`. Cada vez que você salva, a nota é enviada como um commit.

## Estrutura

```
server.js            inicia o servidor
src/app.js           rotas HTTP e API
src/notas.js         leitura e escrita dos .md
src/acesso.js        senha de acesso (scrypt) e sessões
src/github.js        envio ao GitHub pela API
src/cofre-arquivo.js guarda o cofre.enc (o servidor não abre)
src/config.js        leitura do .env
public/              página (HTML, CSS, JS puro)
public/js/cofre.js   criptografia do cofre (navegador)
public/js/itens.js   extração dos itens copiáveis (usado no navegador e no servidor)
test/                testes com node --test
```
