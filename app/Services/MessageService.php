<?php

namespace App\Services;

use App\Events\MessageChanged;
use App\Events\MessageSent;
use App\Jobs\AnswerInChat;
use App\Jobs\PushMessage;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\Assistant\Assistant;
use App\Services\Push\PushService;
use Illuminate\Support\Facades\DB;

/**
 * What is written in a chat's conversations, and what each person has read. A message reaches
 * the others at once (their pages, and their devices where they allowed it); whoever wrote it
 * rewords or deletes it for everyone.
 */
class MessageService
{
    /**
     * A message in a conversation: someone's, or with no author the Assistant's (answering a
     * question, which it holds meanwhile: one deleted first gets no answer). It reaches the
     * others at once; someone's asks the Assistant in its conversation, and elsewhere goes to
     * the others' devices.
     *
     * @param array<string, mixed>|null $extras what goes with it (the Assistant's buttons)
     *
     * @return Message|null null when what it answered was taken back
     */
    public function post(Conversation $conversation, ?User $author, string $body, ?array $extras = null, ?Message $answering = null): ?Message
    {
        $message = DB::transaction(function () use ($conversation, $author, $body, $extras, $answering) {
            // Held while answering: a delete waits for the answer, to take it along
            if ($answering && ! Message::whereKey($answering->id)->lockForUpdate()->exists()) {
                return null;
            }

            $message = new Message(['body' => $body]);
            $message->forceFill([
                'conversation_id' => $conversation->id,
                'user_id'         => $author?->id,
                'from_assistant'  => ! $author,
                'extras'          => $extras,
            ])->save();
            $conversation->forceFill(['last_message_id' => $message->id, 'last_message_at' => $message->created_at])->save();
            // What one writes, one has read
            $author && $conversation->participants()->updateExistingPivot($author->id, ['read_up_to' => $message->id]);

            return $message;
        });
        if (! $message) {
            return null;
        }

        // What was written stays written, whatever happens to its way to the open pages
        rescue(fn () => MessageSent::dispatch($message, $conversation->audience()->pluck('users.id')->all()));
        if (! $author) {
            return $message;
        }
        if ($conversation->is_assistant) {
            AnswerInChat::dispatch($message->id);
        } elseif (PushService::enabled()) {
            PushMessage::dispatch($message->id);
        }

        return $message;
    }

    /** Everything in it, read by this person up to now */
    public function read(Conversation $conversation, User $user): void
    {
        if ($conversation->last_message_id) {
            $conversation->participants()->updateExistingPivot($user->id, ['read_up_to' => $conversation->last_message_id]);
        }
    }

    /**
     * A message reworded by whoever wrote it: the same message for everyone, nothing kept of
     * what it said before, no mark that it changed (its time stays), nobody notified. What
     * each person read stays read.
     */
    public function edit(Message $message, string $body): void
    {
        $edited = DB::transaction(function () use ($message, $body) {
            // Held, as a delete holds it: one that went meanwhile is not written again
            $current = Message::whereKey($message->id)->lockForUpdate()->first();
            if (! $current || $current->body === $body) {
                return false;
            }

            $current->timestamps = false;
            $current->forceFill(['body' => $body])->save();

            return true;
        });
        if (! $edited) {
            return;
        }

        MessageChanged::dispatch($message->conversation_id, $message->user_id, $message->conversation->audience()->pluck('users.id')->all(), false);
    }

    /**
     * A message deleted, leaving no trace: gone for everyone, the conversation ending on the one
     * before. In the Assistant's conversation its answer goes with it, and what it took from the
     * day's messages stays taken.
     */
    public function remove(Message $message): void
    {
        $removed = DB::transaction(function () use ($message) {
            // Held: an answer being written to it waits, and then finds it gone
            $message = Message::whereKey($message->id)->lockForUpdate()->first();
            if (! $message) {
                return null;
            }
            $assistant = $message->conversation->is_assistant;
            $gone = [$message->id, ...($assistant ? $this->answerTo($message) : [])];
            // Its last message as it is now: someone writing meanwhile is not undone
            $conversation = Conversation::whereKey($message->conversation_id)->lockForUpdate()->first();

            if ($assistant) {
                app(Assistant::class)->keepCounted($message);
            }
            Message::whereKey($gone)->delete();

            if (in_array($conversation->last_message_id, $gone, true)) {
                $last = $conversation->messages()->latest('id')->first();
                $conversation->forceFill(['last_message_id' => $last?->id, 'last_message_at' => $last?->created_at])->save();
            }

            return $conversation;
        });

        $removed && MessageChanged::dispatch($removed->id, $message->user_id, $removed->audience()->pluck('users.id')->all(), true);
    }

    /**
     * The Assistant's answer to someone's message: what it said next. Messages written in a row
     * are answered once, so the answer is to each of them: it could repeat any of them.
     *
     * @return list<int>
     */
    private function answerTo(Message $question): array
    {
        if ($question->from_assistant) {
            return [];
        }

        $after = Message::where('conversation_id', $question->conversation_id)->where('id', '>', $question->id)->orderBy('id');
        $first = (clone $after)->where('from_assistant', true)->lockForUpdate()->value('id');
        if (! $first) {
            return [];
        }
        $next = (clone $after)->where('id', '>', $first)->where('from_assistant', false)->value('id');

        return (clone $after)->where('from_assistant', true)->where('id', '>=', $first)
            ->when($next, fn ($answer) => $answer->where('id', '<', $next))
            ->lockForUpdate()->pluck('id')->all();
    }
}
