import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { artisan } from '../lib.mjs';

const DESCRIPTION = 'Jornada solidaria en la obra, sábado de mañana.';

/** Photos and videos, documents and recordings: seeing them, finding them, sharing them. */
export default async function (demo) {
  artisan(`
    App\\Models\\Media::withoutGlobalScopes()->where('project_id', 1)->where('description', '${DESCRIPTION}')->get()
      ->each(fn ($media) => $media->forceDelete());
  `);
  // Two of the landing page's photos, as a phone would name them
  const dir = '/tmp/fotos';
  mkdirSync(dir, { recursive: true });
  const photos = [
    ['public/images/welcome/jornada-solidaria.webp', `${dir}/IMG_20261207_0932.jpg`],
    ['public/images/welcome/work-day.webp', `${dir}/IMG_20261207_1015.jpg`],
  ];
  for (const [from, to] of photos)
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', from, '-q:v', '3', to]);

  const page = await demo.open('member@example.com', '/projects/1/media');
  await demo.record();

  await demo.chapter(
    'Multimedia y archivos',
    'Las fotos y videos de la obra, y los documentos y grabaciones de la cooperativa.',
  );

  // Photos and videos
  await demo.caption('Las fotos y los videos, del más nuevo al más viejo.', 2600);
  await demo.click(page.getByRole('link', { name: /^El terreno visto desde el norte/ }), 900);
  const photo = page.getByRole('dialog', { name: /^El terreno visto desde el norte/ });
  await photo.waitFor();
  await demo.caption('Cada una con quién la compartió y cuándo; se puede descargar.', 3000);
  await demo.click(photo.getByRole('button', { name: 'Cerrar' }), 700);
  await demo.click(page.getByRole('link', { name: /^Recorrida por la obra/ }), 900);
  const video = page.getByRole('dialog', { name: /^Recorrida por la obra/ });
  await video.waitFor();
  await demo.caption('Los videos se ven ahí mismo.', 2400, { wait: false });
  await page.evaluate(() => document.querySelector('[role="dialog"] video')?.play());
  await demo.pause(3600);
  await demo.click(video.getByRole('button', { name: 'Cerrar' }), 700);

  // Documents and recordings
  await demo.click(page.getByRole('link', { name: 'Archivos', exact: true }), 900);
  await demo.caption(
    'En Archivos: actas, reglamentos, presupuestos, y grabaciones de las asambleas.',
    3400,
  );
  await demo.click(page.getByRole('button', { name: 'Reproducir' }).first(), 900);
  await demo.caption('Las grabaciones se escuchan sin salir de la página.', 2800);
  await demo.type(page.getByRole('searchbox', { name: 'Buscar' }), 'acta', { delay: 120 });
  await demo.pause(1000);
  await demo.caption('La búsqueda encuentra cualquier archivo por su descripción.', 2800);
  await demo.hover(page.getByRole('link', { name: /^Descargar Acta/ }).first(), 800);
  await demo.pause(800);

  // Sharing
  await demo.click(page.getByRole('link', { name: 'Multimedia', exact: true }).last(), 900);
  await demo.click(page.getByRole('button', { name: 'Compartir archivos' }));
  const share = page.getByRole('dialog', { name: 'Compartir archivos' });
  await demo.caption(
    'Para compartir, se eligen los archivos, o se sueltan sobre la ventana.',
    3000,
    {
      wait: false,
    },
  );
  await demo.attach(
    share.getByText('Elige archivos o suéltalos acá'),
    photos.map(([, to]) => to),
  );
  await demo.pause(900);
  await demo.type(share.getByRole('textbox', { name: 'Descripción' }), DESCRIPTION, { delay: 45 });
  await demo.click(share.getByRole('button', { name: 'Compartir', exact: true }));
  await share.waitFor({ state: 'hidden' });
  await demo.pause(1600);
  await demo.caption('Quedan a la vista de todo el proyecto.', 2400);
  await demo.click(page.getByRole('link', { name: new RegExp(`^${DESCRIPTION}`) }).first(), 900);
  const mine = page.getByRole('dialog', { name: DESCRIPTION });
  await mine.waitFor();
  await demo.hover(mine.getByRole('button', { name: 'Editar' }), 800);
  await demo.caption('Lo que compartió, lo puede editar o quitar.', 2800);
  await demo.click(mine.getByRole('button', { name: 'Cerrar' }), 700);
  await demo.pause(800);
}
