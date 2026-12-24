<?php

namespace App\Http\Requests;

use App\Enums\EventType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class EventRequest extends FormRequest
{
    /** What an event's description takes, the lottery's included */
    public const DESCRIPTION = ['required', 'string', 'between:2,5000'];

    public function rules(): array
    {
        return [
            'type'        => ['required', Rule::enum(EventType::class)->except(EventType::LOTTERY)],
            'title'       => ['required', 'string', 'between:2,160'],
            'description' => self::DESCRIPTION,
            'location'    => ['nullable', 'string', 'max:255', Rule::when($this->input('type') === EventType::ONLINE->value, 'url:http,https')],
            // An end needs its start: an event with only an end would be to come for ever
            'start_date'   => ['nullable', 'required_with:end_date', 'date'],
            'end_date'     => ['nullable', 'date', 'after:start_date'],
            'is_published' => ['boolean'],
            'allows_rsvp'  => ['boolean'],
        ];
    }
}
