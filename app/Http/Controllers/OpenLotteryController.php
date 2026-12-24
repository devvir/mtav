<?php

namespace App\Http\Controllers;

use App\Http\OpenLottery\OpenLotteryPage;
use App\Http\OpenLottery\OpenLotteryRecord;
use App\Http\OpenLottery\OpenLotteryVisitor;
use App\Http\Requests\OpenLottery\JoinOpenLotteryRequest;
use App\Http\Requests\OpenLottery\OpenLotteryItemRequest;
use App\Http\Requests\OpenLottery\OpenLotteryRankingRequest;
use App\Http\Requests\OpenLottery\OpenLotteryRequest;
use App\Models\OpenLottery;
use App\Models\OpenLotteryItem;
use App\Models\OpenLotteryParticipant;
use App\Services\OpenLotteryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as Status;

/**
 * An open lottery's one page, and what people do on it. Nobody has an account: who a browser is
 * comes from the secrets it holds for this lottery (`OpenLotteryVisitor`).
 */
class OpenLotteryController extends Controller
{
    public function __construct(private OpenLotteryService $lotteries)
    {
    }

    public function store(OpenLotteryRequest $request): RedirectResponse
    {
        [$lottery, $key] = $this->lotteries->create($request->validated());

        $this->visitor($request, $lottery)->rememberOrganizer($key);

        return to_route('open.show', $lottery);
    }

    public function show(Request $request, OpenLottery $openLottery, OpenLotteryPage $page): Response
    {
        return inertia('Open/Lottery', $page->props($openLottery, $this->visitor($request, $openLottery)));
    }

    public function join(JoinOpenLotteryRequest $request, OpenLottery $openLottery): RedirectResponse
    {
        [, $key] = $this->lotteries->join($openLottery, $request->validated('name'));

        $this->visitor($request, $openLottery)->rememberParticipant($key);

        return back();
    }

    public function leave(Request $request, OpenLottery $openLottery): RedirectResponse
    {
        $visitor = $this->visitor($request, $openLottery);
        $me = $visitor->takingPart() ?? abort(Status::HTTP_FORBIDDEN);

        $this->lotteries->remove($openLottery, $me);
        $visitor->forgetParticipant();

        return back();
    }

    public function rank(OpenLotteryRankingRequest $request, OpenLottery $openLottery): RedirectResponse
    {
        $this->lotteries->rank($openLottery, $request->participant(), $request->validated('ranking'));

        return back();
    }

    /** One's personal link: this browser becomes theirs */
    public function returning(Request $request, OpenLottery $openLottery, string $key): RedirectResponse
    {
        abort_unless(OpenLotteryParticipant::whereBelongsTo($openLottery, 'lottery')->byKey($key)->exists(), Status::HTTP_NOT_FOUND);

        $this->visitor($request, $openLottery)->rememberParticipant($key);

        return to_route('open.show', $openLottery);
    }

    /** The organizer's link: this browser organizes too */
    public function organize(Request $request, OpenLottery $openLottery, string $key): RedirectResponse
    {
        abort_unless($openLottery->isOrganizer($key), Status::HTTP_NOT_FOUND);

        $this->visitor($request, $openLottery)->rememberOrganizer($key);

        return to_route('open.show', $openLottery);
    }

    public function addItem(OpenLotteryItemRequest $request, OpenLottery $openLottery): RedirectResponse
    {
        $this->lotteries->addItem($openLottery, $request->validated('name'));

        return back();
    }

    public function removeItem(Request $request, OpenLottery $openLottery, OpenLotteryItem $item): RedirectResponse
    {
        $this->ensureOrganizer($request, $openLottery);

        $this->lotteries->removeItem($openLottery, $item);

        return back();
    }

    public function removePerson(Request $request, OpenLottery $openLottery, OpenLotteryParticipant $participant): RedirectResponse
    {
        $this->ensureOrganizer($request, $openLottery);

        $this->lotteries->remove($openLottery, $participant);

        return back();
    }

    public function run(Request $request, OpenLottery $openLottery): RedirectResponse
    {
        $this->ensureOrganizer($request, $openLottery);

        $this->lotteries->run($openLottery, $request->boolean('confirmed'));

        return back();
    }

    /** What anyone may check once it decided: every ranking, what each got, the whole trail */
    public function record(OpenLottery $openLottery, OpenLotteryRecord $record): JsonResponse
    {
        return new JsonResponse($record->json($openLottery), json: true);
    }

    private function visitor(Request $request, OpenLottery $lottery): OpenLotteryVisitor
    {
        return new OpenLotteryVisitor($request, $lottery);
    }

    private function ensureOrganizer(Request $request, OpenLottery $lottery): void
    {
        abort_unless($this->visitor($request, $lottery)->organizes(), Status::HTTP_FORBIDDEN);
    }
}
