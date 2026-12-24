import { Panel } from '@/design';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { Anchor, Group, Stack, Text } from '@mantine/core';
import { WRAPS, type OpenPerson } from './shared';

/** Who got what, what was left over, and the whole record */
export function Results({
  slug,
  people,
  leftOver,
}: {
  slug: string;
  people: OpenPerson[];
  leftOver: string[];
}) {
  return (
    <Panel title={_('The result')}>
      <Stack gap="xs">
        {people.map((person) => (
          <Group key={person.id} justify="space-between" wrap="nowrap">
            <Text style={WRAPS}>{person.name}</Text>
            <Text fw={600} ta="right" style={WRAPS}>
              {person.item ?? _('Nothing this time')}
            </Text>
          </Group>
        ))}
        {leftOver.length ? (
          <Text size="sm" c="dimmed" style={WRAPS}>
            {_('Left over: {names}', { names: leftOver.join(', ') })}
          </Text>
        ) : null}
        <Anchor href={route('open.record', { openLottery: slug })} size="sm" target="_blank">
          {_('See the whole record')}
        </Anchor>
      </Stack>
    </Panel>
  );
}
