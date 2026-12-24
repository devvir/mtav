import { DashboardFigures } from '@/components/dashboard/DashboardFigures';
import { LatestFiles } from '@/components/dashboard/LatestFiles';
import { LotteryBanner, type DashboardLottery } from '@/components/dashboard/LotteryBanner';
import { UpcomingEvents } from '@/components/dashboard/UpcomingEvents';
import { CommunityPanel, type Community } from '@/components/domain/CommunityPanel';
import { FamilyDetails, type FamilyRequest } from '@/components/domain/FamilyDetails';
import { PersonDetails } from '@/components/domain/PersonDetails';
import { ChecklistCorner, isSetUp, type Setup } from '@/components/domain/SetupChecklist';
import { UnitDetails } from '@/components/domain/UnitDetails';
import { UnitsByType } from '@/components/domain/UnitsByType';
import { InfoTip } from '@/components/help/InfoTip';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/design';
import { useProjectChanges } from '@/lib/realtime';
import { _ } from '@/lib/translations';
import { useDetailsInAddress } from '@/lib/useDetailsInAddress';
import { useProject } from '@/lib/useProject';
import type {
  Family,
  Media,
  Person,
  Plan,
  ProjectEvent,
  Ref,
  Unit,
  UnitType,
} from '@/types/models';
import { Deferred } from '@inertiajs/react';
import { Modal, Skeleton } from '@mantine/core';
import { IconHomeHeart } from '@tabler/icons-react';

interface Props {
  overview: {
    description: string;
    organization: string | null;
    families_count: number;
    members_count: number;
    units_count: number;
  };
  lottery: DashboardLottery;
  /** What is left on the way to the lottery (it follows the page) */
  setup?: Setup | null;
  events?: ProjectEvent[];
  units?: UnitType[];
  media?: Media[];
  community?: Community;
  /** A card's details, shown over the page, as over the card's own page (?family=12, ?person=19, ?unit=7) */
  family: Family | null;
  requests: FamilyRequest[] | null;
  person: { person: Person; families: Ref[] | null } | null;
  unit: Unit | null;
  /** The plan the unit shown is on */
  unitPlan: Plan | null;
}

/**
 * The project's home, in the order people look for things: its figures, what was shared,
 * the lottery and what is coming up, its people, its units; the path to the lottery on a note
 * at its corner (open for admins while the project is still empty, when it is all there is to
 * do). The page paints at once; each part shows a skeleton until its data arrives.
 */
export default function Dashboard({
  overview,
  lottery,
  setup,
  events,
  media,
  community,
  units,
  family,
  requests,
  person,
  unit,
  unitPlan,
}: Props) {
  const project = useProject();
  const familyDetails = useDetailsInAddress('family', ['requests']);
  const personDetails = useDetailsInAddress('person');
  const unitDetails = useDetailsInAddress('unit', ['unitPlan']);
  // Admins change a family or a unit in its details, as on its page: the types it can have
  const unitTypes = project.can.manage && units ? units : null;
  // Nothing registered yet (no units, no families): no figures worth showing, only what comes next
  const empty = !overview.units_count && !overview.families_count;
  useProjectChanges({
    events: ['events'],
    media: ['media'],
    lottery_runs: ['lottery'],
    families: ['overview', 'setup', 'community', 'units', 'family'],
    people: ['overview', 'setup', 'community', 'family', 'person'],
    units: ['overview', 'setup', 'units', 'unit', 'unitPlan'],
    unit_types: ['setup', 'units'],
  });

  return (
    <>
      <PageHeader
        title={project.name}
        description={overview.description}
        tour="member.home"
        actions={
          <Deferred data="setup" fallback={<></>}>
            {setup && !isSetUp(setup) ? (
              <ChecklistCorner setup={setup} opened={empty && project.can.manage} />
            ) : (
              <></>
            )}
          </Deferred>
        }
        help={
          <InfoTip title={_('The project at a glance')} tour="member.home">
            {_(
              'The project’s figures, what was shared lately, the lottery and what is coming up, its people and its units.',
            )}
          </InfoTip>
        }
      />

      {!empty ? (
        <DashboardFigures
          families={overview.families_count}
          people={overview.members_count}
          units={overview.units_count}
        />
      ) : null}
      {/* Members, until there are units to choose from: what is under way */}
      {!overview.units_count && !project.can.manage ? (
        <div style={{ marginBottom: 24 }}>
          <EmptyState icon={IconHomeHeart} title={_('Your project is getting ready')}>
            {_(
              'The admins are adding the units and the families. Everything shows up here as they do.',
            )}
          </EmptyState>
        </div>
      ) : null}

      {/* The lottery, the heart of the project: here once it has a date, up front */}
      {lottery.status === 'completed' || lottery.status === 'running' || lottery.start_date ? (
        <LotteryBanner lottery={lottery} />
      ) : null}

      <div className="dashboard-pair">
        {project.features.gallery ? <LatestFiles media={media} /> : null}
        {project.features.events ? <UpcomingEvents events={events} /> : null}
      </div>

      {!empty ? (
        <div style={{ marginTop: 24 }} data-tour="home.people">
          <Deferred data="community" fallback={<Skeleton h={220} radius="lg" />}>
            {community ? <CommunityPanel community={community} /> : null}
          </Deferred>
        </div>
      ) : null}

      {!empty ? (
        <div style={{ marginTop: 24 }} data-tour="home.units">
          <Deferred data="units" fallback={<Skeleton h={160} radius="lg" />}>
            {units ? <UnitsByType unitTypes={units} away /> : <></>}
          </Deferred>
        </div>
      ) : null}

      <Modal opened={Boolean(family)} onClose={familyDetails.close} title={family?.name} size="lg">
        {family ? (
          <FamilyDetails family={family} unitTypes={unitTypes} requests={requests} />
        ) : null}
      </Modal>
      <Modal
        opened={Boolean(person)}
        onClose={personDetails.close}
        title={person?.person.name}
        size="lg"
      >
        {person ? <PersonDetails person={person.person} families={person.families} /> : null}
      </Modal>
      <Modal opened={Boolean(unit)} onClose={unitDetails.close} title={unit?.identifier}>
        {unit ? (
          <UnitDetails unit={unit} unitTypes={unitTypes} plan={unitPlan ?? undefined} />
        ) : null}
      </Modal>
    </>
  );
}
