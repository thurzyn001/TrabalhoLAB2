/**
 * ============================================================================
 * MOTOR DE CONTINGÊNCIA EM MEMÓRIA (COMPATÍVEL COM PRISMA CLIENT)
 * ============================================================================
 * Utilizado automaticamente quando o container Docker PostgreSQL (:5432) não
 * está acessível na máquina local (ex: antes de reiniciar o Windows após
 * instalar o WSL 2 / Docker Desktop), garantindo que a aplicação e todos os
 * fluxos de Semáforo, Filtros, Reservas (2-4h), Check-in/Check-out e
 * Crowdsourcing funcionem sem interrupção.
 *
 * Assim que o container PostgreSQL estiver ativo, o sistema utiliza o banco
 * PostgreSQL real via @prisma/client prioritariamente.
 */

function adicionarHoras(dataBase, horas) {
  return new Date(dataBase.getTime() + horas * 60 * 60 * 1000);
}

function criarEstadoInicialSeed() {
  const agora = new Date();

  const espacos = [
    {
      id: 1,
      nome: 'Biblioteca Central UNIFACVEST',
      tipo: 'BIBLIOTECA',
      endereco: 'Av. Marechal Floriano, 947 - Centro, Lages/SC',
      descricao:
        'Amplo espaço acadêmico com cabines individuais e bancadas coletivas eletrificadas, ideal para estudo focado e TCC.',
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
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 3,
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
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 4,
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
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 5,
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
      nomeUsuario: 'Arthur Oliveira',
      emailUsuario: 'arthur.oliveira@unifacvest.edu.br',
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
      nomeUsuario: 'Beatriz Souza',
      emailUsuario: 'beatriz.souza@unifacvest.edu.br',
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
      nomeUsuario: 'Carlos Mendes',
      emailUsuario: 'carlos.mendes@unifacvest.edu.br',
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
      ['Fernanda Lima', 'fernanda.lima@dev.com', 'Bancada Fundos - Posição 01', 4, 'EM_ANDAMENTO'],
      ['Gabriel Rocha', 'gabriel.rocha@unifacvest.edu.br', 'Bancada Fundos - Posição 02', 3, 'EM_ANDAMENTO'],
      ['Helena Martins', 'helena.m@unifacvest.edu.br', 'Bancada Fundos - Posição 03', 2, 'ATIVA'],
      ['Igor Nascimento', 'igor.n@freelance.dev', 'Mesa Compartilhada B - Assento 01', 3, 'EM_ANDAMENTO'],
      ['Julia Ferreira', 'julia.f@unifacvest.edu.br', 'Mesa Compartilhada B - Assento 02', 2, 'ATIVA'],
      ['Lucas Almeida', 'lucas.almeida@unifacvest.edu.br', 'Balcão Janela - Assento 01', 4, 'EM_ANDAMENTO'],
      ['Mariana Costa', 'mariana.costa@unifacvest.edu.br', 'Balcão Janela - Assento 02', 2, 'ATIVA'],
    ].map(([nomeUsuario, emailUsuario, identificadorAssento, duracaoHoras, status]) => ({
      id: reservaIdSeq++,
      espacoId: 2,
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
        nomeUsuario: `Residente Tech #${index + 1}`,
        emailUsuario: `residente${index + 1}@orionhub.org`,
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
      nomeUsuario: 'Rafael Cardoso',
      emailUsuario: 'rafael.c@unifacvest.edu.br',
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
      nomeUsuario: 'Sofia Ribeiro',
      emailUsuario: 'sofia.r@unifacvest.edu.br',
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
      nomeUsuario: 'Thiago Barros',
      emailUsuario: 'thiago.b@unifacvest.edu.br',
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
      nomeUsuario: 'Vanessa Moraes',
      emailUsuario: 'vanessa.m@unifacvest.edu.br',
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
      autor: 'Arthur Oliveira',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: true,
      comentario: 'Ambiente super silencioso hoje, várias tomadas livres na Bancada A.',
      criadoEm: agora,
    },
    {
      id: 2,
      espacoId: 2,
      autor: 'Fernanda Lima',
      nivelBarulhoReportado: 'MODERADO',
      percepcaoLotacao: 'MODERADO',
      tomadasDisponiveis: true,
      comentario: 'Música ambiente agradável, bancada dos fundos começando a encher.',
      criadoEm: agora,
    },
    {
      id: 3,
      espacoId: 3,
      autor: 'Pedro Henrique',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'LOTADO',
      tomadasDisponiveis: false,
      comentario: 'Dia de hackathon universitário, resta apenas 1 estação livre no momento!',
      criadoEm: agora,
    },
    {
      id: 4,
      espacoId: 4,
      autor: 'Rafael Cardoso',
      nivelBarulhoReportado: 'MOVIMENTADO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: false,
      comentario: 'Muitas mesas livres para reunir a dupla, mas venham com bateria carregada.',
      criadoEm: agora,
    },
    {
      id: 5,
      espacoId: 5,
      autor: 'Thiago Barros',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: true,
      comentario: 'Wi-Fi batendo mais de 300Mbps e silêncio absoluto.',
      criadoEm: agora,
    },
  ];

  return {
    espacos,
    reservas,
    avaliacoes,
    nextEspacoId: 6,
    nextReservaId: reservaIdSeq,
    nextAvaliacaoId: 6,
  };
}

function criarBancoEmMemoria() {
  const store = criarEstadoInicialSeed();

  function hidratarEspaco(espaco, include) {
    if (!espaco) return null;
    const copia = { ...espaco };

    if (include?.reservas) {
      let listaReservas = store.reservas.filter((r) => r.espacoId === espaco.id);
      if (include.reservas.where?.status?.in) {
        const permitidos = include.reservas.where.status.in;
        listaReservas = listaReservas.filter((r) => permitidos.includes(r.status));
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
      copia.avaliacoes = listaAvaliacoes.map((av) => ({ ...av }));
    }

    return copia;
  }

  function hidratarReserva(reserva, include) {
    if (!reserva) return null;
    const copia = { ...reserva };
    if (include?.espaco) {
      const espaco = store.espacos.find((e) => e.id === reserva.espacoId);
      copia.espaco = espaco
        ? {
            id: espaco.id,
            nome: espaco.nome,
            tipo: espaco.tipo,
            endereco: espaco.endereco,
            horarioFuncionamento: espaco.horarioFuncionamento,
          }
        : null;
    }
    return copia;
  }

  return {
    async $queryRaw() {
      return [{ '?column?': 1 }];
    },
    async $disconnect() {
      return undefined;
    },
    async $transaction(operacoes) {
      return Promise.all(operacoes);
    },

    espaco: {
      async findMany({ where = {}, include } = {}) {
        let lista = store.espacos.filter((esp) => {
          if (where.temTomadas !== undefined && esp.temTomadas !== where.temTomadas) return false;
          if (where.wifiRapido !== undefined && esp.wifiRapido !== where.wifiRapido) return false;
          if (where.consumoMinimo !== undefined && esp.consumoMinimo !== where.consumoMinimo) return false;
          if (where.tipo && esp.tipo !== where.tipo) return false;

          if (Array.isArray(where.OR) && where.OR.length > 0) {
            const bateAlgum = where.OR.some((cond) => {
              const campo = Object.keys(cond)[0];
              const termo = String(cond[campo]?.contains || '').toLowerCase();
              const valorAtual = String(esp[campo] || '').toLowerCase();
              return valorAtual.includes(termo);
            });
            if (!bateAlgum) return false;
          }
          return true;
        });

        lista.sort((a, b) => a.id - b.id);
        return lista.map((esp) => hidratarEspaco(esp, include));
      },

      async findUnique({ where, include } = {}) {
        const espaco = store.espacos.find((e) => e.id === Number(where?.id));
        return hidratarEspaco(espaco, include);
      },

      async create({ data, include } = {}) {
        const agora = new Date();
        const novo = {
          id: store.nextEspacoId++,
          nome: data.nome,
          tipo: data.tipo,
          endereco: data.endereco,
          descricao: data.descricao ?? null,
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
              id: store.nextReservaId++,
              espacoId: novo.id,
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
              id: store.nextAvaliacaoId++,
              espacoId: novo.id,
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

      async deleteMany() {
        store.espacos = [];
        return { count: 0 };
      },
    },

    reserva: {
      async findMany({ where = {}, include, take = 50 } = {}) {
        let lista = store.reservas.filter((r) => {
          if (where.espacoId !== undefined && r.espacoId !== Number(where.espacoId)) return false;
          if (where.status) {
            if (typeof where.status === 'string' && r.status !== where.status) return false;
            if (Array.isArray(where.status.in) && !where.status.in.includes(r.status)) return false;
          }
          if (where.emailUsuario?.contains) {
            const termo = String(where.emailUsuario.contains).toLowerCase();
            if (!String(r.emailUsuario || '').toLowerCase().includes(termo)) return false;
          }
          return true;
        });

        lista.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
        return lista.slice(0, take).map((r) => hidratarReserva(r, include));
      },

      async findUnique({ where, include } = {}) {
        const reserva = store.reservas.find((r) => r.id === Number(where?.id));
        return hidratarReserva(reserva, include);
      },

      async create({ data, include } = {}) {
        const nova = {
          id: store.nextReservaId++,
          espacoId: data.espacoId,
          nomeUsuario: data.nomeUsuario,
          emailUsuario: data.emailUsuario,
          identificadorAssento: data.identificadorAssento,
          duracaoHoras: data.duracaoHoras,
          status: data.status || 'ATIVA',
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

      async deleteMany() {
        store.reservas = [];
        return { count: 0 };
      },
    },

    avaliacaoCrowdsourcing: {
      async findMany({ where = {}, take = 30 } = {}) {
        let lista = store.avaliacoes.filter((av) => {
          if (where.espacoId !== undefined && av.espacoId !== Number(where.espacoId)) return false;
          return true;
        });
        lista.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
        return lista.slice(0, take).map((av) => ({ ...av }));
      },

      async create({ data } = {}) {
        const nova = {
          id: store.nextAvaliacaoId++,
          espacoId: data.espacoId,
          autor: data.autor || 'Estudante Anônimo',
          nivelBarulhoReportado: data.nivelBarulhoReportado,
          percepcaoLotacao: data.percepcaoLotacao,
          tomadasDisponiveis: Boolean(data.tomadasDisponiveis),
          comentario: data.comentario ?? null,
          criadoEm: new Date(),
        };
        store.avaliacoes.push(nova);
        return { ...nova };
      },

      async deleteMany() {
        store.avaliacoes = [];
        return { count: 0 };
      },
    },
  };
}

module.exports = { criarBancoEmMemoria };
