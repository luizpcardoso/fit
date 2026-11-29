# Grupos e feed social

## Fotos temporárias e publicação conjunta

Em Social → Meus grupos, “Publicar em grupos” permite selecionar destinos e enviar o mesmo texto/foto em uma operação. Todos os destinos devem permitir a publicação; as inserções são transacionais. Posts com imagem expiram após 48 horas da criação, incluindo texto e comentários. A API exclui o registro e o arquivo da imagem (quando nenhum outro post ainda o utiliza), com limpeza a cada minuto, na inicialização e ao consultar feed/mídia. Texto sem imagem não expira. Consulte `docs/mobile-performance.md` para armazenamento local, cache e migração das mídias antigas.

O avatar em Perfil pode ser alterado ou removido, não expira e é convertido para WebP de até 512 × 512 px. Cada grupo também pode ter uma imagem quadrada e uma capa 8:3; proprietário e administração editam esses arquivos, mas somente membros autenticados conseguem baixá-los. Os arquivos são regravados como WebP sem metadados e o anterior é removido apó uma troca bem-sucedida.

Fotos do feed usam até 1920 px e preservam a proporção apó a correção de orientação. O servidor grava largura e altura da versão WebP; o editor e o post usam a mesma moldura proporcional com ajuste `contain`, inclusive na publicação para vários grupos. Assim a imagem completa aparece antes e depois da publicação, sem recorte inesperado. O username é único no banco; conflitos concorrentes retornam mensagem de identificador já utilizado.

## Escopo entregue

O módulo implementa grupos privados por convite, feed único privado com identificação do grupo em cada publicação, publicações manuais com texto e uma foto, eventos de atividade, cinco reações, comentários, notificações internas e moderação. Discussões em formato de fórum permanecem fora deste escopo; por enquanto, a conversa acontece nos comentários das publicações.

## Regra central de consentimento

O administrador define quais tipos de conteúdo o grupo aceita. Cada usuário define, separadamente em cada grupo, quais atividades pessoais deseja compartilhar automaticamente. A permissão do grupo nunca ativa uma preferência do usuário nem substitui seu consentimento.

- Preferências começam desativadas (`opt-in`).
- Uma atividade só é publicada automaticamente quando o grupo permite o evento **e** o usuário o habilitou naquele grupo.
- Quando o compartilhamento automático está desativado, o modal exibido após concluir a atividade oferece postar nos grupos permitidos (todos marcados por padrão) ou escolher quais.
- Um mesmo evento possui uma identidade de origem e não gera publicações duplicadas no mesmo grupo.
- Cancelar ou excluir a atividade original não apaga silenciosamente a interação social já ocorrida, mas impede recriar outra publicação para a mesma origem.

## Papéis e permissões

| Ação | Dono | Administrador | Moderador | Membro |
| --- | --- | --- | --- | --- |
| Editar grupo e tipos de evento | Sim | Sim | Não | Não |
| Desativar grupo | Sim | Não | Não | Não |
| Convidar e remover membros | Sim | Sim | Não | Não |
| Alterar papéis administrativos | Sim | Não | Não | Não |
| Transferir propriedade | Sim | Não | Não | Não |
| Consultar e resolver denúncias | Sim | Sim | Sim | Não |
| Publicar | Conforme configuração do grupo | Conforme configuração do grupo | Conforme configuração do grupo | Conforme configuração do grupo |
| Comentar e reagir | Sim | Sim | Sim | Sim |

O dono não pode sair sem antes transferir a propriedade. A API valida todas as permissões; esconder ações na interface não é usado como mecanismo de segurança.

## Eventos do feed

Os eventos configuráveis são:

- treino concluído;
- cardio concluído;
- meta semanal atingida;
- sequência de semanas mantida;
- entrada de membro no grupo.

Eventos automáticos exibem uma mensagem social curta e não expõem detalhes sensíveis do treino ou cardio. A publicação pontual também respeita os tipos aceitos pelo grupo.

## Privacidade e isolamento

- Apenas membros ativos acessam dados e mídia do grupo.
- O feed mostra somente conteúdo criado depois da entrada mais recente do membro. Sair, ser removido e voltar não restaura o histórico anterior.
- A foto é entregue por endpoint autenticado; não existe URL pública do arquivo.
- Fotos JPEG, PNG e WebP são validadas, reorientadas, redimensionadas para no máximo 1920 px, convertidas para WebP e regravadas sem metadados do arquivo original.
- Bloquear alguém oculta suas publicações para quem bloqueou.
- Conteúdo removido permanece como registro interno mínimo quando necessário para moderação e idempotência, mas deixa de aparecer no feed.

## Feed e interações

O feed é paginado em lotes de 30 publicações. Cada post pode conter texto, uma foto ou ambos. Há cinco reações: curtir, coração, força, fogo e aplausos. Comentários podem ser desabilitados para o grupo ou para uma publicação específica.

As notificações detalhadas são geradas para convite, comentário e reação em publicação (ver “Quem reagiu e aviso de reação”). As demais atividades sociais alimentam o contador de atualizações não vistas por grupo e o resumo da Home.

## Moderação

Membros podem denunciar publicações ou comentários visíveis por assédio, conteúdo ofensivo, spam, conteúdo sexual, privacidade, perigo ou outro motivo. Moderadores, administradores e o dono consultam a fila e podem dispensar a denúncia ou remover o conteúdo. Convites e operações de escrita social possuem limites de requisição.

## Principais endpoints

- `GET/POST /groups`: listar e criar grupos.
- `GET/PATCH /groups/:groupId`: detalhes e configuração do grupo.
- `GET /groups/invites` e `PATCH /groups/invites/:inviteId`: convites recebidos.
- `POST /groups/:groupId/invites`: convidar por nome de usuário.
- `GET/PATCH/DELETE /groups/:groupId/members`: membros e papéis.
- `GET/POST /groups/:groupId/posts`: feed e publicação.
- `PUT /groups/:groupId/posts/:postId/reaction`: criar, trocar ou retirar reação.
- `GET /groups/:groupId/posts/:postId/reactions`: quem reagiu à publicação.
- `GET /groups/:groupId/week?date=AAAA-MM-DD`: resumo e placar da semana do grupo.
- `GET/POST/DELETE /groups/:groupId/invite-link`: situação, criação e desativação do código do grupo.
- `GET/POST /groups/join/:code`: prévia do grupo e pedido de entrada por código.
- `GET /groups/:groupId/join-requests` e `PATCH /groups/:groupId/join-requests/:requestId`: pedidos pendentes e decisão.
- `PUT /groups/:groupId/participation`: adesão individual ao placar.
- `GET/POST /groups/:groupId/posts/:postId/comments`: comentários.
- `GET/PATCH /groups/notifications`: notificações internas.
- `POST/GET/PATCH /groups/:groupId/reports`: denúncias e resolução.
- `PUT /groups/:groupId/events`: tipos aceitos pelo grupo.
- `PUT /groups/:groupId/preferences`: consentimento individual por grupo.
- `POST /groups/share-activity`: compartilhamento pontual de uma atividade.

Os corpos e respostas são validados pelos schemas compartilhados de `packages/contracts` e consumidos pelo cliente tipado de `packages/api-client`.

## Persistência e testes

As migrations `016-create-groups-and-social-feed` e `017-preserve-group-timestamp-precision` criam o domínio e preservam precisão de microssegundos na fronteira temporal de acesso. O teste integrado `groups.integration.test.ts` cobre isolamento, entrada sem histórico retroativo, convite, papéis, consentimento, interações, denúncia e revogação de acesso.

## Compartilhamento após conclusão de treino

Ao salvar um cardio, o app abre “Postar nos seus grupos?”; ao finalizar um treino, o resumo mostra primeiro o resultado e o botão “Postar nos grupos” abre o mesmo modal (assim que existir a sessão de histórico). Em ambos, o modal vem com **todos os grupos elegíveis já marcados** (grupos cujo administrador aceita aquele tipo). A ação principal é “Postar em todos os grupos (N)” (ou “Postar em <grupo>” com um só); “Escolher grupos” abre a lista para desmarcar e “Não postar” fecha. Nada é publicado sem esse toque: a pré-seleção só muda o padrão, não o consentimento. O botão “Postar nos grupos” do resultado reabre o modal. O app envia `shareAutomatically=false` ao concluir um treino. Consumidores antigos que omitem esse campo continuam usando preferências previamente autorizadas.

O conteúdo do modal é desmontado antes de limpar a atividade, evitando acesso a `activity.eventType` quando null. Uma falha social não transforma um treino já persistido em resposta de erro de conclusão. O compartilhamento manual valida propriedade da sessão e participação/permissão em todos os grupos dentro de uma transação; o índice único de origem/grupo existente impede publicações duplicadas por repetição e concorrência. Não há publicação parcial se um dos grupos selecionados não for autorizado.

## Leitura do feed no aplicativo

Ao abrir um grupo, as publicações começam logo abaixo de um cabeçalho compacto e fixo com nome, número de membros, retorno, Home e Configurações do feed. As configurações reutilizam a tela existente de preferências individuais, permissões de publicação/comentários, eventos aceitos, membros e convites, respeitando os papéis existentes. Apresentação, convite e formulário de escrita deixam de ocupar o início do feed.

Uma barra inferior oferece publicar texto ou foto. Ela se oculta ao descer e reaparece ao subir, com um limiar de movimento para evitar oscilações por pequenos gestos. Ao subir após afastar-se do início, aparece o atalho Ir para o topo; ele desaparece no início ou quando a leitura volta a descer. A barra respeita a área segura inferior e a lista reserva espaço para não cobrir a última publicação. Rolagem elástica não é interpretada como mudança de direção.

A escrita abre um editor separado, com estado de envio e erro recuperável. Fechar preserva o rascunho em memória enquanto a tela estiver montada; nenhuma cópia é persistida no dispositivo. Sucesso fecha o editor e leva ao começo do feed. Texto, fotos, comentários, reações, paginação e moderação continuam usando os contratos e endpoints reais existentes; não há mudança de visibilidade ou permissões. Membros sem permissão de publicação recebem uma mensagem em vez das ações de escrita.

## Confirmações, denúncias e papéis no aplicativo

- Ações destrutivas ou sociais pedem confirmação com rótulo verbo + objeto (ex.: "Remover publicação", "Excluir comentário", "Remover membro", "Transferir propriedade", "Sair do grupo", "Arquivar denúncia", "Remover conteúdo", "Recusar convite") pelo diálogo próprio do app (`showDialog`/`confirmAction`), que também funciona na web. Falhas viram aviso específico por tipo (sem conexão, sem permissão, já resolvido/não encontrado, limite de requisições) e nunca expõem detalhes internos.
- Ocultar um usuário pede confirmação, explica que a pessoa não é avisada e oferece "Desfazer" logo após a ação. A lista em Configurações do Social → Pessoas ocultadas permite desfazer posteriormente.
- Denunciar publicação ou comentário abre a folha "Denunciar" com os motivos aceitos pelo contrato (`groupReportReasonSchema`): assédio ou intimidação, conteúdo ofensivo, spam ou propaganda, conteúdo sexual, exposição de privacidade, conteúdo perigoso e outro motivo. O detalhe é opcional e limitado a 500 caracteres. A fila de moderação mostra o motivo traduzido e a data.
- Papéis aparecem como Proprietário, Administração, Moderação e Membro. A troca de função usa um seletor explícito com a descrição de cada papel e a função atual marcada; promover a Administração pede confirmação.
- Convite por @usuário explica o mínimo de 3 caracteres e diferencia usuário não encontrado (404), já membro/convite pendente (409), falta de permissão (403) e falta de conexão.
- Em Social → Meus grupos, convites recebidos têm "Aceitar" e "Recusar" (com confirmação), ambos com indicador de envio e bloqueio de toque duplo; grupos inativos exibem o selo "Inativo"; erros ao criar grupo aparecem dentro do modal. O aviso de nome curto só aparece depois de digitar. Ao criar, o app pergunta se a pessoa quer convidar agora: “Convidar pessoas” abre Gerenciar grupo já no campo de convite (`section=invite`), com o código logo acima; “Agora não” abre o grupo.
- Datas de publicações, comentários, notificações e denúncias usam `utils/dates` ("Hoje", "Ontem" ou dia abreviado + hora).

## Pessoas ocultadas

"Ocultar este usuário" grava em `user_blocks` e esconde publicações e comentários dessa pessoa nos feeds de quem ocultou; ela não é avisada. Em Configurações → Privacidade → Pessoas ocultadas (`app/blocked-users.tsx`), a pessoa revisa a lista e pode mostrar alguém novamente, com confirmação. `GET /users/blocked` é autenticado e devolve apenas as pessoas ocultadas pelo próprio usuário (identidade, nome público e avatar, nunca dados privados); `PUT /users/:userId/block` com `{ "blocked": false }` desfaz. A notificação de troca de função usa rótulos legíveis (Proprietário, Administração, Moderação, Membro), nunca o valor interno do papel.

## Social — feed único

A aba **Social**, ícone `account-group`/`account-group-outline`, abre diretamente o feed cronológico dos grupos ativos do usuário. A rota `/groups` é mantida para compatibilidade. Cada card destaca o nome do grupo em uma faixa clicável, que abre seu feed filtrado. O grupo de origem continua sendo o destino das fotos, reações, comentários, denúncias e moderação; agregar a leitura não torna o conteúdo público nem altera consentimentos.

Cabeçalho com Notificações e Configurações do Social, navegação para Meus grupos e editor de publicação no início da lista. `social-groups.tsx` preserva criação, convites e gestão existentes; `social-settings.tsx` reúne pessoas ocultadas e acesso às preferências de cada grupo, sem um consentimento global. Publicar abre `group-post.tsx`, com escolha explícita de destinos; envio conjunto mantém uma publicação por grupo. Fotos continuam temporárias por 48 horas.

`GET /social/feed?before=…` é autenticado, valida `socialFeedQuerySchema` e retorna `SocialFeedPage`: `items` com `SocialPost` (post existente + `group: {id,name,role,active}`) e `nextCursor`. Consulta única no servidor, 30 posts/página, ordenada por timestamp com microssegundos + ID como desempate; não busca todos os grupos no cliente. Reutiliza isolamento por associação ativa, entrada mais recente, bloqueios, exclusão e expiração de mídia. Sem migration nova.

`social-feed-screen.tsx` compartilha a implementação dos feeds agregado/filtrado e suas interações. Reagir atualiza o card sem voltar ao topo ou descartar páginas. Ao voltar para o feed (de um grupo, do editor ou dos comentários), só a página mais recente é atualizada e mesclada: as páginas antigas já carregadas e a posição de leitura são mantidas. Puxar para atualizar e ocultar/mostrar uma pessoa recarregam a lista inteira. A leitura no Social marca somente grupos com posts visíveis por pelo menos 800 ms (60% do card); `POST /groups/:id/seen` aceita `postId` opcional e avança o marco de leitura até esse post autorizado, sem retroceder nem marcar publicações mais novas. Consumidores antigos sem corpo mantêm o comportamento existente.

Validação: `npm run typecheck`, lint mobile, suíte padrão; `RUN_DB_TESTS=1 node --import tsx --test apps/api/test/social-feed.integration.test.ts` cria/remove banco temporário e verifica paginação com empates, entrada, terceiros, bloqueio e revogação. E2E `social-feed.spec.ts` exige `FIT_SOCIAL_ISOLATED=1` e API em banco efêmero (`FIT_E2E_API_URL`); verifica origem, reações, comentários, gestão, publicação e larguras 320/390. Não executar contra banco compartilhado. Desenvolvimento via Expo, sem APK/OTA ou implantação no servidor.

## Estabilidade dos cards do feed

O resumo de curtidas/comentários reserva a mesma altura mesmo antes da primeira interação. Contagens zeradas não exibem emojis de reação. Fotos usam o mesmo enquadramento nos estados de carregamento, erro e sucesso; o rodapé da lista também reserva espaço durante a paginação. A altura do conteúdo pode variar entre publicações, mas adicionar uma curtida/comentário não desloca as seguintes. O teste `social-feed.spec.ts` compara a altura antes/depois dessas interações. `layout-stability.spec.ts`, com API real e banco isolado, compara também erro, nova tentativa e carregamento da foto em 320 px nos dois temas.

## Respostas e reações em comentários

Comentários principais oferecem “Responder”; as respostas aparecem agrupadas abaixo deles, com apenas um nível. O editor identifica o comentário de destino e permite cancelar a resposta. Respostas não oferecem outra ação de responder. A API rejeita pais inexistentes, removidos, de outro post e comentários que já são respostas. A exclusão do comentário principal preserva o marcador “Comentário removido” e as respostas existentes.

`POST /groups/:groupId/posts/:postId/comments` aceita `parentCommentId` opcional. Cada comentário retorna `parentCommentId` (nulo nos principais) e `reactionCounts`. `PUT /groups/:groupId/comments/:commentId/reaction` aceita as mesmas cinco reações dos posts ou `null` para retirar; há uma reação por pessoa, substituída ao escolher outra. Comentários e respostas removidos não aceitam reações. As operações exigem associação ativa e acesso ao post pela data de entrada. Comentários desativados impedem também novas respostas.

A migration `051-comment-replies-and-reactions` adiciona o vínculo e a tabela de reações. Aplicar as migrations antes de disponibilizar a API atualizada. O teste `comment-threads.integration.test.ts` cria e remove seu próprio banco com `test` no nome e cobre profundidade, isolamento, validação, reações e conteúdo removido. O E2E `social-feed.spec.ts` inclui a resposta e a reação no aplicativo.

## Fotos dos autores no feed

Posts, comentários e respostas exibem a foto de perfil já retornada em `author.avatarUrl`. Quando a pessoa não tem foto ou a miniatura falha, aparece a inicial do nome. Avatares com foto abrem uma visualização ampliada ao toque, com imagem inteira sem recorte, carregamento, erro com nova tentativa e botão Fechar; Voltar do Android fecha somente a foto. O modal de comentários permanece aberto ao sair da imagem. Cada avatar possui área de toque mínima de 44 × 44, inclusive nas respostas.

O componente `social-avatar.tsx` reutiliza a URL existente e não consulta dados adicionais do perfil. A alteração não cria endpoints, não muda a visibilidade dos avatares nem requer migration. Eventos com foto de autor também permitem ampliar; eventos sem foto preservam o ícone da atividade. O E2E `social-feed.spec.ts`, com API/banco isolados e uploads reais, cobre fotos nos posts/comentários/respostas, abertura e fechamento, larguras de 320/390 px e continuidade da conversa.

## Acesso pelo contador de comentários

O contador “1 comentário”/“N comentários” é um botão com área mínima de toque de 44 × 44 e abre a conversa da publicação, incluindo suas respostas. A faixa de contagens reserva 44 px mesmo sem interações para manter estável a altura dos cards. Quando novos comentários estão desativados, o contador ainda permite ler a conversa existente, com aviso no lugar do editor. As permissões de acesso continuam validadas pela API. O E2E social cobre os contadores singular/plural e leitura de uma conversa com comentários desativados.

## Reação em um toque e foto ampliável

Cada publicação e cada comentário têm um botão principal de reação (`components/reaction-control.tsx`): um toque dá “Curtir” ou retira a reação atual; tocar e segurar, ou o botão “Mais reações”, abre as cinco opções no lugar do botão, sem mudar a altura do card. Continua valendo uma reação por pessoa. Nos comentários, as reações que já têm contagem aparecem ao lado com o número.

A reação aparece na hora, com vibração curta no Android e uma animação breve (respeitando “reduzir movimento”). O envio segue em segundo plano, um por vez por publicação, e sempre termina na última escolha; se falhar, o card volta ao estado confirmado e um aviso é exibido. Reagir a um comentário não recarrega mais a conversa nem bloqueia os demais botões.

Tocar na foto de uma publicação abre a imagem inteira em tela cheia, com Fechar e Voltar do Android; não há zoom por pinça. Nenhum endpoint, contrato ou permissão mudou.

## Quem reagiu e aviso de reação

O total de reações do card é um botão que abre a folha “Reações” (`components/post-reactions-sheet.tsx`), com foto, nome e reação de cada pessoa. `GET /groups/:groupId/posts/:postId/reactions` devolve `GroupPostReaction[]` (`user` com a mesma identidade pública já exibida nos autores, `reaction`, `reactedAt`), até 200 itens, do mais recente ao mais antigo. Vale o mesmo acesso da leitura de comentários: membro ativo, publicação posterior à entrada e não removida; caso contrário, 404. Pessoas que o leitor ocultou não aparecem na lista dele, então a lista pode ter menos itens que o total do card.

O autor recebe a notificação interna `reaction` (“Nova reação”) quando outra pessoa reage pela primeira vez à publicação. Trocar o emoji, retirar a reação e reagir à própria publicação não avisam. Existe no máximo um aviso não lido por publicação: novas reações atualizam o texto (“Ana e mais 2 pessoas reagiram à sua publicação.”) e a data do mesmo aviso. Depois de lido, outro aviso só é criado uma hora mais tarde, para que tirar e recolocar a reação não vire insistência. Não há aviso se o autor ocultou quem reagiu ou não é mais membro ativo. Reações em comentários não geram aviso. Não há notificação push nesta entrega; o aviso aparece em Notificações e no contador existente.

A migration `052-reaction-notification-type` acrescenta `reaction` ao enum de `group_notifications.type`; aplique antes de subir a API. Versões anteriores do app listam o aviso com ícone genérico. Teste: `RUN_DB_TESTS=1 node --import tsx --test apps/api/test/post-reactions.integration.test.ts` cria e remove um banco `fit_reactions_test_*` e cobre 401, não membro, parâmetro inválido, entrada posterior, publicação removida, campos públicos, pessoas ocultadas, agrupamento e a regra de uma hora. O E2E `social-feed.spec.ts` abre a folha pelo total do card.

## Feed mais leve (novembro de 2026)

- O nome visível da área é **Comunidade** em todas as telas (antes alternava com “Social”); rotas e nomes de arquivo continuam `groups`/`social-*`.
- Cabeçalho do feed geral em uma linha: voltar, título e os atalhos Meus grupos, Notificações e Configurações. Saíram o subtítulo, a falsa aba “Seu feed” e a legenda “Publicações dos seus grupos”.
- Cada card mostra o grupo na linha do autor (“grupo · há 5 min”), tocável para abrir o feed do grupo, no lugar da faixa colorida no topo do card.
- Horários recentes aparecem como tempo decorrido (“agora”, “há 12 min”, “há 3 h”, até seis horas); depois, dia e hora como antes.
- A primeira carga usa esqueletos de card. As ações da publicação e a lista de reações usam a folha inferior compartilhada (`components/bottom-sheet.tsx`).
- Nova publicação (`group-post.tsx`): com um único grupo possível ele já vem marcado; `?groupId=` pré-seleciona um destino; o aviso de 48 horas só aparece quando há foto. O editor em folha dentro do grupo foi mantido, com o rascunho em memória descrito acima; os dois editores continuam existindo.

## Contagem de novidades por grupo

`unseenCount` (lista de grupos) e os totais de comentários e reações do painel deixam de incluir o que a própria pessoa fez: publicações, comentários e reações dela, inclusive a publicação automática de entrada no grupo, não contam como novidade para ela. Antes, reagir a uma publicação aumentava o próprio contador de “não lidas”. A regra de leitura (`last_seen_at`) e `postsUnseen` não mudaram.

## Semana do grupo e placar por adesão

No cabeçalho do feed do grupo, “Semana” abre a folha “Semana do grupo” (`components/group-week-sheet.tsx`), sem ocupar espaço acima das publicações. Ela mostra a semana de segunda a domingo que contém a data local enviada pelo app.

- **Atividades compartilhadas / pessoas ativas:** contam apenas publicações de conquista de treino e cardio já feitas no grupo na semana, com o mesmo acesso do feed (posteriores à entrada, não removidas, sem autores ocultados pelo leitor). O corte da semana usa a data de criação da publicação em UTC, então uma atividade perto da meia-noite de domingo pode cair na semana vizinha.
- **Placar:** decisão do produto — adesão individual, por grupo, desligada por padrão (`group_share_preferences.show_in_ranking`, migration `053-group-ranking-opt-in`). Só quem ligou “Participar do placar” aparece, com a contagem de treinos concluídos na semana (`workout_sessions` com status `completed`). Nada mais é exposto: nem ficha, nem cargas, nem horários, nem cardio. Quem não aderiu nunca é listado, mesmo tendo treinado; qualquer membro ativo vê o placar; pessoas ocultadas pelo leitor não aparecem para ele. Sair do placar retira a pessoa na hora.
- `PUT /groups/:groupId/participation` aceita só `{ showInRanking }` (corpo estrito), deriva a pessoa da sessão e não altera as preferências de compartilhamento automático da mesma linha. `GET /groups/:groupId/week` exige membro ativo (404 caso contrário) e data `AAAA-MM-DD` (400 caso contrário).

Teste: `RUN_DB_TESTS=1 node --import tsx --test apps/api/test/group-week.integration.test.ts` (banco temporário `fit_group_week_test_*`): 401, não membro, data inválida, corpo inválido ou com campos extras, placar vazio sem adesão, contagem por semana e status, pessoas ocultadas, saída do placar e atividades compartilhadas. O E2E `social-feed.spec.ts` abre a folha e adere ao placar.

## Entrada por código, com aprovação

Decisão do produto: além do convite por @usuário, a administração (proprietário e administradores) pode gerar **um código por grupo**, válido por 7 dias; quem usa o código **pede** para entrar e só entra quando a administração aprova. Ninguém entra direto.

- Código de 10 caracteres sem letras e números ambíguos. O servidor guarda apenas o SHA-256 (`group_invite_links.code_hash`); o código só é devolvido na criação e a tela avisa que não será exibido de novo. Gerar outro desativa o anterior; “Desativar código” encerra sem substituir. Pedidos já enviados continuam aguardando.
- Com o código, a pessoa autenticada vê somente nome do grupo e número de membros (`GET /groups/join/:code`) — nunca imagem, descrição, membros ou publicações — e sua situação (`available`, `pending`, `member`). Código inválido, vencido, desativado ou de grupo inativo responde 404.
- `POST /groups/join/:code` cria o pedido (409 se já é membro ou já pediu; no máximo 50 pedidos pendentes por grupo; 10 tentativas por minuto) e avisa a administração (`join_request`, “Pedido para entrar”). Pedir não concede acesso algum.
- A administração lista e decide em Gerenciar grupo → “Convite por código” (`components/group-join-admin.tsx`). Aprovar ativa a pessoa como membro pela mesma rotina do convite aceito (data de entrada nova, todas as escolhas de compartilhamento desligadas, publicação de entrada conforme o grupo); recusar não dá acesso. Em ambos, quem pediu é avisado. Moderadores e membros recebem 403; quem não é do grupo, 404.
- No app: Comunidade → Meus grupos → “Entrar com código” (`app/group-join.tsx`), que também abre por `fit://group-join?code=…`. O compartilhamento envia o código e esse link; não existe página web de convite, então em conversas que não abrem o esquema do app a pessoa digita o código.

## Números na conquista, por escolha

Decisão do produto: a publicação de conquista de treino ou cardio pode mostrar **duração, exercícios e séries** quando as duas condições valem: a administração ligou “Permitir números nas conquistas” (`groups.allow_activity_stats`, desligado por padrão) **e** a própria pessoa ligou “Mostrar números do treino” naquele grupo (`group_share_preferences.share_activity_stats`, desligado por padrão). Cargas, nomes de exercícios e ficha nunca entram.

- Os números são um retrato gravado na publicação (`group_posts.activity_stats`) no momento em que ela é criada, automática ou manualmente; desligar depois não reescreve publicações antigas nem as apaga. Treino sem execução guiada mostra só a quantidade de exercícios; cardio mostra só a duração.
- `PUT /groups/:groupId/participation` aceita `showInRanking` e/ou `shareActivityStats` e altera apenas o que foi enviado. `PATCH /groups/:groupId` aceita `allowActivityStats` (administração). `GET /groups/:groupId` devolve `allowActivityStats` e `participation`. Voltar a entrar num grupo zera as duas escolhas.
- O card mostra os números em selos abaixo do texto.

A migration `054-activity-stats-and-join-links` cria as colunas e tabelas acima e acrescenta `join_request` ao enum de notificações; aplique antes de subir a API. Teste: `RUN_DB_TESTS=1 node --import tsx --test apps/api/test/group-join.integration.test.ts` (banco temporário `fit_group_join_test_*`) cobre papéis, 401/403/404/400, hash do código, prévia mínima, pedido sem acesso, aprovação, recusa, substituição, desativação, vencimento e as duas permissões dos números. E2E: `group-join.spec.ts` (`FIT_SOCIAL_ISOLATED=1`).
