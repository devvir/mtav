import { artisan } from '../lib.mjs';

const ASKED = 'Andrés, ¿el sábado necesitan más gente en la obra?';
const ANSWERED = '¡Siempre! Si podés, desde las 8.';
const GROUP = 'Guardería de los sábados';
const IN_GROUP = 'Armé este grupo para organizar los turnos de la guardería.';
const QUESTION = '¿Cómo veo qué vivienda le tocó a cada familia después del sorteo?';
const php = (value) => `'${value.replaceAll("'", "\\'")}'`;

/** The chat: its panel and its page, conversations of two and groups, and the Assistant. */
export default async function (demo) {
  // Her conversations as the demo seeds them; their one with Andrés, for him to answer in
  const chat = artisan(`
    $member = App\\Models\\User::firstWhere('email', 'member@example.com');
    $admin = App\\Models\\User::firstWhere('email', 'admin@example.com');
    foreach (App\\Models\\Conversation::where('project_id', 1)->where('title', ${php(GROUP)})->get() as $group) {
      $group->forceFill(['last_message_id' => null])->save();
      $group->messages()->delete();
      $group->delete();
    }
    foreach (App\\Models\\Message::whereIn('body', [${[ASKED, ANSWERED].map(php).join(', ')}])->get() as $message) {
      $conversation = $message->conversation;
      $message->forceDelete();
      $last = $conversation->messages()->latest('id')->first();
      $conversation->forceFill(['last_message_id' => $last?->id, 'last_message_at' => $last?->created_at])->save();
    }
    $assistant = App\\Models\\Conversation::where('project_id', 1)->assistantOf($member)->sole();
    $keep = $assistant->messages()->oldest('id')->take(2)->pluck('id');
    $assistant->messages()->whereNotIn('id', $keep)->get()->each->forceDelete();
    $last = $assistant->messages()->latest('id')->first();
    $assistant->forceFill(['last_message_id' => $last->id, 'last_message_at' => $last->created_at])->save();
    echo App\\Models\\Conversation::where('project_id', 1)->whereNull('title')->where('is_community', false)
      ->whereHas('messages', fn ($q) => $q->where('user_id', $admin->id))
      ->whereHas('messages', fn ($q) => $q->where('user_id', $member->id))->value('id');
  `)
    .split('\n')
    .pop();

  const page = await demo.open('member@example.com', '/projects/1');
  await demo.record();

  await demo.chapter(
    'El chat y el Asistente',
    'Conversaciones de a dos o en grupo, y una ayuda que explica la aplicación.',
  );

  // The panel, over any page
  await demo.caption('El chat está siempre a mano, en un panel sobre cualquier página.', 2800, {
    wait: false,
  });
  await demo.click(page.getByRole('button', { name: /^Mensajes/ }).first(), 1000);
  const panel = page.getByRole('region', { name: 'Mensajes' });
  await panel.waitFor();
  await demo.pause(1200);
  await demo.click(panel.getByRole('button', { name: /Andrés Silva/ }).first(), 900);
  await demo.pause(900);
  await demo.type(panel.getByRole('textbox', { name: 'Mensaje' }), ASKED, { delay: 45 });
  await demo.press('Enter');
  await demo.pause(1600);
  artisan(
    `app(App\\Services\\ChatService::class)->post(App\\Models\\Conversation::find(${chat}), App\\Models\\User::firstWhere('email', 'admin@example.com'), ${php(ANSWERED)});`,
    { live: true },
  );
  await demo.caption('La respuesta llega al momento.', 2400);

  // The whole page
  await demo.click(panel.getByRole('link', { name: 'Ampliar' }), 900);
  await page.waitForURL(/\/chat/);
  await page.waitForLoadState('networkidle');
  await demo.caption('O en su propia página, con más lugar.', 2400);

  // Groups
  await demo.click(
    page
      .locator('label')
      .filter({ hasText: /^Grupos/ })
      .first(),
    900,
  );
  await demo.caption('Los grupos: el de toda la comunidad, las comisiones…', 2600, { wait: false });
  await demo.click(page.getByRole('button', { name: /Comisión de obra/ }).first(), 1000);
  await demo.pause(2400);

  await demo.caption('Cualquiera puede armar un grupo nuevo.', 2400, { wait: false });
  await demo.click(page.getByRole('button', { name: 'Nueva conversación' }).first(), 900);
  const form = page.getByRole('dialog', { name: 'Nueva conversación' });
  for (const [typed, person] of [
    ['Agus', 'Agustina Sosa'],
    ['Laura', 'Laura Acosta'],
  ]) {
    await demo.type(form.getByRole('combobox', { name: 'Con' }), typed, { delay: 90 });
    await demo.click(page.getByRole('option', { name: person }), 700);
  }
  await demo.type(form.getByRole('textbox', { name: 'Nombre del grupo' }), GROUP, { delay: 50 });
  await demo.click(form.getByRole('button', { name: 'Crear el grupo' }));
  await form.waitFor({ state: 'hidden' });
  await demo.pause(800);
  await demo.type(page.getByRole('textbox', { name: 'Mensaje' }), IN_GROUP, { delay: 40 });
  await demo.press('Enter');
  await demo.pause(1600);

  // The Assistant
  await demo.click(
    page
      .locator('label')
      .filter({ hasText: /^Chats/ })
      .first(),
    900,
  );
  await demo.click(page.getByRole('button', { name: /^Asistente/ }).first(), 900);
  await demo.caption('El Asistente responde dudas sobre la aplicación y el proyecto.', 2800, {
    wait: false,
  });
  await demo.type(page.getByRole('textbox', { name: 'Mensaje' }), QUESTION, { delay: 40 });
  await demo.press('Enter');
  await page.getByRole('log').first().getByText(QUESTION).first().waitFor();
  await page.waitForFunction(
    (question) => {
      const log = document.querySelector('[role="log"]');
      const text = log?.textContent ?? '';
      const at = text.lastIndexOf(question);
      return at >= 0 && text.length - (at + question.length) > 60;
    },
    QUESTION,
    { timeout: 90000 },
  );
  await demo.pause(5000);
  await demo.caption(
    'Y si algo no anda, se lo puede contar para que le llegue al equipo de MTAV.',
    3400,
  );
}
