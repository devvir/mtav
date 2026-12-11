import { artisan } from '../lib.mjs';

const ASKED = '¿Mañana necesitan una mano para recibir el hormigón?';
const ANSWERED = '¡Sí, gracias! A las 7 en la obra.';

/** Two people chat, each on their own screen: a message arrives the moment it is sent. */
export default async function (demo) {
  // Their conversation as the demo seeds it, its last message the last one left
  artisan(`
    foreach (App\\Models\\Message::whereIn('body', ['${ASKED}', '${ANSWERED}'])->get() as $message) {
      $conversation = $message->conversation;
      $message->forceDelete();
      $last = $conversation->messages()->latest('id')->first();
      $conversation->forceFill(['last_message_id' => $last?->id, 'last_message_at' => $last?->created_at])->save();
    }
  `);

  const maria = await demo.window('member@example.com', '/projects/1/chat', 'left', {
    text: 'MARÍA',
    color: '0x2e8b57',
  });
  const andres = await demo.window('admin@example.com', '/projects/1/chat', 'right', {
    text: 'ANDRÉS',
    color: '0x2f6fb0',
  });
  await demo.record();

  await demo.chapter('El chat', 'Mensajes entre la gente del proyecto, de a dos o en grupo.');

  await maria.click(maria.page.getByRole('button', { name: /Andrés Silva/ }).first(), 900);
  await andres.click(andres.page.getByRole('button', { name: /María Pereira/ }).first(), 900);
  await maria.type(maria.page.getByRole('textbox', { name: 'Mensaje' }), ASKED, { delay: 45 });
  await maria.press('Enter');
  await demo.pause(900);
  await andres.caption('Le llega al momento.', 2000);

  await andres.type(andres.page.getByRole('textbox', { name: 'Mensaje' }), ANSWERED, { delay: 55 });
  await andres.press('Enter');
  await demo.pause(1200);
  await maria.caption('También hay grupos, como el de la comunidad o una comisión.', 3000);
}
