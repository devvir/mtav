import { artisan } from '../lib.mjs';

// Who each half is, above it
const ADMIN = { text: 'ADMINISTRACIÓN  ·  Andrés', color: '0x2f6fb0' };
const FAMILY = { text: 'FAMILIA  ·  María', color: '0x2e8b57' };

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** Las Acacias before its lottery: no run, its units free, its date as given */
const before = (date) => `
  $project = App\\Models\\Project::find(1);
  $project->units()->update(['family_id' => null]);
  DB::table('lottery_runs')->where('project_id', 1)->delete();
  $project->lottery->update(['start_date' => ${date}]);
`;

/**
 * The lottery from end to end, the admin and a family side by side: the date set, the
 * family's ranking, the day it arrives, the run both watch, the result, and two days later
 * every family's ranking made public.
 */
export default async function (demo) {
  // No date yet; María's family ranks its units in this order, A-005 last
  artisan(`
    ${before('null')}
    $family = App\\Models\\User::firstWhere('email', 'member@example.com')->membershipIn($project)->family;
    $order = ['A-006', 'A-106', 'A-004', 'A-003', 'A-103', 'A-104', 'A-105', 'A-204', 'A-205', 'A-206', 'A-203', 'A-005'];
    $ids = App\\Models\\Unit::where('unit_type_id', $family->unit_type_id)->pluck('id', 'identifier');
    app(App\\Services\\Lottery\\PreferencesService::class)->rank($family, array_map(fn ($u) => $ids[$u], $order));
  `);

  const admin = await demo.window('admin@example.com', '/projects/1/lottery', 'left', ADMIN);
  const family = await demo.window('member@example.com', '/projects/1/lottery', 'right', FAMILY);
  const tools = admin.page.getByRole('region', { name: 'Ejecutar el sorteo' });
  await admin.scrollTo(tools, 0);
  await demo.record();

  await demo.chapter(
    'El sorteo, de punta a punta',
    'La administración lo prepara, cada familia ordena sus viviendas, y llega el día.',
    3800,
  );

  // The date
  await admin.caption('Andrés fija la fecha del sorteo.', 2600, { wait: false });
  await admin.click(tools.getByRole('button', { name: 'Fecha' }), 900);
  const day = new Date(Date.now() + 10 * 24 * 3600 * 1000);
  const calendar = admin.page.getByRole('dialog').filter({ has: admin.page.getByRole('table') });
  const date = calendar.getByRole('button', {
    name: `${day.getDate()} ${MONTHS[day.getMonth()]} ${day.getFullYear()}`,
  });
  if (!(await date.isVisible().catch(() => false)))
    await admin.click(calendar.getByRole('button').nth(2), 600);
  await admin.click(date, 800);
  await admin.click(calendar.locator('input').first(), 600);
  await admin.page.keyboard.type('1900', { delay: 140 });
  await admin.click(calendar.getByRole('button').last(), 600);
  await admin.click(tools.getByRole('button', { name: 'Guardar' }), 700);
  await demo.pause(1600);
  await family.caption('La fecha le aparece a cada familia.', 2800);

  // The family's ranking
  const page = family.page;
  const list = page
    .locator('ul, ol')
    .filter({ has: page.getByRole('button', { name: /^Mover / }) });
  await family.moveTo(600, 300, 500);
  await family.scrollTo(page.getByRole('heading', { name: 'Tus preferencias', exact: true }), 1300);
  await family.caption(
    'Hasta ese día, María ordena las viviendas de su tipo, con su familia.',
    3000,
    {
      wait: false,
    },
  );
  await family.drag(
    page.getByRole('button', { name: /^Mover A-005,/ }),
    list.getByRole('listitem').nth(7),
    {
      ms: 1700,
    },
  );
  await demo.fast(4);
  await family.click(page.getByRole('button', { name: 'Subir A-003' }), 600);
  await family.click(page.getByRole('button', { name: 'Subir A-003' }), 400);
  await family.click(page.getByRole('button', { name: 'Bajar A-106' }), 600);
  await demo.normal();
  await family.caption('Se guarda al momento, para toda la familia.', 2400);

  // The day
  await demo.cover(
    'Llega el día',
    'Andrés ejecuta el sorteo, y cada familia lo sigue.',
    async () => {
      artisan(before('now()->subMinutes(2)'));
      await Promise.all([admin.go('/projects/1/lottery'), family.go('/projects/1/lottery')]);
      await admin.scrollTo(tools, 0);
    },
    3400,
  );

  await admin.click(tools.getByRole('button', { name: 'Ejecutar el sorteo', exact: true }), 900);
  const confirm = admin.page.getByRole('dialog', { name: '¿Ejecutar el sorteo ahora?' });
  await admin.caption('El administrador confirma la ejecución del sorteo.', 2600, { wait: false });
  await admin.type(confirm.getByRole('textbox'), 'SORTEAR', { delay: 120 });
  await admin.click(confirm.getByRole('button', { name: 'Ejecutar el sorteo', exact: true }));
  const anyway = admin.page.getByRole('button', { name: 'Ejecutar el sorteo igual' });
  if (await anyway.isVisible({ timeout: 1500 }).catch(() => false)) await admin.click(anyway);
  await family.caption('Todos lo ven paso a paso, en el momento.', 4000, { wait: false });
  await page.getByText('Tu familia recibió').waitFor({ timeout: 60000 });
  await family.reveal(page.getByText('Tu familia recibió'), 'center', 800);
  await family.caption(
    'A cada familia le toca una vivienda lo más arriba posible en su orden.',
    3800,
    {
      wait: false,
    },
  );
  await admin.caption('Y queda registrado.', 3800);

  // The record, on the day
  await family.click(page.getByRole('link', { name: 'Verificar el resultado' }), 900);
  await page.waitForURL(/\/lottery\/runs\//);
  await page.waitForLoadState('networkidle');
  const record = new URL(page.url()).pathname;
  await family.caption(
    'El registro: qué le tocó a cada familia, y en qué lugar de su orden.',
    3200,
  );

  // Two days later: every family's ranking made public
  await demo.cover(
    'Dos días después',
    'Se publica el orden de cada familia, para que cualquiera pueda comprobar el resultado.',
    async () => {
      artisan(
        `App\\Models\\LotteryRun::where('project_id', 1)->latest('id')->first()->forceFill(['finished_at' => now()->subHours(49)])->save();`,
      );
      await Promise.all([admin.go(record), family.go(record)]);
    },
    4200,
  );
  const orders = (w) =>
    w.page.getByRole('heading', { name: 'El orden de cada familia, tal como quedó registrado' });
  await admin.scrollTo(orders(admin), 1200);
  await family.scrollTo(orders(family), 1200);
  await family.caption('El orden de cada familia, tal como quedó registrado.', 2800, {
    wait: false,
  });
  await demo.fast(3);
  for (const name of ['Barrios Machado', 'Pereira Morales', 'Silva De León'])
    await family.click(page.getByRole('button', { name, exact: true }), 700);
  await demo.normal();
  await admin.hover(admin.page.getByRole('link', { name: 'Descargar el registro completo' }), 900);
  await admin.caption(
    'Y el registro completo se descarga, para revisarlo por cuenta propia.',
    3600,
  );
  await demo.pause(800);

  // Off camera, Las Acacias goes back to waiting for its lottery
  artisan(before('now()->addWeeks(3)->setTime(19, 0)'));
}
