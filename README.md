# Tribo do Corpo Academia — versão independente / Hostinger
Código da academia, derivado da versão publicada no ChatGPT Sites (revisão 0e00015f), convertido para Next.js com Node.js, PostgreSQL e fotos privadas em volume Docker. Não depende de autenticação ChatGPT.
## Instalação com Coolify
1. Crie um repositório **privado** com o conteúdo deste diretório (sem node_modules, dados, senhas ou .env).
2. Em Coolify, crie um projeto e selecione o repositório privado; escolha Docker Compose com arquivo compose.yaml.
3. Defina as variáveis no painel de ambiente do projeto:
   - APP_URL: domínio HTTPS da aplicação, por exemplo https://academia.seudominio.com.br (sem caminho).
   - ADMIN_EMAIL: e-mail inicial do administrador.
   - ADMIN_PASSWORD: senha inicial exclusiva de 12 a 128 caracteres. Não comite essa senha.
   - POSTGRES_PASSWORD: senha hexadecimal aleatória (gere em SSH com openssl rand -hex 32).
4. Configure o domínio HTTPS para o serviço app, porta interna 3000; banco de dados não deve ter porta exposta publicamente. Aponte o DNS do domínio para a VPS e aguarde o certificado.
5. Faça deploy e abra APP_URL/login. O primeiro administrador é criado no primeiro login. Alterar ADMIN_PASSWORD posteriormente não altera automaticamente a senha da conta já criada. A senha é armazenada com scrypt e salt.
6. Cadastre os alunos, planos, aparelhos. Em Clube VIP > Acessos, vincule o aluno a seu e-mail e gere um convite individual. O aluno cria a senha pelo link de ativação, válido por 24 horas; novo convite permite redefinir a senha. Revogar vínculo bloqueia o acesso.
## Dados e persistência
- PostgreSQL é exclusivo da aplicação, separado do banco interno do Coolify; volume postgres_data.
- Volume photos guarda imagens de avaliação fora da pasta pública, acessíveis pelo API autenticado de administração.
- A aplicação inicia com os registros marcados como demonstração já presentes no projeto inicial. Dados reais do ambiente anterior **não estão neste ZIP**. A migração de registros e fotos do site anterior precisa de exportação autorizada e validação separada. As duas instalações não sincronizam.
- As etiquetas NFC e QR antigas com o domínio anterior deverão ser regravadas/geradas para o novo domínio.
- Pagamentos são lançados manualmente. Não há gateway de pagamento nem envio de mensagens.
## Manutenção e backups
No diretório de uma implantação via Docker Compose:
```sh
docker compose ps
docker compose logs --tail=100 app
docker compose exec -T db pg_dump -U tribo -d tribo -Fc > tribo-$(date +%F).dump
docker compose exec -T app tar -czf - -C /data photos > tribo-fotos-$(date +%F).tar.gz
```
Agende backups automáticos no servidor/Coolify, guarde cópias criptografadas fora da VPS e teste restauração em ambiente separado. Não apague volumes ao atualizar. O encerramento mensal segue a lógica existente: automático na abertura do painel após a virada do mês ou manual. Um job agendado de fechamento sem visita ainda precisa ser configurado.
## Verificação
O TypeScript e a compilação Next.js standalone passaram. As consultas PostgreSQL de cadastro, assinatura, entrega de premiação, bloqueio/liberação do aparelho e vínculo de usuário foram testadas com PostgreSQL embarcado (PGlite). A implantação no Docker/Coolify, a autenticação com servidor PostgreSQL real e o NFC físico precisam ser validados na VPS antes de abrir para alunos. O projeto separado mantém o site original intacto.
