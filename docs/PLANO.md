# S2T System — Plano de Desenvolvimento

> Sistema de gestão e transmissão em tempo real de torneios de vôlei de areia.
> Meta inicial: torneio de **fevereiro/2027**. Hoje: 28/11/2026 → ~9–10 semanas úteis.

---

## 1. Visão geral da arquitetura

```
s2t-system/                     (pnpm workspaces + Turborepo)
├── apps/
│   ├── web/                    Next.js (App Router) — público + admin + mesário
│   └── api/                    NestJS — REST + WebSocket (Socket.IO)
├── packages/
│   ├── shared/                 Tipos, schemas Zod, contratos de eventos socket, enums
│   ├── domain/                 Regras puras: placar, classificação, chaveamento (100% testado)
│   ├── ui/                     (opcional) componentes compartilhados
│   └── config/                 tsconfig, eslint, prettier base
├── docker-compose.yml          Postgres + Redis + MinIO (dev)
└── docs/
```

| Camada             | Escolha                                                                                   | Por quê                                        |
| ------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Monorepo           | pnpm workspaces + Turborepo                                                               | cache de build, tarefas paralelas              |
| Front              | Next.js App Router + Tailwind + shadcn/ui                                                 | SSR p/ primeira carga rápida, responsivo       |
| Estado/dados front | TanStack Query + socket.io-client                                                         | snapshot via REST, deltas via socket           |
| Back               | NestJS                                                                                    | módulos, DI, gateways WS nativos               |
| Banco              | PostgreSQL + Prisma                                                                       | relacional (torneio→divisão→jogo), migrations  |
| Realtime           | Socket.IO (`@nestjs/websockets`) + Redis adapter                                          | rooms, reconexão automática, escala horizontal |
| Validação          | Zod em `packages/shared`                                                                  | mesmo schema no front e no back                |
| Upload fotos       | S3-compatível (MinIO dev / Cloudflare R2 prod)                                            | barato, CDN                                    |
| Auth               | JWT (access + refresh) com papéis                                                         | admin / mesário                                |
| Testes             | Vitest (domain/shared), Jest (Nest), Playwright (e2e)                                     |                                                |
| Deploy             | Web: Vercel · API: Railway/Fly/VPS (precisa conexão persistente p/ WS) · DB: Neon/Railway |                                                |

**Princípio central:** regra de negócio fica em `packages/domain` como **funções puras** (sem banco, sem Nest). API só orquestra e persiste. Isso evita bug em placar/classificação, que é onde o sistema não pode errar.

### Convenção de idioma

| O quê                                                                   | Idioma                | Exemplo                                                                                 |
| ----------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------- |
| Texto visível ao usuário (UI, mensagens de erro exibidas, e-mails, SEO) | **Português (pt-BR)** | "Inscrições abertas", "Quadra 2"                                                        |
| Rotas web e API                                                         | **Inglês**            | `/register`, `/scorekeeper`, `/admin/tournaments`, `GET /api/tournaments/:id/standings` |
| Código: variáveis, funções, classes, arquivos, pastas                   | **Inglês**            | `calculateStandings()`, `TeamRegistrationStatus`                                        |
| Banco: tabelas, colunas, enums                                          | **Inglês**            | `tournaments`, `PENDING_PAYMENT`                                                        |
| Eventos de socket                                                       | **Inglês**            | `match.updated`                                                                         |
| Commits, branches                                                       | **Inglês**            | `feat(api): add standings endpoint`                                                     |

- Textos pt-BR centralizados (ex.: `apps/web/src/messages/pt-BR.ts`) — nada de string solta em componente. Facilita revisar e, no futuro, traduzir.
- API retorna **códigos de erro em inglês** (`TEAM_ROSTER_INVALID`); o front traduz p/ pt-BR.
- Formatação de data/hora/número com `Intl` em `pt-BR` e fuso `America/Sao_Paulo`.

---

## 2. Modelo de domínio

### Conceitos

- **Tournament** — nome, local, datas, descrição, status, nº de quadras.
- **Division** (Modalidade + Categoria) — ex.: _Dupla Mista_, _Quarteto Masculino_. Cada divisão tem suas regras (formato, sets, pontos) e um **banner obrigatório**, que gira no carrossel da página inicial. É a unidade que joga, tem tabela e aparece no carrossel.
  - `modality`: `DUPLA | QUARTETO` (extensível: trio etc.)
  - `category`: `FEMININO | MASCULINO | MISTO`
- **Court** — quadras do torneio (Quadra 1, 2, 3…).
- **Team** — pertence a uma divisão; nome, brasão (opcional, usado no quarteto), seed, `registrationStatus`, origem (`PUBLIC_FORM | ADMIN`), contato do responsável.
- **Player** — nome, foto (opcional, usada na dupla), gênero (p/ validar misto). N:N com Team via `TeamPlayer` (sem papel titular/reserva: elenco é uma lista).

### Inscrição × participação

Estar inscrito **não** significa jogar. Status do time:

```
PENDING_PAYMENT ──► CONFIRMED ──► (participa do torneio)
       │                │
       └──► CANCELLED ◄─┘
```

- Inscrição chega pelo **formulário público** (divisão escolhida) ou é **cadastrada pelo admin**.
- Admin marca **pagamento confirmado** → time vira `CONFIRMED`.
- Só `CONFIRMED` entra em chaveamento, tabela e lista pública de "times inscritos".
- Formulário só aceita inscrição com torneio em `REGISTRATION_OPEN`.
- **Phase / Group** — fase de grupos e/ou mata-mata dentro da divisão.
- **Match** — time A x time B, divisão, fase/grupo, quadra, horário previsto, status, placar por set, vencedor.
- **SetScore** — pontos de cada set.
- **SystemSetting** — `featuredTournamentId` (torneio exibido na home), tempo do carrossel etc.
- **User** — admin / mesário.

### Status do torneio (máquina de estados)

```
DRAFT ──► REGISTRATION_OPEN ──► REGISTRATION_CLOSED ──► IN_PROGRESS ──► FINISHED
              ▲        │
              └────────┘ (reabrir permitido só antes de gerar jogos)
```

Transições validadas no backend (`domain`), nunca livres. Ex.: não vai p/ `IN_PROGRESS` sem jogos gerados; não gera jogos com divisão sem nº mínimo de times.

### Status do jogo

```
SCHEDULED ──► IN_PROGRESS ──► FINISHED
     │              │
     └──► WALKOVER  └──► (correção de placar por admin gera log)
```

### Regras de negócio (decididas — configuráveis por divisão pelo admin)

- **Formato:** fase de grupos (padrão). Admin define nº de grupos, times por grupo, quantos classificam e se há mata-mata depois. Regras especiais ("regras bestas") ficam p/ depois — o motor deve ser extensível (formato como estratégia plugável).
- **Pontuação:** sets sempre até **21**, diferença mínima de 2. **Nº de sets definido pelo admin** (1, melhor de 3…). **Pontos do set decisivo** (tie-break) também definidos pelo admin (ex.: 15 ou 21). Configurável por divisão e por fase (grupos ≠ finais).
- **Desempate (padrão CBV):** vitórias → razão de pontos (feitos/sofridos) → confronto direto → sorteio.
  - Empate entre 3+ times: aplicar critérios só entre os empatados (mini-tabela), reiniciando a sequência quando o grupo de empatados diminuir.
- **Elenco:**
  - Dupla: exatamente 2 jogadores.
  - Quarteto: 4 jogadores + reservas até o **máximo definido pelo admin** por divisão (elenco de 4 a 4 + máx.).
  - **Misto:** dupla = 1H + 1M; quarteto = elenco precisa permitir 2H + 2M em quadra (≥ 2H e ≥ 2M).
  - Feminino/Masculino: todos do gênero da categoria.
- **Imagens (todas opcionais):** foto de cada jogador na **dupla**; **brasão** do time no **quarteto**. Sem imagem → avatar com iniciais.

---

## 3. Contrato de tempo real

**Estratégia: snapshot + delta.**

1. Cliente carrega estado completo via REST (ou SSR no Next).
2. Entra na room do socket e aplica eventos.
3. Toda entidade tem `version` (inteiro incremental). Se chegar evento com versão fora de sequência ou o socket reconectar → refaz o snapshot. Isso elimina tela dessincronizada na TV.

**Rooms**

- `home` — torneio em destaque mudou.
- `tournament:{id}` — status, times inscritos, agenda, tabela.
- `match:{id}` — placar ponto a ponto (opcional; o painel do mesário/detalhe usa).

**Eventos (servidor → cliente)** — tipados em `packages/shared`

| Evento                             | Payload                                         |
| ---------------------------------- | ----------------------------------------------- |
| `featured.changed`                 | `{ tournamentId }`                              |
| `tournament.updated`               | dados + status + version                        |
| `team.registered` / `team.removed` | time                                            |
| `match.updated`                    | placar, status, quadra, version                 |
| `standings.updated`                | tabela da divisão recalculada                   |
| `schedule.updated`                 | agenda alterada (jogo trocou de quadra/horário) |

**Escrita sempre via REST** (com auth e validação), nunca via socket. Socket só transmite. Simplifica segurança e permite idempotência.

**Concorrência no placar:** update de placar envia `expectedVersion`; se dois mesários mexem no mesmo jogo, o segundo recebe 409 e recarrega. Sem placar "pulando".

---

## 4. Telas

### Público (`/`) — mostra torneio em destaque

| Status                     | Conteúdo                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `DRAFT` / nenhum destacado | tela neutra "em breve"                                                                                                       |
| `REGISTRATION_OPEN`        | dados do torneio (carrossel com o banner de cada divisão, data, local, divisões, regras) + **botão/formulário de inscrição** |
| `REGISTRATION_CLOSED`      | dados + times **confirmados** (pagos) por divisão                                                                            |
| `IN_PROGRESS`              | **Ao vivo**: carrossel (ver abaixo)                                                                                          |
| `FINISHED`                 | campeões/pódio por divisão + tabela final                                                                                    |

**Carrossel ao vivo**

- Um slide por **divisão ativa no dia** (com jogo em andamento ou pendente).
- Esquerda: **por quadra da divisão**, o jogo em andamento (placar ao vivo) e o(s) próximo(s) jogo(s) daquela quadra. Em **dupla**: nome dos 2 jogadores + foto de cada. Em **quarteto**: nome do time + brasão.
- Direita: tabela da divisão (grupo atual ou chave do mata-mata).
- Timer configurável (ex.: 15s) com barra de progresso.
- Atualização de placar **não** reinicia nem trava o carrossel.
- Se só 1 divisão ativa → sem rotação.

**Responsividade**

- **Mobile:** sem carrossel automático — abas/swipe por divisão, placar no topo, tabela abaixo. Usuário controla.
- **Desktop:** layout 2 colunas.
- **TV (`/tv`):** fonte grande, sem interação, Wake Lock API, reconexão silenciosa, refresh automático diário, cursor oculto, alto contraste p/ ambiente externo.

### Inscrição pública (`/register`)

- Escolhe divisão (modalidade + categoria) → nome do time → jogadores (nome, gênero, foto opcional) → brasão (quarteto, opcional) → contato do responsável.
- Validação de elenco igual à do backend (mesmo schema Zod).
- Proteção anti-spam: rate limit + honeypot + Cloudflare Turnstile.
- Aceite de termo/privacidade (LGPD: coleta nome, contato, imagem) com registro de data do consentimento.
- Tela final: "inscrição recebida — aguardando confirmação de pagamento" + instruções de pagamento (texto definido pelo admin).

### Admin (`/admin`)

- Login.
- Torneios: CRUD, mudar status (com confirmação), definir **torneio em destaque**.
- Divisões: criar modalidade+categoria, regras de jogo e formato.
- Quadras.
- Inscrições: lista por divisão com filtro por status, **confirmar pagamento**, cancelar, editar; cadastro manual de time; upload de foto/brasão (crop quadrado).
- Chaveamento: gerar grupos/jogos (sorteio ou por seed), editar manualmente.
- Agenda: grade quadra × horário, arrastar jogos, **validação de conflito** (mesma quadra/mesmo horário, mesmo time em 2 jogos simultâneos).
- Config do carrossel (tempo, o que exibir).
- Log de auditoria (quem alterou placar).

### Mesário (`/scorekeeper`) — mobile-first

- Lista de jogos da quadra dele.
- Iniciar jogo → botões grandes `+1 / -1` por time, troca de set automática pela regra, desfazer último ponto, finalizar (com confirmação).
- Funciona com internet ruim: fila local de ações com retry e indicador "sincronizando".

---

## 5. Etapas de desenvolvimento

Cada etapa termina com: código revisado, testes passando no CI, critérios de aceite validados. **Não avança com bug conhecido em domain.**

### Etapa 0 — Fundação (semana 1)

- [x] Monorepo pnpm + Turborepo; `apps/web`, `apps/api`, `packages/{shared,domain,config}`.
- [x] TypeScript strict, lint (ESLint no web, oxlint na api/pacotes), Prettier, Husky + lint-staged, commitlint (Conventional Commits).
- [x] `docker-compose` com Postgres, Redis, MinIO.
- [x] Prisma configurado + primeira migration (`init`).
- [x] `.env.example` por app + validação de env com Zod no boot (falha rápido).
- [x] CI GitHub Actions: install → format → lint → typecheck → test → build.
- [x] Healthcheck `GET /health` na API; home "Em breve" no web com textos pt-BR centralizados.
- [x] shadcn/ui inicializado no web.

**Aceite:** `pnpm dev` sobe tudo; CI verde. ✅ Validado em 28/11/2026 (CI ainda não rodou: repositório sem remoto).

> Portas locais do S2T (evitam conflito com outros projetos): Postgres `5442`, Redis `6389`, MinIO `9020` (console `9021`), API `3333`, Web `3000`.

### Etapa 1 — Domínio e regras (semana 1–2)

- [x] Fechar as decisões de regra de negócio (seção 7).
- [x] Schema Prisma completo (seção 2) + seed com torneio de exemplo (`pnpm --filter @s2t/api db:seed`).
- [x] `packages/domain`:
  - [x] Máquina de estados do torneio (com pré-condições) e do jogo.
  - [x] Motor de placar: log de pontos (rallies) como fonte da verdade, desfazer, fim de set/jogo, set decisivo, validação de placar final, WO.
  - [x] Classificação CBV: vitórias → razão de pontos → confronto direto (mini-tabela que reinicia a cada separação) → sorteio persistido (`Division.drawOrder`).
  - [x] Grupos (distribuição serpentina por seed + sorteio), round-robin, mata-mata com byes e cruzamento evitando mesmo grupo na 1ª rodada.
  - [x] Validação de agenda (conflitos de quadra/time).
  - [x] Validação de elenco por modalidade/categoria.
- [x] Testes unitários com casos de borda (empate triplo, ciclo perfeito, WO, deuce longo, set decisivo, grupo com nº ímpar).

**Aceite:** cobertura ≥ 90% em `domain`; todos os critérios de desempate testados. ✅ 92 testes, cobertura 99,7% (statements) / 97,9% (branches), limite de 90% aplicado no CI.

### Etapa 2 — API core (semana 2–3)

- [x] Auth: login, JWT access (15 min) + refresh opaco rotativo (7 dias, hash no banco, reuso revoga todas as sessões), cookies httpOnly `SameSite=Strict`, guards por papel (`ADMIN`, `SCOREKEEPER`), seed de admin.
- [x] Módulos REST: tournaments, divisions, courts, teams (com jogadores), settings (featured) + leitura pública (`/api/public/featured`, `/api/public/tournaments/:slug`) sem dados de contato e só com times confirmados.
- [x] Inscrição pública: endpoint sem auth (rate limit 5/min + Turnstile + honeypot + consentimento LGPD), status `PENDING_PAYMENT`; admin confirma pagamento / cancela.
- [x] Upload de foto: POST pré-assinado direto no S3/MinIO (jpg/png/webp, até 5 MB, validado pelo próprio S3); API só aceita URLs do próprio bucket.
- [ ] Redimensionamento/thumbnail — **movido p/ Etapa 5/7** (crop/resize no navegador antes do upload).
- [x] DTOs validados com schemas Zod de `shared` (`StandardSchemaValidationPipe`).
- [x] Erro padronizado `{ statusCode, code, message, details }`, rate limit, CORS, Helmet, concorrência otimista (`version` → 409 `VERSION_CONFLICT`).
- [ ] OpenAPI/Swagger — **adiado**: Nest 12 ainda não documenta geração a partir de Zod; reavaliar depois (contratos já tipados em `packages/shared`).
- [x] Testes de integração com Postgres de teste (`s2t_test` criado/migrado automaticamente; CI com serviço Postgres).

**Aceite:** dá p/ criar torneio completo (divisões, quadras, times com fotos) via API. ✅ 30 testes e2e + fluxo real de upload no MinIO validado.

> Pendências técnicas p/ etapas seguintes: rate limit e sockets com storage em Redis quando houver mais de 1 instância da API (Etapa 4); web deve fazer proxy de `/api` p/ a API (cookies first-party) (Etapa 5).

### Etapa 3 — Competição na API (semana 3–4)

- [x] Sorteio dos grupos com times **confirmados** (aleatório criptográfico, cabeças de chave espalhados) + jogos todos-contra-todos; refazer sorteio enquanto nada foi jogado.
- [x] Agenda em lote (`POST /tournaments/:id/schedule`), atômica, validando conflito de quadra e de time no torneio inteiro.
- [x] Placar com `version`: iniciar/desfazer início, ponto, desfazer ponto (inclusive reabrindo jogo encerrado), WO, placar manual/correção, reset. Mesário só pontua na quadra dele; WO/correção/reset só admin.
- [x] Classificação recalculada do zero a cada leitura (nunca incremental) → correção de placar nunca deixa tabela inconsistente.
- [x] Mata-mata gerado pelo admin após fechar grupos (bloqueia se faltar jogo ou se empate exigir sorteio — `Division.drawOrder`); vencedor avança sozinho p/ a próxima fase; byes automáticos; desfazer/corrigir bloqueado se o jogo seguinte já começou.
- [x] Auditoria (`ScoreAudit`) de WO, correção, reset e reabertura por desfazer.
- [x] Snapshot público (`GET /public/featured` e `/public/tournaments/:slug`) com grupos, classificação e jogos de cada divisão.
- [x] Eventos internos publicados após o commit (`match.updated`, `standings.updated`, `schedule.updated`, `draw.updated`) — prontos p/ o socket da Etapa 4.

**Aceite:** simular torneio inteiro via script (seed → jogos → placares → campeão) sem inconsistência. ✅ Teste e2e simula torneio completo (8 times, 2 grupos, semifinal, final, encerramento) + cenário de empate triplo com sorteio; 33 e2e, estável em 10 execuções seguidas.

### Etapa 4 — Tempo real (semana 4)

- [x] Gateway Socket.IO público e só-leitura (namespace `/live`, rooms `home` e `tournament:{id}`, máx. 5 rooms por conexão). Adapter Redis opcional (`SOCKET_REDIS_ADAPTER=true`) — validado; >1 instância exige sticky session ou cliente só-websocket.
- [x] Eventos publicados só após o commit; partida e classificação vão com **estado completo** (não delta), processados em série por partida/divisão; mudanças em lote (sorteio, agenda, times, status) viram 1 `tournament.invalidated` com debounce de 250 ms.
- [x] Versionamento + resync no cliente: evento com `version` antigo é ignorado; ao (re)conectar refaz o snapshot; refetch de segurança a cada 60 s.
- [x] Hook `useLiveFeatured` no web (TanStack Query + socket.io-client) + proxy `/api` no Next (cookies first-party). Home provisória mostrando jogos ao vivo (layout definitivo na Etapa 7).
- [x] Teste de carga (`apps/api/scripts/load-test-live.mjs`): 500 clientes → 10.000/10.000 entregas, p95 74 ms; 1.500 clientes → 22.500/22.500, p95 116 ms.

**Aceite:** derrubar a API e subir de novo → clientes reconectam e ficam corretos sozinhos. ✅ Validado no navegador: com a API fora a tela mostra "Reconectando…" e mantém o último placar; ao voltar reconecta sozinha, corrige o placar alterado durante a queda e continua recebendo pontos.

> Pendente p/ multi-instância: storage do rate limit no Redis (`@nest-lab/throttler-storage-redis` ainda não suporta Nest 12).

### Etapa 5 — Painel admin (semana 5–6)

- [x] Layout admin (menu lateral no desktop, menu em gaveta no celular), login, rotas protegidas por `proxy.ts` (Next 16) com cookie marcador de sessão; renovação automática da sessão em 401.
- [x] Telas: torneios (criar, editar, status com confirmação, destaque, excluir rascunho), divisões (regras, banner), quadras (+ mesário por quadra), inscrições (filtros, confirmar pagamento, cancelar, reativar, cadastro/edição de time com fotos e brasão), grupos e chaves (sorteio, classificação, sorteio de desempate, mata-mata), agenda (lote, conflitos destacados), jogos (iniciar, WO, lançar/corrigir placar, zerar, histórico), usuários (mesários/admins) e exibição (destaque + tempo do carrossel).
- [x] Formulários com react-hook-form + Zod (schemas de `packages/shared` sempre que possível).
- [x] Confirmações em ações destrutivas/irreversíveis; erros da API em pt-BR (dicionário completo checado pelo TypeScript) e mostrados dentro do diálogo.
- [x] API: usuários (`/users`) e configuração de exibição (`/settings/display`) adicionados.

**Aceite:** montar o torneio de fevereiro inteiro só pelo painel. ✅ Validado no navegador: login → encerrar inscrições → sorteio → agenda (conflito bloqueado e corrigido) → iniciar torneio → lançar placar (inválido rejeitado, válido aceito com histórico) → criar mesário → logout. Layout conferido em 375 px.

> Não testado no navegador: escolher arquivo no upload de imagem (a ferramenta de teste não seleciona arquivos). O fluxo de upload foi testado na API contra o MinIO na Etapa 2. Em produção, o bucket (R2/S3) precisa de CORS liberando o domínio do site para o POST direto.

### Etapa 6 — Painel do mesário (semana 6)

- [x] Login único em `/login` com redirecionamento por papel (admin → `/admin`, mesário → `/scorekeeper`; mesário nunca vai para o admin).
- [x] Lista de jogos por quadra; tela de placar com metades da tela como botões gigantes, placar do set, sets anteriores, aviso "Trocar de lado!" (uma vez por set, quando o primeiro time chega a 11; 8 no set de 15), inverter lados na tela, desfazer, tela sempre acesa (Wake Lock) e vibração.
- [x] Fila offline: ponto aparece na hora (calculado com as regras do domínio), fila guardada no aparelho (sobrevive a recarregar), envio em ordem com reenvio automático; desfazer de ponto não enviado funciona sem internet.
- [x] Reenvio seguro na API: ponto com id gerado no aparelho e desfazer com o número do ponto → reenviar nunca conta duas vezes.
- [x] Conflito (placar alterado em outro aparelho): a fila para e o mesário escolhe reenviar ou descartar os pontos pendentes.
- [x] Recarregar a página sem internet abre a tela com a última cópia salva (usuário, jogo e estado confirmado).

**Aceite:** marcar um jogo completo em celular com rede ruim sem perder ponto. ✅ Validado no navegador em 375 px: API derrubada no meio do jogo → pontos pendentes → página recarregada offline → API de volta → envio automático; conflito com outro aparelho resolvido sem perda nem duplicidade (conferido no banco: nenhum ponto repetido).

### Etapa 7 — Tela pública (semana 6–8)

- [x] Home por status (seção 4).
- [x] Formulário público de inscrição (`/register`, com honeypot, aceite LGPD e Turnstile opcional) + página `/privacy`.
- [x] Carrossel ao vivo + cards de jogo (dupla com fotos, quarteto com nome do time) + tabela.
- [x] Layouts mobile / desktop / TV (`/tv`: tela sempre acesa, recarga diária às 4h, 1 próximo jogo por quadra para caber sem rolagem).
- [x] SEO básico + Open Graph (compartilhar link no WhatsApp com banner).
- [ ] Página de detalhe do jogo / divisão (opcional, fica para depois).

**Aceite:** testado em celular Android/iOS, notebook e numa TV real do local (resolução e distância). 🟡 Validado no navegador com tamanhos emulados (375 px, 800 px, 1440 px e 1920×1080): inscrição real enviada; troca de status refletida ao vivo sem recarregar; pontos ao vivo; rotação automática no desktop/TV e abas no celular; pódio conferido (3º lugar = perdedores da semifinal; sem mata-mata, desempate por razão de pontos). **Falta:** conferir em aparelhos reais e na TV do local (Etapa 8).

### Etapa 8 — Qualidade e ensaio (semana 8–9)

- [x] E2E Playwright do fluxo completo: criar torneio → inscrições → fechar → gerar → jogar → finalizar (`apps/e2e`, `pnpm test:browser`, no CI). Três navegadores ao mesmo tempo: admin, mesário marcando pontos e público vendo o placar mudar ao vivo.
- [ ] **Ensaio geral**: simular o dia do torneio com dados reais, várias pessoas, várias telas. Roteiro pronto em `docs/ENSAIO.md`; depende do staging (Etapa 9).
- [x] Revisão de segurança (auth, uploads, rate limit, CORS):
  - Limite de requisições por **conta** para quem está logado (mesários na mesma rede Wi-Fi não se bloqueiam) e por IP para anônimos; leituras públicas com limite maior (público do local divide o mesmo IP).
  - `TRUST_PROXY` documentado: o `/api` do site repassa o `X-Forwarded-For` mas não cria; configurar conforme a hospedagem (Etapa 9).
  - Cabeçalhos de segurança no site (nosniff, frame DENY, referrer, permissions, HSTS). CSP fica para depois (precisa de nonce por causa do Turnstile).
  - Conferido: dados de contato não saem nas rotas públicas; upload com tipo, tamanho e nome aleatório; socket só leitura com limite de salas; cookies httpOnly + SameSite.
- [x] Monitoramento: Sentry na API e no site (desligado sem `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`; sem corpo, cookies ou query para não vazar telefone e nome), logs em JSON (`LOG_FORMAT=json`) com requisições lentas/5xx, `/health/ready` que testa o banco para o monitor de disponibilidade. Falta criar a conta do Sentry e o monitor (Etapa 9).

**Aceite:** 🟡 Fluxo completo automatizado e estável; segurança e monitoramento prontos no código. Falta o ensaio geral com pessoas reais, que depende do staging.

### Etapa 9 — Deploy e operação (semana 9–10)

- [x] Ambientes `staging` e `production` no mesmo VPS (Hetzner, dedicada) via Docker (`infra/`): Caddy com HTTPS automático na frente, Postgres, Garage (fotos), migrações, API, site e backup por ambiente.
- [x] **Deploy automático**: merge na `main` → CI → imagens publicadas no GHCR → staging → produção, via SSH (`.github/workflows/deploy.yml`). Volta de versão com _Re-run_ do deploy anterior.
- [x] Backup automático do banco (diário às 5h, 14 dias, e antes de cada deploy). Restauração testada.
- [x] **Plano B do dia** documentado em `docs/DEPLOY.md` (internet, mesário sem celular, placar errado, TV, servidor fora, deploy que deu errado).
- [ ] Checklist do dia (ver seção 8).
- [ ] Configurar a VPS e os segredos do GitHub e fazer o primeiro deploy (passo a passo em `docs/DEPLOY.md`).

**Aceite:** 🟡 Pilha de produção validada localmente (HTTPS, API, site, tempo real, upload de foto pelo Garage com limite de tamanho, limite de login sem burla por IP forjado, backup e restauração). Falta subir no servidor real e fazer o ensaio geral em staging.

---

## 6. Riscos e como evitar gaps

| Risco                            | Mitigação                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| Classificação errada             | Regras em funções puras com testes exaustivos; recalcular do zero, nunca incremental |
| TV dessincronizada               | Snapshot + delta com `version`; resync em reconexão; refresh diário                  |
| Dois mesários no mesmo jogo      | `expectedVersion` + 409                                                              |
| Internet ruim na praia           | Fila offline no mesário, 4G backup, payloads pequenos                                |
| Conflito de quadra/horário       | Validação no domain antes de salvar agenda                                           |
| Evento de algo que não persistiu | Emitir só após commit                                                                |
| Placar errado lançado            | Desfazer + correção por admin com auditoria                                          |
| Prazo apertado                   | Escopo MVP fechado; extras (landing, inscrição online, pagamento) ficam p/ depois    |

---

## 7. Decisões

### Tomadas (28/11/2026)

| #   | Tema      | Decisão                                                                                                 |
| --- | --------- | ------------------------------------------------------------------------------------------------------- |
| 1   | Formato   | Fase de grupos; admin configura formato por divisão. Regras especiais ficam p/ depois                   |
| 2   | Pontuação | Sets até 21 (dif. 2); nº de sets e pontos do set decisivo definidos pelo admin                          |
| 3   | Desempate | Padrão CBV: vitórias → razão de pontos → confronto direto → sorteio                                     |
| 4   | Inscrição | Formulário público **e** cadastro manual pelo admin; só entra no torneio após admin confirmar pagamento |
| 5   | Placar    | Mesário por quadra, ponto a ponto no celular                                                            |
| 6   | Elenco    | Misto = metade H/M; quarteto com reservas até máximo definido pelo admin                                |
| 7   | Imagens   | Opcionais: foto dos jogadores (dupla), brasão do time (quarteto)                                        |
| 8   | Carrossel | Slide por divisão mostra, por quadra, jogo em andamento + próximos jogos, e a tabela                    |
| 9   | UI        | shadcn/ui por enquanto; design final virá de referências que você vai trazer                            |

### Em aberto (não bloqueiam o início)

- **Hospedagem** — VPS da Hetzner dedicada ao S2T (decidido em 29/11/2026; EasyPanel removido em 30/11/2026): produção e staging no mesmo servidor, sem domínio por enquanto (endereços sslip.io). Fotos no Garage (o MinIO parou de publicar versões gratuitas em 2025; segue só no ambiente local de dev).
- **Regras especiais de formato** — detalhar depois; motor de formato já nasce extensível.
- **Pagamento online** — por ora confirmação manual; Pix integrado vai p/ backlog.

---

## 8. Checklist do dia do torneio (rascunho)

- [ ] Torneio em destaque configurado e status `IN_PROGRESS`.
- [ ] TVs abertas em modo TV, testadas 1h antes.
- [ ] Mesários logados, bateria/powerbank.
- [ ] Internet principal + 4G backup testados.
- [ ] Admin com acesso no celular p/ correções.
- [ ] Backup do banco antes de começar.
- [ ] Monitor de disponibilidade em `/health/ready` e alertas do Sentry ativos.

---

## 9. Pós-MVP (backlog)

- Landing page e tela dinâmica configurável.
- Pagamento online da inscrição (Pix) com confirmação automática.
- Regras especiais de formato.
- Perfil de atleta e histórico/ranking entre torneios.
- Multi-organizador (SaaS).
- Notificações push ("seu jogo é o próximo na quadra 2").
- Transmissão/overlay p/ live (OBS).
