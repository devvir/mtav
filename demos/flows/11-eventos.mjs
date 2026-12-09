import { artisan } from '../lib.mjs';

const TITLE = 'Asamblea de fin de año';

/** An admin publishes an event asking who will come; a member answers. */
export default async function (demo) {
  artisan(
    `App\\Models\\Event::withoutGlobalScopes()->where('project_id', 1)->where('title', '${TITLE}')->forceDelete();`,
  );

  const page = await demo.open('admin@example.com', '/projects/1/events');
  await demo.record();

  await demo.chapter(
    'Eventos',
    'Asambleas, jornadas de trabajo y talleres, en un mismo calendario.',
  );
  await demo.click(page.getByRole('button', { name: 'Crear un evento' }));
  const form = page.getByRole('dialog', { name: 'Crear un evento' });
  await demo.type(form.getByRole('textbox', { name: 'Título' }), TITLE);
  await demo.type(
    form.getByRole('textbox', { name: 'Descripción' }),
    'Balance del año y calendario de jornadas para el verano.',
    { delay: 35 },
  );
  await demo.type(form.getByRole('textbox', { name: 'Lugar' }), 'Salón comunal, Av. Italia 3456', {
    delay: 45,
  });

  // The date and time, on the calendar
  await demo.click(form.getByRole('button', { name: 'Empieza' }));
  const calendar = page.getByRole('dialog').filter({ has: page.getByRole('table') });
  await demo.click(calendar.getByRole('button', { name: '19 diciembre 2026' }));
  await demo.click(calendar.locator('input').first());
  await page.keyboard.type('1000', { delay: 140 });
  await demo.click(calendar.getByRole('button').last());

  await demo.click(form.getByRole('checkbox', { name: 'Preguntar si van a ir' }));
  await demo.caption('Andrés pide que cada uno avise si va.', 2200, { wait: false });
  await demo.click(form.getByRole('button', { name: 'Crear el evento' }), 900);
  await demo.pause(1500);

  await demo.as('member@example.com', '/projects/1/events', {
    title: 'Para María',
    description: 'El evento le aparece a toda la cooperativa.',
  });
  const event = page.getByRole('link', { name: TITLE });
  await demo.reveal(event);
  await demo.click(event, 900);
  const details = page.getByRole('dialog', { name: TITLE });
  await details.waitFor();
  await demo.pause(1400);
  await demo.caption('María confirma que va.', 2000, { wait: false });
  await demo.click(details.getByRole('button', { name: 'Sí' }), 900);
  await demo.pause(1200);
  await demo.caption(
    'La administración sabe cuántos van, y cada uno puede cambiar su respuesta.',
    3600,
  );
}
