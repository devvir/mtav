<?php

namespace App\Services\Lottery\Solvers\Glpk;

use App\Services\Lottery\AuditService;
use App\Services\Lottery\DataObjects\LotteryManifest;
use App\Services\Lottery\DataObjects\LotterySpec;
use App\Services\Lottery\Solvers\Glpk\DataObjects\TaskResult;
use App\Services\Lottery\Solvers\Glpk\Enums\Task;
use App\Services\Lottery\Solvers\Glpk\Exceptions\GlpkTimeoutException;
use App\Services\Lottery\Solvers\Glpk\lib\Glpsol;
use App\Services\Lottery\Solvers\Glpk\TaskRunners\TaskRunnerFactory;

/**
 * GLPK Orchestrator - coordinates task execution and auditing.
 */
class Glpk
{
    protected int $timeout;

    protected int $phase1MaxSize;
    protected float $phase1Timeout;

    public function __construct(
        protected TaskRunnerFactory $taskRunnerFactory,
        protected AuditService $auditService,
    ) {
        $config = config('lottery.solvers.glpk.config');

        $this->timeout = $config['timeout'] ?? 30;

        $this->phase1MaxSize = $config['glpk_phase1_max_size'] ?? 25;
        $this->phase1Timeout = $config['glpk_phase1_timeout'] ?? 0.5;
    }

    /**
     * Distribute items using two-phase optimization.
     * Chooses between GlpkDistribution and HybridDistribution strategies.
     */
    public function distributeItems(LotteryManifest $manifest, LotterySpec $spec): array
    {
        $timeout = $this->timeoutFor($manifest);

        // Large spec: use Hybrid strategy directly (binary search is faster)
        if ($spec->participantCount() >= $this->phase1MaxSize) {
            return $this->hybridDistribution($manifest, $spec, $timeout);
        }

        // Small spec: try GLPK phase1 first, fallback to Hybrid on timeout
        try {
            return $this->glpkDistribution($manifest, $spec, $timeout);
        } catch (GlpkTimeoutException) {
            return $this->hybridDistribution($manifest, $spec, $timeout);
        }
    }

    /**
     * Seconds each solve of the run may take: the configured timeout, or less when the run has
     * so many groups that solving them all (each group, then the leftovers, one after another;
     * each up to twice its timeout in the hybrid search, plus GLPK's failsafe) would not fit in
     * four fifths of the run's own limit
     */
    public function timeoutFor(LotteryManifest $manifest): int
    {
        $solves = count($manifest->data) + 1;
        $share = (int) floor(config('lottery.run_seconds') * 0.8 / ($solves * 2 * Glpsol::FAILSAFE));

        return max(1, min($this->timeout, $share));
    }


    /**
     * Execute GLPK distribution strategy (GLPK phase1 + GLPK phase2).
     */
    protected function glpkDistribution(LotteryManifest $manifest, LotterySpec $spec, int $timeout): array
    {
        $runner = $this->taskRunnerFactory
            ->make(Task::GLPK_DISTRIBUTION)
            ->withContext([ 'phase1_timeout' => $this->phase1Timeout ]);

        $result = $runner->execute($spec, $timeout);

        $this->auditTask($manifest, $result, 'success');

        return $result->get('distribution');
    }

    /**
     * Execute Hybrid distribution strategy (binary search + GLPK phase2).
     */
    protected function hybridDistribution(LotteryManifest $manifest, LotterySpec $spec, int $timeout): array
    {
        $runner = $this->taskRunnerFactory->make(Task::HYBRID_DISTRIBUTION);
        $result = $runner->execute($spec, $timeout);

        $this->auditTask($manifest, $result, 'success');

        return $result->get('distribution');
    }

    /**
     * Create audit entry for task execution.
     */
    protected function auditTask(LotteryManifest $manifest, TaskResult $taskResult, string $status): void
    {
        $this->auditService->custom($manifest, [
            'task'     => $taskResult->task->value,
            'status'   => $status,
            'result'   => $taskResult->data,
            'metadata' => $taskResult->metadata,
        ]);
    }
}
