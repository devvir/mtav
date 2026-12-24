# Notifications

How people learn that something happened: the bell, a toast on the open page, a
notification on their devices, and email.

## What is notified

| What | To whom |
|---|---|
| The lottery done, or invalidated (with who and why) | everyone in the project |
| A lottery run that failed | the admin who ran it |
| Someone joined (a family, or the project) | everyone in the project |
| An invitation, for someone who already has a confirmed account | that person |
| Someone asking to join the project | its admins (the superadmins, if it has none) |
| That request accepted, or declined | who asked |
| Someone asking to join a family | its members |
| Added to a family by someone else, or accepted into it | that person |
| A request to join a family declined | who asked |
| A family left with nobody, and archived | the admins, and whoever was asking to join it |
| A new forum topic | everyone in the project |
| A reply in a forum topic | whoever wrote in it before |
| A project started, or asking to be unlimited | the platform's superadmins |
| A project made unlimited | everyone in it |

Chat messages are not notifications: they reach the others live and on their devices, and
the sidebar counts what is unread ([architecture.md](architecture.md)).

People see notifications from when their account began; an archived project's go with
it. Whoever caused one gets no push for it.

## Stored once, written per reader

`NotificationService::send` stores one notification for a person (`private`), a project
(`project`) or the superadmins (`global`). It keeps its words as translation keys with
their values (`lang/<locale>/notifications.php`), so each reader reads it in their own
language: the bell (`NotificationResource`), the toast and the push all write it out for
whoever receives it. Read state is per person.

## Live, on the open page

`NotificationSent` is broadcast through Reverb on `users.{id}`, `projects.{id}` or
`superadmins` (`routes/channels.php`, each checking access). It carries what the toast
needs (the notification's id, its address, and its title and message in every language): the
page shows it in its reader's language and adds one to the bell's count, which is counted
exactly again when the bell opens. A notification sent again, and a project's notification
reaching a superadmin, are looked up on the server instead. A websocket server that is down never fails what
caused the notification.

## On devices, with the app closed

Web Push, as browsers define it: free, no account anywhere, carried by each browser's own
push service (Google's, Mozilla's, Apple's), encrypted for that browser.

- The deployment has a pair of VAPID keys (`./mtav artisan push:keys` writes them for
  `.env`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`). Without them, nothing is offered.
- A person turns it on per device, in their profile (Preferences): the browser asks them
  then, never on arrival. On iPhone and iPad, from the app added to the home screen.
  The device is kept in `push_subscriptions`; turned off, it goes.
- Each notification queues `PushNotification` on the realtime queue, which sends it to every
  device of every recipient, in their language (`Services/Push`). A device its browser
  dropped is forgotten; another's trouble goes to the error log and stops nobody else's.
  Only the browsers' push services are taken as addresses (`PushSubscription::SERVICES`).
- The service worker (`public/sw.js`) shows it, and a click opens what it is about, in
  the app's window if one is open.

## Email

Account mail (confirming an address, resetting a password, an email change), invitations,
the confirmation of a place someone now has (accepted into a project, added to a family),
a request to join a family (to its members), and the owner's notice of a new error (see
[data.md](data.md)) or of a report sent through the Assistant go by email, in the
recipient's language (`lang/<locale>/emails.php`). Addresses under the domains in
`mail.blocked_domains` (on staging, the demo accounts' made-up ones) are skipped
(`Listeners/SkipBlockedRecipients`).

## What a project gains

A published event, shared files, new families and new units tell the project's people. Those
that tend to come together (`NotificationService::bundle`) are one notification per person
adding them, per half hour, saying how many, unread again as it grows, and reaching devices
only the first time. The chat's Community group, with everyone in it, stays off devices.
