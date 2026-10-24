const prisma = require('../src/lib/prisma');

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

  const agora = new Date();

  // ==========================================================================
  // 1. ESPAÇO VERDE (< 60% ocupação): Biblioteca Central UNIFACVEST (3/10 = 30%)
  // ==========================================================================
  const bibliotecaCentral = await prisma.espaco.create({
    data: {
      nome: 'Biblioteca Central UNIFACVEST',
      tipo: 'BIBLIOTECA',
      endereco: 'Av. Marechal Floriano, 947 - Centro, Lages/SC',
      descricao:
        'Amplo espaço acadêmico com cabines individuais e bancadas coletivas electrificadas, ideal para estudo focado e TCC.',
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
            nomeUsuario: 'Arthur Oliveira',
            emailUsuario: 'arthur.oliveira@unifacvest.edu.br',
            identificadorAssento: 'Bancada A - Assento 01',
            duracaoHoras: 3,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 3),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Beatriz Souza',
            emailUsuario: 'beatriz.souza@unifacvest.edu.br',
            identificadorAssento: 'Bancada A - Assento 02',
            duracaoHoras: 2,
            status: 'ATIVA',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
          },
          {
            nomeUsuario: 'Carlos Mendes',
            emailUsuario: 'carlos.mendes@unifacvest.edu.br',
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
            autor: 'Arthur Oliveira',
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
  // 2. ESPAÇO AMARELO (60% a 89%): Café & Código Cowork (7/10 = 70%)
  // ==========================================================================
  const cafeCodigo = await prisma.espaco.create({
    data: {
      nome: 'Café & Código Cowork',
      tipo: 'CAFETERIA',
      endereco: 'Rua Correia Pinto, 210 - Centro, Lages/SC',
      descricao:
        'Cafeteria parceira com cafés especiais, internet fibra 600Mbps e bancada ergonômica nos fundos para estudantes e devs.',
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
            nomeUsuario: 'Fernanda Lima',
            emailUsuario: 'fernanda.lima@dev.com',
            identificadorAssento: 'Bancada Fundos - Posição 01',
            duracaoHoras: 4,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 4),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Gabriel Rocha',
            emailUsuario: 'gabriel.rocha@unifacvest.edu.br',
            identificadorAssento: 'Bancada Fundos - Posição 02',
            duracaoHoras: 3,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 3),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Helena Martins',
            emailUsuario: 'helena.m@unifacvest.edu.br',
            identificadorAssento: 'Bancada Fundos - Posição 03',
            duracaoHoras: 2,
            status: 'ATIVA',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
          },
          {
            nomeUsuario: 'Igor Nascimento',
            emailUsuario: 'igor.n@freelance.dev',
            identificadorAssento: 'Mesa Compartilhada B - Assento 01',
            duracaoHoras: 3,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 3),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Julia Ferreira',
            emailUsuario: 'julia.f@unifacvest.edu.br',
            identificadorAssento: 'Mesa Compartilhada B - Assento 02',
            duracaoHoras: 2,
            status: 'ATIVA',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
          },
          {
            nomeUsuario: 'Lucas Almeida',
            emailUsuario: 'lucas.almeida@unifacvest.edu.br',
            identificadorAssento: 'Balcão Janela - Assento 01',
            duracaoHoras: 4,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 4),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Mariana Costa',
            emailUsuario: 'mariana.costa@unifacvest.edu.br',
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
            autor: 'Fernanda Lima',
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
  // 3. ESPAÇO VERMELHO (>= 90%): Orion Tech Coworking (9/10 = 90%)
  // ==========================================================================
  const orionCoworking = await prisma.espaco.create({
    data: {
      nome: 'Orion Tech Coworking',
      tipo: 'COWORKING',
      endereco: 'Rua João de Castro, 68 - Centro, Lages/SC',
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
          nomeUsuario: `Residente Tech #${index + 1}`,
          emailUsuario: `residente${index + 1}@orionhub.org`,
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
            autor: 'Pedro Henrique',
            nivelBarulhoReportado: 'SILENCIOSO',
            percepcaoLotacao: 'LOTADO',
            tomadasDisponiveis: false,
            comentario: 'Dia de hackathon universitário, resta apenas 1 estação livre no momento!',
          },
        ],
      },
    },
  });

  // ==========================================================================
  // 4. ESPAÇO VERDE (Movimentado / Sem Wi-Fi Rápido): Bistrô Universitário (2/8 = 25%)
  // ==========================================================================
  const bistroUniversitario = await prisma.espaco.create({
    data: {
      nome: 'Bistrô & Livraria da Praça',
      tipo: 'CAFETERIA',
      endereco: 'Praça João Ribeiro, 45 - Centro, Lages/SC',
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
            nomeUsuario: 'Rafael Cardoso',
            emailUsuario: 'rafael.c@unifacvest.edu.br',
            identificadorAssento: 'Mesa Externa 01 - Assento A',
            duracaoHoras: 2,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 2),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Sofia Ribeiro',
            emailUsuario: 'sofia.r@unifacvest.edu.br',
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
            autor: 'Rafael Cardoso',
            nivelBarulhoReportado: 'MOVIMENTADO',
            percepcaoLotacao: 'VAZIO',
            tomadasDisponiveis: false,
            comentario: 'Muitas mesas livres para reunir a dupla, mas venham com bateria carregada.',
          },
        ],
      },
    },
  });

  // ==========================================================================
  // 5. ESPAÇO VERDE: Laboratório Aberto de Pesquisa Bloco B (2/12 = 17%)
  // ==========================================================================
  const labBlocoB = await prisma.espaco.create({
    data: {
      nome: 'Sala de Estudos & Pesquisa - Bloco B',
      tipo: 'BIBLIOTECA',
      endereco: 'Campus Universitário - Bloco B, 2º Andar',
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
            nomeUsuario: 'Thiago Barros',
            emailUsuario: 'thiago.b@unifacvest.edu.br',
            identificadorAssento: 'Bancada Norte - Posição 05',
            duracaoHoras: 4,
            status: 'EM_ANDAMENTO',
            dataHoraInicio: agora,
            dataHoraFimPrevista: adicionarHoras(agora, 4),
            dataHoraCheckIn: agora,
          },
          {
            nomeUsuario: 'Vanessa Moraes',
            emailUsuario: 'vanessa.m@unifacvest.edu.br',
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
            autor: 'Thiago Barros',
            nivelBarulhoReportado: 'SILENCIOSO',
            percepcaoLotacao: 'VAZIO',
            tomadasDisponiveis: true,
            comentario: 'Wi-Fi batendo mais de 300Mbps e silêncio absoluto.',
          },
        ],
      },
    },
  });

  console.log('✅ Seed finalizado com sucesso! Espaços criados:', {
    bibliotecaCentral: bibliotecaCentral.nome,
    cafeCodigo: cafeCodigo.nome,
    orionCoworking: orionCoworking.nome,
    bistroUniversitario: bistroUniversitario.nome,
    labBlocoB: labBlocoB.nome,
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
