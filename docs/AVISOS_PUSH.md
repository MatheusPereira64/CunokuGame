# Avisos com o app fechado (push)

O jogo avisa a pessoa quando **é a vez dela** numa partida online e ela está com o jogo fechado, e quando **um amigo a chama** para uma sala. Os avisos são da conta do ranking: quem não entrou na conta não recebe.

| Onde | Como funciona | O que precisa |
|---|---|---|
| Site no computador e no Android | Web Push | Chaves VAPID na Cloudflare (passo 1) |
| Site no iPhone (iOS 16.4+) | Web Push, só com o site **adicionado à Tela de Início** | Passo 1 |
| App Android (APK) | Firebase Cloud Messaging | Passos 1 e 2 |
| App iPhone (IPA pelo AltStore) | Não dá: o push da Apple exige a conta paga de desenvolvedor | — |

Sem as chaves configuradas, nada quebra: o botão de ligar avisos só diz que ainda não estão disponíveis.

## 1. Web Push (site)

No terminal, na pasta do projeto:

```bash
npx wrangler login
node script/setup-push.mjs
```

O script gera as chaves e grava como *secrets* do Worker (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`). A chave privada não aparece na tela. Vale a partir do próximo acesso.

> Rodar o script de novo troca as chaves: quem já tinha ligado os avisos no navegador precisa ligar de novo.

## 2. Android (Firebase)

1. Em <https://console.firebase.google.com>, **Criar projeto** (pode chamar de Cunoku; o Google Analytics pode ficar desligado).
2. No projeto, **Adicionar app → Android**, com o nome do pacote **`com.cunoku.game`**. Baixe o **`google-services.json`** (os outros passos do assistente podem ser pulados).
3. No GitHub: **Settings → Secrets and variables → Actions → New repository secret**
   - Nome: `GOOGLE_SERVICES_JSON`
   - Valor: o conteúdo inteiro do `google-services.json`
4. No Firebase: **Configurações do projeto → Contas de serviço → Gerar nova chave privada**. Vai baixar um arquivo `.json`.
5. No terminal:

   ```bash
   node script/setup-push.mjs caminho/para/a-chave.json
   ```

   Isso grava as chaves do Web Push e a conta de serviço (`FCM_SERVICE_ACCOUNT`) na Cloudflare.
   **Depois apague o arquivo da chave** do computador: ele dá acesso ao envio de avisos.
6. A próxima release gera o APK já com o Firebase (o workflow grava o `google-services.json` a partir do secret).

## Como a pessoa liga os avisos

Na tela **Amigos** (ícone de pessoas no topo da tela inicial), com a conta logada, no quadro do sino ("Receba um aviso quando for sua vez…"): **Ativar**. O navegador ou o Android pede a permissão de notificação.

## Como funciona por dentro

- Inscrições ficam na tabela `rank_push_subs` (uma por navegador/aparelho, até 8 por conta), com o idioma de cada aparelho.
- "Sua vez": o servidor da sala vê cada novo estado da partida; se a vez caiu em alguém com conta que **não está conectado**, manda um aviso (um por vez).
- Convite: ao chamar um amigo na sala de espera, além do aviso dentro do jogo, vai um push.
- Inscrição que o navegador ou o Firebase descartou é apagada no primeiro envio que falha.
- Código: `shared/push/` (envio e cifragem), `shared/pushApi.ts` (rotas), `client/public/push-sw.js` (notificação no navegador), `client/src/lib/pushNotifications.ts` (inscrição no app).
