import type { Category, Membership, OrderChannel, Unit, UserProfile } from '@/types'

// Dados-base FICTÍCIOS usados SOMENTE no modo demonstração.
// Nada deste arquivo é gravado no conjunto de dados da empresa do usuário.

const CASA_AURORA = 'cmp-casa-aurora'

export const DEMO_COMPANY = { id: CASA_AURORA, name: 'Casa Aurora' }

export const DEMO_UNITS: Unit[] = [
  { id: 'unt-pinheiros', companyId: CASA_AURORA, name: 'Pinheiros', address: 'Rua dos Pinheiros, 812 · São Paulo/SP' },
  { id: 'unt-vila-madalena', companyId: CASA_AURORA, name: 'Vila Madalena', address: 'Rua Aspicuelta, 245 · São Paulo/SP' },
]

/** Pessoa com a qual a demonstração é aberta. */
export const DEMO_USER_ID = 'usr-helena'

export const DEMO_USERS: UserProfile[] = [
  { id: 'usr-helena', name: 'Helena Duarte', email: null },
  { id: 'usr-rafael', name: 'Rafael Moreira', email: null },
  { id: 'usr-juliana', name: 'Juliana Sato', email: null },
  { id: 'usr-caio', name: 'Caio Ferreira', email: null },
]

export const DEMO_MEMBERSHIPS: Membership[] = [
  { id: 'mbr-helena', userId: 'usr-helena', companyId: CASA_AURORA, role: 'proprietario', title: 'Sócia-proprietária', unitIds: ['unt-pinheiros', 'unt-vila-madalena'] },
  { id: 'mbr-rafael', userId: 'usr-rafael', companyId: CASA_AURORA, role: 'gerente', title: 'Gerente da unidade Pinheiros', unitIds: ['unt-pinheiros'] },
  { id: 'mbr-juliana', userId: 'usr-juliana', companyId: CASA_AURORA, role: 'gerente', title: 'Gerente da unidade Vila Madalena', unitIds: ['unt-vila-madalena'] },
  { id: 'mbr-caio', userId: 'usr-caio', companyId: CASA_AURORA, role: 'atendente', title: 'Atendente de salão e balcão', unitIds: ['unt-pinheiros', 'unt-vila-madalena'] },
]

export const DEMO_CATEGORIES: Category[] = [
  { id: 'cat-cafes', companyId: CASA_AURORA, name: 'Cafés' },
  { id: 'cat-padaria', companyId: CASA_AURORA, name: 'Padaria' },
  { id: 'cat-lanches', companyId: CASA_AURORA, name: 'Lanches' },
  { id: 'cat-pratos', companyId: CASA_AURORA, name: 'Pratos' },
  { id: 'cat-saladas', companyId: CASA_AURORA, name: 'Saladas' },
  { id: 'cat-sobremesas', companyId: CASA_AURORA, name: 'Sobremesas' },
  { id: 'cat-bebidas', companyId: CASA_AURORA, name: 'Bebidas' },
]

export interface ProductSeed {
  id: string
  categoryId: string
  sku: string
  name: string
  description: string
  price: number
  prepTimeMinutes: number | null
  /** Peso relativo de saída nos pedidos gerados. */
  popularity: number
  active?: boolean
  /** Dias da semana em que o item é servido (0 = domingo). */
  weekdays?: number[]
  /** Hora a partir da qual o item é vendido. */
  fromHour?: number
  ageDays: number
}

export const PRODUCT_SEEDS: ProductSeed[] = [
  { id: 'prd-espresso', categoryId: 'cat-cafes', sku: 'CAF-001', name: 'Espresso', description: 'Blend da casa, extração curta.', price: 790, prepTimeMinutes: 2, popularity: 9, ageDays: 210 },
  { id: 'prd-cappuccino', categoryId: 'cat-cafes', sku: 'CAF-002', name: 'Cappuccino', description: 'Espresso, leite vaporizado e cacau.', price: 1290, prepTimeMinutes: 4, popularity: 8, ageDays: 210 },
  { id: 'prd-latte-baunilha', categoryId: 'cat-cafes', sku: 'CAF-003', name: 'Latte de baunilha', description: 'Espresso duplo com leite e xarope de baunilha.', price: 1490, prepTimeMinutes: 4, popularity: 5, ageDays: 180 },
  { id: 'prd-coado', categoryId: 'cat-cafes', sku: 'CAF-004', name: 'Café coado V60', description: 'Grão especial do Sul de Minas, 250 ml.', price: 1190, prepTimeMinutes: 5, popularity: 4, ageDays: 150 },
  { id: 'prd-mocha', categoryId: 'cat-cafes', sku: 'CAF-005', name: 'Mocha', description: 'Espresso, chocolate meio amargo e leite.', price: 1590, prepTimeMinutes: 4, popularity: 3, ageDays: 120 },
  { id: 'prd-pao-queijo', categoryId: 'cat-padaria', sku: 'PAD-001', name: 'Pão de queijo (6 un.)', description: 'Receita mineira com queijo canastra.', price: 1490, prepTimeMinutes: 8, popularity: 9, ageDays: 210 },
  { id: 'prd-croissant', categoryId: 'cat-padaria', sku: 'PAD-002', name: 'Croissant de manteiga', description: 'Massa folhada fermentada por 24 horas.', price: 1290, prepTimeMinutes: 3, popularity: 6, ageDays: 200 },
  { id: 'prd-pao-chapa', categoryId: 'cat-padaria', sku: 'PAD-003', name: 'Pão na chapa', description: 'Pão francês na manteiga.', price: 890, prepTimeMinutes: 5, popularity: 7, ageDays: 210 },
  { id: 'prd-bolo-laranja', categoryId: 'cat-padaria', sku: 'PAD-004', name: 'Bolo de laranja (fatia)', description: 'Com calda de laranja-baía.', price: 1190, prepTimeMinutes: 1, popularity: 4, ageDays: 160 },
  { id: 'prd-croissant-amendoas', categoryId: 'cat-padaria', sku: 'PAD-005', name: 'Croissant de amêndoas', description: 'Recheio de creme de amêndoas.', price: 1690, prepTimeMinutes: 3, popularity: 2, active: false, ageDays: 140 },
  { id: 'prd-x-aurora', categoryId: 'cat-lanches', sku: 'LAN-001', name: 'X-Aurora', description: 'Burger de 160 g, queijo prato, cebola caramelizada e maionese da casa.', price: 3890, prepTimeMinutes: 15, popularity: 8, ageDays: 210 },
  { id: 'prd-pernil', categoryId: 'cat-lanches', sku: 'LAN-002', name: 'Sanduíche de pernil', description: 'Pernil desfiado, vinagrete e pão ciabatta.', price: 3290, prepTimeMinutes: 12, popularity: 5, ageDays: 190 },
  { id: 'prd-misto', categoryId: 'cat-lanches', sku: 'LAN-003', name: 'Misto quente', description: 'Presunto e queijo no pão de forma artesanal.', price: 1890, prepTimeMinutes: 7, popularity: 6, ageDays: 210 },
  { id: 'prd-wrap-frango', categoryId: 'cat-lanches', sku: 'LAN-004', name: 'Wrap de frango', description: 'Frango grelhado, folhas e molho de iogurte.', price: 2990, prepTimeMinutes: 10, popularity: 4, ageDays: 130 },
  { id: 'prd-bauru', categoryId: 'cat-lanches', sku: 'LAN-005', name: 'Bauru tradicional', description: 'Rosbife, queijo derretido, tomate e picles.', price: 2790, prepTimeMinutes: 10, popularity: 3, ageDays: 170 },
  { id: 'prd-parmegiana', categoryId: 'cat-pratos', sku: 'PRA-001', name: 'Parmegiana de frango', description: 'Acompanha arroz e batata frita.', price: 5890, prepTimeMinutes: 25, popularity: 6, ageDays: 210 },
  { id: 'prd-risoto', categoryId: 'cat-pratos', sku: 'PRA-002', name: 'Risoto de cogumelos', description: 'Arbóreo, mix de cogumelos e parmesão.', price: 6490, prepTimeMinutes: 25, popularity: 3, ageDays: 180 },
  { id: 'prd-feijoada', categoryId: 'cat-pratos', sku: 'PRA-003', name: 'Feijoada individual', description: 'Servida às quartas e aos sábados.', price: 5490, prepTimeMinutes: 10, popularity: 6, weekdays: [3, 6], ageDays: 210 },
  { id: 'prd-picadinho', categoryId: 'cat-pratos', sku: 'PRA-004', name: 'Picadinho com arroz e farofa', description: 'Carne cozida lentamente, ovo pochê e banana.', price: 4990, prepTimeMinutes: 18, popularity: 4, ageDays: 160 },
  { id: 'prd-salmao', categoryId: 'cat-pratos', sku: 'PRA-005', name: 'Salmão grelhado com legumes', description: 'Filé de 180 g e legumes salteados.', price: 7890, prepTimeMinutes: 22, popularity: 2, ageDays: 110 },
  { id: 'prd-prato-dia', categoryId: 'cat-pratos', sku: 'PRA-006', name: 'Prato do dia', description: 'Proteína, arroz, feijão e salada. Muda diariamente.', price: 3990, prepTimeMinutes: 12, popularity: 7, ageDays: 210 },
  { id: 'prd-caesar', categoryId: 'cat-saladas', sku: 'SAL-001', name: 'Salada Caesar', description: 'Alface romana, frango, croutons e parmesão.', price: 3490, prepTimeMinutes: 8, popularity: 3, ageDays: 200 },
  { id: 'prd-quinoa', categoryId: 'cat-saladas', sku: 'SAL-002', name: 'Salada de quinoa', description: 'Quinoa, legumes assados e molho cítrico.', price: 3690, prepTimeMinutes: 8, popularity: 2, ageDays: 150 },
  { id: 'prd-bowl-mediterraneo', categoryId: 'cat-saladas', sku: 'SAL-003', name: 'Bowl mediterrâneo', description: 'Grão-de-bico, homus, pepino e coalhada seca.', price: 3990, prepTimeMinutes: 8, popularity: 2, active: false, ageDays: 95 },
  { id: 'prd-pudim', categoryId: 'cat-sobremesas', sku: 'SOB-001', name: 'Pudim de leite', description: 'Receita da família, calda de caramelo.', price: 1690, prepTimeMinutes: 1, popularity: 5, ageDays: 210 },
  { id: 'prd-petit-gateau', categoryId: 'cat-sobremesas', sku: 'SOB-002', name: 'Petit gâteau', description: 'Com sorvete de creme.', price: 2690, prepTimeMinutes: 10, popularity: 3, ageDays: 190 },
  { id: 'prd-brownie', categoryId: 'cat-sobremesas', sku: 'SOB-003', name: 'Brownie com sorvete', description: 'Chocolate 70% e calda quente.', price: 2490, prepTimeMinutes: 5, popularity: 3, ageDays: 170 },
  { id: 'prd-torta-limao', categoryId: 'cat-sobremesas', sku: 'SOB-004', name: 'Torta de limão (fatia)', description: 'Merengue maçaricado.', price: 1890, prepTimeMinutes: 1, popularity: 2, ageDays: 9 },
  { id: 'prd-suco-laranja', categoryId: 'cat-bebidas', sku: 'BEB-001', name: 'Suco de laranja 300 ml', description: 'Espremido na hora.', price: 1190, prepTimeMinutes: 3, popularity: 7, ageDays: 210 },
  { id: 'prd-limonada', categoryId: 'cat-bebidas', sku: 'BEB-002', name: 'Limonada suíça', description: 'Limão-taiti e leite condensado.', price: 1390, prepTimeMinutes: 3, popularity: 5, ageDays: 200 },
  { id: 'prd-refrigerante', categoryId: 'cat-bebidas', sku: 'BEB-003', name: 'Refrigerante lata', description: '350 ml. Consulte sabores.', price: 790, prepTimeMinutes: null, popularity: 6, ageDays: 210 },
  { id: 'prd-agua', categoryId: 'cat-bebidas', sku: 'BEB-004', name: 'Água mineral 500 ml', description: 'Com ou sem gás.', price: 590, prepTimeMinutes: null, popularity: 5, ageDays: 210 },
  { id: 'prd-cha-gelado', categoryId: 'cat-bebidas', sku: 'BEB-005', name: 'Chá gelado da casa', description: 'Chá-mate, limão e hortelã.', price: 1090, prepTimeMinutes: 2, popularity: 3, ageDays: 140 },
  { id: 'prd-cerveja', categoryId: 'cat-bebidas', sku: 'BEB-006', name: 'Cerveja long neck', description: 'Pilsen 355 ml. Venda a partir das 17h.', price: 1490, prepTimeMinutes: null, popularity: 4, fromHour: 17, ageDays: 210 },
  { id: 'prd-kombucha', categoryId: 'cat-bebidas', sku: 'BEB-007', name: 'Kombucha de gengibre', description: 'Fermentação natural, 300 ml.', price: 1690, prepTimeMinutes: null, popularity: 1, active: false, ageDays: 120 },
]

export interface UnitProfile {
  code: string
  opensAt: string
  closesAt: string
  tableCount: number
  /** Faixa de pedidos em um dia útil. */
  dailyOrders: [number, number]
  channelMix: Record<OrderChannel, number>
  attendants: string[]
  manager: string
  /** Idade (em minutos) de pedidos recentes garantidos no dia atual, para haver fila em andamento. */
  recentAges: number[]
  seed: number
}

export const UNIT_PROFILES: Record<string, UnitProfile> = {
  'unt-pinheiros': {
    code: 'PIN',
    opensAt: '07:00',
    closesAt: '23:00',
    tableCount: 18,
    dailyOrders: [34, 48],
    channelMix: { balcao: 42, retirada: 24, mesa: 34 },
    attendants: ['Caio Ferreira', 'Lívia Ramos'],
    manager: 'Rafael Moreira',
    recentAges: [1, 3, 6, 11, 17, 24, 31],
    seed: 20_241,
  },
  'unt-vila-madalena': {
    code: 'VMA',
    opensAt: '08:00',
    closesAt: '23:30',
    tableCount: 14,
    dailyOrders: [24, 36],
    channelMix: { balcao: 30, retirada: 18, mesa: 52 },
    attendants: ['Caio Ferreira', 'Bruno Alves'],
    manager: 'Juliana Sato',
    recentAges: [2, 5, 13, 22, 29],
    seed: 77_013,
  },
}

export const CUSTOMER_NAMES: string[] = [
  'Ana Beatriz Costa', 'Bruno Carvalho', 'Camila Nogueira', 'Daniel Rocha', 'Eduarda Martins',
  'Felipe Andrade', 'Gabriela Pires', 'Henrique Lopes', 'Isabela Freitas', 'João Pedro Almeida',
  'Karina Souza', 'Lucas Barbosa', 'Mariana Teixeira', 'Nicolas Ribeiro', 'Olívia Campos',
  'Paulo Henrique Dias', 'Rafaela Monteiro', 'Samuel Cardoso', 'Tatiane Melo', 'Vinícius Araújo',
  'Beatriz Fontes', 'Carlos Eduardo Lima', 'Débora Vieira', 'Gustavo Nunes', 'Letícia Moura',
  'Marcelo Batista', 'Natália Correia', 'Pedro Arantes', 'Renata Siqueira', 'Thiago Prado',
  'Yasmin Queiroz', 'Alice Mendonça', 'Diego Farias', 'Elisa Cunha', 'Fábio Guimarães',
]
