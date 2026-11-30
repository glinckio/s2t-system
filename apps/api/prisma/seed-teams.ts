/**
 * Development helper: fills the divisions of a tournament with fake teams, so the panel
 * and the site can be tested with realistic numbers. Never touches existing teams.
 *
 *   pnpm --filter @s2t/api db:seed-teams
 *   pnpm --filter @s2t/api db:seed-teams -- --open QUARTET/MALE,DUO/FEMALE --pending 2
 *
 * --tournament <slug>  tournament to fill (default: the most recently created)
 * --open <list>        divisions that keep one spot free (MODALITY/CATEGORY, comma separated)
 * --pending <n>        unpaid teams added to every division (default 2; waiting list when full)
 *
 * Confirmed (paid) teams fill each division up to its maximum (minus one when "open").
 * Rosters follow the division rules (mixed = half men, half women; quartet reserves).
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { validateRoster } from '@s2t/domain';
import { type Category, DivisionRules, type Gender, type Modality } from '@s2t/shared';
import { PrismaClient } from '../src/generated/prisma/client.js';

try {
  process.loadEnvFile();
} catch {
  // rely on process environment
}
if (process.env['NODE_ENV'] === 'production') throw new Error('seed-teams is for development only');

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) throw new Error('DATABASE_URL is not set');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const MALE = [
  'João',
  'Pedro',
  'Lucas',
  'Mateus',
  'Rafael',
  'Bruno',
  'Thiago',
  'Felipe',
  'Gustavo',
  'Diego',
  'André',
  'Caio',
  'Henrique',
  'Igor',
  'Leonardo',
  'Marcelo',
  'Otávio',
  'Renan',
  'Samuel',
  'Vitor',
];
const FEMALE = [
  'Ana',
  'Beatriz',
  'Carla',
  'Daniela',
  'Fernanda',
  'Gabriela',
  'Juliana',
  'Larissa',
  'Mariana',
  'Paula',
  'Renata',
  'Sofia',
  'Bianca',
  'Camila',
  'Isabela',
  'Letícia',
  'Natália',
  'Priscila',
  'Tatiane',
  'Vanessa',
];
const SURNAMES = [
  'Silva',
  'Souza',
  'Oliveira',
  'Santos',
  'Lima',
  'Costa',
  'Pereira',
  'Almeida',
  'Ferreira',
  'Rocha',
  'Martins',
  'Barbosa',
  'Ribeiro',
  'Carvalho',
  'Gomes',
  'Teixeira',
  'Moura',
  'Dias',
];
const DUO_TEAMS = [
  'Sol & Mar',
  'Areia Fina',
  'Bloqueio Duplo',
  'Pé na Areia',
  'Rede Alta',
  'Saque Viagem',
  'Maré Cheia',
  'Ponta Firme',
  'Cortada Seca',
  'Vento Sul',
  'Ace Kings',
  'Onda Forte',
  'Dupla Dinâmica',
  'Ilha Bela',
  'Brisa do Mar',
  'Pôr do Sol',
  'Coral Azul',
  'Recife Norte',
];
const QUARTET_TEAMS = [
  'Furacão',
  'Praia Clube',
  'Leões da Areia',
  'Muralha',
  'Tubarões',
  'Gaviões',
  'Ventania',
  'Tsunami',
  'Maresia',
  'Galera do Vôlei',
  'Point Break',
  'Mistura Fina',
  'Família Areia',
  'Barra Pesada',
  'Areia Movediça',
  'Quarteto Fantástico',
];

let nameCursor = 0;
function personName(gender: Gender): string {
  const first = gender === 'MALE' ? MALE : FEMALE;
  const name = `${first[nameCursor % first.length]} ${SURNAMES[(nameCursor * 7) % SURNAMES.length]}`;
  nameCursor++;
  return name;
}

function rosterGenders(modality: Modality, category: Category, reserves: number): Gender[] {
  const onCourt = modality === 'DUO' ? 2 : 4;
  const base: Gender[] =
    category === 'MIXED'
      ? Array.from({ length: onCourt }, (_, i) => (i % 2 === 0 ? 'MALE' : 'FEMALE'))
      : Array.from({ length: onCourt }, () => category);
  const extra: Gender[] = Array.from({ length: reserves }, (_, i) =>
    category === 'MIXED' ? (i % 2 === 0 ? 'MALE' : 'FEMALE') : category,
  );
  return [...base, ...extra];
}

async function main() {
  const slug = arg('tournament');
  const tournament = slug
    ? await prisma.tournament.findUnique({ where: { slug } })
    : await prisma.tournament.findFirst({ orderBy: { createdAt: 'desc' } });
  if (!tournament) throw new Error(slug ? `tournament "${slug}" not found` : 'no tournament');

  const open = new Set(
    (arg('open') ?? '')
      .split(',')
      .filter(Boolean)
      .map((s) => s.toUpperCase()),
  );
  const pending = Number(arg('pending') ?? 2);

  const divisions = await prisma.division.findMany({
    where: { tournamentId: tournament.id },
    orderBy: { sortOrder: 'asc' },
    include: {
      teams: { select: { name: true, registrationStatus: true } },
      _count: { select: { matches: true } },
    },
  });

  console.log(`Torneio: ${tournament.name}`);
  for (const division of divisions) {
    const label = `${division.modality}/${division.category}`;
    if (division._count.matches > 0) {
      console.log(`  ${label}: sorteio já feito, pulando`);
      continue;
    }
    const rules = DivisionRules.parse(division.rules);
    const confirmedNow = division.teams.filter((t) => t.registrationStatus === 'CONFIRMED').length;
    const target = rules.maxTeams - (open.has(label) ? 1 : 0);
    const toConfirm = Math.max(0, target - confirmedNow);
    const taken = new Set(division.teams.map((t) => t.name));
    const pool = (division.modality === 'DUO' ? DUO_TEAMS : QUARTET_TEAMS).filter(
      (n) => !taken.has(n),
    );
    let extraName = 1;
    const nextName = () => {
      const fromPool = pool.shift();
      if (fromPool) return fromPool;
      while (taken.has(`Time ${extraName}`)) extraName++;
      return `Time ${extraName++}`;
    };

    for (let i = 0; i < toConfirm + pending; i++) {
      const confirmed = i < toConfirm;
      const reserves = division.modality === 'QUARTET' ? i % (rules.maxReserves + 1) : 0;
      const genders = rosterGenders(division.modality, division.category, reserves);
      const errors = validateRoster(
        {
          modality: division.modality,
          category: division.category,
          maxReserves: rules.maxReserves,
        },
        genders.map((gender) => ({ gender })),
      );
      if (errors.length > 0) throw new Error(`invalid roster for ${label}: ${errors.join(', ')}`);
      const name = nextName();
      taken.add(name);
      await prisma.team.create({
        data: {
          divisionId: division.id,
          name,
          seed: confirmed && confirmedNow === 0 && i < 2 ? i + 1 : null,
          source: i % 3 === 0 ? 'ADMIN' : 'PUBLIC_FORM',
          registrationStatus: confirmed ? 'CONFIRMED' : 'PENDING_PAYMENT',
          paymentConfirmedAt: confirmed ? new Date() : null,
          consentAt: i % 3 === 0 ? null : new Date(),
          contactName: personName('MALE'),
          contactPhone: `(48) 9${String(80000000 + nameCursor * 137).slice(0, 4)}-${String(1000 + i).slice(-4)}`,
          players: {
            create: genders.map((gender, sortOrder) => ({
              sortOrder,
              player: { create: { name: personName(gender), gender } },
            })),
          },
        },
      });
    }
    const free = rules.maxTeams - confirmedNow - toConfirm;
    console.log(
      `  ${label}: +${toConfirm} pagos, +${pending} não pagos → ${confirmedNow + toConfirm}/${rules.maxTeams} vagas (${free === 0 ? 'esgotada' : `${free} livre${free > 1 ? 's' : ''}`})`,
    );
  }
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
