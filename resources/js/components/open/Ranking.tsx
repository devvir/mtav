import { RankingList } from '@/components/domain/RankingList';
import { Panel } from '@/design';
import { useRankingSave } from '@/lib/rankingSave';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { Button, Stack, Text } from '@mantine/core';
import type { OpenItem } from './shared';

/**
 * Their order, saved a moment after each move (the page shows the newest move meanwhile,
 * whatever it reads again); what they have not ordered follows below
 */
export function Ranking({
  slug,
  items,
  me,
  title,
}: {
  slug: string;
  items: OpenItem[];
  me: { ranking: number[] };
  title: string;
}) {
  const ordered = [
    ...me.ranking
      .map((id) => items.find((item) => item.id === id))
      .filter((item): item is OpenItem => !!item),
    ...items.filter((item) => !me.ranking.includes(item.id)),
  ];
  const { ranking, rank } = useRankingSave(ordered, route('open.rank', { openLottery: slug }), {
    field: 'ranking',
    only: ['me', 'people', 'organizer'],
  });

  return (
    <Panel title={_('Your preferences: {what}', { what: title })}>
      <Stack gap="sm">
        {items.length ? (
          <RankingList
            items={ranking}
            label={(item) => item.name}
            itemsName={title}
            onChange={rank}
          />
        ) : (
          <Text c="dimmed">{_('Nothing to rank yet.')}</Text>
        )}
        {items.length && !me.ranking.length ? (
          <Button variant="light" onClick={() => rank(ranking)} style={{ alignSelf: 'flex-start' }}>
            {_('This order is fine')}
          </Button>
        ) : null}
        {me.ranking.length && me.ranking.length < items.length ? (
          <Text size="sm" c="dimmed">
            {_('New ones were added since you ranked. Check their place.')}
          </Text>
        ) : null}
        <Text size="sm" c="dimmed">
          {_('Nobody sees your order until the lottery runs.')}
        </Text>
      </Stack>
    </Panel>
  );
}
