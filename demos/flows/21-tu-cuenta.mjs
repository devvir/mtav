import { artisan } from '../lib.mjs';

/** Someone's own account: her profile and who sees what, her password, her preferences. */
export default async function (demo) {
  // María's account as the demo seeds it: in Spanish, no "about me"
  artisan(`
    App\\Models\\User::firstWhere('email', 'member@example.com')->forceFill(['locale' => 'es_UY', 'about' => null])->save();
  `);

  const page = await demo.open('member@example.com', '/projects/1');
  await demo.record();

  await demo.chapter(
    'Tu cuenta',
    'Tus datos, quién los ve, tu contraseña y cómo prefieres la aplicación.',
  );
  await demo.click(page.getByRole('button', { name: 'Tu cuenta' }));
  await demo.click(page.getByRole('menuitem', { name: 'Perfil' }));
  await page.waitForURL(/\/settings\/profile/);
  await page.waitForLoadState('networkidle');

  // About her
  await demo.caption('Su nombre, su correo, su teléfono.', 2400);
  await demo.hover(
    page.getByRole('switch', { name: 'Mostrar mi teléfono a la gente de mis proyectos' }),
    900,
  );
  await demo.caption('Ella decide qué ven los demás: el correo, el teléfono, o nada.', 3200);
  await demo.type(
    page.getByRole('textbox', { name: 'Sobre ti' }),
    'Maestra. Me encargo de la guardería en las jornadas.',
    { delay: 40 },
  );
  await demo.click(page.getByRole('button', { name: 'Guardar' }));
  await demo.pause(1200);

  // Password
  await demo.click(page.getByRole('tab', { name: 'Contraseña' }), 900);
  await demo.caption(
    'Puede cambiar su contraseña, o pedir un enlace por correo si no la recuerda.',
    3600,
  );

  // Preferences
  await demo.click(page.getByRole('tab', { name: 'Preferencias' }), 900);
  await demo.caption('El idioma: en todos sus dispositivos, y en los correos.', 2600, {
    wait: false,
  });
  // The page comes back in the language chosen: its reload left out of the film
  const language = async (name) => {
    const button = page.getByRole('button', { name, exact: true });
    await demo.hover(button, 900);
    await demo.cut(async () => {
      await page.evaluate(() => (window.__demoBefore = true));
      await button.click();
      // Until the page has been replaced by one loaded in the new language
      await page
        .waitForFunction(() => !window.__demoBefore && document.readyState === 'complete', null, {
          timeout: 20000,
          polling: 100,
        })
        .catch(() => {});
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await demo.pause(400);
    });
  };
  await language('English');
  await demo.pause(2400);
  await language('Español');
  await demo.pause(1200);

  await demo.caption('Y la apariencia, en este dispositivo: el tamaño del texto…', 2600, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: 'Grande', exact: true }), 900);
  await demo.pause(1600);
  await demo.click(page.getByRole('button', { name: 'Chico', exact: true }), 900);
  await demo.caption('… claro u oscuro…', 1800, { wait: false });
  await demo.click(page.getByRole('button', { name: 'Oscuro', exact: true }), 900);
  await demo.pause(1600);
  await demo.caption('… y los colores.', 1800, { wait: false });
  for (const palette of ['Índigo', 'Bosque', 'Océano', 'Terracota'])
    await demo.click(page.getByRole('button', { name: palette, exact: true }), 600);
  await demo.click(page.getByRole('button', { name: 'Automático', exact: true }), 900);
  await demo.pause(800);

  await demo.hover(page.getByRole('switch', { name: /^Recorridos guiados/ }), 900);
  await demo.caption(
    'Cada página tiene su recorrido guiado: el ? junto al título lo muestra cuando quiera.',
    3600,
  );
}
