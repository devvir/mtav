/** A family orders the units of its type: by dragging, and with the arrows. */
export default async function (demo) {
  const page = await demo.open('member@example.com', '/projects/1/lottery');
  await demo.record();

  await demo.chapter(
    'Ordenar las preferencias',
    'Cada familia ordena las viviendas de su tipo, de la que más quiere a la que menos.',
  );
  await demo.caption(
    'El plano resalta las viviendas de su tipo, con el lugar que ocupan en su orden.',
    3200,
  );

  const list = page
    .locator('ul, ol')
    .filter({ has: page.getByRole('button', { name: /^Mover / }) });
  await demo.moveTo(1180, 420, 600); // the hand leaves the plan before the page scrolls
  await demo.scrollTo(page.getByRole('heading', { name: 'Tus preferencias', exact: true }), 1300);
  await demo.caption('María quiere la A-005 más arriba: la lleva al sexto lugar.', 2400, {
    wait: false,
  });
  await demo.drag(
    page.getByRole('button', { name: /^Mover A-005,/ }),
    list.getByRole('listitem').nth(5),
    { ms: 1800 },
  );
  await demo.pause(900);

  await demo.caption('Los cambios se guardan al momento, para toda la familia.', 2600);
  await demo.caption('También puede usar las flechas, de a un lugar por vez.', 2200, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: 'Subir A-003' }), 800);
  await demo.click(page.getByRole('button', { name: 'Subir A-003' }), 450);
  await demo.pause(1400);
}
