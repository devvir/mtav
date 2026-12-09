import { artisan } from '../lib.mjs';

/** An admin adds a unit type, and units of that type. */
export default async function (demo) {
  // Nuevo Horizonte has its eight units of 2 dormitorios, and no other type
  const project = artisan(`
    $project = App\\Models\\Project::firstWhere('name', 'Cooperativa Nuevo Horizonte');
    $types = $project->unitTypes()->where('name', '!=', '2 dormitorios')->pluck('id');
    App\\Models\\PlanItem::whereIn('unit_id', $project->units()->whereIn('unit_type_id', $types)->pluck('id'))->delete();
    DB::table('units')->whereIn('unit_type_id', $types)->delete();
    DB::table('unit_types')->whereIn('id', $types)->delete();
    echo $project->id;
  `)
    .split('\n')
    .pop();

  const page = await demo.open('admin@example.com', `/projects/${project}/units`);
  await demo.record();

  await demo.chapter(
    'Tipos de vivienda y viviendas',
    'Cada familia se anota para un tipo de vivienda, y en el sorteo recibe una de ese tipo.',
  );
  await demo.caption('Nuevo Horizonte tiene ocho viviendas de 2 dormitorios.', 2600);

  await demo.click(page.getByRole('button', { name: 'Agregar un tipo de vivienda' }));
  const type = page.getByRole('dialog', { name: 'Agregar un tipo de vivienda' });
  await demo.type(type.getByRole('textbox', { name: 'Nombre' }), '3 dormitorios');
  await demo.type(
    type.getByRole('textbox', { name: 'Descripción' }),
    'Dúplex de unos 75 m², con patio al fondo.',
    { delay: 40 },
  );
  await demo.click(type.getByRole('button', { name: 'Agregar el tipo de vivienda' }));
  await demo.pause(900);

  await demo.caption('Ahora, sus viviendas: una por una, o varias seguidas.', 2400, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: 'Agregar viviendas' }));
  const units = page.getByRole('dialog', { name: /^Agregar viviendas/ });
  await units
    .getByRole('combobox', { name: 'Tipo de vivienda' })
    .selectOption({ label: '3 dormitorios' });
  for (const [index, name] of ['B-01', 'B-02', 'B-03'].entries()) {
    await demo.type(units.getByRole('textbox', { name: 'Nombre o número' }), name);
    await demo.click(
      units.getByRole('button', {
        name: index < 2 ? 'Agregar y seguir con otra' : 'Agregar la vivienda',
      }),
      600,
    );
    await demo.pause(500);
  }
  await demo.pause(800);
  await demo.caption('Las viviendas nuevas esperan su lugar en el plano del proyecto.', 3200);
}
