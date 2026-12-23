# Roteiro de teste no celular

Para fazer antes de soltar uma release, no **APK (Android)** e no **iPhone (IPA ou TestFlight)**.
Marque cada item; se algo falhar, anote o aparelho, a versão do sistema e o que aconteceu.

Precisa de: o celular com a versão nova instalada, e um segundo aparelho (outro celular ou o navegador do PC) para as partidas online.

## 1. Instalação e abertura

- [ ] O app abre sem tela branca e mostra a versão nova em Configurações/Perfil.
- [ ] Atualizando por cima da versão anterior, o perfil, as conquistas e o histórico continuam lá.
- [ ] Sem internet (modo avião), o app abre e dá para jogar contra bots.

## 2. Partida contra bots

- [ ] A distribuição coloca as cartas na mesa uma a uma, acompanhando a animação.
- [ ] Comprar do baralho, trocar com uma carta da mão e descartar: as animações não travam nem se atropelam.
- [ ] Usar uma carta com poder (revelar/espiar): a revelação aparece e a carta vai para o descarte depois.
- [ ] A pilha de descarte mostra a carta nova na hora (sem atraso de segundos).
- [ ] Os bots só compram do baralho e, em algum momento, declaram Cunoku.
- [ ] No fácil, o bot declara mais tarde (por volta da rodada 9); no difícil, mais cedo.
- [ ] Contra o Professor aparecem as dicas durante a partida.
- [ ] O fim de jogo cabe na tela mesmo com muitas cartas (girar o celular também).
- [ ] A partida aparece no **Histórico**.

## 3. Aviso dos 10 segundos

- [ ] Numa partida online, na sua vez, o alerta dos 10s aparece e vibra/toca.
- [ ] **Com a tela apagada** (ou o app em segundo plano), chega a notificação de que é a sua vez.
- [ ] Tocar na notificação abre o app de volta na partida.
- [ ] Com o som desligado nas configurações do jogo, o alerta não toca.

## 4. Online

- [ ] Criar sala, copiar o código com o botão e entrar pelo outro aparelho.
- [ ] O botão **Trocar** gera um código novo.
- [ ] **Copiar convite para o Discord** cola um texto com o link e o código.
- [ ] Abrir o link do convite no outro aparelho leva direto à sala.
- [ ] Emotes animados aparecem nos dois aparelhos.

## 4b. Avisos com o app fechado (push)

Precisa da conta do ranking e das chaves configuradas (ver docs/AVISOS_PUSH.md).

- [ ] Em Amigos, no quadro do sino ("Receba um aviso quando for sua vez…"), tocar **Ativar**: o sistema pede permissão de notificação.
- [ ] Numa partida online, feche o app por completo: quando chegar sua vez, chega a notificação **Sua vez no Cunoku!**.
- [ ] Tocar na notificação abre o jogo direto na sala.
- [ ] Com o jogo aberto na tela, a notificação não aparece (o aviso fica dentro do jogo).
- [ ] Um amigo te chama na sala de espera com o app fechado: chega **Fulano te chamou para jogar**; tocar leva para a sala.
- [ ] **Desligar** os avisos: nenhuma notificação chega mais.
- [ ] iPhone pelo Safari: só funciona com o site na Tela de Início; sem isso aparece a dica.

## 4b2. Sons dos poderes

- [ ] Selo, Vento, Rei, Coringa e Rainha têm som próprio, e todos na mesa ouvem.
- [ ] Quando alguém mexe nas suas cartas, toca um aviso curto junto com a vibração.
- [ ] Quando alguém usa a Rainha, o som sai junto com a carta caindo na pilha, antes das 2 cartas voarem.
- [ ] Reações e frases têm som, e os botões fazem um clique discreto, sem atraso.
- [ ] Vencer um bot pela primeira vez toca o som de prêmio do álbum.
- [ ] Com a música ligada, os sons dos poderes ainda são ouvidos, sem estourar.

## 4c. Nomes, denúncia e bloqueio

Precisa de dois aparelhos, cada um com a sua conta.

- [ ] Entrar numa sala com um palavrão no nome: o jogo recusa e pede outro.
- [ ] Na mesa online, a engrenagem mostra **Jogadores da mesa**. Denunciar o outro jogador: aparece o agradecimento.
- [ ] Bloquear o outro jogador: o nome vira **Bloqueado** e as reações dele não aparecem mais. No aparelho dele nada muda.
- [ ] Criar outra sala e passar o código: quem você bloqueou não consegue entrar.
- [ ] Em Amigos, a pessoa aparece em **Bloqueados**; **Desbloquear** libera de novo.
- [ ] Em `/admin`, com a sua conta de administrador, a denúncia aparece em **Denúncias**.
- [ ] No cadastro, sem marcar a idade, a conta não é criada.
- [ ] Configurações → **Suporte** abre a página com o contato.

## 5. Reconexão

- [ ] Durante a partida, ligar o modo avião por ~10s no celular: no outro aparelho aparece o aviso de reconexão com a contagem.
- [ ] Desligar o modo avião: o celular volta ao mesmo assento, com as mesmas cartas.
- [ ] Fechar o app por completo e abrir de novo durante a partida: volta para a sala.
- [ ] Ficar fora mais tempo que a contagem: a partida segue sem travar para os outros.

## 6. Modo espectador

- [ ] Na tela inicial, digitar o código de uma sala em andamento e tocar **Só assistir**.
- [ ] O espectador vê a mesa com o selo "Assistindo", sem ocupar vaga (a sala continua com o mesmo número de jogadores).
- [ ] O espectador não vê as cartas escondidas de ninguém e não consegue jogar.
- [ ] A partida termina e o espectador vê o resultado.

## 7. Perfil público, ranking e estatísticas

- [ ] Logado na conta do ranking: **Copiar link do meu perfil público** e abrir o link em outro aparelho.
- [ ] O perfil mostra posição, vitórias, partidas, aproveitamento e conquistas.
- [ ] No ranking, tocar em um jogador abre o perfil dele.
- [ ] No fim do ranking, **Estatísticas do jogo** abre a página com os números (depois de algumas partidas, os contadores sobem).

## 8. Aparência e sistema

- [ ] Teclado aberto: o campo de nome e o botão continuam visíveis.
- [ ] Receber uma ligação ou trocar de app no meio da partida: ao voltar, a mesa e o som continuam certos.
- [ ] Fonte do sistema no tamanho grande: nada fica cortado no menu nem na mesa.
- [ ] 15 minutos de partida: o aparelho não esquenta demais e as animações não ficam lentas.

- [ ] Tema claro, escuro e o tema da estação trocam sem precisar reiniciar.
- [ ] De 22 a 31 de dezembro, o menu oferece a **Mesa de Natal**; a neve não atrapalha as cartas e desliga em **Verso e tapete**.
- [ ] Música e efeitos ligam/desligam separadamente.
- [ ] Nada fica embaixo do entalhe (notch) ou da barra de gestos, em pé e deitado.

## 9. Desafio e fila com bots

- [ ] No fim de uma partida contra bots, **Desafiar amigo** abre a janela de compartilhar com o texto e o link.
- [ ] O link abre a tela do desafio (no app instalado e no navegador), e o final diz se a pontuação foi batida.
- [ ] Sozinho na **Fila rápida** por 30 segundos, aparece **Jogar com bots**, e a partida começa na hora.

## 10. Navegador (site)

- [ ] O site abre sempre na versão mais nova (sem aviso de "nova versão para baixar").
- [ ] Aparece o convite "experimente o app", com os links do APK e do iPhone; fechar o convite esconde por alguns dias.

## Registro

| Data | Versão | Aparelho e sistema | Falhou em |
| --- | --- | --- | --- |
| | | | |
