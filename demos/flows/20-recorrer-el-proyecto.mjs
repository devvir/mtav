/** A member finds her way around the project: its home, its people, its units, its events, what is new. */
export default async function (demo) {
  const page = await demo.open('member@example.com', '/projects/1');
  const nav = page.getByRole('navigation').first();
  await demo.record();

  await demo.chapter(
    'Recorrer el proyecto',
    'Todo lo de la cooperativa, a un clic: su gente, sus viviendas, su agenda.',
  );

  // Home
  await demo.caption('El inicio muestra el proyecto de un vistazo.', 2600);
  await demo.hover(page.getByRole('link', { name: /^Familias \d+/ }), 800);
  await demo.caption('Cuántas familias, personas y viviendas tiene.', 2400);
  await demo.hover(page.getByRole('link', { name: /^Sorteo/ }).last(), 800);
  await demo.caption('Cuándo es el sorteo, y que revise el orden de su familia.', 2600);
  await demo.scrollTo(page.getByRole('heading', { name: 'Compartido recientemente' }), 1200);
  await demo.caption('Lo último que se compartió, y los próximos eventos.', 2800);

  // People
  await demo.click(nav.getByRole('link', { name: 'Cooperativistas' }), 900);
  await page.getByRole('heading', { name: /^Cooperativistas/ }).waitFor();
  await demo.caption(
    'Las familias del proyecto, cada una con su gente y su tipo de vivienda.',
    3000,
  );
  const own = page.getByRole('link', { name: /^Pereira Morales/ }).first();
  await demo.click(own, 900);
  const family = page.getByRole('dialog', { name: 'Pereira Morales' });
  await family.waitFor();
  await demo.caption('La familia de María: quiénes son, y su tipo de vivienda.', 3000);
  await demo.click(family.getByRole('button', { name: 'Cerrar' }), 700);

  await demo.click(page.getByRole('link', { name: 'Miembros', exact: true }), 800);
  await demo.caption('La búsqueda encuentra familias, personas y administradores.', 2400, {
    wait: false,
  });
  await demo.type(page.getByRole('searchbox', { name: 'Buscar familias o personas' }), 'Silva');
  await demo.pause(900);
  await demo.click(page.getByRole('link', { name: /Andrés Silva/ }).first(), 900);
  const person = page.getByRole('dialog', { name: /Andrés Silva/ });
  await person.waitFor();
  await demo.pause(2400);
  await demo.click(person.getByRole('button', { name: 'Cerrar' }), 700);
  await demo.click(page.getByRole('link', { name: 'Administradores', exact: true }), 800);
  await demo.caption('Y quiénes administran el proyecto, por si hay que escribirles.', 2800);

  // Units
  await demo.click(nav.getByRole('link', { name: 'Viviendas' }), 900);
  await page.waitForURL(/\/units/);
  await demo.caption('Las viviendas, por tipo, y el plano del terreno.', 2600);
  await demo.click(page.getByRole('link', { name: 'A-005', exact: true }), 900);
  const unit = page.getByRole('dialog', { name: 'A-005' });
  await unit.waitFor();
  await demo.caption('Cada vivienda muestra dónde queda en el plano.', 2800);
  await demo.click(unit.getByRole('button', { name: 'Cerrar' }), 700);

  // Events
  await demo.click(nav.getByRole('link', { name: 'Eventos' }), 900);
  await page.waitForURL(/\/events/);
  await demo.caption('La agenda: asambleas, jornadas de trabajo, talleres.', 2600);
  await demo.click(page.getByRole('link', { name: 'Pasados', exact: true }), 800);
  await demo.caption('Y lo que ya pasó, para volver a mirarlo.', 2400);

  // What is new
  await demo.click(page.getByRole('button', { name: /^Notificaciones/ }).first(), 900);
  await demo.caption('Las novedades del proyecto llegan como notificaciones.', 3000);
  await demo.press('Escape');
  await demo.pause(800);
}
