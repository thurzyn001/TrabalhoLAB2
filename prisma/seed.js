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
  console.log('🌱 Iniciando seed do banco de dados (Waze de Espaços de Estudo e Coworking)...');

  // Limpeza idempotente respeitando a ordem de integridade referencial
  await prisma.avaliacaoCrowdsourcing.deleteMany();
  await prisma.reserva.deleteMany();
  await prisma.espaco.deleteMany();
  await prisma.usuario.deleteMany();

  // Reinicia as sequências de auto-incremento no PostgreSQL para manter IDs determinísticos
  await prisma.$queryRaw`SELECT
    setval(pg_get_serial_sequence('usuarios', 'id'), 1, false),
    setval(pg_get_serial_sequence('espacos', 'id'), 1, false),
    setval(pg_get_serial_sequence('reservas', 'id'), 1, false),
    setval(pg_get_serial_sequence('avaliacoes_crowdsourcing', 'id'), 1, false)`;

  // ==========================================================================
  // 0. USUÁRIOS E ADMINISTRADORES PRÉ-POPULADOS (RN05 - PARTE 2)
  // ==========================================================================
  const hashAdmin = gerarHashSenha('Admin@123');
  const hashAluno = gerarHashSenha('Aluno@123');

  const adminPrincipal = await prisma.usuario.create({
    data: {
      nome: 'Administrador Principal',
      email: 'admin@spotstudy.local',
      senhaHash: hashAdmin,
      papel: 'ADMIN',
    },
  });

  const gestorEspacos = await prisma.usuario.create({
    data: {
      nome: 'Gestor de Espaços',
      email: 'gestor@spotstudy.local',
      senhaHash: hashAdmin,
      papel: 'ADMIN',
    },
  });

  const estudante01 = await prisma.usuario.create({
    data: {
      nome: 'Estudante Demo 01',
      email: 'estudante01@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
    },
  });

  const estudante02 = await prisma.usuario.create({
    data: {
      nome: 'Estudante Demo 02',
      email: 'estudante02@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
    },
  });

  const remoto01 = await prisma.usuario.create({
    data: {
      nome: 'Profissional Remoto 01',
      email: 'remoto01@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
    },
  });

  const agora = new Date();

  // ==========================================================================
  // 1. ESPAÇO VERDE (< 60% ocupação): Biblioteca Central Acadêmica (3/10 = 30%)
  // ==========================================================================
  const bibliotecaCentral = await prisma.espaco.create({
    data: {
      nome: 'Biblioteca Central Acadêmica',
      tipo: 'BIBLIOTECA',
      endereco: 'Av. das Universidades, 100 - Setor Acadêmico',
      descricao:
        'Amplo espaço acadêmico com cabines individuais e bancadas coletivas eletrificadas, ideal para estudo focado e pesquisa.',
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
  });

  // ==========================================================================
  // 2. ESPAÇO AMARELO (60% a 89%): Café & Código Estação (7/10 = 70%)
  // ==========================================================================
  const cafeCodigo = await prisma.espaco.create({
    data: {
      nome: 'Café & Código Estação',
      tipo: 'CAFETERIA',
      endereco: 'Rua dos Ipês, 210 - Setor Central',
      descricao:
        'Cafeteria parceira com cafés especiais, internet fibra 600Mbps e bancada ergonômica nos fundos para estudantes e profissionais.',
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
          duracaoHoras: (index % 3) + 2, // 2, 3 ou 4 horas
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
      descricao:
        'Sala climatizada exclusiva para programação, leitura técnica e preparação de artigos científicos.',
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

  console.log('✅ Seed finalizado com sucesso!', {
    usuariosCriados: [
      `${adminPrincipal.email} (${adminPrincipal.papel})`,
      `${gestorEspacos.email} (${gestorEspacos.papel})`,
      `${estudante01.email} (${estudante01.papel})`,
      `${estudante02.email} (${estudante02.papel})`,
      `${remoto01.email} (${remoto01.papel})`,
    ],
    espacosCriados: [
      bibliotecaCentral.nome,
      cafeCodigo.nome,
      hubCoworking.nome,
      bistroParque.nome,
      labBlocoB.nome,
    ],
  });
}

main()
  .catch((erro) => {
    console.error('❌ Erro ao executar seed do banco de dados:', erro);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
