import { artisan } from '../lib.mjs';

/** Las Acacias before its lottery, with its date set: now, or three weeks away */
const before = (date) => `
  $project = App\\Models\\Project::find(1);
  $project->units()->update(['family_id' => null]);
  DB::table('lottery_runs')->where('project_id', 1)->delete();
  $project->lottery->update(['start_date' => ${date}, 'description' => 'El sorteo de las viviendas se realizará en el salón comunal.']);
`;

/** The lottery as its admins run it: its date and words, whether it is ready, running it, following it, undoing it. */
export default async function (demo) {
  artisan(before('now()->subMinutes(5)'));

  const page = await demo.open('admin@example.com', '/projects/1/lottery');
  const tools = page.getByRole('region', { name: 'Ejecutar el sorteo' });
  await demo.record();

  await demo.chapter(
    'El sorteo, para la administración',
    'Prepararlo, ejecutarlo, y deshacerlo si algo salió mal.',
  );

  // Its date and description
  await demo.scrollTo(tools, 1200);
  await demo.caption('La fecha del sorteo: desde ese momento se puede ejecutar.', 2800, {
    wait: false,
  });
  await demo.click(tools.getByRole('button', { name: 'Fecha' }), 900);
  await demo.pause(1800);
  await demo.press('Escape');
  await demo.caption('Y lo que las familias leen sobre él.', 2400, { wait: false });
  const description = tools.getByRole('textbox', { name: 'Descripción' });
  await demo.click(description, 800);
  await page.keyboard.press('End');
  await description.pressSequentially(' Empieza puntual.', { delay: 60 });
  await demo.click(tools.getByRole('button', { name: 'Guardar' }));
  await demo.pause(1200);

  // Ready?
  await demo.scrollTo(tools.getByRole('heading', { name: 'Preparación' }), 1100);
  await demo.caption(
    'La preparación: cada tipo de vivienda, con tantas viviendas como familias.',
    3400,
  );

  // Running it
  await demo.click(tools.getByRole('button', { name: 'Ejecutar el sorteo', exact: true }));
  const confirm = page.getByRole('dialog', { name: '¿Ejecutar el sorteo ahora?' });
  await demo.caption('El administrador confirma la ejecución del sorteo.', 2600, { wait: false });
  await demo.type(confirm.getByRole('textbox'), 'SORTEAR', { delay: 120 });
  await demo.click(confirm.getByRole('button', { name: 'Ejecutar el sorteo', exact: true }));
  const anyway = page.getByRole('button', { name: 'Ejecutar el sorteo igual' });
  if (await anyway.isVisible({ timeout: 1500 }).catch(() => false)) await demo.click(anyway);
  await demo.caption('Todos lo siguen paso a paso, en el momento.', 3600, { wait: false });
  await page
    .getByText(/El sorteo terminó/)
    .first()
    .waitFor({ timeout: 60000 });
  await demo.pause(1200);
  await demo.caption(
    'Terminado: cada familia ya tiene su vivienda, y el sorteo su registro.',
    3200,
  );

  // Undoing it
  const invalidate = page.getByRole('button', { name: /^Invalidar/ }).first();
  await demo.reveal(invalidate);
  await demo.caption('Si algo salió mal, se puede invalidar, con un motivo que todos leen.', 3200, {
    wait: false,
  });
  await demo.click(invalidate, 900);
  const reason = page.getByRole('dialog');
  await demo.type(
    reason.getByRole('textbox').first(),
    'Faltaba una familia por cargar sus preferencias.',
    { delay: 40 },
  );
  await demo.click(reason.getByRole('button', { name: /^Invalidar/ }).last());
  await demo.pause(1800);
  await demo.caption(
    'Las viviendas vuelven a quedar libres, y el sorteo se puede ejecutar de nuevo.',
    3200,
  );

  // Off camera, Las Acacias goes back to waiting for its lottery
  artisan(before('now()->addWeeks(3)->setTime(19, 0)'));
}
