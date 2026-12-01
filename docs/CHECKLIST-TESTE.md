# Checklist de teste completo

Roteiro para testar o S2T de ponta a ponta, do jeito que ele vai ser usado no torneio.
Marque cada `[ ]` conforme for conferindo. Onde algo não bater, anote o passo e o que apareceu.

**Dica:** use **três janelas** ao mesmo tempo — uma normal (organizador), uma anônima (mesário)
e o celular (público). Assim você vê o tempo real funcionando.

## 0. Onde testar

| Ambiente | Site                                     | Para quê                                |
| -------- | ---------------------------------------- | --------------------------------------- |
| Local    | http://localhost:3000                    | Testar à vontade, apagar e recomeçar    |
| Staging  | https://staging.s2t.2-29-32-232.sslip.io | Ensaio no servidor real, dados de teste |
| Produção | https://s2t.2-29-32-232.sslip.io         | O de verdade (só dados reais)           |

**Contas:**

- **Local:** já existem. Organizador = `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` e mesário =
  `SEED_SCOREKEEPER_EMAIL` / `SEED_SCOREKEEPER_PASSWORD`, no arquivo `apps/api/.env`.
  O local já vem com um torneio de exemplo; para testar do zero como abaixo, crie um torneio novo.
  Para recomeçar tudo: `pnpm --filter @s2t/api db:seed`.
- **Staging / produção:** o primeiro organizador é criado na VPS (passo 1). O mesário é criado
  pelo painel (passo 2.2).

---

## 1. Primeiro acesso (só staging/produção, uma vez)

No terminal, conectado na VPS (`ssh root@2.29.32.232`), troque o e-mail e o nome:

```bash
cd /srv/s2t/app && docker compose -f infra/app/docker-compose.yml --env-file infra/app/.env.staging -p s2t-staging exec api node dist/cli/create-admin.js seu@email.com "Seu Nome"
```

(para produção: troque `.env.staging` por `.env.prod` e `s2t-staging` por `s2t-prod`)

- [ ] Pede a senha duas vezes, sem mostrar o que você digita (mínimo 8 caracteres).
- [ ] Responde `Organizador pronto: seu@email.com`.

---

## 2. Organizador: entrar e preparar

### 2.1 Login

Acesse `/login`.

| Teste                                              | Informe                       | Confira                                                 |
| -------------------------------------------------- | ----------------------------- | ------------------------------------------------------- |
| Senha errada                                       | e-mail certo + `senhaerrada1` | [ ] Mensagem de erro, continua na tela de login         |
| E-mail que não existe                              | `ninguem@teste.com`           | [ ] **Mesma** mensagem de erro (não revela quem existe) |
| Login certo                                        | seu e-mail e senha            | [ ] Abre o painel do organizador                        |
| Acessar `/admin` sem estar logado (janela anônima) | —                             | [ ] Manda para o login                                  |

### 2.2 Criar o mesário

Menu **Usuários** → **Novo usuário**:

| Campo  | Informe           |
| ------ | ----------------- |
| Nome   | `Mesa Quadra 1`   |
| E-mail | `mesa1@teste.com` |
| Papel  | Mesário           |
| Senha  | `mesa12345`       |

- [ ] Aparece na lista como Mesário, Ativo.
- [ ] Tentar criar outro com o mesmo e-mail → erro "e-mail já cadastrado".

### 2.3 Criar o torneio

Menu **Torneios** → **Novo torneio**:

| Campo           | Informe                                         |
| --------------- | ----------------------------------------------- |
| Nome            | `Torneio Teste Verão 2027`                      |
| Endereço (URL)  | preenchido sozinho (`torneio-teste-verao-2027`) |
| Local           | `Praia Central`                                 |
| Data do torneio | 13/02/2027                                      |

- [ ] Abre a página do torneio, status **Rascunho**.

Aba **Dados**, complete e **Salvar**:

| Campo                                | Informe                                                       |
| ------------------------------------ | ------------------------------------------------------------- |
| Descrição                            | `Torneio de teste do sistema.`                                |
| Instruções de pagamento da inscrição | `Pix: chave teste@pix.com — envie o comprovante no WhatsApp.` |
| Horário do primeiro jogo             | `08:00`                                                       |

- [ ] Mensagem "Salvo.".
- [ ] Tentar enviar um arquivo que não é imagem (ex.: PDF) → recusado.

### 2.4 Quadras

Aba **Quadras**: crie `Quadra 1` e `Quadra 2`.

- [ ] Na Quadra 1, escolha o mesário `Mesa Quadra 1` e **Salvar** → "Quadra salva."
- [ ] Cada quadra mostra "Ordem das categorias" vazia (ainda não há divisões).

### 2.5 Divisões

Aba **Divisões** → **Nova divisão**. Primeiro escolha o **Tipo de competição**; os campos mudam
conforme o tipo. Crie as três:

| Campo                               | Dupla Mista                   | Dupla Masculina   | Quarteto Misto       |
| ----------------------------------- | ----------------------------- | ----------------- | -------------------- |
| Modalidade / Categoria              | Dupla / Misto                 | Dupla / Masculino | Quarteto / Misto     |
| Tipo de competição                  | Fase de grupos + eliminatória | Pontos corridos   | Eliminatória simples |
| Máximo de times                     | 12                            | 6                 | 6                    |
| Quantidade de grupos                | 2                             | —                 | —                    |
| Quantos times passam                | 4                             | —                 | —                    |
| Jogos da fase de grupos / da tabela | 1 set                         | 1 set             | —                    |
| Jogos da eliminatória               | Melhor de 3 sets              | —                 | 1 set                |
| Pontos do set de desempate          | 15                            | —                 | —                    |
| Reservas por time                   | —                             | —                 | 2                    |
| Duração média de um jogo (minutos)  | 30                            | 30                | 40                   |
| Quadras desta divisão               | Quadra 1 e Quadra 2           | Quadra 1          | Quadra 2             |
| Banner                              | foto de praia (JPG/PNG)       | outra foto        | outra foto           |

- [ ] Sem banner → "Escolha o banner da divisão." e não salva. Com banner, o cartão da divisão
      mostra a foto.
- [ ] Ao trocar o tipo, só aparecem os campos daquele tipo.
- [ ] O quadro **Como vai ficar** usa o máximo de times ("Divisão cheia: 12 times → …").
- [ ] Máximo menor que "Quantos times passam" → não deixa salvar.
- [ ] Crie também uma 4ª divisão para a seção 7.6: **Dupla / Feminino**, tipo **Dupla
      eliminatória**, máximo **6** times, jogos da eliminatória **1 set**.
- [ ] O quadro **Como vai ficar** muda enquanto você digita. Teste o exemplo dos melhores 3º:
      tipo "Fase de grupos + eliminatória", **3 grupos** e **8 passam** → "Passam 8: os 2 primeiros de
      cada grupo + os 2 melhores 3º colocados" e "A eliminatória começa nas Quartas de final".
- [ ] Teste um formato sem sentido: 2 grupos e 20 passam → aviso em vermelho. Volte para os
      valores da tabela antes de salvar.
- [ ] Marcando as quadras, o quadro **Como vai ficar** mostra a duração ("Com 2 quadras: cerca
      de …").
- [ ] Aba **Quadras**: Quadra 1 lista "Dupla Mista → Dupla Masculina"; Quadra 2 lista "Dupla Mista
      → Quarteto Misto" (ordem de criação). Use ↑/↓ e confira que a ordem muda e fica salva ao
      recarregar. Deixe Dupla Mista em 1º nas duas.
- [ ] Cada divisão aparece na lista com o resumo (ex.: "Fase de grupos + eliminatória · 2 grupos ·
      passam 4").

### 2.6 Abrir inscrições e mostrar na página inicial

- [ ] Botão **Abrir inscrições** → confirma → status muda para **Inscrições abertas**.
- [ ] Menu **Torneios** → no torneio, **Mostrar na página inicial** → aparece "Em destaque".

---

## 3. Público: inscrições abertas

Abra o site no **celular** (página inicial `/`).

- [ ] Mostra nome, data (ex.: "sábado, 13 de fevereiro de 2027"), local e descrição; o banner gira entre as categorias (troca sozinho a cada ~6 s, pausa com o mouse em cima, clicar numa categoria mostra o banner dela).
- [ ] Mostra as 3 divisões com o formato de cada uma.
- [ ] Indicador "Conectado" no canto (tempo real ligado).
- [ ] Botão **Inscrever meu time** abre `/register`.

### 3.1 Inscrição de dupla mista (com erros de propósito)

A dupla **não tem nome de time**: ela aparece com o nome dos dois jogadores. O campo
"Nome do time" só existe no quarteto.

| Campo                 | Informe                                             |
| --------------------- | --------------------------------------------------- |
| Categoria             | Dupla Misto                                         |
| Jogador 1             | `Bruno Alves` — Masculino — com foto                |
| Jogador 2             | `Carla Souza` — **Masculino** (errado de propósito) |
| Responsável           | `Bruno Alves`                                       |
| WhatsApp              | `123` (errado de propósito)                         |
| Aceite de privacidade | **não marque** (de propósito)                       |

Clique **Enviar inscrição**:

- [ ] Aviso de telefone inválido.
- [ ] Aviso de que o aceite é obrigatório.

Corrija só o WhatsApp (`(48) 99999-0001`) e marque o aceite, deixando a Carla como **Masculino**. Envie:

- [ ] Inscrição recusada: "No misto, o elenco precisa ter metade homens e metade mulheres em quadra."

Corrija: Jogador 2 = **Feminino** e envie.

- [ ] Tela "Inscrição recebida!" com as instruções do Pix que você escreveu no 2.3.
- [ ] O link "Ver política de privacidade" abre a página de privacidade.

### 3.2 Mais inscrições

Use **Fazer outra inscrição**:

| Categoria       | Time (só quarteto) | Jogadores                                     |
| --------------- | ------------------ | --------------------------------------------- |
| Dupla Misto     | —                  | `Pedro Lima` (M) + `Ana Rocha` (F)            |
| Dupla Misto     | —                  | `Lucas Melo` (M) + `Bia Costa` (F)            |
| Dupla Misto     | —                  | `Rafa Dias` (M) + `Julia Reis` (F)            |
| Dupla Misto     | —                  | `Igor Reis` (M) + `Lia Mota` (F)              |
| Dupla Misto     | —                  | `João Cruz` (M) + `Rita Luz` (F)              |
| Dupla Misto     | —                  | `Leo Brito` (M) + `Nina Paz` (F)              |
| Dupla Masculino | —                  | `Caio Nunes` + `Davi Prado`                   |
| Dupla Masculino | —                  | `Enzo Paz` + `Felipe Gil`                     |
| Dupla Masculino | —                  | `Gabriel Sá` + `Hugo Leal`                    |
| Quarteto Misto  | `Mistura Fina`     | 2 homens + 2 mulheres + 1 reserva, com brasão |
| Quarteto Misto  | `Família Areia`    | 2 homens + 2 mulheres                         |

- [ ] No quarteto: dá para adicionar até 2 reservas e **não** deixa passar de 2.
- [ ] O campo de brasão aparece no quarteto (e foto por jogador na dupla).
- [ ] Depois de **5 inscrições em menos de 1 minuto**, a próxima é bloqueada por alguns
      instantes (proteção contra robô). Espere 1 minuto e continue.

### 3.3 Vagas

- [ ] Na página inicial, cada divisão mostra "X de Y vagas preenchidas" (só contam confirmados).
- [ ] Quando uma divisão enche (confirme pagamentos até o máximo), ela aparece como **Esgotada** e
      fica desabilitada no formulário de inscrição.
- [ ] No painel, confirmar pagamento de mais um time numa divisão cheia → "As vagas desta divisão
      já estão preenchidas". Times novos ainda podem ser adicionados como pendentes (lista de espera).

### 3.4 Ainda na página inicial

- [ ] As divisões continuam mostrando **"0 de N vagas preenchidas"** — inscrição só ocupa vaga
      depois que o pagamento é confirmado.

---

## 4. Organizador: pagamentos

Aba **Inscrições** (filtre por divisão):

- [ ] Todos os times aparecem como **Aguardando pagamento**, origem **Formulário**.
- [ ] Contato (nome e WhatsApp) aparece aqui — e **não** aparece em lugar nenhum do site público.
- [ ] Duplas aparecem com as **fotos e os nomes dos dois jogadores** (sem nome de time); quartetos
      com brasão e nome.
- [ ] **Confirmar pagamento** em todos, menos a dupla `Rafa Dias / Julia Reis` → ficam **Confirmado**.
- [ ] Na dupla `Rafa Dias / Julia Reis`: menu `⋯` → **Cancelar inscrição** → **Cancelado**.
- [ ] **Adicionar time** (pelo painel): Quarteto Misto, `Galera do Vôlei`, 2H + 2M,
      marque **Pagamento já confirmado** → entra já confirmado, origem **Admin**.
- [ ] **Adicionar time** na Dupla Feminina (dupla eliminatória): 6 times com **Pagamento já
      confirmado**, nomes livres (ex.: `F1`…`F6`, duas jogadoras cada). O 7º → "As vagas desta
      divisão já estão preenchidas" se marcar confirmado; sem marcar, entra como pendente.
- [ ] Página inicial do celular: mostra "X de Y vagas preenchidas" por divisão e **Esgotada** na
      Dupla Feminina (sem precisar recarregar, ou ao recarregar).

---

## 5. Encerrar inscrições

- [ ] **Encerrar inscrições** → confirma → status **Inscrições encerradas**.
- [ ] Celular: título "Times inscritos" com os times **confirmados** de cada divisão.
- [ ] Dupla: aparecem as **duas fotos e os primeiros nomes**; sem foto, as iniciais.
- [ ] Quarteto: aparece o **brasão e o nome do time**.
- [ ] A dupla `Rafa Dias / Julia Reis` (cancelada) **não** aparece.
- [ ] `/register` agora diz que as inscrições não estão abertas.

---

## 6. Sorteio e agenda

### 6.1 Sorteio

Aba **Grupos e chaves**. O botão depende do tipo: **Sortear grupos** (Dupla Mista), **Montar
tabela** (Dupla Masculina) e **Montar chave** (Quarteto). Confirme cada um:

- [ ] A confirmação diz quantos times confirmados entram.
- [ ] Dupla Mista: 6 times confirmados em **2 grupos de 3**. Dupla Masculina: uma tabela com os 3.
- [ ] Quarteto (eliminatória simples): a chave já aparece montada com os jogos, sem grupos. Com 3
      times, um deles passa direto para a final (folga).
- [ ] Dupla Feminina (dupla eliminatória): chave dos vencedores, repescagem e grande final — 10
      jogos com 6 times.
- [ ] Tabelas de classificação zeradas.
- [ ] Aba **Inscrições**: aviso de que, com sorteio feito, não dá para mudar quem joga.
- [ ] **Desfazer sorteio** e sortear de novo funciona (antes de qualquer jogo começar).

### 6.2 Agenda (automática)

Aba **Agenda**: o sistema monta sozinho uma fila por quadra. Ninguém escolhe quadra ou horário.

- [ ] Cada quadra mostra sua ordem de categorias ("Dupla Mista → Dupla Masculina") e a fila de
      jogos com horário previsto ("prev. 08:00", "prev. 08:30"…).
- [ ] O primeiro jogo de cada quadra começa no **Horário do primeiro jogo** (08:00).
- [ ] Na Quadra 1, a Dupla Mista vem primeiro. A Dupla Masculina só entra antes do fim da Mista
      para não deixar a quadra parada (ex.: a eliminatória da Mista esperando os grupos na
      Quadra 2); assim que a Mista tem jogo pronto, ela volta a ter a vez.
- [ ] Nenhum time aparece em dois jogos no mesmo horário.
- [ ] Mude o **Horário do primeiro jogo** para 09:00 em **Dados** → previsões andam 1 hora.
      Volte para 08:00.
- [ ] Divisão sem quadra marcada → aviso amarelo "… jogos estão sem quadra".
- [ ] Na aba **Quadras**, troque a ordem da Quadra 1 → a Agenda muda junto.

------------------------------------------------------------- | ------------------------------------------------------------ |
| Dois jogos na **mesma quadra e mesmo horário** | [ ] Os dois ficam vermelhos: "Mesma quadra no mesmo horário" |
| Mesmo time em dois jogos no mesmo horário | [ ] "Time em dois jogos no mesmo horário" |
| Corrija tudo, use Quadra 1 e 2, horários 08:00, 08:40, 09:20… | [ ] **Salvar agenda** → "Agenda salva." |

---

## 7. Dia do torneio: ao vivo

### 7.1 Iniciar o torneio

- [ ] **Iniciar torneio** → confirma → status **Em andamento**.
- [ ] Celular: a página vira o **carrossel**, com uma aba por divisão que tem jogo.
- [ ] Computador (tela larga): o carrossel **troca de divisão sozinho** a cada 15 s, com a barrinha
      de tempo.
- [ ] Celular: **não** troca sozinho; você escolhe pelas abas.
- [ ] Do lado direito (ou embaixo no celular): tabela de classificação da divisão.
- [ ] TV: abra `/tv` em tela cheia → letras maiores, sem cursor, cabe sem rolar.

### 7.2 Mesário marcando um jogo

Na janela anônima (ou celular), entre com `mesa1@teste.com` / `mesa12345`:

- [ ] Abre a lista **Jogos para marcar**, com os jogos da Quadra 1.
- [ ] Abra o primeiro jogo → **Iniciar jogo** → confirma.
- [ ] Toque **Ponto para** o time da esquerda 3 vezes:
  - [ ] Placar no celular do mesário: 3 × 0, indicador "Sincronizado".
  - [ ] **No site e na TV, o placar muda em 1–2 segundos**, sem recarregar, com o selo **AO VIVO**.
- [ ] Leve um time até **11** pontos → aparece o aviso **Trocar de lado!** (só nesse ponto).
- [ ] Marque mais pontos, inclusive o outro time chegando a 11 → o aviso **não** volta nesse set.
- [ ] **Desfazer último ponto** → volta um ponto (no site também).
- [ ] **Inverter lados na tela** → só troca a posição na tela do mesário.

**Internet ruim (o teste mais importante):**

- [ ] No celular do mesário, ligue o **modo avião**.
- [ ] Marque 3 pontos → aparece "Sem conexão — 3 pendente(s)".
- [ ] **Recarregue a página** ainda sem internet → o jogo continua lá com os pontos pendentes.
- [ ] Desligue o modo avião → envia sozinho, "Sincronizado", e o site mostra os 3 pontos
      **sem repetir nenhum**.

**Dois aparelhos no mesmo jogo:**

- [ ] Abra o mesmo jogo em dois aparelhos (ou como organizador no painel e como mesário).
      Deixe um sem internet, marque ponto nos dois, volte a internet → aparece
      "O placar foi alterado em outro aparelho" com **Reenviar pontos** / **Descartar pontos**.

**Fim do jogo:**

- [ ] Marque até um time chegar a 21 com 2 de vantagem → "Jogo encerrado — vitória de …".
- [ ] Teste o 20 × 20: o jogo **não** acaba em 21 × 20, só com 2 de vantagem (ex.: 22 × 20).
- [ ] Site: o card do jogo sai de "ao vivo" e a **classificação atualiza** (J, V, pontos).

### 7.3 Organizador: correções e jogos pelo painel

Aba **Jogos**, clique num jogo:

| Teste                                | Informe                                         | Confira                                                  |
| ------------------------------------ | ----------------------------------------------- | -------------------------------------------------------- |
| Placar inválido                      | Set 1: `21` × `20`                              | [ ] Não deixa lançar (precisa de 2 de vantagem)          |
| Lançar placar de um jogo não marcado | Set 1: `21` × `15`, motivo `teste`              | [ ] Jogo vira **Encerrado**; classificação atualiza      |
| Corrigir um jogo já encerrado        | Set 1: `21` × `18`, motivo `correção`           | [ ] Placar muda e aparece no **Histórico de alterações** |
| WO                                   | Vencedor: um dos times, motivo `não compareceu` | [ ] Jogo vira **WO**, vencedor ganha                     |
| Zerar jogo                           | —                                               | [ ] Volta para **Agendado**, placar zerado               |

### 7.4 Classificação e desempate

Jogue (ou lance) todos os jogos de grupo. Na aba **Grupos e chaves** e no site:

- [ ] Ordem por **vitórias**; empate em vitórias → **razão de pontos** (pontos feitos ÷ sofridos).
- [ ] Se 3 times empatarem em tudo, aparece **"Empate: precisa de sorteio"** e o botão
      **Registrar sorteio de desempate** para você ordenar.

### 7.5 Eliminatória (depois dos grupos)

Na aba **Grupos e chaves**, a Dupla Mista mostra a **Tabela geral**: todos os 1º colocados, depois
os 2º… com uma linha marcando até onde passa.

- [ ] Os times acima da linha estão marcados como "Classificado"; no site, ficam destacados nas
      tabelas dos grupos.

Com todos os jogos de grupo encerrados → **Gerar eliminatória**:

- [ ] Cria a chave **por campanha**: 1º da tabela geral × último classificado, 2º × penúltimo.
- [ ] Os jogos entram sozinhos na fila da **Agenda**, depois dos jogos de grupo.
- [ ] Site: a direita passa a mostrar a **chave da eliminatória**.
- [ ] Semifinal em **melhor de 3**: o 3º set vai até **15** (pontos do set decisivo do 2.5),
      com uma única troca de lado quando o primeiro time chega a **8**.
- [ ] Vencedores das semifinais vão sozinhos para a final.

---

### 7.6 Dupla eliminatória

Na divisão de dupla eliminatória, **Montar chave** (com inscrições encerradas):

- [ ] Aparecem três blocos: **Chave dos vencedores**, **Repescagem (chave dos perdedores)** e
      **Grande final**. Com 6 times: 10 jogos no total.
- [ ] Ao terminar um jogo da chave dos vencedores, o vencedor avança e o **perdedor aparece na
      repescagem**, sem recarregar a página.
- [ ] Zerar esse jogo (Jogos → Zerar jogo) tira os dois times dos jogos seguintes.
- [ ] Quem perde na repescagem não aparece em mais nenhum jogo (eliminado com 2 derrotas).
- [ ] Faça o 2º colocado ganhar a final da chave dos vencedores: o 1º volta pela final da
      repescagem e pode ser campeão na grande final.
- [ ] Pódio: campeão e vice pela grande final; 3º = quem perdeu a final da repescagem.

## 8. Finalizar

- [ ] Com todos os jogos encerrados → **Finalizar torneio** → confirma.
- [ ] Site: **Resultados** com o pódio de cada divisão — Campeão, Vice e **3º lugar** (os dois
      perdedores da semifinal, sem disputa de 3º).
- [ ] Pontos corridos (Dupla Masculina): pódio pela tabela.
- [ ] Eliminatória simples (Quarteto): campeão e vice pela final.
- [ ] Mesário: não aparece mais nenhum jogo para marcar.

---

## 9. Configurações e permissões

- [ ] Menu **Exibição**: mude o tempo do carrossel para `5` segundos → o carrossel do site passa
      a trocar a cada 5 s.
- [ ] Mesário tentando abrir `/admin` → não tem acesso.
- [ ] **Usuários** → desativar o mesário → ele não consegue mais entrar.
- [ ] Organizador não consegue desativar a si mesmo.
- [ ] **Sair** → volta para o login; voltar no navegador não reabre o painel.

---

## 10. Telas (aparência)

Confira no **celular**, no **computador** e na **TV** (ou monitor grande):

- [ ] Nada cortado ou sobreposto (nomes, placar, tabela).
- [ ] Placar legível de longe na TV.
- [ ] Fotos das duplas e brasões aparecem; sem foto, iniciais.
- [ ] Compartilhar o link do site no WhatsApp mostra a prévia com nome do torneio.

---

## Se algo der errado

Anote: **o passo**, **o que você fez**, **o que apareceu** (print ajuda) e **em qual aparelho**.
Erros no servidor também ficam registrados nos logs (e no Sentry, quando estiver ligado).
