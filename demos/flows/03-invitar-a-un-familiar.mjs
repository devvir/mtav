import { artisan } from '../lib.mjs';

const EMAIL = 'pablo.pereira@example.com';
const TOKEN = 'demo-invitacion-de-pablo-pereira-a-las-acacias';

/** A member invites someone into her family; he follows the emailed link and is in. */
export default async function (demo) {
  artisan(`
    App\\Models\\Invitation::where('email', '${EMAIL}')->delete();
    DB::table('users')->where('email', '${EMAIL}')->delete();
  `);

  const page = await demo.open('member@example.com', '/projects/1');
  await demo.record();

  await demo.chapter('Invitar a un familiar', 'Cada familia suma a su gente: basta un correo.');
  await demo.click(page.getByRole('link', { name: 'Invitar a un familiar' }).first());
  await page.waitForURL(/\/invitations/);

  await demo.type(page.getByRole('textbox', { name: 'Su correo' }), EMAIL, { delay: 45 });
  await demo.type(page.getByRole('textbox', { name: 'Nombre' }), 'Pablo');
  await demo.type(page.getByRole('textbox', { name: 'Apellido' }), 'Pereira');
  await demo.click(page.getByRole('button', { name: 'Enviar invitación' }));
  await demo.pause(1200);
  await demo.caption('Pablo recibe un correo con un enlace para sumarse a la familia.', 3000);

  // The emailed link: the invitation just sent, its secret one the camera can follow
  artisan(`
    App\\Models\\Invitation::where('email', '${EMAIL}')->latest('id')->first()
      ->update(['token_hash' => App\\Models\\Invitation::hashToken('${TOKEN}')]);
  `);
  await demo.as(null, `/invitations/${TOKEN}`, {
    title: 'Desde su correo',
    description: 'Pablo abre la invitación.',
  });
  await demo.caption('Solo le falta elegir una contraseña.', 2200, { wait: false });
  await demo.type(page.getByRole('textbox', { name: 'Contraseña', exact: true }), 'cooperativa');
  await demo.type(page.getByRole('textbox', { name: 'Repite la contraseña' }), 'cooperativa');
  await demo.click(page.getByRole('button', { name: /^Sumarme a / }));
  await page.waitForURL((url) => !url.pathname.startsWith('/invitations'));
  await page.waitForLoadState('networkidle');
  await demo.pause(1000);
  await demo.caption('Ya está en el proyecto, en la familia Pereira Morales.', 3200);
}
