import type { Language } from "@/contexts/i18n-context";
import { MIN_ACCOUNT_AGE } from "@/lib/minAge";

/** Data da última mudança no texto (AAAA-MM-DD). Mudou o que o jogo coleta? Mude o texto e a data. */
export const POLICY_DATE = "2026-12-23";

export interface PolicySection {
  title: string;
  /** Texto solto é parágrafo; lista vira tópicos */
  body: (string | string[])[];
}

export const PRIVACY_POLICY: Record<Language, { intro: string; sections: PolicySection[] }> = {
  pt: {
    intro:
      "O Cunoku é um jogo de cartas mantido por Matheus Pereira. Esta página explica quais dados o jogo usa no site e nos aplicativos, para quê, e como apagar tudo.",
    sections: [
      {
        title: "Resumo",
        body: [
          [
            "Dá para jogar sem conta.",
            "O jogo não tem anúncios, não vende dados e não segue você em outros sites.",
            "Não pedimos localização, contatos, fotos, câmera nem microfone.",
            "Você pode excluir sua conta e os dados dela quando quiser.",
          ],
        ],
      },
      {
        title: "Jogando sem conta",
        body: [
          "Nome, ícone, histórico, preferências e progresso ficam guardados só no seu aparelho. Para apagar, limpe os dados do site no navegador ou desinstale o aplicativo.",
          "Nas partidas online, o servidor recebe e guarda o nome que você digitou, seu ícone, as jogadas e as reações da mesa. Quem está na sala vê isso também. Use um apelido, se preferir.",
        ],
      },
      {
        title: "Com a conta do ranking",
        body: [
          "A conta é opcional. Com ela, o servidor guarda:",
          [
            "e-mail, usado para entrar e para recuperar a senha;",
            "senha, guardada de forma embaralhada (hash): ninguém consegue lê-la, nem nós;",
            "nome de usuário, nome de exibição, ícone, cores e visual;",
            "vitórias, partidas, pontuações, conquistas e resultados da liga e do desafio diário;",
            "amigos, clube, convites para salas e quem você bloqueou;",
            "a última vez em que o jogo esteve aberto e em qual sala de espera, para mostrar aos amigos;",
            "o endereço de avisos do aparelho, só se você ligar as notificações.",
          ],
          "Nome de usuário, nome de exibição, visual, vitórias e conquistas são públicos: aparecem no ranking e no seu perfil. Seu e-mail não aparece para outros jogadores.",
        ],
      },
      {
        title: "Nomes, denúncias e bloqueios",
        body: [
          "Nomes ofensivos são recusados por um filtro automático. Quando alguém denuncia um jogador ou clube, guardamos quem denunciou, o nome denunciado, o motivo e a sala. Só quem cuida do jogo vê isso, e quem foi denunciado não fica sabendo quem denunciou.",
          "Depois de ler a denúncia, podemos apagar o nome, trocar o nome do clube ou suspender a conta. Quem discordar pode falar com a gente pelo contato no fim desta página.",
        ],
      },
      {
        title: "Erros e números do jogo",
        body: [
          "Quando o jogo falha, um relatório técnico pode ser enviado com o erro, a versão, o tipo de aparelho ou navegador e o país e a cidade aproximada da conexão. Ele não leva nome, e-mail, código da sala nem cartas.",
          "Também contamos, em somas por dia: partidas, modos, quantas terminam, aparelhos novos, o dia da primeira vez, quantos voltam e se fizeram o tutorial. O aparelho guarda quais passos já contou; o servidor recebe só o passo e o dia, sem nome, conta ou identificador. Se o navegador pedir para não ser rastreado (Do Not Track ou Global Privacy Control), os passos de uso não são enviados.",
        ],
      },
      {
        title: "Para que usamos",
        body: [
          "Para fazer as partidas, o ranking, os amigos, os clubes e os avisos funcionarem, recuperar sua senha, corrigir erros e proteger o jogo contra abuso. Nada além disso.",
        ],
      },
      {
        title: "Serviços que participam",
        body: [
          "Estes serviços processam dados para o jogo funcionar. Ao se conectar a um deles, seu aparelho informa o endereço IP, como em qualquer site. Alguns ficam fora do Brasil.",
          [
            "Cloudflare: hospeda o site e o servidor das partidas.",
            "Neon: banco de dados das contas e das partidas.",
            "Sentry: relatórios de erro.",
            "Brevo: envia o código de recuperação de senha para o seu e-mail, só quando pedido.",
            "Google: fontes do site e avisos no Android.",
            "Serviço de avisos do seu navegador (Google, Mozilla, Apple ou Microsoft), só com as notificações ligadas.",
            "GitHub: download do aplicativo, verificação de versão nova e cópias de segurança criptografadas.",
          ],
          "Não entregamos seus dados a mais ninguém, a não ser que a lei obrigue.",
        ],
      },
      {
        title: "Por quanto tempo",
        body: [
          [
            "Dados da conta: até você excluí-la.",
            "Código de recuperação de senha: vale 15 minutos.",
            "Mesas de partidas online: ficam guardadas com o nome digitado e as jogadas por cerca de 30 dias depois de criadas.",
            "Denúncias: até 90 dias.",
            "Cópias de segurança: até 30 dias depois de feitas.",
          ],
        ],
      },
      {
        title: "Excluir a conta e os dados",
        body: [
          "Use a página Excluir conta, no jogo (Perfil, Editar perfil e conta) ou direto no site. A exclusão é na hora e não tem volta. Ela apaga a conta, os resultados, os amigos, os bloqueios, as denúncias, os avisos e as mesas encerradas das partidas da liga e do desafio diário.",
          "Cópias de segurança antigas somem em até 30 dias. Mesas que não estavam ligadas à conta ficam só com o nome digitado até o prazo delas acabar.",
        ],
      },
      {
        title: "Seus direitos",
        body: [
          "Pela Lei Geral de Proteção de Dados (LGPD), você pode pedir para ver, corrigir, receber ou apagar seus dados e tirar dúvidas sobre o uso deles. Fale com a gente pelo contato no fim desta página. Você também pode procurar a Autoridade Nacional de Proteção de Dados (ANPD).",
        ],
      },
      {
        title: "Crianças e adolescentes",
        body: [
          `Para criar conta é preciso ter ${MIN_ACCOUNT_AGE} anos ou mais. Quem é mais novo pode jogar sem conta, de preferência com um responsável por perto. Se você é responsável e quer apagar a conta de um menor, fale com a gente.`,
        ],
      },
      {
        title: "Segurança e mudanças",
        body: [
          "A conexão com o servidor é criptografada e as senhas não são guardadas em texto. Nenhum sistema é perfeito: use uma senha que você não usa em outro lugar.",
          "Se esta política mudar, a data no topo muda também. Mudanças importantes serão avisadas no jogo.",
        ],
      },
    ],
  },
  es: {
    intro:
      "Cunoku es un juego de cartas mantenido por Matheus Pereira. Esta página explica qué datos usa el juego en el sitio y en las aplicaciones, para qué, y cómo borrarlo todo.",
    sections: [
      {
        title: "Resumen",
        body: [
          [
            "Puedes jugar sin cuenta.",
            "El juego no tiene anuncios, no vende datos y no te sigue en otros sitios.",
            "No pedimos ubicación, contactos, fotos, cámara ni micrófono.",
            "Puedes eliminar tu cuenta y sus datos cuando quieras.",
          ],
        ],
      },
      {
        title: "Jugar sin cuenta",
        body: [
          "El nombre, el icono, el historial, las preferencias y el progreso se guardan solo en tu dispositivo. Para borrarlos, limpia los datos del sitio en el navegador o desinstala la aplicación.",
          "En las partidas online, el servidor recibe y guarda el nombre que escribiste, tu icono, las jugadas y las reacciones de la mesa. Quien está en la sala también lo ve. Usa un apodo si lo prefieres.",
        ],
      },
      {
        title: "Con la cuenta del ranking",
        body: [
          "La cuenta es opcional. Con ella, el servidor guarda:",
          [
            "correo, usado para entrar y para recuperar la contraseña;",
            "contraseña, guardada de forma cifrada (hash): nadie puede leerla, ni nosotros;",
            "nombre de usuario, nombre visible, icono, colores y aspecto;",
            "victorias, partidas, puntuaciones, logros y resultados de la liga y del desafío diario;",
            "amigos, club, invitaciones a salas y a quién bloqueaste;",
            "la última vez que el juego estuvo abierto y en qué sala de espera, para mostrarlo a tus amigos;",
            "la dirección de avisos del dispositivo, solo si activas las notificaciones.",
          ],
          "El nombre de usuario, el nombre visible, el aspecto, las victorias y los logros son públicos: aparecen en el ranking y en tu perfil. Tu correo no se muestra a otros jugadores.",
        ],
      },
      {
        title: "Nombres, denuncias y bloqueos",
        body: [
          "Un filtro automático rechaza los nombres ofensivos. Cuando alguien denuncia a un jugador o un club, guardamos quién denunció, el nombre denunciado, el motivo y la sala. Solo lo ve quien cuida del juego, y la persona denunciada no sabe quién la denunció.",
          "Después de leer la denuncia, podemos borrar el nombre, cambiar el nombre del club o suspender la cuenta. Quien no esté de acuerdo puede escribirnos por el contacto al final de esta página.",
        ],
      },
      {
        title: "Errores y números del juego",
        body: [
          "Cuando el juego falla, se puede enviar un informe técnico con el error, la versión, el tipo de dispositivo o navegador y el país y la ciudad aproximada de la conexión. No incluye nombre, correo, código de la sala ni cartas.",
          "También contamos, en sumas por día: partidas, modos, cuántas terminan, dispositivos nuevos, el día de la primera vez, cuántos vuelven y si hicieron el tutorial. El dispositivo guarda qué pasos ya contó; el servidor recibe solo el paso y el día, sin nombre, cuenta ni identificador. Si el navegador pide no ser rastreado (Do Not Track o Global Privacy Control), los pasos de uso no se envían.",
        ],
      },
      {
        title: "Para qué los usamos",
        body: [
          "Para que funcionen las partidas, el ranking, los amigos, los clubes y los avisos, recuperar tu contraseña, corregir errores y proteger el juego contra abusos. Nada más.",
        ],
      },
      {
        title: "Servicios que participan",
        body: [
          "Estos servicios procesan datos para que el juego funcione. Al conectarse a uno de ellos, tu dispositivo informa su dirección IP, como en cualquier sitio. Algunos están fuera de Brasil.",
          [
            "Cloudflare: aloja el sitio y el servidor de las partidas.",
            "Neon: base de datos de las cuentas y las partidas.",
            "Sentry: informes de errores.",
            "Brevo: envía el código de recuperación de contraseña a tu correo, solo cuando se pide.",
            "Google: fuentes del sitio y avisos en Android.",
            "Servicio de avisos de tu navegador (Google, Mozilla, Apple o Microsoft), solo con las notificaciones activadas.",
            "GitHub: descarga de la aplicación, comprobación de versión nueva y copias de seguridad cifradas.",
          ],
          "No entregamos tus datos a nadie más, salvo que la ley lo exija.",
        ],
      },
      {
        title: "Durante cuánto tiempo",
        body: [
          [
            "Datos de la cuenta: hasta que la elimines.",
            "Código de recuperación de contraseña: vale 15 minutos.",
            "Mesas de partidas online: se guardan con el nombre escrito y las jugadas durante unos 30 días después de crearse.",
            "Denuncias: hasta 90 días.",
            "Copias de seguridad: hasta 30 días después de hacerse.",
          ],
        ],
      },
      {
        title: "Eliminar la cuenta y los datos",
        body: [
          "Usa la página Eliminar cuenta, en el juego (Perfil, Editar perfil y cuenta) o directamente en el sitio. La eliminación es inmediata y no se puede deshacer. Borra la cuenta, los resultados, los amigos, los bloqueos, las denuncias, los avisos y las mesas terminadas de las partidas de la liga y del desafío diario.",
          "Las copias de seguridad antiguas desaparecen en hasta 30 días. Las mesas que no estaban vinculadas a la cuenta conservan solo el nombre escrito hasta que termine su plazo.",
        ],
      },
      {
        title: "Tus derechos",
        body: [
          "Según la ley brasileña de protección de datos (LGPD), puedes pedir ver, corregir, recibir o borrar tus datos y resolver dudas sobre su uso. Escríbenos por el contacto al final de esta página. También puedes acudir a la autoridad brasileña de protección de datos (ANPD).",
        ],
      },
      {
        title: "Niños y adolescentes",
        body: [
          `Para crear una cuenta hay que tener ${MIN_ACCOUNT_AGE} años o más. Los más jóvenes pueden jugar sin cuenta, mejor con un adulto responsable cerca. Si eres responsable y quieres borrar la cuenta de un menor, escríbenos.`,
        ],
      },
      {
        title: "Seguridad y cambios",
        body: [
          "La conexión con el servidor está cifrada y las contraseñas no se guardan en texto. Ningún sistema es perfecto: usa una contraseña que no uses en otro lugar.",
          "Si esta política cambia, la fecha de arriba también cambia. Los cambios importantes se avisarán en el juego.",
        ],
      },
    ],
  },
  en: {
    intro:
      "Cunoku is a card game maintained by Matheus Pereira. This page explains what data the game uses on the website and in the apps, what for, and how to delete all of it.",
    sections: [
      {
        title: "Summary",
        body: [
          [
            "You can play without an account.",
            "The game has no ads, does not sell data and does not follow you on other sites.",
            "We don't ask for your location, contacts, photos, camera or microphone.",
            "You can delete your account and its data at any time.",
          ],
        ],
      },
      {
        title: "Playing without an account",
        body: [
          "Your name, icon, history, preferences and progress are stored only on your device. To erase them, clear the site data in your browser or uninstall the app.",
          "In online matches, the server receives and stores the name you typed, your icon, the moves and the table reactions. People in the room see them too. Use a nickname if you prefer.",
        ],
      },
      {
        title: "With a ranking account",
        body: [
          "The account is optional. With it, the server stores:",
          [
            "email, used to sign in and to recover your password;",
            "password, stored scrambled (hashed): nobody can read it, not even us;",
            "username, display name, icon, colors and look;",
            "wins, matches, scores, achievements and league and daily challenge results;",
            "friends, club, room invites and who you blocked;",
            "the last time the game was open and in which waiting room, to show your friends;",
            "your device's notification address, only if you turn notifications on.",
          ],
          "Your username, display name, look, wins and achievements are public: they appear in the ranking and on your profile. Your email is not shown to other players.",
        ],
      },
      {
        title: "Names, reports and blocks",
        body: [
          "Offensive names are refused by an automatic filter. When someone reports a player or a club, we store who reported, the reported name, the reason and the room. Only the people who run the game see it, and the reported person is not told who reported them.",
          "After reading a report, we may erase the name, change the club name or suspend the account. Anyone who disagrees can reach us through the contact at the end of this page.",
        ],
      },
      {
        title: "Errors and game numbers",
        body: [
          "When the game fails, a technical report may be sent with the error, the version, the type of device or browser, and the country and approximate city of the connection. It does not include your name, email, room code or cards.",
          "We also count, as daily totals: matches, modes, how many finish, new devices, the day of the first visit, how many come back and whether they played the tutorial. The device remembers which steps it already counted; the server receives only the step and the day, with no name, account or identifier. If the browser asks not to be tracked (Do Not Track or Global Privacy Control), usage steps are not sent.",
        ],
      },
      {
        title: "What we use it for",
        body: [
          "To make matches, the ranking, friends, clubs and notifications work, to recover your password, to fix errors and to protect the game from abuse. Nothing else.",
        ],
      },
      {
        title: "Services involved",
        body: [
          "These services process data so the game can work. When connecting to one of them, your device shares its IP address, as with any website. Some are outside Brazil.",
          [
            "Cloudflare: hosts the website and the match server.",
            "Neon: database for accounts and matches.",
            "Sentry: error reports.",
            "Brevo: sends the password recovery code to your email, only when requested.",
            "Google: website fonts and Android notifications.",
            "Your browser's notification service (Google, Mozilla, Apple or Microsoft), only with notifications on.",
            "GitHub: app download, new version check and encrypted backups.",
          ],
          "We don't give your data to anyone else, unless the law requires it.",
        ],
      },
      {
        title: "How long we keep it",
        body: [
          [
            "Account data: until you delete the account.",
            "Password recovery code: valid for 15 minutes.",
            "Online match tables: kept with the typed name and the moves for about 30 days after they are created.",
            "Reports: up to 90 days.",
            "Backups: up to 30 days after they are made.",
          ],
        ],
      },
      {
        title: "Deleting your account and data",
        body: [
          "Use the Delete account page, in the game (Profile, Edit profile and account) or directly on the website. Deletion is immediate and cannot be undone. It erases the account, results, friends, blocks, reports, notifications and the finished tables of league and daily challenge matches.",
          "Old backups disappear within 30 days. Tables that were not linked to the account keep only the typed name until their time is up.",
        ],
      },
      {
        title: "Your rights",
        body: [
          "Under Brazil's data protection law (LGPD), you can ask to see, correct, receive or erase your data and ask questions about how it is used. Reach us through the contact at the end of this page. You can also contact Brazil's data protection authority (ANPD).",
        ],
      },
      {
        title: "Children and teenagers",
        body: [
          `You must be ${MIN_ACCOUNT_AGE} or older to create an account. Younger players can play without one, preferably with a parent or guardian nearby. If you are a guardian and want to erase a minor's account, contact us.`,
        ],
      },
      {
        title: "Security and changes",
        body: [
          "The connection to the server is encrypted and passwords are not stored as text. No system is perfect: use a password you don't use elsewhere.",
          "If this policy changes, the date at the top changes too. Important changes will be announced in the game.",
        ],
      },
    ],
  },
};
