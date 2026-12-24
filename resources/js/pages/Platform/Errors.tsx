import { DateTime } from '@/components/feedback/DateTime';
import { Pagination } from '@/components/feedback/Pagination';
import { InfoTip } from '@/components/help/InfoTip';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/design';
import { getJson } from '@/lib/json';
import { route } from '@/lib/route';
import { _, _n, _nodes } from '@/lib/translations';
import type { Paginated } from '@/types/models';
import { router } from '@inertiajs/react';
import { Badge, Button, Card, Code, Collapse, Group, Stack, Text } from '@mantine/core';
import { IconCheck, IconMoodSmile } from '@tabler/icons-react';
import { useState } from 'react';

interface ErrorEntry {
  id: number;
  class: string;
  message: string;
  file: string | null;
  line: number | null;
  url: string | null;
  has_trace: boolean;
  count: number;
  first_seen_at: string;
  last_seen_at: string;
}

/** An error: what and where, how often and since when; its trace on demand, asked for once */
function ErrorCard({ error }: { error: ErrorEntry }) {
  const [open, setOpen] = useState(false);
  const [trace, setTrace] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // One click is one answer: the button waits for it
  const [solving, setSolving] = useState(false);
  const name = error.class.split('\\').pop();

  return (
    <Card p="md" data-tour="errors.list">
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <div style={{ minWidth: 0 }}>
          <Text component="h2" fw={700} m={0} className="ds-truncate" title={name}>
            {name}
          </Text>
          <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
            {error.message}
          </Text>
          <Text className="ds-caption" mt={4} style={{ overflowWrap: 'anywhere' }}>
            {error.file}:{error.line}
            {error.url ? ` · ${error.url}` : null}
          </Text>
          <Text className="ds-caption">
            {_nodes('Last {last} · first {first}', {
              last: <DateTime value={error.last_seen_at} relative />,
              first: <DateTime value={error.first_seen_at} time={false} />,
            })}
          </Text>
        </div>
        <Stack gap="xs" align="flex-end">
          <Badge color={error.count > 10 ? 'red' : 'yellow'} variant="light">
            {_n('{count} time', '{count} times', error.count)}
          </Badge>
          <Button
            size="xs"
            variant="default"
            leftSection={<IconCheck size={14} />}
            aria-label={_('Mark {error} solved', { error: name ?? '' })}
            loading={solving}
            onClick={() =>
              router.delete(route('admin.errors.destroy', error.id), {
                preserveScroll: true,
                onStart: () => setSolving(true),
                onFinish: () => setSolving(false),
              })
            }
          >
            {_('Solved')}
          </Button>
        </Stack>
      </Group>
      {error.has_trace ? (
        <>
          <Button
            variant="subtle"
            size="xs"
            mt="xs"
            px={0}
            aria-expanded={open}
            aria-controls={`trace-${error.id}`}
            loading={loading}
            onClick={async () => {
              if (!open && trace === null) {
                setLoading(true);
                const response = await getJson(route('admin.errors.trace', error.id));
                setLoading(false);
                // Not there (marked solved meanwhile, or no connection): it stays closed
                if (!response.ok) return;
                setTrace(((await response.json()) as { trace: string | null }).trace ?? '');
              }
              setOpen(!open);
            }}
          >
            {open ? _('Hide the trace') : _('Show the trace')}
          </Button>
          <Collapse id={`trace-${error.id}`} expanded={open} transitionDuration={220}>
            <Code block mt="xs" style={{ maxHeight: 320, overflow: 'auto' }}>
              {trace}
            </Code>
          </Collapse>
        </>
      ) : null}
    </Card>
  );
}

/**
 * What went wrong in the app, latest first: each error once, counted. Marked solved, it
 * goes (it comes back if it happens again).
 */
export default function Errors({ errors }: { errors: Paginated<ErrorEntry> }) {
  return (
    <>
      <PageHeader
        title={_('Errors')}
        description={_('What went wrong in the app, latest first.')}
        help={
          <InfoTip title={_('Errors')}>
            {_(
              'Each error once, with how often it happened. The owner is emailed when a new one appears. Mark it solved once fixed: it comes back if it happens again.',
            )}
          </InfoTip>
        }
      />
      {errors.data.length ? (
        <Stack gap="sm">
          {errors.data.map((error) => (
            <ErrorCard key={error.id} error={error} />
          ))}
        </Stack>
      ) : (
        <EmptyState icon={IconMoodSmile} title={_('No errors')} />
      )}
      <Pagination page={errors} />
    </>
  );
}
