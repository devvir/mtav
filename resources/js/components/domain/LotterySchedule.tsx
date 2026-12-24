import { DateTime } from '@/components/feedback/DateTime';
import { DateTimeField } from '@/components/forms/DateTimeField';
import { Form } from '@/components/forms/Form';
import { Panel } from '@/design';
import { dateTime, field, toLocalInput } from '@/lib/forms';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import type { ProjectEvent } from '@/types/models';
import { useForm } from '@inertiajs/react';
import { Box, Button, Group, Stack, Text, Textarea } from '@mantine/core';
import { IconCalendarEvent } from '@tabler/icons-react';

/**
 * The lottery's date and description, for admins: a form until it runs, then fixed (`fixed`),
 * read as text.
 */
export function LotterySchedule({ lottery, fixed }: { lottery: ProjectEvent; fixed: boolean }) {
  const schedule = useForm({
    description: lottery.description,
    start_date: toLocalInput(lottery.start_date),
  });

  const save = () => {
    schedule.transform((data) => ({
      ...data,
      start_date: data.start_date ? new Date(data.start_date).toISOString() : null,
    }));
    schedule.put(route('manage.lottery.schedule'), { preserveScroll: true });
  };

  return (
    <Panel
      title={
        <>
          <Box component="span" visibleFrom="xs">
            {_('Lottery description and date')}
          </Box>
          <Box component="span" hiddenFrom="xs">
            {_('Description and date')}
          </Box>
        </>
      }
      icon={IconCalendarEvent}
      data-tour="lottery.schedule"
    >
      {fixed ? (
        // Run (or running): fixed, so read as text, never as a greyed-out form
        <Stack gap="md">
          <div>
            <Text className="ds-label">{_('Date')}</Text>
            <Text mt={4}>
              {lottery.start_date ? <DateTime value={lottery.start_date} /> : _('Not set')}
            </Text>
          </div>
          <div>
            <Text className="ds-label">{_('Description')}</Text>
            <Text mt={4} style={{ whiteSpace: 'pre-line' }}>
              {lottery.description}
            </Text>
          </div>
          <Text className="ds-caption">{_('They stay as they were once the lottery ran.')}</Text>
        </Stack>
      ) : (
        <Form onSubmit={save}>
          <DateTimeField
            label={_('Date')}
            description={_('The earliest it can run')}
            {...dateTime(schedule, 'start_date')}
          />
          <Textarea
            label={_('Description')}
            autosize
            minRows={3}
            {...field(schedule, 'description')}
          />
          <Group justify="flex-end">
            <Button type="submit" loading={schedule.processing}>
              {_('Save')}
            </Button>
          </Group>
        </Form>
      )}
    </Panel>
  );
}
