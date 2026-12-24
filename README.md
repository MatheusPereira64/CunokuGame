<div align="center">

# Cunoku 九

**Um jogo de cartas de estratégia e blefe, com tema de mesa japonesa.**

Termine a partida com a **menor soma de cartas**, mesmo sem poder ver a própria mão.

[![Última versão](https://img.shields.io/github/v/release/MatheusPereira64/CunokuGame?label=vers%C3%A3o)](https://github.com/MatheusPereira64/CunokuGame/releases/latest)
[![CI](https://github.com/MatheusPereira64/CunokuGame/actions/workflows/ci.yml/badge.svg)](https://github.com/MatheusPereira64/CunokuGame/actions/workflows/ci.yml)

[**Jogar no navegador**](https://cunoku.cunokugame.workers.dev) · [**Baixar o app**](https://github.com/MatheusPereira64/CunokuGame/releases/latest) · [Regras](#como-jogar) · [Rodar localmente](#rodar-localmente)

<img src="docs/screenshots/mesa.jpg" alt="Mesa com os bots Mimi e Rei Dragão: a Rainha do Rei Dragão aparece revelada, só para quem usou o poder, enquanto a Mimi pensa na jogada" width="720">

</div>

## O que tem no jogo

- **Jogue como quiser:** sala com amigos por código ou link, fila rápida (se ninguém aparecer em 30 segundos, você começa com bots), 2 contra 2, torneio por pontos, Wi‑Fi local ou partida contra bots, que também funciona sem internet
- **Regras da sala:** o anfitrião escolhe o tempo de cada vez, as rodadas depois do Cunoku e quais poderes valem
- **Bots com personalidade:** 21 bots com nome, rosto, raridade e jeito próprio de jogar, mais um especial de Natal. Quem você vence entra no álbum. Nas dificuldades há ainda o Professor, que comenta a sua jogada, e o Reflexo, que joga como você
- **Desafie um amigo:** no fim de uma partida contra bots, um link repete as mesmas cartas e os mesmos bots para ele tentar bater a sua pontuação
- **Evento de Natal:** tapete, verso de carta e neve voltam sozinhos todo ano, de 22 a 31 de dezembro
- **Partidas online:** revanche com os mesmos jogadores, volta ao mesmo lugar se a conexão cair, modo espectador, emotes e frases rápidas
- **Amigos e clubes:** veja quem está online, chame para a sala e some pontos com o seu clube
- **Competição:** desafio diário, liga semanal com divisões, ranking global e perfil público
- **Coleção:** desafios da semana e conquistas que liberam versos de carta, tapetes e emotes
- **Aprenda jogando:** tutorial guiado contra um bot e uma dica na primeira vez que cada poder aparece
- **Acessibilidade:** modo daltônico com baralho de 4 cores, opção de menos movimento, leitor de tela e teclado
- **Três idiomas:** português, espanhol e inglês
- **Em qualquer tela:** navegador, Android (APK) e iPhone (IPA sem assinatura, para instalar por sideload), com layout próprio para celular deitado

## Telas

### Menu

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/menu-jogar.jpg" alt="Aba Jogar com os modos de partida, o desafio diário e as regras"><br><sub>Jogar</sub></td>
    <td width="25%"><img src="docs/screenshots/menu-social.jpg" alt="Aba Social com liga, amigos, ranking e histórico"><br><sub>Social</sub></td>
    <td width="25%"><img src="docs/screenshots/menu-colecao.jpg" alt="Aba Coleção com álbum de bots, desafios da semana e verso e tapete"><br><sub>Coleção</sub></td>
    <td width="25%"><img src="docs/screenshots/menu-perfil.jpg" alt="Aba Perfil com ícone, nome e números do jogador"><br><sub>Perfil</sub></td>
  </tr>
</table>

### Partida

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/lobby.jpg" alt="Sala de espera com o código da sala e três jogadores sentados"><br><sub>Sala de espera, com convite por link ou para o Discord</sub></td>
    <td width="50%"><img src="docs/screenshots/regras-sala.jpg" alt="Painel das regras da sala com tempo, rodadas finais, torneio, equipes e poderes"><br><sub>O anfitrião escolhe as regras da sala</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/dica.jpg" alt="Dica explicando o poder do 9 ao lado da carta comprada"><br><sub>Dica na primeira vez que cada poder aparece</sub></td>
    <td width="50%"><img src="docs/screenshots/habilidade.jpg" alt="Escolha das duas cartas da troca, ligadas por uma linha tracejada"><br><sub>Escolha do alvo direto na mesa</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/troca.jpg" alt="Setas ligando a carta 1 de Aiko à carta 4 do Rei Dragão, com as cartas no caminho"><br><sub>Troca: as setas mostram para onde cada carta foi</sub></td>
    <td width="50%"><img src="docs/screenshots/emotes.jpg" alt="Caixa de emotes e frases rápidas aberta sobre a mesa"><br><sub>Emotes e frases rápidas durante a partida</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/cunoku.jpg" alt="Anúncio de tela cheia com o texto CUNOKU"><br><sub>Quando alguém declara Cunoku, as rodadas finais começam</sub></td>
    <td width="50%"><img src="docs/screenshots/fim.jpg" alt="Fim de jogo com as cartas e os pontos de cada jogador e dois desafios da semana completos"><br><sub>Fim de jogo: as mãos abertas, os pontos e os desafios completos</sub></td>
  </tr>
</table>

### Coleção e acessibilidade

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/album.jpg" alt="Álbum de bots separado por raridade, com os já vencidos marcados"><br><sub>Álbum de bots</sub></td>
    <td width="25%"><img src="docs/screenshots/desafios.jpg" alt="Três desafios da semana, dois deles completos"><br><sub>Desafios da semana</sub></td>
    <td width="25%"><img src="docs/screenshots/temas.jpg" alt="Versos de carta e tapetes, alguns ainda bloqueados"><br><sub>Verso e tapete</sub></td>
    <td width="25%"><img src="docs/screenshots/acessibilidade.jpg" alt="Opções de modo daltônico, com cartas de 4 cores, e de menos movimento"><br><sub>Acessibilidade</sub></td>
  </tr>
</table>

## Como jogar

### Objetivo

Ter a **menor soma de cartas** quando a partida acabar. Cada jogador começa com 4 cartas viradas para baixo, e ninguém sabe o que tem na mão até usar um poder. A partida aceita de 2 a 6 jogadores.

### Valor das cartas

| Carta | Pontos |
|---|---|
| Coringa | **-1** |
| Rei | **0** |
| Ás | 1 |
| 2 a 10 | o próprio número |
| Valete | 11 |
| Rainha | 12 |

### Seu turno

1. **Compre** uma carta do baralho. A pilha de descarte não serve para comprar.
2. **Decida** o que fazer com ela:
   - substituir uma carta da sua mão, descartando a antiga;
   - descartá-la direto na pilha;
   - usar o poder dela.

Nas partidas online com 2 ou mais pessoas, cada vez tem **60 segundos**, ou o tempo que o anfitrião escolher (de 20 a 120). Se o tempo acabar, o jogo compra e descarta pelo jogador.

### Poderes

| Carta | Poder |
|---|---|
| **Ás e 2** (Vento 風) | Embaralha a mão de um oponente, que esquece o que sabia sobre ela. Todos veem quem foi atingido, e a soma dele não muda. |
| **3 e 4** (Selo) | Sela uma carta da mesa: ela não pode ser vista, trocada nem descartada até chegar de novo a sua vez. |
| **5 e 6** | Olha uma carta de um oponente. Ela fica revelada por 20 segundos, só para você. |
| **7 e 8** | Olha uma carta sua por 20 segundos. |
| **9 e 10** | Faz 2 jogadores trocarem 1 carta: você e outro, ou dois outros jogadores. |
| **Valete** | Você compra outra carta e é obrigado a substituir uma da sua mão por ela. |
| **Rainha** | Um oponente compra 2 cartas e você compra 1, respeitando o limite de 6 cartas na mão. |
| **Rei** | Revela todas as suas cartas ou as de um jogador por 20 segundos, só para você. Cartas seladas continuam viradas. |
| **Coringa** | Revela as cartas de todos por 40 segundos, só para você, e permite forçar um jogador a trocar uma carta por uma do baralho. |

### Descarte e punição

O descarte é uma **ação livre**: a qualquer momento, mesmo fora da sua vez, você pode descartar uma carta da mão que tenha o **mesmo número ou letra** da carta no topo da pilha, seja qual for o naipe (por exemplo, 7 sobre 7). Acertar não encerra a vez de ninguém. Só não dá para fazer isso na sua vez depois de comprar.

Mas é um risco: você não precisa conhecer a carta para tentar e, se errar, compra **2 cartas de punição**. Quem já tem 6 cartas perde a vez: a atual, se for a dela, ou a próxima, se errou fora dela.

### Fim da partida

A partir da **rodada 5**, um jogador satisfeito com as próprias cartas pode declarar **Cunoku**. Todos jogam mais **3 rodadas** (ou 1 ou 2, se a sala mudar a regra), contadas a partir do turno de quem declarou. Depois as cartas são reveladas e somadas, e **vence quem tiver menos pontos**.

### Outros modos

- **2 contra 2:** com 4 jogadores, quem senta frente a frente forma dupla, e vence a dupla com menos pontos somados
- **Torneio:** várias partidas seguidas com os pontos somados, até alguém passar da meta de 50, 100 ou 150

As regras também ficam em [`docs/Rules.md`](docs/Rules.md) e dentro do próprio jogo, numa colinha disponível durante a partida.

## Competição

- **Desafio diário:** a mesma seed para todos contra 3 bots, com uma tentativa por dia (UTC), streak e ranking do dia
- **Liga semanal:** soma os pontos do desafio e de partidas online com 2 ou mais pessoas com conta, e zera toda segunda (UTC). Tem as divisões Bronze, Prata e Ouro, com subida e queda no fim da semana
- **Clubes:** os pontos da liga de todos os membros somam no ranking de clubes da semana
- **Desafios da semana:** 3 metas novas por semana, contadas no próprio aparelho, sem precisar de conta
- **Contas:** e-mail e senha, com o nome de usuário escolhido depois do cadastro. Os resultados são calculados no servidor. Ainda não há recuperação de senha

O desafio diário, a liga, os clubes e as contas precisam de um servidor com banco de dados. Sem `DATABASE_URL`, eles ficam indisponíveis.

## Rodar localmente

Requer **Node 22+**.

```bash
npm install
npm run dev
```

O jogo abre em `http://localhost:5000`. Em desenvolvimento, sem banco, as salas ficam em memória. Para contas, ranking e competição, defina `DATABASE_URL` com uma conexão Postgres e crie as tabelas:

```bash
npx tsx script/init-db.ts
```

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor local (também serve para jogar na mesma Wi‑Fi) |
| `npm run build` e `npm start` | Monólito Node (Railway, Render ou local) |
| `npm run dev:cf` | Worker local com Wrangler |
| `npm run deploy:cf` | Publica na Cloudflare |
| `npm run check` | Verificação de tipos |
| `npm test` | Testes |
| `npm run test:e2e` | Testes no navegador com Playwright (rode `npm run build` antes) |
| `npm run ci` | Tipos, testes e build |

## Tecnologias

- **Frontend:** React, TypeScript, Tailwind CSS, shadcn/ui, Framer Motion e Vite
- **Servidor local:** Express e WebSockets (`ws`)
- **Servidor online:** Cloudflare Workers e Durable Objects
- **Banco:** PostgreSQL com Drizzle ORM (Neon recomendado na nuvem)
- **Mobile:** Capacitor

## Estrutura do projeto

```
├── client/          # Frontend React + TypeScript
├── server/          # Backend Express + WebSockets (LAN / Node)
├── worker/          # Cloudflare Worker + Durable Objects (online)
├── shared/          # Código compartilhado (tipos, regras dos poderes, bots, ranking)
├── e2e/             # Testes no navegador (Playwright)
├── android/ ios/    # Projetos Capacitor
├── releases/        # Notas de cada versão
└── docs/            # Regras, deploy e capturas de tela
```

## Deploy

O caminho recomendado é a Cloudflare. O guia completo está em [`docs/DEPLOY.md`](docs/DEPLOY.md).

```bash
npx wrangler login
npx wrangler secret put DATABASE_URL
npm run deploy:cf
```

Como alternativa, Railway ou Render com `npm run build` e `npm start`.

## Licença

O Cunoku é um projeto **proprietário**: todos os direitos reservados a Matheus Pereira. O código está visível para estudo, mas não pode ser copiado, modificado, publicado nem usado com fins comerciais sem autorização por escrito. Veja o [LICENSE](LICENSE).

Contribuições são feitas só por pessoas com acesso ao projeto, nos termos do [CONTRIBUTING.md](CONTRIBUTING.md).

### Créditos

- Trilhas sonoras (`client/public/audio/soundtrack`) e efeitos sonoros (`client/public/audio/sfx`): a origem e a licença de cada arquivo estão em [`docs/AUDIO_ORIGEM.md`](docs/AUDIO_ORIGEM.md).
