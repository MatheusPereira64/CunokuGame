# Backup do banco

Todo dia às 03:17 (Brasília), o workflow **Backup do banco** (`.github/workflows/db-backup.yml`):

1. copia o banco do Neon com `pg_dump`, na mesma versão do Postgres do servidor;
2. restaura a cópia num Postgres descartável e confere, tabela por tabela, que nada voltou faltando ou vazio (a tabela aparece no resumo da execução);
3. criptografa a cópia com AES-256 e guarda o arquivo `cunoku-AAAA-MM-DD.dump.gpg` por 30 dias nos artefatos da execução.

O repositório é público: qualquer pessoa logada no GitHub consegue baixar os artefatos. Por isso o arquivo só sai criptografado, e a senha nunca fica no repositório.

Além disso, o próprio Neon guarda o histórico do banco e restaura um ponto no tempo (o tamanho da janela depende do plano). Para desfazer um erro de poucas horas, isso é mais rápido; o backup diário cobre o resto.

## Ligar

São dois secrets no GitHub. Os comandos `gh secret set` pedem o valor sem mostrar na tela.

**1. A conexão com o banco.** No painel do Neon, abra **Connect**, desligue **Connection pooling** e copie a URL (a que não tem `-pooler` no endereço; o `pg_dump` não funciona pelo pooler).

```powershell
gh secret set NEON_DATABASE_URL
```

**2. A senha dos arquivos.** Gere uma senha longa, guarde no seu gerenciador de senhas e cadastre. Sem ela, nenhum backup abre.

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

```powershell
gh secret set BACKUP_PASSPHRASE
```

**3. Rodar a primeira vez** (sem esperar a madrugada):

```powershell
gh workflow run db-backup.yml
```

Sem os secrets, o workflow só avisa que o backup está desligado e termina sem erro.

## Restaurar

1. Baixe o arquivo do dia que você quer (aba **Actions → Backup do banco → execução → Artifacts**), ou:

   ```powershell
   gh run download <id-da-execução> -n cunoku-2026-12-08.dump.gpg
   ```

2. Crie um banco **vazio** no Neon (por exemplo, **Databases → New database**) e copie a URL direta dele.
3. Restaure com Docker e gpg instalados (no Windows, pelo Git Bash):

   ```bash
   BACKUP_PASSPHRASE='...' TARGET_URL='postgres://...' bash script/db-restore.sh cunoku-2026-12-08.dump.gpg
   ```

   O script se recusa a escrever num banco que já tem tabelas, para não apagar a produção por engano.

4. Confira os dados e aponte o Hyperdrive (ou o `DATABASE_URL`) para o banco restaurado.

## Backup na mão

O mesmo script do workflow roda no seu computador (precisa de Docker e gpg):

```bash
DB_URL='postgres://...' BACKUP_PASSPHRASE='...' bash script/db-backup.sh
```

O arquivo criptografado fica em `backup/` (a pasta está no `.gitignore`).
