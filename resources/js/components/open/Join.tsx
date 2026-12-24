import { Form } from '@/components/forms/Form';
import { Panel } from '@/design';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { useForm } from '@inertiajs/react';
import { Button, Group, TextInput } from '@mantine/core';

/** Joining with a name (`maxLength` the longest the server takes) */
export function Join({ slug, maxLength }: { slug: string; maxLength: number }) {
  const form = useForm({ name: '' });

  const join = () => form.post(route('open.join', { openLottery: slug }), { preserveScroll: true });

  return (
    <Panel title={_('Join in')}>
      <Form onSubmit={join}>
        <Group align="flex-start">
          <TextInput
            aria-label={_('Your name')}
            placeholder={_('Your name')}
            name="name"
            maxLength={maxLength}
            style={{ flex: 1 }}
            value={form.data.name}
            error={form.errors.name}
            onChange={(event) => form.setData('name', event.target.value)}
          />
          <Button type="submit" loading={form.processing}>
            {_('Join the lottery')}
          </Button>
        </Group>
      </Form>
    </Panel>
  );
}
