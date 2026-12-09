import { artisan } from '../lib.mjs';

const REPLY = 'Nosotros podemos cuidar el segundo sábado de cada mes.';
const ADDED = ' De 9 a 13.';
const TOPIC = 'Pintura para el salón comunal';
const BODY = 'Conseguí pintura donada para el salón. ¿Quién se anota para pintar el domingo?';

/** The forum: finding, reading and answering topics, editing what one wrote, opening one; pinning and closing. */
export default async function (demo) {
  artisan(`
    App\\Models\\Topic::where('project_id', 1)->where('title', '${TOPIC}')->get()->each->forceDelete();
    // Her reply gone, and the topic counting what is left
    foreach (App\\Models\\Post::where('body', 'like', '${REPLY}%')->get() as $post) {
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
  await demo.caption(
    'Cada tema, con quién lo abrió y cuántas respuestas tiene. Los importantes, fijados arriba.',
    3800,
  );

  // Finding
  const search = page.getByRole('searchbox', { name: 'Buscar en los temas' });
  await demo.type(search, 'cuotas', { delay: 110 });
  await demo.pause(1000);
  await demo.caption('La búsqueda encuentra temas por lo que dicen.', 2400);
  await search.fill('');
  await demo.pause(800);

  // Reading and answering
  await demo.click(page.getByRole('link', { name: /Guardería durante las jornadas/ }), 900);
  await page.waitForURL(/\/forum\/\d+/);
  await page.waitForLoadState('networkidle');
  await demo.caption('Cada tema reúne lo que se dijo sobre él, en orden.', 2600);
  await demo.type(page.getByRole('textbox', { name: 'Tu respuesta' }), REPLY, { delay: 45 });
  await demo.click(page.getByRole('button', { name: 'Responder' }));
  await page.getByText(REPLY).first().waitFor();
  await demo.pause(1000);

  // Editing what she wrote
  await demo.caption('Lo que escribió, lo puede corregir o quitar.', 2400, { wait: false });
  await demo.click(page.getByRole('button', { name: 'Opciones del mensaje' }).last(), 900);
  await demo.click(page.getByRole('menuitem', { name: 'Editar' }), 600);
  const edit = page.getByRole('textbox', { name: 'Mensaje' });
  await demo.click(edit, 500);
  await page.keyboard.press('End');
  await edit.pressSequentially(ADDED, { delay: 60 });
  await demo.click(page.getByRole('button', { name: 'Guardar' }));
  await demo.pause(1400);

  // Opening one
  await demo.click(page.getByRole('link', { name: 'Foro' }).first(), 900);
  await page.waitForURL(/\/forum$/);
  await demo.click(page.getByRole('button', { name: 'Abrir un tema' }));
  const form = page.getByRole('dialog', { name: 'Abrir un tema' });
  await demo.type(form.getByRole('textbox', { name: 'Título' }), TOPIC);
  await demo.type(form.getByRole('textbox', { name: 'Mensaje' }), BODY, { delay: 35 });
  await demo.click(form.getByRole('button', { name: 'Abrir el tema' }));
  await page.waitForURL(/\/forum\/\d+/);
  await page.waitForLoadState('networkidle');
  await demo.caption('Toda la cooperativa recibe el aviso del tema nuevo.', 2800);

  // What admins do
  const topic = new URL(page.url()).pathname;
  await demo.as('admin@example.com', topic, {
    title: 'Para la administración',
    description: 'Andrés, administrador, cuida el foro.',
  });
  await demo.caption('Puede fijar un tema, para que quede arriba de todo…', 2600, { wait: false });
  await demo.click(page.getByRole('button', { name: 'Fijar', exact: true }), 900);
  await demo.pause(1600);
  await demo.caption(
    '… y cerrarlo cuando la conversación terminó: queda para leer, y solo la administración puede responder.',
    3600,
    {
      wait: false,
    },
  );
  await demo.click(page.getByRole('button', { name: 'Cerrar', exact: true }), 900);
  await demo.pause(3200);
  await demo.caption('También puede cambiarle el título, o quitarlo.', 2600);
}
