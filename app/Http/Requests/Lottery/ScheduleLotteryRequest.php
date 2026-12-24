<?php

namespace App\Http\Requests\Lottery;

use App\Http\Requests\EventRequest;
use Illuminate\Foundation\Http\FormRequest;

/** The lottery's date and description (its title is fixed) */
class ScheduleLotteryRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'description' => EventRequest::DESCRIPTION,
            'start_date'  => ['nullable', 'date'],
        ];
    }

    /**
     * What is kept: given just a date, the words they were shown (the default description)
     * stay everyone's in their own language, kept as none.
     *
     * @return array{description: string, start_date: ?string}
     */
    public function schedule(): array
    {
        $data = $this->validated();

        if ($data['description'] === __('lottery.default_description')) {
            $data['description'] = '';
        }

        return $data;
    }
}
