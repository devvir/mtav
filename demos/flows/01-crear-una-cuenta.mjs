import { artisan } from '../lib.mjs';

const EMAIL = 'lucia.fernandez@example.com';

/** Someone creates an account, and confirms it from the link emailed to her. */
export default async function (demo) {
  artisan(`DB::table('users')->where('email', '${EMAIL}')->delete();`);

  const page = await demo.open(null, '/');
  await demo.record();

  await demo.chapter(
    'Crear una cuenta',
    'Cualquier persona puede crear su cuenta, con su correo o con Google.',
  );
  await demo.caption('Lucía entra a MTAV por primera vez.', 2200);
  await demo.click(
    page.getByRole('main').getByRole('button', { name: 'Crear una cuenta' }).first(),
  );
  await page.waitForURL(/\/register/);
  await page.waitForLoadState('networkidle');

  const form = page.getByRole('dialog', { name: 'Crear una cuenta' });
  await demo.hover(form.getByRole('link', { name: 'Continuar con Google' }), 700);
  await demo.caption('Puede entrar con Google, o crear la cuenta con su correo.', 2400);
  await demo.type(form.getByRole('textbox', { name: 'Nombre', exact: true }), 'Lucía');
  await demo.type(form.getByRole('textbox', { name: 'Apellido' }), 'Fernández');
  await demo.type(form.getByRole('textbox', { name: 'Correo' }), EMAIL, { delay: 45 });
  await demo.type(form.getByRole('textbox', { name: 'Contraseña', exact: true }), 'cooperativa');
  await demo.type(form.getByRole('textbox', { name: 'Repite la contraseña' }), 'cooperativa');
  await demo.click(form.getByRole('button', { name: 'Crear la cuenta' }));
  await page.waitForURL(/\/login/);
  await demo.pause(600);
  await demo.caption(
    'MTAV le envía un correo con un enlace, para confirmar que la dirección es suya.',
    3400,
  );

  // The emailed link, followed signed in as the form above left her
  const link = artisan(`
    $user = App\\Models\\User::firstWhere('email', '${EMAIL}');
    echo URL::temporarySignedRoute('verification.verify', now()->addHour(), ['id' => $user->id, 'hash' => sha1($user->email)]);
  `);
  const { pathname, search } = new URL(link.split('\n').pop());
  await demo.as(EMAIL, pathname + search, {
    title: 'Desde su correo',
    description: 'Lucía abre el enlace que le llegó.',
    password: 'cooperativa',
  });
  await demo.pause(800);
  await demo.caption(
    'La cuenta queda confirmada: ya puede crear un proyecto o encontrar el de su cooperativa.',
    3800,
  );
  await demo.pause(600);
}
