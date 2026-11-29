# Autenticação

## Fluxo do aplicativo

Ao abrir o app, o cliente tenta restaurar a sessão pelo armazenamento seguro do sistema. Uma sessão válida abre a tela inicial; sem sessão, o app exibe o login e permite acessar o cadastro.

O cadastro solicita nome, sobrenome, telefone, e-mail e senha. E-mails são normalizados para minúsculas e são únicos. Nome, sobrenome, telefone e e-mail são privados e retornados apenas ao próprio usuário autenticado.

## Primeiro acesso

Logo depois de criar a conta pela tela de cadastro, o Início abre `/welcome` uma única vez (estado `welcomePending` do `AuthProvider`, só em memória: recarregar ou entrar em outra sessão não reabre). São três passos, todos opcionais e com “Agora não” e “Pular tudo”:

1. **Objetivo** (`primaryGoal`), salvo no perfil.
2. **Dados para estimar o gasto**: nascimento, altura, base para estimativas e peso atual. Só campos preenchidos são enviados a `PATCH /auth/me` (deixar em branco nunca apaga o perfil); o peso vira um registro de hoje em Corpo e medidas, criado uma só vez mesmo se a pessoa voltar e avançar de novo.
3. **Meta semanal**: 1 a 7 treinos, salva como meta flexível (`PUT /workout-goal`); dias planejados continuam no Início.

Enquanto faltar algum dado da estimativa, o lembrete é um só: “Completar dados” no Balanço do Início e no aviso da Nutrição abrem o mesmo passo 2 isolado (`/welcome?only=estimate`), sem o campo de peso quando já existe peso registrado. Edição completa continua em Editar perfil e Corpo e medidas.

## Sessão e segurança

- Senhas têm entre 8 e 72 caracteres e são armazenadas somente como hash bcrypt.
- Access tokens JWT expiram em 15 minutos.
- Refresh tokens aleatórios expiram em 30 dias, são armazenados como hash e rotacionados em cada uso.
- O app armazena tokens no SecureStore no Android/iOS e nunca armazena a senha.
- Login, cadastro e renovação possuem rate limiting por IP, mesmo quando a requisição traz um Bearer válido. O login usa uma mensagem genérica e executa a comparação bcrypt também para e-mails inexistentes, para não confirmar a existência de contas pela resposta nem pelo tempo.
- O @usuário padrão vem do primeiro nome (sem acentos) mais 8 caracteres aleatórios, nunca do e-mail; contas antigas mantêm o @ atual. A busca por @usuário trata `_` e `%` literalmente.
- Logout revoga o refresh token e remove os tokens locais.
- Ao abrir o app, somente 401 (sessão recusada mesmo após refresh) encerra a sessão. Falta de conexão, limite de requisições (429) e erros do servidor mantêm a conta salva junto dos tokens.
- Sessão expirada não é logout: as refeições e o treino ainda não enviados ficam no aparelho (`utils/local-data-retention.ts` guarda só o id da conta) e o login mostra “Sua sessão expirou…”. Ao entrar com a mesma conta, a fila sincroniza; ao entrar com outra conta, os dados retidos da anterior são apagados. Logout explícito continua pedindo confirmação e apagando os dados locais.
- Não há verificação de e-mail nem recuperação de senha nesta primeira versão.

## Endpoints

| Método | Rota | Autenticação | Finalidade |
|---|---|---|---|
| `POST` | `/auth/register` | Pública | Cria conta e inicia sessão |
| `POST` | `/auth/login` | Pública | Autentica com e-mail e senha |
| `POST` | `/auth/refresh` | Refresh token | Rotaciona e renova a sessão |
| `GET` | `/auth/me` | Bearer token | Retorna o perfil privado da sessão |
| `POST` | `/auth/logout` | Refresh token | Revoga a sessão atual |

A documentação OpenAPI interativa fica em `http://localhost:3333/docs` com a API em execução.

## Execução local no celular

1. Copie `apps/api/.env.example` para `apps/api/.env`, configure o MySQL e defina um segredo JWT forte.
2. Configure `apps/mobile/.env.local` com `EXPO_PUBLIC_API_URL=http://IP_DO_COMPUTADOR:3333`.
3. Execute `npm run api` e, em outro terminal, `npm run mobile -- --lan`.
4. Abra o projeto no Expo Go usando o QR code.

MySQL é acessado pelo Sequelize. As migrations em `apps/api/src/migrations` são executadas automaticamente antes de a API aceitar conexões e também podem ser aplicadas com `npm run db:migrate --workspace=@fit/api`. Em nuvem, ative `DB_SSL=true` quando exigido pelo provedor.

## Dados do perfil usados em estimativas

O perfil separa **gênero** (identidade, opcional: mulher, homem, não binário ou prefiro não informar) de **base para estimativas** (`estimationSex`: feminino ou masculino, opcional). As fórmulas de gasto calórico usam valores de referência por sexo; por isso a estimativa automática depende somente de `estimationSex`, data de nascimento, altura e peso, nunca do gênero. Quem não informa a base continua podendo registrar o gasto manualmente.

A migration 035 cria `users.estimation_sex` e copia o valor de `gender` apenas quando ele era `female` ou `male`. `PATCH /auth/me` aceita `estimationSex` (`female`, `male` ou `null`) e `GET /auth/me` o devolve. Em `DailyEnergyEstimate.missing`, a ausência aparece como `estimationSex`. O dado é privado: não aparece em grupos nem para profissionais sem consentimento.
