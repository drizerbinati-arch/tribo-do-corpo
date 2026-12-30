# Tribo do Corpo Academia — versão independente / Hostinger
Código da academia, derivado da versão publicada no ChatGPT Sites (revisão 0e00015f), convertido para Next.js com Node.js, PostgreSQL e fotos privadas em volume Docker. Não depende de autenticação ChatGPT.

## Tribo Live • treino, atendimento e Mapa 2.0

Esta entrega reúne o aplicativo completo, a edição visual do Tribo Smart e os novos recursos do Tribo Live. A página HTML de demonstração usa dados fictícios e não se conecta ao banco. Abra-a no navegador e experimente **Live → Chamar professor → Visão do professor → Localizar no mapa → Atender**. O painel da equipe fica abaixo do mapa no celular. Para editar a sala de exemplo, escolha **Editar planta**. Recarregar a prévia restaura a simulação.

### Como usar na academia

- **Aluno** — Em Treino, abra um exercício e escolha **Série por série → Tela cheia**. Na utilização de um aparelho vinculado à ficha, o painel aparece também na página de Aparelhos. O botão **Sair do foco** volta ao painel compacto. Confirmar uma série inicia o descanso previsto. É possível pular o intervalo e ativar o aviso sonoro.
- **Regulagem** — Em Aparelhos, selecione um equipamento e toque em **Minha regulagem** para guardar as posições do banco, do encosto e da altura. Os três valores são pessoais e específicos daquele aparelho. Esvazie os campos e salve para apagar. As anotações não alteram o aparelho nem a prescrição.
- **Ajuda** — Com o uso aberto, toque em **Chamar professor**. A equipe recebe nome, área, aparelho e hora. Em **Localizar no mapa**, verá a sala e o ponto do equipamento cadastrado. **Atender** associa o chamado a um profissional. **Concluir** encerra o atendimento. Um administrador também pode concluir um chamado assumido. Se o aluno cancelar ou terminar o uso, a solicitação sai da fila. O chamado não é um canal de emergência.
- **Espera** — Se o aparelho estiver ocupado, toque em **Avisar quando livre** ou **Pedir revezamento**. Quem estiver usando pode aceitar ou recusar, sem ver o nome de quem pediu. A troca exige que o primeiro aluno finalize e o próximo confirme o início. A aceitação não reserva o aparelho. É possível acompanhar até quatro esperas ativas. Use o X para cancelar.
- **Atualização** — A página consulta o servidor aproximadamente a cada 12 segundos enquanto está visível e ao voltar à tela. Os avisos aparecem dentro do aplicativo. Não há aviso por WhatsApp nem notificação de liberação com o portal fechado. Pedidos expiram após 30 minutos. Chamados de ajuda dependem do uso registrado. Acompanhe o salão com um painel aberto. Em caso de falha de conexão confirme o estado antes de repetir.
- **Aparência** — Toque na paleta da barra superior para escolher o tema claro, escuro ou do sistema, ampliar textos ou reforçar o contraste. No portal, escolha até três atalhos para o início. As preferências ficam no navegador. A tela de TV mantém sua própria apresentação.

### Planta e cenários

1. Em **Mapa da academia → Planta**, configure as medidas, os aparelhos e pelo menos uma entrada real. Salve com **Mostrar aos alunos** para liberar a visualização no portal. A edição é exclusiva da administração. O aluno encontra o caminho em **Treino → Ver no mapa** quando há um aparelho vinculado e posicionado.
2. Abra **Vista 3D**. Toque no equipamento ou use a lista. O desenho isométrico usa a posição, o ângulo e a base de cada item. As formas e as alturas são ilustrativas. Para várias entradas, escolha a partida. A linha tracejada representa uma estimativa na planta, sem localização automática do aluno. Se não houver percurso livre calculável, confira a sala no local. A ocupação reflete registros do sistema.
3. Em **Comparar**, use o mapa salvo como referência ou escolha **Guardar cenário A**. Volte a **Planta**, mova e gire itens. Em **Comparar** consulte o cenário B, o espaço livre e as folgas para a margem escolhida. Cenário A é temporário e armazena todas as salas durante a sessão. **Restaurar A** recoloca esse conjunto em edição. Para publicar uma escolha, volte à planta, revise e use **Salvar mapa**.
4. A margem é uma ajuda visual. Confirme circulação, acessibilidade, saídas e áreas de movimento com os responsáveis pela academia e consulte as medidas do fabricante. Os trajetos e as cores não certificam segurança física.

### Implantação no Windows e no Coolify

O pacote preserva o Compose, as variáveis e os volumes de PostgreSQL e fotos. O aplicativo cria as tabelas adicionais `live_fit` e `live_request` e os índices na inicialização do banco. Não precisa de um novo serviço, senha ou variável. As tabelas são aditivas. A versão anterior pode voltar a rodar sem removê-las.

1. Confirme o backup recuperável do PostgreSQL e das fotos. Anote o commit publicado. Extraia o ZIP em pasta separada e compare com `C:\Projetos\tribo-do-corpo`. Copie para a raiz onde está o `package.json` e mescle personalizações. Preserve `.git`, seus arquivos locais de ambiente e as configurações do Coolify.
2. Abra o PowerShell no Windows e execute uma linha por vez, de cima para baixo. Confira se a branch é `main`. Use Node.js 24 para repetir a verificação local.

```powershell
Set-Location -LiteralPath 'C:\Projetos\tribo-do-corpo'
git branch --show-current
git status --short
npm ci
npm run check
node tests/live.mjs
npm run test:floor
npm run test:studio
node tests/series.mjs
npm run build
```

Se algum passo falhar, corrija o erro antes de continuar. Para preparar os arquivos, use **somente uma** das opções segundo o último pacote instalado.

**A. Tribo Smart com a última revisão visual** (18 arquivos)

```powershell
git add -- README.md app/aluno/page.tsx app/api/live/route.ts app/layout.tsx app/live.css app/page.tsx components/floor-editor.tsx components/iso-map.tsx components/series-panel.tsx components/smart-workout.tsx components/studio.tsx components/tribo-live.tsx components/visual-options.tsx components/workspace-nav.tsx db/schema.sql lib/live-map.ts lib/live.ts tests/live.mjs
```

**B. Tribo Smart anterior à revisão visual** (29 arquivos)

```powershell
git add -- README.md app/aluno/page.tsx app/api/live/route.ts app/identidade.css app/layout.tsx app/live.css app/manifest.ts app/page.tsx components/club.tsx components/daily-overview.tsx components/floor-draw.ts components/floor-editor.tsx components/gym-chart.tsx components/iso-map.tsx components/movement-scene.tsx components/series-panel.tsx components/smart-workout.tsx components/studio-map.tsx components/studio.tsx components/training-chart.tsx components/tribo-art.tsx components/tribo-live.tsx components/visual-options.tsx components/workspace-nav.tsx db/schema.sql lib/live-map.ts lib/live.ts public/favicon.svg tests/live.mjs
```

**C. Mapa da Academia anterior ao Tribo Smart** (44 arquivos)

```powershell
git add -- README.md app/aluno/page.tsx app/api/gym/route.ts app/api/live/route.ts app/api/studio/route.ts app/api/suite/route.ts app/api/tv/route.ts app/identidade.css app/layout.tsx app/live.css app/manifest.ts app/page.tsx app/studio.css app/tv/page.tsx components/club.tsx components/daily-overview.tsx components/floor-draw.ts components/floor-editor.tsx components/gym-chart.tsx components/gym-forms.tsx components/iso-map.tsx components/movement-scene.tsx components/series-panel.tsx components/smart-workout.tsx components/student-workout.tsx components/studio-map.tsx components/studio.tsx components/training-chart.tsx components/tribo-art.tsx components/tribo-live.tsx components/tribo-tv.tsx components/visual-options.tsx components/workspace-nav.tsx db/schema.sql lib/gym.ts lib/live-map.ts lib/live.ts lib/studio-server.ts lib/studio.ts lib/workspace.ts package.json public/favicon.svg tests/live.mjs tests/studio.mjs
```

Para uma versão mais antiga, confira também as alterações intermediárias em `git status --short`. Verifique a lista final antes de publicar. Não inclua credenciais, arquivos de ambiente, fotos ou backups.

```powershell
git diff --cached --stat
git diff --cached --check
git commit -m "Integra Tribo Live, atendimento no salao e mapa 3D"
git push origin main
git rev-parse --short HEAD
```

3. Em **Coolify → Tribo do Corpo Academia → production → aplicação → Deployments**, verifique o commit. Se a publicação automática estiver desativada, escolha **Deploy**. Mantenha o serviço interno `app` na porta 3000 e o banco do Compose. Não remova volumes.
4. Teste com dois alunos de homologação e um professor em navegadores separados. Confira regulagens após novo login, revezamento, chamada, resposta, aviso de liberação, leitura das etiquetas reais e retomada do treino. Se precisar reverter, publique o commit anterior mantendo os dados.

### Validação desta versão

A verificação de tipos, a compilação de produção e os 14 programas de teste do projeto passaram localmente. O teste do Live usa PostgreSQL embarcado (PGlite) e verifica permissões, separação de academias, resolução dos pedidos e caminhos da planta. Os testes visuais usam cadastros fictícios em navegador. Ainda é necessário conferir o uso real com os aparelhos e os celulares da academia.

Os próximos capítulos documentam os recursos anteriores. Para atualizar esta versão, siga o procedimento acima.

## Tribo Smart

### Preparar a academia

- **Administração → Acompanhamento → Mapa da academia.** Posicione cada aparelho do cadastro na sala correspondente, marque **Mostrar aos alunos** e use **Salvar mapa** se quiser exibir a planta no portal. Revise os nomes que ficarão visíveis. A autorização da TV é separada.
- **Ficha de treino.** A equipe pode escolher, em cada exercício com aparelho, outra atividade da mesma ficha que possa ser adiantada. A opção inicial é **Aguardar o aparelho**. A sugestão exige que a alternativa ainda esteja pendente e disponível. O exercício original continua na ficha. Confira a demonstração selecionada e as orientações do professor.
- **Portal → Treino.** O guia indica o próximo exercício, a carga anterior quando registrada, o descanso e, se houver planta compartilhada, a localização. É possível abrir o aparelho pela ficha, por QR, NFC, código ou lista. Confirme o início e salve as séries. Ao finalizar um exercício vinculado, o portal volta à ficha e atualiza a indicação seguinte. O resumo de volume considera somente valores que permitem calcular o total.
- **Portal → Missões.** Uma presença confirmada pela equipe e uma ficha completa no mesmo dia contam como um dia de treino verificado. O objetivo de três dias na semana rende uma medalha semanal. A sequência considera dias consecutivos. Os recordes usam cargas de exercícios concluídos. Os pontos seguem as regras já configuradas no Tribo Rewards, sem um segundo crédito pela mesma ação. O aluno pode autorizar ou retirar seu apelido da TV a qualquer momento.
- **Operação → Mapa de calor.** Escolha 7, 30 ou 90 dias. Toque no aparelho na planta ou na lista para ver o tempo, os usos e o pico por horário. A cor é relativa ao aparelho com maior tempo no período. Registros abertos contam até a consulta. A média usa sessões iniciadas e encerradas no período. Cancelamentos ficam de fora. O horário é o de Brasília. As leituras dependem dos registros feitos no aplicativo e não medem filas físicas.
- **Operação → Manutenção.** Escolha o aparelho e use **Definir alerta** para informar o limite de horas orientado pelo fabricante. Zero desativa o alerta. O painel soma o uso registrado desde a última ordem encerrada, ou desde o primeiro registro. O filtro **Atenção** destaca o que requer verificação. Uma preventiva agendada deixa o aparelho disponível até **Bloquear e iniciar**. Um defeito bloqueia de imediato novas entradas no sistema. Se houver um uso aberto, avise a pessoa e sinalize o aparelho fisicamente. Para encerrar a ordem, finalize o uso em aberto, confirme a revisão, preencha custo, técnico e serviço realizado e escolha a próxima data se necessário. As fotos das ordens ficam no PostgreSQL, disponíveis apenas para a administração.
- **Operação → Tribo TV.** Salve o aviso e a promoção. A TV começa com a lista de aparelhos. Para mostrar a planta, ative a opção na configuração da TV. Confira **Ver tela salva**. Só o titular pode gerar ou revogar o link de pareamento. Abra o link privado em um navegador dedicado na TV e ative a tela cheia. A chave fica nesse navegador. Substituir ou revogar o link invalida todas as telas que o utilizam. A TV consulta os dados a cada 15 segundos, alterna salas e avisos e esconde a última leitura se perder a atualização por cerca de 45 segundos. O ranking mostra somente apelidos autorizados de participantes elegíveis e os pontos do mês. O QR público abre o portal do aluno.

### Conferência após a publicação

Abra a página no celular e no computador. Verifique o menu, os ícones dos aparelhos, a leitura dos gráficos e a ficha de um aluno de teste. Confira a ampliação da planta e a seleção de um aparelho próximo da borda. Na TV, confirme que o aviso e a legenda ficam dentro da tela. Se a versão instalada no celular estiver antiga, feche o aplicativo e abra-o novamente com conexão à internet.

A revisão passou pela verificação de tipos, pela compilação de produção e pelos 13 programas de teste do diretório `tests`. A validação local usou dados fictícios. Confira as integrações com os dispositivos da academia depois da publicação.

Use um aluno de teste vinculado ao portal. Confira a planta em um celular, leia uma etiqueta real, registre uma série e finalize o exercício. Em um aparelho fora de uso, teste o fluxo de manutenção com a equipe e valide a disponibilidade após a liberação. Verifique o pareamento da TV e a retirada de um apelido. Se precisar reverter a publicação, interrompa novos registros, revogue o acesso da TV, registre as ordens pendentes e volte ao commit anterior pelo Coolify. Preserve os volumes e as novas tabelas. A versão anterior não aplica as regras das novas ordens.

A demonstração HTML é independente e usa dados fictícios. Recarregar a página restaura o cenário. Ela não envia dados ao servidor, executa cobranças ou pareia telas.

## Mapa da academia

Esta versão reúne o código do pacote Experiência Pro e a planta interativa. O editor começa com uma sala de exemplo de 12 × 8 m, vazia. O primeiro salvamento grava a planta no PostgreSQL da academia. A prévia HTML independente tem uma planta fictícia diferente e não transfere dados para o servidor.

### Montagem

1. Entre com perfil de administração. Abra **Acompanhamento → Mapa da academia** ou o atalho em **Aparelhos**. No celular, toque em **Mais → Mapa da academia**.
2. Clique nas dimensões, ao lado do nome da sala. Informe o nome, a largura e o comprimento internos em metros. Para mais ambientes, use **+**. Cada sala tem seu próprio cálculo de área.
3. Na aba **Estrutura**, adicione paredes, pilares, entradas, balcões, circulação e setores. Posicione os elementos e trave os que deseja manter fixos. A lista **Estruturas na sala** localiza também setores cobertos por aparelhos.
4. Na aba **Aparelhos**, toque no nome para inserir no primeiro espaço encontrado ou arraste da lista. **Cadastrar** abre o cadastro normal do equipamento. Se o item já estiver na planta, a lista localizará sua posição. Para trocar de ambiente, selecione o item e escolha a sala de destino.
5. Arraste o item para mover, os cantos para redimensionar e o círculo para girar. No painel, use os botões de 90° ou digite o ângulo. O ímã encaixa o movimento a cada 10 cm e a rotação a cada 15°. **Posição exata** mostra as coordenadas do centro em relação às bordas esquerda e superior. Em telas pequenas, amplie com dois dedos para conferir detalhes.
6. Confira as medidas de cada aparelho. As dimensões iniciais são sugestões. Se o tamanho padrão não encaixar, informe largura, comprimento e rotação. Para uma sala em L, use um bloco de parede para descontar o recuo da área livre. O total segue sendo o do retângulo externo.
7. Resolva os conflitos em vermelho antes de clicar em **Salvar mapa**. Desfazer e refazer valem para a sessão de edição. **Retirar do mapa** preserva o cadastro, os códigos e o histórico. Excluir uma sala retira os itens dessa sala da planta. Baixe a imagem PNG da sala atual para compartilhar ou imprimir.

### Leitura e permissões

- **Área ocupada** soma as bases retangulares de equipamentos, paredes, balcões e pilares. **Reservada** soma entradas e faixas de circulação. **Livre** é o restante. Setores só identificam áreas. Os valores exibidos são arredondados. A área livre estimada não certifica rotas de fuga, acessibilidade nem folgas de uso. Reserve manualmente o espaço necessário para movimento e circulação.
- A administração edita. Professores consultam a última planta salva. Para os alunos, ative **Mostrar aos alunos** e salve. O portal exibirá o mapa em **Aparelhos → Ver mapa da academia** quando não houver um aparelho selecionado nem uma sessão ativa. Compartilhe apenas nomes de ambientes e textos adequados a todos os alunos.
- Em verde, o equipamento está livre. Azul significa uso registrado e laranja, indisponibilidade. O painel consulta os registros a cada 15 segundos enquanto aberto e visível. Não há sensores físicos. O mapa não identifica quem ocupa a máquina. Selecionar um aparelho livre abre a ficha de uso. O início exige confirmação.
- Se outro administrador salvar primeiro, o sistema impede que você sobrescreva a versão mais recente. Exporte uma imagem dos ajustes locais, recarregue a planta e reaplique o necessário.

### Atualização no Windows e Coolify

O ZIP contém o projeto completo. Compare a pasta extraída com seu repositório local e faça backup antes de mesclar. Mantenha os arquivos locais de configuração e o histórico Git. Se sua base já for a Experiência Pro, as mudanças estão nestes caminhos.

- app/aluno/page.tsx, app/layout.tsx, app/page.tsx, app/floor.css e app/api/floor/route.ts
- components/workspace-nav.tsx, components/floor-editor.tsx, components/floor-stage.tsx e components/floor-draw.ts
- lib/workspace.ts, lib/floor-plan.ts, db/schema.sql, tests/floor.mjs, package.json e README.md

Confira as alterações antes de enviar. Execute os comandos em ordem, uma linha por vez. Se algum comando falhar, corrija antes de continuar.

```powershell
Set-Location -LiteralPath 'C:\Projetos\tribo-do-corpo'
git status --short
git branch --show-current
git diff --stat
```

Se estiver na branch main e o projeto tiver as dependências instaladas, valide localmente com Node.js 24.

```powershell
npm run check
npm run test:floor
npm run build
```

Para enviar somente os arquivos desta melhoria, revise a lista antes do commit.

```powershell
git add -- app/aluno/page.tsx app/layout.tsx app/page.tsx app/floor.css app/api/floor/route.ts components/workspace-nav.tsx components/floor-editor.tsx components/floor-stage.tsx components/floor-draw.ts lib/workspace.ts lib/floor-plan.ts db/schema.sql tests/floor.mjs package.json README.md
git diff --cached --stat
git commit -m "Adiciona mapa interativo da academia e consulta pelo portal"
git push origin main
```

No Coolify, confira se o commit entrou em produção. Use **Deploy** se a publicação automática estiver desativada. A inicialização cria a tabela adicional gym_floor_maps pelo mecanismo já existente do sistema. Mantenha os volumes atuais de PostgreSQL e fotos. Esta atualização não exige novos segredos, serviços ou pacotes npm em relação à Experiência Pro. Depois de publicar, confirme a gravação de uma sala, atualize a página e confira o portal com o compartilhamento desligado e ligado.

## Tribo Experiência Pro — revisão de design e usabilidade

**Pacote cumulativo: `Tribo_Experiencia_Pro.zip`.** Preserva todos os módulos da Tribo Suite, as rotas existentes, os cadastros e as permissões. A revisão é de interface; não exige novas dependências, tabelas ou variáveis em relação à Suite completa.

- **Equipe:** menu lateral recolhível por área, diretório de módulos pesquisável e destaque da seção atual; a busca rápida continua com Ctrl+K. O painel Hoje prioriza as tarefas operacionais de cada perfil.
- **Alunos:** lista pesquisável por aluno/professor/unidade com filtros por responsável e unidade; para a administração, também por situação do plano. Os indicadores administrativos da lista aplicam filtros. A ficha, as avaliações e os treinos compartilham uma navegação contextual.
- **Portal:** navegação compacta em desktop e menu agrupado em celular. O treino do dia indica o próximo exercício; o início por QR, NFC ou código fica em destaque. A página inicial dá acesso rápido à entrada, documentos, aulas e pagamentos.
- **Suite:** filtros em Connect, Sign, Store e Classes, organização visual dos indicadores, foco no formulário aberto, mensagens de resultado e estados vazios legíveis. A disponibilidade do menu continua dependente do perfil e das permissões já definidas no servidor.
- **Identidade visual:** tipografia, contraste, cards, controles, formulários e diálogos mais consistentes; layout adaptado a telas pequenas, com destaque para o vermelho da academia e navegação escura. As regras de impressão são preservadas.

### Atualizar a instalação

Faça o backup do PostgreSQL e das fotos antes da atualização. Preserve quaisquer mudanças locais próprias: o arquivo cumulativo sobrescreve os arquivos que têm o mesmo caminho. Com o ZIP em Downloads, execute as linhas **na ordem**, no PowerShell:

```powershell
Set-Location C:\Projetos\tribo-do-corpo
git status
Expand-Archive -LiteralPath "$env:USERPROFILE\Downloads\Tribo_Experiencia_Pro.zip" -DestinationPath "C:\Projetos\tribo-do-corpo" -Force
git add app components lib db hooks public tests scripts package.json package-lock.json README.md instrumentation.ts compose.yaml Dockerfile Dockerfile.backup .dockerignore .gitignore .npmrc .env.example next.config.ts tsconfig.json
git status
git commit -m "Revisao visual e usabilidade Tribo"
git push origin main
```

No Coolify, mantenha ambiente e volumes existentes. Se ainda não instalou a Suite completa, clique em **Reload Compose** antes de **Deploy**; se já estiver na Suite, a revisão não altera Compose. Não exponha a base de dados. Teste cada perfil com uma conta de teste após o deploy. A revisão não faz modificações na VPS por si só.

### Validação local

Checagem TypeScript e build Next.js de produção, mais os 11 programas de teste existentes em `tests/`. A interface é avaliada com dados fictícios de teste, não com dados de alunos reais. Não substitui uma validação na VPS ou testes em aparelhos NFC/câmeras reais.

## Tribo Suite — oito módulos integrados

**Pacote cumulativo: Tribo_Suite_Completa.zip.** Inclui as versões anteriores, inclusive Pay, Access, Asaas, Evolution, Rewards, QR/NFC e PWA. Os novos módulos usam PostgreSQL da academia, não dados de demonstração. A inicialização cria as tabelas `suite_*` de forma aditiva; não apague ou recrie a base nem os volumes. Faça uma cópia separada do PostgreSQL e fotos antes de extrair/deploy. Se o repositório tem mudanças próprias, compare e preserve-as.

### Implantação pelo PowerShell (Windows)

Execute cada linha na ordem indicada. Primeiro entre no projeto e confira o status. Se houver alterações próprias, guarde-as e integre as diferenças; o ZIP sobrescreve os arquivos correspondentes. Não contém `.env`, chaves SSH, credenciais ou dados de alunos.

```powershell
cd C:\Projetos\tribo-do-corpo
git status
Expand-Archive -LiteralPath "$env:USERPROFILE\Downloads\Tribo_Suite_Completa.zip" -DestinationPath "C:\Projetos\tribo-do-corpo" -Force
git add app components lib db hooks public tests scripts package.json package-lock.json README.md instrumentation.ts compose.yaml Dockerfile Dockerfile.backup .env.example
git status
git commit -m "Implanta Tribo Suite completa"
git push origin main
```

No Coolify, abra a aplicação do projeto, clique em **Reload Compose**, mantenha as variáveis existentes e clique em **Deploy**. Verifique os containers app, db e backup. Não adicione domínio ao db ou backup. Apenas o app deve receber HTTPS. O terceiro container é o worker de backup, inicialmente desativado. Não apague os volumes `postgres_data` e `photos`. Não altere a senha atual do PostgreSQL na atualização.

### Fluxos

- **Connect**: cadastre interessados no funil; registre autorização e número completo (DDI e DDD) antes de abrir o WhatsApp manualmente. Não há envio automático. Próximo contato e aula experimental são datas de acompanhamento, não agendamentos automáticos. Converta para matrícula vinculada a um plano ativo do Clube VIP e primeiro vencimento. Depois envie o convite individual (Clube VIP → Acessos), publique documento de matrícula e emita a cobrança inicial no Pay. O acesso físico via Tribo Access exige as duas condições. O Pay continua sendo responsável pela baixa, e o contrato pelo aceite. Alunos preexistentes não entram nesse fluxo automaticamente. Não altere o plano/vencimento inicial enquanto houver matrícula pendente; revise antes de emitir ou publicar documento.
- **Sign**: administrador publica texto revisado e pode designar o documento obrigatório da matrícula. Aluno lê, confirma nome e senha, e aceita a versão identificada pelo SHA-256. O documento aceito não é editável nem cancelável na interface. É um registro de aceite eletrônico autenticado, sem certificação qualificada, carimbo de tempo de terceiro ou verificação externa de identidade. Revise o conteúdo e a adequação do processo com profissional habilitado antes de uso comercial. Não inclui minuta jurídica padrão. O aluno pode baixar a cópia em texto no portal.
- **Insights**: indicadores de frequência, matrículas, conversão, recebimentos de mensalidades, loja, saldo financeiro e pessoas presentes. Período (até 367 dias), unidade atual do aluno quando aplicável e financeiro geral por data da baixa (sem rateio entre unidades). As conversões são da coorte dos interessados cadastrados no período; a venda bruta não desconta devoluções, que são despesas no financeiro. Não some indicadores que representam a mesma receita.
- **Store**: catálogo, SKU, preço, estoque, entradas/saídas, alerta de mínimo, venda presencial já recebida e devolução integral já paga, com possibilidade de reposição de estoque. Cada venda e devolução gera um lançamento financeiro; o lançamento integrado não pode ser revertido isoladamente pelo Financeiro. A loja do aluno é uma vitrine; não cobra online, não gera nota fiscal e não aciona a instituição de pagamento. Apenas administração registra vendas.
- **Classes**: aulas por data, unidade, profissional, capacidade, reserva, fila de espera por ordem de chegada, cancelamento e presença/falta. Aluno com plano regular e matrícula liberada pode reservar. O professor vê suas próprias aulas, registra presenças e finaliza; os administradores gerenciam as reservas. Cancelar reserva antes do início promove a próxima pessoa elegível. Não há calendário recorrente automático ou envio externo de avisos.
- **Coach AI**: sugestões de exercícios do catálogo, com IA externa opcional. O professor escolhe aluno, dias, séries, repetições, carga e descanso, confirma a revisão e publica uma ficha no módulo Treinos. Vincule os aparelhos e revise a execução nessa tela. A IA não prescreve as doses, não recebe avaliação/nome/medidas do aluno, não publica automaticamente e não substitui supervisão do profissional.
- **Safe**: relatório de status das cópias locais e histórico das mutações dos novos módulos, exclusivo do proprietário. Não é auditoria retroativa de todo o sistema, nem guarda externa imutável.
- **Multi**: unidades ativas/inativas, endereço, atribuição dos alunos e filtros de indicadores. A equipe e o banco permanecem compartilhados, conforme a regra existente de professores com acesso a todos os alunos. Não há isolamento de filial, contabilidade separada ou múltiplos bancos. As unidades inativas não recebem novos vínculos.

### Configuração opcional: Coach AI

O catálogo local funciona sem chave, e a integração externa vem desativada. Para ativar voluntariamente, em Environment Variables do Compose no Coolify, defina `TRIBO_AI_ENABLED=true`, `OPENAI_API_KEY` (segredo somente em runtime, nunca no Git, não mostrar) e `TRIBO_AI_MODEL` (identificador disponível em sua conta compatível com Responses API e saída estruturada). Mantenha a opção de runtime; não marque segredo como build argument. Após o deploy, teste primeiro sem dados reais. A chamada externa só ocorre ao clicar em Sugerir com IA externa, envia o grupo muscular e catálogo pré-definido, e tem limite de 20 solicitações por academia/dia. Pode gerar cobrança do provedor. Em caso de falha use a seleção local. Nenhuma chamada real à API foi realizada durante o desenvolvimento.

### Configuração opcional: Safe / backup

O serviço `backup` usa a imagem PostgreSQL 17 Alpine para executar pg_dump e arquivar o volume de fotos em um volume privado adicional `tribo_backups`. Quando `BACKUP_ENABLED=true` no Coolify (somente após conferir espaço, volumes e permissões), ele cria uma cópia no primeiro ciclo e depois uma por data UTC; verifica listagem do dump, leitura do tar e checksums SHA-256. `BACKUP_RETENTION_DAYS=7` por padrão (2 a 30 dias). Depois de uma cópia nova verificada, remove cópias completadas mais antigas que a retenção. O status é publicado em um volume separado somente leitura para o app. Não precisa mapear portas nem montar docker.sock.

**Importante:** as cópias locais não são criptografadas pelo aplicativo e não protegem contra perda do próprio servidor. Faça cópia externa criptografada com acesso restrito; valide a capacidade e o espaço. O banco e as fotos são capturados em sequência, não em uma transação única; prefira uma janela sem escritas para cópia/restauração consistente. Antes de usar como backup único, restaure em ambiente de teste separado (nunca sobre a base de produção): confira SHA256SUMS, liste o dump com pg_restore --list, restaure o dump num banco PostgreSQL 17 vazio com pg_restore --exit-on-error --no-owner --no-privileges, e extraia photos.tar.gz em volume separado. Teste login e leitura de fotos. Não copie backup para repositório público. A instalação do container e restauração com dados reais devem ser testadas na VPS; não foram testadas aqui.

### Testes e ativação

`npm.cmd ci` (se necessário), `npm.cmd run check`, `npm.cmd run test:suite`, `npm.cmd run test:pay-access`, `npm.cmd run test:asaas` e `npm.cmd run build`. Foram realizados testes locais com PostgreSQL embarcado (PGlite), incluindo dados fictícios, migração repetível, autenticação, permissões e fluxos integrados; não substituem testes concorrentes na VPS. Teste com conta de administrador, professor e aluno próprios de teste. Valide pagamentos em ambiente de teste, as permissões, a recuperação de backup e os termos antes de abertura comercial. Nenhuma publicação na VPS, pagamento real, emissão de convite real ou chamada externa foi feita nesta entrega.


## Início rápido com câmera, NFC e código

Esta atualização cumulativa inclui o Treino Inteligente e as simulações. Siga **Instalação no projeto existente** abaixo. O leitor usa a nova dependência `jsqr` fixada na versão 1.4.0. Envie também `package.json` e `package-lock.json`. O Dockerfile da academia instala o leitor no build. Em relação à versão de Treino Inteligente, esta mudança preserva o esquema do banco e as variáveis do Coolify.

### Preparar o aparelho na academia

1. Confirme que `APP_URL` usa a origem pública HTTPS do portal e que o navegador não mostra avisos de certificado. Para a instalação da Tribo do Corpo, o endereço configurado é `https://tribodocorpo.tech`. Abra a conta de administrador e entre em **Aparelhos**. Em cada aparelho escolha **QR e NFC**.
2. Clique em **Baixar etiqueta para imprimir**. Imprima a etiqueta sem recortar o espaço branco em torno do QR. Confira o nome do aparelho e os seis números. Para a aproximação funcionar, é preciso instalar uma etiqueta NFC física gravada. O papel sozinho permite usar o QR e o código.
3. Com NFC ligado e um navegador compatível, toque em **Gravar NFC**, confirme a substituição e aproxime apenas a etiqueta deste aparelho. Afaste-a e toque em **Conferir NFC**. Se o navegador não oferecer gravação, use **Copiar** e grave o endereço como primeiro registro de URL NDEF em um gravador NFC. Confira no local de instalação. Para superfície metálica, use etiqueta compatível com metal ou escolha um local adequado.
4. O formato do aluno continua sendo `/aluno?machine=ID` no domínio do portal. Etiquetas antigas com esse formato, o domínio correto e o aparelho ainda cadastrado continuam válidas. Para exibir o novo código numérico, reimprima. O QR de manutenção da equipe e o cartão de identificação do aluno têm outras finalidades.

### Usar no celular

- Em **Treino**, toque em **Ler QR** e autorize a câmera. Enquadre o código inteiro. Também é possível usar **Abrir foto do QR** com uma imagem JPEG, PNG ou WebP. A leitura ocorre no dispositivo. O leitor não solicita microfone e interrompe a câmera ao reconhecer o código, fechar o leitor, trocar de opção ou ocultar a página.
- Em **NFC**, permita a leitura e aproxime o celular desbloqueado. Se o navegador não tiver suporte à leitura direta, use o aviso de link do sistema em um aparelho compatível ou use a câmera nativa para abrir o QR. Ao precisar entrar, use sua conta de aluno para voltar ao aparelho.
- Em **Código**, digite os seis números impressos. **Ver lista** permite procurar pelo nome ou exercício. Um código ambíguo não seleciona um aparelho. Se precisar de um treino sem etiqueta, **Começar treino** leva ao próximo exercício disponível, inclusive quando é feito com peso livre.
- Confira o nome e a disponibilidade. Se houver somente um exercício pendente na ficha do dia para esse aparelho, o portal já o seleciona. Se houver mais de um, escolha. **Iniciar treino** confirma uso e presença juntos. Ler a etiqueta sozinho não inicia o uso. **Iniciar uso sem ficha** mantém esse uso separado da ficha, inclusive após recarregar.
- No final, toque em **Finalizar exercício e liberar aparelho**. A releitura da etiqueta abre o uso em andamento e permite conferir as séries. O aluno confirma a conclusão. Se outro aparelho estiver em uso, a troca fica bloqueada. A etiqueta identifica a estação e não comprova presença física.

### Conferência antes de liberar

Use uma conta de teste e um aparelho disponível. Teste no celular a permissão concedida e negada, o código e a lista, a abertura após o login e a leitura física no local. Confira uma única presença no dia, a retomada e a liberação do aparelho. Em caso de falha de rede, reabra o portal e confira o uso atual antes de repetir.

Referências técnicas disponíveis na documentação de [Web NFC no Chrome](https://developer.chrome.com/docs/capabilities/nfc), [leitura de etiquetas no iPhone](https://developer.apple.com/documentation/corenfc/adding-support-for-background-tag-reading) e [jsQR](https://github.com/cozmo/jsQR).

## Treino por série, evolução e monitor da equipe

Consulte **Instalação no projeto existente** abaixo para atualizar pelo PowerShell e pelo Coolify. Este é um pacote cumulativo. As novidades a seguir usam os registros JSON das sessões e os volumes existentes. O registro por série usa as tabelas atuais. A atualização de acesso inclui o leitor de QR indicado acima.

### Portal do aluno

1. Abra **Treino**, escolha a ficha e toque em **Série por série**. Confira a carga e as repetições efetivamente realizadas antes de confirmar. Havendo registro anterior da mesma série no mesmo exercício e aparelho, ele aparece como referência. A orientação do professor permanece no topo.
2. Para usar o aparelho com etiqueta QR ou NFC, inicie o uso na página **Aparelhos**. Quando houver mais de uma opção, selecione o exercício correto. O registro por série aparece quando o aparelho está ligado ao exercício. Se optar por registrar apenas o uso, a ficha continua separada.
3. Toque em **Concluir série**. A confirmação do servidor salva o resultado. Para retomar no mesmo dia, reabra a ficha. Em caso de falha ou conflito, atualize e confira as séries antes de repetir. O registro exige conexão. Som e vibração são opcionais e dependem do aparelho e navegador com a página visível. O intervalo usa o tempo da ficha. Ele pode ser pulado.
4. Toque em uma série para corrigir. No final, escolha como foi o exercício, escreva uma observação opcional e conclua. No aparelho, concluir também libera o uso quando o tempo mínimo tiver passado. O cancelamento libera o aparelho sem pontos e conserva o que já foi salvo. Para encerrar antes, confirme apenas as séries feitas. Para corrigir depois, abra **Resultado e feedback** na ficha e reabra o exercício.
5. É possível relatar desconforto antes da primeira série. O aviso aparece no **Monitor de treinos** após o envio. Ele fica protegido contra substituição pelo aluno até a leitura. Em caso de desconforto, interrompa o exercício e fale diretamente com a equipe. O painel é consultado pelos professores e não envia alertas de emergência.
6. Em **Evolução**, nos planos com acesso, escolha o exercício, o período e a métrica. Toque em um ponto ou use as setas. O histórico considera execuções concluídas com o mesmo nome, aparelho e configuração de movimento. O recorde compara todas as datas. A variação compara o primeiro e o último valor calculável do período. Cada ponto representa uma execução e o espaçamento é uniforme.

O volume soma, para cada série, a carga registrada multiplicada pelas repetições. Para a modalidade antiga, aceita repetições iguais ou uma contagem por série separada por vírgulas, ponto e vírgula ou barras. Uma série sem carga ou uma contagem indefinida, por tempo ou em faixa impede o cálculo do volume daquela execução. A informação original permanece no histórico. Registre a carga na mesma unidade e segundo o mesmo critério ao longo dos treinos.

### Equipe

- Em **Monitor de treinos**, professores e administradores podem pesquisar alunos e exercícios, abrir a ficha e marcar um relato como lido pela equipe. Use **Atualizar** para buscar novos relatos. O aluno vê a confirmação de leitura ao atualizar a ficha. A academia mantém o acesso de todos os professores ativos aos alunos.
- A revisão da ficha é uma data opcional no formulário do treino. O monitor mostra revisões em até sete dias e reavaliações em até 14 dias, incluindo atrasos. A última avaliação determina a data de reavaliação.
- **Sem registros** indica que o último treino com ao menos uma série salva ou exercício concluído ocorreu há sete dias ou mais. **Carga estável** exige uma referência de 30 a 90 dias atrás e ao menos duas datas recentes sem superar a referência, uma nos últimos sete dias. **Recordes** reúne os novos máximos dos últimos sete dias. A equipe decide se a ficha deve mudar. Nenhuma carga prescrita é alterada automaticamente.
- Antes de liberar, teste com um cadastro de teste sem a marca de demonstração. Salve uma série, reabra a ficha, corrija, termine, confira o gráfico, envie uma observação e confirme a leitura pelo professor. Faça também um teste com a etiqueta física e com o aviso sonoro no celular da academia.

## Simulações de postura e movimento

A atualização reúne 21 movimentos. Há duas versões de leg press, extensora, flexora sentada, flexora deitada, adutora, abdutora, supino na máquina, supino com barra, puxada, remada, dois desenvolvimentos, tríceps na polia, rosca direta, elevação lateral, três agachamentos, panturrilha e abdominal.

### Como configurar e usar

1. Em **Treinos → Editar ficha**, abra a **Biblioteca de exercícios** para incluir uma variação. Em exercícios já cadastrados, confira **Demonstração do movimento**. A opção automática considera o nome e, em casos específicos, o aparelho. Para uma estação personalizada, escolha o movimento exato ou **Sem demonstração**. O nome e a orientação da ficha são independentes dessa escolha. Se houver conflito reconhecido entre o nome específico, a estação e a demonstração, a figura ficará oculta e o editor mostrará um aviso. Confira novamente a escolha manual se mudar o aparelho ou o exercício.
2. Clique em **Ver movimento** antes de salvar. Compare com o modelo real da academia, especialmente a inclinação do trilho, o encosto, a posição do rolo, o sentido da carga e os batentes. Escreva sua orientação individual no campo **Orientação de execução**. Quando o aparelho ou uma adaptação individual não corresponder ao desenho, desative a demonstração e explique a execução ao aluno.
3. No portal do aluno, toque em **Movimento** na ficha ou abra a miniatura do exercício vinculado à estação após ler a etiqueta. A simulação é independente do registro das séries e do início ou fim do uso do aparelho. A ficha impressa conserva a primeira posição e o fim da ida.
4. Escolha **Diagonal**, **Lateral** ou **Frente** entre as vistas oferecidas. Toque numa fase para pausar, arraste a barra ou use as setas do teclado com a barra em foco. **Reproduzir** continua do mesmo ponto. A velocidade da animação é só demonstrativa. Se a preferência do dispositivo reduzir movimento, a exibição começa pausada.
5. **Percurso** mostra a trajetória de um ponto do modelo, como a mão, o tornozelo ou o quadril. **Eixos** exibe a linha do tronco, os segmentos destacados e o ângulo geométrico interno calculado antes da projeção da câmera. Na adutora e na abdutora, o ângulo usa as direções das duas coxas. Uma vista pode encurtar visualmente um segmento ou ocultar parte do percurso. Troque de vista para comparar.

O desenho representa um corpo genérico e equipamentos de referência. Não usa câmera ou dados biométricos, não mede o aluno e não estabelece um ângulo clínico, uma meta de amplitude ou um ritmo individual. A equipe deve validar a correspondência antes de liberar as demonstrações para os alunos.

### Manutenção

- O catálogo está em `lib/movement-catalog.ts`. Para reduzir associações incorretas, os apelidos usam correspondência exata normalizada. A ficha aceita o campo opcional `movementId`, preservado na sessão. O valor `off` desativa a simulação. A atualização dos movimentos não exige uma nova tabela, serviço, dependência ou variável de ambiente.
- A geometria em `lib/movement-rig.ts` preserva os comprimentos de tronco, braços e pernas no espaço do modelo. A câmera e o equipamento estão em `components/movement-scene.tsx`. O reprodutor compartilhado usa `components/workout-motion.tsx` e `app/movimento.css`.
- O teste `node tests/movimento.mjs` confere proporções e apoios em 101 posições de cada exercício e renderiza os três modelos nas vistas disponíveis. Essas verificações são geométricas e de software.
- Referências usadas nas orientações de apoio e execução incluem a [extensora](https://www.precor.com/en-US/products/VSL005BP), a [flexora sentada](https://files.precor.com/en-US/products/VSL007BP) e a [flexora deitada](https://www.precor.com/en-US/products/RSL0606) da Precor, além de [leg press](https://www.acefitness.org/resources/everyone/exercise-library/154/seated-leg-press/), [puxada](https://www.acefitness.org/resources/everyone/exercise-library/158/seated-lat-pulldown/) e [remada](https://www.acefitness.org/resources/everyone/exercise-library/48/seated-row/) da ACE. As ilustrações e dimensões são próprias.

## Atualização cumulativa do painel e do portal

Esta atualização se aplica ao projeto independente Tribo do Corpo Academia que já contém o Dockerfile, o compose.yaml e a pasta public. Inclui as alterações anteriores de equipe, agenda, treinos, QR, financeiro, relacionamento, avaliações guiadas e evolução fotográfica. A interface mantém o logotipo, as fontes e as ilustrações do projeto. A atualização visual não acrescenta uma migração ao pacote de evolução fotográfica. Quem vier de versões anteriores receberá também o esquema cumulativo de banco.

### Instalação no projeto existente

1. Salve o arquivo Tribo_Inicio_Rapido_QR_NFC.zip em Downloads. Confira o repositório no PowerShell do Windows, usando um comando de cada vez. Se houver alterações locais, guarde-as antes da extração. Se já personalizou arquivos em outros commits, compare o conteúdo e integre as diferenças que pretende manter.
2. Guarde uma cópia do PostgreSQL e do volume de fotos da academia antes da publicação. Não apague os volumes nem substitua as variáveis do Coolify.

```powershell
git -C "C:\Projetos\tribo-do-corpo" status --short --branch
```

3. Na pasta correta e com os arquivos salvos, extraia o pacote. O parâmetro -Force substitui arquivos de mesmo nome. O pacote não inclui dados de alunos, senhas, .env, Dockerfile ou compose.yaml.

```powershell
Expand-Archive -LiteralPath "$HOME\Downloads\Tribo_Inicio_Rapido_QR_NFC.zip" -DestinationPath "C:\Projetos\tribo-do-corpo" -Force
```

4. Entre na pasta do projeto. Confira os arquivos modificados e os novos. Conserve a estrutura de diretórios do ZIP.

```powershell
Set-Location -LiteralPath "C:\Projetos\tribo-do-corpo"
```

```powershell
git status --short
```

5. Para conferir localmente, use Node.js 22.13 ou superior e execute as linhas abaixo em ordem. Com o arquivo de dependências já presente, o Coolify também pode instalar e compilar o projeto pelo Dockerfile. O teste local cria dados fictícios e grava a foto de teste em uma pasta temporária.

```powershell
npm.cmd ci
node tests/revisao.mjs
node tests/series.mjs
node tests/acesso.mjs
node tests/movimento.mjs
npm.cmd run check
npm.cmd run build
```

6. Após conferir o resultado e confirmar que está na branch main do projeto, prepare as mudanças. Verifique o conteúdo selecionado antes de criar o commit. Se houver arquivos inesperados ou dados privados, interrompa antes de enviar.

```powershell
git add -- app components lib db tests/revisao.mjs tests/movimento.mjs tests/series.mjs tests/acesso.mjs package.json package-lock.json README.md
git diff --cached --stat
```

7. Execute o commit. Se for bem-sucedido, publique a versão no seu repositório.

```powershell
git commit -m "Simplifica o inicio do treino com camera, NFC e codigo do aparelho"
```

```powershell
git push origin main
```

8. No Coolify, abra a aplicação em produção e confira se a publicação do novo commit começou. Se estiver usando deploy manual, clique em **Deploy**. Acompanhe o resultado até **Finished** e confira os dois serviços. Mantenha as configurações de domínio, os volumes e as credenciais.
9. Valide com contas de teste. Se um problema exigir retornar ao código anterior, use o último deploy funcional ou reverta o commit em uma nova publicação. Uma reversão de código não reverte alterações do banco de dados.

### O que conferir

- **Hoje** reúne agenda, presenças, treinos e reavaliações. A administração vê a agenda da equipe, e cada professor vê os próprios horários no resumo. A lista de alunos continua acessível a todos os professores ativos da academia.
- As contagens excluem demonstrações. Presenças contam pessoas distintas a cada dia. Treino previsto conta cada aluno com ao menos uma ficha para o dia da semana. Treino concluído conta quem finalizou todos os exercícios de pelo menos uma sessão não vazia naquele dia. A soma de sete dias inclui hoje. As datas seguem o fuso de São Paulo.
- Selecione um horário para abrir o atendimento. Marcar um atendimento como realizado e registrar a frequência são operações distintas. Os atalhos da ficha permitem acessar presença, contato e agendamento conforme a permissão da conta.
- Use a lupa ou Ctrl+K no Windows e Cmd+K no Mac. Busque uma página ou um aluno sem depender de acentos ou da ordem dos nomes. Use as setas e Enter para abrir. No celular, a barra inferior prioriza as tarefas principais de cada perfil.
- Em **Avaliações**, abra o histórico, os gráficos ou as fotos. Salve um rascunho antes de interromper a avaliação. Valide as permissões fotográficas e de WhatsApp de modo independente.
- Em **Treino**, use **Minha semana** para trocar de ficha. O botão principal localiza o próximo exercício pendente. Em **Aparelhos**, combine **Da ficha** com **Só livres** e procure pelo nome do exercício, do aparelho ou pela área. Confira o exercício vinculado e a carga antes de registrar o uso. A ilustração só aparece para movimentos reconhecidos.
- Na entrada, o botão com o olho permite conferir a senha. Ao atingir o limite de tentativas, o servidor informa o tempo restante. A contagem é informativa e a proteção continua ativa no servidor.
- Em ambiente de teste com HTTPS, valide convite e redefinição de senha, leitura do QR do aluno por um professor, início e encerramento em uma etiqueta real, disponibilidade do equipamento em outro dispositivo, fotos e impressão da ficha. O envio pelo WhatsApp é manual.

## Primeira instalação com Coolify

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
- Volume photos guarda imagens de avaliação fora da pasta pública. A API autenticada aplica a autorização fotográfica do aluno e as permissões detalhadas na seção Evolução fotográfica.
- A aplicação inicia com os registros marcados como demonstração já presentes no projeto inicial. Dados reais do ambiente anterior **não estão neste ZIP**. A migração de registros e fotos do site anterior precisa de exportação autorizada e validação separada. As duas instalações não sincronizam.
- As etiquetas NFC e QR antigas com o domínio anterior deverão ser regravadas/geradas para o novo domínio.
- Pagamentos são lançados manualmente. O envio de mensagens pelo WhatsApp depende de confirmação manual. Não há gateway de pagamento.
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
- Em **Meu perfil** (nome no rodapé do menu lateral ou Mais no celular), o membro da equipe altera nome e senha pessoal. A troca de senha invalida sessões anteriores; a desativação bloqueia login e revoga sessões. Convites devem ser enviados privadamente.
- Atualização: preserve os volumes PostgreSQL e fotos do Coolify. Faça backup antes do deploy. O esquema aditivo é aplicado no primeiro acesso, sem excluir registros existentes. Não altere ADMIN_EMAIL/ADMIN_PASSWORD para cadastrar membros da equipe.

## Agenda de atendimentos e reavaliações
- Abra **Agenda** com a conta de administração ou professor. O calendário semanal permite selecionar dias, pesquisar alunos e profissionais e filtrar por situação. A administração agenda para qualquer profissional ativo (inclusive administradores); o professor agenda e altera somente seus próprios horários, podendo consultar a agenda da equipe. Todos continuam tendo acesso às fichas dos alunos reais.
- Tipos: avaliação física, reavaliação, montagem de treino, acompanhamento e outros atendimentos. Ao salvar, o PostgreSQL bloqueia sobreposições para o profissional **ou** o aluno, inclusive requisições concorrentes. Datas e horários são tratados no fuso America/Sao_Paulo.
- A agenda apresenta reavaliações atrasadas ou previstas para os próximos 14 dias, com base na ficha mais recente e sem avaliação/reavaliação futura já reservada. É possível abrir o formulário com o aluno selecionado diretamente do painel ou de Avaliações. O agendamento não cria nem altera automaticamente uma avaliação física ou um check-in.
- Agendado → Confirmado → Realizado/Faltou/Cancelado. Só é possível confirmar antes do início, concluir a partir do início e registrar falta após o fim. Alteração de aluno, horário, tipo ou responsável volta a situação para Agendado. Cancelamentos preservam o registro; o histórico identifica os responsáveis por cada alteração.
- Em **Portal do aluno > Agenda**, o aluno vê exclusivamente seus próprios atendimentos, confirma ou cancela antes do horário. Observações internas não são enviadas ao portal. A prévia administrativa permite consultar, mas a administração deve usar a Agenda para efetivar alterações.
- Não há notificação automática por e-mail, WhatsApp ou push, integração com calendários externos, recorrência ou bloqueios de expediente. O atendimento é reservado individualmente dentro dos próximos 365 dias. As tabelas novas são criadas sem apagar os dados existentes; mantenha o volume PostgreSQL.

## Modelos visuais das fichas de treino
- No cadastro do aluno (Alunos > Editar), a administração escolhe as ilustrações: **Feminino**, **Masculino** ou **Neutro**. Cadastros antigos sem preferência usam o modelo neutro; não há inferência por nome ou objetivo.
- Em Treinos > Nova ficha/Editar ficha, professores e administradores podem manter a preferência do cadastro ou configurar outro modelo somente para aquela ficha. A mesma escolha é usada na sessão, nas miniaturas animadas do portal e na ficha impressa/PDF. A seleção não muda a prescrição, os exercícios, as cargas, os descansos, o histórico nem os vínculos.
- No portal, o botão **Ficha PDF** abre a impressão do navegador, com as poses de início e fim. Escolha Salvar como PDF para guardar a ficha. As figuras são esquemáticas; movimentos não mapeados continuam sem animação em vez de receber demonstração incorreta.
- A preferência é um campo opcional nos dados existentes. Nenhuma tabela, senha, foto, avaliação ou histórico precisa ser recriado.

## Frequência inteligente e conferência na recepção
- O menu **Frequência** está disponível para administradores e professores. Na aba Recepção, procure o aluno ou use **Ler QR de presença** com o cartão digital do aluno. Confira a identidade e pressione **Registrar e confirmar presença** (ou **Confirmar presença registrada**). O QR também pode abrir a ficha pela câmera nativa; escolha Confirmar presença na ficha. Colar o link/código ou usar a busca manual é uma alternativa quando a câmera integrada não é suportada.
- O check-in do aluno no portal ou no início do uso de um aparelho é um registro autodeclarado. A equipe confere a presença separadamente, com hora, método (QR/manual) e responsável. Há apenas uma confirmação por aluno e dia; novas tentativas não substituem a confirmação original, e os registros anteriores não são apagados. A origem dos registros antigos fica como não informada. A data usada é a da academia, no fuso America/Sao_Paulo.
- As telas de Recepção e Acompanhamento trazem os registros de hoje, confirmação presencial, tendência diária por 30 dias, busca, filtros por unidade/professor/situação e histórico individual. Administradores podem exportar a lista filtrada em CSV. Os professores mantêm acesso a todos os alunos reais. Dados de demonstração não entram neste módulo.
- Alertas: 7 a 13 dias sem registro, 14 dias ou mais, ou redução para menos da metade das presenças em relação aos 30 dias anteriores (mínimo de 4 dias registrados naquele período). Alunos pausados ficam fora dos alertas; alunos sem histórico aparecem em categoria própria. Os indicadores contam dias distintos, e não a quantidade de entradas/saídas. Ausência de registro não comprova ausência física. Os critérios são fixados para a primeira versão.
- No **Portal do aluno > Frequência** há check-in, atalho para Meu QR, calendário dos últimos 30 dias, dias com treino concluído e histórico recente. A prévia administrativa dessa tela é somente de consulta. O aluno não confirma a própria presença como equipe.
- A atualização cria uma tabela adicional de confirmações, preservando as tabelas de registros diários, agenda, fichas, ranking, fotos e assinaturas. O ranking continua usando os critérios preexistentes. Não há controle de catraca, bloqueio por mensalidade, geolocalização, prova automática de presença ou envio de mensagens. A confirmação exige a conferência humana e não equivale a autorização de acesso.
- Faça backup antes do deploy e preserve os volumes do banco e das fotos. Verifique em um celular real a leitura pela câmera, o fluxo manual e a conexão HTTPS.

## Relacionamento: aniversários, renovações e WhatsApp
- A administração abre **Relacionamento** (ou os lembretes em Hoje ou Gestão). Há quatro abas: Aniversários, Renovações, Contatos e Histórico. Os cards exibem aniversariantes de hoje, renovações pendentes até 7 dias, vencimentos atrasados e alunos com pelo menos uma autorização de contato. Os lembretes são calculados a partir dos registros atuais e atualizados enquanto a tela está aberta; não são notificações em segundo plano.
- Em Contatos ou na ficha de um aluno real, cadastre o WhatsApp com DDD e, opcionalmente, dia/mês de aniversário (não é necessário registrar o ano). O aluno também pode preencher esses dados no próprio portal em **Contato e preferências**. Para números de fora do Brasil, informe o código internacional com +. O aplicativo normaliza o formato, mas não confirma a titularidade ou a existência da conta no WhatsApp.
- Os lembretes consideram aniversários de hoje e dos próximos 7/30 dias, inclusive na virada do ano (29/02 é lembrado em 28/02 nos anos não bissextos). Renovações usam preferencialmente o vencimento da assinatura do Clube VIP, e o vencimento cadastral quando não existe assinatura. Planos pausados não geram lembretes de renovação. A lista exclui alunos demonstração e outros estabelecimentos.
- O aluno autenticado pode autorizar separadamente **Mensagens de aniversário** e **Lembretes de renovação**. Nenhuma opção vem marcada para novos cadastros. A administração não pode conceder autorização em nome do aluno, apenas manter ou revogar uma existente. A alteração do telefone pela administração revoga as autorizações anteriores; o aluno pode autorizar novamente de forma explícita. Retirar a autorização bloqueia novas preparações de mensagem. A alteração não recolhe links que já tenham sido abertos ou mensagens que já tenham sido enviadas.
- Cada alteração efetiva de preferências conserva versão, data/hora, ator, papel, finalidades autorizadas e últimos quatro dígitos do telefone na trilha de auditoria. O contato atual é separado das fichas de treino. A central está disponível somente para administradores; professores não recebem números nem informações de renovação por essa API. No portal, alunos acessam exclusivamente suas próprias preferências e a prévia administrativa é consultiva.
- Na lista de lembretes autorizados, escolha **Mensagem**, revise ou personalize o texto no editor e clique em **Abrir WhatsApp**. Usa o recurso oficial de conversa em um clique (https://faq.whatsapp.com/5913398998672934?locale=pt_BR). Abre a conversa com texto preenchido; a equipe precisa pressionar Enviar no WhatsApp. Se o navegador bloquear a nova aba, habilite pop-ups ou utilize a opção Abrir nesta aba. Depois de realmente enviar, clique em **Registrar envio manual** (ou Informar envio na central). Não há token, API de envio automático, webhook, agendador externo nem confirmação de entrega.
- A preparação só é permitida para a finalidade atualmente autorizada e para o lembrete vigente conferido no servidor. É possível revisar antes de informar envio; após informar, não se gera outro link para a mesma finalidade/aluno/data, preservando o registro. O histórico mostra data, finalidade e responsáveis pela preparação e pelo envio informado, com os últimos 100 registros e todos os estados dos lembretes vigentes. O corpo da mensagem não é armazenado no histórico.
- A migração é aditiva: três tabelas novas não modificam fichas, planos, check-ins, contas ou volumes existentes. Faça backup do PostgreSQL e fotos, mantenha os volumes no Coolify e teste o fluxo de autorização e a abertura do WhatsApp em um celular e computador antes de utilizar com alunos reais.

## Avaliação física guiada
- Abra o aluno em **Ficha do aluno** ou **Avaliações** e clique em **Iniciar avaliação**. Se já existir uma ficha para hoje, o botão abre essa ficha; para uma avaliação retroativa, use **Outra data**. O menu de histórico continua disponível.
- A coleta é dividida em cinco etapas: **Composição** (data, método, peso, altura, gordura e massa muscular), **Medidas** (circunferências com desenhos), **Dobras e postura**, **Acompanhamento** (avaliador, observações e reavaliação), **Revisão**. Avance pelo rodapé ou pelas etapas no topo. Apenas a data e o peso são obrigatórios; os demais dados podem ficar em branco. Não copie medidas antigas para a coleta por engano: a leitura anterior e a variação são exibidas como referência; a altura pode ser reaproveitada explicitamente.
- Em Medidas, o modo **Guiado** destaca a região e informa o lado do aluno, mostra uma medida por vez e permite ir à próxima, voltar, pular leituras ou selecionar outra medida da lista. Também é possível usar o mapa corporal frontal/posterior ou o modo Lista. Extensões de até 30 medidas personalizadas são mantidas no catálogo do aluno. As unidades e vírgulas decimais são aceitas. Não confunda massa livre de gordura estimada com massa muscular.
- Em Dobras e postura selecione o protocolo e registre as dobras coletadas em mm; as observações das três vistas são opcionais. Não há diagnóstico automático ou fórmula de estimativa de gordura pelas dobras. Em Acompanhamento há atalhos de retorno de 30, 60 ou 90 dias. A ficha não gera automaticamente um agendamento na agenda.
- Antes de concluir, confira as leituras e as pendências na revisão. Os atalhos Editar retornam à etapa correspondente. A conclusão valida data, peso, formato das leituras, coerência básica da massa muscular e data de retorno; um campo em branco é armazenado como ausência de leitura, não zero. A ficha concluída entra no histórico e abre o relatório comparativo, com resumo de indicadores, distribuição estimada da massa, variações e tabelas detalhadas, além da opção de imprimir/PDF e da etapa opcional de fotos, com autorização do aluno.
- **Salvar rascunho** grava os campos, inclusive os ainda incompletos, no PostgreSQL, no contexto do profissional, aluno e ficha. O botão é manual: salve antes de interromper. Ao reabrir, escolha Continuar rascunho ou Descartar rascunho. Não há persistência do rascunho em localStorage; o rascunho não aparece no histórico nem no portal. Há alerta de alterações não salvas ao fechar, com a limitação de avisos de navegador em certos dispositivos. A conclusão de uma ficha com rascunho salvo remove essa revisão de forma transacional; se houver conflito, reabra a ficha e confira a versão mais recente. Um rascunho criado para uma data nova não é transferido automaticamente para uma ficha concluída por outra pessoa.
- Professores e administradores ativos continuam podendo avaliar conforme suas permissões existentes. Os rascunhos são particulares de cada profissional, com isolamento por academia e controle de revisões; o professor não avalia cadastros de demonstração. O módulo cria a tabela `assessment_drafts` de forma aditiva durante a inicialização. Faça backup e mantenha os volumes de PostgreSQL e fotos. Teste em um computador e celular reais antes de atender alunos; as validações são de consistência do registro, não aconselhamento clínico.


## Evolução fotográfica e autorização do aluno
- Esta versão reúne a avaliação guiada e o álbum fotográfico, além dos módulos incluídos nas atualizações cumulativas anteriores. A etapa de fotos é opcional: primeiro conclua a ficha de avaliação para criar o vínculo seguro da imagem com o aluno e a avaliação. O aplicativo abre **Fotos opcionais** após salvar. Use **Ver relatório** para voltar ao resumo; não é necessário registrar nenhuma foto para concluir a avaliação.
- **O aluno deve autorizar pessoalmente** no Portal → Evolução → Privacidade das fotos → Autorizar fotos à equipe. O controle vem desligado por padrão e não está vinculado à autorização de WhatsApp. A decisão é versionada e tem data, responsável e histórico. Professores e administradores não conseguem autorizar em nome do aluno. Após autorização, os profissionais ativos da própria academia podem registrar/consultar fotos do aluno conforme o novo escopo. Não use fotos reais em cadastros de demonstração. Para menores, valide o procedimento e a autorização do responsável antes do uso; o sistema não contém um fluxo específico de consentimento de responsável legal.
- Na ficha salva, escolha frente, costas, perfil esquerdo ou perfil direito. O botão Tirar foto usa o seletor/câmera compatível do dispositivo; Escolher da galeria permite selecionar JPEG, PNG ou WebP (até 12 MB, 32 megapixels). Confira a prévia local antes de Confirmar foto. É possível pular ângulos. Uma foto não confirmada não é enviada. A substituição exige confirmação e a revisão atual; arquivos alterados em outra tela não são sobrescritos. Registros antigos "Perfil" sem lado são preservados e exibidos como Perfil antigo, sem reclassificação automática.
- Em Avaliações → Evolução fotográfica, abra o álbum privado para comparar por ângulo. A seleção inicial é a avaliação mais antiga e a mais recente disponíveis naquele ângulo entre as páginas carregadas. Carregar avaliações anteriores amplia o histórico (30 fichas por página). Escolha duas datas, compare lado a lado ou alterne as imagens e amplie se desejar. A observação é visual, não uma análise clínica de composição ou postura. As fotos são mantidas fora da impressão/PDF da ficha.
- O aluno pode abrir seu próprio álbum e excluir imagens mesmo após retirar a autorização; essa consulta pessoal não depende da modalidade do plano contratado. A equipe pode registrar e substituir fotos somente com autorização vigente; a exclusão explícita é permitida ao aluno e administradores. Após revogação, novos acessos da equipe são bloqueados e uploads são recusados. A tela aberta reconsulta a autorização periodicamente e ao receber foco. A revogação não recupera imagens já vistas, copiadas ou capturadas, nem apaga arquivos ou backups anteriores. Administração pode remover um arquivo existente sem visualizá-lo quando não há consentimento. As conexões são autenticadas; não há URLs públicas de compartilhamento.
- Novas fotos são decodificadas, orientadas e reprocessadas em JPEG de até 1600 pixels na maior dimensão, sem EXIF/GPS, com nome interno derivado do vínculo e sem nome original. As fotos anteriores continuam no volume original; a resposta ao navegador também é reprocessada para remover metadados. Não é possível reaproveitar uma ficha de avaliação de outro aluno para acessar suas imagens. A aplicação controla acesso, mas não implementa criptografia própria dos volumes em repouso ou política automática de retenção de backups.
- A migração aditiva cria `photo_consents` e `photo_consent_events` sem excluir imagens ou alterar fichas. A nova dependência Sharp já está fixada no package.json e package-lock.json e será instalada no build normal do Dockerfile. Faça backup da base e do volume photos antes do deploy, preserve os volumes e valide em uma conta de aluno e de professor separadas. As fotos anteriores ficam preservadas, mas a equipe precisará de autorização registrada pelo aluno para vê-las novamente. Teste a câmera e a galeria em celulares reais; não foi testado no dispositivo ou VPS da academia.

## Portal instalável (PWA), notificações e séries pendentes
- Esta atualização cumulativa mantém os arquivos de implantação e volumes anteriores. No celular, abra https://tribodocorpo.tech, entre como aluno e toque em **Instalar aplicativo**. O navegador pode oferecer o botão de instalação ou o comando Adicionar à tela inicial. No iPhone/iPad, use Safari > Compartilhar > Adicionar à Tela de Início; abra o ícone instalado. Push no iOS/iPadOS depende de suporte (16.4 ou superior e portal instalado). O app não precisa ser publicado nas lojas.
- A página inicial mostra os dias em que há registro de presença na semana, o sino de avisos e as opções QR/NFC já existentes. Em **Avisos**, o aluno encontra treinos previstos para hoje, reavaliações em até 14 dias (quando não agendadas), renovação em até 7 dias ou vencida, atendimentos dos próximos 7 dias e relatos lidos pela equipe. A leitura é persistida no PostgreSQL. A aba abre também ao tocar numa notificação.
- Para receber notificações no dispositivo, o aluno deve ativar a opção e aceitar a permissão do navegador. É possível desativar a qualquer momento. A instalação e a permissão não são obrigatórias para usar o portal. O serviço verifica os lembretes a cada 5 minutos entre 08h e 20h (São Paulo) e tenta enviar no máximo um resumo genérico por dia por inscrição quando houver avisos não lidos. O texto na tela bloqueada não contém dados do aluno. A entrega depende da conectividade, permissões, navegador e serviço de push. Uma tentativa com resposta incerta não é repetida no mesmo dia. As chaves VAPID são criadas e mantidas automaticamente na base; não crie variáveis adicionais. Preserve a base e sua chave ao restaurar backups. A VPS precisa ter saída HTTPS para os serviços de push dos navegadores.
- **Sem conexão:** mantendo o portal e a ficha abertos, o aluno pode continuar registrando séries individuais. Registros pendentes ficam em armazenamento local do navegador, limitado a 100 séries, identificado pela conta e vínculo, e são reapresentados até confirmação. Não há cache de respostas de API, fotos, credenciais, fichas completas nem páginas autenticadas. Se a página for fechada sem conexão, reabra-a depois de reconectar para sincronizar os pendentes. Login, check-in, iniciar/liberar aparelho, finalizar exercício, feedback e edição global exigem conexão e sincronização das séries. Use um dispositivo pessoal; ao sair, poderá descartar pendências mediante confirmação. O navegador pode apagar armazenamento local (limpeza de dados, modo privado, falta de espaço), por isso confira a confirmação de sincronização. Não é um backup.
- O servidor verifica conta, data, versão da ficha, versão da sessão e uso atual de estação. Um recibo transacional por registro evita duplicidade mesmo se a resposta se perder. Conflitos (inclusive série avulsa pendente de outro dia ou estação que foi encerrada) não sobrescrevem registros: confira as séries guardadas, resolva a divergência com a equipe, e descarte as pendências somente depois de conferir. A liberação do aparelho é exclusivamente confirmada pelo servidor.
- Banco: migração aditiva automática pelo db/schema.sql; cria series_receipts, portal_notice_reads, portal_push_keys e portal_push_subscriptions. Não recrie o PostgreSQL nem apague volumes. O Dockerfile original instala a dependência web-push via package-lock.json. Execute `npm run check`, `node tests/portal-pwa.mjs` e o build. Faça backup antes de publicar via Coolify e teste o login de aluno, leitura QR/NFC, instalação, entrega de notificação e sincronização em aparelhos reais. O envio de push depende da autorização e não substitui WhatsApp.

## Tribo Evolution — níveis e conquistas
- Abra **Tribo Evolution** no menu da equipe ou a opção de níveis na ficha do aluno. No portal, o atalho **Meu nível** abre a trajetória, as metas, as conquistas, os desafios cadastrados e o histórico. Novos alunos e cadastros anteriores começam como Iniciante enquanto não houver uma classificação oficial da equipe.
- Critérios iniciais configuráveis: Iniciante (0 dias de treino/0 dias de experiência); Júnior (12/30); Experiente (60/120); Master (150/365). São metas cumulativas. Conta-se no máximo um dia de treino por data, quando há pelo menos uma ficha de sessão com todos os exercícios concluídos. Dias de experiência são decorridos desde o primeiro registro de presença, avaliação ou sessão efetivamente iniciada/concluída encontrado no histórico. Registros futuros não contam. A barra percentual usa o menor progresso entre os dois critérios numéricos; uma avaliação registrada também é exigida por padrão a partir de Júnior. Carga, peso corporal, sexo, IMC e ranking não são critérios de promoção.
- Professores e administradores podem atender todos os alunos reais da sua academia e verificar os candidatos cujos requisitos objetivos já foram atingidos. Para aprovar o próximo nível, confira a técnica presencialmente, registre a justificativa e marque a confirmação. Não há promoção ou rebaixamento automático. A equipe pode fazer uma classificação inicial excepcional de um aluno já experiente (antes da primeira alteração), com a mesma confirmação e justificativa; só administradores podem corrigir níveis posteriores. Todas as alterações preservam o histórico com nível de origem/destino, autor, data, justificativa e indicadores observados. O aluno só consulta a sua própria classificação; observações internas não aparecem em seu portal.
- Em **Configurar níveis**, administradores ajustam as metas de cada categoria (treinos e dias estritamente crescentes), a exigência de avaliação e, opcionalmente, benefícios em texto e um desafio de dias de treino por categoria em um período definido. Os benefícios são apenas informativos; não mudam preços, contratos, acesso ou treinos. O desafio conta fichas concluídas desde o ingresso no nível e dentro do período configurado. A alteração das regras não rebaixa alunos nem apaga promoções.
- Seis conquistas: primeiro treino, consistência (três semanas diferentes), recorde pessoal (novo máximo de carga registrada no mesmo exercício/aparelho em dias diferentes), 30 dias de treino, 100 dias de treino e Tribo Master. A conquista de carga não é critério de promoção nem incentivo a aumentar peso sem orientação. As conquistas são derivadas dos registros; correções nesses dados podem alterar as conquistas exibidas, mas não a classificação oficial. O nível não substitui a prescrição individual do profissional.
- No histórico, é possível gerar e baixar um certificado de reconhecimento interno em imagem PNG para classificações elegíveis; os navegadores compatíveis também oferecem compartilhamento do arquivo. O certificado não é credencial profissional nem tem validação pública. Conquistas e mudanças de nível recentes aparecem em Avisos (últimos 30 dias), usando o serviço de notificação genérica existente, somente quando o aluno autorizou push.
- Banco: o esquema aditivo cria evolution_config, evolution_students e evolution_events. Não há novas variáveis de ambiente nem dependências específicas. Mantenha os volumes atuais, faça backup antes de publicar e não recrie o PostgreSQL. Verifique os acessos de administrador, professor e aluno, a consulta de níveis, a promoção confirmada e o certificado após o deploy.
- Validação local: npm run check, npm run build e node tests/evolution.mjs; testes de integração com PostgreSQL embarcado (PGlite) e testes do portal e gestão em navegador WebKit, com dados fictícios e larguras de 390 e 1280 pixels. A entrega de push em dispositivos reais, compartilhamento nativo e implantação na VPS ainda devem ser validados na academia.

## Tribo Rewards — carteira de pontos e recompensas
- Este módulo é **separado** do ranking e das mensalidades do Clube VIP e não modifica o nível técnico do Tribo Evolution. Administradores acessam **Tribo Rewards** no menu ou **Carteira Rewards** na ficha do aluno real. Professores continuam confirmando presença, acompanhando fichas e validando níveis, mas não acessam a carteira, não editam pontos e não aprovam resgates. O aluno autenticado vê apenas a própria carteira; a prévia administrativa do portal é somente consulta.
- O programa começa **desativado**, sem recompensas predefinidas nem saldos fictícios. Em **Regras**, revise os valores (zero desativa o crédito), marque Programa ativo e salve. Em **Catálogo**, cadastre os brindes, serviços, experiências e benefícios efetivamente disponíveis, descrição de retirada, preço em pontos e estoque disponível (ou sem limite). Uma recompensa inativa fica oculta do aluno e conserva os pedidos anteriores. Não há publicação automática de itens de exemplo.
- Valores iniciais sugeridos: presença confirmada = 10 pontos; ficha integralmente concluída em dia com presença confirmada = 15 pontos; conquista verificada (primeiro treino, três semanas diferentes, 30 ou 100 dias verificados) = 50 pontos por marco; promoção técnica oficial = 100 pontos uma única vez por nível; desafio configurado do nível = 100 pontos uma única vez por nível e data inicial do desafio. Carga, medidas corporais, duração do aparelho, QR/NFC isolado, check-ins não confirmados, classificação inicial excepcional e correções administrativas de nível não geram bônus. Não há pontuação por sequência diária nem exigência de aumentar treino para ganhar pontos.
- Os créditos iniciam na data da primeira ativação, usando o fuso da academia. Atividades anteriores não geram depósitos retroativos; conquistas já atingidas antes da ativação também não recebem bônus. Presença confirmada e treino contam no máximo uma vez por dia. Os dias de treino dos desafios precisam estar confirmados, dentro do período configurado e durante a classificação daquele nível (histórico de nível no fim da data). Alterações em desafios com mesmo início/nível não duplicam bônus já emitido. O cálculo usa os registros e regras vigentes no momento da atualização: sincronize as carteiras antes de editar/remover desafios ou regras. Créditos já registrados não são recalculados se uma ficha for corrigida ou um critério mudar. Se necessário, faça um ajuste auditável.
- A atualização de pontos é automática ao abrir a carteira do aluno, ao retornar ao portal e ao concluir uma ficha com conexão e sincronização confirmada. O botão **Atualizar pontos** reconsulta os registros da própria carteira. A administração pode atualizar individualmente ou usar **Atualizar todos os pontos**. Não há tarefa de processamento contínuo dos pontos quando ninguém consulta/atualiza o programa. Durante uma pausa, não são emitidos novos créditos nem aceitos novos pedidos; saldos e resgates anteriores ficam preservados. Ao reativar, registros elegíveis ainda não creditados desde a ativação original podem ser incluídos pelas regras vigentes. Os pontos não expiram automaticamente.
- O aluno abre **Rewards** ou o atalho **Tribo Rewards** na tela de treino. A carteira exibe saldo disponível, pontos ganhos por atividades, pontos reservados e pontos usados em entregas, catálogo por categoria, extrato paginado e os resgates mais recentes. Confira o saldo e a confirmação do pedido. Ao solicitar, os pontos e uma unidade do estoque (se limitado) são reservados de forma transacional. O envio usa um identificador único: repetir a mesma requisição não cria outro débito. Há no máximo 10 pedidos em aberto por aluno.
- A equipe administrativa abre **Resgates** e filtra pela situação. Solicitação → Aprovado → Entregue; não é possível pular a aprovação. Confirme entrega somente depois de entregar o item/serviço. O aluno pode cancelar apenas enquanto aguarda aprovação; o administrador pode cancelar pedidos ainda não entregues, com justificativa visível ao aluno. Cancelar devolve a reserva de pontos e a unidade de estoque exatamente uma vez. Pedidos entregues ou cancelados são definitivos. É possível consultar o histórico com data, responsável e motivo. Aprovação, entrega e cancelamento recentes aparecem em Avisos e podem entrar no resumo push genérico já autorizado.
- **Carteiras** permite pesquisar alunos, consultar o extrato e registrar ajustes positivos/negativos com justificativa e responsável. O saldo não pode ficar negativo. As regras e o catálogo têm controle de versão. O PostgreSQL serializa as mutações por academia e usa chaves únicas para créditos, resgates, ajustes e devoluções. O estoque informado no cadastro é sempre o estoque *disponível*, sem unidades reservadas. Não altere o modo de estoque limitado/ilimitado enquanto houver resgates em aberto.
- Pontos são unidades internas de fidelidade, não moeda ou crédito financeiro; não há transferência, compra de pontos, conversão em dinheiro, integração com pagamentos, desconto automático na mensalidade ou entrega automática. O resgate de benefícios precisa ser conferido e aplicado manualmente pela administração, sem alterar contratos.
- A migração cria rewards_config, rewards_catalog, rewards_redemptions, rewards_ledger e rewards_redemption_events automaticamente, sem modificar dados anteriores. Não há novas dependências nem variáveis de ambiente. Faça backup dos volumes de banco e fotos antes do deploy e mantenha-os intactos. Testes: npm run check, npm run build, node tests/rewards.mjs e regressão dos módulos anteriores; integração com PostgreSQL embarcado (PGlite), incluindo migração, regras, permissões, estornos e idempotência, e telas com dados fictícios no WebKit. Verifique a concorrência real em duas sessões, notificações em dispositivos reais e a implantação na VPS antes de abrir o programa aos alunos.

## Login biométrico — Tribo Passkeys

O portal suporta chaves de acesso (WebAuthn) para **alunos, professores e administradores**. Não é instalado leitor de digital no servidor. A digital, o rosto e o PIN são tratados pelo sistema operacional/gerenciador de chaves; a aplicação guarda somente identificador aleatório, chave pública, metadados e contador da credencial. A verificação do usuário é obrigatória; o método (digital, rosto ou PIN) é decidido pelo dispositivo. As passkeys podem ser sincronizadas pelo provedor do dispositivo, portanto um cadastro não significa necessariamente um único aparelho físico.

### Ativação e uso
1. Entrar normalmente no domínio principal HTTPS da academia.
2. Aluno: **Mais > Segurança** (ou Segurança no menu de desktop). Professor/administrador: **Perfil > Acesso por biometria**.
3. Selecionar **Cadastrar digital / passkey**, identificar o dispositivo e confirmar a senha atual. Concluir o diálogo nativo de segurança.
4. Sair e selecionar **Entrar com digital ou Face ID** na tela de acesso. Escolher a chave e confirmar no dispositivo. Não é necessário digitar o e-mail nesse fluxo.
5. Para revogar uma chave perdida, entrar com a senha, selecionar sua lixeira e confirmar a senha. As outras sessões serão encerradas; a sessão atual permanece. Gerenciar as chaves na conta que as cadastrou.

A senha continua disponível em navegadores incompatíveis, em máquinas compartilhadas e como recuperação. Use chaves apenas em dispositivos pessoais. A redefinição/troca da senha revoga as chaves da conta; desativar um professor ou desativar/revincular o acesso de um aluno também revoga suas chaves e sessões. Uma prévia administrativa do portal não permite cadastrar a chave como aluno. Em caso de perda de senha, use o fluxo de recuperação/convite já existente. Chaves omitidas do servidor podem continuar aparecendo no gerenciador de senhas do dispositivo; removê-las lá é opcional.

### Implantação
- Manter `APP_URL=https://tribodocorpo.tech` (o endereço canônico já configurado no Coolify). Abrir exatamente esse domínio, não o IP, o endereço HTTP nem a variante www; não confundir com o endereço do painel Coolify. Usar certificado TLS válido.
- O build instala as dependências WebAuthn pelo `package-lock.json`. As três tabelas novas são criadas automaticamente pelo inicializador idempotente do banco; não é necessário apagar volumes ou alterar `POSTGRES_PASSWORD`.
- Nenhuma nova variável de ambiente é necessária. Manter os volumes e as credenciais existentes. Fazer backup do banco antes de implantar.
- Para validar tecnicamente em ambiente de desenvolvimento: `npm ci`, `npm run check`, `npm run test:passkeys`, `npm run build`. Os testes de passkey usam PostgreSQL em memória e assinaturas ECDSA reais produzidas por um autenticador virtual. Após a implantação, testar em pelo menos um Android e um iPhone (Chrome/Safari) e Windows Hello, se disponível. O navegador e o gerenciador de credenciais devem permitir WebAuthn. Login biométrico depende de conexão com o servidor, inclusive no PWA.

## Tribo Pay — cobranças Pix e conciliação

### Configuração e operação
- Com o administrador principal, acesse **Academia > Tribo Pay > Configurar**. Informe a chave Pix da conta efetiva da academia, nome do recebedor (até 25 caracteres), cidade (até 15) e confirme a senha atual. Nunca informe credenciais bancárias no portal. O sistema usa Pix estático BR Code e CRC16, conforme o [Manual de Padrões para Iniciação do Pix do Banco Central](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf).
- Antes da primeira cobrança real, confira o recebedor, o valor e o código no aplicativo de um banco. A validação de formato não confirma a titularidade/existência da chave Pix.
- Em **Nova cobrança**, selecione um aluno com plano e vencimento cadastrados. O valor vem do plano, sem edição livre; mensal, trimestral e anual seguem o período do Clube VIP (mensal quando não existe assinatura VIP). A nova data é calculada a partir do vencimento anterior, sem pular períodos atrasados. Uma cobrança por aluno/vencimento pode permanecer aberta ou recebida; cancelamentos são mantidos no histórico.
- O aluno acessa **Mais > Pagamentos**, ou o atalho em Meu plano, para copiar o Pix ou ler o QR. O Pix estático não é um boleto e não expira automaticamente no banco. O cancelamento no portal não invalida códigos já copiados. Se o plano mudou, o código é ocultado e a administração precisa revisar a cobrança.
- Após localizar o crédito no extrato real da academia, o administrador abre **Conciliar**, informa a data e o valor exato recebidos, o ID End-to-End do Pix do extrato (32 caracteres) e confirma a conferência. O servidor grava uma baixa, atualiza o plano e o próximo vencimento, e cria exatamente um registro de recebimento na estrutura existente de Clube VIP/Financeiro. O identificador bancário não pode ser reutilizado em outra cobrança da mesma academia. A renovação legada é impedida enquanto houver cobrança aberta para o mesmo vencimento. Não registre novamente o mesmo recebimento pelo formulário de pagamento avulso.
- Não marque como recebido a partir de foto/comprovante enviado pelo aluno; confira o extrato. Para crédito parcial, em excesso, cancelado já pago, estorno ou devolução, confira fora do fluxo automático e trate com a instituição bancária; este módulo não movimenta dinheiro nem executa devoluções. O cancelamento é somente administrativo. Neste modo manual não há gateway/webhook. A integração opcional Asaas é descrita abaixo; exige credenciais e homologação.
- A troca de chave do recebedor exige senha do administrador principal e que todas as cobranças abertas sejam conciliadas ou canceladas. O QR de uma cobrança usa um snapshot da configuração.
- O código da cobrança não contém dados pessoais do aluno. O aluno só consulta suas próprias cobranças; o ID bancário completo fica restrito à administração.

## Tribo Access — recepção e interface de integração

### Uso diário
- No portal do aluno, acesse **Mais > Acesso** ou use o atalho no Cartão. Gere o QR temporário, que expira em 60 segundos, tem uso único, e depende de sessão ativa. Gerar outro QR invalida o anterior da mesma sessão; o cartão permanente existente continua sendo somente identificador de ficha.
- No administrador, abra **Rotina > Tribo Access**, selecione Entrada/Saída e **Ler QR**. Use a câmera do celular/computador via HTTPS ou um leitor USB que digite o código no campo. Confira presencialmente a identidade do aluno; QR temporário não garante que o portador seja o titular.
- Para aluno sem celular, use Registro manual com identificação presencial e motivo. Entrada registra uma visita e o check-in canônico na frequência existente (sem duplicar presença diária). Saída fecha a visita. Uma segunda entrada é recusada enquanto existir visita aberta; a recepção pode registrar manualmente a saída após conferir. Entradas em aberto podem vir de um dia anterior; não são encerradas automaticamente.
- Por padrão, atraso gera aviso e não bloqueia entrada. O administrador principal pode configurar bloqueio de pendência/vencimento e dias de tolerância. Planos pausados, inconsistentes ou sem vencimento válido são recusados. Saídas jamais são condicionadas à mensalidade.
- Professores continuam acompanhando frequência pelo módulo existente; configuração, movimentações de recepção e informações financeiras do acesso são restritas aos administradores. O histórico e a ocupação representam **registros declarados de entrada/saída**, não contagem física por sensores.

### API de leitores (preparação para catracas)
1. Em **Tribo Access > Política e leitores**, o administrador principal cadastra um leitor de entrada ou saída e confirma sua senha atual. Copie o token exibido uma única vez para o armazenamento seguro do controlador. O banco guarda somente seu hash. Cada leitor tem um sentido fixo; pode ser revogado a qualquer momento.
2. O adaptador do equipamento deve realizar uma requisição HTTPS ao domínio oficial:
   ```http
   POST /api/access/device
   Authorization: Bearer <TOKEN TD1 DO LEITOR>
   Content-Type: application/json

   {"code":"<QR TA1 TEMPORÁRIO LIDO DO ALUNO>"}
   ```
   Resposta em uma leitura processada: `{"allowed":true,"reason":"ok","direction":"entry","at":"..."}` ou `allowed:false` com o motivo. Não retorna dados pessoais. Credencial inválida/revogada: HTTP 401; consultas em intervalo menor que um segundo: HTTP 429; falha de processamento: HTTP 503. Não é aceito cookie de sessão nessa API.
3. O adaptador só pode interpretar `allowed:true` e HTTP 200 como decisão de registro; falha/timeout não deve liberar entrada. Não repita o comando físico automaticamente em caso de resposta perdida: consulte a recepção. A decisão registra a visita no servidor; para um equipamento real, é necessário homologar a passagem física, eventual confirmação de sensor e protocolo de abertura com o fabricante. Esta versão não envia comando a relé/catraca nem cadastra biometria física. Mantenha saída de emergência e saída física livres, independentemente de energia/rede/aplicação ou estado financeiro. A API de saída apenas registra a saída, não autoriza travar portas.
4. A conexão do controlador e a API devem usar HTTPS. Não coloque o token no navegador público, em link, QR de aluno, log ou repositório. Para trocar o token, revogue o leitor e cadastre outro.

### Implantação e testes dos dois módulos
- O pacote é cumulativo; preserve o banco e volumes atuais. As novas tabelas são aditivas, criadas pelo inicializador existente. Faça backup antes do deploy. Não há nova variável de ambiente obrigatória nem nova dependência de produção. O domínio HTTPS existente permanece.
- Rode `npm ci`, `npm run check`, `npm run test:pay-access` e `npm run build`. O teste usa banco PostgreSQL em memória, credenciais fictícias e as rotas reais. Não dispara transações Pix nem comanda hardware.
- Teste no VPS: configure uma chave própria, confira um Pix de teste no aplicativo bancário, faça a baixa só após crédito real, confira a renovação no Financeiro e no portal do aluno. Teste QR da recepção com outro celular, saída, expiração, revogação de leitor e bloqueio de plano em ambiente controlado antes de instalar uma catraca.

## Tribo Pay — integração Asaas (opcional)

Esta versão mantém o Pix estático e adiciona **Pix dinâmico com baixa automática após crédito confirmado pelo Asaas**. Não é débito recorrente/Pix Automático: a academia emite uma cobrança individual de renovação. O código não envia transferências, estornos nem solicita cartão de crédito.

### Ativação no Coolify (primeiro homologação)

1. Faça backup dos volumes e banco. Atualize o projeto incluindo `compose.yaml` e publique; sem credenciais novas, o Pix manual continua disponível. O schema cria tabelas adicionais automaticamente.
2. Crie uma conta de **Sandbox** no Asaas, use um pagador fictício e gere uma chave de API no ambiente de teste. Configure a chave Pix exigida pelo Asaas conforme suas instruções. Use chave com permissões CUSTOMER:READ, PAYMENT:READ e PAYMENT:WRITE, sem permissões desnecessárias. Não compartilhe chaves por chat, Git, e-mail, screenshots nem logs.
3. No Coolify, recarregue o Compose e informe em **Environment Variables → Production**, somente em runtime, as variáveis:
   - `ASAAS_MODE=sandbox`
   - `ASAAS_OWNER_ID=academy-admin` (ID do administrador principal criado pelo instalador; confirme no banco se sua instalação usa outro ID).
   - `ASAAS_API_KEY`: chave do Sandbox, valor literal. O caractere inicial `$` da chave Asaas faz parte da credencial; não use interpolação de variáveis.
   - `ASAAS_WEBHOOK_TOKEN`: segredo aleatório distinto da chave API, 32–255 caracteres e sem espaços. Pode gerar no próprio Asaas ou no console com `openssl rand -hex 32`. Exiba somente para registrar de modo seguro no Coolify e Asaas.
   - `ASAAS_PRODUCTION_ENABLED=false`.
   O modo é por instância, vinculado a uma única academia. Nunca troque a conta Asaas associada à mesma academia/ambiente sem tratar todas as cobranças e vínculos anteriores. Uma rotação de chave da mesma conta é possível.
4. No Asaas, menu do usuário → Integrações → Webhooks → Criar Webhook. Cadastre a URL oficial HTTPS: `https://tribodocorpo.tech/api/pay/asaas/webhook` (adapte ao domínio da instância de teste). Use API v3, informe o mesmo token de autenticação e habilite envio. Eventos: PAYMENT_CREATED, PAYMENT_UPDATED, PAYMENT_CONFIRMED, PAYMENT_RECEIVED, PAYMENT_OVERDUE, PAYMENT_DELETED, PAYMENT_RESTORED, PAYMENT_REFUNDED, PAYMENT_PARTIALLY_REFUNDED, PAYMENT_REFUND_IN_PROGRESS, PAYMENT_REFUND_DENIED, PAYMENT_RECEIVED_IN_CASH_UNDONE, PAYMENT_CHARGEBACK_REQUESTED e demais eventos de contestação de cobranças disponíveis. Não selecione eventos de outros recursos. A VPS precisa de saída HTTPS ao ambiente do Asaas.
5. Após Deploy, acesse **Tribo Pay → Integração Asaas → Vincular cliente**. Cadastre antes um pagador no Asaas, copie o ID `cus_...`, vincule somente ao aluno correto confirmando sua senha. Confira o nome retornado antes da emissão. Não é necessário armazenar CPF no Tribo. Em Sandbox use aluno/pagador fictícios; cobranças de teste não aparecem no portal dos alunos, não entram nos totais financeiros e não renovam planos.
6. Em **Nova cobrança**, selecione Pix dinâmico — Asaas. A emissão entra na fila persistente, processada normalmente em cerca de 10 segundos, podendo demorar mais em caso de erros ou fila. O QR vem da API oficial; se vencimento local estiver no passado, o vencimento remoto será o dia da emissão, mantendo a competência original. Simule pagamento na conta Sandbox conforme instruções do Asaas. O estado “Teste confirmado” preserva histórico e encerra a reserva sem movimentar a base financeira.
7. Homologue emissão, leitura, confirmação, duplicidade, divergências, alteração de plano, cancelamento e eventos de estorno. Encerre todas as cobranças de teste antes de trocar ambiente. Só depois ative `ASAAS_MODE=production`, `ASAAS_PRODUCTION_ENABLED=true`, **chave e token de produção diferentes**; cadastre o webhook da conta real e refaça os vínculos de pagadores. Teste inicialmente com uma única cobrança de valor baixo e confira o extrato. Não compartilhe os QR de teste com alunos.

### Funcionamento e exceções
- A API reserva um identificador local único por aluno/vencimento; a fila marca a tentativa antes de chamar o Asaas, usando referência externa estável. Uma resposta de criação perdida **não dispara outro POST**; Sincronizar procura a cobrança existente. Em erro definitivo de validação (400/422), só encerra a reserva se consulta posterior confirmar ausência. Em resultado incerto sem cobrança localizada, mantém a reserva; procure pelo identificador externo no Asaas, consulte o suporte do gateway se necessário, e sincronize. Não remova a reserva manualmente nem crie cobrança paralela.
- Webhook autentica o header `asaas-access-token`, guarda ID e tipo de evento (não o corpo com dados pessoais) antes de responder, e enfileira consulta com lease no banco. Recebimentos são confirmados por GET autenticado na API, comparando referência, cliente, valor, tipo Pix, vencimento e data. Apenas status RECEIVED efetiva a baixa; CONFIRMED aguarda. A transação única registra recebimento bruto, renova o vencimento do plano, preserva a referência externa e impede duplicidade. O valor líquido é informativo; taxas não são lançadas automaticamente.
- Divergências, plano alterado, valores parciais, estornos, cancelamentos e contestação geram revisão; não se revertem automaticamente recebimentos, planos, acessos ou transferências. Para remover uma cobrança dinâmica não paga, use a conta Asaas e sincronize; somente resposta autenticada que confirma exclusão encerra a cobrança local. Nunca restaure uma cobrança encerrada no provedor. Se o Asaas não devolver uma confirmação de exclusão, o registro continua bloqueado para revisão.
- Em caso de webhook interrompido, confira os logs no painel Asaas, restabeleça a fila e utilize Sincronizar na cobrança. Não se consulta todo o extrato continuamente. Com integração desativada, o QR dinâmico não é mostrado; códigos copiados continuam sob controle do Asaas. Não desative a integração enquanto existirem cobranças pendentes, nem troque credenciais/ambiente antes de encerrá-las. Uma eventual notificação de estorno após uma troca de ambiente exige revisão.
- Documentação oficial: https://docs.asaas.com/docs/cobrancas-via-pix ; https://docs.asaas.com/docs/criar-novo-webhook-pela-aplicacao-web ; https://docs.asaas.com/docs/receba-eventos-do-asaas-no-seu-endpoint-de-webhook ; https://docs.asaas.com/docs/webhook-para-cobrancas .

## Tribo Access — homologação do controlador
O leitor cadastrado usa o mesmo token individual. `POST /api/access/device/health` com Bearer TD1 retorna apenas `ok`, sentido, protocolo e horário; não registra presença nem retorna indicação de abertura. A interface mostra o último sinal. A rota limita sinais a um a cada 5 segundos por leitor. O script `scripts/tribo-reader.mjs` roda com Node >=22 e permite validar sem equipamento:
```powershell
$env:TRIBO_ACCESS_URL = "https://tribodocorpo.tech"
$env:TRIBO_DEVICE_TOKEN = Read-Host "Token do leitor"
node scripts/tribo-reader.mjs health
Remove-Item Env:TRIBO_DEVICE_TOKEN
```
Para homologar **registro de visita** com um aluno de teste e QR temporário, configure também `TRIBO_STUDENT_QR` e `TRIBO_CONFIRM_TEST_VISIT=true`, execute `node scripts/tribo-reader.mjs scan` e remova as variáveis. Heartbeat não prova presença/acionamento físico. O script não abre relés nem portas. O adaptador real depende de marca, modelo, protocolo, sensores e testes; em falha, não libere entrada e garanta saída física livre.

### Verificação 
`npm ci`, `npm run check`, `npm run test:pay-access`, `npm run test:asaas`, `npm run build`. O teste Asaas exercita as rotas e worker reais com banco em memória e respostas **simuladas**, sem enviar requisição financeira real. Homologação com a conta Asaas e catraca física ainda é necessária.
