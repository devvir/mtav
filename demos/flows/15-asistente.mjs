import { artisan } from '../lib.mjs';

const QUESTION = '¿Hasta cuándo podemos cambiar el orden de las viviendas?';

/** A member asks the Assistant something about the app, and gets an answer in the chat. */
export default async function (demo) {
  // Her conversation with it holds what the demo seeds (its first two messages) and nothing more
  artisan(`
    $member = App\\Models\\User::firstWhere('email', 'member@example.com');
    $conversation = App\\Models\\Conversation::where('project_id', 1)->assistantOf($member)->sole();
    $keep = $conversation->messages()->oldest('id')->take(2)->pluck('id');
    $conversation->messages()->whereNotIn('id', $keep)->get()->each->forceDelete();
    $last = $conversation->messages()->latest('id')->first();
    $conversation->forceFill(['last_message_id' => $last->id, 'last_message_at' => $last->created_at])->save();
  `);

  const page = await demo.open('member@example.com', '/projects/1/chat');
  await demo.record();

  await demo.chapter(
    'El Asistente',
    'Una ayuda en el chat que explica la aplicación y el proyecto.',
  );
  await demo.click(page.getByRole('button', { name: /^Asistente/ }).first(), 900);
  await demo.pause(800);
  await demo.type(page.getByRole('textbox', { name: 'Mensaje' }), QUESTION, { delay: 45 });
  await demo.press('Enter');
  await demo.caption('Responde con los datos del proyecto, como la fecha del sorteo.', 3200, {
    wait: false,
  });
  // The answer, however long it takes
  const log = page.getByRole('log').first();
  await log.getByText(QUESTION).waitFor();
  await page.waitForFunction(
    (question) => {
      const messages = [
        ...document.querySelectorAll(
          '[role="log"] [data-message], [role="log"] li, [role="log"] article',
        ),
      ];
      const asked = messages.findIndex((m) => m.textContent.includes(question));
      return asked >= 0 && messages.length > asked + 1;
    },
    QUESTION,
    { timeout: 90000 },
  );
  await demo.pause(4500);
  await demo.caption('Si algo no anda, puede avisarle al equipo de MTAV desde ahí mismo.', 3000);
}
