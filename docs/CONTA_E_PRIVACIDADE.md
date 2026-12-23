# Conta e privacidade

| Página | Endereço | Para que serve |
| --- | --- | --- |
| Política de privacidade | `/privacidade` | Link pedido pelas lojas e mostrado no cadastro e nas configurações |
| Suporte | `/suporte` | Endereço de suporte das lojas: contato, denúncias e conta suspensa |
| Excluir conta | `/excluir-conta` | Funciona no app e na web, sem instalar nada (exigência do Google Play) |

No Play Console, use os endereços completos: `https://cunoku.cunokugame.workers.dev/privacidade` e `https://cunoku.cunokugame.workers.dev/excluir-conta`.

## Contato

Os pedidos sobre dados chegam pelo formulário público **Privacidade e dados** do GitHub (`.github/ISSUE_TEMPLATE/privacy_request.yml`). O link só abre o formulário depois que ele estiver na `main`.

Para trocar por um e-mail, preencha `CONTACT_EMAIL` em `client/src/lib/contact.ts`. Ele aparece para todo mundo.

## Idade mínima

O cadastro pede para a pessoa confirmar que tem `MIN_ACCOUNT_AGE` anos ou mais (`client/src/lib/minAge.ts`). O número aparece no cadastro e na política. Contas que já existem não mudam, e a confirmação não fica guardada.

O ECA Digital (Lei 15.211/2025, art. 24) pede que contas de quem tem até 16 anos fiquem ligadas à conta de um responsável. O jogo não tem esse vínculo. Confira com um advogado se a idade escolhida e a confirmação por autodeclaração bastam para o seu caso.

## Mudou o que o jogo coleta?

1. Atualize o texto nos três idiomas e a data em `client/src/content/privacyPolicy.ts`.
2. Tabela nova com o ID da conta? Apague as linhas dela em `eraseAccount`, em `shared/accountService.ts`, e inclua uma linha no teste que procura o ID em todas as colunas do banco.
3. Atualize as respostas das lojas em `docs/lojas/README.md` e nos formulários.

## Medição anônima

O painel `/admin` mostra quem volta, até onde chegam os novatos e quantas partidas terminam. O aparelho manda só o passo e o dia; a tabela `metric_daily` guarda a soma. O código está em `shared/usageMetrics.ts` e `client/src/lib/usage.ts`.

Aparelhos que já tinham o jogo antes da medição contam nas aberturas e nas partidas, mas não como novatos. No Play Console, declare "Interações com o app" como dado coletado para análise e não ligado à identidade.

## Mesas online antigas

As mesas são apagadas cerca de 30 dias depois de criadas (`ROOM_RETENTION_DAYS`, em `shared/roomRetention.ts`). No Cloudflare, o cron de `wrangler.toml` roda todo dia; no servidor Node, a limpeza roda ao subir e a cada 24 horas. Mudou o prazo? Mude também o texto da política.

Salas com resultado da liga ou do desafio diário perdem os nomes e as jogadas, e o código continua ocupado. Os resultados não são apagados.

## Recuperação de senha

O jogo envia um código de 6 números por e-mail. Ele vale 15 minutos, funciona uma vez e aceita 5 tentativas. Cada conta recebe no máximo 1 código por minuto e 5 por dia. Trocar a senha encerra a sessão em todos os aparelhos.

O envio usa a [Brevo](https://www.brevo.com). Sem as duas variáveis abaixo, o botão **Esqueci a senha** não aparece.

| Variável | Valor |
| --- | --- |
| `BREVO_API_KEY` | chave de API criada na Brevo |
| `MAIL_FROM` | endereço que envia, confirmado na Brevo como remetente |

1. Crie um e-mail só para o jogo. Não use o pessoal: quem recebe o código pode ver o endereço.
2. Crie a conta na Brevo e confirme esse e-mail em **Senders**.
3. Crie a chave de API e cadastre as duas variáveis. Cada comando pede o valor:

   ```powershell
   npx wrangler secret put BREVO_API_KEY
   ```

   ```powershell
   npx wrangler secret put MAIL_FROM
   ```

4. Peça um código com a sua própria conta e confira se ele chega, inclusive no spam.

Sem domínio próprio, a Brevo troca o remetente por um endereço dela, e parte dos e-mails pode cair no spam. Com um domínio autenticado na Brevo, isso se resolve.

## Conta de administrador

As contas em `ADMIN_EMAILS` e `ADMIN_PLAYER_IDS` não podem ser excluídas pela página: com o e-mail livre, outra pessoa poderia se cadastrar com ele e abrir o painel. Tire a conta da variável antes de excluir.
