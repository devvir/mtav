import { EventCard } from '@/components/domain/EventCard';
import { FoldablePanel } from '@/components/layout/FoldablePanel';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { useProject } from '@/lib/useProject';
import type { ProjectEvent } from '@/types/models';
import { Deferred, Link } from '@inertiajs/react';
import { Button, Skeleton, Stack } from '@mantine/core';
import { IconCalendarEvent } from '@tabler/icons-react';

/**
 * This month as a wall calendar, softened, behind a project with nothing coming up: today
 * outlined, a few days marked as the days of its events will be
 */
function MonthBackdrop() {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  // Weeks from Monday, as the app's calendars
  const before = (first.getDay() + 6) % 7;

  return (
    <div className="month-backdrop" aria-hidden>
      {Array.from({ length: before }, (_unused, index) => (
        <span key={`before-${index}`} data-blank />
      ))}
      {Array.from({ length: days }, (_unused, index) => {
        const day = index + 1;
        return (
          <span
            key={day}
            data-today={day === today.getDate() || undefined}
            data-marked={day % 5 === 2 || day % 7 === 3 || undefined}
          >
            {day}
          </span>
        );
      })}
    </div>
  );
}

/** What is coming up (arriving after the page), or a calendar waiting for it */
export function UpcomingEvents({ events }: { events?: ProjectEvent[] }) {
  const project = useProject();

  return (
    <FoldablePanel
      name="home.events"
      data-tour="home.events"
      title={_('Coming up')}
      icon={IconCalendarEvent}
      href={route('events.index')}
    >
      <Deferred data="events" fallback={<Skeleton h={96} radius="lg" />}>
        {events?.length ? (
          <Stack gap="sm">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </Stack>
        ) : (
          <div className="shared-empty">
            <MonthBackdrop />
            <div className="shared-empty-note">
              <p className="ds-empty-title">{_('No events coming up')}</p>
              <p className="ds-caption ds-empty-text">
                {_('Assemblies, work days and meetings show up here.')}
              </p>
              {project.can.manage ? (
                <Button component={Link} href={route('events.index', { new: 1 })}>
                  {_('Create an event')}
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </Deferred>
    </FoldablePanel>
  );
}
