<?php

use App\Http\Controllers\Chat\ChatActionsController;
use Illuminate\Support\Facades\Route;

/**
 * What the chat does alike in a project and outside any: web.php registers these in both,
 * each under its own prefix and names (chat.*, account.chat.*).
 */
Route::controller(ChatActionsController::class)->group(function () {
    Route::post('welcomed', 'welcomed')->name('welcomed');
    Route::put('{conversation}/pin', 'pin')->name('pin');
    Route::post('{conversation}/messages', 'send')->middleware('throttle:120,1')->name('send');
    Route::put('messages/{message}', 'updateMessage')->middleware('throttle:120,1')->name('messages.update');
    Route::delete('messages/{message}', 'destroyMessage')->name('messages.destroy');
    Route::post('messages/{message}/report', 'report')->middleware('throttle:10,1')->name('report');
});
