const prisma = require('../src/lib/prisma');
const { gerarHashSenha } = require('../src/lib/seguranca');

/**
 * Helper para adicionar horas a uma data base
 * @param {Date} dataBase
 * @param {number} horas
 * @returns {Date}
 */
function adicionarHoras(dataBase, horas) {
  return new Date(dataBase.getTime() + horas * 60 * 60 * 1000);
}

async function main() {
  console.log('[SEED] Iniciando seed do banco de dados (SpotStudy)...');

  // Limpeza idempotente respeitando rigorosamente a ordem das chaves estrangeiras
  await prisma.notificacao.deleteMany();
  await prisma.registroModeracaoEspaco.deleteMany();
  await prisma.registroModeracao.deleteMany();
  await prisma.comunicadoEspaco.deleteMany();
  await prisma.curtidaAvaliacao.deleteMany();
  await prisma.curtidaPerfilUsuario.deleteMany();
  await prisma.curtidaEspaco.deleteMany();
  await prisma.seguidorUsuario.deleteMany();
  await prisma.seguidorEspaco.deleteMany();
  await prisma.amizade.deleteMany();
  await prisma.avaliacaoCrowdsourcing.deleteMany();
  await prisma.reserva.deleteMany();
  await prisma.espaco.deleteMany();
  await prisma.usuario.deleteMany();

  // Reinicia as sequências de auto-incremento no PostgreSQL para manter IDs determinísticos
  await prisma.$queryRaw`SELECT
    setval(pg_get_serial_sequence('usuarios', 'id'), 1, false),
    setval(pg_get_serial_sequence('espacos', 'id'), 1, false),
    setval(pg_get_serial_sequence('reservas', 'id'), 1, false),
    setval(pg_get_serial_sequence('avaliacoes_crowdsourcing', 'id'), 1, false),
    setval(pg_get_serial_sequence('curtidas_avaliacoes', 'id'), 1, false),
    setval(pg_get_serial_sequence('curtidas_perfis_usuarios', 'id'), 1, false),
    setval(pg_get_serial_sequence('curtidas_espacos', 'id'), 1, false),
    setval(pg_get_serial_sequence('seguidores_usuarios', 'id'), 1, false),
    setval(pg_get_serial_sequence('seguidores_espacos', 'id'), 1, false),
    setval(pg_get_serial_sequence('amizades', 'id'), 1, false),
    setval(pg_get_serial_sequence('comunicados_espacos', 'id'), 1, false),
    setval(pg_get_serial_sequence('notificacoes', 'id'), 1, false),
    setval(pg_get_serial_sequence('registros_moderacao', 'id'), 1, false),
    setval(pg_get_serial_sequence('registros_moderacao_espacos', 'id'), 1, false)`;

  // ==========================================================================
  // 0. USUÁRIOS E ADMINISTRADORES PRÉ-POPULADOS (RN05 & RN10)
  // ==========================================================================
  const hashAdmin = gerarHashSenha('Admin@123');
  const hashAluno = gerarHashSenha('Aluno@123');
  const hashDono = gerarHashSenha('Dono@123');

  const adminPrincipal = await prisma.usuario.create({
    data: {
      nome: 'Administrador Principal',
      username: 'admin',
      email: 'admin@spotstudy.local',
      senhaHash: hashAdmin,
      papel: 'ADMIN',
      bio: 'Administração geral da plataforma SpotStudy, moderação comunitária e gestão de espaços parceiros.',
      tagsEstudo: 'Gestão,Moderação,Comunidade',
      visibilidadePresenca: 'NINGUEM',
    },
  });

  const gestorEspacos = await prisma.usuario.create({
    data: {
      nome: 'Gestor de Espaços',
      username: 'gestor',
      email: 'gestor@spotstudy.local',
      senhaHash: hashAdmin,
      papel: 'ADMIN',
      bio: 'Curadoria de bibliotecas, cafeterias e coworkings parceiros com atualizações oficiais.',
      tagsEstudo: 'Infraestrutura,Coworking,Curadoria',
      visibilidadePresenca: 'NINGUEM',
    },
  });

  const estudante01 = await prisma.usuario.create({
    data: {
      nome: 'Estudante Demo 01',
      username: 'estudante01',
      email: 'estudante01@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      bio: 'Estudante focado em algoritmos, arquitetura de software e sessões de leitura em ambientes silenciosos.',
      tagsEstudo: 'Computação,Foco Silencioso,Pesquisa',
      visibilidadePresenca: 'AMIGOS',
    },
  });

  const estudante02 = await prisma.usuario.create({
    data: {
      nome: 'Estudante Demo 02',
      username: 'estudante02',
      email: 'estudante02@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      bio: 'Organizando revisões em grupo e projetos práticos entre bibliotecas e cafeterias com bom Wi-Fi.',
      tagsEstudo: 'Projetos,Café & Código,Leitura',
      visibilidadePresenca: 'PUBLICO',
    },
  });

  const remoto01 = await prisma.usuario.create({
    data: {
      nome: 'Profissional Remoto 01',
      username: 'remoto01',
      email: 'remoto01@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      bio: 'Trabalho remoto com foco em produtividade, bancadas ergonômicas e cafés especiais.',
      tagsEstudo: 'Trabalho Remoto,Coworking,Café Especial',
      visibilidadePresenca: 'AMIGOS',
    },
  });

  const agora = new Date();

  const donoCafe = await prisma.usuario.create({
    data: {
      nome: 'Gestor Café & Código',
      username: 'dono_cafecodigo',
      email: 'dono01@spotstudy.local',
      emailContato: 'contato@cafecodigo.spotstudy.local',
      senhaHash: hashDono,
      papel: 'DONO',
      statusVerificacao: 'APROVADO',
      verificadoPorId: adminPrincipal.id,
      verificadoEm: agora,
      bio: 'Responsável pela cafeteria parceira Café & Código Estação, mantendo bancadas eletrificadas e cafés especiais.',
      tagsEstudo: 'Cafeteria Parceira,Estabelecimento,Wi-Fi Fibra',
      visibilidadePresenca: 'NINGUEM',
    },
  });

  const donoPendente = await prisma.usuario.create({
    data: {
      nome: 'Gestor Livraria Horizonte',
      username: 'dono_horizonte',
      email: 'pendente.loja@spotstudy.local',
      emailContato: 'contato@livrariahorizonte.spotstudy.local',
      senhaHash: hashDono,
      papel: 'DONO',
      statusVerificacao: 'PENDENTE',
      bio: 'Solicitação de cadastro de estabelecimento parceiro aguardando verificação da administração.',
      tagsEstudo: 'Livraria,Estabelecimento',
      visibilidadePresenca: 'NINGUEM',
    },
  });

  // ==========================================================================
  // 1. ESPAÇO VERDE (< 60% ocupação): Biblioteca Central Acadêmica (3/10 = 30%)
  // ==========================================================================
  const bibliotecaCentral = await prisma.espaco.create({
    data: {
      nome: 'Biblioteca Central Acadêmica',
      tipo: 'BIBLIOTECA',
      endereco: 'Av. das Universidades, 100 - Setor Acadêmico',
      emailContato: 'contato@bibliotecacentral.spotstudy.local',
      descricao:
        'Amplo espaço acadêmico com cabines individuais e bancadas coletivas eletrificadas, ideal para estudo focado e pesquisa.',
      regrasLocal: 'Silêncio absoluto nas cabines; garrafas com tampa permitidas; check-in em até 30 min.',
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '08:00 às 22:00',
      reservas: {
        create: [
          {
            usuarioId: estudante01.id,
            nomeUsuario: estudante01.nome,
            emailUsuario: estudante01.email,
            identificadorAssento: 'Bancada A - Assento 01',
            duracaoHoras: 3,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 3),
            dataHoraCheckIn: agora,
          },
          {
            usuarioId: estudante02.id,
            nomeUsuario: estudante02.nome,
            emailUsuario: estudante02.email,
            identificadorAssento: 'Bancada A - Assento 02',
            duracaoHoras: 2,
            status: 'ATIVA',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
          },
          {
            nomeUsuario: 'Estudante Demo 03',
            emailUsuario: 'estudante03@spotstudy.local',
            identificadorAssento: 'Cabine Individual 04',
            duracaoHoras: 4,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 4),
            dataHoraCheckIn: agora,
          },
        ],
      },
      avaliacoes: {
        create: [
          {
            usuarioId: estudante01.id,
            autor: estudante01.nome,
            nivelBarulhoReportado: 'SILENCIOSO',
            percepcaoLotacao: 'VAZIO',
            tomadasDisponiveis: true,
            comentario: 'Ambiente super silencioso hoje, várias tomadas livres na Bancada A.',
          },
        ],
      },
    },
    include: { avaliacoes: true },
  });

  // ==========================================================================
  // 2. ESPAÇO AMARELO (60% a 89%): Café & Código Estação (7/10 = 70%)
  // ==========================================================================
  const cafeCodigo = await prisma.espaco.create({
    data: {
      donoId: donoCafe.id,
      nome: 'Café & Código Estação',
      tipo: 'CAFETERIA',
      endereco: 'Rua dos Ipês, 210 - Setor Central',
      emailContato: 'contato@cafecodigo.spotstudy.local',
      descricao:
        'Cafeteria parceira com cafés especiais, internet fibra 600Mbps e bancada ergonômica nos fundos para estudantes e profissionais.',
      regrasLocal: 'Consumo mínimo de R$ 18,00 por bloco; uso de fones obrigatório para chamadas.',
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'MODERADO',
      consumoMinimo: true,
      valorConsumoMinimo: 18.0,
      horarioFuncionamento: '09:00 às 20:00',
      reservas: {
        create: [
          {
            usuarioId: remoto01.id,
            nomeUsuario: remoto01.nome,
            emailUsuario: remoto01.email,
            identificadorAssento: 'Bancada Fundos - Posição 01',
            duracaoHoras: 4,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 4),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Usuário Estudo 02',
            emailUsuario: 'usuario02@spotstudy.local',
            identificadorAssento: 'Bancada Fundos - Posição 02',
            duracaoHoras: 3,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 3),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Usuário Estudo 03',
            emailUsuario: 'usuario03@spotstudy.local',
            identificadorAssento: 'Bancada Fundos - Posição 03',
            duracaoHoras: 2,
            status: 'ATIVA',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
          },
          {
            nomeUsuario: 'Profissional Remoto 02',
            emailUsuario: 'remoto02@spotstudy.local',
            identificadorAssento: 'Mesa Compartilhada B - Assento 01',
            duracaoHoras: 3,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 3),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Usuário Estudo 05',
            emailUsuario: 'usuario05@spotstudy.local',
            identificadorAssento: 'Mesa Compartilhada B - Assento 02',
            duracaoHoras: 2,
            status: 'ATIVA',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
          },
          {
            nomeUsuario: 'Usuário Estudo 06',
            emailUsuario: 'usuario06@spotstudy.local',
            identificadorAssento: 'Balcão Janela - Assento 01',
            duracaoHoras: 4,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 4),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Usuário Estudo 07',
            emailUsuario: 'usuario07@spotstudy.local',
            identificadorAssento: 'Balcão Janela - Assento 02',
            duracaoHoras: 2,
            status: 'ATIVA',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
          },
        ],
      },
      avaliacoes: {
        create: [
          {
            usuarioId: remoto01.id,
            autor: remoto01.nome,
            nivelBarulhoReportado: 'MODERADO',
            percepcaoLotacao: 'MODERADO',
            tomadasDisponiveis: true,
            comentario: 'Música ambiente agradável, bancada dos fundos começando a encher.',
          },
        ],
      },
    },
    include: { avaliacoes: true },
  });

  // ==========================================================================
  // 3. ESPAÇO VERMELHO (>= 90%): Hub Criativo Coworking (9/10 = 90%)
  // ==========================================================================
  const hubCoworking = await prisma.espaco.create({
    data: {
      nome: 'Hub Criativo Coworking',
      tipo: 'COWORKING',
      endereco: 'Av. da Inovação, 68 - Polo Tecnológico',
      descricao:
        'Espaço de inovação e coworking com cadeiras ergonômicas, monitores extras e internet redundante de altíssima velocidade.',
      regrasLocal: 'Cabines acústicas para reuniões por ordem de chegada; água e café filtrado inclusos.',
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '08:00 às 21:00',
      reservas: {
        create: Array.from({ length: 9 }, (_, index) => ({
          nomeUsuario: `Membro Cowork #${index + 1}`,
          emailUsuario: `membro${index + 1}@spotstudy.local`,
          identificadorAssento: `Estação HotDesk 0${index + 1}`,
          duracaoHoras: (index % 3) + 2,
          status: index < 7 ? 'EM_ANDAMENTO' : 'ATIVA',
          dataHoraInicio: agora,
          dataHoraFimPrevista: adicionarHoras(agora, (index % 3) + 2),
          dataHoraCheckIn: index < 7 ? agora : null,
        })),
      },
      avaliacoes: {
        create: [
          {
            autor: 'Membro Cowork #1',
            nivelBarulhoReportado: 'SILENCIOSO',
            percepcaoLotacao: 'LOTADO',
            tomadasDisponiveis: false,
            comentario: 'Dia de evento acadêmico de programação, resta apenas 1 estação livre no momento!',
          },
        ],
      },
    },
  });

  // ==========================================================================
  // 4. ESPAÇO VERDE (Movimentado / Sem Wi-Fi Rápido): Bistrô & Leitura do Parque (2/8 = 25%)
  // ==========================================================================
  const bistroParque = await prisma.espaco.create({
    data: {
      nome: 'Bistrô & Leitura do Parque',
      tipo: 'CAFETERIA',
      endereco: 'Alameda Central, 45 - Setor Sul',
      descricao:
        'Ambiente descontraído ótimo para trabalhos em grupo e discussões de projetos acadêmicos.',
      regrasLocal: 'Ideal para estudos em dupla ou grupo; área externa arborizada.',
      capacidadeTotal: 8,
      temTomadas: false,
      wifiRapido: false,
      nivelSilencioPadrao: 'MOVIMENTADO',
      consumoMinimo: true,
      valorConsumoMinimo: 12.0,
      horarioFuncionamento: '10:00 às 19:30',
      reservas: {
        create: [
          {
            nomeUsuario: 'Estudante Grupo 01',
            emailUsuario: 'grupo01@spotstudy.local',
            identificadorAssento: 'Mesa Externa 01 - Assento A',
            duracaoHoras: 2,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Estudante Grupo 02',
            emailUsuario: 'grupo02@spotstudy.local',
            identificadorAssento: 'Mesa Externa 01 - Assento B',
            duracaoHoras: 2,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
            dataHoraCheckIn: agora,
          },
        ],
      },
      avaliacoes: {
        create: [
          {
            autor: 'Estudante Grupo 01',
            nivelBarulhoReportado: 'MOVIMENTADO',
            percepcaoLotacao: 'VAZIO',
            tomadasDisponiveis: false,
            comentario: 'Muitas mesas livres para reunir a equipe, mas venham com bateria carregada.',
          },
        ],
      },
    },
  });

  // ==========================================================================
  // 5. ESPAÇO VERDE: Sala de Estudos & Pesquisa - Bloco B (2/12 = 17%)
  // ==========================================================================
  const labBlocoB = await prisma.espaco.create({
    data: {
      nome: 'Sala de Estudos & Pesquisa - Bloco B',
      tipo: 'BIBLIOTECA',
      endereco: 'Setor Acadêmico Norte - Bloco B, 2º Andar',
      emailContato: 'contato@blocob.spotstudy.local',
      descricao:
        'Sala climatizada exclusiva para programação, leitura técnica e preparação de artigos científicos.',
      regrasLocal: 'Ambiente de foco intenso; mantenha celulares no silencioso.',
      capacidadeTotal: 12,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '07:30 às 22:30',
      reservas: {
        create: [
          {
            nomeUsuario: 'Pesquisador Demo 01',
            emailUsuario: 'pesquisa01@spotstudy.local',
            identificadorAssento: 'Bancada Norte - Posição 05',
            duracaoHoras: 4,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 4),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Pesquisador Demo 02',
            emailUsuario: 'pesquisa02@spotstudy.local',
            identificadorAssento: 'Bancada Sul - Posição 02',
            duracaoHoras: 3,
            status: 'ATIVA',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 3),
          },
        ],
      },
      avaliacoes: {
        create: [
          {
            autor: 'Pesquisador Demo 01',
            nivelBarulhoReportado: 'SILENCIOSO',
            percepcaoLotacao: 'VAZIO',
            tomadasDisponiveis: true,
            comentario: 'Wi-Fi batendo mais de 300Mbps e silêncio absoluto.',
          },
        ],
      },
    },
  });

  // ==========================================================================
  // 5B. ESTABELECIMENTO PENDENTE DE VERIFICAÇÃO ADMIN (DEMO RN13)
  // ==========================================================================
  const livrariaPendente = await prisma.espaco.create({
    data: {
      donoId: donoPendente.id,
      nome: 'Livraria & Café Horizonte',
      tipo: 'CAFETERIA',
      endereco: 'Rua das Acácias, 88 - Setor Leste',
      emailContato: 'contato@livrariahorizonte.spotstudy.local',
      descricao:
        'Livraria independente com mezanino silencioso, tomadas em todas as mesas e café coado.',
      regrasLocal: 'Ambiente de leitura tranquila; consumo opcional na área do mezanino.',
      statusModeracao: 'PENDENTE_VERIFICACAO',
      capacidadeTotal: 14,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '09:00 às 21:00',
    },
  });

  // ==========================================================================
  // 6. CAMADA SOCIAL, COMUNICADOS E NOTIFICAÇÕES DEMO (RN10, RN11 & RN12)
  // ==========================================================================
  await prisma.amizade.create({
    data: {
      solicitanteId: estudante01.id,
      destinatarioId: estudante02.id,
      status: 'ACEITA',
    },
  });

  await prisma.amizade.create({
    data: {
      solicitanteId: remoto01.id,
      destinatarioId: estudante01.id,
      status: 'PENDENTE',
    },
  });

  await prisma.seguidorUsuario.create({
    data: { seguidorId: estudante02.id, seguidoId: estudante01.id },
  });
  await prisma.seguidorUsuario.create({
    data: { seguidorId: estudante01.id, seguidoId: remoto01.id },
  });

  await prisma.curtidaPerfilUsuario.create({
    data: { autorId: estudante02.id, alvoUsuarioId: estudante01.id },
  });

  await prisma.seguidorEspaco.create({
    data: { usuarioId: estudante01.id, espacoId: bibliotecaCentral.id },
  });
  await prisma.seguidorEspaco.create({
    data: { usuarioId: estudante01.id, espacoId: labBlocoB.id },
  });
  await prisma.seguidorEspaco.create({
    data: { usuarioId: estudante02.id, espacoId: bibliotecaCentral.id },
  });
  await prisma.seguidorEspaco.create({
    data: { usuarioId: estudante02.id, espacoId: cafeCodigo.id },
  });
  await prisma.seguidorEspaco.create({
    data: { usuarioId: remoto01.id, espacoId: cafeCodigo.id },
  });

  await prisma.curtidaEspaco.create({
    data: { usuarioId: estudante01.id, espacoId: bibliotecaCentral.id },
  });
  await prisma.curtidaEspaco.create({
    data: { usuarioId: estudante02.id, espacoId: bibliotecaCentral.id },
  });
  await prisma.curtidaEspaco.create({
    data: { usuarioId: remoto01.id, espacoId: cafeCodigo.id },
  });

  const avaliacaoBib = bibliotecaCentral.avaliacoes?.[0];
  const avaliacaoCafe = cafeCodigo.avaliacoes?.[0];
  if (avaliacaoBib) {
    await prisma.curtidaAvaliacao.create({
      data: { usuarioId: estudante02.id, avaliacaoId: avaliacaoBib.id, tipo: 'LIKE' },
    });
    await prisma.curtidaAvaliacao.create({
      data: { usuarioId: remoto01.id, avaliacaoId: avaliacaoBib.id, tipo: 'LIKE' },
    });
  }
  if (avaliacaoCafe) {
    await prisma.curtidaAvaliacao.create({
      data: { usuarioId: estudante01.id, avaliacaoId: avaliacaoCafe.id, tipo: 'LIKE' },
    });
  }

  await prisma.comunicadoEspaco.create({
    data: {
      espacoId: bibliotecaCentral.id,
      autorId: gestorEspacos.id,
      titulo: 'Novas réguas de energia na Bancada A',
      conteudo: 'Instalamos tomadas extras com entrada USB-C em todas as posições da Bancada A.',
      fixado: true,
    },
  });

  await prisma.comunicadoEspaco.create({
    data: {
      espacoId: cafeCodigo.id,
      autorId: gestorEspacos.id,
      titulo: 'Combo Estudo no período da tarde',
      conteudo: 'Das 14h às 18h, estudantes com check-in ativo ganham refil de café coado.',
      fixado: true,
    },
  });

  await prisma.notificacao.create({
    data: {
      usuarioId: estudante01.id,
      tipo: 'AMIZADE_SOLICITACAO',
      titulo: 'Nova solicitação de amizade',
      mensagem: `${remoto01.nome} (@${remoto01.username}) quer se conectar com você no SpotStudy.`,
      referenciaTipo: 'USUARIO',
      referenciaId: remoto01.id,
      lida: false,
    },
  });

  await prisma.notificacao.create({
    data: {
      usuarioId: adminPrincipal.id,
      tipo: 'VERIFICACAO_CONTA',
      titulo: 'Novo estabelecimento aguardando verificação',
      mensagem: `${donoPendente.nome} cadastrou "${livrariaPendente.nome}" e aguarda aprovação administrativa.`,
      referenciaTipo: 'VERIFICACAO',
      referenciaId: donoPendente.id,
      lida: false,
    },
  });

  console.log('[OK] Seed finalizado com sucesso!', {
    usuariosCriados: [
      `${adminPrincipal.email} (@${adminPrincipal.username} - ${adminPrincipal.papel})`,
      `${gestorEspacos.email} (@${gestorEspacos.username} - ${gestorEspacos.papel})`,
      `${estudante01.email} (@${estudante01.username} - ${estudante01.papel})`,
      `${estudante02.email} (@${estudante02.username} - ${estudante02.papel})`,
      `${remoto01.email} (@${remoto01.username} - ${remoto01.papel})`,
      `${donoCafe.email} (@${donoCafe.username} - ${donoCafe.papel} / ${donoCafe.statusVerificacao})`,
      `${donoPendente.email} (@${donoPendente.username} - ${donoPendente.papel} / ${donoPendente.statusVerificacao})`,
    ],
    espacosCriados: [
      bibliotecaCentral.nome,
      cafeCodigo.nome,
      hubCoworking.nome,
      bistroParque.nome,
      labBlocoB.nome,
      `${livrariaPendente.nome} (${livrariaPendente.statusModeracao})`,
    ],
  });
}

main()
  .catch((erro) => {
    console.error('[ERRO] Erro ao executar seed do banco de dados:', erro);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
