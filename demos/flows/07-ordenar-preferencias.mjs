import { artisan } from '../lib.mjs';

/** A family orders the units of its type: by dragging, and with the arrows. */
export default async function (demo) {
  // María's family (Las Acacias) ranks its units in this order, A-005 last
  artisan(`
    $family = App\\Models\\User::firstWhere('email', 'member@example.com')->membershipIn(App\\Models\\Project::find(1))->family;
    $order = ['A-006', 'A-106', 'A-004', 'A-003', 'A-103', 'A-104', 'A-105', 'A-204', 'A-205', 'A-206', 'A-203', 'A-005'];
    $ids = App\\Models\\Unit::where('unit_type_id', $family->unit_type_id)->pluck('id', 'identifier');
    app(App\\Services\\Lottery\\PreferencesService::class)->rank($family, array_map(fn ($u) => $ids[$u], $order));
  `);

  const page = await demo.open('member@example.com', '/projects/1/lottery');
  await demo.record();

  await demo.chapter(
    'Ordenar las preferencias',
    'Cada familia ordena las viviendas de su tipo, de la que más quiere a la que menos.',
  );
  await demo.caption(
    'El plano resalta las viviendas de su tipo, con el lugar que ocupan en su orden.',
    3200,
  );

  const list = page
    .locator('ul, ol')
    .filter({ has: page.getByRole('button', { name: /^Mover / }) });
  await demo.moveTo(1180, 420, 600); // the hand leaves the plan before the page scrolls
  await demo.scrollTo(page.getByRole('heading', { name: 'Tus preferencias', exact: true }), 1300);
  await demo.caption('María quiere la A-005 más arriba: la lleva al sexto lugar.', 2400, {
    wait: false,
  });
  await demo.drag(
    page.getByRole('button', { name: /^Mover A-005,/ }),
    list.getByRole('listitem').nth(5),
    { ms: 1800 },
  );
  await demo.pause(900);

  await demo.caption('Los cambios se guardan al momento, para toda la familia.', 2600);
  await demo.caption('También puede usar las flechas, de a un lugar por vez.', 2200, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: 'Subir A-003' }), 800);
  await demo.click(page.getByRole('button', { name: 'Subir A-003' }), 450);
  await demo.pause(1400);
}
