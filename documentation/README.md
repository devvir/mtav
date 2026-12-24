# Documentation

| Where | What |
|---|---|
| [../VOCABULARY.md](../VOCABULARY.md) | the domain's words, for people and agents alike |
| [technical/architecture.md](technical/architecture.md) | how the app is put together: areas, roles, authorization, projects, the plan, the forum, the frontend |
| [technical/lottery.md](technical/lottery.md) | rankings, running the lottery, the solver, the record anyone can check |
| [technical/notifications.md](technical/notifications.md) | the bell, live updates, notifications on devices, email |
| [technical/data.md](technical/data.md) | what is kept and who sees it, the activity and error logs, exports, deletion, backups |
| [technical/delivery.md](technical/delivery.md) | the pipeline, the release image, environments, deploying, setting up a host |
| [technical/development.md](technical/development.md) | working on it: the `mtav` tool, the three environments, commands |
| [technical/testing.md](technical/testing.md) | the test suites, how to run them, their helpers |
| [../docker/README.md](../docker/README.md) | the Docker environments and their services |
| [../scripts/README.md](../scripts/README.md) | tools run by hand, outside the app |
| [../dev/warden/README.md](../dev/warden/README.md) | the warden: a page watching every environment |
| [../scripts/guide-shots/README.md](../scripts/guide-shots/README.md) | taking the manuals' pictures again |
| [../scripts/benchmark_analysis/README.md](../scripts/benchmark_analysis/README.md) | benchmarking the lottery's solver and analyzing the results |

The manuals people read in the app (one per role, in every language) are in
`resources/views/guides/<locale>/`; the privacy page in `resources/views/legal/<locale>/`.
The code is the source of truth: these guides give its shape and its reasons.
