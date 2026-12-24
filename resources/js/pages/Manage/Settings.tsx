import { Form, FormActions } from '@/components/forms/Form';
import { OrganizationField } from '@/components/forms/OrganizationField';
import {
  AdvancedSettings,
  optionsOf,
  ProjectAccess,
  ProjectFeatures,
} from '@/components/forms/ProjectOptions';
import { InfoTip } from '@/components/help/InfoTip';
import { PageHeader } from '@/components/layout/PageHeader';
import { SettingsTabs } from '@/components/layout/SettingsTabs';
import { Glyph } from '@/design';
import { confirm } from '@/lib/dialogs';
import { field } from '@/lib/forms';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import type { Project } from '@/types/models';
import { router, useForm, usePage } from '@inertiajs/react';
import { Button, Card, Checkbox, Group, Text, Textarea, TextInput, Title } from '@mantine/core';
import { IconAlertTriangle, IconDownload, IconTableExport, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';

/** The project's details, and deleting it (its page prop is `settings`: `project` is shared) */
export default function Settings({ settings: project }: { settings: Project }) {
  const { featureChoices } = usePage().props;
  const [withoutPersonalData, setWithoutPersonalData] = useState(false);
  const form = useForm({
    name: project.name,
    description: project.description,
    organization: project.organization ?? '',
    ...optionsOf(featureChoices, project),
  });

  const destroy = async () => {
    const ok = await confirm({
      title: _('Delete {project}?', { project: project.name }),
      message: _(
        'Everything in it goes: families, units, files, the lottery and its records. This cannot be undone.',
      ),
      typeToConfirm: project.name,
      confirmLabel: _('Delete the project'),
      danger: true,
    });
    if (ok)
      router.delete(route('manage.settings.destroy'), { data: { confirmation: project.name } });
  };

  return (
    <>
      <PageHeader
        help={
          <InfoTip title={_('Project settings')} tour="manage.settings">
            {_(
              'The project’s name, what it is about, whether others can find it; and, with care, deleting it.',
            )}
          </InfoTip>
        }
        title={_('Project settings')}
        description={_('The project’s name, what it is about, and what it has.')}
        tour="manage.settings"
      />
      <SettingsTabs />
      <Card p="lg" maw={720} data-tour="settings.form">
        <Form onSubmit={() => form.put(route('manage.settings.update'), { preserveScroll: true })}>
          <TextInput label={_('Name')} withAsterisk {...field(form, 'name')} />
          <Textarea
            label={_('Description')}
            withAsterisk
            autosize
            minRows={3}
            {...field(form, 'description')}
          />
          <OrganizationField
            value={form.data.organization}
            onChange={(organization) => form.setData('organization', organization)}
            error={form.errors.organization}
          />
          <ProjectFeatures
            values={form.data}
            onChange={(key, value) => form.setData((data) => ({ ...data, [key]: value }))}
          />
          <AdvancedSettings tour="settings.advanced">
            <ProjectAccess
              values={form.data}
              onChange={(key, value) => form.setData((data) => ({ ...data, [key]: value }))}
              errors={form.errors}
              approved={project.is_approved}
            />
          </AdvancedSettings>
          <FormActions submit={_('Save')} processing={form.processing} />
        </Form>
      </Card>
      <Card p="lg" maw={720} mt="xl" data-tour="settings.export">
        <Group gap="sm">
          <Glyph icon={IconTableExport} />
          <Title order={2} fz="lg">
            {_('Download the project’s lists')}
          </Title>
        </Group>
        <Text c="dimmed" mt="sm">
          {_('As spreadsheets, to open in Excel, LibreOffice or Google Sheets.')}
        </Text>
        <Text mt="sm">
          {_("Personal data must never be used or shared without people's consent.")}
        </Text>
        <Checkbox
          mt="md"
          label={_('Without email, phone or ID number')}
          checked={withoutPersonalData}
          onChange={(event) => setWithoutPersonalData(event.currentTarget.checked)}
        />
        <Group gap="sm" mt="md">
          {[
            [
              _('People'),
              route(
                'manage.export.people',
                withoutPersonalData ? { without_personal_data: 1 } : {},
              ),
            ],
            [_('Families'), route('manage.export.families')],
            [_('Units'), route('manage.export.units')],
          ].map(([label, href]) => (
            <Button
              key={href}
              component="a"
              href={href}
              download
              variant="default"
              leftSection={<IconDownload size={18} />}
            >
              {label}
            </Button>
          ))}
        </Group>
      </Card>
      <Card p="lg" maw={720} mt="xl" className="danger-card" data-tour="settings.delete">
        <Group gap="sm">
          <Glyph icon={IconAlertTriangle} tone="negative" />
          <Title order={2} fz="lg" c="var(--mtav-negative)">
            {_('Delete the project')}
          </Title>
        </Group>
        <Text c="dimmed" mt="sm">
          {_('Removes the project and everything in it, for everyone.')}
        </Text>
        <Button color="red" mt="md" leftSection={<IconTrash size={18} />} onClick={destroy}>
          {_('Delete the project')}
        </Button>
      </Card>
    </>
  );
}
