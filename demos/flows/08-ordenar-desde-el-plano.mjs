import { artisan } from '../lib.mjs';

/** A family ranks a unit straight from the plan, dropping it on a place of its list. */
export default async function (demo) {
  // María's family (Las Acacias) ranks its units in this order, A-005 last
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
  const slots = page.locator('[data-slot]');
  await demo.scrollTo(page.getByRole('heading', { name: 'Plano del proyecto' }), 0);
  await demo.record();

  await demo.chapter(
    'Ordenar desde el plano',
    'Las viviendas también se ordenan desde el plano, viendo dónde queda cada una.',
  );
  await demo.caption('Cada vivienda de su tipo muestra su lugar en el orden de la familia.', 3000);
  await demo.hover(unit('A-005'), 900);
  await demo.caption('La A-005 está última, y María la quiere segunda.', 3000, {
    wait: false,
  });
  await demo.pause(1200);
  await demo.drag(unit('A-005'), slots.nth(1), { ms: 1900 });
  await demo.pause(1000);
  await demo.caption('Queda segunda, y el resto se corre un lugar.', 2800);

  await demo.caption('Un clic en una vivienda la señala en la lista.', 2400, { wait: false });
  await demo.click(unit('A-006'), 900);
  await demo.pause(2000);
}
