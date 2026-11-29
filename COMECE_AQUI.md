# Retorna — preparação para Codex

Pacote de especificação e implementação incremental para o protótipo acadêmico. Não contém aplicação já implementada, credenciais nem infraestrutura provisionada.

## Começar

1. Extraia o conteúdo deste pacote para a raiz de um diretório dedicado ao Retorna. Não coloque sobre outro projeto existente.
2. Se ainda não houver repositório, execute `git init` no diretório e faça um commit inicial da documentação (`docs(projeto): define escopo do prototipo`). Opcionalmente crie um repositório GitHub vazio. Não é necessário enviar nada para a VPS agora.
3. Abra o Codex CLI ou a interface Codex no diretório do projeto. O `AGENTS.md` contém regras permanentes. Escolha o modelo sugerido para a etapa, conforme disponibilidade/limites. Se utilizar uma interface que não carrega automaticamente os arquivos, indique explicitamente os caminhos.
4. Envie esta mensagem inicial:

   > Leia AGENTS.md, docs/SPECIFICATION.md, docs/IMPLEMENTATION.md e docs/INFRASTRUCTURE.md. Execute integralmente o prompt em prompts/01-bootstrap.md. Trabalhe no repositório atual e siga os critérios de aceite. Não avance para P02.

5. Valide o resultado do Codex, especialmente os comandos que realmente rodaram e o funcionamento no navegador. Se houver falhas, peça que resolva somente as pendências da etapa. Após aprovação, envie `Execute integralmente prompts/02-auth.md, mantendo as instruções do AGENTS.md e o plano de implementação.` Repita para P03 até P10 com os nomes indicados abaixo. Se abrir nova sessão, os arquivos e o Git preservam as decisões.

## Arquivos

| Caminho | Finalidade |
|---|---|
| `AGENTS.md` | Contrato permanente, padrões de código, Docker, segurança, UX e testes |
| `docs/SPECIFICATION.md` | Escopo funcional detalhado, decisões aprovadas, o que implementar/simular/excluir e critérios de aceite |
| `docs/IMPLEMENTATION.md` | Ordem, gates, commits, prioridades e matriz de progresso |
| `docs/INFRASTRUCTURE.md` | Dev local, VPS, PostgreSQL, Caddy, R2, CI/CD, backup e rollback |
| `prompts/*.md` | Dez prompts individuais para execução |
| `PROMPTS.md` | Mesmos dez prompts consolidados, para consulta/cópia rápida |

## Sequência

| Prompt | Modelo sugerido | Foco |
|---|---|---|
| `01-bootstrap.md` | Astra High | Monorepo e Docker |
| `02-auth.md` | Sol High | Autenticação, empresa e perfis |
| `03-cadastros.md` | Sol High | Clientes, equipamentos e catálogo |
| `04-ordens-fluxos.md` | Astra High | Orçamentos, OS, fluxo personalizável |
| `05-checklists-evidencias.md` | Astra High | Checklists, anexos, storage local e R2 |
| `06-portal.md` | Astra High | Portal seguro e aprovação digital |
| `07-recorrencia-dashboard.md` | Sol High | Recorrência, dashboard e simulações |
| `08-experiencia-demo.md` | Astra High | UI responsiva, landing, seed e roteiro |
| `09-auditoria.md` | Astra Extra High | Qualidade, segurança e validação visual |
| `10-deploy.md` | Astra High | CI/CD e preparação de deploy |

São sugestões de modelos, não confirmação de nomes ou limites disponíveis na sua conta. Se os nomes não estiverem no seletor, use um modelo de engenharia mais capaz com esforço alto para as etapas complexas e um modelo mais econômico para CRUDs. Extra High é mais útil na auditoria. Correções intermediárias podem exigir prompts adicionais. Não execute as dez etapas simultaneamente, pois compartilham banco, migrations e componentes.

## Critério de sucesso

A meta é chegar à P08 com uma demo local integral; P09 revisa a implementação e P10 prepara o deploy. Não sacrificar os diferenciais (fluxos personalizáveis, checklists, evidências, portal e recorrência) para terminar funcionalidades secundárias. O protótipo deve ser funcional no navegador do PC e do celular, com persistência real. Se faltar tempo, priorize o fluxo de demonstração, mantenha os testes centrais, reduza acabamento secundário e declare o restante como pendente.

O relatório final revisado é a referência do produto; a especificação contém as decisões de prototipagem já discutidas e dispensa passar PDFs extensos a cada prompt. As condições de infraestrutura reais (domínio, alias do PostgreSQL, redes, acesso SSH, repo/GHCR e bucket) só precisam ser preenchidas antes do deploy. Nenhum segredo deve ser colocado nesses documentos. O ambiente local deve funcionar sem internet depois de preparado.
