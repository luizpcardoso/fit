import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { waitForApiBudget } from './helpers/api-budget';

const apiURL = process.env.FIT_E2E_API_URL ?? 'http://127.0.0.1:33329';
const day = (offset: number) => { const value = new Date(); value.setDate(value.getDate() + offset); return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value); };

for (const theme of ['light', 'dark']) test(`cardio: trocar de dia, editar e registrar em dia anterior: ${theme}`, async ({ page, request }) => {
  test.skip(process.env.FIT_CARDIO_E2E !== '1', 'Requer API local com banco exclusivo de testes.');
  if (!['127.0.0.1', 'localhost'].includes(new URL(apiURL).hostname)) throw new Error('Use API local isolada.');
  test.setTimeout(180000); page.setDefaultTimeout(20000); page.setDefaultNavigationTimeout(60000);
  await waitForApiBudget(request, apiURL);
  const registered = await request.post(`${apiURL}/auth/register`, { data: { email: `cardio-${randomUUID()}@example.com`, password: 'integration-test-123', phone: '71999990000', firstName: 'Teste', lastName: 'Cardio' } });
  expect(registered.status()).toBe(201);
  const account = await registered.json(), headers = { authorization: `Bearer ${account.accessToken}` };
  const create = async (data: object) => { const response = await request.post(`${apiURL}/cardio-sessions`, { headers, data }); expect(response.status()).toBe(201); return response.json(); };
  await create({ date: day(0), mode: 'estimated', activity: 'walking', intensity: 'moderate', durationMinutes: 30, weightKg: 80 });
  const running = await create({ date: day(-2), mode: 'estimated', activity: 'running', intensity: 'light', durationMinutes: 20, weightKg: 80 });
  const list = async (date: string) => (await request.get(`${apiURL}/cardio-sessions?date=${date}`, { headers })).json();

  await page.route(/http:\/\/[^/]+:(?:3333|33329)\//, route => { const url = new URL(route.request().url()); return route.continue({ url: `${apiURL}${url.pathname}${url.search}` }); });
  await page.addInitScript(({ account, theme }) => { localStorage.setItem('fit.auth.tokens', JSON.stringify(account)); localStorage.setItem('fit.appearance.theme', theme); }, { account, theme });
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/workouts?section=cardio');

  await expect(page.getByText('Cardio de hoje', { exact: true })).toBeVisible();
  // Earlier sessions are editable straight from the history.
  await page.getByRole('button', { name: /^Editar cardio de .*: Corrida, Leve, 173 kcal$/ }).click();
  await expect(page.getByText('Editar cardio', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Duração em minutos', { exact: true })).toHaveValue('20');
  await page.getByRole('radio', { name: /^Intensa/ }).click();
  await page.getByLabel('Duração em minutos', { exact: true }).fill('40');
  await page.getByRole('button', { name: 'Salvar e recalcular', exact: true }).click();
  await expect(page.getByText('Cardio atualizado.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Editar cardio de .*: Corrida, Intensa, 587 kcal$/ })).toBeVisible();
  const edited = (await list(day(-2)))[0];
  expect([edited.id, edited.calories, edited.intensity, edited.durationMinutes, edited.date]).toEqual([running.id, 587, 'intense', 40, day(-2)]);

  // Moving to an earlier day shows that day's sessions and registers new ones there.
  await page.getByRole('button', { name: 'Dia anterior', exact: true }).click();
  await page.getByRole('button', { name: 'Dia anterior', exact: true }).click();
  await expect(page.getByText('Cardio do dia', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar cardio Corrida, Intensa, 587 kcal', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await page.getByRole('radio', { name: 'Bicicleta', exact: true }).click();
  await page.getByLabel('Peso em kg', { exact: true }).fill('80');
  await page.getByRole('button', { name: 'Salvar e calcular', exact: true }).click();
  await expect(page.getByText(/^Cardio registrado em /)).toBeVisible();
  expect((await list(day(-2))).map((item: { activity: string }) => item.activity).sort()).toEqual(['cycling', 'running']);
  expect((await list(day(0))).length).toBe(1);
  expect(errors).toEqual([]);
});
