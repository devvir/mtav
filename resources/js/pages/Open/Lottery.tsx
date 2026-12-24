import { LotteryProgress } from '@/components/domain/LotteryProgress';
import { DateTime } from '@/components/feedback/DateTime';
import { OtherErrors } from '@/components/forms/Form';
import { Join } from '@/components/open/Join';
import { LinkField } from '@/components/open/LinkField';
import { Organize } from '@/components/open/Organize';
import { Ranking } from '@/components/open/Ranking';
import { Results } from '@/components/open/Results';
import { WRAPS, type OpenItem, type OpenPerson } from '@/components/open/shared';
import { Panel } from '@/design';
import { hearsLive, useOpenLotteryChanges } from '@/lib/realtime';
import { route } from '@/lib/route';
import { _, _n, _nodes } from '@/lib/translations';
import { useRemoval } from '@/lib/useRemoval';
import { Head, router, usePage } from '@inertiajs/react';
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Group,
  List,
  Modal,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import { useEffect, useState } from 'react';

interface Props {
  lottery: { slug: string; name: string; items_name: string; link: string; kept_until: string };
  state: 'open' | 'running' | 'decided';
  pace: { started_at: string; reveal_at: string | null } | null;
  failure: string | null;
  items: OpenItem[];
  people: OpenPerson[];
  left_over: string[];
  me: { id: number; ranking: number[]; link: string } | null;
  removed: boolean;
  /** The longest names the server takes */
  lengths: { name: number; items_name: number; item: number; person: number };
  organizer: {
    link: string;
    readiness: {
      unranked: string[];
      left_out: number;
      left_over: number;
      runnable: boolean;
      working: boolean;
    };
  } | null;
}

export default function Lottery(props: Props) {
  const {
    lottery,
    state,
    pace,
    failure,
    items,
    people,
    left_over,
    me,
    removed,
    lengths,
    organizer,
  } = props;
  const open = state === 'open';
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const { removing, remove } = useRemoval();
  // What the server refused with no field to say it by (it ran meanwhile, it cannot run)
  const errors = usePage().props.errors as Record<string, string | undefined>;

  useOpenLotteryChanges(lottery.slug);

  // The result is due: with no live connection, there is no waiting for the next look (the
  // live update brings it otherwise)
  const revealAt = pace?.reveal_at;
  useEffect(() => {
    if (!revealAt) return undefined;
    const due = window.setTimeout(
      () => {
        if (!hearsLive()) router.reload();
      },
      Math.max(0, Date.parse(revealAt) - Date.now()) + 2500,
    );
    return () => window.clearTimeout(due);
  }, [revealAt]);

  const ready = organizer?.readiness;
  const unusual = ready && (ready.unranked.length > 0 || ready.left_out > 0 || ready.left_over > 0);
  const run = () =>
    router.post(
      route('open.run', { openLottery: lottery.slug }),
      { confirmed: true },
      {
        preserveScroll: true,
        onStart: () => setRunning(true),
        onFinish: () => {
          setRunning(false);
          setConfirming(false);
        },
      },
    );

  return (
    <Stack gap="lg">
      <Head title={lottery.name} />
      <Stack gap={4}>
        <Title order={1} style={WRAPS}>
          {lottery.name}
        </Title>
        <Text c="dimmed" style={WRAPS}>
          {lottery.items_name}
        </Text>
      </Stack>

      <OtherErrors errors={errors} shown={(field) => field === 'name'} />

      {failure && open ? <Alert color="red">{failure}</Alert> : null}
      {removed && open ? (
        <Alert color="yellow">
          {_('The organizer took you out of this lottery. You can join again.')}
        </Alert>
      ) : null}

      {state === 'running' && pace ? (
        <Panel title={_('The lottery is running.')}>
          <LotteryProgress startedAt={pace.started_at} revealAt={pace.reveal_at} />
        </Panel>
      ) : null}

      {state === 'decided' ? (
        <Results slug={lottery.slug} people={people} leftOver={left_over} />
      ) : null}

      {open ? <LinkField label={_('Link to share')} link={lottery.link} /> : null}

      {open && !me ? <Join slug={lottery.slug} maxLength={lengths.person} /> : null}
      {open && me ? (
        <Ranking slug={lottery.slug} items={items} me={me} title={lottery.items_name} />
      ) : null}

      {state !== 'decided' ? (
        <Panel title={_('Who is in')}>
          <Stack gap="xs">
            {people.length ? null : <Text c="dimmed">{_('Nobody yet. Send the link.')}</Text>}
            {people.map((person) => (
              <Group key={person.id} justify="space-between" wrap="nowrap">
                <Text style={WRAPS}>
                  {person.name}
                  {person.id === me?.id ? ` (${_('you')})` : ''}
                </Text>
                <Group gap="xs" wrap="nowrap">
                  <Badge variant="light" color={person.ranked ? 'green' : 'gray'}>
                    {person.ranked ? _('Ranked') : _('Not yet')}
                  </Badge>
                  {open && organizer ? (
                    <ActionIcon
                      variant="subtle"
                      color="gray"
                      aria-label={_('Take {name} out', { name: person.name })}
                      loading={removing === `person-${person.id}`}
                      disabled={Boolean(removing)}
                      onClick={() =>
                        void remove(
                          route('open.people.remove', {
                            openLottery: lottery.slug,
                            participant: person.id,
                          }),
                          {
                            title: _('Take {name} out?', { name: person.name }),
                            confirmLabel: _('Take out'),
                          },
                          { key: `person-${person.id}`, preserveScroll: true },
                        )
                      }
                    >
                      <IconX size={16} />
                    </ActionIcon>
                  ) : null}
                </Group>
              </Group>
            ))}
          </Stack>
        </Panel>
      ) : null}

      {open && organizer ? (
        <Organize
          slug={lottery.slug}
          items={items}
          title={lottery.items_name}
          link={organizer.link}
          maxLength={lengths.item}
          removing={removing}
          onRemove={(item) =>
            void remove(
              route('open.items.remove', { openLottery: lottery.slug, item: item.id }),
              {
                title: _('Remove {name}?', { name: item.name }),
                message: _("It goes from everyone's ranking."),
                confirmLabel: _('Remove'),
              },
              { key: `item-${item.id}`, preserveScroll: true },
            )
          }
        >
          {ready?.working === false ? (
            <Alert color="yellow">
              {_("The lottery can't run right now. Try again in a moment.")}
            </Alert>
          ) : null}
          <Button
            disabled={!ready?.runnable}
            loading={running && !confirming}
            onClick={() => (unusual ? setConfirming(true) : run())}
            style={{ alignSelf: 'flex-start' }}
          >
            {_('Run the lottery')}
          </Button>
          {ready?.runnable ? null : (
            <Text size="sm" c="dimmed">
              {_('It takes at least 2 people and 1 item.')}
            </Text>
          )}
        </Organize>
      ) : null}

      {open && me ? (
        <Stack gap="sm">
          <LinkField
            label={_('Your own link')}
            hint={_('To come back from another device. Anyone with it can rank for you.')}
            link={me.link}
          />
          <Anchor
            component="button"
            size="sm"
            c="dimmed"
            style={{ alignSelf: 'flex-start' }}
            disabled={Boolean(removing)}
            onClick={() =>
              void remove(
                route('open.leave', { openLottery: lottery.slug }),
                {
                  title: _('Leave this lottery?'),
                  message: _('Your ranking goes with you.'),
                  confirmLabel: _('Leave this lottery'),
                },
                { preserveScroll: true },
              )
            }
          >
            {_('Leave this lottery')}
          </Anchor>
        </Stack>
      ) : null}

      <Text size="xs" c="dimmed">
        {_nodes('Kept until {date}.', { date: <DateTime value={lottery.kept_until} /> })}{' '}
        {_(
          'Rankings become visible to everyone when the lottery runs, so that anyone can check the result.',
        )}
      </Text>

      <Modal
        opened={confirming}
        onClose={() => !running && setConfirming(false)}
        title={_('Run it like this?')}
      >
        <Stack style={WRAPS}>
          <List spacing="xs">
            {ready?.unranked.length ? (
              <List.Item>
                {_('Have not ranked yet: {names}. They take part in an order chosen at random.', {
                  names: ready.unranked.join(', '),
                })}
              </List.Item>
            ) : null}
            {ready?.left_out ? (
              <List.Item>
                {_n(
                  '{count} person will get nothing: there are too few to go round.',
                  '{count} people will get nothing: there are too few to go round.',
                  ready.left_out,
                )}
              </List.Item>
            ) : null}
            {ready?.left_over ? (
              <List.Item>
                {_n('One will be left over.', '{count} will be left over.', ready.left_over)}
              </List.Item>
            ) : null}
          </List>
          <Text size="sm" c="dimmed">
            {_('A lottery runs only once.')}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" disabled={running} onClick={() => setConfirming(false)}>
              {_('Not yet')}
            </Button>
            <Button loading={running} onClick={run}>
              {_('Run the lottery')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
