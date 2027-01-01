# Tribo do Corpo · Ícones dos aparelhos e Tribo Store

## Ícones dos aparelhos

1. Em **Aparelhos**, abra **Configurar → Ícone do aparelho**. O modo **Automático** usa o nome cadastrado. Se o nome for genérico, o sistema mostra o desenho da estação multiuso.
2. Para escolher outro desenho, busque pelo nome ou filtre por grupo. Há 37 opções entre cardio, pernas, peito e braços, costas e ombros, exercícios livres e acessórios. Selecione o desenho e toque em **Salvar aparelho**. A escolha manual permanece mesmo que o nome mude.
3. Se quiser acompanhar o nome novamente, selecione **Automático** e salve. Para copiar o desenho, use **Baixar ícone em SVG**. Os arquivos também estão em `public/icones-aparelhos`.
4. Uma foto cadastrada tem prioridade no catálogo. O desenho também identifica o aparelho nas listas compactas e na etiqueta. A escolha do ícone preserva o treino, a animação, as dimensões da planta e o endereço de acesso por QR/NFC. Para ver o desenho em uma etiqueta já impressa, gere outra via. Teste a leitura antes de imprimir todas.

## Loja e recepção

- **Produtos** permite cadastrar o nome, o código, o preço e a foto. Em **Inventário**, confira o custo, a categoria, o fornecedor, a promoção e os pontos por resgate. Na entrada, informe o lote e a validade quando aplicável. O sistema seleciona primeiro os lotes com vencimento mais próximo e depois o saldo sem lote. Acompanhe produtos sem controle de lote separadamente.
- **Caixa** permite abrir um turno com o dinheiro inicial e encerrar com a contagem física. Os indicadores do novo PDV consideram os pedidos deste módulo. As vendas anteriores continuam disponíveis em **Produtos**. Para configurar benefícios, use a conta do titular. Descontos e pontos por compra começam em zero. Vale o maior percentual elegível por item.
- **Vitrine → Carrinho** permite vendas avulsas ou identificadas. Selecione o aluno ou leia o QR. Digite o SKU e pressione Enter para adicionar. O leitor pela câmera depende do navegador. Confira o troco e os meios de pagamento antes de concluir. O comprovante é de controle interno, sem valor fiscal.
- **Comandas** permite definir um limite individual. Por padrão, o limite é zero. Confira o nome do aluno antes de lançar o consumo. A quitação reúne todos os lançamentos abertos daquele aluno e admite até duas formas de pagamento.
- No portal, o aluno pode favoritar itens, pedir para retirada e consultar pedidos. A reserva retira os itens do saldo disponível. Revise as reservas pendentes no fim do expediente, pois elas permanecem até o recebimento ou cancelamento. Para cancelar, verifique se o pagamento já ocorreu. Para uma devolução, registre o reembolso efetuado e só marque a reposição quando o produto estiver em condições de venda.
- **Pix da loja** usa a chave cadastrada no Tribo Pay. A geração do QR não confirma o recebimento. Confira o crédito e o valor no extrato da conta da academia, registre o identificador E2E e confirme em **Pedidos**. Cartão e reembolsos também exigem a operação externa. A aplicação registra a movimentação no financeiro. Mantenha o caixa aberto ao receber e ao registrar uma devolução em dinheiro.
- Em **Pedidos**, confira os lotes indicados, marque o pedido pago como **Pronto para retirada** e depois **Confirmar entrega**. Se um lote vencer durante a reserva, a entrega será bloqueada. Confira o pagamento e resolva o cancelamento ou a devolução antes de fazer outro pedido.

## Demonstração

A prévia em HTML abre localmente com dados fictícios. Permite navegar pela galeria, baixar um SVG, testar a escolha no cadastro e simular o carrinho. Recarregue a página para restaurar os exemplos. Os dados da academia, o banco, o leitor físico e pagamentos reais ficam fora da demonstração.

## Atualização no Windows

O pacote incremental Tribo_Store_Icones.zip inclui também as versões de TV, aparelhos, Ficha 360, navegação, imagens e recepção a partir do Tribo Start (873a9e3). Para uma cópia limpa, use o projeto completo Tribo_Live_Completo.zip. Use somente um dos pacotes. Faça backup do banco PostgreSQL e do volume de fotos antes de publicar. Se o seu código tiver outras personalizações, compare os arquivos antes de substituir.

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
    $zip = Join-Path $env:USERPROFILE 'Downloads\Tribo_Store_Icones.zip'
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
git commit -m "Adiciona 37 icones de aparelhos, loja com carrinho, PDV e comandas"
git push origin main
```

## Coolify

Abra **Tribo do Corpo Academia → production** e selecione a aplicação. Se o deploy automático estiver desligado, use **Deploy**. Aguarde **Finished** e confira o commit. Mantenha o Compose e os volumes. O build ocorre no servidor. O PowerShell não precisa do npm para esta atualização.

A inicialização aplica o esquema aditivo de banco de dados. Mantenha o banco PostgreSQL e o volume de fotos. O aplicativo inclui os ícones diretamente. O arquivo com SVG e PNG avulsos é opcional e não precisa ser extraído no projeto.

## Conferência após a atualização

1. Verifique se o Coolify mostra o commit confirmado. Em uma máquina de teste, selecione e salve o ícone. Recarregue a lista e valide o resultado no portal e na impressão. Confira a prévia nos dois temas.
2. Em um ambiente de teste com dados fictícios, faça uma entrada de estoque, abra o caixa, venda e confira a baixa e o lançamento no financeiro. Experimente uma reserva pelo portal, um cancelamento e a devolução ao estoque.
3. Valide a leitura do QR e dos códigos de produtos nos dispositivos da academia. Configure limites e descontos somente depois da conferência. Não use pagamentos reais nos testes.
4. Em caso de erro, consulte os logs do recurso no Coolify. Reverter o código não desfaz as gravações efetuadas no banco. Preserve os dados e os volumes.

Em desenvolvimento com Node.js 24 e dependências instaladas, execute `npm run check`, `node tests/store.mjs` e `npm run build`.
