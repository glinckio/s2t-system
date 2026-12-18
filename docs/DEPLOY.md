# Deploy e operação

Tudo roda na **VPS da Hetzner (`2.29.32.232`), dedicada ao S2T**: produção e staging lado a lado,
cada um com seu banco, suas fotos e seu backup. O Caddy recebe tudo nas portas 80/443 e cuida do
HTTPS sozinho (certificados Let's Encrypt, renovados automaticamente).

```
navegador ──https──▶ Caddy ─┬─ /api, /socket.io, /health/ready ─▶ API (NestJS)
                            ├─ /s2t-media ───────────────────────▶ Garage (fotos)
                            └─ resto ────────────────────────────▶ site (Next.js)
```

| Ambiente | Endereço                                 |
| -------- | ---------------------------------------- |
| Produção | https://s2t.2-29-32-232.sslip.io         |
| Staging  | https://staging.s2t.2-29-32-232.sslip.io |

Arquivos: `infra/edge` (Caddy, compartilhado), `infra/app` (um ambiente), `infra/deploy.sh`,
`.github/workflows/deploy.yml`.

## Como o deploy acontece

**Todo merge na `main` vai para o ar sozinho:**

1. O CI roda (lint, testes, e2e, teste no navegador, imagens Docker).
2. Se passou, o workflow **Deploy** constrói as imagens e publica no GitHub (GHCR), marcadas com o
   commit (ex.: `s2t-api:3f9c2a1b7d40`).
3. **Staging**: o GitHub entra na VPS por SSH, atualiza os arquivos de `infra/`, baixa as imagens,
   faz backup do banco, roda as migrações e confere `/health/ready`.
4. **Produção**: o mesmo, logo depois de staging dar certo.

A VPS não precisa acessar o repositório nem construir nada: só baixa as imagens prontas.

- **Aprovação antes da produção (opcional):** GitHub → Settings → Environments → `production` →
  _Required reviewers_. A produção passa a esperar um clique seu depois de staging.
- **Rodar de novo na mão:** Actions → Deploy → _Run workflow_ (usa o último commit da `main`).
- **Voltar uma versão:** Actions → abra o Deploy da versão boa → _Re-run all jobs_. Ou, na VPS:
  `/srv/s2t/app/infra/deploy.sh prod <tag-antiga>` (as tags ficam no GHCR).

## 1. Servidor (só na primeira vez)

- VPS **Ubuntu** com 4 vCPU e 8 GB de RAM. Deixe os **backups automáticos** da Hetzner ligados
  (cópia do servidor inteiro, com as fotos).

Como `root` na VPS (já feito na configuração inicial):

```bash
curl -fsSL https://get.docker.com | sh          # se o Docker não estiver instalado
adduser --disabled-password --gecos "" deploy   # usuário só para o deploy do GitHub
usermod -aG docker deploy
mkdir -p /srv/s2t/app /srv/s2t/backups && chown -R deploy:deploy /srv/s2t
mkdir -p /srv/edge-sites                         # sites de outros projetos (ver abaixo)
```

**Chave SSH do GitHub** (no seu computador, uma chave só para isso):

```bash
ssh-keygen -t ed25519 -f s2t-deploy -C "github-actions-deploy" -N ""
```

Copie o conteúdo de `s2t-deploy.pub` para `/home/deploy/.ssh/authorized_keys` na VPS
(`mkdir -p /home/deploy/.ssh`, cole a linha, depois `chown -R deploy:deploy /home/deploy/.ssh`
e `chmod 600 /home/deploy/.ssh/authorized_keys`).

## 2. Endereços

Sem domínio próprio, use o **sslip.io** (gratuito, aponta para o IP do servidor e aceita HTTPS):

| Ambiente | Endereço (troque pelo IP do servidor, com hífens) |
| -------- | ------------------------------------------------- |
| Produção | `s2t.203-0-113-10.sslip.io`                       |
| Staging  | `staging.s2t.203-0-113-10.sslip.io`               |

Com domínio próprio depois: crie registros DNS `A` para o IP, troque os endereços nos `.env` da VPS
e nas variáveis do GitHub, e rode o deploy de novo.

## 3. Configuração (só na primeira vez)

### Na VPS (como `deploy`): segredos de cada ambiente

Crie os arquivos a partir dos exemplos do repositório (`infra/edge/.env.example` e
`infra/app/.env.example`):

```
/srv/s2t/app/infra/edge/.env          # PROD_HOST, STAGING_HOST
/srv/s2t/app/infra/app/.env.prod      # STACK=prod
/srv/s2t/app/infra/app/.env.staging   # STACK=staging, PUBLIC_HOST de staging
```

- Segredos: um valor diferente para cada campo e para cada ambiente — `openssl rand -hex 32`.
- `S3_ACCESS_KEY_ID`: `echo "GK$(openssl rand -hex 12)"`.
- **Turnstile** (anti-robô da inscrição): crie um widget em dash.cloudflare.com → Turnstile com os
  dois endereços; a chave do site e a secreta vão nos dois `.env`.
- **Sentry** (opcional): dois projetos (Node e Next.js) em sentry.io; DSNs em `SENTRY_DSN` e `WEB_SENTRY_DSN`.

Esses arquivos ficam só na VPS: nunca vão para o git nem para o GitHub, e o deploy não mexe neles.

### WhatsApp: Pix e comprovantes (opcional)

Desligado enquanto `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` e `EVOLUTION_INSTANCE` estiverem vazias.
O servidor de WhatsApp (Evolution API) roda no próprio stack, no serviço `evolution`, ligado pelo
perfil `whatsapp`. Ele não abre porta para a internet: só a API fala com ele, em
`http://evolution:8080`. As tabelas dele ficam no schema `evolution` do banco do app, então o dump
diário guarda também a sessão do WhatsApp. Conversas, contatos e mensagens não são guardados.

Para ligar em um ambiente:

1. No `.env.prod` (ou `.env.staging`) da VPS, preencha:

   ```bash
   COMPOSE_PROFILES=whatsapp
   EVOLUTION_API_URL=http://evolution:8080
   EVOLUTION_API_KEY=<openssl rand -hex 32>     # vira também a chave do servidor Evolution
   EVOLUTION_INSTANCE=s2t
   EVOLUTION_WEBHOOK_TOKEN=<openssl rand -hex 24> # só para ler comprovantes das aulas
   ```

   Para os comprovantes, preencha também:
   - `ANTHROPIC_API_KEY` (console.anthropic.com → API Keys). Sem ela, os comprovantes ficam guardados
     e esperam conferência manual.
   - `PIX_RECEIVER_NAMES` (seu nome como aparece no comprovante) e/ou `PIX_RECEIVER_KEYS` (sua chave
     Pix), separados por vírgula.

   O deploy recusa `COMPOSE_PROFILES=whatsapp` sem uma `EVOLUTION_API_KEY` de 32+ caracteres.

2. Aplique sem esperar um deploy (o `.env` só é lido quando o container é recriado). As imagens do
   app vêm do GHCR com a tag do último deploy; a do Evolution vem do Docker Hub:

   ```bash
   cd /srv/s2t/app
   export IMAGE_REGISTRY=ghcr.io/glinckio
   export IMAGE_TAG=$(docker inspect -f '{{.Config.Image}}' s2t-prod-api-1 | cut -d: -f2)
   docker compose -f infra/app/docker-compose.yml --env-file infra/app/.env.prod -p s2t-prod up -d --no-build
   ```

   Sem `IMAGE_REGISTRY`/`IMAGE_TAG` e `--no-build`, o Compose tenta montar as imagens a partir do
   código, que não existe na VPS (`lstat /srv/s2t/app/apps: no such file or directory`).

3. No painel, em **Integrações → WhatsApp**, clique em _Conectar_ e leia o QR code no celular
   (WhatsApp → Aparelhos conectados). Com `EVOLUTION_WEBHOOK_TOKEN` preenchido, o webhook dos
   comprovantes (`https://<PUBLIC_HOST>/api/webhooks/evolution?token=…`, evento `MESSAGES_UPSERT`)
   é cadastrado sozinho na instância.

Se a sessão cair (celular trocado, WhatsApp desconectado), basta conectar de novo pelo mesmo botão.
Para usar um Evolution de fora em vez do serviço do stack, deixe `COMPOSE_PROFILES` vazio e aponte
`EVOLUTION_API_URL` para ele; a chave é a `AUTHENTICATION_API_KEY` daquele servidor.

Só arquivos enviados do WhatsApp cadastrado de um aluno ativo são lidos. Os comprovantes ficam no
mesmo bucket das fotos, em `receipts/`, mas o Caddy bloqueia o acesso público a essa pasta: só a
tela de Alunos (admin) mostra os arquivos.

### Pix pelo Mercado Pago (opcional)

Desligado enquanto `MERCADOPAGO_ACCESS_TOKEN` estiver vazio: as inscrições mostram só o texto de
instruções de pagamento do torneio. Ligado, cada inscrição numa categoria com valor de inscrição
recebe um Pix na tela final, enviado também por WhatsApp (só o código copia e cola) e por e-mail (se
o atleta informou um). Pago o Pix, o Mercado Pago avisa pelo webhook, o time é confirmado sozinho e a
tela do atleta mostra a confirmação na hora. Em **Cobranças** (admin) dá para gerar Pix avulsos.

1. No Mercado Pago, em _Suas integrações_ → sua aplicação → _Credenciais de produção_, copie o
   _Access Token_ para `MERCADOPAGO_ACCESS_TOKEN` (use as credenciais de teste no staging).
2. `MERCADOPAGO_PAYER_EMAIL`: e-mail usado como pagador quando o atleta não informou um (o Mercado
   Pago exige um), por exemplo o e-mail da organização.
3. Em _Webhooks_ → _Configurar notificações_, cadastre `https://<PROD_HOST>/api/webhooks/mercadopago`
   com o evento **Order (Mercado Pago)** e copie a _assinatura secreta_ para
   `MERCADOPAGO_WEBHOOK_SECRET` (obrigatória: o pagamento só é confirmado pelo webhook). A
   integração usa a API de Orders (`/v1/orders`), não a de Payments.
4. Recrie os containers como no passo 2 da seção anterior (WhatsApp).

**Teste sem gastar nada** (credenciais de teste, webhook de teste apontando para o staging): faça
uma inscrição com o nome do responsável **APRO** (ex.: "APRO Silva"). O Mercado Pago aprova o Pix de
teste sozinho, envia o webhook e o time é confirmado. Com outro nome o Pix de teste fica pendente
até expirar.

O WhatsApp e o e-mail que enviam o Pix são configurados no painel, em **Integrações**:

- **WhatsApp**: ligue o servidor como na seção _WhatsApp: Pix e comprovantes_, clique em
  _Conectar_ e leia o QR code no celular (WhatsApp → Aparelhos conectados).
- **E-mail**: SMTP (ex.: Gmail `smtp.gmail.com`, porta 587, com senha de app) ou Resend (chave de
  API, com o domínio do remetente verificado). A senha/chave fica cifrada no banco com uma chave
  derivada de `JWT_ACCESS_SECRET`: se trocar esse segredo, digite a senha de novo.

### No GitHub: acesso à VPS

Settings → Secrets and variables → Actions:

| Tipo     | Nome                     | Valor                                                        |
| -------- | ------------------------ | ------------------------------------------------------------ |
| Secret   | `DEPLOY_SSH_HOST`        | IP da VPS                                                    |
| Secret   | `DEPLOY_SSH_USER`        | `deploy`                                                     |
| Secret   | `DEPLOY_SSH_KEY`         | conteúdo do arquivo `s2t-deploy` (a chave privada)           |
| Secret   | `DEPLOY_SSH_KNOWN_HOSTS` | saída de `ssh-keyscan -t ed25519 <IP-da-VPS>`                |
| Variable | `PROD_HOST`              | endereço de produção (ex.: `s2t.203-0-113-10.sslip.io`)      |
| Variable | `STAGING_HOST`           | endereço de staging                                          |
| Variable | `TURNSTILE_SITE_KEY`     | chave do site do Turnstile (é pública; vai embutida no site) |
| Variable | `WEB_SENTRY_DSN`         | opcional                                                     |

Depois de copiar a chave privada para o GitHub, apague o arquivo `s2t-deploy` do seu computador.

Crie também os ambientes `staging` e `production` em Settings → Environments. Em cada um, cadastre
o primeiro organizador (o deploy cria a conta se esse e-mail ainda não existir; uma conta que já
existe, e a senha dela, nunca são alteradas):

| Tipo     | Nome             | Valor                                         |
| -------- | ---------------- | --------------------------------------------- |
| Secret   | `ADMIN_EMAIL`    | e-mail de login do organizador                |
| Secret   | `ADMIN_PASSWORD` | senha (mín. 8 caracteres)                     |
| Variable | `ADMIN_NAME`     | opcional, nome exibido (padrão "Organizador") |

### Primeiro deploy

Faça um merge na `main` (ou Actions → Deploy → _Run workflow_). Com os secrets acima, o organizador
é criado no próprio deploy. Para criar outro organizador ou trocar a senha de um existente, na VPS:

```bash
cd /srv/s2t/app
docker compose -f infra/app/docker-compose.yml --env-file infra/app/.env.prod -p s2t-prod   exec api node dist/cli/create-admin.js voce@email.com "Seu Nome"
```

A senha é pedida sem aparecer na tela. Os mesários são criados depois pelo painel (Usuários).

## 4. Outros projetos na mesma VPS

O Caddy do S2T também publica sites de outros projetos: ele importa `/srv/edge-sites/*.caddy`
(montado em `/etc/caddy/sites`). Essa pasta fica fora do repositório e o deploy do S2T não mexe nela.

1. Crie `/srv/edge-sites/<nome>.caddy` com o bloco do site (ex.: `bot.exemplo.com { reverse_proxy bot:8080 }`).
2. No compose do outro projeto, coloque o serviço na rede externa `s2t-edge`
   (`networks: { edge: { external: true, name: s2t-edge } }`).
3. Recarregue o Caddy: `docker exec s2t-edge-caddy-1 caddy reload --config /etc/caddy/Caddyfile`.

## 5. Monitoramento

- **Disponibilidade:** cadastre `https://<endereço>/health/ready` num monitor gratuito
  (UptimeRobot, Better Stack), checando a cada 1 minuto, com alerta no celular/e-mail.
  Responde 503 quando o banco cai.
- **Erros:** alertas do Sentry por e-mail.
- **Logs:** `docker compose ... -p s2t-prod logs -f api` (JSON, uma linha por evento).

## 6. Backups

- O serviço `backup` grava um dump do banco **todo dia às 5h** em `BACKUP_DIR/<ambiente>`,
  guardando 14 dias. O deploy também faz um antes de migrar.
- Dump na hora: `docker compose ... -p s2t-prod exec backup sh /backup.sh now`.
- **Cópia fora do servidor:** baixe os dumps periodicamente para outro lugar
  (`scp`, ou `rclone` para Google Drive / Backblaze). Os snapshots do provedor cobrem as fotos.
- **Restaurar** (testar antes do torneio!):

  ```bash
  C="docker compose -f infra/app/docker-compose.yml --env-file infra/app/.env.prod -p s2t-prod"
  $C stop api
  $C exec -T postgres sh -c 'dropdb -U s2t s2t && createdb -U s2t s2t'
  $C exec -T postgres pg_restore -U s2t -d s2t --no-owner < /srv/s2t/backups/prod/s2t-AAAAMMDD-HHMM.dump
  $C start api
  ```

## 7. Dia do torneio — plano B

| Problema                         | O que fazer                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Internet do local caiu           | Roteador 4G de backup ligado e testado. Mesários seguem marcando: os pontos ficam no celular e sobem quando a rede volta. |
| Celular do mesário morreu        | Anotar no papel; o organizador lança o placar pelo painel (Jogos → Lançar/corrigir placar).                               |
| Placar errado                    | Mesário desfaz o último ponto; jogo encerrado é corrigido pelo organizador (fica no histórico).                           |
| TV travou ou ficou desatualizada | Recarregar a página. Ela também se recupera sozinha quando a rede volta.                                                  |
| Servidor fora do ar              | Ver o alerta do monitor; `docker compose ... ps` e `logs`; em último caso rodar o Deploy de novo pelo GitHub.             |
| Deploy deu errado                | Re-run do Deploy da versão anterior no GitHub (o banco tem backup do momento do deploy).                                  |

**Não faça merge na `main` no dia do torneio** (cada merge vai para o ar), a não ser para corrigir
algo que esteja impedindo os jogos. Para congelar: Settings → Environments → `production` →
_Required reviewers_.
