/**
 * Creates (or resets) an organizer account. Production-safe: touches only that user.
 *
 *   node dist/cli/create-admin.js <email> "<name>"
 *   node dist/cli/create-admin.js --if-missing <email> "<name>"   # deploy bootstrap
 *
 * The password is typed at a hidden prompt (never in the shell history). When stdin is
 * not a terminal it comes from ADMIN_PASSWORD or, failing that, from stdin (the deploy
 * pipes it in, so it never shows in a command line). `--if-missing` leaves an existing
 * account untouched (no password reset on every deploy).
 */
import { createInterface } from 'node:readline';
import { PrismaPg } from '@prisma/adapter-pg';
import { Password } from '@s2t/shared';
import { z } from 'zod';
import { hashPassword } from '../auth/password.js';
import { PrismaClient } from '../generated/prisma/client.js';

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const output = rl as unknown as { _writeToOutput: (s: string) => void };
    let prompted = false;
    output._writeToOutput = (s: string) => {
      if (!prompted) {
        process.stdout.write(s);
        prompted = true;
      }
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function readStdin(): Promise<string> {
  let data = '';
  for await (const chunk of process.stdin) data += String(chunk);
  return data.replace(/\r?\n$/, '');
}

async function readPassword(): Promise<string> {
  if (!process.stdin.isTTY) return process.env['ADMIN_PASSWORD'] || (await readStdin());
  const first = await askHidden('Senha (mín. 8 caracteres): ');
  const second = await askHidden('Repita a senha: ');
  if (first !== second) throw new Error('As senhas não conferem.');
  return first;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const ifMissing = args.includes('--if-missing');
  const [emailArg, ...nameParts] = args.filter((a) => a !== '--if-missing');
  const email = z.email().safeParse(emailArg?.trim().toLowerCase());
  const name = nameParts.join(' ').trim() || 'Organizador';
  if (!email.success) {
    console.error('Uso: node dist/cli/create-admin.js <email> "<nome>"');
    process.exit(1);
  }
  const password = Password.safeParse(await readPassword());
  if (!password.success) throw new Error('Senha inválida: use pelo menos 8 caracteres.');

  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    if (ifMissing && (await prisma.user.findUnique({ where: { email: email.data } }))) {
      console.log(`Organizador já existe, nada a fazer: ${email.data}`);
      return;
    }
    const passwordHash = await hashPassword(password.data);
    await prisma.user.upsert({
      where: { email: email.data },
      create: { email: email.data, name, passwordHash, role: 'ADMIN' },
      update: { passwordHash, role: 'ADMIN', active: true },
    });
    console.log(`Organizador pronto: ${email.data}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
