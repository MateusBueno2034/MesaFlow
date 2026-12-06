# MesaFlow

MVP multiempresa para gestão de restaurantes e outros estabelecimentos de alimentação. O MesaFlow reúne catálogo, pedidos, comandas, pagamentos, caixa, estoque e equipe. Cada unidade pode habilitar os recursos compatíveis com sua operação.

## O que está implementado

- Painel operacional com indicadores da unidade, catálogo de produtos e controle de disponibilidade.
- Pedidos de balcão, retirada e mesa, com acompanhamento de status, histórico e cancelamento com motivo.
- Abertura e fechamento de comandas, vínculo de pedidos e registro manual de pagamentos em dinheiro, Pix e cartão, com suporte a pagamentos parciais.
- Caixa com abertura, entradas e saídas, conferência e fechamento. Estoque por produto e unidade com registro de ajustes e movimentações.
- Cadastro, confirmação de e-mail, recuperação de senha, configuração inicial de empresa e unidade, gestão de membros e convites com expiração.
- Demonstração independente com a Casa Aurora, uma empresa fictícia com catálogo, equipe e pedidos gerados no navegador.

## Arquitetura

A interface usa React, TypeScript, Vite e Tailwind CSS. As páginas e componentes ficam em `src/pages/` e `src/components/`. A camada em `src/services/` conecta a interface ao Supabase ou ao armazenamento local, conforme o modo. A demonstração usa dados de `src/data/` gravados separadamente no `localStorage`.

O modo autenticado usa Supabase Auth e PostgreSQL. As migrations em `supabase/migrations/` definem os relacionamentos, as políticas de Row Level Security (RLS) e as funções SQL que executam operações como criação de pedido, pagamento, fechamento de caixa e alteração de estoque. Os testes pgTAP em `supabase/tests/` cobrem permissões, isolamento entre empresas e integridade operacional. Veja também [Acesso e dados](docs/autenticacao-e-dados.md).

## Executar a demonstração

Use Node.js 22.12+ na série 22 ou Node.js 24 LTS, Git e npm.

```bash
git clone https://github.com/MateusBueno2034/MesaFlow.git
cd MesaFlow
npm ci
npm run dev -- --host 127.0.0.1
```

Abra `http://127.0.0.1:8443` e selecione **Abrir demonstração**. Em um clone limpo, esse modo funciona sem Supabase, Docker ou arquivo de ambiente. A porta pode ser configurada pela variável `PORT`. Use um perfil de navegador novo para apresentar ou capturar telas com os dados fictícios originais.

## Executar com autenticação e banco locais

1. Inicie o Docker com suporte a contêineres Linux. Com as dependências instaladas, execute:

   ```bash
   npm exec -- supabase start
   npm exec -- supabase status
   ```

2. Copie `.env.example` para `.env.development.local`. Use a URL da API e a chave **publicável** informadas pela CLI. As variáveis `VITE_*` são incorporadas ao frontend e ficam acessíveis ao navegador. Mantenha chaves privilegiadas fora desse arquivo.
3. Aplique migrations locais pendentes e inicie o frontend:

   ```bash
   npm exec -- supabase migration up --local
   npm run dev -- --host 127.0.0.1
   ```

4. Em `http://127.0.0.1:8443`, crie uma conta de teste. Abra o Mailpit no endereço informado por `supabase status` (por padrão, `http://127.0.0.1:54324`), confirme o cadastro, entre na aplicação e configure a primeira empresa. A empresa inicia com seus próprios dados. A opção **Abrir demonstração** continua disponível na tela de acesso.

Se alterar a porta do frontend, ajuste também a URL do site e os redirecionamentos permitidos em `supabase/config.toml` para os fluxos de e-mail locais.

## Validação

```bash
npm exec -- tsc --noEmit
npm run build
npm audit
```

O build é gerado em `dist/`. Execute `npm run preview -- --host 127.0.0.1` com a porta do servidor de desenvolvimento livre para conferir o resultado localmente. Para um build com Supabase, configure as mesmas variáveis em um arquivo adequado ao modo de produção, como `.env.production.local`, antes de compilar.

Com o Supabase local em execução:

```bash
npm exec -- supabase db lint --local --fail-on error
npm exec -- supabase test db --local
```

## Limitações do MVP

- Os pagamentos e estornos são registros operacionais. A liquidação e a devolução financeira são feitas no meio de pagamento correspondente.
- A interface gera links de convite para compartilhamento manual. O envio automático desses convites ainda precisa ser implementado.
- O modo demonstração mantém as alterações no navegador. Operações administrativas e transacionais que dependem do servidor exigem o modo autenticado.
- A operação em produção depende de validação do ambiente de destino, incluindo migrations, políticas RLS, HTTPS, redirecionamentos de autenticação, entrega de e-mail e rotinas de backup.

## Licenciamento

O licenciamento do código próprio está pendente de confirmação de titularidade. As dependências registradas no lockfile usam MIT, ISC, Apache-2.0, MPL-2.0, 0BSD e BSD-3-Clause. Consulte os avisos distribuídos nos respectivos pacotes ao redistribuí-los. Os ícones [Lucide](https://lucide.dev/license/) usam ISC e incluem ícones derivados do Feather sob MIT. As fontes [Geist e Geist Mono](https://github.com/vercel/geist-font/blob/main/LICENSE.txt), carregadas pelo Google Fonts, usam SIL Open Font License 1.1.
