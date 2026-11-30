# Demonstração do Retorna

Use as [contas fictícias locais](DEVELOPMENT.md#executar-localmente) e os registros da Oficina Horizonte.

## Roteiro de apresentação em 3–4 minutos

Antes da apresentação, execute `make demo-build` enquanto houver internet. Depois, `make demo-up` inicia a demonstração offline em [localhost:3001](http://localhost:3001/), usando as imagens já preparadas. A pilha `retorna-demo-local` usa banco e arquivos temporários próprios. Parar ou recriar seus containers apaga esses dados temporários. Para ensaiar do zero, execute `make reset-demo` e digite `retorna-demo-local` no terminal quando solicitado. O desenvolvimento continua na porta 3000 com seus volumes persistentes. O reset exige um socket Docker local e os containers identificados como parte da demonstração.

Prepare duas janelas no mesmo navegador. Use a primeira para a empresa e a segunda em modo anônimo, com largura de 390 px, para o cliente. Na OS **Circuito Sul Bancada Demo**, baixe antecipadamente a imagem **Detalhe fictício da ventoinha** para usar como arquivo no upload. Guarde o número da OS informado pelo seed. A ficha **Ateliê Brisa (Fictício)** já tem atendimentos finalizados e retornos para mostrar a agenda e o gráfico, se precisar abreviar.

| Tempo | Demonstração |
|---|---|
| 0:00–0:40 | Entre como administrador. No painel, selecione **Últimos 90 dias** e mostre o gráfico. Em **Modelos de fluxo**, abra **Assistência técnica** e mostre ordem, cor e visibilidade das etapas. Use os botões de reordenação no editor e saia sem salvar para preservar o ensaio. |
| 0:40–1:25 | Em **Ordens de serviço**, busque **Bancada Demo**. Mostre o cliente, o equipamento, o orçamento enviado e o checklist já associado. Em **Acompanhamento do cliente**, gere o link, mostre o QR Code e copie o link para a janela anônima. Como cliente, aprove a versão 1. |
| 1:25–2:35 | Na janela da empresa, entre como técnico e abra a mesma OS com o dispositivo móvel do navegador. Inicie a execução, marque **Verificar inicialização do equipamento** e salve a verificação. Envie a imagem preparada com a categoria **Depois**. Em **Etapa**, escolha **Reparo**, marque a mudança como pública e registre. Volte ao administrador para autorizar o compartilhamento da nova evidência. Atualize a janela do cliente e mostre a mudança e a imagem. |
| 2:35–3:45 | Finalize a OS e agende a próxima manutenção para daqui a cinco dias. Abra a agenda, a ficha do retorno e o histórico da OS. Simule o lembrete na ficha e a NFS-e na OS como administrador. No painel, mostre a previsão dos retornos e o faturamento gerencial atualizado. |

Para ensaiar o cadastro integral, crie um cliente e um equipamento fictícios, emita um orçamento para o equipamento e abra uma OS com os modelos de fluxo e checklist da bancada. O Playwright percorre esse caminho até a aprovação, evidência, finalização e recorrência em desktop e em 390 px.

## Capturas do repositório

A galeria do [README](../README.md#demo) reúne uma seleção de telas reais do Chromium com dados fictícios locais. As imagens mostram o painel no desktop, a OS, o editor de fluxo, o checklist, a galeria de evidências, a agenda de retornos e o portal em 390 px. O painel foi capturado com uma conta de administrador em uma cópia isolada do banco sintético do ensaio. As outras telas vêm das capturas confirmadas da P09.

Para reproduzir a cobertura visual da auditoria, use `E2E_SCREENSHOTS=/tmp/retorna-capturas make e2e`. Por dimensão, o ensaio captura login vazio, landing, painel, clientes, equipamentos, catálogo, editor de fluxo, OS, checklist, galeria, agenda e portal. Tablet e celulares incluem uma captura do menu. Em material público, use capturas sem barra de endereço, credenciais ou QR Codes. Use links gerados na hora somente durante o ensaio local.

## Conferência manual

| Caminho no localhost | Resultado esperado |
|---|---|
| `/` | Exibe a landing, o ciclo de atendimento e os preços propostos. **Acessar demonstração** abre `/login`. Tab revela o atalho para o conteúdo da landing e, no login, para a área de acesso. |
| `/dashboard` | Ao entrar como administrador, alterne entre mês atual e últimos 90 dias. Confira a mudança nos valores e os retornos agendados. Recarregue para confirmar que a sessão continua ativa. |
| `/configuracoes` e `/configuracoes/usuarios` | Como administrador, edite os dados da empresa, cadastre um usuário fictício e altere seu perfil ou situação. No celular, abra o menu para navegar. |
| `/clientes` e `/equipamentos` | Cadastre um cliente, crie um equipamento vinculado, edite o identificador e recarregue o detalhe. Arquive o equipamento e depois o cliente. Encontre ambos com o filtro **Arquivados**. |
| `/catalogo` | Como administrador, cadastre um item com preço `1,005`, confira R$ 1,01 e filtre pelo tipo. Como atendente, consulte os itens e teste o bloqueio da edição. |
| `/configuracoes/fluxos` | Abra um modelo pelo teclado. Confira o foco em **Nome do fluxo**, reordene com os botões e cancele para conferir o retorno do foco. Crie um modelo com duas etapas, reordene e salve. |
| `/configuracoes/checklists` | Crie um modelo por serviço com um item obrigatório e outro opcional. Reordene e selecione o modelo em uma OS aberta. |
| `/orcamentos` | Crie um orçamento com itens, confira o total, registre o envio e abra uma OS usando o modelo. |
| `/ordens` | Mude de etapa, confira o histórico e o bloqueio da execução. Registre aprovação manual no orçamento. Volte à OS, inicie e finalize. Reabra para conferir os dados e o histórico. |
| `/ordens/{id}` no celular | Como técnico, confira o bloqueio da finalização, salve a verificação obrigatória e envie uma foto fictícia. Recarregue, abra a foto e finalize a OS. |
| Link gerado em **Acompanhamento do cliente** | Em janela anônima no desktop e a 390 px, rejeite uma versão enviada e confirme o bloqueio na OS. Envie uma revisão, aprove no portal e inicie a execução como técnico. Publique a mudança de etapa e compartilhe uma foto. Atualize o portal e confira a foto e o histórico. Confira que a foto privada continua inacessível, rotacione o link e verifique o bloqueio do anterior. |
| `/recorrencia` e `/ordens/{id}` | Finalize a OS com aprovação e checklist válidos. Agende um retorno para daqui a dois dias, com valor estimado. Localize na agenda de 7 dias e confirme a previsão no painel. Converta em nova OS, repita o acesso e confirme o mesmo número. Finalize a nova OS e abra a ficha do retorno para conferir o estado **Concluído** e os dois vínculos. |
| `/recorrencia/inativos` e `/notificacoes` | Consulte as abas de inatividade. Simule um lembrete em outro retorno agendado e uma atualização em uma OS, depois confira os dois registros no histórico. Em uma OS finalizada, simule NFS-e como administrador e recarregue para verificar o identificador persistido. |

Para conferir a sessão, recarregue a área de trabalho depois de entrar. Use **Sair** e abra `/dashboard` novamente para conferir o retorno ao login. Para revisão do banco, persistência e health checks, siga o [guia de desenvolvimento](DEVELOPMENT.md#verificações-em-docker).
