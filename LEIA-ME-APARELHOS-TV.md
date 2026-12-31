# Tribo do Corpo · Aparelhos e Tribo TV

Esta edição reúne a atualização da Tribo TV, a fila e as configurações de aparelhos. A prévia Tribo_Visao.html usa dados fictícios em memória. As alterações nela duram até recarregar a página.

## Como começar

1. Em Aparelhos → Configurar, use os atalhos Medidas, Carga, Regulagens e Manutenção. A administração cadastra o equipamento. Os professores definem os ajustes individuais na ficha de treino.
2. Anote as medidas do fabricante em centímetros. A área da base usa largura × comprimento e exclui circulação. Peso do aparelho é a massa da máquina. Peso máximo do usuário é o limite indicado pelo fabricante. Nenhum desses valores define a carga do exercício.
3. Em Carga, escolha Intervalo para informar mínimo, máximo e o passo entre dois pesos. Use Pesos exatos se os valores pularem de forma irregular. Separe os valores por espaço, por exemplo `5 7,5 10 15 22,5 30`. Em máquinas com anilhas registre o total dos dois lados. Se não souber os valores, volte a Intervalo e deixe os campos vazios.
4. Adicione os ajustes mecânicos disponíveis. Escolha posição, centímetros ou graus e copie a escala real. Trocar a unidade limpa os números daquela escala. Salve o aparelho. Para registrar uma inspeção marque Registrar verificação hoje. Uma mudança de condição ou uma observação também registra uma verificação.
5. Em Treinos, edite a ficha do aluno, selecione o aparelho e preencha a carga e as posições para o exercício. Ao trocar de aparelho, informe os novos ajustes. A carga da prescrição precisa caber na escala cadastrada. Após atualizar uma escala, confira as fichas já existentes. Os números antigos ficam preservados e ajustes incompatíveis geram aviso. O sistema não deduz regulagens pela estatura.
6. No portal, veja Ajustes da ficha antes e durante as séries. Os botões de carga seguem o passo ou a lista de pesos. O registro manual de uma série avisa quando a carga está fora da escala e permite anotar o que foi executado. Minha regulagem guarda preferências pessoais por aparelho, em separado da ficha. Os campos de anotações anteriores são mantidos.
7. No Mapa da academia, novas inserções usam as medidas disponíveis e estimam medidas de base ausentes. Para um aparelho existente, informe largura e comprimento, selecione o aparelho no editor, destrave se necessário e use Usar medidas do cadastro. Confira sobreposições e salve a planta. A vista 3D usa a altura cadastrada e o modelo é ilustrativo.
8. Em Operação → Tribo TV → Tema da TV escolha Claro, Escuro ou Automático. Use Prévia do rascunho e Salvar conteúdo. Recarregue o navegador da televisão uma vez após a implantação. O botão Tema permite uma escolha local. Padrão da academia volta a seguir o painel, atualizado em cerca de 15 segundos. Automático segue a preferência do sistema do dispositivo. TVs anteriores começam em Escuro.

## Atualização no Windows

Para atualizar o projeto a partir de Tribo Start (873a9e3), da atualização da TV ou do pacote da fila, use apenas Tribo_Aparelhos_TV.zip. O arquivo Tribo_Live_Completo.zip contém a árvore completa para uma cópia limpa. Preserve suas modificações locais, especialmente se tiver outra versão do código. Mantenha backup do PostgreSQL e das fotos antes de implantar.

Abra o PowerShell e execute em ordem. Os comandos abaixo usam o pacote incremental já baixado. A primeira etapa apenas confere arquivos. Se a lista mostrar alterações em arquivos que serão substituídos, salve-as ou faça a mesclagem antes de extrair.

```powershell
Set-Location -LiteralPath 'C:\Projetos\tribo-do-corpo'
git status --short
git log -1 --oneline
```

Na cópia compatível, execute o bloco abaixo. Ele interrompe a extração se detectar edições locais nos arquivos do pacote.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location -LiteralPath 'C:\Projetos\tribo-do-corpo'
    $zip = Join-Path $env:USERPROFILE 'Downloads\Tribo_Aparelhos_TV.zip'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [System.IO.Compression.ZipFile]::OpenRead($zip)
    try { $paths = @($archive.Entries | ForEach-Object { $_.FullName }) }
    finally { $archive.Dispose() }
    $changes = git status --short --untracked-files=all -- $paths
    if ($LASTEXITCODE -ne 0 -or $changes) {
        $changes
        throw 'Confira as alterações locais nestes arquivos antes de extrair.'
    }
    Expand-Archive -LiteralPath $zip -DestinationPath . -Force
    git add -- $paths
    if ($LASTEXITCODE -ne 0) { throw 'Confira os arquivos antes de continuar.' }
    git diff --cached --stat
}
```

Confira o que será enviado. Se estiver na branch main e houver apenas as alterações desejadas, execute uma linha por vez e interrompa em caso de erro.

```powershell
git commit -m "Configura aparelhos, regulagens individuais, cargas e temas da Tribo TV"
git push origin main
```

No Coolify, abra a aplicação de produção. Se não houver deploy automático, clique em Deploy. Aguarde a conclusão e confira o commit publicado. A aplicação inicializa o esquema automaticamente ao conectar. As colunas studio_screen.theme e live_fit.positions são adicionadas se faltarem. Os dados técnicos e regulagens da ficha usam os registros já existentes. Mantenha os volumes do PostgreSQL e das fotos. Esta atualização não requer senha nova, reinstalação do banco ou npm local.

## Conferência depois de publicar

Use um aparelho de teste e um aluno de demonstração quando possível. Salve os valores, abra o cadastro novamente, teste um peso permitido e outro fora da escala na ficha. Confira as regulagens no portal, a vista 3D e os dois temas da TV. Se algum valor estiver incorreto, volte ao cadastro e ajuste a escala. Em caso de problema com o código, use o deploy anterior no Coolify e preserve o banco e os volumes.
