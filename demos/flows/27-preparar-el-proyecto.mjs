import { artisan } from '../lib.mjs';

const NAME = 'Cooperativa Los Sauces';
const php = (value) => `'${value.replaceAll("'", "\\'")}'`;
const UNITS = [
  ...['A-01', 'A-02', 'A-03', 'A-04'].map((u) => [u, '2 dormitorios']),
  ...['B-01', 'B-02', 'B-03'].map((u) => [u, '3 dormitorios']),
];
const FAMILIES = [
  ['Méndez Rocha', '2 dormitorios', 'cecilia.mendez@example.com', 'Cecilia', 'Méndez'],
  ['Arrieta Sosa', '3 dormitorios', 'jorge.arrieta@example.com', 'Jorge', 'Arrieta'],
  ['Cabral Núñez', '2 dormitorios', 'ines.cabral@example.com', 'Inés', 'Cabral'],
];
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

/** What the admins set up before the lottery: the project, its unit types and units, its plan, its families, its date. */
export default async function (demo) {
  // A project just created by Andrés, nothing in it yet
  const project = artisan(`
    App\\Models\\Project::withTrashed()->where('name', ${php(NAME)})->get()
      ->each(fn ($p) => app(App\\Services\\ProjectService::class)->purge($p));
    App\\Models\\Invitation::whereIn('email', [${FAMILIES.map(([, , email]) => php(email)).join(', ')}])->delete();
    $admin = App\\Models\\User::firstWhere('email', 'admin@example.com');
    echo app(App\\Services\\ProjectService::class)->create($admin, [
      'name' => ${php(NAME)},
      'description' => 'Siete viviendas por ayuda mutua en Sayago, para familias de la zona.',
    ])->id;
  `)
    .split('\n')
    .pop();

  const page = await demo.open('admin@example.com', `/projects/${project}/manage`);
  const nav = page.getByRole('navigation').first();
  await demo.record();

  await demo.chapter(
    'Preparar el proyecto',
    'Lo que la administración deja listo: tipos de vivienda, viviendas, plano, familias y fecha.',
  );

  // The setup, and the project itself
  await demo.caption(
    'La puesta a punto muestra qué falta, paso a paso, en el camino al sorteo.',
    3400,
  );
  await demo.click(page.getByRole('link', { name: 'Proyecto', exact: true }), 900);
  await page.waitForURL(/\/manage\/settings/);
  await demo.caption('El proyecto: su nombre, su descripción, y qué incluye.', 2800);
  await demo.click(page.getByRole('button', { name: 'Configuración avanzada' }), 900);
  await demo.caption('Quién puede encontrarlo y sumarse, y si admite invitados.', 2800);
  await demo.scrollTo(page.getByRole('heading', { name: 'Descargar sus listas' }), 1100);
  await demo.caption('Y sus listas, como planillas: cooperativistas, familias, viviendas.', 3000);

  // Unit types
  await demo.click(nav.getByRole('link', { name: 'Viviendas' }), 900);
  await page.waitForURL(/\/units/);
  await demo.caption('Primero, los tipos de vivienda: cada familia recibe una de su tipo.', 3000, {
    wait: false,
  });
  for (const [index, [name, description]] of [
    ['2 dormitorios', 'Unos 60 m², con patio de servicio.'],
    ['3 dormitorios', 'Dúplex de unos 75 m².'],
  ].entries()) {
    if (index === 1) await demo.fast(4);
    await demo.click(
      page.getByRole('button', { name: /^Agregar (un|el primer) tipo de vivienda$/ }).first(),
    );
    const form = page.getByRole('dialog', { name: 'Agregar un tipo de vivienda' });
    await demo.type(form.getByRole('textbox', { name: 'Nombre' }), name);
    await demo.type(form.getByRole('textbox', { name: 'Descripción' }), description, { delay: 40 });
    await demo.click(form.getByRole('button', { name: 'Agregar el tipo de vivienda' }));
    await form.waitFor({ state: 'hidden' });
  }
  await demo.normal();

  // Units
  await demo.caption('Después, sus viviendas, una tras otra.', 2400, { wait: false });
  await demo.click(
    page.getByRole('button', { name: /^Agregar (viviendas|la primera vivienda)$/ }).first(),
  );
  const units = page.getByRole('dialog', { name: /^Agregar viviendas/ });
  for (const [index, [name, type]] of UNITS.entries()) {
    if (index === 1) await demo.fast(6);
    await units.getByRole('combobox', { name: 'Tipo de vivienda' }).selectOption({ label: type });
    await demo.type(units.getByRole('textbox', { name: 'Nombre o número' }), name);
    const last = index === UNITS.length - 1;
    await demo.click(
      units.getByRole('button', {
        name: last ? 'Agregar la vivienda' : 'Agregar y seguir con otra',
      }),
      500,
    );
    await demo.pause(400);
  }
  await demo.normal();

  // The plan
  await demo.click(page.getByRole('button', { name: 'Editar el plano' }));
  const editor = page.getByRole('application', { name: 'Editor del plano' });
  await editor.waitFor();
  await demo.click(page.getByRole('button', { name: 'Pantalla completa' }));
  await demo.pause(900);
  const place = async (shape, fx, fy, ms = 900) => {
    const box = await shape.boundingBox();
    const { x, y } = await demo.within(editor, fx, fy);
    await demo.dragBy(shape, x - (box.x + box.width / 2), y - (box.y + box.height / 2), ms);
  };
  const shape = (name) => editor.getByRole('button', { name, exact: true }).last();
  await demo.caption(
    'El plano: las viviendas nuevas esperan arriba; cada una se lleva a su lugar.',
    3200,
    { wait: false },
  );
  await place(shape('A-01'), 0.16, 0.36, 1100);
  await place(shape('A-02'), 0.24, 0.36, 1100);
  await demo.fast(6);
  for (const [index, name] of ['A-03', 'A-04'].entries())
    await place(shape(name), 0.32 + index * 0.08, 0.36);
  for (const [index, name] of ['B-01', 'B-02', 'B-03'].entries())
    await place(shape(name), 0.6 + index * 0.08, 0.36);
  for (const [kind, fx, fy] of [
    ['Calle', 0.5, 0.58],
    ['Área verde', 0.3, 0.8],
    ['Espacio común', 0.72, 0.8],
  ]) {
    await demo.click(page.getByRole('button', { name: kind, exact: true }));
    await demo.pause(300);
    await place(editor.getByRole('button', { name: kind }).last(), fx, fy);
  }
  await demo.normal();
  await demo.caption('Cada cambio se puede deshacer…', 2000, { wait: false });
  await demo.click(page.getByRole('button', { name: 'Deshacer' }), 800);
  await demo.pause(700);
  await demo.click(page.getByRole('button', { name: 'Rehacer' }), 600);
  await demo.caption('… y los edificios de varios pisos, se dibujan piso por piso.', 3000, {
    wait: false,
  });
  await demo.hover(page.getByRole('button', { name: 'Agregar un piso' }), 900);
  await demo.pause(2400);
  await demo.caption('Se guarda solo, y las familias lo ven al ordenar sus viviendas.', 3000);
  await demo.press('Escape');

  // Families
  await demo.click(nav.getByRole('link', { name: 'Cooperativistas' }), 900);
  await page.getByRole('heading', { name: /^Cooperativistas/ }).waitFor();
  await demo.caption(
    'Las familias: cada una con su tipo de vivienda, y alguien que recibe la invitación.',
    3400,
    {
      wait: false,
    },
  );
  for (const [index, [family, type, email, first, last]] of FAMILIES.entries()) {
    if (index === 1) await demo.fast(4);
    await demo.click(
      page.getByRole('button', { name: /^Agregar (una|la primera) familia$/ }).first(),
    );
    const form = page.getByRole('dialog', { name: 'Agregar una familia' });
    await demo.type(form.getByRole('textbox', { name: 'Nombre' }).first(), family);
    await form.getByRole('combobox', { name: 'Tipo de vivienda' }).selectOption({ label: type });
    await demo.type(form.getByRole('textbox', { name: 'Correo de alguien de la familia' }), email, {
      delay: 40,
    });
    await demo.type(form.getByRole('textbox', { name: 'Nombre' }).nth(1), first);
    await demo.type(form.getByRole('textbox', { name: 'Apellido' }), last);
    await demo.click(form.getByRole('button', { name: 'Agregar e invitar' }));
    const card = page.getByRole('dialog', { name: family });
    await card.waitFor();
    await demo.pause(index === 0 ? 1600 : 400);
    for (let tries = 0; (await card.isVisible()) && tries < 3; tries++) {
      await demo.click(card.getByRole('button', { name: 'Cerrar' }));
      await card.waitFor({ state: 'hidden', timeout: 2500 }).catch(() => {});
    }
  }
  await demo.normal();

  // The date
  await demo.click(nav.getByRole('link', { name: 'Sorteo' }), 900);
  await page.waitForURL(/\/lottery/);
  const tools = page.getByRole('region', { name: 'Ejecutar el sorteo' });
  await demo.scrollTo(tools, 1100);
  await demo.caption('Por último, la fecha del sorteo.', 2400, { wait: false });
  await demo.click(tools.getByRole('button', { name: 'Fecha' }), 900);
  const day = new Date(Date.now() + 21 * 24 * 3600 * 1000);
  const calendar = page.getByRole('dialog').filter({ has: page.getByRole('table') });
  const month = calendar.getByRole('button', {
    name: `${day.getDate()} ${MONTHS[day.getMonth()]} ${day.getFullYear()}`,
    exact: true,
  });
  if (!(await month.isVisible().catch(() => false)))
    await demo.click(calendar.getByRole('button').nth(2), 600);
  await demo.click(month, 800);
  await demo.click(calendar.locator('input').first(), 600);
  await page.keyboard.type('1900', { delay: 140 });
  await demo.click(calendar.getByRole('button').last(), 600);
  await demo.click(tools.getByRole('button', { name: 'Guardar' }));
  await demo.pause(1400);

  await demo.click(page.getByRole('link', { name: 'Configuración' }).first(), 900);
  await page.waitForURL(/\/manage/);
  await page.waitForLoadState('networkidle');
  await demo.caption('El proyecto está listo: las familias ya tienen su invitación.', 3200);

  // Off camera, the project goes: a person may hold only so many projects not yet approved
  artisan(`
    App\\Models\\Project::withTrashed()->where('name', '${NAME}')->get()
      ->each(fn ($p) => app(App\\Services\\ProjectService::class)->purge($p));
  `);
}
