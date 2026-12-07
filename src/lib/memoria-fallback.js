/**
 * ============================================================================
 * MOTOR DE CONTINGÊNCIA EM MEMÓRIA (COMPATÍVEL COM PRISMA CLIENT)
 * ============================================================================
 * Mantido em estrita paridade com prisma/schema.prisma e prisma/seed.js
 * (conforme regra de governança do AGENTS.md), suportando Usuários/Admins,
 * Perfis, Moderação (Suspensão/Banimento), Espaços, Reservas, Crowdsourcing,
 * Reações (Likes/Dislikes), Seguidores, Amigos, Comunicados e Notificações.
 */

const { gerarHashSenha } = require('./seguranca');

function adicionarHoras(dataBase, horas) {
  return new Date(dataBase.getTime() + horas * 60 * 60 * 1000);
}

function corresponderFiltroGenerico(item, where = {}) {
  if (!where || typeof where !== 'object') return true;

  for (const [chave, cond] of Object.entries(where)) {
    if (cond === undefined) continue;

    if (chave === 'AND') {
      const lista = Array.isArray(cond) ? cond : [cond];
      if (!lista.every((sub) => corresponderFiltroGenerico(item, sub))) return false;
      continue;
    }

    if (chave === 'OR') {
      const lista = Array.isArray(cond) ? cond : [cond];
      if (lista.length > 0 && !lista.some((sub) => corresponderFiltroGenerico(item, sub))) {
        return false;
      }
      continue;
    }

    if (chave === 'NOT') {
      const lista = Array.isArray(cond) ? cond : [cond];
      if (lista.some((sub) => corresponderFiltroGenerico(item, sub))) return false;
      continue;
    }

    const valor = item[chave];

    if (cond === null) {
      if (valor !== null && valor !== undefined) return false;
      continue;
    }

    if (typeof cond === 'object' && !(cond instanceof Date)) {
      if (Array.isArray(cond.in)) {
        if (!cond.in.includes(valor)) return false;
      }
      if (Array.isArray(cond.notIn)) {
        if (cond.notIn.includes(valor)) return false;
      }
      if (cond.equals !== undefined) {
        if (cond.mode === 'insensitive') {
          if (String(valor || '').toLowerCase() !== String(cond.equals).toLowerCase()) return false;
        } else if (valor !== cond.equals) {
          return false;
        }
      }
      if (cond.not !== undefined) {
        if (cond.not === null) {
          if (valor === null || valor === undefined) return false;
        } else if (valor === cond.not) {
          return false;
        }
      }
      if (cond.contains !== undefined) {
        const alvo = String(valor || '');
        const busca = String(cond.contains);
        if (cond.mode === 'insensitive') {
          if (!alvo.toLowerCase().includes(busca.toLowerCase())) return false;
        } else if (!alvo.includes(busca)) {
          return false;
        }
      }
      if (cond.lte !== undefined) {
        const lim = cond.lte instanceof Date ? cond.lte.getTime() : new Date(cond.lte).getTime();
        const cur = valor instanceof Date ? valor.getTime() : new Date(valor).getTime();
        if (Number.isNaN(cur) || cur > lim) return false;
      }
      if (cond.lt !== undefined) {
        const lim = cond.lt instanceof Date ? cond.lt.getTime() : new Date(cond.lt).getTime();
        const cur = valor instanceof Date ? valor.getTime() : new Date(valor).getTime();
        if (Number.isNaN(cur) || cur >= lim) return false;
      }
      if (cond.gte !== undefined) {
        const lim = cond.gte instanceof Date ? cond.gte.getTime() : new Date(cond.gte).getTime();
        const cur = valor instanceof Date ? valor.getTime() : new Date(valor).getTime();
        if (Number.isNaN(cur) || cur < lim) return false;
      }
      if (cond.gt !== undefined) {
        const lim = cond.gt instanceof Date ? cond.gt.getTime() : new Date(cond.gt).getTime();
        const cur = valor instanceof Date ? valor.getTime() : new Date(valor).getTime();
        if (Number.isNaN(cur) || cur <= lim) return false;
      }
      continue;
    }

    if (valor !== cond) return false;
  }

  return true;
}

function ordenarLista(lista, orderBy) {
  if (!orderBy) return lista;
  const criterios = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...lista].sort((a, b) => {
    for (const crit of criterios) {
      const [campo, dir] = Object.entries(crit)[0] || [];
      if (!campo) continue;
      const va = a[campo];
      const vb = b[campo];
      const mult = dir === 'desc' ? -1 : 1;
      if (va instanceof Date || vb instanceof Date) {
        const diff = (new Date(va || 0).getTime() - new Date(vb || 0).getTime()) * mult;
        if (diff !== 0) return diff;
      } else if (typeof va === 'boolean' || typeof vb === 'boolean') {
        const diff = (Number(Boolean(va)) - Number(Boolean(vb))) * mult;
        if (diff !== 0) return diff;
      } else if (typeof va === 'number' && typeof vb === 'number') {
        const diff = (va - vb) * mult;
        if (diff !== 0) return diff;
      } else {
        const diff = String(va || '').localeCompare(String(vb || ''), 'pt-BR') * mult;
        if (diff !== 0) return diff;
      }
    }
    return 0;
  });
}

function aplicarSelect(obj, select) {
  if (!obj || !select) return obj;
  const projetado = {};
  for (const [k, v] of Object.entries(select)) {
    if (v) projetado[k] = obj[k];
  }
  return projetado;
}

function criarEstadoInicialSeed() {
  const agora = new Date();
  const hashAdmin = gerarHashSenha('Admin@123');
  const hashAluno = gerarHashSenha('Aluno@123');
  const hashDono = gerarHashSenha('Dono@123');

  const padraoVerificacaoAprovada = {
    emailContato: null,
    statusVerificacao: 'APROVADO',
    verificadoEm: null,
    verificadoPorId: null,
    motivoRejeicao: null,
  };

  const usuarios = [
    {
      id: 1,
      nome: 'Administrador Principal',
      username: 'admin',
      email: 'admin@spotstudy.local',
      senhaHash: hashAdmin,
      papel: 'ADMIN',
      ...padraoVerificacaoAprovada,
      bio: 'Administração geral da plataforma SpotStudy, moderação comunitária e gestão de espaços parceiros.',
      tagsEstudo: 'Gestão,Moderação,Comunidade',
      avatarUrl: null,
      avatarPosX: 50,
      avatarPosY: 50,
      avatarZoom: 100,
      bannerUrl: null,
      bannerPosX: 50,
      bannerPosY: 50,
      bannerZoom: 100,
      visibilidadePresenca: 'NINGUEM',
      statusConta: 'ATIVA',
      suspensoAte: null,
      motivoPunicao: null,
      punidoPorId: null,
      punidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 2,
      nome: 'Gestor de Espaços',
      username: 'gestor',
      email: 'gestor@spotstudy.local',
      senhaHash: hashAdmin,
      papel: 'ADMIN',
      ...padraoVerificacaoAprovada,
      bio: 'Curadoria de bibliotecas, cafeterias e coworkings parceiros com atualizações oficiais.',
      tagsEstudo: 'Infraestrutura,Coworking,Curadoria',
      avatarUrl: null,
      avatarPosX: 50,
      avatarPosY: 50,
      avatarZoom: 100,
      bannerUrl: null,
      bannerPosX: 50,
      bannerPosY: 50,
      bannerZoom: 100,
      visibilidadePresenca: 'NINGUEM',
      statusConta: 'ATIVA',
      suspensoAte: null,
      motivoPunicao: null,
      punidoPorId: null,
      punidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 3,
      nome: 'Estudante Demo 01',
      username: 'estudante01',
      email: 'estudante01@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      ...padraoVerificacaoAprovada,
      bio: 'Estudante focado em algoritmos, arquitetura de software e sessões de leitura em ambientes silenciosos.',
      tagsEstudo: 'Computação,Foco Silencioso,Pesquisa',
      avatarUrl: null,
      avatarPosX: 50,
      avatarPosY: 50,
      avatarZoom: 100,
      bannerUrl: null,
      bannerPosX: 50,
      bannerPosY: 50,
      bannerZoom: 100,
      visibilidadePresenca: 'AMIGOS',
      statusConta: 'ATIVA',
      suspensoAte: null,
      motivoPunicao: null,
      punidoPorId: null,
      punidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 4,
      nome: 'Estudante Demo 02',
      username: 'estudante02',
      email: 'estudante02@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      ...padraoVerificacaoAprovada,
      bio: 'Organizando revisões em grupo e projetos práticos entre bibliotecas e cafeterias com bom Wi-Fi.',
      tagsEstudo: 'Projetos,Café & Código,Leitura',
      avatarUrl: null,
      avatarPosX: 50,
      avatarPosY: 50,
      avatarZoom: 100,
      bannerUrl: null,
      bannerPosX: 50,
      bannerPosY: 50,
      bannerZoom: 100,
      visibilidadePresenca: 'PUBLICO',
      statusConta: 'ATIVA',
      suspensoAte: null,
      motivoPunicao: null,
      punidoPorId: null,
      punidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 5,
      nome: 'Profissional Remoto 01',
      username: 'remoto01',
      email: 'remoto01@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      ...padraoVerificacaoAprovada,
      bio: 'Trabalho remoto com foco em produtividade, bancadas ergonômicas e cafés especiais.',
      tagsEstudo: 'Trabalho Remoto,Coworking,Café Especial',
      avatarUrl: null,
      avatarPosX: 50,
      avatarPosY: 50,
      avatarZoom: 100,
      bannerUrl: null,
      bannerPosX: 50,
      bannerPosY: 50,
      bannerZoom: 100,
      visibilidadePresenca: 'AMIGOS',
      statusConta: 'ATIVA',
      suspensoAte: null,
      motivoPunicao: null,
      punidoPorId: null,
      punidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 6,
      nome: 'Gestor Café & Código',
      username: 'dono_cafecodigo',
      email: 'dono01@spotstudy.local',
      emailContato: 'contato@cafecodigo.spotstudy.local',
      senhaHash: hashDono,
      papel: 'DONO',
      statusVerificacao: 'APROVADO',
      verificadoEm: agora,
      verificadoPorId: 1,
      motivoRejeicao: null,
      bio: 'Responsável pela cafeteria parceira Café & Código Estação, mantendo bancadas eletrificadas e cafés especiais.',
      tagsEstudo: 'Cafeteria Parceira,Estabelecimento,Wi-Fi Fibra',
      avatarUrl: null,
      avatarPosX: 50,
      avatarPosY: 50,
      avatarZoom: 100,
      bannerUrl: null,
      bannerPosX: 50,
      bannerPosY: 50,
      bannerZoom: 100,
      visibilidadePresenca: 'NINGUEM',
      statusConta: 'ATIVA',
      suspensoAte: null,
      motivoPunicao: null,
      punidoPorId: null,
      punidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 7,
      nome: 'Gestor Livraria Horizonte',
      username: 'dono_horizonte',
      email: 'pendente.loja@spotstudy.local',
      emailContato: 'contato@livrariahorizonte.spotstudy.local',
      senhaHash: hashDono,
      papel: 'DONO',
      statusVerificacao: 'PENDENTE',
      verificadoEm: null,
      verificadoPorId: null,
      motivoRejeicao: null,
      bio: 'Solicitação de cadastro de estabelecimento parceiro aguardando verificação da administração.',
      tagsEstudo: 'Livraria,Estabelecimento',
      avatarUrl: null,
      avatarPosX: 50,
      avatarPosY: 50,
      avatarZoom: 100,
      bannerUrl: null,
      bannerPosX: 50,
      bannerPosY: 50,
      bannerZoom: 100,
      visibilidadePresenca: 'NINGUEM',
      statusConta: 'ATIVA',
      suspensoAte: null,
      motivoPunicao: null,
      punidoPorId: null,
      punidoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    },
  ];

  const padraoMidia = {
    avatarUrl: null,
    avatarPosX: 50,
    avatarPosY: 50,
    avatarZoom: 100,
    bannerUrl: null,
    bannerPosX: 50,
    bannerPosY: 50,
    bannerZoom: 100,
  };

  const padraoModeracaoEspaco = {
    statusModeracao: 'ATIVO',
    suspensoAte: null,
    motivoPunicao: null,
    punidoPorId: null,
    punidoEm: null,
  };

  const espacos = [
    {
      id: 1,
      donoId: null,
      nome: 'Biblioteca Central Acadêmica',
      tipo: 'BIBLIOTECA',
      endereco: 'Av. das Universidades, 100 - Setor Acadêmico',
      emailContato: 'contato@bibliotecacentral.spotstudy.local',
      descricao:
        'Amplo espaço acadêmico com cabines individuais e bancadas coletivas eletrificadas, ideal para estudo focado e pesquisa.',
      regrasLocal:
        'Silêncio absoluto nas cabines; garrafas com tampa permitidas; check-in em até 30 min.',
      ...padraoModeracaoEspaco,
      ...padraoMidia,
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '08:00 às 22:00',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 2,
      donoId: 6,
      nome: 'Café & Código Estação',
      tipo: 'CAFETERIA',
      endereco: 'Rua dos Ipês, 210 - Setor Central',
      emailContato: 'contato@cafecodigo.spotstudy.local',
      descricao:
        'Cafeteria parceira com cafés especiais, internet fibra 600Mbps e bancada ergonômica nos fundos para estudantes e profissionais.',
      regrasLocal: 'Consumo mínimo de R$ 18,00 por bloco; uso de fones obrigatório para chamadas.',
      ...padraoModeracaoEspaco,
      ...padraoMidia,
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'MODERADO',
      consumoMinimo: true,
      valorConsumoMinimo: 18.0,
      horarioFuncionamento: '09:00 às 20:00',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 3,
      donoId: null,
      nome: 'Hub Criativo Coworking',
      tipo: 'COWORKING',
      endereco: 'Av. da Inovação, 68 - Polo Tecnológico',
      emailContato: null,
      descricao:
        'Espaço de inovação e coworking com cadeiras ergonômicas, monitores extras e internet redundante de altíssima velocidade.',
      regrasLocal:
        'Cabines acústicas para reuniões por ordem de chegada; água e café filtrado inclusos.',
      ...padraoModeracaoEspaco,
      ...padraoMidia,
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '08:00 às 21:00',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 4,
      donoId: null,
      nome: 'Bistrô & Leitura do Parque',
      tipo: 'CAFETERIA',
      endereco: 'Alameda Central, 45 - Setor Sul',
      emailContato: null,
      descricao:
        'Ambiente descontraído ótimo para trabalhos em grupo e discussões de projetos acadêmicos.',
      regrasLocal: 'Ideal para estudos em dupla ou grupo; área externa arborizada.',
      ...padraoModeracaoEspaco,
      ...padraoMidia,
      capacidadeTotal: 8,
      temTomadas: false,
      wifiRapido: false,
      nivelSilencioPadrao: 'MOVIMENTADO',
      consumoMinimo: true,
      valorConsumoMinimo: 12.0,
      horarioFuncionamento: '10:00 às 19:30',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 5,
      donoId: null,
      nome: 'Sala de Estudos & Pesquisa - Bloco B',
      tipo: 'BIBLIOTECA',
      endereco: 'Setor Acadêmico Norte - Bloco B, 2º Andar',
      emailContato: 'contato@blocob.spotstudy.local',
      descricao:
        'Sala climatizada exclusiva para programação, leitura técnica e preparação de artigos científicos.',
      regrasLocal: 'Ambiente de foco intenso; mantenha celulares no silencioso.',
      ...padraoModeracaoEspaco,
      ...padraoMidia,
      capacidadeTotal: 12,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '07:30 às 22:30',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 6,
      donoId: 7,
      nome: 'Livraria & Café Horizonte',
      tipo: 'CAFETERIA',
      endereco: 'Rua das Acácias, 88 - Setor Leste',
      emailContato: 'contato@livrariahorizonte.spotstudy.local',
      descricao:
        'Livraria independente com mezanino silencioso, tomadas em todas as mesas e café coado.',
      regrasLocal: 'Ambiente de leitura tranquila; consumo opcional na área do mezanino.',
      ...padraoModeracaoEspaco,
      statusModeracao: 'PENDENTE_VERIFICACAO',
      ...padraoMidia,
      capacidadeTotal: 14,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '09:00 às 21:00',
      criadoEm: agora,
      atualizadoEm: agora,
    },
  ];

  let reservaIdSeq = 1;
  const reservas = [
    // Espaço 1 (3/10 = 30% -> VERDE)
    {
      id: reservaIdSeq++,
      espacoId: 1,
      usuarioId: 3,
      nomeUsuario: 'Estudante Demo 01',
      emailUsuario: 'estudante01@spotstudy.local',
      identificadorAssento: 'Bancada A - Assento 01',
      duracaoHoras: 3,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 3),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    {
      id: reservaIdSeq++,
      espacoId: 1,
      usuarioId: 4,
      nomeUsuario: 'Estudante Demo 02',
      emailUsuario: 'estudante02@spotstudy.local',
      identificadorAssento: 'Bancada A - Assento 02',
      duracaoHoras: 2,
      status: 'ATIVA',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 2),
      dataHoraCheckIn: null,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    {
      id: reservaIdSeq++,
      espacoId: 1,
      usuarioId: null,
      nomeUsuario: 'Estudante Demo 03',
      emailUsuario: 'estudante03@spotstudy.local',
      identificadorAssento: 'Cabine Individual 04',
      duracaoHoras: 4,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 4),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    // Espaço 2 (7/10 = 70% -> AMARELO)
    ...[
      [5, 'Profissional Remoto 01', 'remoto01@spotstudy.local', 'Bancada Fundos - Posição 01', 4, 'EM_ANDAMENTO'],
      [null, 'Usuário Estudo 02', 'usuario02@spotstudy.local', 'Bancada Fundos - Posição 02', 3, 'EM_ANDAMENTO'],
      [null, 'Usuário Estudo 03', 'usuario03@spotstudy.local', 'Bancada Fundos - Posição 03', 2, 'ATIVA'],
      [null, 'Profissional Remoto 02', 'remoto02@spotstudy.local', 'Mesa Compartilhada B - Assento 01', 3, 'EM_ANDAMENTO'],
      [null, 'Usuário Estudo 05', 'usuario05@spotstudy.local', 'Mesa Compartilhada B - Assento 02', 2, 'ATIVA'],
      [null, 'Usuário Estudo 06', 'usuario06@spotstudy.local', 'Balcão Janela - Assento 01', 4, 'EM_ANDAMENTO'],
      [null, 'Usuário Estudo 07', 'usuario07@spotstudy.local', 'Balcão Janela - Assento 02', 2, 'ATIVA'],
    ].map(([usuarioId, nomeUsuario, emailUsuario, identificadorAssento, duracaoHoras, status]) => ({
      id: reservaIdSeq++,
      espacoId: 2,
      usuarioId,
      nomeUsuario,
      emailUsuario,
      identificadorAssento,
      duracaoHoras,
      status,
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, duracaoHoras),
      dataHoraCheckIn: status === 'EM_ANDAMENTO' ? agora : null,
      dataHoraCheckOut: null,
      criadoEm: agora,
    })),
    // Espaço 3 (9/10 = 90% -> VERMELHO)
    ...Array.from({ length: 9 }, (_, index) => {
      const duracao = (index % 3) + 2;
      const emAndamento = index < 7;
      return {
        id: reservaIdSeq++,
        espacoId: 3,
        usuarioId: null,
        nomeUsuario: `Membro Cowork #${index + 1}`,
        emailUsuario: `membro${index + 1}@spotstudy.local`,
        identificadorAssento: `Estação HotDesk 0${index + 1}`,
        duracaoHoras: duracao,
        status: emAndamento ? 'EM_ANDAMENTO' : 'ATIVA',
        dataHoraInicio: agora,
        dataHoraFimPrevista: adicionarHoras(agora, duracao),
        dataHoraCheckIn: emAndamento ? agora : null,
        dataHoraCheckOut: null,
        criadoEm: agora,
      };
    }),
    // Espaço 4 (2/8 = 25% -> VERDE)
    {
      id: reservaIdSeq++,
      espacoId: 4,
      usuarioId: null,
      nomeUsuario: 'Estudante Grupo 01',
      emailUsuario: 'grupo01@spotstudy.local',
      identificadorAssento: 'Mesa Externa 01 - Assento A',
      duracaoHoras: 2,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 2),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    {
      id: reservaIdSeq++,
      espacoId: 4,
      usuarioId: null,
      nomeUsuario: 'Estudante Grupo 02',
      emailUsuario: 'grupo02@spotstudy.local',
      identificadorAssento: 'Mesa Externa 01 - Assento B',
      duracaoHoras: 2,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 2),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    // Espaço 5 (2/12 = 17% -> VERDE)
    {
      id: reservaIdSeq++,
      espacoId: 5,
      usuarioId: null,
      nomeUsuario: 'Pesquisador Demo 01',
      emailUsuario: 'pesquisa01@spotstudy.local',
      identificadorAssento: 'Bancada Norte - Posição 05',
      duracaoHoras: 4,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 4),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    {
      id: reservaIdSeq++,
      espacoId: 5,
      usuarioId: null,
      nomeUsuario: 'Pesquisador Demo 02',
      emailUsuario: 'pesquisa02@spotstudy.local',
      identificadorAssento: 'Bancada Sul - Posição 02',
      duracaoHoras: 3,
      status: 'ATIVA',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 3),
      dataHoraCheckIn: null,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
  ];

  const avaliacoes = [
    {
      id: 1,
      espacoId: 1,
      usuarioId: 3,
      autor: 'Estudante Demo 01',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: true,
      comentario: 'Ambiente super silencioso hoje, várias tomadas livres na Bancada A.',
      criadoEm: agora,
    },
    {
      id: 2,
      espacoId: 2,
      usuarioId: 5,
      autor: 'Profissional Remoto 01',
      nivelBarulhoReportado: 'MODERADO',
      percepcaoLotacao: 'MODERADO',
      tomadasDisponiveis: true,
      comentario: 'Música ambiente agradável, bancada dos fundos começando a encher.',
      criadoEm: agora,
    },
    {
      id: 3,
      espacoId: 3,
      usuarioId: null,
      autor: 'Membro Cowork #1',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'LOTADO',
      tomadasDisponiveis: false,
      comentario: 'Dia de evento acadêmico de programação, resta apenas 1 estação livre no momento!',
      criadoEm: agora,
    },
    {
      id: 4,
      espacoId: 4,
      usuarioId: null,
      autor: 'Estudante Grupo 01',
      nivelBarulhoReportado: 'MOVIMENTADO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: false,
      comentario: 'Muitas mesas livres para reunir a equipe, mas venham com bateria carregada.',
      criadoEm: agora,
    },
    {
      id: 5,
      espacoId: 5,
      usuarioId: null,
      autor: 'Pesquisador Demo 01',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: true,
      comentario: 'Wi-Fi batendo mais de 300Mbps e silêncio absoluto.',
      criadoEm: agora,
    },
  ];

  const curtidasAvaliacoes = [
    { id: 1, usuarioId: 4, avaliacaoId: 1, tipo: 'LIKE', criadoEm: agora },
    { id: 2, usuarioId: 5, avaliacaoId: 1, tipo: 'LIKE', criadoEm: agora },
    { id: 3, usuarioId: 3, avaliacaoId: 2, tipo: 'LIKE', criadoEm: agora },
  ];

  const curtidasPerfisUsuarios = [
    { id: 1, autorId: 4, alvoUsuarioId: 3, criadoEm: agora },
  ];

  const curtidasEspacos = [
    { id: 1, usuarioId: 3, espacoId: 1, criadoEm: agora },
    { id: 2, usuarioId: 4, espacoId: 1, criadoEm: agora },
    { id: 3, usuarioId: 5, espacoId: 2, criadoEm: agora },
  ];

  const seguidoresUsuarios = [
    { id: 1, seguidorId: 4, seguidoId: 3, criadoEm: agora },
    { id: 2, seguidorId: 3, seguidoId: 5, criadoEm: agora },
  ];

  const seguidoresEspacos = [
    { id: 1, usuarioId: 3, espacoId: 1, criadoEm: agora },
    { id: 2, usuarioId: 3, espacoId: 5, criadoEm: agora },
    { id: 3, usuarioId: 4, espacoId: 1, criadoEm: agora },
    { id: 4, usuarioId: 4, espacoId: 2, criadoEm: agora },
    { id: 5, usuarioId: 5, espacoId: 2, criadoEm: agora },
  ];

  const amizades = [
    { id: 1, solicitanteId: 3, destinatarioId: 4, status: 'ACEITA', criadoEm: agora, atualizadoEm: agora },
    { id: 2, solicitanteId: 5, destinatarioId: 3, status: 'PENDENTE', criadoEm: agora, atualizadoEm: agora },
  ];

  const comunicadosEspacos = [
    {
      id: 1,
      espacoId: 1,
      autorId: 2,
      titulo: 'Novas réguas de energia na Bancada A',
      conteudo: 'Instalamos tomadas extras com entrada USB-C em todas as posições da Bancada A.',
      fixado: true,
      criadoEm: agora,
    },
    {
      id: 2,
      espacoId: 2,
      autorId: 2,
      titulo: 'Combo Estudo no período da tarde',
      conteudo: 'Das 14h às 18h, estudantes com check-in ativo ganham refil de café coado.',
      fixado: true,
      criadoEm: agora,
    },
  ];

  const notificacoes = [
    {
      id: 1,
      usuarioId: 3,
      tipo: 'AMIZADE_SOLICITACAO',
      titulo: 'Nova solicitação de amizade',
      mensagem: 'Profissional Remoto 01 (@remoto01) quer se conectar com você no SpotStudy.',
      referenciaTipo: 'USUARIO',
      referenciaId: 5,
      lida: false,
      criadoEm: agora,
    },
    {
      id: 2,
      usuarioId: 1,
      tipo: 'VERIFICACAO_CONTA',
      titulo: 'Novo estabelecimento aguardando verificação',
      mensagem: 'Gestor Livraria Horizonte cadastrou "Livraria & Café Horizonte" e aguarda aprovação administrativa.',
      referenciaTipo: 'VERIFICACAO',
      referenciaId: 7,
      lida: false,
      criadoEm: agora,
    },
  ];

  const registrosModeracao = [];
  const registrosModeracaoEspacos = [];

  return {
    usuarios,
    espacos,
    reservas,
    avaliacoes,
    curtidasAvaliacoes,
    curtidasPerfisUsuarios,
    curtidasEspacos,
    seguidoresUsuarios,
    seguidoresEspacos,
    amizades,
    comunicadosEspacos,
    notificacoes,
    registrosModeracao,
    registrosModeracaoEspacos,
    nextIds: {
      usuarios: 8,
      espacos: 7,
      reservas: reservaIdSeq,
      avaliacoes: 6,
      curtidasAvaliacoes: 4,
      curtidasPerfisUsuarios: 2,
      curtidasEspacos: 4,
      seguidoresUsuarios: 3,
      seguidoresEspacos: 6,
      amizades: 3,
      comunicadosEspacos: 3,
      notificacoes: 3,
      registrosModeracao: 1,
      registrosModeracaoEspacos: 1,
    },
  };
}

function criarBancoEmMemoria() {
  let store = criarEstadoInicialSeed();

  function resumoUsuario(u) {
    if (!u) return null;
    return {
      id: u.id,
      nome: u.nome,
      username: u.username,
      papel: u.papel,
      avatarUrl: u.avatarUrl,
      avatarPosX: u.avatarPosX,
      avatarPosY: u.avatarPosY,
      avatarZoom: u.avatarZoom,
      visibilidadePresenca: u.visibilidadePresenca,
      statusConta: u.statusConta,
    };
  }

  function hidratarAvaliacao(av, include) {
    if (!av) return null;
    const copia = { ...av };
    if (include?.usuario) {
      const u = av.usuarioId ? store.usuarios.find((x) => x.id === av.usuarioId) : null;
      copia.usuario = u
        ? include.usuario.select
          ? aplicarSelect(u, include.usuario.select)
          : resumoUsuario(u)
        : null;
    }
    if (include?.espaco) {
      const esp = store.espacos.find((e) => e.id === av.espacoId) || null;
      copia.espaco = esp
        ? include.espaco.select
          ? aplicarSelect(esp, include.espaco.select)
          : { ...esp }
        : null;
    }
    if (include?.reacoes) {
      copia.reacoes = store.curtidasAvaliacoes
        .filter((r) => r.avaliacaoId === av.id)
        .map((r) => ({ ...r }));
    }
    return copia;
  }

  function hidratarEspaco(espaco, include) {
    if (!espaco) return null;
    const copia = { ...espaco };

    if (include?.reservas) {
      let listaReservas = store.reservas.filter((r) => r.espacoId === espaco.id);
      if (include.reservas.where) {
        listaReservas = listaReservas.filter((r) =>
          corresponderFiltroGenerico(r, include.reservas.where)
        );
      }
      listaReservas.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
      copia.reservas = listaReservas.map((r) => ({ ...r }));
    }

    if (include?.avaliacoes) {
      let listaAvaliacoes = store.avaliacoes.filter((av) => av.espacoId === espaco.id);
      listaAvaliacoes.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
      if (include.avaliacoes.take) {
        listaAvaliacoes = listaAvaliacoes.slice(0, include.avaliacoes.take);
      }
      copia.avaliacoes = listaAvaliacoes.map((av) =>
        hidratarAvaliacao(av, include.avaliacoes.include)
      );
    }

    if (include?.curtidas) {
      copia.curtidas = store.curtidasEspacos
        .filter((c) => c.espacoId === espaco.id)
        .map((c) => ({ ...c }));
    }

    if (include?.seguidores) {
      copia.seguidores = store.seguidoresEspacos
        .filter((s) => s.espacoId === espaco.id)
        .map((s) => ({ ...s }));
    }

    if (include?.comunicados) {
      let lista = store.comunicadosEspacos.filter((c) => c.espacoId === espaco.id);
      lista = ordenarLista(lista, include.comunicados.orderBy || [{ fixado: 'desc' }, { criadoEm: 'desc' }]);
      if (include.comunicados.take) lista = lista.slice(0, include.comunicados.take);
      copia.comunicados = lista.map((c) => {
        const item = { ...c };
        if (include.comunicados.include?.autor) {
          const autor = c.autorId ? store.usuarios.find((u) => u.id === c.autorId) : null;
          item.autor = autor
            ? include.comunicados.include.autor.select
              ? aplicarSelect(autor, include.comunicados.include.autor.select)
              : resumoUsuario(autor)
            : null;
        }
        return item;
      });
    }

    if (include?.dono) {
      const dono = espaco.donoId ? store.usuarios.find((u) => u.id === espaco.donoId) : null;
      copia.dono = dono
        ? include.dono.select
          ? aplicarSelect(dono, include.dono.select)
          : {
              ...resumoUsuario(dono),
              email: dono.email,
              emailContato: dono.emailContato,
              statusVerificacao: dono.statusVerificacao,
            }
        : null;
    }

    if (include?.registrosModeracao) {
      let listaMod = store.registrosModeracaoEspacos.filter((m) => m.espacoId === espaco.id);
      listaMod = ordenarLista(listaMod, include.registrosModeracao.orderBy || { criadoEm: 'desc' });
      if (include.registrosModeracao.take) listaMod = listaMod.slice(0, include.registrosModeracao.take);
      copia.registrosModeracao = listaMod.map((m) => ({ ...m }));
    }

    if (include?._count) {
      copia._count = {
        curtidas: store.curtidasEspacos.filter((c) => c.espacoId === espaco.id).length,
        seguidores: store.seguidoresEspacos.filter((s) => s.espacoId === espaco.id).length,
        comunicados: store.comunicadosEspacos.filter((c) => c.espacoId === espaco.id).length,
        reservas: store.reservas.filter((r) => r.espacoId === espaco.id).length,
        avaliacoes: store.avaliacoes.filter((a) => a.espacoId === espaco.id).length,
      };
    }

    return copia;
  }

  function hidratarReserva(reserva, include) {
    if (!reserva) return null;
    const copia = { ...reserva };
    if (include?.espaco) {
      const espaco = store.espacos.find((e) => e.id === reserva.espacoId);
      copia.espaco = espaco
        ? include.espaco.select
          ? aplicarSelect(espaco, include.espaco.select)
          : {
              id: espaco.id,
              nome: espaco.nome,
              tipo: espaco.tipo,
              endereco: espaco.endereco,
              horarioFuncionamento: espaco.horarioFuncionamento,
            }
        : null;
    }
    if (include?.usuario) {
      const u = reserva.usuarioId ? store.usuarios.find((x) => x.id === reserva.usuarioId) : null;
      copia.usuario = u
        ? include.usuario.select
          ? aplicarSelect(u, include.usuario.select)
          : resumoUsuario(u)
        : null;
    }
    return copia;
  }

  function criarModeloGenerico(chaveLista, opcoes = {}) {
    const { chavesCompostas = [], hidratar } = opcoes;

    function extrairWhereComposto(where = {}) {
      const plano = {};
      for (const [k, v] of Object.entries(where)) {
        if (chavesCompostas.includes(k) && v && typeof v === 'object') {
          Object.assign(plano, v);
        } else {
          plano[k] = v;
        }
      }
      return plano;
    }

    function aplicarHidratacao(item, include, select) {
      if (!item) return null;
      const base = hidratar ? hidratar(item, include) : { ...item };
      return select ? aplicarSelect(base, select) : base;
    }

    return {
      async findMany({ where = {}, orderBy, take, include, select } = {}) {
        let lista = store[chaveLista].filter((item) => corresponderFiltroGenerico(item, where));
        lista = ordenarLista(lista, orderBy);
        if (take !== undefined) lista = lista.slice(0, take);
        return lista.map((item) => aplicarHidratacao(item, include, select));
      },

      async findFirst({ where = {}, orderBy, include, select } = {}) {
        let lista = store[chaveLista].filter((item) => corresponderFiltroGenerico(item, where));
        lista = ordenarLista(lista, orderBy);
        return lista.length ? aplicarHidratacao(lista[0], include, select) : null;
      },

      async findUnique({ where = {}, include, select } = {}) {
        const plano = extrairWhereComposto(where);
        const encontrado = store[chaveLista].find((item) => corresponderFiltroGenerico(item, plano));
        return encontrado ? aplicarHidratacao(encontrado, include, select) : null;
      },

      async count({ where = {} } = {}) {
        return store[chaveLista].filter((item) => corresponderFiltroGenerico(item, where)).length;
      },

      async create({ data = {}, include, select } = {}) {
        for (const chaveComp of chavesCompostas) {
          const campos = chaveComp.split('_');
          const duplicado = store[chaveLista].some((item) =>
            campos.every((c) => item[c] === data[c])
          );
          if (duplicado) {
            const err = new Error(`Unique constraint failed on the fields: (${campos.join(', ')})`);
            err.code = 'P2002';
            throw err;
          }
        }
        const agora = new Date();
        const novo = {
          id: store.nextIds[chaveLista]++,
          ...data,
          criadoEm: data.criadoEm || agora,
        };
        if (chaveLista === 'amizades') {
          novo.status = data.status || 'PENDENTE';
          novo.atualizadoEm = agora;
        }
        if (chaveLista === 'notificacoes' && novo.lida === undefined) {
          novo.lida = false;
        }
        if (chaveLista === 'comunicadosEspacos' && novo.fixado === undefined) {
          novo.fixado = true;
        }
        store[chaveLista].push(novo);
        return aplicarHidratacao(novo, include, select);
      },

      async createMany({ data = [] } = {}) {
        let count = 0;
        for (const item of data) {
          await this.create({ data: item });
          count += 1;
        }
        return { count };
      },

      async upsert({ where = {}, update = {}, create = {}, include, select } = {}) {
        const plano = extrairWhereComposto(where);
        const idx = store[chaveLista].findIndex((item) => corresponderFiltroGenerico(item, plano));
        if (idx >= 0) {
          store[chaveLista][idx] = {
            ...store[chaveLista][idx],
            ...update,
            ...(chaveLista === 'amizades' ? { atualizadoEm: new Date() } : {}),
          };
          return aplicarHidratacao(store[chaveLista][idx], include, select);
        }
        return this.create({ data: create, include, select });
      },

      async update({ where = {}, data = {}, include, select } = {}) {
        const plano = extrairWhereComposto(where);
        const idx = store[chaveLista].findIndex((item) => corresponderFiltroGenerico(item, plano));
        if (idx === -1) throw new Error('Registro não encontrado.');
        store[chaveLista][idx] = {
          ...store[chaveLista][idx],
          ...data,
          ...(chaveLista === 'amizades' ? { atualizadoEm: new Date() } : {}),
        };
        return aplicarHidratacao(store[chaveLista][idx], include, select);
      },

      async updateMany({ where = {}, data = {} } = {}) {
        let count = 0;
        store[chaveLista] = store[chaveLista].map((item) => {
          if (corresponderFiltroGenerico(item, where)) {
            count += 1;
            return { ...item, ...data };
          }
          return item;
        });
        return { count };
      },

      async delete({ where = {} } = {}) {
        const plano = extrairWhereComposto(where);
        const idx = store[chaveLista].findIndex((item) => corresponderFiltroGenerico(item, plano));
        if (idx === -1) throw new Error('Registro não encontrado.');
        const [removido] = store[chaveLista].splice(idx, 1);
        return { ...removido };
      },

      async deleteMany({ where = {} } = {}) {
        const antes = store[chaveLista].length;
        if (!where || Object.keys(where).length === 0) {
          store[chaveLista] = [];
          store.nextIds[chaveLista] = 1;
          return { count: antes };
        }
        store[chaveLista] = store[chaveLista].filter((item) => !corresponderFiltroGenerico(item, where));
        return { count: antes - store[chaveLista].length };
      },
    };
  }

  let filaTransacao = Promise.resolve();

  const apiMemoria = {
    async $queryRaw() {
      return [{ '?column?': 1 }];
    },
    async $disconnect() {
      return undefined;
    },
    async $transaction(fnOuOperacoes) {
      const executarIsolado = async () => {
        const snapshot = structuredClone(store);
        const txAninhado = {
          ...apiMemoria,
          async $transaction(fnInterna) {
            if (typeof fnInterna === 'function') {
              return fnInterna(txAninhado);
            }
            return Promise.all(fnInterna);
          },
        };
        try {
          if (typeof fnOuOperacoes === 'function') {
            return await fnOuOperacoes(txAninhado);
          }
          return await Promise.all(fnOuOperacoes);
        } catch (erro) {
          store = snapshot;
          throw erro;
        }
      };

      const proxima = filaTransacao.then(executarIsolado, executarIsolado);
      filaTransacao = proxima.catch(() => {});
      return proxima;
    },

    usuario: {
      async findUnique({ where, select, include } = {}) {
        let encontrado = null;
        if (where?.id !== undefined) {
          encontrado = store.usuarios.find((u) => u.id === Number(where.id)) || null;
        } else if (where?.email !== undefined) {
          const emailAlvo = String(where.email).trim().toLowerCase();
          encontrado =
            store.usuarios.find((u) => u.email.toLowerCase() === emailAlvo) || null;
        } else if (where?.username !== undefined) {
          const userAlvo = String(where.username).trim().toLowerCase();
          encontrado =
            store.usuarios.find((u) => String(u.username || '').toLowerCase() === userAlvo) || null;
        }
        if (!encontrado) return null;
        const base = {
          ...encontrado,
          ...(include?.espacosProprios
            ? {
                espacosProprios: store.espacos
                  .filter((e) => e.donoId === encontrado.id)
                  .map((e) =>
                    include.espacosProprios.select
                      ? aplicarSelect(e, include.espacosProprios.select)
                      : { ...e }
                  ),
              }
            : {}),
          ...(include?._count
            ? {
                _count: {
                  reservas: store.reservas.filter((r) => r.usuarioId === encontrado.id).length,
                  avaliacoes: store.avaliacoes.filter((a) => a.usuarioId === encontrado.id).length,
                  seguidoresUsuarios: store.seguidoresUsuarios.filter((s) => s.seguidoId === encontrado.id).length,
                  seguindoUsuarios: store.seguidoresUsuarios.filter((s) => s.seguidorId === encontrado.id).length,
                  curtidasRecebidas: store.curtidasPerfisUsuarios.filter((c) => c.alvoUsuarioId === encontrado.id).length,
                  espacosSeguidos: store.seguidoresEspacos.filter((s) => s.usuarioId === encontrado.id).length,
                  espacosProprios: store.espacos.filter((e) => e.donoId === encontrado.id).length,
                },
              }
            : {}),
        };
        return select ? aplicarSelect(base, select) : base;
      },

      async findFirst({ where = {}, select } = {}) {
        const encontrado = store.usuarios.find((u) => corresponderFiltroGenerico(u, where)) || null;
        if (!encontrado) return null;
        return select ? aplicarSelect(encontrado, select) : { ...encontrado };
      },

      async findMany({ where = {}, orderBy, take, select, include } = {}) {
        let lista = store.usuarios
          .filter((u) => corresponderFiltroGenerico(u, where))
          .map((u) => ({
            ...u,
            ...(include?.espacosProprios
              ? {
                  espacosProprios: store.espacos
                    .filter((e) => e.donoId === u.id)
                    .map((e) =>
                      include.espacosProprios.select
                        ? aplicarSelect(e, include.espacosProprios.select)
                        : { ...e }
                    ),
                }
              : {}),
            _count: {
              reservas: store.reservas.filter((r) => r.usuarioId === u.id).length,
              avaliacoes: store.avaliacoes.filter((a) => a.usuarioId === u.id).length,
              seguidoresUsuarios: store.seguidoresUsuarios.filter((s) => s.seguidoId === u.id).length,
              seguindoUsuarios: store.seguidoresUsuarios.filter((s) => s.seguidorId === u.id).length,
              curtidasRecebidas: store.curtidasPerfisUsuarios.filter((c) => c.alvoUsuarioId === u.id).length,
              espacosSeguidos: store.seguidoresEspacos.filter((s) => s.usuarioId === u.id).length,
              espacosProprios: store.espacos.filter((e) => e.donoId === u.id).length,
            },
          }));
        lista = ordenarLista(lista, orderBy || { id: 'asc' });
        if (take !== undefined) lista = lista.slice(0, take);
        return select ? lista.map((u) => aplicarSelect(u, select)) : lista;
      },

      async count({ where = {} } = {}) {
        return store.usuarios.filter((u) => corresponderFiltroGenerico(u, where)).length;
      },

      async create({ data } = {}) {
        const emailNormalizado = String(data.email).trim().toLowerCase();
        if (store.usuarios.some((u) => u.email.toLowerCase() === emailNormalizado)) {
          const err = new Error('Unique constraint failed on the fields: (`email`)');
          err.code = 'P2002';
          throw err;
        }
        const usernameNorm = data.username ? String(data.username).trim().toLowerCase() : null;
        if (
          usernameNorm &&
          store.usuarios.some((u) => String(u.username || '').toLowerCase() === usernameNorm)
        ) {
          const err = new Error('Unique constraint failed on the fields: (`username`)');
          err.code = 'P2002';
          throw err;
        }
        const agora = new Date();
        const novo = {
          id: store.nextIds.usuarios++,
          nome: data.nome,
          username: usernameNorm,
          email: emailNormalizado,
          senhaHash: data.senhaHash,
          papel: data.papel || 'USUARIO',
          emailContato: data.emailContato ?? null,
          statusVerificacao: data.statusVerificacao || 'APROVADO',
          verificadoEm: data.verificadoEm ?? null,
          verificadoPorId: data.verificadoPorId ?? null,
          motivoRejeicao: data.motivoRejeicao ?? null,
          bio: data.bio ?? null,
          tagsEstudo: data.tagsEstudo ?? null,
          avatarUrl: data.avatarUrl ?? null,
          avatarPosX: data.avatarPosX ?? 50,
          avatarPosY: data.avatarPosY ?? 50,
          avatarZoom: data.avatarZoom ?? 100,
          bannerUrl: data.bannerUrl ?? null,
          bannerPosX: data.bannerPosX ?? 50,
          bannerPosY: data.bannerPosY ?? 50,
          bannerZoom: data.bannerZoom ?? 100,
          visibilidadePresenca: data.visibilidadePresenca || 'NINGUEM',
          statusConta: data.statusConta || 'ATIVA',
          suspensoAte: data.suspensoAte ?? null,
          motivoPunicao: data.motivoPunicao ?? null,
          punidoPorId: data.punidoPorId ?? null,
          punidoEm: data.punidoEm ?? null,
          criadoEm: agora,
          atualizadoEm: agora,
        };
        store.usuarios.push(novo);
        return { ...novo };
      },

      async update({ where, data } = {}) {
        const idNum = Number(where?.id);
        const idx = store.usuarios.findIndex((u) => u.id === idNum);
        if (idx === -1) throw new Error('Usuário não encontrado.');
        if (data.username !== undefined && data.username !== null) {
          const userNorm = String(data.username).trim().toLowerCase();
          const conflito = store.usuarios.some(
            (u) => u.id !== idNum && String(u.username || '').toLowerCase() === userNorm
          );
          if (conflito) {
            const err = new Error('Unique constraint failed on the fields: (`username`)');
            err.code = 'P2002';
            throw err;
          }
          data = { ...data, username: userNorm };
        }
        store.usuarios[idx] = {
          ...store.usuarios[idx],
          ...data,
          atualizadoEm: new Date(),
        };
        return { ...store.usuarios[idx] };
      },

      async delete({ where } = {}) {
        const idNum = Number(where?.id);
        const idx = store.usuarios.findIndex((u) => u.id === idNum);
        if (idx === -1) throw new Error('Usuário não encontrado.');
        const [removido] = store.usuarios.splice(idx, 1);
        store.reservas = store.reservas.map((r) =>
          r.usuarioId === idNum ? { ...r, usuarioId: null } : r
        );
        store.avaliacoes = store.avaliacoes.map((av) =>
          av.usuarioId === idNum ? { ...av, usuarioId: null } : av
        );
        store.curtidasAvaliacoes = store.curtidasAvaliacoes.filter((c) => c.usuarioId !== idNum);
        store.curtidasPerfisUsuarios = store.curtidasPerfisUsuarios.filter(
          (c) => c.autorId !== idNum && c.alvoUsuarioId !== idNum
        );
        store.curtidasEspacos = store.curtidasEspacos.filter((c) => c.usuarioId !== idNum);
        store.seguidoresUsuarios = store.seguidoresUsuarios.filter(
          (s) => s.seguidorId !== idNum && s.seguidoId !== idNum
        );
        store.seguidoresEspacos = store.seguidoresEspacos.filter((s) => s.usuarioId !== idNum);
        store.amizades = store.amizades.filter(
          (a) => a.solicitanteId !== idNum && a.destinatarioId !== idNum
        );
        store.notificacoes = store.notificacoes.filter((n) => n.usuarioId !== idNum);
        store.registrosModeracao = store.registrosModeracao.filter((m) => m.usuarioAlvoId !== idNum);
        store.espacos = store.espacos.map((e) => (e.donoId === idNum ? { ...e, donoId: null } : e));
        return { ...removido };
      },

      async deleteMany() {
        const count = store.usuarios.length;
        store.usuarios = [];
        store.nextIds.usuarios = 1;
        return { count };
      },
    },

    espaco: {
      async findMany({ where = {}, include, orderBy } = {}) {
        let lista = store.espacos.filter((esp) => corresponderFiltroGenerico(esp, where));
        lista = ordenarLista(lista, orderBy || { id: 'asc' });
        return lista.map((esp) => hidratarEspaco(esp, include));
      },

      async findUnique({ where, include } = {}) {
        const espaco = store.espacos.find((e) => e.id === Number(where?.id));
        return hidratarEspaco(espaco, include);
      },

      async create({ data, include } = {}) {
        const agora = new Date();
        const novo = {
          id: store.nextIds.espacos++,
          donoId: data.donoId ?? null,
          nome: data.nome,
          tipo: data.tipo,
          endereco: data.endereco,
          emailContato: data.emailContato ?? null,
          descricao: data.descricao ?? null,
          regrasLocal: data.regrasLocal ?? null,
          statusModeracao: data.statusModeracao || 'ATIVO',
          suspensoAte: data.suspensoAte ?? null,
          motivoPunicao: data.motivoPunicao ?? null,
          punidoPorId: data.punidoPorId ?? null,
          punidoEm: data.punidoEm ?? null,
          avatarUrl: data.avatarUrl ?? null,
          avatarPosX: data.avatarPosX ?? 50,
          avatarPosY: data.avatarPosY ?? 50,
          avatarZoom: data.avatarZoom ?? 100,
          bannerUrl: data.bannerUrl ?? null,
          bannerPosX: data.bannerPosX ?? 50,
          bannerPosY: data.bannerPosY ?? 50,
          bannerZoom: data.bannerZoom ?? 100,
          capacidadeTotal: data.capacidadeTotal,
          temTomadas: Boolean(data.temTomadas),
          wifiRapido: Boolean(data.wifiRapido),
          nivelSilencioPadrao: data.nivelSilencioPadrao || 'SILENCIOSO',
          consumoMinimo: Boolean(data.consumoMinimo),
          valorConsumoMinimo: data.valorConsumoMinimo ?? null,
          horarioFuncionamento: data.horarioFuncionamento,
          criadoEm: agora,
          atualizadoEm: agora,
        };
        store.espacos.push(novo);

        if (Array.isArray(data.reservas?.create)) {
          data.reservas.create.forEach((r) => {
            store.reservas.push({
              id: store.nextIds.reservas++,
              espacoId: novo.id,
              usuarioId: r.usuarioId ?? null,
              nomeUsuario: r.nomeUsuario,
              emailUsuario: r.emailUsuario,
              identificadorAssento: r.identificadorAssento,
              duracaoHoras: r.duracaoHoras,
              status: r.status || 'ATIVA',
              dataHoraInicio: r.dataHoraInicio || agora,
              dataHoraFimPrevista: r.dataHoraFimPrevista,
              dataHoraCheckIn: r.dataHoraCheckIn || null,
              dataHoraCheckOut: r.dataHoraCheckOut || null,
              criadoEm: agora,
            });
          });
        }

        if (Array.isArray(data.avaliacoes?.create)) {
          data.avaliacoes.create.forEach((av) => {
            store.avaliacoes.push({
              id: store.nextIds.avaliacoes++,
              espacoId: novo.id,
              usuarioId: av.usuarioId ?? null,
              autor: av.autor || 'Estudante Anônimo',
              nivelBarulhoReportado: av.nivelBarulhoReportado,
              percepcaoLotacao: av.percepcaoLotacao,
              tomadasDisponiveis: Boolean(av.tomadasDisponiveis),
              comentario: av.comentario ?? null,
              criadoEm: agora,
            });
          });
        }

        return hidratarEspaco(novo, include);
      },

      async update({ where, data, include } = {}) {
        const idx = store.espacos.findIndex((e) => e.id === Number(where?.id));
        if (idx === -1) throw new Error('Espaço não encontrado.');
        store.espacos[idx] = {
          ...store.espacos[idx],
          ...data,
          atualizadoEm: new Date(),
        };
        return hidratarEspaco(store.espacos[idx], include);
      },

      async updateMany({ where = {}, data = {} } = {}) {
        let count = 0;
        const agora = new Date();
        store.espacos = store.espacos.map((e) => {
          if (corresponderFiltroGenerico(e, where)) {
            count += 1;
            return { ...e, ...data, atualizadoEm: agora };
          }
          return e;
        });
        return { count };
      },

      async delete({ where } = {}) {
        const idNum = Number(where?.id);
        const idx = store.espacos.findIndex((e) => e.id === idNum);
        if (idx === -1) throw new Error('Espaço não encontrado.');
        const [removido] = store.espacos.splice(idx, 1);
        store.reservas = store.reservas.filter((r) => r.espacoId !== idNum);
        const avIds = new Set(store.avaliacoes.filter((a) => a.espacoId === idNum).map((a) => a.id));
        store.avaliacoes = store.avaliacoes.filter((av) => av.espacoId !== idNum);
        store.curtidasAvaliacoes = store.curtidasAvaliacoes.filter((c) => !avIds.has(c.avaliacaoId));
        store.curtidasEspacos = store.curtidasEspacos.filter((c) => c.espacoId !== idNum);
        store.seguidoresEspacos = store.seguidoresEspacos.filter((s) => s.espacoId !== idNum);
        store.comunicadosEspacos = store.comunicadosEspacos.filter((c) => c.espacoId !== idNum);
        store.registrosModeracaoEspacos = store.registrosModeracaoEspacos.filter((m) => m.espacoId !== idNum);
        return { ...removido };
      },

      async deleteMany() {
        const count = store.espacos.length;
        store.espacos = [];
        store.nextIds.espacos = 1;
        return { count };
      },
    },

    reserva: {
      async findMany({ where = {}, include, take = 50, orderBy } = {}) {
        let lista = store.reservas.filter((r) => corresponderFiltroGenerico(r, where));
        lista = ordenarLista(lista, orderBy || { criadoEm: 'desc' });
        return lista.slice(0, take).map((r) => hidratarReserva(r, include));
      },

      async findFirst({ where = {}, include, orderBy } = {}) {
        let lista = store.reservas.filter((r) => corresponderFiltroGenerico(r, where));
        lista = ordenarLista(lista, orderBy || { criadoEm: 'desc' });
        return lista.length ? hidratarReserva(lista[0], include) : null;
      },

      async findUnique({ where, include } = {}) {
        const reserva = store.reservas.find((r) => r.id === Number(where?.id));
        return hidratarReserva(reserva, include);
      },

      async count({ where = {} } = {}) {
        return store.reservas.filter((r) => corresponderFiltroGenerico(r, where)).length;
      },

      async create({ data, include } = {}) {
        const statusNovo = data.status || 'ATIVA';
        if (statusNovo === 'ATIVA' || statusNovo === 'EM_ANDAMENTO') {
          const assentoNormalizado = String(data.identificadorAssento || '')
            .trim()
            .toLowerCase();
          const conflito = store.reservas.some(
            (r) =>
              r.espacoId === data.espacoId &&
              (r.status === 'ATIVA' || r.status === 'EM_ANDAMENTO') &&
              String(r.identificadorAssento || '')
                .trim()
                .toLowerCase() === assentoNormalizado
          );
          if (conflito) {
            const err = new Error(
              'Unique constraint failed on the constraint: `idx_reservas_assento_ativo_unico`'
            );
            err.code = 'P2002';
            throw err;
          }
        }

        const nova = {
          id: store.nextIds.reservas++,
          espacoId: data.espacoId,
          usuarioId: data.usuarioId ?? null,
          nomeUsuario: data.nomeUsuario,
          emailUsuario: data.emailUsuario,
          identificadorAssento: data.identificadorAssento,
          duracaoHoras: data.duracaoHoras,
          status: statusNovo,
          dataHoraInicio: data.dataHoraInicio || new Date(),
          dataHoraFimPrevista: data.dataHoraFimPrevista,
          dataHoraCheckIn: data.dataHoraCheckIn || null,
          dataHoraCheckOut: data.dataHoraCheckOut || null,
          criadoEm: new Date(),
        };
        store.reservas.push(nova);
        return hidratarReserva(nova, include);
      },

      async update({ where, data, include } = {}) {
        const idx = store.reservas.findIndex((r) => r.id === Number(where?.id));
        if (idx === -1) throw new Error('Reserva não encontrada.');
        store.reservas[idx] = {
          ...store.reservas[idx],
          ...data,
        };
        return hidratarReserva(store.reservas[idx], include);
      },

      async updateMany({ where = {}, data = {} } = {}) {
        let count = 0;
        store.reservas = store.reservas.map((r) => {
          if (corresponderFiltroGenerico(r, where)) {
            count += 1;
            return { ...r, ...data };
          }
          return r;
        });
        return { count };
      },

      async delete({ where } = {}) {
        const idNum = Number(where?.id);
        const idx = store.reservas.findIndex((r) => r.id === idNum);
        if (idx === -1) throw new Error('Reserva não encontrada.');
        const [removida] = store.reservas.splice(idx, 1);
        return { ...removida };
      },

      async deleteMany() {
        const count = store.reservas.length;
        store.reservas = [];
        store.nextIds.reservas = 1;
        return { count };
      },
    },

    avaliacaoCrowdsourcing: {
      async findMany({ where = {}, take = 30, orderBy, include } = {}) {
        let lista = store.avaliacoes.filter((av) => corresponderFiltroGenerico(av, where));
        lista = ordenarLista(lista, orderBy || { criadoEm: 'desc' });
        return lista.slice(0, take).map((av) => hidratarAvaliacao(av, include));
      },

      async findUnique({ where, include } = {}) {
        const av = store.avaliacoes.find((a) => a.id === Number(where?.id));
        return hidratarAvaliacao(av, include);
      },

      async count({ where = {} } = {}) {
        return store.avaliacoes.filter((av) => corresponderFiltroGenerico(av, where)).length;
      },

      async create({ data, include } = {}) {
        const nova = {
          id: store.nextIds.avaliacoes++,
          espacoId: data.espacoId,
          usuarioId: data.usuarioId ?? null,
          autor: data.autor || 'Estudante Anônimo',
          nivelBarulhoReportado: data.nivelBarulhoReportado,
          percepcaoLotacao: data.percepcaoLotacao,
          tomadasDisponiveis: Boolean(data.tomadasDisponiveis),
          comentario: data.comentario ?? null,
          criadoEm: new Date(),
        };
        store.avaliacoes.push(nova);
        return hidratarAvaliacao(nova, include);
      },

      async delete({ where } = {}) {
        const idNum = Number(where?.id);
        const idx = store.avaliacoes.findIndex((av) => av.id === idNum);
        if (idx === -1) throw new Error('Avaliação não encontrada.');
        const [removida] = store.avaliacoes.splice(idx, 1);
        store.curtidasAvaliacoes = store.curtidasAvaliacoes.filter((c) => c.avaliacaoId !== idNum);
        return { ...removida };
      },

      async deleteMany() {
        const count = store.avaliacoes.length;
        store.avaliacoes = [];
        store.nextIds.avaliacoes = 1;
        return { count };
      },
    },

    curtidaAvaliacao: criarModeloGenerico('curtidasAvaliacoes', {
      chavesCompostas: ['usuarioId_avaliacaoId'],
    }),

    curtidaPerfilUsuario: criarModeloGenerico('curtidasPerfisUsuarios', {
      chavesCompostas: ['autorId_alvoUsuarioId'],
    }),

    curtidaEspaco: criarModeloGenerico('curtidasEspacos', {
      chavesCompostas: ['usuarioId_espacoId'],
    }),

    seguidorUsuario: criarModeloGenerico('seguidoresUsuarios', {
      chavesCompostas: ['seguidorId_seguidoId'],
      hidratar: (item, include) => {
        const copia = { ...item };
        if (include?.seguidor) {
          const u = store.usuarios.find((x) => x.id === item.seguidorId);
          copia.seguidor = u
            ? include.seguidor.select
              ? aplicarSelect(u, include.seguidor.select)
              : resumoUsuario(u)
            : null;
        }
        if (include?.seguido) {
          const u = store.usuarios.find((x) => x.id === item.seguidoId);
          copia.seguido = u
            ? include.seguido.select
              ? aplicarSelect(u, include.seguido.select)
              : resumoUsuario(u)
            : null;
        }
        return copia;
      },
    }),

    seguidorEspaco: criarModeloGenerico('seguidoresEspacos', {
      chavesCompostas: ['usuarioId_espacoId'],
      hidratar: (item, include) => {
        const copia = { ...item };
        if (include?.espaco) {
          const e = store.espacos.find((x) => x.id === item.espacoId);
          copia.espaco = e
            ? include.espaco.select
              ? aplicarSelect(e, include.espaco.select)
              : { ...e }
            : null;
        }
        if (include?.usuario) {
          const u = store.usuarios.find((x) => x.id === item.usuarioId);
          copia.usuario = u
            ? include.usuario.select
              ? aplicarSelect(u, include.usuario.select)
              : resumoUsuario(u)
            : null;
        }
        return copia;
      },
    }),

    amizade: criarModeloGenerico('amizades', {
      chavesCompostas: ['solicitanteId_destinatarioId'],
      hidratar: (item, include) => {
        const copia = { ...item };
        if (include?.solicitante) {
          const u = store.usuarios.find((x) => x.id === item.solicitanteId);
          copia.solicitante = u
            ? include.solicitante.select
              ? aplicarSelect(u, include.solicitante.select)
              : resumoUsuario(u)
            : null;
        }
        if (include?.destinatario) {
          const u = store.usuarios.find((x) => x.id === item.destinatarioId);
          copia.destinatario = u
            ? include.destinatario.select
              ? aplicarSelect(u, include.destinatario.select)
              : resumoUsuario(u)
            : null;
        }
        return copia;
      },
    }),

    comunicadoEspaco: criarModeloGenerico('comunicadosEspacos', {
      hidratar: (item, include) => {
        const copia = { ...item };
        if (include?.autor) {
          const u = item.autorId ? store.usuarios.find((x) => x.id === item.autorId) : null;
          copia.autor = u
            ? include.autor.select
              ? aplicarSelect(u, include.autor.select)
              : resumoUsuario(u)
            : null;
        }
        if (include?.espaco) {
          const e = store.espacos.find((x) => x.id === item.espacoId);
          copia.espaco = e
            ? include.espaco.select
              ? aplicarSelect(e, include.espaco.select)
              : { ...e }
            : null;
        }
        return copia;
      },
    }),

    notificacao: criarModeloGenerico('notificacoes'),

    registroModeracao: criarModeloGenerico('registrosModeracao', {
      hidratar: (item, include) => {
        const copia = { ...item };
        if (include?.admin) {
          const u = item.adminId ? store.usuarios.find((x) => x.id === item.adminId) : null;
          copia.admin = u
            ? include.admin.select
              ? aplicarSelect(u, include.admin.select)
              : resumoUsuario(u)
            : null;
        }
        if (include?.usuarioAlvo) {
          const u = store.usuarios.find((x) => x.id === item.usuarioAlvoId);
          copia.usuarioAlvo = u
            ? include.usuarioAlvo.select
              ? aplicarSelect(u, include.usuarioAlvo.select)
              : resumoUsuario(u)
            : null;
        }
        return copia;
      },
    }),

    registroModeracaoEspaco: criarModeloGenerico('registrosModeracaoEspacos', {
      hidratar: (item, include) => {
        const copia = { ...item };
        if (include?.admin) {
          const u = item.adminId ? store.usuarios.find((x) => x.id === item.adminId) : null;
          copia.admin = u
            ? include.admin.select
              ? aplicarSelect(u, include.admin.select)
              : resumoUsuario(u)
            : null;
        }
        if (include?.espaco) {
          const e = store.espacos.find((x) => x.id === item.espacoId);
          copia.espaco = e
            ? include.espaco.select
              ? aplicarSelect(e, include.espaco.select)
              : { ...e }
            : null;
        }
        return copia;
      },
    }),
  };

  return apiMemoria;
}

module.exports = { criarBancoEmMemoria };
