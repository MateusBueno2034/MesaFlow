# MesaFlow

Plataforma SaaS multiempresa para gestão de restaurantes e outros estabelecimentos alimentícios, com recursos para administrar produtos, pedidos, comandas, caixa, estoque, pagamentos e equipe em um único sistema.

> **Status:** MVP em desenvolvimento. O ambiente local possui migrations e testes automatizados, mas a preparação do Supabase remoto e a configuração completa para produção ainda precisam ser validadas.

## Visão geral

O MesaFlow foi pensado para atender operações de diferentes portes e formatos, desde atendimento no balcão e retirada até estabelecimentos que trabalham com mesas e comandas. A operação pode ser configurada por unidade, evitando exigir o mesmo fluxo de trabalho de todos os restaurantes.

O projeto utiliza uma arquitetura multiempresa (*multi-tenant*). Cada operação deve acessar somente os dados das empresas e unidades às quais o usuário está autorizado.

## Funcionalidades

- **Empresas e unidades:** estrutura para uma conta trabalhar com empresas e unidades autorizadas.
- **Autenticação e onboarding:** cadastro, confirmação de e-mail, login e configuração inicial da empresa.
- **Equipe e permissões:** gerenciamento de membros existentes e controle de acesso por permissões.
- **Convites de equipe:** criação, aceite, cancelamento e expiração de convites com validação no servidor. O envio automático de convites por e-mail depende de configuração de entrega; no ambiente local, o link pode ser copiado e compartilhado manualmente.
- **Produtos:** cadastro, edição e controle de disponibilidade.
- **Pedidos e comandas:** acompanhamento dos pedidos e suporte a operações com ou sem mesas, conforme a configuração da unidade.
- **Caixa:** abertura e fechamento de sessões, registro de movimentações e conferência de saldo.
- **Pagamentos:** suporte a registros manuais de dinheiro, Pix e cartão, incluindo pagamentos parciais ou pendentes conforme as regras do sistema.
- **Estoque:** registro de entradas, saídas, ajustes, perdas e devoluções.
- **Cancelamentos e estornos:** registro administrativo com motivo e histórico, distinguindo cancelamento de pedido, estorno financeiro e devolução de estoque.
- **Histórico e relatórios:** consultas operacionais sujeitas às permissões de acesso.

Os registros administrativos de estorno **não realizam automaticamente uma devolução bancária**. Qualquer devolução externa deve ser efetivamente realizada pelo operador no meio de pagamento correspondente.

## Tecnologias

- React
- TypeScript
- Vite
- Tailwind CSS
- Supabase
- PostgreSQL
- Row Level Security (RLS), policies, migrations e funções SQL/RPC para regras protegidas no banco

Consulte `package.json` para conferir as dependências e versões utilizadas na cópia atual do projeto.

## Requisitos para desenvolvimento

- Node.js em versão compatível com o projeto.
- npm.
- Docker Desktop em execução para utilizar o Supabase local.
- A CLI do Supabase instalada no projeto (quando presente em `node_modules`, os comandos abaixo funcionam no PowerShell do Windows).

## Configuração local

### 1. Instalar dependências

Na raiz do repositório:

```bash
npm install
```

### 2. Configurar variáveis de ambiente

Consulte `.env.example` e crie o arquivo de ambiente de desenvolvimento esperado pelo projeto, normalmente `.env.development.local`.

A configuração local deve apontar para o Supabase local. Não copie credenciais de produção nem coloque chaves privilegiadas no frontend. Mantenha `.env.local` e `.env.development.local` fora do Git.

Os nomes das variáveis podem depender da configuração do projeto; use `.env.example` e o cliente Supabase em `src/` como referência.

**Nunca publique:** arquivos `.env` com valores reais, senhas, tokens, chaves privadas, chaves `service_role` ou credenciais administrativas.

### 3. Iniciar o Supabase local

Com Docker Desktop aberto, no PowerShell do Windows:

```powershell
.\node_modules\.bin\supabase.cmd start
```

Para consultar os endereços locais e o estado dos serviços:

```powershell
.\node_modules\.bin\supabase.cmd status
```

Use o endereço do Mailpit/Inbucket informado pelo comando `status` para acessar os e-mails de teste, como confirmação de cadastro. O Supabase local captura esses e-mails para desenvolvimento; isso não significa que eles estejam sendo enviados para caixas de entrada reais.

### 4. Aplicar e validar migrations locais

Depois de iniciar os serviços:

```powershell
.\node_modules\.bin\supabase.cmd migration up --local
.\node_modules\.bin\supabase.cmd db lint --local --fail-on error
.\node_modules\.bin\supabase.cmd test db --local
```

Execute esses comandos apenas no ambiente local pretendido. Não use reset do banco como procedimento rotineiro: isso pode destruir dados locais de teste.

### 5. Iniciar o frontend

Em outro terminal, na raiz do projeto:

```bash
npm run dev
```

Abra a URL apresentada pelo Vite. A porta pode variar conforme a configuração e as portas já em uso.

## Testes e build

Comandos disponíveis para verificar o projeto:

```bash
npx tsc --noEmit
npm run build
```

Os testes SQL e o lint do banco podem ser executados com os comandos Supabase da seção anterior. Consulte também `package.json` para outros scripts disponíveis.

Não considere o build bem-sucedido, por si só, prova de que todos os fluxos funcionam ou de que o ambiente remoto está pronto.

## Estrutura do repositório

```text
.
├── public/       # Recursos públicos estáticos
├── src/          # Aplicação React e código de interface/serviços
├── supabase/     # Configuração, migrations e testes do banco
├── docs/         # Documentação técnica e de autenticação
├── index.html
├── package.json
├── package-lock.json
├── vite.config.ts
├── README.md
└── SECURITY-REVIEW.md
```

A estrutura pode evoluir; esta lista representa as áreas principais, não necessariamente todos os arquivos presentes.

## Segurança e isolamento multiempresa

O projeto utiliza RLS e validações no banco para proteger os dados e as operações que exigem autorização. Operações administrativas e financeiras não devem depender apenas de controles visuais no frontend.

Antes de qualquer implantação, revise as migrations, policies, grants, RPCs e funções privilegiadas no projeto de destino. Execute testes negativos de autorização e isolamento usando contas e empresas independentes.

Não compartilhe credenciais em issues, commits, capturas de tela ou documentação. Se um segredo for publicado por engano, removê-lo do arquivo não é suficiente: revogue ou rotacione a credencial e avalie se é necessário limpar o histórico Git.

Para detalhes técnicos, consulte `SECURITY-REVIEW.md` e `docs/autenticacao-e-dados.md`.

## Ambiente remoto e produção

O Supabase local e o projeto remoto são ambientes independentes. Aplicar migrations localmente não altera automaticamente o banco remoto.

Antes de publicar o serviço para clientes:

1. Confirme a identidade do projeto Supabase remoto e faça uma avaliação recuperável dos dados existentes.
2. Compare o histórico remoto de migrations com as migrations versionadas.
3. Revise RLS, permissões, RPCs, autenticação, redirects e configuração de sessão.
4. Configure uma URL pública HTTPS e os redirects autorizados correspondentes.
5. Configure um provedor de e-mail transacional, verifique o domínio/remetente e teste confirmação de cadastro, recuperação de senha e convites.
6. Execute os testes de integração e isolamento no ambiente correto.
7. Faça backup e planeje a implantação e a recuperação antes de aplicar alterações ao banco remoto.

Não execute reset, exclusões ou migrations potencialmente destrutivas em produção sem uma avaliação explícita de impacto e recuperação. Não considere a produção pronta enquanto essas verificações não tiverem sido concluídas.

## Licença e uso comercial

Este repositório pode ser mantido público para fins de portfólio e transparência do desenvolvimento. **A visibilidade pública, por si só, não significa que o projeto foi concedido sob uma licença de código aberto.** Na ausência de uma licença explícita, não se deve presumir autorização para copiar, modificar, redistribuir ou comercializar o código-fonte.

Os direitos sobre o código e as condições de uso devem ser definidos pelo titular do projeto. Dependências e componentes de terceiros continuam sujeitos às suas respectivas licenças; confira os avisos aplicáveis antes de redistribuir o software.

## Estado do projeto

O foco atual é concluir e validar o MVP local e preparar uma implantação controlada. A aplicação, as migrations e os testes locais não substituem a verificação do projeto Supabase remoto, a configuração de e-mail de produção ou os testes finais no ambiente de implantação.

Consulte os documentos do repositório para o estado técnico mais recente e não assuma que uma integração externa está ativa apenas porque existe suporte no código.