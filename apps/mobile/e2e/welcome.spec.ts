import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { waitForApiBudget } from './helpers/api-budget';

const apiURL = process.env.FIT_E2E_API_URL ?? 'http://127.0.0.1:33329';

// Registration through the screen is the only path that opens the first-access setup.
for (const theme of ['light', 'dark']) test(`primeiro acesso: objetivo, dados de estimativa e meta semanal: ${theme}`, async ({ page, request }) => {
  test.skip(process.env.FIT_WELCOME_E2E !== '1', 'Requer API local com banco exclusivo de testes.');
  if (!['127.0.0.1', 'localhost'].includes(new URL(apiURL).hostname)) throw new Error('Use API local isolada.');
  test.setTimeout(180000); page.setDefaultTimeout(20000); page.setDefaultNavigationTimeout(60000);
  await waitForApiBudget(request, apiURL);
  await page.route(/http:\/\/[^/]+:(?:3333|33329)\//, route => { const url = new URL(route.request().url()); return route.continue({ url: `${apiURL}${url.pathname}${url.search}` }); });
  await page.addInitScript(theme => localStorage.setItem('fit.appearance.theme', theme), theme);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));

  await page.goto('/register');
  await page.getByLabel('Nome', { exact: true }).fill('Teste');
  await page.getByLabel('Sobrenome', { exact: true }).fill('Primeiro acesso');
  await page.getByLabel('Telefone', { exact: true }).fill('71999990000');
  await page.getByLabel('E-mail', { exact: true }).fill(`welcome-${randomUUID()}@example.com`);
  await page.getByLabel('Senha', { exact: true }).fill('integration-test-123');
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();

  await expect(page.getByText('Qual é o seu objetivo?', { exact: true })).toBeVisible();
  await expect(page.getByText('Passo 1 de 3', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Reduzir peso', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  await expect(page.getByText('Passo 2 de 3', { exact: true })).toBeVisible();
  await page.getByLabel('Altura em centímetros', { exact: true }).fill('300');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByText('Informe uma altura entre 80 e 250 cm.', { exact: true })).toBeVisible();
  await page.getByLabel('Data de nascimento', { exact: true }).fill('07051994');
  await page.getByLabel('Altura em centímetros', { exact: true }).fill('168');
  await page.getByLabel('Peso atual em quilos', { exact: true }).fill('70,5');
  await page.getByRole('radio', { name: 'Feminino', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  await expect(page.getByText('Passo 3 de 3', { exact: true })).toBeVisible();
  // Back and forward again keeps the answers and must not record the weight twice.
  await page.getByRole('button', { name: 'Voltar ao passo anterior', exact: true }).click();
  await expect(page.getByLabel('Peso atual em quilos', { exact: true })).toHaveValue('70,5');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Aumentar treinos por semana', exact: true }).click();
  await page.getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(page.getByText('Tudo pronto. Bom começo!', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  const account = await page.evaluate(() => JSON.parse(localStorage.getItem('fit.auth.tokens') ?? 'null'));
  const headers = { authorization: `Bearer ${account.accessToken}` };
  const me = await (await request.get(`${apiURL}/auth/me`, { headers })).json();
  expect(me).toMatchObject({ primaryGoal: 'lose_weight', birthDate: '1994-05-07', heightCm: 168, estimationSex: 'female' });
  const measurements = await (await request.get(`${apiURL}/body-measurements`, { headers })).json();
  expect(measurements.map((item: { weightKg: number | null }) => item.weightKg)).toEqual([70.5]);
  const goal = await (await request.get(`${apiURL}/workout-goal?date=${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())}`, { headers })).json();
  expect(goal).toMatchObject({ weeklyTarget: 4, mode: 'flexible', configured: true });

  // Reload does not open the setup again: it only follows a registration in this app run.
  await page.reload();
  await expect(page.getByText('Olá, Teste', { exact: true })).toBeVisible();
  await expect(page.getByText('Qual é o seu objetivo?', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});
