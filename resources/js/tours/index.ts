import { appName } from '@/lib/app';
import { defineTour, type TourStep } from '@/lib/tour';
import { _ } from '@/lib/translations';

/**
 * Every guided tour, by page. Steps point at data-tour="…" marks of the page;
 * InfoTip's "Tell me more" starts them.
 */

/** Member app */
/**
 * The lottery page, for everyone: steps for admins and steps for families, each shown
 * where its part is on the page (someone in both roles walks through both)
 */
const lotteryIntro = (): TourStep[] => [
  {
    target: 'lottery.status',
    title: _('Where it stands'),
    body: _(
      'When the lottery happens, whether it is running, and once it has, which unit each family received.',
    ),
  },
  {
    target: 'lottery.status',
    title: _('How the units are assigned'),
    body: _(
      'Each family ranks the units of its type. The method makes sure first that no family comes out too badly off, and then that the result is the best possible for everyone. Only ties are settled at random.',
    ),
  },
];

const lotteryAdmin = (): TourStep[] => [
  {
    target: 'lottery.schedule',
    title: _('The lottery’s date'),
    body: _(
      'From this date on, the lottery can run. Until then, families can change their rankings. Everyone reads the description at the top of this page.',
    ),
  },
  {
    target: 'lottery.readiness',
    title: _('Ready, type by type'),
    body: _(
      'Each type should have as many units as families. If not, you are asked to confirm: what is left over of each type goes into one last round among everyone left over.',
    ),
  },
  {
    target: 'lottery.run',
    title: _('Running the lottery'),
    body: _(
      'Once its date arrives. Everyone sees it work, step by step. Then each family finds its unit on this page, and everyone is told. The result is final.',
    ),
  },
  {
    target: 'lottery.runs',
    title: _('Undoing a run'),
    body: _(
      'Only in exceptional cases: invalidating clears every assignment and asks for a reason, which everyone in the project reads.',
    ),
  },
];

const lotteryFamily = (): TourStep[] => [
  {
    target: 'lottery.plan',
    title: _('On the plan'),
    body: _(
      'The units of your type stand out, each with its place in your ranking. Drag one from the plan onto your list to place it there.',
    ),
  },
  {
    target: 'ranking.list',
    title: _('Your preferences'),
    body: _(
      "These are the units of your family's type, most wanted first. Every family is assigned a unit as high in its ranking as possible.",
    ),
  },
  {
    target: 'ranking.list',
    title: _('Changing the order'),
    body: _(
      'Drag a unit, or use its arrows, to move it up or down. Anyone in your family can change the order: your family has one ranking.',
    ),
  },
  {
    target: 'ranking.saving',
    title: _('No need to save'),
    body: _('Every change is saved as you make it, until the lottery runs.'),
  },
  {
    target: 'lottery.results',
    title: _('The results'),
    body: _('Every family and the unit it received, yours marked.'),
  },
];

defineTour('lottery', () => [...lotteryIntro(), ...lotteryAdmin(), ...lotteryFamily()]);

/** Its admin part on its own, from the (?) by "Running the lottery" */
defineTour('manage.lottery', lotteryAdmin);

defineTour('member.files', () => [
  {
    target: 'files.tabs',
    title: _('Kinds of files'),
    body: _('Photos and videos form the gallery; documents and audio have their own lists.'),
  },
  {
    target: 'files.share',
    title: _('Share yours'),
    body: _(
      'Upload one or several files at once, with a short description. Only people in the project can see them.',
    ),
  },
]);

defineTour('member.events', () => [
  {
    target: 'events.tabs',
    title: _('Upcoming and past'),
    body: _('Meetings, assemblies and activities of the project.'),
  },
  {
    target: 'events.list',
    title: _('Will you go?'),
    body: _('When an event asks, answer with one tap, so organizers know how many to expect.'),
  },
]);

/** Project admin area */
defineTour('manage.setup', () => [
  {
    target: 'setup.quick',
    title: _('What a project is made of'),
    body: _(
      'The project’s families, people and units, with how far each has come. Each card leads where you add them.',
    ),
  },
  {
    target: 'setup.checklist',
    title: _('From empty to the lottery'),
    body: _(
      'Follow these steps in order. Each one opens the page where you do it, and ticks itself once done.',
    ),
  },
  {
    target: 'setup.approval',
    title: _('Room for the project'),
    body: _(
      'A limited project has room for most cooperatives. Should it need more, ask: the {app} team can make it unlimited.',
      { app: appName() },
    ),
  },
]);

/** The units page, for everyone; its first step only where one adds types */
defineTour('member.units', () => [
  {
    target: 'unit_types.add',
    title: _('Start with the types'),
    body: _(
      'A unit type groups equivalent units, like "2 bedrooms". Each family receives a unit of its own type.',
    ),
  },
  {
    target: 'unit_types.list',
    title: _('Every unit, by type'),
    body: _(
      'Each type should have as many units as families; one that does not is flagged. Open a unit to see it on the plan.',
    ),
  },
]);

defineTour('manage.units', () => [
  {
    target: 'units.identifier',
    title: _('Name the unit'),
    body: _('Use what people already call it: a number, or a block and floor.'),
  },
  {
    target: 'units.type',
    title: _('Unit type'),
    body: _('Pick its type, or create a new one here if it does not exist yet.'),
  },
  {
    target: 'units.another',
    title: _('Many at once'),
    body: _(
      '"Add and continue with another" saves this unit and starts the next, with the same type.',
    ),
  },
]);

defineTour('manage.invitations', () => [
  {
    target: 'invite.requests',
    title: _('Asking to join'),
    body: _(
      'People who found the project in the directory and asked to join. Accept or decline each one.',
    ),
  },
  {
    target: 'invite.email',
    title: _('Who to invite'),
    body: _(
      'The person receives an email with a link, valid for two weeks. Without an account, they choose a password; with one, they join after signing in.',
    ),
  },
  {
    target: 'invite.family',
    title: _('Into which family'),
    body: _(
      'Members always belong to a family. Their family can then invite the rest of its people by itself.',
    ),
  },
  {
    target: 'invite.admin',
    title: _('Fellow admins'),
    body: _(
      'Admins help set up the project and run the lottery. An admin can also be in a family.',
    ),
  },
  {
    target: 'invite.pending',
    title: _('Waiting for an answer'),
    body: _('Invitations not accepted yet. You can withdraw them; the link then stops working.'),
  },
]);

defineTour('manage.plan', () => [
  {
    target: 'plan.toolbar',
    title: _('Add shapes'),
    body: _(
      'Units added elsewhere wait here to be placed. Add streets, green areas, common spaces and other shapes to complete the picture.',
    ),
  },
  {
    target: 'plan.canvas',
    title: _('Draw'),
    body: _(
      'Drag a shape to move it. Its square corners resize it; its round handles move its corners. Double-click an edge to add a corner.',
    ),
  },
  {
    target: 'plan.floors',
    title: _('Floors'),
    body: _('Spread units over floors. Each floor is drawn on its own.'),
  },
  {
    target: 'plan.save',
    title: _('Saved as you go'),
    body: _(
      'Changes save by themselves. Undo and redo are above the plan, and Ctrl+Z works too, even after you reload the page.',
    ),
  },
]);

/** Platform console */
defineTour('platform.approvals', () => [
  {
    target: 'approvals.tabs',
    title: _('Projects asking for approval'),
    body: _(
      'Projects anyone starts have limits until approved. Those asking for approval come first.',
    ),
  },
  {
    target: 'approvals.list',
    title: _('Approval'),
    body: _(
      'Approve a project when you trust its admins: its limits are lifted and its people are told.',
    ),
  },
]);

/**
 * The project's home: each part of the page, then the ways out of it. Parts a project does
 * without (no gallery, no events yet, nothing registered) are not on the page, and so not here.
 */
defineTour('member.home', () => [
  {
    target: 'setup.checklist',
    title: _('Getting to the lottery'),
    body: _('How far the project is from the lottery: each step left, ticked off once done.'),
  },
  {
    target: 'home.figures',
    title: _('The project in figures'),
    body: _('The project’s families, people and units. Each one opens its page.'),
  },
  {
    target: 'home.lottery',
    title: _('The lottery'),
    body: _('When it happens, and once it has, which unit your family received.'),
  },
  {
    target: 'home.shared',
    title: _('Recently shared'),
    body: _(
      'The latest photos, plans and documents. Its title leads to all of them; the arrow on the right folds it away.',
    ),
  },
  {
    target: 'home.events',
    title: _('Coming up'),
    body: _(
      'The next assemblies, work days and meetings. You can say whether you are going from here.',
    ),
  },
  {
    target: 'home.people',
    title: _('The people of the project'),
    body: _('The project’s families, who joined lately and the admins. Open anyone to see more.'),
  },
  {
    target: 'home.units',
    title: _('The units'),
    body: _('Every unit, by type. Open one to see it on the plan.'),
  },
  {
    target: 'shell.nav',
    title: _('Everything else'),
    body: _('Every part of the project, from any page.'),
  },
  {
    target: 'shell.quick',
    title: _('Quick actions'),
    body: _('Shortcuts from any page, like inviting someone or sharing photos.'),
  },
  {
    target: 'shell.notifications',
    title: _('What is new'),
    body: _('Everything that happened in your projects since you last looked.'),
  },
  {
    target: 'shell.chat',
    title: _('Messages'),
    body: _('Write to anyone in the project, or ask the Assistant how something works.'),
  },
]);

/** The cooperative's people, the same three views on either page */
const peopleViews = (list: string, title: string, body: string): TourStep[] => [
  {
    target: 'people.views',
    title: _('Families, members or admins'),
    body: _(
      'See the cooperative family by family, every member, or the admins. One search looks in all three.',
    ),
  },
  { target: list, title, body },
];

defineTour('member.families', () =>
  peopleViews(
    'families.list',
    _('Each family'),
    _(
      'Each family’s people and unit type. Open one to see who is in it, and its unit once assigned.',
    ),
  ),
);

defineTour('member.people', () =>
  peopleViews(
    'people.list',
    _('Each person'),
    _('Their family, and whether they are an admin. Open anyone to see more.'),
  ),
);

/** Account */
defineTour('account.notifications', () => [
  {
    target: 'notifications.list',
    title: _('What happened'),
    body: _(
      'Newest first, unread ones marked. Opening one takes you where it happened and marks it read.',
    ),
  },
  {
    target: 'notifications.unread',
    title: _('Only what is new'),
    body: _('Show only the unread ones, or mark them all as read at once.'),
  },
]);

defineTour('account.profile', () => [
  {
    target: 'profile.sections',
    title: _('Three parts'),
    body: _(
      'About you: your name and picture, as others see them. Password: how you sign in. Preferences: your language and the look of the app.',
    ),
  },
  {
    target: 'profile.picture',
    title: _('Your picture'),
    body: _('People recognize you by it across your projects. Pick a photo from your device.'),
  },
]);

defineTour('account.projects', () => [
  {
    target: 'projects.invitations',
    title: _('Invitations waiting for you'),
    body: _('Join or decline. Joining takes you into the project, with your family and role set.'),
  },
  {
    target: 'projects.list',
    title: _('Your projects'),
    body: _('Open one to go into it. You can take part in several.'),
  },
  {
    target: 'projects.start',
    title: _('Start your own'),
    body: _('Start a project for your cooperative: you become its first admin.'),
  },
]);

defineTour('account.directory', () => [
  {
    target: 'directory.search',
    title: _('Find a project'),
    body: _('Search by a project’s name, its organization or what it is about.'),
  },
  {
    target: 'directory.list',
    title: _('Join or ask'),
    body: _(
      'Some projects let you in at once; in others the admins decide, and you hear back from them. Once in, you join your family, or create it if it is not here yet.',
    ),
  },
]);

defineTour('account.start_project', () => [
  {
    target: 'start.form',
    title: _('About the project'),
    body: _(
      'The project’s name, as its people call it, and what it is about. All of it can be changed later, in its settings.',
    ),
  },
  {
    target: 'start.first_admin',
    title: _('The project’s first admin'),
    body: _('Whoever will run the project. They get an invitation by email, as its admin.'),
  },
  {
    target: 'start.room',
    title: _('Room for the project'),
    body: _(
      'Every project starts limited, with room for most cooperatives. The {app} team can make it unlimited when you ask.',
      { app: appName() },
    ),
  },
]);

/** Project admin area, continued */
defineTour('manage.settings', () => [
  {
    target: 'settings.form',
    title: _('What people see'),
    body: _('The project’s name, description and organization appear to everyone in it.'),
  },
  {
    target: 'settings.features',
    title: _('What it has'),
    body: _(
      'Only what the project uses: the forum, the chat and its Assistant, the gallery, files and events. Change it any time.',
    ),
  },
  {
    target: 'settings.advanced',
    title: _('Advanced settings'),
    body: _(
      'The rarer choices, kept apart: whether others can find the project and join it, at once or when the admins accept them, and whether it takes guests.',
    ),
  },
  {
    target: 'settings.export',
    title: _('The project’s lists'),
    body: _('The project’s people, families and units, as spreadsheets to keep or share.'),
  },
  {
    target: 'settings.delete',
    title: _('Deleting the project'),
    body: _(
      'Removes the project and everything in it, for everyone. You are asked to type its name first.',
    ),
  },
]);

/** Member app, continued */
defineTour('member.invitations', () => [
  {
    target: 'family_invite.form',
    title: _('Who to invite'),
    body: _('Their email, and their name for the greeting. They join your family directly.'),
  },
  {
    target: 'family_invite.pending',
    title: _('Waiting for an answer'),
    body: _('Invitations not accepted yet. You can withdraw them; the link then stops working.'),
  },
]);

/** Platform console, continued */
defineTour('platform.users', () => [
  {
    target: 'users.search',
    title: _('Find an account'),
    body: _('Search by name or email.'),
  },
  {
    target: 'users.list',
    title: _('Each account'),
    body: _('How many projects it takes part in, since when, and whether its email is confirmed.'),
  },
]);

defineTour('platform.superadmins', () => [
  {
    target: 'superadmins.list',
    title: _('Who has the role'),
    body: _(
      'Each of them sees and manages every project. Remove the role once it is no longer needed.',
    ),
  },
  {
    target: 'superadmins.grant',
    title: _('Register a new superadmin'),
    body: _('They get an invitation by email to set up their support account.'),
  },
]);

defineTour('platform.settings', () => [
  {
    target: 'platform_settings.lottery',
    title: _('How long a lottery takes'),
    body: _(
      'Everyone sees the lottery work, step by step, for at least this long. The result does not depend on it.',
    ),
  },
]);

defineTour('platform.deployments', () => [
  {
    target: 'deploy.environments',
    title: _('What runs where'),
    body: _(
      'Each environment and the release it runs. Rolling back returns to the one before; starting over brings back the demo data.',
    ),
  },
  {
    target: 'deploy.dev',
    title: _('Trying a branch'),
    body: _('Deploy any branch to dev. Every deploy starts it over, with the demo data.'),
  },
  {
    target: 'deploy.production',
    title: _('Releasing'),
    body: _('Production gets what staging runs, once approved on GitHub.'),
  },
  {
    target: 'deploy.runs',
    title: _('Latest runs'),
    body: _('Every deployment and how it went, linked to GitHub.'),
  },
]);

defineTour('platform.activity', () => [
  {
    target: 'activity.filters',
    title: _('Narrow it down'),
    body: _('By person or name, by project, and by kind: changes, or sign-ins.'),
  },
  {
    target: 'activity.list',
    title: _('What happened'),
    body: _(
      "Each change with what it changed, from what to what; a person's own details only by name. Who did it, when, and from where.",
    ),
  },
]);

defineTour('member.forum', () => [
  {
    target: 'forum.open',
    title: _('Start or join a conversation'),
    body: _('Open a topic for a question, an idea or news: everyone in the project is told.'),
  },
  {
    target: 'forum.topics',
    title: _('The topics'),
    body: _(
      'Pinned ones first, then those with the latest posts. Whoever wrote in a topic is told of each reply.',
    ),
  },
]);

defineTour('member.chat', () => [
  {
    target: 'chat.new',
    title: _('Talk with anyone in the project'),
    body: _('Pick one person for a private conversation, or several for a group with its name.'),
  },
  {
    target: 'chat.list',
    title: _('Your conversations'),
    body: _('The latest first; a dot marks those with something new. Nobody else reads them.'),
  },
  {
    target: 'chat.composer',
    title: _('Writing'),
    body: _('Enter sends. Shift and Enter start a new line. The others see it at once.'),
  },
]);
