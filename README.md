# Resolve Aí — API

API REST do **Resolve Aí**, uma plataforma para registrar, acompanhar e gerenciar ocorrências de serviços, como manutenção, limpeza, segurança, infraestrutura, hidráulica e elétrica.

O projeto é responsável pelo backend da solução: autenticação, autorização, persistência, regras de negócio, histórico e disponibilização dos dados para as aplicações Web e Mobile.

> **Atualização:** 25/12/2026. Esta documentação reúne os fluxos já implementados e os endpoints administrativos adicionados durante o desenvolvimento. As seções de cancelamento e atendimento refletem as alterações compartilhadas após a geração do ZIP enviado; a validação manual completa desses dois fluxos ainda deve ser concluída. Os caminhos de API usam o prefixo global `/api/v1`.

## Índice

- [Visão geral](#visão-geral)
- [Tecnologias](#tecnologias)
- [Arquitetura](#arquitetura)
- [Perfis e permissões](#perfis-e-permissões)
- [Modelo de domínio](#modelo-de-domínio)
- [Status e prioridades](#status-e-prioridades)
- [Autenticação e sessão](#autenticação-e-sessão)
- [Endpoints implementados](#endpoints-implementados)
- [Criar uma ocorrência](#criar-uma-ocorrência)
- [Consultar ocorrências e histórico](#consultar-ocorrências-e-histórico)
- [Filtros da listagem](#filtros-da-listagem)
- [Histórico e auditoria](#histórico-e-auditoria)
- [Respostas e erros HTTP](#respostas-e-erros-http)
- [Configuração local](#configuração-local)
- [Execução com Docker](#execução-com-docker)
- [Prisma e banco de dados](#prisma-e-banco-de-dados)
- [Testes](#testes)
- [Próximas etapas](#próximas-etapas)

## Visão geral

O Resolve Aí conecta pessoas que identificam problemas às pessoas responsáveis por analisá-los e resolvê-los.

Fluxo resumido:

1. Um **SOLICITANTE** registra uma ocorrência, informando título, descrição, categoria e localização, podendo anexar uma imagem.
2. A ocorrência é criada com status `analise_pendente`, sem prioridade e sem responsável.
3. Um **GESTOR** consulta a fila de triagem, define a prioridade e assume a ocorrência.
4. O gestor responsável inicia e atualiza o atendimento, podendo transferir a responsabilidade, registrar a solução ou cancelar conforme as transições permitidas.
5. As alterações relevantes são registradas no histórico. Durante a triagem, qualquer gestor pode cancelar uma ocorrência pendente e sem responsável, informando o motivo.
6. Após a conclusão ou o cancelamento, o solicitante poderá avaliar a ocorrência, conforme as regras do domínio.

## Tecnologias

| Tecnologia                              | Utilização                         |
| --------------------------------------- | ---------------------------------- |
| Node.js 24                              | Runtime JavaScript/TypeScript      |
| NestJS 12                               | Framework da API                   |
| TypeScript                              | Linguagem                          |
| PostgreSQL 18                           | Banco de dados relacional          |
| Prisma 7.10.1                           | ORM, schema e migrations           |
| `@prisma/adapter-pg` e `pg`             | Conexão do Prisma com PostgreSQL   |
| Argon2id (`argon2`)                     | Hash e verificação de senhas       |
| `@nestjs/jwt`                           | Assinatura e verificação de JWT    |
| `class-validator` e `class-transformer` | Validação e transformação de DTOs  |
| Sharp                                   | Validação/decodificação de imagens |
| Docker e Docker Compose                 | Ambiente containerizado            |
| Vitest                                  | Testes automatizados               |

As versões acima representam as versões/configurações adotadas durante o desenvolvimento; consulte `package.json` e `package-lock.json` para os detalhes instalados.

## Arquitetura

O backend utiliza um **monólito modular NestJS**. Os domínios são separados em módulos dentro de uma única aplicação, sem divisão em microserviços.

Estrutura principal:

```text
resolve-ai-api/
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── scripts/                     # scripts administrativos (quando adicionados)
├── src/
│   ├── database/
│   │   └── prisma/
│   │       ├── prisma.module.ts
│   │       └── prisma.service.ts
│   ├── generated/
│   │   └── prisma/              # Prisma Client gerado; não editar manualmente
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── occurrences/
│   │   ├── comments/
│   │   ├── attachments/
│   │   ├── evaluations/
│   │   └── dashboard/
│   ├── app.module.ts
│   └── main.ts
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
└── package.json
```

### Responsabilidade das camadas

- **Controllers:** recebem requisições HTTP e encaminham os dados ao serviço do domínio.
- **DTOs:** definem e validam os dados aceitos pela API.
- **Services:** concentram regras de negócio e operações com o banco.
- **Guards:** protegem rotas por autenticação e perfil.
- **PrismaService:** centraliza o acesso ao PostgreSQL.
- **Prisma schema/migrations:** definem o modelo e a evolução do banco.

## Perfis e permissões

A API utiliza exclusivamente os perfis:

| Perfil        | Responsabilidade                                                                       |
| ------------- | -------------------------------------------------------------------------------------- |
| `SOLICITANTE` | Registrar e acompanhar as próprias ocorrências, comentar e avaliar quando permitido.   |
| `GESTOR`      | Revisar ocorrências, assumir e administrar atendimentos conforme as regras do domínio. |

O cadastro público **não aceita o campo `role`**. Todo cadastro realizado por `POST /users` recebe o perfil padrão `SOLICITANTE`, definido no Prisma e no PostgreSQL.

A promoção para `GESTOR` não deve ser disponibilizada em uma rota pública. O provisionamento inicial de gestores deve ocorrer por procedimento administrativo controlado. O comando de provisionamento ainda deve ser confirmado/documentado separadamente antes de ser considerado disponível.

## Modelo de domínio

O modelo principal possui três entidades:

### User

Armazena a identidade do usuário, incluindo `id`, `name`, `email`, `passwordHash`, `role` e `createdAt`. A senha original não é armazenada; apenas seu hash Argon2id.

### Occurrence

Representa a solicitação. Entre os campos principais estão:

- `id`: identificador numérico;
- `title`, `description`, `category` e `location`;
- `photoDataUrl`: imagem opcional no formato Data URL;
- `priority` e `status`;
- `createdById`: usuário que criou a ocorrência;
- `responsableId`: gestor responsável, quando atribuído;
- `solutionApplied`: solução registrada pelo gestor;
- `evaluated`, `rating` e `evaluationComment`;
- `version`: número incrementado em alterações para controle otimista de concorrência;
- `finishedAt`: data de conclusão ou cancelamento;
- `createdAt` e `updatedAt`.

### HistoryEvent

Registra os eventos relacionados à ocorrência. Cada evento possui identificador, ocorrência, autor, tipo, data, descrição, metadados e snapshots do nome e perfil do autor no momento da ação.

O histórico é uma trilha de auditoria. O estado atual da ocorrência permanece armazenado na própria entidade `Occurrence`.

### AuthSession

Registra sessões de autenticação para permitir verificar expiração e revogação de tokens. A sessão possui identificador UUID, usuário, data de expiração, data de revogação opcional e data de criação.

## Status e prioridades

### Status da ocorrência

| Valor              | Significado                       |
| ------------------ | --------------------------------- |
| `analise_pendente` | Aguardando análise de um gestor.  |
| `em_analise`       | Ocorrência assumida para análise. |
| `em_atendimento`   | Atendimento em andamento.         |
| `concluido`        | Atendimento concluído.            |
| `cancelado`        | Ocorrência cancelada.             |

### Prioridades

| Valor     | Significado         |
| --------- | ------------------- |
| `baixa`   | Baixa prioridade.   |
| `media`   | Prioridade média.   |
| `alta`    | Alta prioridade.    |
| `critica` | Prioridade crítica. |

Na criação, a ocorrência começa com status `analise_pendente`, `priority: null` e `responsableId: null`. A prioridade será definida no fluxo de análise/atendimento do gestor.

## Autenticação e sessão

A autenticação utiliza JWT do tipo Bearer. O token tem validade configurada de 3.600 segundos (uma hora) e utiliza assinatura HS256.

Fluxo implementado:

1. O usuário envia e-mail e senha para o endpoint de login.
2. A API localiza o usuário e verifica a senha com Argon2id.
3. Após autenticação válida, a API emite um JWT.
4. O token identifica o usuário pelo `sub` e a sessão pelo `jti`.
5. O Guard valida a assinatura e a expiração, verifica se a sessão continua ativa no PostgreSQL e carrega os dados atuais do usuário.
6. O `RolesGuard` verifica o perfil exigido pela rota quando aplicável.

Para rotas protegidas, enviar o cabeçalho:

```http
Authorization: Bearer <accessToken>
```

O endpoint de cadastro retorna uma sessão junto com os dados públicos do usuário. O endpoint de login também retorna `accessToken`, `tokenType`, `expiresIn` e `user`. A resposta não deve expor `passwordHash`.

> O logout revoga a sessão atual por meio de `AuthSession`; o token revogado deixa de ser aceito nas rotas protegidas.

## Endpoints implementados

Base URL local:

```text
http://localhost:3000/api/v1
```

Todas as rotas de ocorrências abaixo exigem autenticação Bearer.

| Método   | Endpoint                        | Acesso                             | Finalidade                                                            |
| -------- | ------------------------------- | ---------------------------------- | --------------------------------------------------------------------- |
| `POST`   | `/users`                        | Público                            | Cadastrar usuário como `SOLICITANTE` e iniciar sessão.                |
| `POST`   | `/auth/sessions`                | Público                            | Autenticar e emitir JWT.                                              |
| `GET`    | `/auth/me`                      | Autenticado                        | Consultar o próprio perfil.                                           |
| `DELETE` | `/auth/sessions/current`        | Autenticado                        | Revogar a sessão atual.                                               |
| `POST`   | `/occurrences`                  | `SOLICITANTE`                      | Criar ocorrência e evento inicial de histórico.                       |
| `GET`    | `/occurrences`                  | `SOLICITANTE`                      | Listar somente as próprias ocorrências.                               |
| `GET`    | `/occurrences/:id`              | Conforme propriedade/perfil/estado | Consultar detalhes de uma ocorrência.                                 |
| `GET`    | `/occurrences/:id/history`      | Mesma autorização dos detalhes     | Consultar histórico em ordem cronológica.                             |
| `POST`   | `/occurrences/:id/assumption`   | `GESTOR`                           | Assumir ocorrência, definir prioridade e responsável.                 |
| `POST`   | `/occurrences/:id/cancellation` | `GESTOR`                           | Cancelar durante a triagem uma ocorrência pendente e sem responsável. |
| `PATCH`  | `/occurrences/:id/attendance`   | `GESTOR` responsável atual         | Atualizar atendimento, prioridade, status, solução ou responsável.    |
| `GET`    | `/admin/occurrences/review`     | `GESTOR`                           | Consultar a fila de ocorrências pendentes sem responsável.            |
| `GET`    | `/admin/occurrences/mine`       | `GESTOR`                           | Consultar os atendimentos ativos atribuídos ao gestor autenticado.    |
| `GET`    | `/admin/assignable-users`       | `GESTOR`                           | Consultar gestores disponíveis para atribuição.                       |

`GET /users` não faz parte da API pública atual. O perfil do usuário autenticado é obtido por `GET /auth/me`. As rotas administrativas ficam sob `/admin`; operações que alteram uma ocorrência específica, como assunção, cancelamento e atendimento, permanecem sob `/occurrences` e são protegidas por Guards e regras de autorização.

### Cadastro de usuário

`POST /api/v1/users`

Exemplo de corpo:

```json
{
  "name": "Maria Silva",
  "email": "maria@example.com",
  "password": "Senha123",
  "confirmPassword": "Senha123"
}
```

Regras principais:

- nome entre 3 e 100 caracteres;
- e-mail válido, normalizado para minúsculas e sem espaços externos;
- senha com pelo menos 6 caracteres;
- confirmação igual à senha;
- e-mail único;
- perfil definido pelo servidor como `SOLICITANTE`.

### Login

`POST /api/v1/auth/sessions`

```json
{
  "email": "maria@example.com",
  "password": "Senha123"
}
```

Resposta ilustrativa:

```json
{
  "accessToken": "<jwt>",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": 1,
    "name": "Maria Silva",
    "email": "maria@example.com",
    "role": "SOLICITANTE",
    "createdAt": "2026-12-20T00:42:06.470Z"
  }
}
```

### Consultar perfil autenticado

`GET /api/v1/auth/me`

Requer `Authorization: Bearer <accessToken>`. Retorna os dados públicos do usuário identificado pelo token e pela sessão ativa.

### Logout

`DELETE /api/v1/auth/sessions/current`

Requer `Authorization: Bearer <accessToken>`. A sessão atual é marcada como revogada; o token revogado deve deixar de ser aceito nas rotas protegidas. Retorno esperado: `204 No Content`.

## Criar uma ocorrência

`POST /api/v1/occurrences`

Requer token de um usuário `SOLICITANTE`.

Exemplo de corpo sem imagem:

```json
{
  "title": "Vazamento na cozinha",
  "description": "Existe um vazamento de água próximo à pia da cozinha.",
  "category": "hidraulica",
  "location": "Bloco 3 - Cozinha"
}
```

Categorias aceitas:

- `manutencao`
- `limpeza`
- `seguranca`
- `infraestrutura`
- `hidraulica`
- `eletrica`
- `outros`

Regras principais:

- título entre 5 e 200 caracteres após remoção de espaços externos;
- descrição entre 10 e 2.000 caracteres após remoção de espaços externos;
- categoria pertencente à lista permitida;
- localização não vazia;
- imagem opcional JPEG, PNG ou WebP, válida e com tamanho decodificado entre 1 byte e 5 MiB;
- o criador é obtido da sessão autenticada, nunca do corpo enviado pelo cliente;
- status inicial `analise_pendente`;
- prioridade e responsável inicialmente nulos;
- `evaluated` inicialmente `false`.

A criação da ocorrência e do evento inicial `occurrence_created` acontece na mesma transação Prisma. Se a gravação do evento falhar, a criação da ocorrência também é revertida.

### Exemplo de resposta

A resposta inclui os campos da ocorrência e o evento inicial em `history`. O evento contém `authorSnapshot` com nome e perfil do autor no momento da criação, além de `metadata.initialStatus`.

## Assumir uma ocorrência

`POST /api/v1/occurrences/:id/assumption`

Requer token de um usuário `GESTOR`.

Exemplo:

```json
{
  "priority": "alta"
}
```

Regras:

- a ocorrência precisa estar em `analise_pendente` e sem responsável;
- o gestor autenticado passa a ser o responsável; o cliente não envia o ID do responsável;
- a prioridade informada é definida e o status muda para `em_analise`;
- a operação atualiza a ocorrência e grava os eventos `priority_changed`, `assignee_assigned` e `status_changed` na mesma transação;
- a atualização condicional no banco evita que dois gestores assumam a mesma ocorrência simultaneamente.

A tentativa de assumir uma ocorrência que já foi assumida ou não está mais disponível deve resultar em `409 Conflict`.

## Cancelar durante a triagem

`POST /api/v1/occurrences/:id/cancellation`

Requer token de um usuário `GESTOR`. **Qualquer gestor pode executar esta operação**, pois a ocorrência ainda não tem responsável atribuído.

Exemplo:

```json
{
  "cancellationReason": "Solicitação duplicada."
}
```

Regras:

- somente uma ocorrência em `analise_pendente` e com `responsableId: null` pode ser cancelada por esta rota;
- `cancellationReason` é obrigatório, deve conter texto após o `trim` e aceita até 500 caracteres;
- a operação altera o status para `cancelado`, preenche `finishedAt` e incrementa `version`;
- não define responsável, prioridade ou solução;
- registra um evento `status_changed` com `previousStatus`, `newStatus` e `reason` nos metadados;
- a atualização da ocorrência e a gravação do histórico devem ocorrer na mesma transação.

Respostas esperadas:

- `201 Created`: cancelamento realizado (comportamento padrão de um método `POST` NestJS, caso o controller não sobrescreva o código com `@HttpCode`);
- `400 Bad Request`: motivo ausente, vazio ou inválido;
- `403 Forbidden`: perfil diferente de `GESTOR`;
- `404 Not Found`: ocorrência inexistente;
- `409 Conflict`: ocorrência já assumida, finalizada ou fora do estado permitido.

## Atualizar um atendimento

`PATCH /api/v1/occurrences/:id/attendance`

Requer token do **GESTOR que atualmente está atribuído à ocorrência**. Um outro gestor recebe `403 Forbidden`; conhecer o ID da ocorrência não concede permissão para alterar o atendimento.

Exemplo — iniciar o atendimento:

```json
{
  "version": 2,
  "status": "em_atendimento"
}
```

Exemplo — atualizar prioridade e solução (após iniciar o atendimento na versão 2):

```json
{
  "version": 3,
  "priority": "critica",
  "solutionApplied": "Reparo da tubulação iniciado."
}
```

Exemplo — transferir para outro gestor (após a atualização anterior, agora na versão 4):

```json
{
  "version": 4,
  "responsable": 3
}
```

Exemplo — concluir (após a transferência, agora na versão 5):

```json
{
  "version": 5,
  "status": "concluido",
  "solutionApplied": "Vazamento corrigido e área liberada."
}
```

Exemplo alternativo — cancelar durante o atendimento. Use a versão atual da ocorrência; este exemplo representa um fluxo alternativo à conclusão:

```json
{
  "version": 3,
  "status": "cancelado",
  "cancellationReason": "Não foi possível executar o serviço por impedimento técnico."
}
```

Campos aceitos:

| Campo                | Obrigatório | Regra                                                                       |
| -------------------- | ----------- | --------------------------------------------------------------------------- |
| `version`            | Sim         | Versão conhecida pelo cliente; deve ser a versão atual da ocorrência.       |
| `responsable`        | Não         | ID de outro usuário existente com perfil `GESTOR`; realiza a transferência. |
| `priority`           | Não         | Uma das prioridades: `baixa`, `media`, `alta` ou `critica`.                 |
| `status`             | Não         | Somente transições permitidas pelo fluxo.                                   |
| `solutionApplied`    | Não         | Texto de até 5.000 caracteres.                                              |
| `cancellationReason` | Condicional | Obrigatório quando o novo status for `cancelado`; até 500 caracteres.       |

Transições permitidas nesta operação:

| Status atual     | Próximos status permitidos      |
| ---------------- | ------------------------------- |
| `em_analise`     | `em_atendimento` ou `cancelado` |
| `em_atendimento` | `concluido` ou `cancelado`      |

Não são permitidos saltos, retrocessos, repetição de transição ou alteração de ocorrências finalizadas. A solução não é obrigatória para concluir uma ocorrência.

Quando há transferência, o novo responsável precisa existir e possuir perfil `GESTOR`. Após a transferência, o gestor anterior deixa de poder alterar aquele atendimento; o novo responsável passa a encontrá-lo em sua lista de atendimentos.

A cada mudança efetiva é criado o evento de histórico correspondente (`priority_changed`, `assignee_changed`, `solution_updated` e/ou `status_changed`). Enviar novamente um valor igual ao que já está salvo não deve gerar evento nem incrementar a versão se nenhuma alteração efetiva ocorrer.

O controle de concorrência usa `version`: se outra operação alterar a ocorrência após o cliente ter consultado seus dados, a atualização baseada em uma versão antiga deve retornar `409 Conflict`. A alteração da ocorrência e seus eventos são feitos em uma única transação.

A resposta implementada pelo service possui a forma geral:

```json
{
  "occurrence": {
    "id": 1,
    "status": "em_atendimento",
    "version": 3
  },
  "changed": true,
  "history": []
}
```

O exemplo é ilustrativo: `occurrence` contém os dados retornados pelo Prisma e `history` contém os eventos gerados naquela operação.

> **Observação ainda pendente:** o campo `observation` aparece na regra de negócio mais recente, mas não está incluído no DTO/armazenamento descrito nesta versão. Como a API utiliza validação estrita (`forbidNonWhitelisted`), enviar `observation` atualmente é rejeitado como campo não permitido; não será persistido. A equipe ainda precisa decidir se a observação será armazenada no histórico, em campo próprio ou em uma entidade separada.

## Consultas administrativas

As consultas administrativas exigem token de `GESTOR`:

### Fila de triagem

`GET /api/v1/admin/occurrences/review`

Retorna ocorrências com status `analise_pendente` e sem responsável. Filtros disponíveis atualmente:

| Parâmetro  | Descrição                     | Valores                             |
| ---------- | ----------------------------- | ----------------------------------- |
| `search`   | Busca por texto/identificador | Até 200 caracteres                  |
| `priority` | Prioridade                    | `baixa`, `media`, `alta`, `critica` |
| `period`   | Dias desde a criação          | `3`, `7`, `15`                      |

### Meus atendimentos

`GET /api/v1/admin/occurrences/mine`

Retorna ocorrências ativas atribuídas ao gestor autenticado. Filtros disponíveis atualmente:

| Parâmetro  | Descrição                     | Valores                             |
| ---------- | ----------------------------- | ----------------------------------- |
| `search`   | Busca por texto/identificador | Até 200 caracteres                  |
| `status`   | Status                        | `em_analise`, `em_atendimento`      |
| `priority` | Prioridade                    | `baixa`, `media`, `alta`, `critica` |
| `period`   | Dias desde a criação          | `7`, `30`, `90`                     |

### Gestores disponíveis para transferência

`GET /api/v1/admin/assignable-users`

Retorna usuários com perfil `GESTOR`, para que o frontend apresente opções de atribuição. A autorização e a validação do gestor escolhido são realizadas novamente pelo backend na atualização do atendimento.

> As consultas administrativas ainda não possuem paginação nesta versão. As rotas de listagem geral, ocorrências finalizadas e dashboard/statísticas continuam pendentes.

## Consultar ocorrências e histórico

### Listar ocorrências próprias

`GET /api/v1/occurrences`

Requer token de `SOLICITANTE`. A consulta é filtrada no backend por `createdById` igual ao ID do usuário autenticado. Não depende de filtragem no frontend.

### Consultar uma ocorrência

`GET /api/v1/occurrences/:id`

- `SOLICITANTE`: só pode consultar uma ocorrência própria.
- `GESTOR`: pode consultar ocorrências pendentes sem responsável, atendimentos ativos atribuídos a si e ocorrências finalizadas, conforme as regras do domínio implementadas.

Uma ocorrência indisponível para o solicitante é respondida como `404 Not Found`, evitando revelar a existência de registros de terceiros.

### Consultar histórico

`GET /api/v1/occurrences/:id/history`

Aplica as mesmas regras de autorização da consulta de detalhes. Os eventos são retornados em ordem crescente de `timestamp`, usando `id` crescente para desempatar registros com o mesmo timestamp.

## Filtros da listagem

`GET /api/v1/occurrences` aceita os seguintes parâmetros opcionais:

| Parâmetro  | Descrição                                       | Exemplos                             |
| ---------- | ----------------------------------------------- | ------------------------------------ |
| `search`   | Busca por texto ou identificador da ocorrência. | `search=cozinha`, `search=OCC-1`     |
| `status`   | Filtra por status exato.                        | `status=analise_pendente`            |
| `priority` | Filtra por prioridade exata.                    | `priority=alta`                      |
| `period`   | Filtra por período em dias.                     | `period=7`, `period=30`, `period=90` |

Exemplo:

```text
GET /api/v1/occurrences?status=analise_pendente&period=7
```

Os filtros são combinados. A busca normaliza letras minúsculas, acentos e espaços; o identificador pode ser reconhecido em formatos como `2`, `OCC-2` ou `ocorrencia 2`.

Não há paginação implementada/contratada nesta etapa.

## Histórico e auditoria

Os tipos de evento previstos no domínio são:

| Tipo                 | Quando é registrado                 |
| -------------------- | ----------------------------------- |
| `occurrence_created` | Criação da ocorrência.              |
| `status_changed`     | Alteração de status.                |
| `priority_changed`   | Alteração efetiva de prioridade.    |
| `assignee_assigned`  | Primeira atribuição de responsável. |
| `assignee_changed`   | Troca de responsável.               |
| `solution_updated`   | Alteração da solução aplicada.      |
| `comment_added`      | Inclusão de comentário.             |
| `evaluated`          | Registro de avaliação.              |

Os eventos `occurrence_created`, `priority_changed`, `assignee_assigned` e `status_changed` fazem parte dos fluxos de criação, assunção e cancelamento. O fluxo de atendimento também registra `priority_changed`, `assignee_changed`, `solution_updated` e `status_changed` para alterações efetivas. `comment_added` e `evaluated` permanecem associados às funcionalidades de comentários e avaliações, ainda pendentes.

O histórico preserva snapshots de autor e, quando aplicável, snapshots dos responsáveis. O estado atual da ocorrência é armazenado em `Occurrence`; o histórico registra as mudanças realizadas.

## Respostas e erros HTTP

Os principais códigos utilizados ou previstos nos fluxos atuais são:

| Código | Significado  | Exemplos                                                             |
| ------ | ------------ | -------------------------------------------------------------------- |
| `200`  | OK           | Login e consultas bem-sucedidas.                                     |
| `201`  | Created      | Cadastro e criação de ocorrência.                                    |
| `204`  | No Content   | Logout concluído.                                                    |
| `400`  | Bad Request  | DTO inválido, ID malformado ou senha e confirmação diferentes.       |
| `401`  | Unauthorized | Token ausente, inválido, expirado/revogado ou credenciais inválidas. |
| `403`  | Forbidden    | Usuário autenticado sem perfil exigido.                              |
| `404`  | Not Found    | Recurso inexistente ou indisponível para aquele usuário.             |
| `409`  | Conflict     | E-mail duplicado, transição inválida ou versão desatualizada.        |

O NestJS fornece respostas de erro para as exceções HTTP lançadas pelos serviços, Guards e pipes. Um envelope de erro padronizado deverá ser consolidado na etapa de documentação/integração.

## Configuração local

### Pré-requisitos

- Node.js 24;
- npm;
- Docker Desktop com Docker Compose;
- Git.

### Instalar dependências

Na raiz do projeto:

```bash
npm ci
```

### Configurar variáveis de ambiente

Copie `.env.example` para `.env` e preencha os valores locais. Não versionar o arquivo `.env` e não compartilhar segredos reais.

Variáveis utilizadas:

| Variável              | Finalidade                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------- |
| `POSTGRES_USER`       | Usuário do PostgreSQL.                                                                   |
| `POSTGRES_PASSWORD`   | Senha do PostgreSQL.                                                                     |
| `POSTGRES_DB`         | Nome do banco.                                                                           |
| `POSTGRES_PORT`       | Porta local publicada pelo Docker (padrão `5432`).                                       |
| `PORT`                | Porta local da API (padrão `3000`).                                                      |
| `JWT_SECRET`          | Segredo usado para assinar/verificar JWT. Deve ser aleatório e forte.                    |
| `DATABASE_URL`        | Conexão usada pela aplicação executada fora do Docker, normalmente com host `localhost`. |
| `DATABASE_URL_DOCKER` | Conexão usada pelos containers, com host `db`.                                           |

Exemplo ilustrativo de formato (substitua usuário, senha e banco pelos valores do seu `.env`):

```env
POSTGRES_USER=resolve_ai
POSTGRES_PASSWORD=SUBSTITUA_POR_UMA_SENHA_FORTE
POSTGRES_DB=resolve_ai
POSTGRES_PORT=5432
PORT=3000
JWT_SECRET=SUBSTITUA_POR_UM_SEGREDO_ALEATORIO_FORTE
DATABASE_URL=postgresql://resolve_ai:SENHA@localhost:5432/resolve_ai?schema=public
DATABASE_URL_DOCKER=postgresql://resolve_ai:SENHA@db:5432/resolve_ai?schema=public
```

Não use literalmente `SENHA` no URL: substitua pela senha configurada e faça o escape de caracteres especiais quando necessário.

### Executar localmente

```bash
npm run start:dev
```

A API usa o prefixo global `/api/v1`; a URL local é `http://localhost:3000/api/v1`.

## Execução com Docker

O Docker Compose possui três serviços:

| Serviço   | Responsabilidade                                          |
| --------- | --------------------------------------------------------- |
| `db`      | PostgreSQL 18.                                            |
| `migrate` | Executa `prisma migrate deploy` e encerra quando termina. |
| `api`     | Executa a aplicação NestJS compilada.                     |

Iniciar ou reconstruir os serviços:

```bash
docker compose up -d --build
```

Conferir estado:

```bash
docker compose ps -a
```

Ver logs da API:

```bash
docker compose logs --tail=100 api
```

Ver logs do PostgreSQL:

```bash
docker compose logs --tail=100 db
```

O serviço `migrate` deve terminar com `Exited (0)` após aplicar as migrations; não precisa permanecer em execução. O banco deve ficar `healthy` e a API deve ficar `healthy`.

> Evite `docker compose down -v` em ambientes com dados que precisam ser preservados: a opção `-v` remove os volumes do Compose, incluindo o volume persistente do PostgreSQL.

## Prisma e banco de dados

O schema principal fica em `prisma/schema.prisma`. O Prisma Client é gerado em `src/generated/prisma`; os arquivos gerados não devem ser editados manualmente.

Comandos úteis:

```bash
# Formatar o schema
npx prisma format

# Validar o schema
npm run db:validate

# Gerar o Prisma Client
npm run db:generate

# Criar e aplicar migration em desenvolvimento
npm run db:migrate:dev -- --name nome_da_migration

# Aplicar migrations pendentes em ambiente de implantação
npm run db:migrate:deploy

# Conferir estado das migrations
npx prisma migrate status
```

As migrations versionadas ficam em `prisma/migrations/`. Em Docker, o serviço `migrate` aplica as migrations antes de iniciar a API.

## Testes

O projeto utiliza Vitest. Comandos disponíveis no `package.json`:

```bash
# Executar testes
npm test

# Executar em modo watch
npm run test:watch

# Executar com cobertura
npm run test:cov

# Executar testes E2E (quando configurados)
npm run test:e2e

# Compilar o projeto
npm run build
```

Os fluxos já exercitados manualmente durante o desenvolvimento incluem cadastro/login, consulta de `/auth/me`, criação de ocorrência, consultas administrativas e assunção de ocorrência. Os endpoints de cancelamento durante a triagem e atualização de atendimento foram adicionados mais recentemente; a validação manual completa de cenários positivos, autorização, transições e concorrência ainda precisa ser concluída. A cobertura automatizada também precisa ser ampliada.

## Próximas etapas

Os itens abaixo fazem parte do escopo planejado e não devem ser considerados endpoints concluídos até serem implementados e testados:

- implementar comentários do solicitante e avaliação de ocorrências finalizadas;
- implementar listagem administrativa geral e listagem de ocorrências finalizadas;
- implementar dashboard e estatísticas administrativas;
- definir e implementar a persistência do campo `observation` do atendimento;
- implementar paginação e completar os filtros das listagens conforme contrato atualizado;
- ampliar testes unitários, de integração e E2E para autorização, transições, concorrência e histórico;
- consolidar documentação OpenAPI/Swagger e contrato final com Web/Mobile;
- revisar armazenamento e transporte de imagens/anexos e o módulo de anexos.

## Regras importantes para integração

- O frontend não escolhe `createdById`, `authorId` ou `role` privilegiado.
- O backend identifica o usuário pela sessão autenticada.
- O cadastro público sempre cria `SOLICITANTE`.
- O solicitante só pode acessar suas próprias ocorrências.
- O gestor só pode executar operações administrativas permitidas pelo estado da ocorrência e pelas regras de atribuição.
- Ocorrência e evento histórico correspondente devem ser gravados na mesma transação quando a operação exigir auditoria.
- `version` deve ser incrementada em cada alteração efetiva para permitir controle otimista de concorrência.
- `finishedAt` é preenchido quando a ocorrência passa para `concluido` ou `cancelado`.
- Apenas o gestor atualmente responsável pode modificar o atendimento; durante a triagem, qualquer gestor pode cancelar uma ocorrência pendente sem responsável.
- Datas são retornadas em formato ISO 8601.
- Os IDs de ocorrência são numéricos; o código de exibição `OCC-{id}` é uma representação para interface, não outro identificador do banco.

---

**Projeto:** Resolve Aí — API Backend  
**Prefixo da API:** `/api/v1`  
**Banco de dados:** PostgreSQL 18  
**Arquitetura:** Monólito modular NestJS
