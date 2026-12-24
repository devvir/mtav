import { InfoTip } from '@/components/help/InfoTip';
import { useProjectChanges } from '@/lib/realtime';
import { _ } from '@/lib/translations';
import type { LotteryRun, ProjectEvent } from '@/types/models';
import { Group, Title } from '@mantine/core';
import { LotterySchedule } from './LotterySchedule';
import { RunHistory } from './RunHistory';
import { RunLottery } from './RunLottery';

/** What admins get on the lottery page besides what everyone sees */
export interface LotteryAdmin {
  families_without_people: string[];
  readiness: { id: number; name: string; units_count: number; families_count: number }[];
  runs: LotteryRun[];
}

interface Props extends LotteryAdmin {
  lottery: ProjectEvent;
  status: 'running' | 'completed' | null;
}

/**
 * Running the lottery, for admins on the lottery page: schedule, readiness per unit type,
 * the run, and every run's record (including invalidations, which everyone reads).
 */
export function LotteryAdminTools({
  lottery,
  status,
  runnable,
  readiness,
  runs,
}: Props & { runnable: boolean }) {
  useProjectChanges({
    lottery_runs: ['status', 'admin'],
    units: ['admin'],
    families: ['admin'],
    unit_types: ['admin'],
  });

  return (
    <section style={{ marginBottom: 32 }} aria-label={_('Running the lottery')}>
      <Group gap={6} mb="sm">
        <Title order={2} fz="lg">
          {_('Running the lottery')}
        </Title>
        <InfoTip title={_('Running the lottery')} tour="manage.lottery">
          {_(
            'Once its date arrives, you run the lottery and every family receives a unit from its ranking, fairly and in one go. The result is final, and recorded.',
          )}
        </InfoTip>
      </Group>
      <div className="two-columns" data-even>
        <LotterySchedule lottery={lottery} fixed={Boolean(status)} />
        <RunLottery lottery={lottery} status={status} readiness={readiness} runnable={runnable} />
      </div>

      {runs.length ? <RunHistory runs={runs} /> : null}
    </section>
  );
}
