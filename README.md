# Resolve Aí — API

API REST do **Resolve Aí**, uma plataforma para registrar, acompanhar e gerenciar ocorrências de serviços, como manutenção, limpeza, segurança, infraestrutura, hidráulica e elétrica.

O projeto é responsável pelo backend da solução: autenticação, autorização, persistência, regras de negócio, histórico e disponibilização dos dados para as aplicações Web e Mobile.

> **Estado desta documentação:** descreve o que foi implementado ou observado no projeto até 21/12/2026. Recursos planejados ou ainda não validados estão identificados como pendentes. Os caminhos de API usam o prefixo global `/api/v1`.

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
3. Um **GESTOR** deverá analisar a solicitação, definir prioridade e assumir ou organizar o atendimento.
4. As alterações de atendimento serão registradas no histórico.
5. Após a conclusão ou o cancelamento, o solicitante poderá avaliar a ocorrência, conforme as regras do domínio.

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
- `createdAt`.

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

> A implementação do logout com revogação por `AuthSession` foi desenvolvida no projeto; execute/repita o teste de logout e reutilização do token após cada alteração no fluxo de autenticação.

## Endpoints implementados

Base URL local:

```text
http://localhost:3000/api/v1
```

Todas as rotas de ocorrências abaixo exigem autenticação Bearer.

| Método   | Endpoint                   | Acesso                                   | Finalidade                                                                         |
| -------- | -------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| `POST`   | `/users`                   | Público                                  | Cadastrar usuário como `SOLICITANTE` e iniciar sessão.                             |
| `POST`   | `/auth/sessions`           | Público                                  | Autenticar e emitir JWT.                                                           |
| `GET`    | `/auth/me`                 | Autenticado                              | Consultar o próprio perfil.                                                        |
| `DELETE` | `/auth/sessions/current`   | Autenticado                              | Revogar a sessão atual; implementação no código, teste de revogação a confirmar.   |
| `POST`   | `/occurrences`             | `SOLICITANTE`                            | Criar ocorrência e evento inicial de histórico; criação já exercitada manualmente. |
| `GET`    | `/occurrences`             | `SOLICITANTE`                            | Listar somente as próprias ocorrências; teste manual pendente.                     |
| `GET`    | `/occurrences/:id`         | Autorizado por propriedade/perfil/estado | Consultar detalhes de uma ocorrência; teste manual pendente.                       |
| `GET`    | `/occurrences/:id/history` | Mesma autorização dos detalhes           | Consultar o histórico em ordem cronológica; teste manual pendente.                 |

`GET /users` não faz parte da API pública atual. O perfil do usuário autenticado é obtido por `GET /auth/me`.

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

Nesta etapa, o evento `occurrence_created` já é gravado junto à ocorrência. Os demais eventos serão gravados à medida que os fluxos administrativos, comentários e avaliações forem implementados.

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
| `409`  | Conflict     | E-mail duplicado ou conflito de estado/regra de negócio.             |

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

Os fluxos já exercitados manualmente durante o desenvolvimento incluem cadastro/login, consulta de `/auth/me` e criação de ocorrência. A cobertura automatizada e a validação sistemática de todos os cenários de autorização ainda precisam ser ampliadas.

## Próximas etapas

Os itens abaixo fazem parte do escopo planejado e não devem ser considerados endpoints concluídos até serem implementados e testados:

- provisionamento controlado do primeiro `GESTOR`;
- fila administrativa de revisão de ocorrências;
- assumir ocorrência, definindo prioridade e responsável;
- atualizar atendimento, status e solução;
- cancelar ocorrência respeitando as transições permitidas;
- listar atendimentos atribuídos ao gestor;
- consultar ocorrências finalizadas;
- consultar gestores elegíveis para atribuição;
- comentários e avaliações;
- dashboard e estatísticas;
- ampliar testes unitários, integração e E2E;
- documentação OpenAPI/Swagger e contrato final com Web/Mobile;
- revisar armazenamento e transporte de imagens/anexos.

## Regras importantes para integração

- O frontend não escolhe `createdById`, `authorId` ou `role` privilegiado.
- O backend identifica o usuário pela sessão autenticada.
- O cadastro público sempre cria `SOLICITANTE`.
- O solicitante só pode acessar suas próprias ocorrências.
- O gestor só pode executar operações administrativas permitidas pelo estado da ocorrência e pelas regras de atribuição.
- Ocorrência e evento histórico correspondente devem ser gravados na mesma transação quando a operação exigir auditoria.
- Datas são retornadas em formato ISO 8601.
- Os IDs de ocorrência são numéricos; o código de exibição `OCC-{id}` é uma representação para interface, não outro identificador do banco.

---

**Projeto:** Resolve Aí — API Backend  
**Prefixo da API:** `/api/v1`  
**Banco de dados:** PostgreSQL 18  
**Arquitetura:** Monólito modular NestJS
