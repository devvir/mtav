import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { artisan } from '../lib.mjs';

const DESCRIPTION = 'Jornada solidaria en la obra, sábado de mañana.';

/** A member shares photos with the whole project. */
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

  await demo.chapter('Compartir fotos', 'Fotos, videos y documentos, para toda la cooperativa.');
  await demo.click(page.getByRole('button', { name: 'Compartir archivos' }));
  const share = page.getByRole('dialog', { name: 'Compartir archivos' });
  await demo.attach(
    share.getByText('Elige archivos o suéltalos acá'),
    photos.map(([, to]) => to),
  );
  await demo.pause(900);
  await demo.type(share.getByRole('textbox', { name: 'Descripción' }), DESCRIPTION, { delay: 45 });
  await demo.click(share.getByRole('button', { name: 'Compartir', exact: true }));
  await demo.pause(2200);
  await demo.caption('Las fotos quedan en la galería del proyecto, a la vista de todos.', 3000);

  await demo.click(page.getByRole('link', { name: new RegExp(`^${DESCRIPTION}`) }).first(), 900);
  await demo.pause(2600);
  await demo.press('Escape');
  await demo.caption('Los documentos, como actas y reglamentos, van en Archivos.', 2600, {
    wait: false,
  });
  await demo.click(page.getByRole('link', { name: 'Archivos', exact: true }), 900);
  await demo.pause(2400);
}
