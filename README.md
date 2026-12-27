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

## Equipe: administradores e professores
- A conta administrativa original continua sendo a conta principal. Somente ela pode criar, convidar, desativar e reativar contas da equipe. Administradores adicionais também podem gerenciar vínculos pedagógicos.
- Em **Equipe > Nova conta**, escolha Professor ou Administrador, informe nome e e-mail e copie o convite. Cada pessoa define a própria senha; convites expiram em 24h, são de uso único e um novo convite revoga o anterior. Um administrador adicional usa a mesma academia, com acesso à gestão e financeiro, mas não gerencia a equipe.
- Todos os professores habilitados acessam **todos os alunos reais da mesma academia**, podendo criar/editar fichas de treino e avaliações, registrar sessões e presença. O vínculo é pedagógico, não uma permissão de acesso. Professores não acessam financeiro, configurações, fotos de avaliação ou edição cadastral. QR válido de qualquer aluno real da academia abre a ficha para professor autenticado.
- Vínculos são muitos-para-muitos: um aluno pode ter diversos professores e um professor diversos alunos. Administradores gerenciam em **Alunos > Professores**, no cadastro do aluno ou no botão Professores da sua ficha; a conta principal também gerencia em Equipe. A relação é única no banco, preservando os vínculos existentes e protegendo alterações concorrentes. Professores podem filtrar Todos, Meus alunos ou por responsável, sem restringir o atendimento.
- O aluno visualiza os nomes de seus professores habilitados/ativados no portal de treino. Referências antigas digitadas em texto no cadastro são preservadas, mas não se tornam vínculos automaticamente: selecione as contas correspondentes.
- Em **Meu perfil** (nome no topo ou Mais no celular), o membro da equipe altera nome e senha pessoal. A troca de senha invalida sessões anteriores; a desativação bloqueia login e revoga sessões. Convites devem ser enviados privadamente.
- Atualização: preserve os volumes PostgreSQL e fotos do Coolify. Faça backup antes do deploy. O esquema aditivo é aplicado no primeiro acesso, sem excluir registros existentes. Não altere ADMIN_EMAIL/ADMIN_PASSWORD para cadastrar membros da equipe.
