<?php

use App\Http\Controllers\InvitationController;
use App\Http\Controllers\WebBoardController;
use App\Http\Controllers\ProfileController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    return Inertia::render('welcome');
})->name('home');

// Invitation routes (public)
Route::get('invitations/{token}', [InvitationController::class, 'show'])->name('invitations.show');
Route::post('invitations/{token}/accept', [InvitationController::class, 'accept'])->middleware('auth')->name('invitations.accept');
Route::post('invitations/{token}/register', [InvitationController::class, 'acceptAndRegister'])->name('invitations.register');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', function () {
        return Inertia::render('dashboard');
    })->name('dashboard');

    // Board routes
    Route::get('boards', [WebBoardController::class, 'index'])->name('boards.index');
    Route::post('boards', [WebBoardController::class, 'store'])->name('boards.store');
    Route::get('boards/{board}', [WebBoardController::class, 'show'])->name('boards.show');

    // List routes
    Route::post('boards/{board}/lists', [WebBoardController::class, 'storeList'])->name('boards.lists.store');
    Route::patch('lists/{list}', [WebBoardController::class, 'updateList'])->name('lists.update');
    Route::delete('lists/{list}', [WebBoardController::class, 'destroyList'])->name('lists.destroy');

    // Card routes
    Route::post('lists/{list}/cards', [WebBoardController::class, 'storeCard'])->name('lists.cards.store');
    Route::patch('cards/{card}', [WebBoardController::class, 'updateCard'])->name('cards.update');
    Route::patch('cards/{card}/move', [WebBoardController::class, 'moveCard'])->name('cards.move');

    // Attachment routes
    Route::post('cards/{card}/attachments', [WebBoardController::class, 'uploadAttachment'])->name('cards.attachments.upload');
    Route::delete('attachments/{attachment}', [WebBoardController::class, 'deleteAttachment'])->name('attachments.delete');

    // User Profile routes
    Route::get('user/profile', [ProfileController::class, 'show'])->name('user.profile.show');
    Route::put('user/profile', [ProfileController::class, 'update'])->name('user.profile.update');
    Route::put('user/profile/password', [ProfileController::class, 'updatePassword'])->name('user.profile.password');
});

require __DIR__.'/settings.php';
require __DIR__.'/auth.php';
