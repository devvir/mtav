import { artisan } from '../lib.mjs';

const NAME = 'Cooperativa La Esperanza';

/** Someone starts a project, becomes its first admin, and sees what is left before its lottery. */
export default async function (demo) {
  artisan(`
    App\\Models\\Project::withTrashed()->where('name', '${NAME}')->get()
      ->each(fn ($p) => app(App\\Services\\ProjectService::class)->purge($p));
  `);

  const page = await demo.open('admin@example.com', '/projects');
  await demo.record();

  await demo.chapter(
    'Crear un proyecto',
    'Quien empieza una cooperativa la crea en MTAV, y queda como su primer administrador.',
  );
  await demo.click(page.getByRole('main').getByRole('link', { name: 'Crear un proyecto' }).first());
  await page.waitForURL(/\/projects\/create/);

  await demo.type(page.getByRole('textbox', { name: 'Nombre' }), NAME);
  await demo.type(
    page.getByRole('textbox', { name: 'Descripción' }),
    'Veinte viviendas por ayuda mutua en el Cerro, para familias del barrio.',
    { delay: 35 },
  );
  await demo.type(page.getByRole('combobox', { name: 'Organización' }), 'FUCVAM');
  await demo.press('Escape');

  await demo.hover(page.getByRole('checkbox', { name: 'Foro' }), 900);
  await demo.caption(
    'Elige qué incluye: eventos, fotos y archivos, foro, chat y el Asistente.',
    3000,
  );
  await demo.click(page.getByRole('button', { name: 'Crear el proyecto' }));
  await page.waitForURL((url) => !url.pathname.endsWith('/create'));
  await page.waitForLoadState('networkidle');
  await demo.pause(1200);

  await demo.caption(
    'La puesta a punto guía los pasos: tipos de vivienda, viviendas, familias y la fecha del sorteo.',
    4200,
  );
  await demo.pause(600);

  // Off camera, the project goes: a person may hold only so many projects not yet approved
  artisan(`
    App\\Models\\Project::withTrashed()->where('name', '${NAME}')->get()
      ->each(fn ($p) => app(App\\Services\\ProjectService::class)->purge($p));
  `);
}
