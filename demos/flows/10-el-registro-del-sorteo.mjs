/** A family checks its lottery's result: the record, what each family got, every ranking. */
export default async function (demo) {
  const page = await demo.open('member@example.com', '/projects/2/lottery');
  await demo.record();

  await demo.chapter(
    'Verificar el sorteo',
    'Cada sorteo deja un registro que cualquiera del proyecto puede revisar.',
  );
  await demo.caption('En Los Ceibos el sorteo ya se hizo: a María le tocó la S-103.', 3000);
  await demo.click(page.getByRole('link', { name: 'Verificar el resultado' }));
  await page.waitForURL(/\/lottery\/runs\//);
  await page.waitForLoadState('networkidle');
  await demo.caption(
    'Toda la información usada para el sorteo, guardada al momento de ejecutarlo y no modificable.',
    3600,
  );

  await demo.scrollTo(page.getByRole('heading', { name: 'Cada familia', exact: true }), 1300);
  await demo.caption('Qué le tocó a cada familia, y en qué lugar de su orden estaba.', 3200);

  await demo.scrollTo(
    page.getByRole('heading', { name: 'El orden de cada familia, tal como quedó registrado' }),
    1300,
  );
  await demo.caption('Y el orden de cada familia, público después del sorteo.', 2600, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: 'Barrios Álvarez' }), 900);
  await demo.pause(1800);

  await demo.scrollTo(page.getByRole('heading', { name: /^El registro del sorteo/ }), 1300);
  await demo.hover(page.getByRole('link', { name: 'Descargar el registro completo' }), 900);
  await demo.caption(
    'El registro completo se puede descargar, para revisarlo por cuenta propia.',
    3600,
  );
}
