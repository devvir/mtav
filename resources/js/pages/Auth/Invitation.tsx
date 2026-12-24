import { Form, RequiredNote } from '@/components/forms/Form';
import { AuthHeading } from '@/components/layout/AuthHeading';
import { field } from '@/lib/forms';
import { signOut } from '@/lib/push';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Alert, Button, PasswordInput, SimpleGrid, Text, TextInput } from '@mantine/core';
import { IconConfetti } from '@tabler/icons-react';

interface Props {
  token: string;
  invitation: {
    email: string;
    firstname: string | null;
    lastname: string | null;
    is_admin: boolean;
    project: string;
    family: string | null;
    inviter: string | null;
  };
  mismatch: boolean;
  /** An invitation to a support account (a superadmin) of the app, `project` its name */
  support?: boolean;
}

/**
 * Where an invitation link lands: join with a new account, join as the signed-in person,
 * or learn that the invitation is meant for someone else.
 */
export default function Invitation({ token, invitation, mismatch, support = false }: Props) {
  const user = usePage().props.auth.user;
  const form = useForm({
    firstname: invitation.firstname ?? '',
    lastname: invitation.lastname ?? '',
    password: '',
    password_confirmation: '',
  });
  const accept = () =>
    form.post(route(support ? 'support-invitation.accept' : 'invitation.accept', token));

  const { is_admin, family, project, inviter } = invitation;
  // One whole sentence for each kind of invitation, with who sent it when known
  const values = { inviter: inviter ?? '', project, family: family ?? '' };
  const invited = inviter
    ? support
      ? _('{inviter} invites you to give support in {project}, with an account of its own.', values)
      : is_admin && family
        ? _(
            '{inviter} invites you to help manage {project}, as a member of the {family} family.',
            values,
          )
        : is_admin
          ? _('{inviter} invites you to help manage {project}.', values)
          : family
            ? _('{inviter} invites you to join the {family} family in {project}.', values)
            : _('{inviter} invites you to join {project}.', values)
    : support
      ? _('You are invited to give support in {project}, with an account of its own.', values)
      : is_admin && family
        ? _('You are invited to help manage {project}, as a member of the {family} family.', values)
        : is_admin
          ? _('You are invited to help manage {project}.', values)
          : family
            ? _('You are invited to join the {family} family in {project}.', values)
            : _('You are invited to join {project}.', values);

  return (
    <>
      <Head title={_('Invitation to {project}', { project })} />
      <AuthHeading icon={IconConfetti} title={_('You are invited')}>
        {invited}
      </AuthHeading>

      {mismatch ? (
        <>
          <Alert color="yellow" radius="lg">
            {_('This invitation is for {email}, but you are signed in as {current}.', {
              email: invitation.email,
              current: user?.email ?? '',
            })}
          </Alert>
          <Button fullWidth mt="lg" variant="default" onClick={() => void signOut()}>
            {_('Sign out to accept it')}
          </Button>
        </>
      ) : user && !support ? (
        <Button fullWidth size="md" loading={form.processing} onClick={accept}>
          {_('Join {project}', { project })}
        </Button>
      ) : (
        <Form onSubmit={accept}>
          <Text size="sm" c="dimmed">
            {_('Choose a password for your account ({email}).', { email: invitation.email })}
          </Text>
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <TextInput
              label={_('First name')}
              withAsterisk
              autoComplete="given-name"
              {...field(form, 'firstname')}
            />
            <TextInput
              label={_('Last name')}
              autoComplete="family-name"
              {...field(form, 'lastname')}
            />
          </SimpleGrid>
          <PasswordInput
            label={_('Password')}
            description={_('At least 8 characters')}
            withAsterisk
            autoComplete="new-password"
            {...field(form, 'password')}
          />
          <PasswordInput
            label={_('Repeat the password')}
            withAsterisk
            autoComplete="new-password"
            {...field(form, 'password_confirmation')}
          />
          <RequiredNote />
          <Button type="submit" fullWidth size="md" loading={form.processing}>
            {support ? _('Create the support account') : _('Join {project}', { project })}
          </Button>
        </Form>
      )}
    </>
  );
}
