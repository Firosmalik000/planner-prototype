<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Attachment;
use App\Models\Board;
use App\Models\BoardList;
use App\Models\Card;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Exception;
class WebBoardController extends Controller
{
    /**
     * Display a listing of boards.
     */
    public function index(Request $request)
    {
        $user = $request->user();

        $boards = $user->allBoards()
            ->with(['owner', 'members', 'lists'])
            ->latest()
            ->get();

        return Inertia::render('boards/index', [
            'boards' => $boards,
        ]);
    }

    /**
     * Store a newly created board.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'visibility' => 'nullable|in:private,team,public',
            'background_color' => 'nullable|string',
        ]);

        $board = Board::create([
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'visibility' => $validated['visibility'] ?? 'private',
            'background_color' => $validated['background_color'] ?? '#0079bf',
            'owner_id' => $request->user()->id,
        ]);

        // Add owner as member
        $board->members()->attach($request->user()->id, [
            'role' => 'owner',
            'joined_at' => now(),
        ]);

        // Log activity
        ActivityLog::create([
            'board_id' => $board->id,
            'user_id' => $request->user()->id,
            'action' => 'created',
            'entity_type' => 'board',
            'entity_id' => $board->id,
        ]);

        return redirect()->route('boards.index');
    }

    /**
     * Display the specified board.
     */
    public function show(Request $request, Board $board)
    {
        // Check if user has access
        if (!$board->hasMember($request->user())) {
            abort(403, 'Unauthorized to access this board.');
        }

        $board->load([
            'owner',
            'members',
            'lists.cards.labels',
            'lists.cards.members',
            'lists.cards.creator',
            'lists.cards.comments.user',
            'lists.cards.attachments.uploader',
            'labels',
        ]);

        return Inertia::render('boards/show', [
            'board' => $board,
        ]);
    }

    /**
     * Create a new list in a board.
     */
    public function storeList(Request $request, Board $board)
    {
        // Check if user has access
        if (!$board->hasMember($request->user())) {
            abort(403, 'Unauthorized to access this board.');
        }

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'category_key' => 'nullable|string',
        ]);

        $position = $board->lists()->max('position') + 1;

        $list = BoardList::create([
            'board_id' => $board->id,
            'title' => $validated['title'],
            'category_key' => $validated['category_key'] ?? null,
            'position' => $position,
        ]);

        // Log activity
        ActivityLog::create([
            'board_id' => $board->id,
            'user_id' => $request->user()->id,
            'action' => 'created',
            'entity_type' => 'list',
            'entity_id' => $list->id,
        ]);

        return back();
    }

    /**
     * Update a list.
     */
    public function updateList(Request $request, BoardList $list)
    {
        // Check if user has access to the board
        if (!$list->board->hasMember($request->user())) {
            abort(403, 'Unauthorized to access this board.');
        }

        $validated = $request->validate([
            'title' => 'required|string|max:255',
        ]);

        $list->update($validated);

        // Log activity
        ActivityLog::create([
            'board_id' => $list->board_id,
            'user_id' => $request->user()->id,
            'action' => 'updated',
            'entity_type' => 'list',
            'entity_id' => $list->id,
        ]);

        return back();
    }

    /**
     * Delete a list.
     */
    public function destroyList(Request $request, BoardList $list)
    {
        // Check if user has access to the board
        if (!$list->board->hasMember($request->user())) {
            abort(403, 'Unauthorized to access this board.');
        }

        // Log activity before deletion
        ActivityLog::create([
            'board_id' => $list->board_id,
            'user_id' => $request->user()->id,
            'action' => 'deleted',
            'entity_type' => 'list',
            'entity_id' => $list->id,
        ]);

        $list->delete();

        return back();
    }

    /**
     * Create a new card in a list.
     */
    public function storeCard(Request $request, BoardList $list)
    {
        // Check if user has access to the board
        if (!$list->board->hasMember($request->user())) {
            abort(403, 'Unauthorized to access this board.');
        }

        $validated = $request->validate([
            'title' => 'required|string|max:255',
        ]);

        $position = $list->cards()->max('position') + 1;

        $card = Card::create([
            'list_id' => $list->id,
            'title' => $validated['title'],
            'position' => $position,
            'created_by' => $request->user()->id,
        ]);

        // Log activity
        ActivityLog::create([
            'board_id' => $list->board_id,
            'user_id' => $request->user()->id,
            'action' => 'created',
            'entity_type' => 'card',
            'entity_id' => $card->id,
        ]);

        return back();
    }

    /**
     * Update a card.
     */
    public function updateCard(Request $request, Card $card)
{
    // Pastikan user terautentikasi
    $user = $request->user();
    if (!$user) {
        if ($request->wantsJson()) {
            return response()->json(['error' => 'Unauthenticated'], 401);
        }
        abort(401);
    }

 
    // Pastikan card memiliki relation list & board (defensive)
    if (!$card->relationLoaded('list')) {
        $card->load('list.board'); // coba load relasi kalau belum di-load
    } else {
        if (!$card->list->relationLoaded('board')) {
            $card->list->load('board');
        }
    }

    if (!$card->list || !$card->list->board || !$card->list->board->hasMember($user)) {
        if ($request->wantsJson()) {
            return response()->json(['error' => 'Unauthorized to access this board.'], 403);
        }
        abort(403, 'Unauthorized to access this board.');
    }

    // Get list IDs from the board for validation
    $listIds = BoardList::where('board_id', $card->list->board->id)
        ->pluck('id')
        ->toArray();

    // Build rules
    $rules = [
        'title' => 'sometimes|string|max:255',
        'description' => 'nullable|string',
        'due_date' => 'nullable|date',
        'is_completed' => 'sometimes|boolean',
        'cover_color' => 'nullable|string',
    ];

    // Category should be a list ID (integer)
    if (!empty($listIds)) {
        $rules['category'] = 'nullable|integer|in:' . implode(',', $listIds);
    } else {
        $rules['category'] = 'nullable|integer';
    }
    // Validasi input (manual agar kita bisa mengembalikan 422 tanpa exception global)
    $validator = Validator::make($request->all(), $rules);

    if ($validator->fails()) {
        if ($request->wantsJson()) {
            return response()->json([
                'error' => 'Validation failed',
                'messages' => $validator->errors(),
            ], 422);
        }
        // Untuk Inertia/web: redirect back with errors & old input
        return back()->withErrors($validator)->withInput();
    }

    $validated = $validator->validated();

    // Mulai transaksi
    DB::beginTransaction();

    try {
        // Simpan boardId sekarang (dipakai untuk activity log)
        $boardId = $card->list->board_id;

        // Handle category change => category is now the target list ID
        if (isset($validated['category']) && $validated['category'] !== null) {
            $targetListId = (int) $validated['category'];

            // Check if we need to move the card to a different list
            if ($targetListId !== $card->list_id) {
                $targetList = BoardList::where('id', $targetListId)
                    ->where('board_id', $card->list->board_id)
                    ->first();

                if ($targetList) {
                    $oldListId = $card->list_id;
                    $maxPos = $targetList->cards()->max('position');
                    $newPosition = (is_null($maxPos) ? 0 : $maxPos) + 1;

                    // Decrease position of cards in old list that are after this card
                    Card::where('list_id', $oldListId)
                        ->where('position', '>', $card->position)
                        ->decrement('position');

                    // Update card's list and position
                    $validated['list_id'] = $targetList->id;
                    $validated['position'] = $newPosition;

                    // Update boardId for activity log if needed
                    $boardId = $targetList->board_id;
                }
            }
        }

        // Remove category from validated data (we don't store it in the card)
        unset($validated['category']);

        // Jika tidak ada list_id di validasi tetapi ada perubahan posisi (misalnya user memindahkan card),
        // Anda mungkin punya endpoint / mekanisme terpisah untuk handle move. Di sini kami hanya pakai validated input.
        // Pastikan fillable/guarded di model Card memperbolehkan field yang diupdate.
        $card->fill($validated);
        $card->save();

        // Buat activity log
        ActivityLog::create([
            'board_id' => $boardId,
            'user_id'  => $user->id,
            'action'   => 'updated',
            'entity_type' => 'card',
            'entity_id' => $card->id,
        ]);

        DB::commit();

        if ($request->wantsJson()) {
            return response()->json(['success' => true, 'card' => $card], 200);
        }

        // Untuk Inertia/pages, redirect back atau ke route board show
        return back()->with('success', 'Card updated successfully.');
    } catch (Exception $e) {
        DB::rollBack();
         dd($e->getMessage(), $e->getFile(), $e->getLine(), $e->getTraceAsString());


        Log::error('Failed to update card', [
            'message' => $e->getMessage(),
            'line' => $e->getLine(),
            'file' => $e->getFile(),
            'card_id' => $card->id,
            'user_id' => $user->id,
        ]);

            return response()->json([
                'error' => 'Failed to update card',
                'message' => $e->getMessage(), 
                'line' => $e->getLine(),
                'file' => $e->getFile(),
                'card_id' => $card->id,
                'user_id' => $user->id,
            ], 500);

        // Untuk web, kembali dengan error flash (jangan tampilkan stack trace ke user)
        return back()->with('error', 'Failed to update card. Please try again.');
    }
}

    /**
     * Move a card to another list.
     */
    public function moveCard(Request $request, Card $card)
    {
        // Check if user has access to the board
        if (!$card->list->board->hasMember($request->user())) {
            abort(403, 'Unauthorized to access this board.');
        }

        $validated = $request->validate([
            'list_id' => 'required|exists:lists,id',
            'position' => 'required|integer|min:0',
        ]);

        $oldListId = $card->list_id;

        $card->update([
            'list_id' => $validated['list_id'],
            'position' => $validated['position'],
        ]);

        // Log activity
        ActivityLog::create([
            'board_id' => $card->list->board_id,
            'user_id' => $request->user()->id,
            'action' => 'moved',
            'entity_type' => 'card',
            'entity_id' => $card->id,
        ]);

        return back();
    }

    /**
     * Upload attachment to a card
     */
    public function uploadAttachment(Request $request, Card $card)
    {
        // Check if user has access to the board
        if (!$card->list->board->hasMember($request->user())) {
            abort(403, 'Unauthorized to access this board.');
        }

        $validated = $request->validate([
            'file' => 'required|file|max:10240', // Max 10MB
        ]);

        $file = $request->file('file');
        $originalFilename = $file->getClientOriginalName();
        $filename = Str::uuid() . '.' . $file->getClientOriginalExtension();
        $filePath = $file->storeAs('attachments', $filename, 'public');

        $attachment = Attachment::create([
            'card_id' => $card->id,
            'uploaded_by' => $request->user()->id,
            'filename' => $filename,
            'original_filename' => $originalFilename,
            'file_path' => $filePath,
            'mime_type' => $file->getMimeType(),
            'file_size' => $file->getSize(),
        ]);

        // Log activity
        ActivityLog::create([
            'board_id' => $card->list->board_id,
            'user_id' => $request->user()->id,
            'action' => 'uploaded_attachment',
            'entity_type' => 'card',
            'entity_id' => $card->id,
        ]);

        return back();
    }

    /**
     * Delete an attachment
     */
    public function deleteAttachment(Request $request, Attachment $attachment)
    {
        // Check if user has access to the board
        if (!$attachment->card->list->board->hasMember($request->user())) {
            abort(403, 'Unauthorized to delete this attachment.');
        }

        // Delete file from storage
        Storage::disk('public')->delete($attachment->file_path);

        // Log activity
        ActivityLog::create([
            'board_id' => $attachment->card->list->board_id,
            'user_id' => $request->user()->id,
            'action' => 'deleted_attachment',
            'entity_type' => 'card',
            'entity_id' => $attachment->card_id,
        ]);

        $attachment->delete();

        return back();
    }
}
