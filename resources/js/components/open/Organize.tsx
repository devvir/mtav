import { Form } from '@/components/forms/Form';
import { Panel } from '@/design';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { useForm } from '@inertiajs/react';
import { ActionIcon, Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { LinkField } from './LinkField';
import { WRAPS, type OpenItem } from './shared';

/**
 * What the organizer does: the list of what is given out (`maxLength` the longest name the
 * server takes), what runs the lottery (`children`), and their link back
 */
export function Organize({
  slug,
  items,
  title,
  link,
  maxLength,
  removing,
  onRemove,
  children,
}: {
  slug: string;
  items: OpenItem[];
  title: string;
  link: string;
  maxLength: number;
  /** What is being taken away, if anything (nothing else is meanwhile) */
  removing: string | null;
  onRemove: (item: OpenItem) => void;
  children: ReactNode;
}) {
  const form = useForm({ name: '' });
  const add = () =>
    form.post(route('open.items.store', { openLottery: slug }), {
      preserveScroll: true,
      onSuccess: () => form.reset(),
    });

  return (
    <Panel title={_('Organizing')}>
      <Stack>
        <Stack gap="xs">
          <Text fw={600} style={WRAPS}>
            {title}
          </Text>
          {items.map((item) => (
            <Group key={item.id} justify="space-between" wrap="nowrap">
              <Text style={WRAPS}>{item.name}</Text>
              <ActionIcon
                variant="subtle"
                color="gray"
                aria-label={_('Remove {name}', { name: item.name })}
                loading={removing === `item-${item.id}`}
                disabled={Boolean(removing)}
                onClick={() => onRemove(item)}
              >
                <IconX size={16} />
              </ActionIcon>
            </Group>
          ))}
          <Form onSubmit={add}>
            <Group align="flex-start">
              <TextInput
                aria-label={_('Add one')}
                placeholder={_('Add one')}
                name="name"
                maxLength={maxLength}
                style={{ flex: 1 }}
                value={form.data.name}
                error={form.errors.name}
                onChange={(event) => form.setData('name', event.target.value)}
              />
              <Button type="submit" variant="default" loading={form.processing}>
                {_('Add')}
              </Button>
            </Group>
          </Form>
        </Stack>
        {children}
        <LinkField
          label={_('Your organizer link')}
          hint={_(
            'Keep it: there is no other way back to organizing this lottery from another browser.',
          )}
          link={link}
        />
      </Stack>
    </Panel>
  );
}
