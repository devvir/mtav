import { DateTime } from '@/components/feedback/DateTime';
import { Panel, Status, type Tone } from '@/design';
import { prompt } from '@/lib/dialogs';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import type { LotteryRun } from '@/types/models';
import { Link, router } from '@inertiajs/react';
import { Anchor, Button, Group, Stack, Text } from '@mantine/core';
import { IconArrowBackUp, IconHistory } from '@tabler/icons-react';

const TONES: Record<LotteryRun['status'], Tone> = {
  running: 'info',
  completed: 'positive',
  failed: 'negative',
  invalidated: 'warning',
};

/**
 * Every run of the lottery, with its record, and invalidating the one that completed: why,
 * said to everyone in the project.
 */
export function RunHistory({ runs }: { runs: LotteryRun[] }) {
  const invalidate = async (item: LotteryRun) => {
    const reason = await prompt({
      title: _('Invalidate the lottery?'),
      message: _(
        'Every assignment is cleared and the lottery can run again. Everyone in the project will read who did it and why.',
      ),
      label: _('Why it is invalidated'),
      multiline: true,
      minLength: 10,
      confirmLabel: _('Invalidate'),
      danger: true,
    });
    if (reason)
      router.post(
        route('manage.lottery.invalidate', item.id),
        { reason },
        { preserveScroll: true },
      );
  };

  const labels: Record<LotteryRun['status'], string> = {
    running: _('Running'),
    completed: _('Completed'),
    failed: _('Failed'),
    invalidated: _('Invalidated'),
  };

  return (
    <div style={{ marginTop: 24 }} data-tour="lottery.runs">
      <Panel title={_('Runs')} icon={IconHistory} tone="neutral" flush>
        {runs.map((item) => (
          <Group key={item.id} className="row" align="flex-start" wrap="wrap">
            <Stack gap={4} style={{ flex: 1, minWidth: 220 }}>
              <Group gap="sm">
                <Status tone={TONES[item.status]} pill live={item.status === 'running'}>
                  {labels[item.status]}
                </Status>
                <Text className="ds-caption">
                  <DateTime value={item.started_at} />
                  {item.started_by
                    ? ` · ${_('Started by {name}', { name: item.started_by })}`
                    : null}
                </Text>
              </Group>
              {item.failure ? (
                <Text size="sm" c="red">
                  {item.failure}
                </Text>
              ) : null}
              {item.invalidation_reason ? (
                <Text size="sm">
                  {_('Invalidated by {name}:', { name: item.invalidated_by ?? '?' })} «
                  {item.invalidation_reason}»
                </Text>
              ) : null}
              {item.status === 'completed' || item.status === 'invalidated' ? (
                <Anchor
                  component={Link}
                  href={route('lottery.record', { lotteryRun: item.id })}
                  size="sm"
                  fw={650}
                >
                  {_('The run’s record')}
                </Anchor>
              ) : null}
            </Stack>
            {item.status === 'completed' ? (
              <Button
                variant="default"
                color="red"
                c="red"
                leftSection={<IconArrowBackUp size={18} />}
                onClick={() => invalidate(item)}
              >
                {_('Invalidate')}
              </Button>
            ) : null}
          </Group>
        ))}
      </Panel>
    </div>
  );
}
