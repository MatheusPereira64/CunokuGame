# Painel de administração

O endereço `/admin` (por exemplo, `https://cunoku.cunokugame.workers.dev/admin`) mostra:

- **Visão geral:** contas, contas novas e ativas na semana, quem está online, salas abertas, partidas dos últimos 30 dias, aparelhos com avisos e clubes;
- **Contas:** busca por nome, @usuário ou ID, ordenadas pelas mais novas, por partidas ou por quem apareceu por último;
- **Salas:** salas sem vencedor criadas nas últimas 12 horas, com jogadores e rodada (atualiza a cada 30 segundos).

O painel mostra só se a conta tem e-mail vinculado; o endereço e as senhas não saem do servidor.

## Liberar a sua conta

Entram as contas listadas numa destas variáveis do servidor. Sem nenhuma delas, ninguém entra.

| Variável | Valor | Exemplo |
| --- | --- | --- |
| `ADMIN_EMAILS` | e-mail com que você entra no jogo | `voce@exemplo.com` |
| `ADMIN_PLAYER_IDS` | ID da conta (aparece em `/admin` para quem ainda não é admin) | `ad6a461a-…` |

Para mais de uma conta, separe os valores por vírgula. Maiúsculas e minúsculas no e-mail não importam.

### Pelo e-mail

1. **Antes**, confira que você já entra no jogo com esse e-mail (em **Seu perfil**). O jogo não confirma e-mails: se o endereço ainda estiver livre, qualquer pessoa pode criar uma conta com ele e ganhar o painel. Como cada e-mail só pode estar em uma conta, depois de vinculado à sua ninguém mais usa.
2. Cadastre no Worker (o comando pede o valor; cole o seu e-mail):

   ```powershell
   npx wrangler secret put ADMIN_EMAILS
   ```

3. Abra `/admin` logado nessa conta.

### Pelo ID

1. Entre na sua conta no jogo e abra `/admin`. A página mostra o **ID da sua conta**, com um botão para copiar.
2. Cadastre:

   ```powershell
   npx wrangler secret put ADMIN_PLAYER_IDS
   ```

No servidor Node (rede local / desenvolvimento), use as variáveis de ambiente com o mesmo formato.
