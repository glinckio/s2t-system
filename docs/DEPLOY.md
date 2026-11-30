# Deploy e operação

Tudo roda na **VPS da Hetzner que já tem o EasyPanel**: produção e staging lado a lado, cada um
com seu banco, suas fotos e seu backup. O **Traefik do EasyPanel** continua dono das portas 80/443 e
do HTTPS (Let's Encrypt); ele entrega os dois endereços do S2T para um Caddy interno, que separa os
caminhos. Os outros sites do EasyPanel não são afetados.

```
navegador ──https──▶ Traefik (EasyPanel) ──▶ Caddy ─┬─ /api, /socket.io, /health/ready ─▶ API (NestJS)
                                                    ├─ /s2t-media ───────────────────────▶ Garage (fotos)
                                                    └─ resto ────────────────────────────▶ site (Next.js)
```

Os containers do S2T não aparecem no painel do EasyPanel (são gerenciados pelo deploy do GitHub);
veja com `docker ps` na VPS.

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

- A VPS já tem Docker e o EasyPanel. Recomendado: pelo menos 4 GB de RAM livres para os dois
  ambientes, e os **backups automáticos** da Hetzner ligados (cópia do servidor inteiro, com as fotos).

Como `root` na VPS:

```bash
# Usuário só para deploy (o GitHub entra com ele)
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
mkdir -p /srv/s2t/app && chown -R deploy:deploy /srv/s2t
```

**Ligar os endereços no Traefik do EasyPanel** (uma vez):

1. Confira os nomes usados pelo EasyPanel (normalmente `http`, `https` e `letsencrypt`):
   `grep -nE "entryPoints|certResolver|letsencrypt" /etc/easypanel/traefik/config/main.yaml`
2. Copie `infra/edge/traefik-easypanel.yaml` do repositório para
   `/etc/easypanel/traefik/config/custom.yaml`, trocando os dois endereços pelos seus (e os nomes,
   se forem diferentes). O Traefik lê o arquivo sozinho.
3. Confira que a rede do EasyPanel existe: `docker network ls | grep easypanel`.

> Atenção: o EasyPanel não pode ter outro app usando os mesmos endereços.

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
/srv/s2t/app/infra/edge/.env          # PROD_HOST, STAGING_HOST, PROXY_NETWORK
/srv/s2t/app/infra/app/.env.prod      # STACK=prod
/srv/s2t/app/infra/app/.env.staging   # STACK=staging, PUBLIC_HOST de staging
```

- Segredos: um valor diferente para cada campo e para cada ambiente — `openssl rand -hex 32`.
- `S3_ACCESS_KEY_ID`: `echo "GK$(openssl rand -hex 12)"`.
- **Turnstile** (anti-robô da inscrição): crie um widget em dash.cloudflare.com → Turnstile com os
  dois endereços; a chave do site e a secreta vão nos dois `.env`.
- **Sentry** (opcional): dois projetos (Node e Next.js) em sentry.io; DSNs em `SENTRY_DSN` e `WEB_SENTRY_DSN`.

Esses arquivos ficam só na VPS: nunca vão para o git nem para o GitHub, e o deploy não mexe neles.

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

Crie também os ambientes `staging` e `production` em Settings → Environments (vazios já servem).

### Primeiro deploy

Faça um merge na `main` (ou Actions → Deploy → _Run workflow_). Depois, crie o primeiro organizador
de cada ambiente na VPS:

```bash
cd /srv/s2t/app
docker compose -f infra/app/docker-compose.yml --env-file infra/app/.env.prod -p s2t-prod   exec api node dist/cli/create-admin.js voce@email.com "Seu Nome"
```

A senha é pedida sem aparecer na tela. Os mesários são criados depois pelo painel (Usuários).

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
