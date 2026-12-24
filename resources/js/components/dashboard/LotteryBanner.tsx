import { DateTime } from '@/components/feedback/DateTime';
import { Glyph } from '@/design';
import { route } from '@/lib/route';
import { _, _nodes } from '@/lib/translations';
import { useProject } from '@/lib/useProject';
import { Link } from '@inertiajs/react';
import { Card, Text, Title } from '@mantine/core';
import { IconChevronRight, IconDice5 } from '@tabler/icons-react';

/** The lottery as the home page shows it */
export interface DashboardLottery {
  start_date: string | null;
  status: string | null;
  unit: { id: number; identifier: string } | null;
}

/**
 * The lottery, the heart of the project, up front once it has a date: when it runs, that it
 * runs, or what the family received.
 */
export function LotteryBanner({ lottery }: { lottery: DashboardLottery }) {
  const project = useProject();

  return (
    <Card
      component={Link}
      href={route('lottery.show')}
      p="lg"
      mb="lg"
      className="ds-interactive lottery-banner"
      data-tour="home.lottery"
      data-done={lottery.status === 'completed' || undefined}
    >
      <Glyph
        icon={IconDice5}
        size={48}
        tone={lottery.status === 'completed' ? 'positive' : 'brand'}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Title order={2} fz="lg">
          {_('Lottery')}
        </Title>
        {lottery.status === 'completed' ? (
          lottery.unit ? (
            <Text mt={4}>
              {_nodes('Your family received {unit}.', {
                unit: <strong className="text-positive">{lottery.unit.identifier}</strong>,
              })}
            </Text>
          ) : (
            <Text c="dimmed" mt={4}>
              {_('The lottery is done. See the results.')}
            </Text>
          )
        ) : lottery.status === 'running' ? (
          <Text c="dimmed" mt={4}>
            {_('The lottery is running right now.')}
          </Text>
        ) : (
          <Text c="dimmed" mt={4}>
            {_nodes('Scheduled for {date}.', {
              date: (
                <Text component="strong" c="var(--mtav-text)" fw={650}>
                  <DateTime value={lottery.start_date!} />
                </Text>
              ),
            })}{' '}
            {project.can.rank ? _("Make sure your family's ranking is how you want it.") : null}
          </Text>
        )}
      </div>
      <IconChevronRight size={22} className="lottery-banner-go" aria-hidden />
    </Card>
  );
}
