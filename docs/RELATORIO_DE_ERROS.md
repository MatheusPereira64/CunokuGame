# Relatório de erros (Sentry)

Quando o jogo quebra no aparelho de alguém, o Sentry avisa e mostra em que parte do código foi.

- Projeto: **cunoku-frontend**, na organização **MP Software and Technology**. Os erros ficam em [Issues](https://mp-software-and-technology.sentry.io/issues/).
- O endereço do projeto (DSN) está no secret `SENTRY_DSN` do GitHub. Sem ele, nada é carregado nem enviado.
- O DSN entra na hora do build: sites e aplicativos publicados antes de o secret existir continuam sem relatório.
- O modo de desenvolvimento nunca envia nada.

## O que é enviado

- O erro, a versão do jogo, o navegador ou aparelho, e se foi no site ou no aplicativo.
- O caminho até o erro (páginas abertas e chamadas ao servidor), com o código da sala trocado por `:code` e sem o id do jogador.
- País e cidade aproximada, que o Sentry calcula pela conexão.

Não vão nome, e-mail, IP, cartas nem gravação de tela. Falhas comuns de internet são ignoradas.

A lista do que fica desligado está em `client/src/lib/errorReporting.ts`. O SDK coleta tudo por padrão; se uma atualização criar uma categoria nova, a compilação falha até alguém decidir sobre ela.

## Trocar o DSN

Copie o novo em **Settings → Projects → cunoku-frontend → Client Keys (DSN)** e rode o comando, que pede o valor:

```powershell
gh secret set SENTRY_DSN
```

## Código legível nos erros (source maps)

O código publicado é compactado. Para o Sentry mostrar o arquivo e a linha de verdade, o build do site e dos aplicativos envia os mapas do código para lá. Eles não ficam no site nem nos aplicativos.

Isso só acontece com o secret `SENTRY_AUTH_TOKEN`:

1. Crie o token em [Organization Tokens](https://mp-software-and-technology.sentry.io/settings/auth-tokens/).
2. Rode o comando e cole o token quando ele pedir:

```powershell
gh secret set SENTRY_AUTH_TOKEN
```

Sem o token, ou se o envio falhar, o build continua normalmente e os erros chegam com o código compactado. Na falha, o GitHub mostra o aviso "Mapas do código não enviados ao Sentry".
