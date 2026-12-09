import { artisan } from '../lib.mjs';

const ASKING = ['nicolas.bentancor2@example.com', 'noelia.cabrera@example.com'];
const GUEST = 'german.gadea@example.com';
const INVITED = 'sergio.paz@example.com';

/** How people come in: the admins answer who asks to join and invite whoever they want; a family answers who asks to join it. */
export default async function (demo) {
  // As the demo seeds it: two people asking to join Las Acacias, and its guest asking to join María's family
  artisan(`
    $project = App\\Models\\Project::find(1);
    $family = App\\Models\\User::firstWhere('email', 'member@example.com')->membershipIn($project)->family;
    App\\Models\\Invitation::where('email', '${INVITED}')->delete();
    // The limits on invitations a take leaves behind (dev's cache holds them)
    Artisan::call('cache:clear');
    foreach (['${ASKING.join("', '")}'] as $email) {
      $user = App\\Models\\User::firstWhere('email', $email);
      App\\Models\\JoinRequest::where('user_id', $user->id)->delete();
      App\\Models\\Membership::where('project_id', 1)->where('user_id', $user->id)->delete();
      app(App\\Services\\DirectoryService::class)->ask($project, $user);
    }
    $guest = App\\Models\\User::firstWhere('email', '${GUEST}');
    App\\Models\\FamilyJoinRequest::where('user_id', $guest->id)->delete();
    App\\Models\\Membership::where('project_id', 1)->where('user_id', $guest->id)->update(['family_id' => null]);
    app(App\\Services\\FamilyService::class)->ask($family, $guest);
  `);

  const page = await demo.open('admin@example.com', '/projects/1/manage/invitations');
  await demo.record();

  await demo.chapter(
    'Invitaciones y pedidos',
    'Cómo entra la gente: por invitación, o pidiendo sumarse.',
  );

  // Who asks to join the project
  await demo.caption('Quienes encontraron el proyecto en el directorio piden sumarse.', 3000);
  await demo.click(page.getByRole('button', { name: 'Aceptar' }).first(), 900);
  const choose = page.getByRole('dialog');
  if (await choose.isVisible({ timeout: 1200 }).catch(() => false)) {
    await demo.pause(1200);
    await demo.click(choose.getByRole('button').last(), 800);
  }
  await demo.pause(1200);
  await demo.caption('Se acepta, o se rechaza.', 2000, { wait: false });
  await demo.click(page.getByRole('button', { name: 'Rechazar' }).first(), 900);
  const confirm = page.getByRole('dialog');
  await confirm.waitFor();
  await demo.pause(1000);
  await demo.click(confirm.getByRole('button', { name: 'Rechazar' }), 700);
  await demo.pause(1200);

  // Inviting
  await demo.caption(
    'Para invitar: un correo, y la familia a la que se suma, si ya tiene una.',
    3200,
    {
      wait: false,
    },
  );
  await demo.type(page.getByRole('textbox', { name: 'Correo' }), INVITED, { delay: 45 });
  await demo.type(page.getByRole('textbox', { name: 'Nombre' }), 'Sergio');
  await demo.type(page.getByRole('textbox', { name: 'Apellido' }), 'Paz');
  await demo.click(page.getByRole('checkbox', { name: 'Como administrador' }), 900);
  await demo.caption(
    'También se invita a quien ayuda a administrar: el arquitecto, el asistente técnico…',
    3400,
  );
  await demo.click(page.getByRole('button', { name: 'Enviar invitación' }));
  await demo.pause(1600);
  const withdraw = page.getByRole('button', { name: `Retirar la invitación a ${INVITED}` });
  await demo.reveal(withdraw);
  await demo.caption('Las invitaciones sin responder esperan acá, y se pueden retirar.', 3000, {
    wait: false,
  });
  await demo.click(withdraw, 900);
  const sure = page.getByRole('dialog');
  await sure.waitFor();
  await demo.pause(900);
  await demo.click(sure.getByRole('button', { name: 'Retirar' }), 700);
  await demo.pause(1400);

  // A family answers who asks to join it
  await demo.as('member@example.com', '/projects/1/families', {
    title: 'En la familia',
    description: 'Alguien del proyecto pide sumarse a la familia de María.',
  });
  await demo.click(page.getByRole('link', { name: /^Pereira Morales/ }).first(), 900);
  const card = page.getByRole('dialog', { name: 'Pereira Morales' });
  await card.waitFor();
  await demo.caption('Su gente decide: Germán pide sumarse a la familia.', 3000, { wait: false });
  await demo.pause(1200);
  await demo.click(card.getByRole('button', { name: 'Aceptar' }), 900);
  await demo.pause(1800);
  await demo.caption('Ya es parte de la familia, y ordena las viviendas con ella.', 3000);
}
