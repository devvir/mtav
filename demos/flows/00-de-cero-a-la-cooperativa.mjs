import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { artisan } from '../lib.mjs';

/**
 * The whole app in a few minutes: Valeria creates her account and a cooperative from nothing
 * (its unit types, units, plan and ten families), then Martín, invited, joins and takes part.
 * What repeats runs in fast-forward.
 */
const PROJECT = 'Cooperativa El Ceibal';
const VALERIA = 'valeria.nunez@example.com';
const TOKEN = 'demo-invitacion-de-martin-suarez-a-el-ceibal';

// Family, type, and the person invited: the first three on camera, the rest off it
const FAMILIES = [
  ['Suárez Ríos', '2 dormitorios', 'Martín', 'Suárez'],
  ['Gómez Pintos', '3 dormitorios', 'Lorena', 'Gómez'],
  ['Acuña Bello', '4 dormitorios', 'Raúl', 'Acuña'],
  ['Ferreira Lima', '2 dormitorios', 'Paula', 'Ferreira'],
  ['Dutra Sosa', '2 dormitorios', 'Gonzalo', 'Dutra'],
  ['Méndez Olivera', '2 dormitorios', 'Carla', 'Méndez'],
  ['Rivero Paz', '3 dormitorios', 'Andrea', 'Rivero'],
  ['Techera Luz', '3 dormitorios', 'Pablo', 'Techera'],
  ['Viera Costa', '3 dormitorios', 'Inés', 'Viera'],
  ['Píriz Gómez', '4 dormitorios', 'Jorge', 'Píriz'],
];
const email = (first, last) =>
  `${first}.${last}@example.com`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const MARTIN = email('Martín', 'Suárez');
const UNITS = [
  ...['A-01', 'A-02', 'A-03', 'A-04'].map((u) => [u, '2 dormitorios']),
  ...['B-01', 'B-02', 'B-03', 'B-04'].map((u) => [u, '3 dormitorios']),
  ...['C-01', 'C-02'].map((u) => [u, '4 dormitorios']),
];
const php = (value) => `'${value.replaceAll("'", "\\'")}'`;

export default async function (demo) {
  // No El Ceibal, and none of its people, from an earlier take
  const everyone = [VALERIA, ...FAMILIES.map(([, , first, last]) => email(first, last))];
  artisan(`
    App\\Models\\Project::withTrashed()->where('name', ${php(PROJECT)})->get()
      ->each(fn ($p) => app(App\\Services\\ProjectService::class)->purge($p));
    App\\Models\\Invitation::whereIn('email', [${everyone.map(php).join(', ')}])->delete();
    DB::table('users')->whereIn('email', [${everyone.map(php).join(', ')}])->delete();
  `);
  const photo = '/tmp/fotos/IMG_20261214_0915.jpg';
  mkdirSync('/tmp/fotos', { recursive: true });
  execFileSync('ffmpeg', [
    ...['-loglevel', 'error', '-y', '-i', 'public/images/welcome/building-site.webp'],
    ...['-q:v', '3', photo],
  ]);

  const page = await demo.open(null, '/');
  await demo.record();

  await demo.chapter('MTAV en línea', 'De la primera asamblea a la entrega de llaves.', 3400);

  // 1. Valeria's account
  await demo.caption('Valeria quiere organizar la cooperativa de su barrio.', 2600);
  await demo.click(
    page.getByRole('main').getByRole('button', { name: 'Crear una cuenta' }).first(),
  );
  await page.waitForURL(/\/register/);
  await page.waitForLoadState('networkidle');
  const signUp = page.getByRole('dialog', { name: 'Crear una cuenta' });
  await demo.type(signUp.getByRole('textbox', { name: 'Nombre', exact: true }), 'Valeria');
  await demo.fast(4);
  await demo.type(signUp.getByRole('textbox', { name: 'Apellido' }), 'Núñez');
  await demo.type(signUp.getByRole('textbox', { name: 'Correo' }), VALERIA);
  await demo.type(signUp.getByRole('textbox', { name: 'Contraseña', exact: true }), 'cooperativa');
  await demo.type(signUp.getByRole('textbox', { name: 'Repite la contraseña' }), 'cooperativa');
  await demo.click(signUp.getByRole('button', { name: 'Crear la cuenta' }));
  await page.waitForURL(/\/login/);
  await demo.normal();
  await demo.caption('Le llega un correo para confirmar la dirección.', 2400);
  const link = artisan(`
    $user = App\\Models\\User::firstWhere('email', ${php(VALERIA)});
    echo URL::temporarySignedRoute('verification.verify', now()->addHour(), ['id' => $user->id, 'hash' => sha1($user->email)]);
  `);
  const { pathname, search } = new URL(link.split('\n').pop());
  await demo.as(VALERIA, pathname + search, {
    title: 'Desde su correo',
    description: 'Valeria confirma su cuenta.',
    password: 'cooperativa',
  });

  // 2. The project
  await demo.click(page.getByRole('main').getByRole('link', { name: 'Crear un proyecto' }).first());
  await page.waitForURL(/\/projects\/create/);
  await demo.type(page.getByRole('textbox', { name: 'Nombre' }), PROJECT);
  await demo.fast(4);
  await demo.type(
    page.getByRole('textbox', { name: 'Descripción' }),
    'Diez viviendas por ayuda mutua en Maroñas, para familias del barrio.',
  );
  await demo.normal();
  await demo.hover(page.getByRole('checkbox', { name: 'Foro' }), 900);
  await demo.caption(
    'Todo viene incluido: eventos, fotos y archivos, foro, chat y el Asistente.',
    3200,
  );
  await demo.click(page.getByRole('button', { name: 'Crear el proyecto' }));
  await page.waitForURL(
    (url) => /\/projects\/\d+/.test(url.pathname) && !url.pathname.endsWith('/create'),
  );
  await page.waitForLoadState('networkidle');
  const project = new URL(page.url()).pathname.match(/\/projects\/(\d+)/)[1];
  await demo.caption(
    'Valeria es su primera administradora. La puesta a punto le marca el camino.',
    3400,
  );

  // 3. Unit types and units
  await demo.click(
    page.getByRole('navigation').getByRole('link', { name: 'Viviendas' }).first(),
    900,
  );
  await page.waitForURL(/\/units/);
  await demo.caption('Primero, los tipos de vivienda: cada familia recibe una de su tipo.', 3000, {
    wait: false,
  });
  for (const [index, [name, description]] of [
    ['2 dormitorios', 'Unos 60 m², con patio de servicio.'],
    ['3 dormitorios', 'Dúplex de unos 75 m².'],
    ['4 dormitorios', 'Casas de unos 90 m², con jardín.'],
  ].entries()) {
    if (index === 1) await demo.fast(4);
    await demo.click(page.getByRole('button', { name: 'Agregar un tipo de vivienda' }).first());
    const form = page.getByRole('dialog', { name: 'Agregar un tipo de vivienda' });
    await demo.type(form.getByRole('textbox', { name: 'Nombre' }), name);
    await demo.type(form.getByRole('textbox', { name: 'Descripción' }), description, { delay: 40 });
    await demo.click(form.getByRole('button', { name: 'Agregar el tipo de vivienda' }));
    await form.waitFor({ state: 'hidden' });
  }
  await demo.normal();

  await demo.caption('Después, las viviendas, una tras otra.', 2400, { wait: false });
  await demo.click(page.getByRole('button', { name: 'Agregar viviendas' }).first());
  const units = page.getByRole('dialog', { name: /^Agregar viviendas/ });
  for (const [index, [name, type]] of UNITS.entries()) {
    if (index === 1) await demo.fast(6);
    await units.getByRole('combobox', { name: 'Tipo de vivienda' }).selectOption({ label: type });
    await demo.type(units.getByRole('textbox', { name: 'Nombre o número' }), name);
    const last = index === UNITS.length - 1;
    await demo.click(
      units.getByRole('button', {
        name: last ? 'Agregar la vivienda' : 'Agregar y seguir con otra',
      }),
      500,
    );
    await demo.pause(400);
  }
  await demo.normal();

  // 4. The plan
  await demo.click(page.getByRole('button', { name: 'Editar el plano' }));
  await page.getByRole('application', { name: 'Editor del plano' }).waitFor();
  await demo.click(page.getByRole('button', { name: 'Pantalla completa' }));
  await demo.pause(900);
  const editor = page.getByRole('application', { name: 'Editor del plano' });
  const place = async (shape, fx, fy, ms = 900) => {
    const box = await shape.boundingBox();
    const { x, y } = await demo.within(editor, fx, fy);
    await demo.dragBy(shape, x - (box.x + box.width / 2), y - (box.y + box.height / 2), ms);
  };
  const shape = (name) => editor.getByRole('button', { name, exact: true }).last();
  await demo.caption('El plano del terreno: cada vivienda se lleva a su lugar.', 3000, {
    wait: false,
  });
  await place(shape('A-01'), 0.14, 0.34, 1100);
  await place(shape('A-02'), 0.22, 0.34, 1100);
  await demo.fast(6);
  for (const [index, name] of ['A-03', 'A-04'].entries())
    await place(shape(name), 0.3 + index * 0.08, 0.34);
  for (const [index, name] of ['B-01', 'B-02', 'B-03', 'B-04'].entries())
    await place(shape(name), 0.56 + index * 0.08, 0.34);
  for (const [index, name] of ['C-01', 'C-02'].entries())
    await place(shape(name), 0.16 + index * 0.12, 0.74);
  for (const [kind, fx, fy] of [
    ['Calle', 0.5, 0.52],
    ['Área verde', 0.62, 0.76],
    ['Espacio común', 0.84, 0.76],
  ]) {
    await demo.click(page.getByRole('button', { name: kind, exact: true }));
    await demo.pause(300);
    await place(editor.getByRole('button', { name: kind }).last(), fx, fy);
  }
  await demo.normal();
  await demo.caption('Se guarda solo. Las familias lo van a usar para elegir.', 2800);
  await demo.press('Escape');

  // 5. Ten families, each with someone invited
  await demo.click(
    page.getByRole('navigation').getByRole('link', { name: 'Cooperativistas' }).first(),
    900,
  );
  await page.waitForURL(/\/families/);
  await demo.caption(
    'Por último, las familias: cada una con alguien que recibe la invitación.',
    3200,
    {
      wait: false,
    },
  );
  for (const [index, [family, type, first, last]] of FAMILIES.slice(0, 3).entries()) {
    if (index === 1) await demo.fast(4);
    await demo.click(
      page.getByRole('button', { name: /^Agregar (una|la primera) familia$/ }).first(),
    );
    const form = page.getByRole('dialog', { name: 'Agregar una familia' });
    await demo.type(form.getByRole('textbox', { name: 'Nombre' }).first(), family);
    await form.getByRole('combobox', { name: 'Tipo de vivienda' }).selectOption({ label: type });
    await demo.type(
      form.getByRole('textbox', { name: 'Correo de alguien de la familia' }),
      email(first, last),
      {
        delay: 40,
      },
    );
    await demo.type(form.getByRole('textbox', { name: 'Nombre' }).nth(1), first);
    await demo.type(form.getByRole('textbox', { name: 'Apellido' }), last);
    await demo.click(form.getByRole('button', { name: 'Agregar e invitar' }));
    // The new family opens, its invitation sent
    const card = page.getByRole('dialog', { name: family });
    await card.waitFor();
    if (index === 0)
      await demo.caption('La familia queda creada, y a Martín le llega la invitación.', 3000);
    else await demo.pause(600);
    for (let tries = 0; (await card.isVisible()) && tries < 3; tries++) {
      await demo.click(card.getByRole('button', { name: 'Cerrar' }));
      await card.waitFor({ state: 'hidden', timeout: 2500 }).catch(() => {});
    }
  }
  await demo.normal();

  // The other seven, as she would add them; Martín's link, one the camera can follow
  await demo.main.cover('… y así, hasta diez familias', null, async () => {
    artisan(`
    $project = App\\Models\\Project::find(${project});
    $valeria = App\\Models\\User::firstWhere('email', ${php(VALERIA)});
    $types = $project->unitTypes()->pluck('id', 'name');
    foreach ([${FAMILIES.slice(3)
      .map(
        ([f, t, first, last]) => `[${[f, t, first, last, email(first, last)].map(php).join(', ')}]`,
      )
      .join(', ')}] as [$name, $type, $first, $last, $email]) {
      $family = $project->families()->create(['name' => $name, 'unit_type_id' => $types[$type]]);
      app(App\\Services\\InvitationService::class)->invite($project, $valeria, ['email' => $email, 'firstname' => $first, 'lastname' => $last], $family, false);
    }
    App\\Models\\Invitation::where('email', ${php(MARTIN)})->latest('id')->first()
      ->update(['token_hash' => App\\Models\\Invitation::hashToken(${php(TOKEN)})]);
  `);
    // The list again, through the app (no page load to hide)
    await demo.click(
      page.getByRole('navigation').getByRole('link', { name: 'Cooperativistas' }).first(),
    );
    await page.getByRole('link', { name: /Píriz Gómez/ }).waitFor();
  });
  await demo.pause(1400);
  await demo.caption('Diez familias, diez invitaciones enviadas. El Ceibal está en marcha.', 3200);

  // 6. Martín, invited
  await demo.as(null, `/invitations/${TOKEN}`, {
    title: 'Del otro lado',
    description: 'Martín, de la familia Suárez Ríos, abre la invitación que le llegó.',
  });
  await demo.caption('Solo tiene que elegir una contraseña.', 2400, { wait: false });
  await demo.type(page.getByRole('textbox', { name: 'Contraseña', exact: true }), 'cooperativa');
  await demo.type(page.getByRole('textbox', { name: 'Repite la contraseña' }), 'cooperativa');
  await demo.click(page.getByRole('button', { name: /^Sumarme a / }));
  await page.waitForURL((url) => !url.pathname.startsWith('/invitations'));
  await page.waitForLoadState('networkidle');
  await demo.caption('Ya está en El Ceibal, con su familia.', 2600);

  await demo.click(page.getByRole('button', { name: 'Tu cuenta' }));
  await demo.click(page.getByRole('menuitem', { name: 'Perfil' }));
  await page.waitForURL(/\/settings\/profile/);
  await page.waitForLoadState('networkidle');
  await demo.type(page.getByRole('textbox', { name: 'Teléfono' }), '099 555 123');
  await demo.caption('Cada persona decide qué ven los demás de ella.', 2600, { wait: false });
  await demo.click(
    page.getByRole('switch', { name: 'Mostrar mi teléfono a la gente de mis proyectos' }),
  );
  await demo.fast(4);
  await demo.type(
    page.getByRole('textbox', { name: 'Sobre ti' }),
    'Electricista. Me sumo a las jornadas de los sábados.',
  );
  await demo.click(page.getByRole('button', { name: 'Guardar' }));
  await demo.normal();
  await demo.pause(800);

  await demo.click(page.getByRole('button', { name: 'Claro u oscuro' }));
  await demo.click(page.getByRole('menuitem', { name: 'Oscuro' }));
  await demo.caption('Claro u oscuro, y el tamaño del texto, a gusto de cada uno.', 3000);
  await demo.click(page.getByRole('button', { name: 'Claro u oscuro' }));
  await demo.click(page.getByRole('menuitem', { name: 'Claro' }));

  // 7. A week later: others joined, Valeria opened a topic and wrote to him
  let chat;
  await demo.main.cover('Una semana después', 'El Ceibal ya tiene vida.', async () => {
    chat = artisan(`
    $project = App\\Models\\Project::find(${project});
    $valeria = App\\Models\\User::firstWhere('email', ${php(VALERIA)});
    $martin = App\\Models\\User::firstWhere('email', ${php(MARTIN)});
    $joined = [];
    foreach ([${FAMILIES.slice(1, 6)
      .map(([, , first, last]) => `[${[first, last, email(first, last)].map(php).join(', ')}]`)
      .join(', ')}] as [$first, $last, $email]) {
      $user = new App\\Models\\User();
      $user->forceFill(['firstname' => $first, 'lastname' => $last, 'email' => $email, 'password' => 'cooperativa', 'email_verified_at' => now()])->save();
      app(App\\Services\\InvitationService::class)->accept(App\\Models\\Invitation::where('email', $email)->latest('id')->first(), $user);
      $joined[] = $user;
    }
    $topic = app(App\\Services\\ForumService::class)->open($project, $valeria, 'Primera jornada en el terreno',
      'El sábado a las 9 limpiamos el terreno. ¿Quién se anota? Traigan guantes.');
    app(App\\Services\\ForumService::class)->reply($topic, $joined[0], '¡Nosotros vamos! Llevamos el mate.');
    $chat = app(App\\Services\\ChatService::class)->start($project, $valeria, [$martin->id]);
    app(App\\Services\\ChatService::class)->post($chat, $valeria, '¡Bienvenido, Martín! Cualquier duda, escribime por acá.');
    echo $chat->id;
  `)
      .split('\n')
      .pop();
    await demo.click(page.getByRole('navigation').getByRole('link', { name: 'Inicio' }).first());
    await page.waitForLoadState('networkidle');
  });
  await demo.pause(1600);

  await demo.click(page.getByRole('navigation').getByRole('link', { name: 'Foro' }).first(), 900);
  await demo.click(page.getByRole('link', { name: /Primera jornada en el terreno/ }), 900);
  await page.waitForURL(/\/forum\/\d+/);
  await page.waitForLoadState('networkidle');
  await demo.pause(1200);
  await demo.type(
    page.getByRole('textbox', { name: 'Tu respuesta' }),
    'Contá con nosotros, llevo una carretilla.',
    { delay: 50 },
  );
  await demo.click(page.getByRole('button', { name: 'Responder' }));
  await page.getByText('Contá con nosotros, llevo una carretilla.').first().waitFor();
  await demo.pause(1600);

  await demo.click(
    page.getByRole('navigation').getByRole('link', { name: 'Multimedia' }).first(),
    900,
  );
  await demo.caption('Comparte una foto del terreno con toda la cooperativa.', 2600, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: 'Compartir archivos' }).first());
  const share = page.getByRole('dialog', { name: 'Compartir archivos' });
  await demo.attach(share.getByText('Elige archivos o suéltalos acá'), [photo]);
  await demo.fast(4);
  await demo.type(
    share.getByRole('textbox', { name: 'Descripción' }),
    'El terreno, el sábado de mañana.',
  );
  await demo.normal();
  await demo.click(share.getByRole('button', { name: 'Compartir', exact: true }));
  await share.waitFor({ state: 'hidden' });
  await demo.pause(2000);

  // The chat, in its panel over the page
  await demo.click(page.getByRole('button', { name: /^Mensajes/ }).first(), 900);
  const panel = page.getByRole('region', { name: 'Mensajes' });
  await demo.click(panel.getByRole('button', { name: /Valeria Núñez/ }).first(), 900);
  await demo.pause(900);
  await demo.type(
    panel.getByRole('textbox', { name: 'Mensaje' }),
    '¡Gracias, Valeria! El sábado vamos los cuatro.',
    { delay: 50 },
  );
  await demo.press('Enter');
  await demo.pause(1800);
  artisan(
    `
    $valeria = App\\Models\\User::firstWhere('email', ${php(VALERIA)});
    $chat = App\\Models\\Conversation::find(${chat});
    app(App\\Services\\ChatService::class)->post($chat, $valeria, '¡Genial! Los esperamos a las 9.');
  `,
    { live: true },
  );
  await demo.caption('Valeria le contesta al momento.', 2600);
  await demo.pause(600);

  await demo.chapter('MTAV en línea', 'Toda la cooperativa en un solo lugar.', 3600);
}
