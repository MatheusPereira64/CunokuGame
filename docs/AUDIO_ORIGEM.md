# Origem do áudio

## Feitos para o Cunoku

| Arquivo | Música | Situação |
| --- | --- | --- |
| `soundtrack/match-brisa-de-bambu.mp3` | Brisa de Bambu | Original, composta em 23/12/2026 |
| `soundtrack/match-festival-das-lanternas.mp3` | Festival das Lanternas | Original, composta em 23/12/2026 |

As notas e os instrumentos estão em [`script/music/compose.py`](../script/music/compose.py), sem trecho nem amostra de terceiros. A composição foi feita com o Claude. Para gerar de novo (Python com `numpy`), rode o comando e converta os `.wav` para MP3 de 128 kbps:

```powershell
python script/music/compose.py musicas
```

## Com licença aberta

Baixadas em 24/12/2026 dos sites dos autores. A licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) permite uso comercial, em aplicativos e com edição, e **pede crédito**: ele está na página de Suporte do jogo (`client/src/pages/Support.tsx`). Tocam só quando o Imperador Han está na mesa.

| Arquivo | Música | Autor | De onde veio |
| --- | --- | --- | --- |
| `soundtrack/bot-imperador-shenyang.mp3` | Shenyang (ISRC USUAN1600066) | Kevin MacLeod | [incompetech.com](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600066) |
| `soundtrack/bot-imperador-chinatown.mp3` | Chinatown (Healing), versão em loop | PeriTune | [peritune.com](https://peritune.com/blog/2017/06/22/chinatown/) |

- **O que mudou:** volume igualado ao das outras músicas, MP3 de 128 kbps e, em Shenyang, o silêncio do fim cortado.
- **PeriTune:** as [regras do site](https://peritune.com/about/) mudaram em março de 2026, mas as músicas publicadas até fevereiro de 2026 continuam em CC BY 4.0. Esta é de 2017.

## Arquivos de fora

Situação em 23/12/2026, pelas informações gravadas nos arquivos originais do repositório (antes da compressão de 20/12). A busca na internet não achou nenhuma página que libere o uso deles.

| Arquivo | O que está gravado no arquivo | Situação |
| --- | --- | --- |
| `soundtrack/menu.mp3` | "Menu", Kung Fu Sound Team, álbum *All Star Racing* (2001) | Trilha de outro jogo. Sem licença conhecida |
| `soundtrack/match-frenzy.mp3` | "Stockcar Frenzy", mesmo grupo e álbum | Trilha de outro jogo. Sem licença conhecida |
| `soundtrack/match-pai-de-familia.mp3` | Nada | Origem desconhecida |
| `sfx/game-won.mp3` | "Game Won!", *Brawl Stars*, Supercell | Som de outro jogo. Sem licença conhecida |
| `sfx/game-lost.mp3` | "Game Lost...", *Brawl Stars*, Supercell | Som de outro jogo. Sem licença conhecida |

- **All Star Racing** é um jogo de PlayStation da Kung Fu Games. Os arquivos trazem "Ripped by Ryuken", ou seja, foram extraídos do jogo.
- **Brawl Stars:** os arquivos trazem "Ripped, Edited & Tagged by WalkthroughCheats". A [política da Supercell](https://supercell.com/en/fan-content-policy/) não permite criar outros produtos com o material dela, nem de graça.

Os demais sons são gerados pelo próprio jogo, sem arquivo: carta, vez e tempo em `client/src/utils/audioManager.ts`; Selo, Vento, Rei, Coringa, Rainha e o alerta de "mexeram nas suas cartas" em `client/src/utils/powerSounds.ts`; reações, botões e bot novo no álbum em `client/src/utils/arcadeSounds.ts`.

Sem uma licença que permita uso em aplicativo, esses cinco arquivos precisam ser trocados antes de publicar nas lojas. Eles também estão no site, no APK e neste repositório público.

## Ao colocar um áudio novo

Registre aqui: nome da faixa, autor, link de onde veio, licença (com link) e data do download. Guarde o comprovante ou o texto da licença. Confira se ela permite uso comercial, em aplicativos e com edição, e se pede crédito.
