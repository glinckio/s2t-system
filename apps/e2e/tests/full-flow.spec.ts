import { type Browser, type Page, expect, test } from '@playwright/test';
import { SEED_ADMIN, SEED_SCOREKEEPER, apiEnv } from '../env';

/**
 * The whole tournament story, the way people use it on the day:
 * organizer builds the tournament → teams register on the public site → organizer
 * confirms payments, draws and schedules → scorekeeper scores a match on the phone
 * while the public screen updates live → organizer closes the tournament → podium.
 */

const TOURNAMENT = `Copa E2E ${Date.now().toString(36)}`;
const COURT = 'Quadra Central';
/** Duos: no team name, they are their two players. */
const TEAMS = [
  { players: ['Bruno Alves', 'Caio Souza'] },
  { players: ['Diego Lima', 'Enzo Rocha'] },
  { players: ['Felipe Dias', 'Gabriel Melo'] },
];

/** 1×1 PNG: every division needs a banner (home carousel). */
const BANNER = {
  name: 'banner.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
};

/**
 * The e2e stack has no bucket: the browser's direct upload and the image downloads are
 * answered here (presigning is local signing, the API still checks the URL is ours).
 */
async function fakeStorage(page: Page) {
  await page.route(`${apiEnv.S3_PUBLIC_URL}/**`, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 204 })
      : route.fulfill({ contentType: BANNER.mimeType, body: BANNER.buffer }),
  );
  await page.route(`${apiEnv.S3_PUBLIC_URL}`, (route) => route.fulfill({ status: 204 }));
}

test.describe.configure({ mode: 'serial' });

async function login(browser: Browser, user: { email: string; password: string }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(user.email);
  // Exact: the show/hide toggle is labelled "Mostrar senha".
  await page.getByLabel('Senha', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  return page;
}

/** Status buttons ask for confirmation before changing the tournament. */
async function changeStatus(admin: Page, action: string) {
  await admin.getByRole('button', { name: action }).click();
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(admin.getByRole('alertdialog')).toBeHidden();
}

async function openTab(admin: Page, name: string) {
  await admin.getByRole('tab', { name }).click();
}

test('full tournament flow', async ({ browser }) => {
  const admin = await login(browser, SEED_ADMIN);
  await expect(admin).toHaveURL(/\/admin/);

  // ── Organizer builds the tournament ──
  await admin.getByRole('link', { name: 'Torneios' }).first().click();
  await admin.getByRole('button', { name: 'Novo torneio' }).click();
  const dialog = admin.getByRole('dialog');
  await dialog.getByLabel('Nome').fill(TOURNAMENT);
  await dialog.getByLabel('Local (opcional)').fill('Praia de Teste');
  // CEP is required (the venue must be exact); the address lookup fills the rest.
  await dialog.getByLabel('CEP').fill('88302000');
  await expect(dialog.getByLabel('CEP')).toHaveValue('88302-000');
  await dialog.getByLabel('Data do torneio').fill('2027-02-13');
  await dialog.getByRole('button', { name: 'Criar' }).click();
  await expect(admin).toHaveURL(/\/admin\/tournaments\/[\w-]+/);
  await expect(admin.getByRole('heading', { name: TOURNAMENT })).toBeVisible();

  await openTab(admin, 'Quadras');
  await admin.getByPlaceholder(/Quadra 1/).fill(COURT);
  await admin.getByRole('button', { name: 'Nova quadra' }).click();
  const courtRow = admin.getByRole('listitem').filter({ has: admin.getByLabel('Mesário') });
  await expect(courtRow).toHaveCount(1);
  await courtRow.getByLabel('Mesário').selectOption({ index: 1 });
  await courtRow.getByRole('button', { name: 'Salvar' }).click();
  await expect(admin.getByText('Quadra salva.')).toBeVisible();

  await openTab(admin, 'Divisões');
  await admin.getByRole('button', { name: 'Nova divisão' }).click();
  const divisionForm = admin.getByRole('dialog');
  await divisionForm.getByLabel('Modalidade').selectOption('DUO');
  await divisionForm.getByLabel('Categoria').selectOption('MALE');
  // 3 teams: everybody plays everybody (round robin), the table decides the champion.
  await divisionForm.getByLabel('Tipo de competição').selectOption('ROUND_ROBIN');
  await divisionForm.getByLabel('Jogos da tabela').selectOption('1');
  await expect(divisionForm.getByText(/o 1º da tabela é o campeão/)).toBeVisible();
  // The division plays on the court created above; the agenda queue is automatic.
  await divisionForm.getByRole('checkbox', { name: COURT }).click();
  // The banner is required: upload it straight to storage, the preview shows it.
  await fakeStorage(admin);
  await divisionForm.getByLabel('Banner', { exact: true }).setInputFiles(BANNER);
  await expect(divisionForm.getByRole('img', { name: 'Banner' })).toBeVisible();
  await divisionForm.getByRole('button', { name: 'Salvar' }).click();
  await expect(divisionForm).toBeHidden();
  await expect(admin.getByText('Dupla Masculino')).toBeVisible();

  await changeStatus(admin, 'Abrir inscrições');
  const tournamentUrl = admin.url();

  // Show it on the public home page.
  await admin.getByRole('link', { name: 'Torneios' }).first().click();
  await admin
    .getByRole('listitem')
    .filter({ hasText: TOURNAMENT })
    .getByRole('button', { name: /^Mostrar na página inicial/ })
    .click();
  await expect(admin.getByText('Página inicial atualizada.')).toBeVisible();

  // ── Public site: registration open ──
  const publicPage = await (await browser.newContext()).newPage();
  await fakeStorage(publicPage);
  await publicPage.goto('/');
  await expect(publicPage.getByRole('heading', { name: TOURNAMENT })).toBeVisible();
  await expect(publicPage.getByText('Inscrições abertas!')).toBeVisible();
  await expect(
    publicPage.getByRole('img', { name: 'Banner da categoria Dupla Masculino' }),
  ).toBeVisible();

  await publicPage.getByRole('link', { name: 'Inscrever meu time' }).click();
  for (const [i, team] of TEAMS.entries()) {
    if (i > 0) await publicPage.getByRole('button', { name: 'Fazer outra inscrição' }).click();
    // Wizard: category (the only one is preselected) → each athlete → review.
    await publicPage.getByRole('button', { name: 'Continuar', exact: true }).click();
    await publicPage.getByLabel('Nome completo 1').fill(team.players[0]!);
    await publicPage.getByRole('button', { name: 'Salvar e ir para atleta 2' }).click();
    await publicPage.getByLabel('Nome completo 2').fill(team.players[1]!);
    await publicPage.getByRole('button', { name: 'Continuar para revisão' }).click();
    await publicPage.getByLabel('Nome', { exact: true }).fill(team.players[0]!);
    await publicPage.getByLabel('WhatsApp').fill('(48) 99999-0000');
    await publicPage.getByRole('checkbox', { name: /Concordo com os termos/ }).click();
    await publicPage.getByRole('checkbox', { name: /Li e aceito/ }).click();
    await publicPage.getByRole('button', { name: 'Enviar inscrição' }).click();
    await expect(publicPage.getByText('Inscrição recebida!')).toBeVisible();
  }

  // ── Organizer confirms payments and closes registration ──
  await admin.goto(tournamentUrl);
  await openTab(admin, 'Inscrições');
  for (const team of TEAMS) {
    // A duo has no team name: the panel shows its two players.
    const row = admin.getByRole('row', { name: new RegExp(team.players[0]!) });
    await row.getByRole('button', { name: 'Confirmar pagamento' }).click();
    await expect(row.getByText('Confirmado')).toBeVisible();
  }
  await changeStatus(admin, 'Encerrar inscrições');

  // The public page follows without reloading (socket invalidation).
  await publicPage.goto('/');
  await expect(publicPage.getByRole('heading', { name: 'Times inscritos' })).toBeVisible();
  // The public page shows a duo by its players' first names ("Bruno / Caio").
  for (const team of TEAMS) {
    const firstNames = team.players.map((p) => p.split(' ')[0]).join(' / ');
    await expect(publicPage.getByText(firstNames)).toBeVisible();
  }

  // ── Draw: the court queue fills itself ──
  await openTab(admin, 'Grupos e chaves');
  await admin.getByRole('button', { name: 'Montar tabela' }).click();
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(admin.getByText('Sorteio realizado.')).toBeVisible();

  await openTab(admin, 'Agenda');
  // 3 teams, round robin: all 3 matches queued on the court, the first at 08:00.
  await expect(admin.getByText(/^prev\. \d{2}:\d{2}$/)).toHaveCount(3);
  await expect(admin.getByText('prev. 08:00')).toBeVisible();

  await changeStatus(admin, 'Iniciar torneio');
  await expect(publicPage.getByText('Classificação')).toBeVisible();

  // ── Scorekeeper scores the first match on the phone; public updates live ──
  const scorekeeper = await login(browser, SEED_SCOREKEEPER);
  await expect(scorekeeper).toHaveURL(/\/scorekeeper/);
  await scorekeeper.locator('a[href^="/scorekeeper/matches/"]').first().click();
  await scorekeeper.getByRole('button', { name: 'Iniciar jogo' }).click();
  await scorekeeper.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();

  const pointA = scorekeeper.getByRole('button', { name: /^Ponto para/ }).first();
  for (let i = 0; i < 5; i++) await pointA.click();
  await expect(scorekeeper.getByText('Sincronizado')).toBeVisible();

  const liveCard = publicPage.getByRole('article', { name: /Ao vivo/ });
  await expect(liveCard).toBeVisible();
  await expect(liveCard.getByLabel('5 a 0')).toBeVisible();

  for (let i = 5; i < 21; i++) await pointA.click();
  await expect(scorekeeper.getByText(/Jogo encerrado/)).toBeVisible();
  await expect(liveCard).toBeHidden();

  // ── Organizer types in the other two results ──
  await admin.goto(tournamentUrl);
  await openTab(admin, 'Jogos');
  for (let i = 0; i < 2; i++) {
    await admin
      .getByRole('button', { name: /Agendado$/ })
      .first()
      .click();
    const match = admin.getByRole('dialog');
    await match.getByLabel('Set 1 A').fill('21');
    await match.getByLabel('Set 1 B').fill(String(15 + i));
    await match.getByRole('button', { name: 'Lançar/corrigir placar' }).click();
    await admin.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
    await expect(admin.getByRole('alertdialog')).toBeHidden();
    await match.getByRole('button', { name: 'Close' }).click();
    await expect(match).toBeHidden();
  }
  await expect(admin.getByRole('button', { name: /Agendado$/ })).toHaveCount(0);

  await changeStatus(admin, 'Finalizar torneio');

  // ── Podium ──
  await expect(publicPage.getByRole('heading', { name: 'Resultados' })).toBeVisible();
  await expect(publicPage.getByText('Campeão')).toBeVisible();
  await expect(publicPage.getByText('Vice')).toBeVisible();
});
