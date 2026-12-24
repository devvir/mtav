import { Panel } from '@/design';
import { confirm } from '@/lib/dialogs';
import { route } from '@/lib/route';
import { _, _n } from '@/lib/translations';
import type { ProjectEvent } from '@/types/models';
import { router, usePage } from '@inertiajs/react';
import { Alert, Button, Group, Loader, Stack, Text } from '@mantine/core';
import {
  IconAlertCircle,
  IconCircleCheckFilled,
  IconDice5,
  IconListCheck,
} from '@tabler/icons-react';
import { useEffect } from 'react';
import type { LotteryAdmin } from './LotteryAdminTools';

/**
 * Whether the lottery can run (each unit type's units and families), and running it: typed
 * to confirm, then confirmed again when the server asks (more units than families, say).
 */
export function RunLottery({
  lottery,
  status,
  readiness,
  runnable,
}: {
  lottery: ProjectEvent;
  status: 'running' | 'completed' | null;
  readiness: LotteryAdmin['readiness'];
  runnable: boolean;
}) {
  const { confirm: asked } = usePage().flash;
  const balanced = readiness.every((type) => type.units_count === type.families_count);
  const due = Boolean(lottery.start_date) && new Date(lottery.start_date!) <= new Date();

  const run = async (options: string[] = []) => {
    const ok = await confirm({
      title: _('Run the lottery now?'),
      message: _('Every family receives a unit from its ranking. The result is final.'),
      typeToConfirm: _('RUN'),
      confirmLabel: _('Run the lottery'),
    });
    if (ok) router.post(route('manage.lottery.run'), { options }, { preserveScroll: true });
  };

  /** The server asks for an explicit confirmation (more units than families, say) */
  useEffect(() => {
    if (!asked) return;
    confirm({
      title: _('Before running'),
      message: asked.message,
      confirmLabel: _('Run anyway'),
    }).then(
      (ok) =>
        ok &&
        router.post(
          route('manage.lottery.run'),
          { options: [asked.option] },
          { preserveScroll: true },
        ),
    );
  }, [asked]);

  return (
    <Panel
      title={_('Readiness')}
      icon={IconListCheck}
      tone="positive"
      data-tour="lottery.readiness"
    >
      <Stack gap="xs">
        {readiness.map((type) => {
          const ready = type.units_count === type.families_count;
          return (
            <Group key={type.id} gap="sm" wrap="nowrap">
              {ready ? (
                <IconCircleCheckFilled size={20} className="text-positive" />
              ) : (
                <IconAlertCircle size={20} color="var(--mtav-warning)" />
              )}
              <Text style={{ flex: 1 }} fw={550}>
                {type.name}
              </Text>
              <Text className="ds-caption">
                {[
                  _n('{count} unit', '{count} units', type.units_count),
                  _n('{count} family', '{count} families', type.families_count),
                ].join(' · ')}
              </Text>
            </Group>
          );
        })}
        {!readiness.length ? (
          <Text c="dimmed">{_('Add unit types, units and families first.')}</Text>
        ) : null}
      </Stack>

      <div className="panel-actions" style={{ paddingTop: 16 }}>
        {status === 'running' ? (
          <Alert color="blue" radius="lg" icon={<Loader size={18} />}>
            {_('The lottery is running.')}
          </Alert>
        ) : status === 'completed' ? (
          <Alert color="green" radius="lg" icon={<IconCircleCheckFilled size={20} />}>
            {_('The lottery is done: every family has its unit.')}
          </Alert>
        ) : (
          <Stack gap="sm">
            {!due ? (
              <Text className="ds-caption">
                {lottery.start_date
                  ? _('It can run once its date arrives.')
                  : _('Set its date first.')}
              </Text>
            ) : !balanced ? (
              <Text size="sm" c="var(--mtav-warning)">
                {_(
                  'Some types have more units than families (or fewer): you will be asked to confirm.',
                )}
              </Text>
            ) : null}
            <Button
              fullWidth
              size="md"
              disabled={!due || !readiness.length || !runnable}
              leftSection={<IconDice5 size={20} data-tour="lottery.run" />}
              onClick={() => run()}
            >
              {_('Run the lottery')}
            </Button>
          </Stack>
        )}
      </div>
    </Panel>
  );
}
