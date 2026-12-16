import { artisan } from '../lib.mjs';

/** The lottery as a family lives it: ranking its units every way it can, then its result, and how to check it. */
export default async function (demo) {
  // María's family (Las Acacias) ranks its units in this order, A-005 last; the lottery in three weeks
  artisan(`
    $family = App\\Models\\User::firstWhere('email', 'member@example.com')->membershipIn(App\\Models\\Project::find(1))->family;
    $order = ['A-006', 'A-106', 'A-004', 'A-003', 'A-103', 'A-104', 'A-105', 'A-204', 'A-205', 'A-206', 'A-203', 'A-005'];
    $ids = App\\Models\\Unit::where('unit_type_id', $family->unit_type_id)->pluck('id', 'identifier');
    app(App\\Services\\Lottery\\PreferencesService::class)->rank($family, array_map(fn ($u) => $ids[$u], $order));
  `);

  const page = await demo.open('member@example.com', '/projects/1/lottery');
  const plan = page.getByRole('img', { name: 'Plano del proyecto' });
  const unit = (name) =>
    plan
      .locator('text')
      .filter({ hasText: new RegExp(`^${name}$`) })
      .first();
  const list = page
    .locator('ul, ol')
    .filter({ has: page.getByRole('button', { name: /^Mover / }) });
  await demo.record();

  await demo.chapter(
    'El sorteo, para las familias',
    'Cada familia ordena las viviendas de su tipo, y a cada una se le asigna una vivienda lo más arriba posible en su orden.',
  );

  // When
  await demo.caption(
    'Cuándo es el sorteo. Hasta ese día, el orden se puede cambiar todas las veces que quieran.',
    3600,
  );

  // The plan
  await demo.scrollTo(page.getByRole('heading', { name: 'Plano del proyecto' }), 1200);
  await demo.caption(
    'En el plano se resaltan las viviendas de su tipo, con su lugar en el orden.',
    3200,
  );
  await demo.hover(unit('A-006'), 900);
  await demo.pause(1600);
  await demo.click(page.getByRole('tab', { name: 'Piso 1' }), 900);
  await demo.caption('Piso por piso.', 2000);
  await demo.click(page.getByRole('tab', { name: 'Planta baja' }), 900);

  // From the plan to a place
  await demo.caption('Una vivienda del plano se arrastra al lugar que se quiere darle.', 3000, {
    wait: false,
  });
  await demo.pause(800);
  await demo.drag(unit('A-005'), page.locator('[data-slot]').nth(1), { ms: 1900 });
  await demo.pause(1200);

  // The list
  await demo.moveTo(1180, 420, 600);
  await demo.scrollTo(page.getByRole('heading', { name: 'Tus preferencias', exact: true }), 1300);
  await demo.caption('O en la lista, arrastrando…', 2200, { wait: false });
  await demo.drag(
    page.getByRole('button', { name: /^Mover A-003,/ }),
    list.getByRole('listitem').nth(1),
    {
      ms: 1600,
    },
  );
  await demo.pause(800);
  await demo.caption('… o con las flechas, de a un lugar.', 2200, { wait: false });
  await demo.click(page.getByRole('button', { name: 'Bajar A-106' }), 800);
  await demo.click(page.getByRole('button', { name: 'Bajar A-106' }), 450);
  await demo.pause(800);
  await demo.caption('Los cambios se guardan al momento, para toda la familia.', 2800);

  // After the lottery
  await demo.as('member@example.com', '/projects/2/lottery', {
    title: 'Después del sorteo',
    description: 'En Los Ceibos, el sorteo ya se ejecutó.',
  });
  await demo.caption('La página muestra qué vivienda le tocó a su familia.', 2800);
  await demo.scrollTo(page.getByRole('heading', { name: 'Resultados' }), 1300);
  await demo.caption('Y la de cada familia del proyecto.', 2400);
  await demo.scrollTo(page.getByRole('heading', { name: 'El sorteo terminó' }), 1100);
  await demo.click(page.getByRole('link', { name: 'Verificar el resultado' }));
  await page.waitForURL(/\/lottery\/runs\//);
  await page.waitForLoadState('networkidle');
  await demo.caption(
    'El registro del sorteo: toda la información usada para el sorteo, guardada al momento de ejecutarlo y no modificable.',
    3800,
  );
  await demo.scrollTo(page.getByRole('heading', { name: 'Cada familia', exact: true }), 1300);
  await demo.caption('Qué le tocó a cada familia, y en qué lugar de su orden estaba.', 3200);
  await demo.scrollTo(
    page.getByRole('heading', { name: 'El orden de cada familia, tal como quedó registrado' }),
    1300,
  );
  await demo.caption('Y el orden de cada familia, para que cualquiera pueda comprobarlo.', 2800, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: 'Barrios Álvarez' }), 900);
  await demo.pause(2400);
}
