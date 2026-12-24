# The lottery

How a project's lottery runs, from the families' rankings to a result anyone in the
project can check. This guide follows the code.

## Rankings

Each family ranks the units of its type, most wanted first (`Lottery/PreferencesService`). Any
member of the family changes the one ranking it has; every change is saved at once, and
noted in the activity log (`ranked`: who left it as what, and when), one person's saves
within half an hour (`limits.ranking_change_minutes`) counting as one sitting.
A family may rank only some units, or none: the rest follow in an order fixed per family
(a hash of the app's key, the family and the unit), random-looking but always the same,
never written down. Rankings are locked while a run is running or completed; a ranking sent as a run starts waits for it (the project is locked), so it is in the manifest or refused.

## Running it

Once the lottery's date has come, an admin runs it (`LotteryService::run`; a run's life, the
same for an open lottery, is `LotteryRuns`):

1. In one transaction, with the project locked, it checks the lottery may run: it is
   dated and due, no run is active, a queue worker is alive, there are at least two
   families (and, in a limited project, not too many), and where a type has more units
   than families, or fewer, the admin confirmed it. Then a `lottery_runs` row is written
   (`running`), and the **manifest** is recorded: every family's whole ranking, per unit
   type, as it is now.
2. `RunLottery` (queued) solves the manifest as recorded, never what the project holds by then. Workers of the main queue say they are alive as they
   loop (`Services/Queue/Workers`); without one, the page says the lottery is held.
3. The solver's assignment is **held** until the run's `reveal_at`: everyone watches the
   lottery work for at least the time the platform's settings say (superadmins set it;
   8 seconds by default). `PublishLotteryRun` writes it then, all units at once, in one
   transaction (`completed`). The time changes when the result shows, never what it is.
4. Everyone is notified. A run that fails is closed as `failed`, its admin is told, and
   the lottery can run again.

## Solving

The engine (`app/Services/Lottery`) knows two generic sets: **participants**, who receive,
and **items**, what is distributed. In MTAV the participants are families and the items
units; each unit type is a **group**. `LotteryService` and `RunRecord` translate between
the two.

`LotteryOrchestrator` solves each group on its own, then one last round for whatever was
left over (participants of groups with too few items, items of groups with too many),
where every leftover item is equally good for every leftover participant.

The solver is GLPK (`Solvers/GlpkSolver`, `Solvers/Glpk/`), run as `glpsol` on models
written for each solve (`ModelGenerator`, `DataGenerator`):

- **Phase 1** makes the worst-off participant as well off as possible: the best rank the
  worst-placed participant can get. Large instances use a binary search over that rank
  (`Solvers/Glpk/TaskRunners/HybridDistribution`), which finds the same answer as solving it directly.
- **Phase 2** keeps that bound and makes everyone as satisfied as possible together.
- **Ties** (several equally good assignments) are drawn: the orchestrator shuffles the order
  participants and items reach the solver, seeded with the run's uuid
  (`LotteryOrchestrator::drawn`), so equals are equally likely to win and a run reads back
  the same from its record. The lottery is a lottery only where the rankings leave it open.
- **Uneven counts**: at most one item per participant, at most one participant per item, and
  as many pairs as the smaller side allows. Items nobody receives stay free; with more
  participants than items, which ones go without is decided by the same two criteria, the
  served worst-off first, then the total, with equals separated by the draw. Leftovers of
  either kind go to the leftovers round.

The solvers work on plain data (`DataObjects/LotteryManifest`, `DataObjects/LotterySpec`), never on models.
`config/lottery.php` names the solver (`glpk`; `random` and `test` exist for development)
and GLPK's time limits.

## The record

Every step is written to `lottery_audits` as it happens and never changed: the
manifest (`init`), each type's result (`group_execution`), the whole result
(`project_execution`), a failure, an invalidation. It lasts as long as the project.

From it, `RunRecord` gives each run's **record page**, for anyone in the project: every
family with the unit it received and that unit's place in the family's ranking as
recorded ("2nd of 12"), the worst place and the average, how the lottery decides in plain
words, the GLPK models for anyone to read, and the record's **fingerprint** (SHA-256 of
the manifest and the result, as stored). Families see their own whole ranking there.

A completed run is **disclosed** once the hours the platform's settings give admins to
invalidate it have passed (`PlatformSetting::DISCLOSURE_HOURS`, two days by default; an
invalidated run never is). From then on every family's ranking is on the page, so that
anyone can check the result, and the whole record is anyone's to download; admins have
it from the start. `AuditArchive` builds it as a zip: a README, the input and the result in
the project's words (`input.json`, `result.csv`), how each ranking changed before the run
(`ranking-changes.csv`), the models, each solve's model, data and solution files, and the
raw trail (`record.json`). It names people and families, never an address: the run records
who started it by name.

## Undoing a run

Only exceptionally: an admin invalidates a completed run, giving a reason (10 to 1000 characters); sent twice at once, it happens once. Every unit is
freed, the run becomes `invalidated` (who, when, why: shown to everyone in the project,
and notified), and the lottery can run again, as a new run with its own record.

## Open lotteries

The `sorteo` variant (`variants/sorteo.yaml`, landing `Open/Landing`) offers only open
lotteries: anyone creates one, without an account, shares its link (`/l/<slug>`, ten random
characters), and whoever has it joins with a name and ranks what it distributes; its
organizer runs it, once (`OpenLotteryService`, `OpenLotteryController`). The run, the
solver and the record are the ones above: an open lottery is another `LotteryHost`, with one
group, its people as participants and its items as items.

- **Tables**: `open_lotteries` (name, what it distributes, the organizer's key),
  `open_lottery_items`, `open_lottery_participants` (name, key, what the run gave them) and
  `open_lottery_rankings`; its runs are `lottery_runs` rows with `open_lottery_id` instead
  of a project.
- **Who is who**: there are no accounts. Creating a lottery gives its organizer a secret, and
  joining gives each person theirs; only their hashes are stored. A browser keeps them in
  encrypted cookies scoped to the lottery's path (`OpenLotteryVisitor`), and the personal
  links (`/l/<slug>/me/<key>`, `/l/<slug>/organize/<key>`) make another browser theirs.
- **Limits** (`config/limits.php`, `open_lottery`): 50 participants and 100 items by default;
  names of 80, 40 and 60 characters for the lottery, its items' kind and each item or person.
- **Kept**: a lottery untouched for 90 days (`open_lottery.kept_days`) is deleted with
  everything in it (`PurgeStaleOpenLotteries`). Its privacy page is
  `resources/views/legal/<locale>/privacy.open-lottery.html`.
- **Its record**: once run, `/l/<slug>/record.json` gives everyone with the link the people,
  their rankings, what each received and the whole audit trail.
