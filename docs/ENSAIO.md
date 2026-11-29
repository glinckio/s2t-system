# Ensaio geral

Simular o dia do torneio com pessoas reais, aparelhos reais e a internet do local (ou parecida),
antes de fevereiro. Objetivo: achar o que o teste automático não acha — telas difíceis de ler
no sol, botão pequeno, Wi‑Fi que cai, mesário que não entende um passo.

Duração sugerida: 2 horas. Fazer no **ambiente de staging** (Etapa 9), nunca em produção.

## Quem participa

| Papel                 | Quantas pessoas | Aparelho                                        |
| --------------------- | --------------- | ----------------------------------------------- |
| Organizador (admin)   | 1               | Notebook + celular                              |
| Mesário               | 1 por quadra    | Celular próprio (Android e iPhone, se possível) |
| Público               | 3 ou mais       | Celulares variados, em Wi‑Fi e em 4G            |
| TV                    | 1 ou 2          | A TV (ou um monitor grande) com o navegador     |
| Observador / anotador | 1               | Papel ou planilha para anotar problemas         |

## Antes de começar

- [ ] Staging no ar, com o torneio de ensaio criado e em destaque.
- [ ] Divisões e times parecidos com os reais (ao menos uma dupla com fotos e um quarteto).
- [ ] Mesários com usuário criado e quadra atribuída.
- [ ] TV aberta em `/tv`, tela cheia, sem proteção de tela.
- [ ] Monitor de disponibilidade apontando para `/health/ready` e alertas do Sentry chegando.

## Roteiro

1. **Inscrições (15 min).** Duas pessoas do "público" se inscrevem pelo celular, com foto.
   O organizador confirma o pagamento de uma e cancela a outra. A tela pública mostra só a confirmada.
2. **Montagem (15 min).** Encerrar inscrições → sortear grupos → montar a agenda → iniciar o torneio.
   Conferir na TV que o carrossel aparece sozinho.
3. **Jogos (60 min).** Todas as quadras ao mesmo tempo. Cada mesário marca pelo menos um jogo inteiro.
   O público acompanha no celular; o observador compara o placar da TV com o da quadra.
4. **Falhas provocadas (20 min)** — uma de cada vez, anotando o que cada pessoa viu:
   - Mesário liga o modo avião por 1 minuto no meio do set, marca pontos e desliga o modo avião.
     Os pontos devem chegar sozinhos, sem repetir.
   - Dois aparelhos abrem o mesmo jogo e marcam pontos ao mesmo tempo (deve aparecer o aviso de conflito).
   - Mesário marca um ponto errado e desfaz.
   - Organizador corrige um placar já encerrado pelo painel (fica no histórico).
   - Desligar e religar o roteador do local: TV e celulares devem voltar sozinhos em até 1 minuto.
   - Reiniciar a API no staging com jogo em andamento: tudo volta sem recarregar a página.
5. **Encerramento (10 min).** Finalizar o torneio e conferir o pódio na TV e no celular.

## O que anotar

- Qualquer número diferente entre quadra, TV e celular (com horário).
- Telas difíceis de ler (sol, distância da TV, tamanho da letra).
- Passos em que alguém travou ou perguntou "e agora?".
- Tempo entre o ponto no celular do mesário e o ponto na TV (deve ser menos de 2 segundos).
- Erros no Sentry durante o ensaio.

## Depois

Transformar cada anotação em tarefa, corrigir o que for bloqueante e, se houve mudança grande,
repetir só a parte afetada do roteiro.
