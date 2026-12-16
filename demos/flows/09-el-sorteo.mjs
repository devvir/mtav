import { artisan } from '../lib.mjs';

// Who each half is, above it
const ADMIN = { text: 'ADMINISTRACIÓN  ·  Andrés', color: '0x2f6fb0' };
const FAMILY = { text: 'FAMILIA  ·  María', color: '0x2e8b57' };

/** Las Acacias' state before its lottery, with its date set: now, or three weeks away */
const before = (date) => `
  $project = App\\Models\\Project::find(1);
  $project->units()->update(['family_id' => null]);
  DB::table('lottery_runs')->where('project_id', 1)->delete();
  $project->lottery->update(['start_date' => ${date}]);
`;

/** The admin runs the lottery; a family watches it happen on its phone, and learns its unit. */
export default async function (demo) {
  artisan(before('now()->subMinutes(5)'));

  const admin = await demo.window('admin@example.com', '/projects/1/lottery', 'left', ADMIN);
  const family = await demo.window('member@example.com', '/projects/1/lottery', 'right', FAMILY);
  await admin.reveal(
    admin.page.getByRole('button', { name: 'Ejecutar el sorteo', exact: true }),
    'center',
    0,
  );
  await demo.record();

  await demo.chapter(
    'El sorteo',
    'Llegó el día: Andrés ejecuta el sorteo, y María lo sigue desde su casa.',
  );

  await admin.click(admin.page.getByRole('button', { name: 'Ejecutar el sorteo', exact: true }));
  const confirm = admin.page.getByRole('dialog', { name: '¿Ejecutar el sorteo ahora?' });
  await admin.caption('El administrador confirma la ejecución del sorteo.', 2600, { wait: false });
  await admin.type(confirm.getByRole('textbox'), 'SORTEAR', { delay: 120 });
  await admin.click(confirm.getByRole('button', { name: 'Ejecutar el sorteo', exact: true }));
  const anyway = admin.page.getByRole('button', { name: 'Ejecutar el sorteo igual' });
  if (await anyway.isVisible({ timeout: 1500 }).catch(() => false)) await admin.click(anyway);

  await family.caption('Todas las familias lo ven paso a paso, en el momento.', 4000, {
    wait: false,
  });
  await demo.pause(4500);
  await family.page.getByText('Tu familia recibió').waitFor({ timeout: 60000 });
  await family.reveal(family.page.getByText('Tu familia recibió'), 'center', 800);
  await family.caption(
    'A cada familia le toca una vivienda lo más arriba posible en su orden.',
    4200,
  );
  await demo.pause(1200);

  // Off camera, Las Acacias goes back to waiting for its lottery
  artisan(before('now()->addWeeks(3)->setTime(19, 0)'));
}
