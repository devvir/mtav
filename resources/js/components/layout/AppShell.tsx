import { TourHost } from '@/components/help/TourHost';
import { OfflineStatus } from '@/components/layout/OfflineStatus';
import { DialogHost } from '@/components/overlays/DialogHost';
import { Logo, PersonAvatar } from '@/design';
import { signOut } from '@/lib/push';
import { useLiveMessages, useLiveNotifications } from '@/lib/realtime';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { useTrip } from '@/lib/trip';
import { Link, router } from '@inertiajs/react';
import { Burger, Drawer, Menu, Text, UnstyledButton } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconBook,
  IconChevronDown,
  IconFolderPlus,
  IconFolders,
  IconLogout,
  IconMessageQuestion,
  IconSearch,
  IconShieldCheck,
  IconUser,
} from '@tabler/icons-react';
import { useEffect, type ReactNode } from 'react';
import { ChatLauncher } from './ChatLauncher';
import { HeaderPreferences } from './HeaderPreferences';
import { Navigation, Tabs, type NavEntry, type NavGroup } from './Navigation';
import { NotificationsMenu } from './NotificationsMenu';
import { QuickActions } from './QuickActions';
import { useCurrentPage } from './page';

/** The page, dimmed while on its way to another */
function Page({ tabs, children }: { tabs: boolean; children: ReactNode }) {
  const to = useTrip();

  return (
    <main
      id="content"
      tabIndex={-1}
      className="shell-page"
      data-with-tabs={tabs || undefined}
      data-loading={to ? true : undefined}
    >
      {children}
    </main>
  );
}

/**
 * The frame of every signed-in page: a glass bar on top (project switcher, notifications,
 * the person's menu), the area's navigation in groups (a sidebar on large screens, a
 * drawer on small ones, plus bottom tabs on phones in the member app), and the page.
 */
export function AppShell({
  heading,
  nav,
  tabs,
  banner,
  children,
}: {
  /** What this area is about (the project's name, "Platform console", …) */
  heading: string;
  nav: NavGroup[];
  /** Phone bottom tabs: the member app's main places */
  tabs?: NavEntry[];
  banner?: ReactNode;
  children: ReactNode;
}) {
  const { props } = useCurrentPage();
  const user = props.auth.user!;
  const project = props.project;
  const [drawer, { open, close }] = useDisclosure(false);

  useLiveNotifications();
  useLiveMessages();
  useEffect(() => router.on('navigate', close), [close]);

  const navigation = <Navigation nav={nav} />;

  return (
    <div className="shell">
      <a
        href="#content"
        className="shell-skip"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('content')?.focus();
        }}
      >
        {_('Skip to content')}
      </a>
      <aside className="shell-sidebar">
        <Link href={route('home')} className="shell-logo">
          <Logo name={props.name} institution={props.institution} />
        </Link>
        {navigation}
      </aside>

      <ChatLauncher />
      <div className="shell-main">
        <header className="ds-bar shell-bar">
          <Burger opened={drawer} onClick={open} aria-label={_('Menu')} hiddenFrom="lg" size="sm" />

          {project && props.projects.length ? (
            <Menu position="bottom-start" width={280}>
              <Menu.Target>
                <UnstyledButton className="shell-switcher">
                  <span className="ds-truncate" title={project.name}>
                    {project.name}
                  </span>
                  <IconChevronDown size={16} />
                </UnstyledButton>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>{_('Your projects')}</Menu.Label>
                {props.projects.map((item) => (
                  <Menu.Item
                    key={item.id}
                    component={Link}
                    href={route('projects.show', { project: item.id })}
                    aria-current={item.id === project.id ? 'true' : undefined}
                    fw={item.id === project.id ? 700 : undefined}
                    rightSection={
                      item.is_admin ? <IconShieldCheck size={16} aria-label={_('Admin')} /> : null
                    }
                  >
                    {item.name}
                    {item.organization ? (
                      <Text className="ds-caption">{item.organization}</Text>
                    ) : null}
                  </Menu.Item>
                ))}
                <Menu.Divider />
                {props.projects.length > 1 ? (
                  <Menu.Item
                    component={Link}
                    href={route('projects.index')}
                    leftSection={<IconFolders size={16} />}
                  >
                    {_('All your projects')}
                  </Menu.Item>
                ) : null}
                <Menu.Item
                  component={Link}
                  href={route('directory.index')}
                  leftSection={<IconSearch size={16} />}
                >
                  {_('Find a project')}
                </Menu.Item>
                {props.auth.user?.can_start_project ? (
                  <Menu.Item
                    component={Link}
                    href={route('projects.create')}
                    leftSection={<IconFolderPlus size={16} />}
                  >
                    {_('Start a project')}
                  </Menu.Item>
                ) : null}
              </Menu.Dropdown>
            </Menu>
          ) : (
            <Text fw={650} className="ds-truncate" title={project?.name ?? heading}>
              {project?.name ?? heading}
            </Text>
          )}

          <div className="shell-bar-end">
            <OfflineStatus />
            <QuickActions />
            <HeaderPreferences />
            <NotificationsMenu />

            <Menu position="bottom-end" width={260}>
              <Menu.Target>
                <UnstyledButton aria-label={_('Your account')} className="shell-account">
                  <PersonAvatar name={user.name} src={user.avatar} size={36} />
                </UnstyledButton>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label style={{ textTransform: 'none', letterSpacing: 0 }}>
                  <Text fw={650} c="var(--mtav-text)" className="ds-truncate" title={user.name}>
                    {user.name}
                  </Text>
                  <Text size="xs" className="ds-truncate" title={user.email}>
                    {user.email}
                  </Text>
                </Menu.Label>
                <Menu.Divider />
                {props.projects.length !== 1 ? (
                  <Menu.Item
                    component={Link}
                    href={route('projects.index')}
                    leftSection={<IconFolders size={16} />}
                  >
                    {_('Your projects')}
                  </Menu.Item>
                ) : null}
                <Menu.Item
                  component={Link}
                  href={route('profile.edit')}
                  leftSection={<IconUser size={16} />}
                >
                  {_('Profile')}
                </Menu.Item>
                {user.is_superadmin ? (
                  <Menu.Item
                    component={Link}
                    href={route('admin.projects.index')}
                    leftSection={<IconShieldCheck size={16} />}
                  >
                    {_('Platform console')}
                  </Menu.Item>
                ) : null}
                <Menu.Divider />
                <Menu.Item
                  component={Link}
                  href={route('documentation.guide')}
                  leftSection={<IconBook size={16} />}
                >
                  {_('Guide')}
                </Menu.Item>
                <Menu.Item
                  component={Link}
                  href={route('documentation.faq')}
                  leftSection={<IconMessageQuestion size={16} />}
                >
                  {_('Frequently asked questions')}
                </Menu.Item>
                <Menu.Divider />
                <Menu.Item leftSection={<IconLogout size={16} />} onClick={() => void signOut()}>
                  {_('Sign out')}
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </div>
        </header>

        {banner}

        <Page tabs={Boolean(tabs?.length)}>{children}</Page>

        {tabs?.length ? <Tabs tabs={tabs} /> : null}
      </div>

      <Drawer
        opened={drawer}
        onClose={close}
        size={300}
        title={heading}
        hiddenFrom="lg"
        closeButtonProps={{ 'aria-label': _('Close') }}
      >
        {navigation}
      </Drawer>

      <DialogHost />
      <TourHost />
    </div>
  );
}
