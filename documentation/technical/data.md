# Data

What MTAV keeps, who sees it, what is recorded about what happens, and how it is copied
and given back. The public privacy page (`/privacy`, `resources/views/legal/<locale>/`)
says the same to the people concerned; when one changes, the other does.

## What is kept

- **Accounts** (`users`): name, email, password (hashed), and if the person gives them,
  phone, a few words, a picture, an ID number. Language and appearance preferences.
- **Blocked accounts**: kept closed, with their email, so that they never join again.
- **Projects**: families and who was ever in each, memberships (who is in which family, who is an admin), unit
  types, units, the plan, invitations (only a hash of each link's token), requests to join, events and who
  goes, shared files, forum topics and posts, chat conversations and messages, lottery runs and their records.
- **On the device**: the session and form cookies, appearance cookies, the pages and pictures kept for
  working offline (forgotten when someone else signs in there), which tours were seen.

## What leaves the server

Where the Assistant is on: what someone writes to it, with their first name, their family's name
and their role, goes to Anthropic to be answered. Nothing about anyone else does (see
[architecture.md](architecture.md)). The privacy page says so.

## Who sees what

- People in a project see each other's name and picture. Email and phone, only if the
  person shares them; the project's admins see them always, and the ID number when given.
- Everything in a project (files included, served privately) is seen only by its people.
- Rankings stay with their families until a run is **disclosed**: completed and past the
  hours the platform's settings give admins to invalidate it (two days by default). Then
  the record shows every family's ranking, for anyone to check the result; an invalidated
  run never does.
- Superadmins see what the platform needs: projects, accounts, the activity and errors.

## The activity log

Every change and every way in is written to `activity_log`, for superadmins (console,
Activity): what was created, changed or deleted (projects, families, unit types, units,
memberships, invitations, requests to join, events, files, forum topics and posts, lottery runs, platform
settings, accounts), by whom, on which project, from where, with what changed from what
to what; and signing in, out, failing to, resetting a password. Never what people read.

- Models opt in with `RecordsActivity`; `ActivityLog::record()` writes the rest.
- A person's own details are noted by field only (that their phone changed, not to
  what); their roles with values. Secrets (passwords, tokens) and a lottery's held result never.
- Names are kept as they were, so an entry still says who did it after their account
  is gone.
- Writing it never fails what it records.
- Failed sign-ins, which anyone can add, go after 90 days (`config/limits.php`); the rest
  stays, its IP erased after 90 days. `PruneLogs` does it, with errors unseen for 180 days, jobs failed over 30 days ago
  and expired cache rows. There is no scheduler: a working queue worker asks for it, a day
  apart at most (`Workers::mark`).

## The error log

Free and kept by the app itself (`ErrorLog` writes it, `ErrorEntry` reads it, table `error_log`): each error the app reports,
once per cause (its class and the app's own line that led to it; for a query, the query
too), counted each time it comes back, with the address and the person when there was
one. Secrets stay out: the address has no query string and no token or key, a failed
query is kept without its values, a trace without what was passed along it.
Superadmins see them in the console (Errors) and mark them solved; the deployment's
owner is emailed the first time a new one appears, which one and where, its details left
in the console. On wherever the app runs for people, off while testing (`config/errors.php`).
A hosted service (Sentry, GlitchTip) can be added beside it later.

## Giving data back

- **Exports**: a project's admins download its people, families and units as
  spreadsheets (CSV, from Settings → Project), headings in their language; the people
  with or without their email, phone and ID number.
- **The lottery's record**: anyone in the project reads it; admins download it whole from
  the start, everyone once the run is disclosed (`record.zip`: the input and result in plain
  words, the models, each solve's files, how rankings changed, the raw trail). Names, never
  addresses.
- **Deleting an account**: the person does it from their profile, typing their email.
  They leave every project; what they gave (files, events, posts, lottery records) stays,
  without their name. A project's only admin must name another first; the deployment's
  owner cannot.
- **Deleting a project**: archived when it has a history (superadmins restore it, or
  delete it for good), else deleted at once.

## Backups

Three copies, by three means:

- **Before every deploy**, the environment's database is dumped on its server
  (`/mtav/<environment>/backups/`, the last 20 kept).
- **Every night** (06:00 UTC), each server sends the database and the uploaded files of
  every environment with a release live to S3 (the `mtav-backups-<account>` bucket, from
  `infra/aws/main/server/backups.sh`, through the gate: `backup <environment> database|files`),
  to `<server>/<environment>/<day>/` in a bucket the servers can write to but never read
  from or delete from (`infra/aws/main/backups.tf`). The bucket keeps every copy five
  weeks. Each copy written since the bucket keeps versions under S3 Object Lock is locked
  for those five weeks (governance mode): one written again under the same name (a
  second backup the same day) is a new version beside the one before, and neither can be
  removed, nor kept shorter, by a server; only an identity allowed to bypass the lock
  (the project's own) can, a person's decision. A copy written before then carries no
  lock, and goes at its five weeks like the rest. The warden shows the latest, and takes
  one when asked.
- **Every day** (07:00 UTC), AWS snapshots each server's disks, its own and its data disk:
  the last seven are kept. Restoring one brings the server back as it was.

Restoring a database copy (on the server, a person's decision; a copy from the bucket is
brought there by someone who may read it, as the servers cannot):

```sh
cd /mtav/<environment>
gunzip -c <copy>.sql.gz | MTAV_ENV=<environment> docker compose -p mtav-<environment> exec -T db \
  sh -c 'mariadb -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" "$MARIADB_DATABASE"'
```

and the files: `docker run --rm -i -v mtav-<environment>_files:/files alpine:3.22 tar xzf - -C /files < <copy>.tar.gz`.
