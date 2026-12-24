import { NavItem } from '@/design';
import { _ } from '@/lib/translations';
import { useTrip } from '@/lib/trip';
import { Text } from '@mantine/core';
import type { Icon } from '@tabler/icons-react';
import { memo } from 'react';
import { PrefetchLink } from './PrefetchLink';

export interface NavEntry {
  label: string;
  href: string;
  icon: Icon;
  active?: boolean;
  count?: number;
  /** A call to action rather than a place: set apart, tinted */
  action?: boolean;
  /** Only on phones (larger screens reach it some other way) */
  phoneOnly?: boolean;
}

/** A group of places, under its name */
export interface NavGroup {
  label: string;
  items: NavEntry[];
  /** Set apart at the bottom, unnamed: a project's settings, which admins must not miss */
  apart?: boolean;
}

/** Whether a place is lit: the one a trip heads to, or else the one we are at */
const lit = (item: NavEntry, items: NavEntry[], to: string | null) =>
  to && items.some((other) => other.href === to) ? item.href === to : item.active;

/** The area's places in groups; while a trip loads, its place is the lit one */
export const Navigation = memo(function Navigation({ nav }: { nav: NavGroup[] }) {
  const to = useTrip();
  const items = nav.flatMap((group) => group.items);
  const entry = (item: NavEntry) => {
    const active = lit(item, items, to);
    return (
      <NavItem
        key={item.href}
        as={PrefetchLink}
        href={item.href}
        icon={item.icon}
        label={item.label}
        active={active}
        count={item.count}
        data-action={item.action || undefined}
        data-phone-only={item.phoneOnly || undefined}
      />
    );
  };

  return (
    <nav className="shell-nav" aria-label={_('Navigation')} data-tour="shell.nav">
      {nav.map((group) => {
        const places = group.items.filter((item) => !item.action);
        const actions = group.items.filter((item) => item.action);
        return group.apart ? (
          <div key={group.label} className="shell-group shell-apart">
            {places.map(entry)}
          </div>
        ) : (
          <div key={group.label} className="shell-group">
            <Text className="ds-label shell-heading ds-truncate" title={group.label}>
              {group.label}
            </Text>
            {places.map(entry)}
            {actions.length ? <div className="shell-actions">{actions.map(entry)}</div> : null}
          </div>
        );
      })}
    </nav>
  );
});

/** Phone bottom tabs: the member app's main places */
export const Tabs = memo(function Tabs({ tabs }: { tabs: NavEntry[] }) {
  const to = useTrip();

  return (
    <nav className="ds-bar shell-tabs" aria-label={_('Main')} data-tour="shell.nav">
      {tabs.map((item) => (
        <PrefetchLink
          key={item.href}
          href={item.href}
          className="shell-tab"
          data-active={lit(item, tabs, to) || undefined}
          aria-current={lit(item, tabs, to) ? 'page' : undefined}
        >
          <item.icon size={24} stroke={1.8} />
          {item.label}
        </PrefetchLink>
      ))}
    </nav>
  );
});
