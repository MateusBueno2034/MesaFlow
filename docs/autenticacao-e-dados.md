# MesaFlow — acesso, dados e o que ainda não é seguro

O MesaFlow suporta dois modos separados: com as variáveis Supabase configuradas, a identidade, o isolamento e os dados da empresa vêm do Supabase Auth/PostgreSQL; sem elas, a demonstração local continua disponível.

## O que ainda NÃO é seguro

| Ponto | Situação atual | Risco |
| --- | --- | --- |
| Identidade local | Disponível apenas quando o Supabase não está configurado, para preservar a demonstração offline. | Não deve ser usada como autenticação de produção. |
| Identidade remota | Supabase Auth com e-mail/senha, restauração de sessão e recuperação de senha. | A confirmação de e-mail e as URLs de redirecionamento devem ser configuradas no projeto Supabase. |
| Vínculos e permissões remotos | `company_members` e `member_units`, filtrados por RLS no banco. | A interface não é a fronteira de segurança; chamadas diretas continuam sujeitas às políticas. |
| Armazenamento demo | `localStorage`, separado dos dados autenticados. | Limpar o navegador remove apenas a cópia local da demonstração. |
| Equipe | Proprietários podem criar, consultar e cancelar convites com token único; a aceitação valida a conta autenticada e o e-mail convidado. | O link é apresentado para entrega manual até SMTP ou uma função de e-mail ser configurada. |

A tela de acesso e a área **Configurações → Dados e acesso** exibem esse aviso ao usuário.

## Como o acesso está estruturado

- Em modo remoto, `supabaseAuth.ts` restaura a sessão e `remoteWorkspace.ts` monta o perfil a partir do usuário autenticado e dos vínculos retornados pelo banco.
- As empresas exibidas na tela de acesso vêm de `getAccessibleCompanies(data, userId)`, ou seja, **somente dos vínculos** da pessoa atual. Não há lista livre de restaurantes.
- Sem vínculo, a tela oferece **Cadastrar minha empresa** (configuração inicial: empresa → unidade → produtos opcionais → acesso).
- `createSession` só abre sessão se houver vínculo com a empresa e acesso à unidade; `validateSession` descarta sessões inválidas ao recarregar.

### Integração atual e próximos passos

1. Supabase Auth já fornece login, cadastro, recuperação, logout e restauração de sessão.
2. O onboarding remoto usa `create_initial_workspace`, que deriva o usuário de `auth.uid()` e cria empresa, unidade, owner, acesso à unidade, configurações e produtos numa transação.
3. Produtos e pedidos autenticados usam as tabelas/RPCs existentes e são recarregados após cada operação bem-sucedida.
4. A administração de membros e os convites usam RPCs protegidas; tokens de convite são armazenados somente como hash e expiram em 72 horas.

## E-mail e confirmação

No ambiente local, `supabase/config.toml` exige confirmação de e-mail e usa o modelo em
`supabase/templates/confirmation.html`. Os e-mails ficam disponíveis no Mailpit local.
Para um projeto remoto, copie o assunto e o HTML para o modelo de confirmação no painel
Supabase, configure a URL pública do site e uma URL de redirecionamento permitida, e
configure SMTP e um remetente próprio no painel. O MesaFlow não define domínio, remetente
ou credenciais SMTP.

## Conjuntos de dados separados

| Chave no `localStorage` | Conteúdo |
| --- | --- |
| `mesaflow:v2:workspace` | Dados reais do usuário. Começa **vazio**: nenhum pedido, produto ou faturamento fictício. |
| `mesaflow:v2:demo` | Empresa fictícia **Casa Aurora**. Só é criada quando o usuário clica em **Abrir demonstração**. |
| `mesaflow:v2:session` | Sessão local (`kind: 'workspace' \| 'demo'`). |
| `mesaflow:v1:data` | Dados da versão anterior, **mantidos intactos** como cópia de segurança. |

Regras:

- Cada conjunto grava somente na sua chave (`services/store.tsx`).
- **Restaurar demonstração** só funciona dentro da demonstração e substitui apenas `mesaflow:v2:demo`.
- No modo demonstração, há uma faixa e um selo "Demonstração" em todas as telas.
- O gerador de pedidos fictícios (`src/data/generate.ts`) só é chamado por `createDemoData`.

## Migração da versão 1

Na v1, o sistema abria sempre a Casa Aurora, que era fictícia. Na primeira abertura da v2:

1. Se existir `mesaflow:v1:data` e ainda não existir demonstração v2, o conteúdo é **convertido para a demonstração**, com as alterações feitas pelo usuário (produtos, status de pedidos).
2. A chave `mesaflow:v1:data` **não é apagada**. A tela de acesso avisa sobre a migração e oferece **Baixar cópia original**. A mesma opção fica em Configurações → Dados e acesso.
3. A sessão da v1 (`mesaflow:v1:session`) é ignorada: a pessoa entra novamente pela nova tela de acesso.

## Dados ilegíveis

- Se `mesaflow:v2:workspace` estiver corrompido, o app **não substitui nada**. Ele mostra uma tela com **Tentar novamente**, **Baixar cópia** e **Começar do zero** somente para esse erro local, sempre com confirmação e backup prévio.
- Falhas remotas de schema, rede, autorização ou sessão mostram apenas **Tentar novamente** e **Voltar ao login**. Elas nunca apagam dados nem oferecem “Começar do zero”.
- A inspeção do projeto remoto não foi executada: não há sessão CLI/painel confirmada nesta máquina. As migrations locais de convite precisam ser aplicadas e o SMTP/redirect deve ser revisado antes da publicação.
- Se a demonstração estiver ilegível, ela é ignorada. Ao abrir a demonstração de novo, o conteúdo antigo é copiado para `mesaflow:v2:demo:backup:<data>` antes de gerar outra.
