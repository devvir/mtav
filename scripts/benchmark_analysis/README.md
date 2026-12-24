# GLPK benchmark analysis

Statistics and charts of how long the lottery's solver takes, by instance size and kind.

1. Run the benchmarks in the app: `./mtav artisan benchmark:glpk --size=20 --scenario=realistic --iterations=100`
   (`--scenario` random, realistic, opposite or identical; `benchmark:glpk:retry` re-runs the
   failures). Each run writes `storage/benchmarks/glpk_<scenario>_<size>.csv`. With `--original`
   Phase 1 is solved by GLPK directly, the original method the binary search is measured against, and the file goes
   to `storage/benchmarks/original/`.
2. Analyse them all: `./mtav stats` (Python 3 with `requirements.txt`; `setup.sh` makes a
   virtual environment). Charts and summaries land in `output/`: per file, per size, and
   compared (`output/` is not committed: measurements belong to the machine that made them).

A reference series is taken on one machine, so its times compare: 1 000 runs per size up to 100
(1 000 at 150 too for random), 100 runs at 150–500, for the four scenarios; 10 000 runs per size
at 5, 10, 20, 25 and 30 for the original method, timeout 30 s.

One file: `python cli.py analyze ../../storage/benchmarks/glpk_random_30.csv`
(`python cli.py --help` lists the rest).
