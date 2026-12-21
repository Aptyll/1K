# Game rules

Owner: thread "Lead game design and balance"

Supplies the `simulation` service: the whole match, with no visuals.
The design is one page: https://claude.ai/artifact/EmhH6F7FBpnfLPVyEJJTos

| File | What it holds |
| --- | --- |
| `tuning.ts` | Every number that affects balance. Start here. |
| `simulation.ts` | Commands, the beat, buildings, shields, the border and how a match ends. |
| `combat.ts` | How units move, choose targets and fight. |
| `orders.ts` | A unit's current order and the ones queued after it. |
| `land.ts` | Who owns what, links, income, and whether a plot can be built on. |
| `bot.ts` | The computer player. It uses the same commands as a person. |
| `lab.ts`, `duel.ts` | Test matches for `tools/balance.mjs`. |

## Checking the balance

    node tools/balance.mjs duels          # each kind against each kind, for equal gold
    node tools/balance.mjs matches 20     # computer against computer
    node tools/balance.mjs speed          # time per tick
    node tools/playtest.mjs 20            # simulated newcomers against each computer level

`matches` takes a row filter and overrides, so a number can be tried without editing it:
`node tools/balance.mjs matches 12 "expert v expert" '{"beatSeconds":10}'`

Computer matches measure fairness, length and lead changes. They do not measure fun.

## Repeatable matches

The same setup and commands must give the same match on every machine, so that it can be networked. That means:

- add, subtract, multiply, divide and `Math.sqrt` only, because sine and similar functions may differ between machines;
- random numbers only from the match's seed;
- no clock, browser or network;
- state is plain JSON.

`npm run check` refuses the common mistakes.
