import { artisan } from '../lib.mjs';

/** Someone finds a project in the directory and asks to join; its admin accepts. */
export default async function (demo) {
  // María has not asked Los Robles yet
  artisan(`
    $member = App\\Models\\User::firstWhere('email', 'member@example.com');
    $robles = App\\Models\\Project::firstWhere('name', 'Cooperativa Los Robles');
    App\\Models\\JoinRequest::where('project_id', $robles->id)->where('user_id', $member->id)->delete();
    App\\Models\\Membership::where('project_id', $robles->id)->where('user_id', $member->id)->delete();
  `);
  const robles = artisan(
    `echo App\\Models\\Project::firstWhere('name', 'Cooperativa Los Robles')->id;`,
  )
    .split('\n')
    .pop();

  const page = await demo.open('member@example.com', '/directory');
  await demo.record();

  await demo.chapter(
    'Encontrar un proyecto',
    'Los proyectos que quieren sumar gente aparecen en el directorio.',
  );
  await demo.type(page.getByRole('searchbox', { name: 'Buscar proyectos' }), 'Robles');
  await demo.pause(900);
  await demo.caption(
    'Algunos dejan sumarse a cualquiera; otros, como Los Robles, prefieren conversar antes.',
    3600,
  );
  await demo.click(
    page.getByRole('button', { name: 'Pedir para sumarme a Cooperativa Los Robles' }),
  );
  await demo.pause(1000);
  await demo.caption('El pedido les llega a sus administradores.', 2600);

  await demo.as('admin@example.com', `/projects/${robles}/manage/invitations`, {
    title: 'En Los Robles',
    description: 'Andrés, su administrador, ve el pedido.',
  });
  const accept = page.getByRole('button', { name: /^Aceptar/ }).first();
  await demo.reveal(accept);
  await demo.caption('Lo acepta, y María ya forma parte del proyecto.', 2600, { wait: false });
  await demo.click(accept, 900);
  await demo.pause(2400);
}
