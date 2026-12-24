import { Stat } from '@/design';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { Link } from '@inertiajs/react';
import { SimpleGrid } from '@mantine/core';
import { IconLayoutGrid, IconUsers, IconUsersGroup } from '@tabler/icons-react';

/** The project's figures, each a way to the page listing them */
export function DashboardFigures({
  families,
  people,
  units,
}: {
  families: number;
  people: number;
  units: number;
}) {
  return (
    <SimpleGrid cols={{ base: 1, xs: 3 }} mb="lg" data-tour="home.figures">
      <Link href={route('families.index')} className="stat-link">
        <Stat label={_('Families')} value={families} icon={IconUsersGroup} tone="brand" />
      </Link>
      <Link href={route('people.index')} className="stat-link">
        <Stat label={_('People')} value={people} icon={IconUsers} tone="info" />
      </Link>
      <Link href={route('units.index')} className="stat-link">
        <Stat label={_('Units')} value={units} icon={IconLayoutGrid} tone="accent" />
      </Link>
    </SimpleGrid>
  );
}
