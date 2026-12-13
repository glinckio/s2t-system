/**
 * Development seed: one sample tournament with 4 divisions, 3 courts and teams.
 * Idempotent — removes the sample tournament (by slug) before recreating it.
 * With `--admin-only` (used by `pnpm db:fresh`) it creates only the organizer account.
 * Rules and rosters are validated with the same code the API uses.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { resolveTeamName, validateRoster } from '@s2t/domain';
import { DivisionRules, type Category, type Gender, type Modality } from '@s2t/shared';
import { hashPassword } from '../src/auth/password.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

try {
  process.loadEnvFile();
} catch {
  // rely on process environment
}

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) throw new Error('DATABASE_URL is not set');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const SLUG = 'exemplo-verao-2027';

const MALE_NAMES = [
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
];
const FEMALE_NAMES = [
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
];

let nameCursor = 0;
/** Unique first + last name combinations for a long run (duos are named after their players). */
function personName(gender: Gender): string {
  const list = gender === 'MALE' ? MALE_NAMES : FEMALE_NAMES;
  const name = `${list[nameCursor % list.length]} ${SURNAMES[(nameCursor + Math.floor(nameCursor / list.length)) % SURNAMES.length]}`;
  nameCursor += 1;
  return name;
}

function rosterGenders(modality: Modality, category: Category, reserves: number): Gender[] {
  const onCourt = modality === 'DUO' ? 2 : 4;
  const base: Gender[] =
    category === 'MIXED'
      ? Array.from({ length: onCourt }, (_, i) => (i % 2 === 0 ? 'MALE' : 'FEMALE'))
      : Array.from({ length: onCourt }, () => category);
  const extra: Gender[] = Array.from({ length: reserves }, (_, i) =>
    category === 'MIXED' ? (i % 2 === 0 ? 'FEMALE' : 'MALE') : category,
  );
  return [...base, ...extra];
}

interface DivisionSeed {
  modality: Modality;
  category: Category;
  rules: unknown;
  teamNames: string[];
}

const divisions: DivisionSeed[] = [
  {
    modality: 'DUO',
    category: 'MIXED',
    rules: {
      format: 'GROUPS_KNOCKOUT',
      maxTeams: 16,
      groupStage: { groupCount: 2, qualifiers: 4 },
      groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
      knockoutMatchRules: { bestOf: 3, tieBreakPoints: 15 },
    },
    teamNames: [
      'Sol & Mar',
      'Areia Fina',
      'Bloqueio Duplo',
      'Pé na Areia',
      'Rede Alta',
      'Saque Viagem',
      'Maré Cheia',
      'Ponta Firme',
    ],
  },
  {
    modality: 'DUO',
    category: 'MALE',
    rules: {
      format: 'GROUPS_KNOCKOUT',
      maxTeams: 16,
      groupStage: { groupCount: 2, qualifiers: 4 },
      groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
      knockoutMatchRules: { bestOf: 3, tieBreakPoints: 15 },
    },
    teamNames: [
      'Os Brabos',
      'Tubarões',
      'Ace Kings',
      'Cortada Seca',
      'Vento Sul',
      'Dupla Dinâmica',
    ],
  },
  {
    modality: 'QUARTET',
    category: 'MALE',
    rules: {
      maxReserves: 2,
      format: 'ROUND_ROBIN',
      maxTeams: 16,
      groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
      estimatedMatchMinutes: 30,
    },
    teamNames: ['Furacão', 'Praia Clube', 'Leões da Areia', 'Muralha', 'Quarteto Fantástico'],
  },
  {
    modality: 'QUARTET',
    category: 'MIXED',
    rules: {
      maxReserves: 2,
      format: 'GROUPS_KNOCKOUT',
      maxTeams: 16,
      groupStage: { groupCount: 1, qualifiers: 2 },
      groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
      knockoutMatchRules: { bestOf: 1, tieBreakPoints: 21 },
      estimatedMatchMinutes: 30,
    },
    teamNames: ['Família Areia', 'Mistura Fina', 'Galera do Vôlei', 'Point Break'],
  },
];

/** Local dev users from env (never used in production). */
async function seedUser(
  role: 'ADMIN' | 'SCOREKEEPER',
  emailVar: string,
  passwordVar: string,
  name: string,
) {
  const email = process.env[emailVar]?.trim().toLowerCase();
  const password = process.env[passwordVar];
  if (!email || !password) {
    console.log(`${emailVar}/${passwordVar} not set: skipping ${role.toLowerCase()} user`);
    return null;
  }
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name, passwordHash, role },
    update: { passwordHash, role, active: true },
  });
  console.log(`${role} user ready: ${email}`);
  return user;
}

async function main() {
  await seedUser('ADMIN', 'SEED_ADMIN_EMAIL', 'SEED_ADMIN_PASSWORD', 'Admin');
  // `pnpm db:fresh`: empty database with just the organizer, to test everything from scratch.
  if (process.argv.includes('--admin-only')) return;
  const scorekeeper = await seedUser(
    'SCOREKEEPER',
    'SEED_SCOREKEEPER_EMAIL',
    'SEED_SCOREKEEPER_PASSWORD',
    'Mesa Quadra 1',
  );
  await prisma.tournament.deleteMany({ where: { slug: SLUG } });
  await prisma.player.deleteMany({ where: { teams: { none: {} } } });

  const tournament = await prisma.tournament.create({
    data: {
      slug: SLUG,
      name: 'Torneio de Verão S2T 2027 (exemplo)',
      description: 'Torneio de exemplo para desenvolvimento.',
      location: 'Praia Central',
      postalCode: '88330000',
      addressStreet: 'Avenida Atlântica',
      addressDistrict: 'Centro',
      addressCity: 'Balneário Camboriú',
      addressState: 'SC',
      date: new Date('2027-02-13T00:00:00.000Z'),
      status: 'REGISTRATION_OPEN',
      registrationInstructions: 'Envie o comprovante do Pix para a organização.',
      registrationDeadline: new Date('2027-02-06T23:59:00-03:00'),
      paymentDeadline: new Date('2027-02-10T18:00:00-03:00'),
      courts: {
        create: [1, 2, 3].map((n) => ({
          name: `Quadra ${n}`,
          sortOrder: n,
          // Seeded scorekeeper owns court 1; the others accept any scorekeeper.
          scorekeeperId: n === 1 ? (scorekeeper?.id ?? null) : null,
        })),
      },
    },
  });

  for (const [divisionIndex, seed] of divisions.entries()) {
    const rules = DivisionRules.parse(seed.rules);
    const division = await prisma.division.create({
      data: {
        tournamentId: tournament.id,
        modality: seed.modality,
        category: seed.category,
        rules,
        sortOrder: divisionIndex,
      },
    });

    for (const [teamIndex, teamName] of seed.teamNames.entries()) {
      const reserves = seed.modality === 'QUARTET' ? teamIndex % (rules.maxReserves + 1) : 0;
      const genders = rosterGenders(seed.modality, seed.category, reserves);
      const errors = validateRoster(
        { modality: seed.modality, category: seed.category, maxReserves: rules.maxReserves },
        genders.map((gender) => ({ gender })),
      );
      if (errors.length > 0)
        throw new Error(`Invalid seed roster for ${teamName}: ${errors.join(', ')}`);

      // Last team of each division stays pending payment, to exercise the flow.
      const confirmed = teamIndex < seed.teamNames.length - 1;
      const players = genders.map((gender) => ({ name: personName(gender), gender }));
      await prisma.team.create({
        data: {
          divisionId: division.id,
          // Duos are named after their players; quartets keep the seed name.
          name: resolveTeamName(seed.modality, players, teamName),
          seed: teamIndex < 2 ? teamIndex + 1 : null,
          source: teamIndex % 2 === 0 ? 'ADMIN' : 'PUBLIC_FORM',
          registrationStatus: confirmed ? 'CONFIRMED' : 'PENDING_PAYMENT',
          paymentConfirmedAt: confirmed ? new Date() : null,
          consentAt: teamIndex % 2 === 0 ? null : new Date(),
          contactName: personName('MALE'),
          contactPhone: `(48) 99999-${String(1000 + teamIndex).padStart(4, '0')}`,
          players: {
            create: players.map((player, sortOrder) => ({ sortOrder, player: { create: player } })),
          },
        },
      });
    }
  }

  await prisma.systemSetting.upsert({
    where: { key: 'featuredTournamentId' },
    create: { key: 'featuredTournamentId', value: tournament.id },
    update: { value: tournament.id },
  });

  const counts = {
    divisions: await prisma.division.count({ where: { tournamentId: tournament.id } }),
    teams: await prisma.team.count({ where: { division: { tournamentId: tournament.id } } }),
    players: await prisma.teamPlayer.count({
      where: { team: { division: { tournamentId: tournament.id } } },
    }),
  };
  console.log(`Seeded "${tournament.name}"`, counts);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
