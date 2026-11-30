# P02 — Autenticação e administração

**Modelo sugerido:** Sol High, se disponível.

Antes de começar, leia `AGENTS.md`, `docs/SPECIFICATION.md`, `docs/IMPLEMENTATION.md` e `docs/INFRASTRUCTURE.md`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e a documentação técnica afetada quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P02 a partir do bootstrap aprovado. Implemente F01 e a base de escopo da empresa/perfis prevista na especificação.

- Modele empresa, usuário, papel e sessão revogável; migração incremental. Senhas Argon2id, cookies seguros, expiração/logout, desativação de usuário; autorize no servidor. Implementar proteção CSRF para mutações, verificação de origem, limite básico de tentativas, erros sem revelar existência de conta. Não usar JWT em localStorage ou mock de autenticação.
- Provisionamento seguro de uma empresa e admin fictícios por comando de seed/idempotente, senha via input/variável não versionada. Nunca registrar senha ou incluir credencial pública. Perfis admin/atendente/técnico com matriz de permissões explícita, escopo por empresa obtido da sessão. Impedir desativação do último admin.
- Login/logout, área protegida, navegação responsiva, configurações básicas de empresa, gestão de usuários. Reutilize layout; ações sem permissão devem ser escondidas ou desabilitadas com explicação, mas segurança está na API. Teste no mobile e desktop.

Aceite: login real, persistência após reload, logout revoga sessão, sessão expirada/usuário desativado falham, acesso anônimo e perfil indevido negados; CSRF/mutação de origem indevida negada; nenhum segredo em Git. Rode testes unitários e de integração, lint, typecheck/build; smoke login/logout no navegador se possível. Commit: `feat(auth): implementa sessao empresa e permissoes`.
