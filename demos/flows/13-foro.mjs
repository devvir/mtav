import { artisan } from '../lib.mjs';

const REPLY = 'Nosotros podemos cuidar el segundo sábado de cada mes.';
const TOPIC = 'Pintura para el salón comunal';

/** A member answers in a forum topic, and opens one of her own. */
export default async function (demo) {
  artisan(`
    App\\Models\\Topic::where('project_id', 1)->where('title', '${TOPIC}')->get()->each->forceDelete();
    // Her reply gone, and the topic counting what is left
    foreach (App\\Models\\Post::where('body', '${REPLY}')->get() as $post) {
      $topic = $post->topic;
      $post->forceDelete();
      $topic->forceFill(['replies_count' => $topic->posts()->count() - 1, 'last_post_at' => $topic->posts()->max('created_at')])->save();
    }
  `);

  const page = await demo.open('member@example.com', '/projects/1/forum');
  await demo.record();

  await demo.chapter(
    'El foro',
    'Las conversaciones que no entran en una asamblea, ordenadas por tema.',
  );
  await demo.click(page.getByRole('link', { name: /Guardería durante las jornadas/ }), 900);
  await page.waitForURL(/\/forum\/\d+/);
  await page.waitForLoadState('networkidle');
  await demo.caption('Cada tema reúne lo que se dijo sobre él.', 2400);
  await demo.type(page.getByRole('textbox', { name: 'Tu respuesta' }), REPLY, { delay: 45 });
  await demo.click(page.getByRole('button', { name: 'Responder' }));
  await page.getByText(REPLY).first().waitFor();
  await demo.pause(800);
  await demo.caption('Su respuesta queda al final, y el tema sube en la lista del foro.', 3000);

  await demo.click(page.getByRole('link', { name: 'Foro' }).first(), 900);
  await page.waitForURL(/\/forum$/);
  await demo.click(page.getByRole('button', { name: 'Abrir un tema' }));
  const form = page.getByRole('dialog', { name: 'Abrir un tema' });
  await demo.type(form.getByRole('textbox', { name: 'Título' }), TOPIC);
  await demo.type(
    form.getByRole('textbox', { name: 'Mensaje' }),
    'Conseguí pintura donada para el salón. ¿Quién se anota para pintar el domingo?',
    { delay: 35 },
  );
  await demo.click(form.getByRole('button', { name: 'Abrir el tema' }));
  await page.waitForLoadState('networkidle');
  await demo.pause(1200);
  await demo.caption('Quien quiera sumarse responde ahí mismo.', 2800);
}
