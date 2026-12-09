import { artisan } from '../lib.mjs';

/** An admin draws the project's plan: a street, a green area, the units in their places. */
export default async function (demo) {
  // Barrio Sur's plan as the demo leaves it: its ten units in a row, nothing else drawn
  const project = artisan(`
    $project = App\\Models\\Project::firstWhere('name', 'Cooperativa Barrio Sur');
    $project->plan->items()->delete();
    foreach ($project->units()->orderBy('identifier')->get() as $unit) {
      app(App\\Services\\PlanService::class)->place($unit);
    }
    echo $project->id;
  `)
    .split('\n')
    .pop();

  const page = await demo.open('admin@example.com', `/projects/${project}/units/edit`);
  const editor = page.getByRole('application', { name: 'Editor del plano' });
  await demo.scrollTo(page.getByRole('heading', { name: 'Plano', exact: true }), 0);
  await demo.record();

  await demo.chapter(
    'Dibujar el plano',
    'El plano del terreno, dibujado por la cooperativa: las familias lo usan para elegir.',
  );
  await demo.click(page.getByRole('button', { name: 'Pantalla completa' }));
  await demo.pause(900);

  // Where on the drawing, as fractions of it
  const at = (fx, fy) => demo.within(editor, fx, fy);
  const moveTo = async (shape, fx, fy, ms) => {
    const box = await shape.boundingBox();
    const target = await at(fx, fy);
    await demo.dragBy(
      shape,
      target.x - (box.x + box.width / 2),
      target.y - (box.y + box.height / 2),
      ms,
    );
  };

  await demo.caption('Las viviendas se acomodan arrastrándolas.', 2400, { wait: false });
  const row = ['B-01', 'B-02', 'B-03', 'B-04'];
  for (const [index, name] of row.entries()) {
    await moveTo(
      editor.getByRole('button', { name, exact: true }),
      0.18 + index * 0.085,
      0.42,
      900,
    );
  }

  await demo.caption('Una calle, un área verde, el salón comunal: un clic cada una.', 2800, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: 'Calle', exact: true }));
  await demo.pause(500);
  await moveTo(editor.getByRole('button', { name: 'Calle' }).last(), 0.5, 0.8, 1000);
  await demo.click(page.getByRole('button', { name: 'Área verde', exact: true }));
  await demo.pause(500);
  await moveTo(editor.getByRole('button', { name: 'Área verde' }).last(), 0.72, 0.45, 1000);
  await demo.click(page.getByRole('button', { name: 'Espacio común', exact: true }));
  await demo.pause(500);
  await moveTo(editor.getByRole('button', { name: 'Espacio común' }).last(), 0.86, 0.2, 1000);

  await demo.caption('Se guarda solo, y lo ven todas las familias.', 2800);
  await demo.press('Escape');
  await demo.pause(600);
}
