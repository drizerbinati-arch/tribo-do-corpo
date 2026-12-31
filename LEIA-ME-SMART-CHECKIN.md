# Tribo do Corpo · Navegação, imagens e recepção

## Atalhos do dia a dia

| Tarefa | Onde fazer |
| --- | --- |
| Colocar uma foto no produto | Em **Tribo Store**, use **Novo produto** ou **Editar**. Escolha a imagem, confira a prévia e clique em **Salvar**. O aluno vê o catálogo em **Loja**. |
| Trocar o retrato pela recepção | Entre com uma conta de administrador, abra **Alunos → Abrir ficha → Cadastro** e use **Adicionar foto** ou **Trocar foto**. Se os dados estiverem ocultos, desligue o modo discreto. |
| Trocar o retrato pelo celular do aluno | Em **Meu cadastro**, escolha a foto e toque em **Solicitar alteração**. A foto anterior permanece até a aprovação da recepção. |
| Identificar um aparelho | Em **Aparelhos → Configurar**, escolha a foto e clique em **Salvar aparelho**. Ao remover a imagem, a ilustração volta a aparecer. As simulações de movimento da ficha de treino permanecem disponíveis. |
| Voltar para a lista de alunos | Use o botão ou o gesto Voltar do navegador. Ao retornar à lista durante a mesma sessão, o sistema recupera a busca, os filtros e a posição. A busca administrativa de Alunos aceita nome, CPF completo e trecho de telefone a partir de quatro dígitos. |
| Encontrar uma tela | No celular, abra **Mais** e digite uma palavra. No computador, use **Ctrl + K** ou **Todos os módulos**. O leitor de QR continua na barra superior. |

Os formulários de aluno, treino, avaliação e aparelho e a conferência de solicitações têm tela própria com Voltar. Os avisos ao vivo da equipe ficam em Hoje. A Central do Professor saiu da navegação. As permissões de acompanhamento de alunos foram preservadas.

Para imagens, selecione JPG, PNG ou WebP de até 12 MB ou toque em **Câmera** em um aparelho compatível. O navegador pode abrir o seletor de arquivos. Os retratos recebem recorte central. Produtos e aparelhos mantêm a proporção com uma margem quando necessário. O servidor grava uma versão JPEG de 384 × 384. Os originais não ficam arquivados. Para remover, clique em **Remover** e salve ou solicite a alteração.

## Ativar a matrícula digital

1. Confira o endereço HTTPS da academia em APP_URL. Em **Clube VIP**, mantenha ao menos um plano ativo com preço maior que zero.
2. Na conta de administrador, abra **Recepção → Configurar**. Preencha a unidade com o nome usado na academia, o contrato e o aviso de privacidade aprovados pela equipe responsável. Use **Salvar condições**. A aplicação pede esses textos antes de emitir o QR. Revise os pedidos pendentes antes de mudar os textos.
3. Em **Nova matrícula**, escolha o primeiro vencimento e clique em **Gerar QR · 30 min**. O convite é individual. Pode ser revogado e é consumido ao enviar o formulário. Gerar outro invalida o anterior do mesmo atendente. Evite divulgar esse QR em espaços públicos.
4. O aluno pode ler o QR ou abrir o link individual no celular. Preenche o cadastro, os dados de emergência e as informações de treino, escolhe o plano e define e-mail e senha. A busca de endereço envia apenas o CEP ao ViaCEP e há preenchimento manual. O aluno confere o contrato e o aviso de privacidade, confirma os dois aceites e digita seu nome. Ao enviar, recebe um protocolo.
5. Em **Recepção → Atualizar → Novas matrículas → Analisar**, compare o protocolo, confira o documento, o e-mail, os dados e o plano com o aluno. O sistema depende dessa conferência humana. Registre o motivo e confirme a decisão. Se o cadastro ou as condições mudaram durante a análise, recuse e peça novo envio.
6. A aprovação cria conta, matrícula, assinatura e registro do aceite. Use **Abrir Tribo Pay** para emitir a primeira cobrança. O pagamento não é gerado nem confirmado automaticamente por essa aprovação. Confira a baixa antes de liberar a entrada pelo Tribo Access.

## Alterações e privacidade

- O aluno usa **Meu cadastro → Atualizar meus dados**. Em **Recepção → Alterações**, compare o pedido com o que está cadastrado, confirme a identidade e registre a decisão. Há um pedido de atualização por aluno de cada vez.
- A administração pode usar **Dados e foto** para corrigir o cadastro. A foto também tem um atalho independente. O histórico identifica a operação, o responsável e o horário. Documentos, contatos e dados sensíveis recebem ocultação parcial ou total no histórico. Evite incluir informações pessoais no motivo.
- A foto de perfil, os documentos e as novas respostas de saúde ficam restritos ao próprio aluno e à administração da academia. Os professores continuam acessando o acompanhamento habitual. As preferências de mensagens no portal são independentes. Trocar o telefone revoga autorizações anteriores.
- A recepção também encontra cadastros incompletos, mensalidades vencidas, avaliações pendentes, treinos para renovar e ausências de 15 dias. Revise os registros de frequência antes de contatar um aluno.

## Arquivos

A prévia Tribo_Smart_Checkin.html usa exemplos locais. Abra em uma aba em um navegador moderno e use apenas dados fictícios. O botão de restaurar ou uma recarga reinicia a prévia. O QR individual, a consulta do CEP e a integração com a academia exigem a aplicação instalada.

## Atualização no Windows

O pacote incremental Tribo_Smart_Checkin.zip inclui também as versões de TV, aparelhos e Ficha 360 a partir do Tribo Start (873a9e3). Para uma cópia limpa, use o projeto completo Tribo_Live_Completo.zip. Use somente um dos pacotes. Faça backup do banco PostgreSQL e do volume de fotos antes de publicar. Se o seu código tiver outras personalizações, compare os arquivos antes de substituir.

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
    $zip = Join-Path $env:USERPROFILE 'Downloads\Tribo_Smart_Checkin.zip'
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
git commit -m "Melhora navegacao e fotos e adiciona matricula digital e recepcao"
git push origin main
```

## Coolify

Abra **Tribo do Corpo Academia → production** e selecione a aplicação. Se o deploy automático estiver desligado, use **Deploy**. Aguarde **Finished** e confira o commit. Mantenha o Compose e os volumes. O build ocorre no servidor. O PowerShell não precisa do npm para esta atualização.

A inicialização aplica o esquema que já acompanha a aplicação. As tabelas smart_terms, smart_invites, smart_profiles, smart_requests, smart_audit e catalog_photos ficam no PostgreSQL. As novas imagens de perfil, produtos e aparelhos ficam no banco. Preserve também o volume das fotos de avaliação. Não apague volumes nem recrie o banco para instalar a atualização.

## Conferência após o deploy

1. Confira a navegação com uma conta administrativa e outra de professor. No celular, busque uma tela em **Mais**, volte e abra uma ficha.
2. Com um registro de teste, salve uma imagem, recarregue e confira a prévia. Verifique a mesma alteração pelo portal. Remova a imagem de teste e confirme o retorno da ilustração.
3. Simule a solicitação de troca de foto pelo aluno. Confira a fila, o histórico e a aprovação antes de iniciar matrículas reais.
4. Valide o QR em uma unidade de teste e use dados fictícios. Evite emitir cobranças reais no teste. Não envie senhas ou documentos em capturas de tela.
5. Em caso de erro, consulte os logs do recurso no Coolify e volte ao deploy anterior se necessário. Preserve o banco e os volumes. Uma reversão de código não desfaz gravações já feitas no banco.

Para testes locais em uma máquina de desenvolvimento com Node.js 24 e as dependências instaladas, use `npm run check`, `node tests/smart.mjs` e `npm run build`.
