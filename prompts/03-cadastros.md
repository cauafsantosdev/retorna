# P03 — Clientes, equipamentos e catálogo

**Modelo sugerido:** Sol High, se disponível.

Antes de começar, leia `AGENTS.md`, `docs/SPECIFICATION.md`, `docs/IMPLEMENTATION.md` e `docs/INFRASTRUCTURE.md`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e a documentação técnica afetada quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P03 (F02). Entregue a primeira fatia operacional do painel.

- Modele Customer, Equipment e CatalogItem com company_id, vínculos, constraints, timestamps, arquivamento, migração. Equipamento genérico (categoria, marca, modelo, identificador opcional), sem exigir placa ou CPF. Catálogo de serviços, peças e materiais, preço Decimal/NUMERIC, status ativo. Validar associação de equipamento ao cliente correto, empresa autorizada e entradas monetárias. Impedir remoção destrutiva de registros referenciados.
- API com busca/filtros/paginação; telas completas de listagem, detalhe, criação e edição, estados vazio/erro e validações. Históricos podem mostrar vazio enquanto não existem OS; não inventar registros de serviço ou números. Deixe contrato claro para integração P04. Perfis conforme F01.
- Amplie seed idempotente com clientes, veículos/equipamentos fictícios e catálogo de oficina, climatização e assistência técnica; dados totalmente sintéticos. Não usar imagens ou contatos pessoais reais. Verifique layouts de tabela/cards em 390px e desktop.

Aceite: cadastrar, editar, consultar e arquivar clientes/equipamentos/itens via UI, busca e filtros funcionais, dados persistidos, relações corretas e autorização cruzada validada. Testes de money/associação e acesso negado. Teste API e navegador; lint/test/typecheck/build. Commit: `feat(cadastros): implementa clientes equipamentos e catalogo`.
