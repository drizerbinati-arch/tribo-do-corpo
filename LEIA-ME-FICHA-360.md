# Tribo do Corpo · Ficha 360°

## Abrir um cadastro

1. Na administração, vá a **Alunos → Abrir ficha → Cadastro**. O mesmo cadastro aparece em **Ficha do aluno → Visão geral** ao escolher um aluno. A consulta combina os dados da ficha, de Relacionamento, da conta do portal e da assinatura. A origem comercial aparece quando existe conversão de um interessado em aluno.
2. Use **Editar aluno** para nome, objetivo, unidade, modelo das ilustrações, professores, plano mensal e anotações da equipe. Para vincular uma conta do portal, use **Gerenciar** em **Acesso ao portal**. As senhas não aparecem na ficha.
3. Em **Identificação → Matrícula**, informe o número e a data de matrícula. Endereço e emergência têm atalhos próprios para as respectivas seções do mesmo formulário. Todos esses complementos são opcionais. O código de matrícula é único por academia, sem diferenciar maiúsculas de minúsculas. A tela avisa se outro atendente salvou esses complementos primeiro. Nesse caso, feche o formulário, use **Atualizar complementos** e revise os valores antes de editar novamente.
4. Em **Contato**, confira o WhatsApp e a data de nascimento. Quem já tinha dia e mês registrados pode acrescentar o ano para calcular a idade. A equipe pode revogar permissões. Só o aluno pode autorizar as mensagens pelo próprio portal. Uma alteração do número invalida as autorizações anteriores.
5. Se houver divergência entre cadastro e assinatura do clube, confira plano, situação, vencimento e valor antes de cobrar. O aviso é informativo e não altera a assinatura.
6. Use **Modo discreto** para esconder contatos, endereço, nascimento, acesso, valores e observações nesta aba. Nome, matrícula, unidade e informações de treinamento continuam visíveis. A opção vale enquanto a aba estiver aberta.

## Quem vê os dados

- A administração consulta o cadastro completo dos alunos da academia. Professores podem atender todos os alunos e consultar identificação básica, objetivos, responsáveis e observações da equipe. Dados pessoais complementares, contas, informações comerciais e valores ficam fora da consulta dos professores.
- Em **Portal → Minha conta → Meu cadastro** o aluno consulta os próprios dados e ajusta as preferências de contato. A prévia administrativa do portal é de leitura. Para corrigir matrícula, endereço e emergência, o aluno procura a recepção.
- Os registros de demonstração da turma não recebem dados privados. Para experimentar o cadastro completo sem usar a produção, abra a prévia HTML separada no navegador e alterne os perfis no seletor. Os dados fictícios da prévia voltam ao estado inicial ao recarregar a página.

## Mudanças nos aparelhos

Ao editar cargas ou posições de uma máquina, confira o aviso de impacto antes de salvar. Em **Aparelhos** ou **Treinos**, abra **Fichas para revisar**, procure o aluno, o equipamento ou o exercício e use **Revisar**. Corrija os campos destacados e salve a ficha. A lista desaparece quando todos os exercícios estão compatíveis. A mudança do aparelho preserva as prescrições. O relatório considera as fichas de alunos reais e não altera séries já realizadas.

## Atualização no Windows

O pacote incremental Tribo_Ficha_360.zip inclui as melhorias da TV e dos aparelhos a partir do Tribo Start (873a9e3). Para uma cópia limpa, use o projeto completo Tribo_Live_Completo.zip. Use somente um dos pacotes. Faça backup do banco PostgreSQL e do volume de fotos antes de publicar. Se o seu código tiver outras personalizações, compare os arquivos antes de substituir.

Abra o PowerShell. Primeiro, confira a pasta, a branch e a versão instalada.

```powershell
Set-Location -LiteralPath 'C:\Projetos\tribo-do-corpo'
git status -sb
git log -1 --oneline
```

Para atualizar a cópia compatível na branch main, baixe o pacote incremental na pasta Downloads e execute o bloco inteiro. Ele verifica a pasta, a branch, mudanças preparadas para commit e edições locais nos arquivos do pacote. Se houver conflito, preserve suas alterações e revise as diferenças antes de continuar.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location -LiteralPath 'C:\Projetos\tribo-do-corpo'
    $branch = git branch --show-current
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'main') { throw 'Confira a pasta e a branch do projeto.' }
    git diff --cached --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Revise os arquivos preparados para commit.' }
    $zip = Join-Path $env:USERPROFILE 'Downloads\Tribo_Ficha_360.zip'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [System.IO.Compression.ZipFile]::OpenRead($zip)
    try { $paths = @($archive.Entries | ForEach-Object { $_.FullName }) }
    finally { $archive.Dispose() }
    $changes = git status --short --untracked-files=all -- $paths
    if ($LASTEXITCODE -ne 0 -or $changes) {
        $changes
        throw 'Revise as alterações locais nestes arquivos antes de extrair.'
    }
    Expand-Archive -LiteralPath $zip -DestinationPath . -Force
    git add -- $paths
    if ($LASTEXITCODE -ne 0) { throw 'Confira os arquivos antes de continuar.' }
    git diff --cached --stat
}
```

Confira os arquivos selecionados. Execute uma linha por vez e interrompa se houver erro.

```powershell
git commit -m "Adiciona cadastro completo na Ficha 360, portal do aluno e revisão de treinos"
git push origin main
```

## Coolify

Abra **Tribo do Corpo Academia → production** e selecione a aplicação. Se o deploy automático estiver desligado, use **Deploy**. Aguarde **Finished** e confira o commit. Mantenha o Compose e os volumes. O build ocorre no servidor. O PowerShell não precisa do npm para esta atualização.

No primeiro acesso à aplicação, a inicialização cria a tabela student_registration e o índice de matrícula e adiciona a coluna opcional relationship_contacts.birth_year, caso ausentes. Os registros já existentes permanecem sem os complementos até serem preenchidos. Se também estiver atualizando TV ou aparelhos, o esquema inclui studio_screen.theme e live_fit.positions.

Após publicar, entre novamente. Confira um cadastro real com autorização, salve uma alteração permitida e recarregue. Verifique a visão do aluno e a do professor. Em caso de falha, consulte os logs e volte ao deploy anterior no Coolify, preservando o banco e os volumes. Para desenvolvimento local com as dependências do projeto instaladas, execute `npm run check`, `node tests/registration.mjs` e `npm run build`.
