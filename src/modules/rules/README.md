# Game rules

Owner: thread "Lead game design and balance"

Supplies the `simulation` service: the whole match, with no visuals. The current rules are placeholders.

The same setup and commands must give the same match on every machine, so that it can be networked. That means:

- add, subtract, multiply, divide and `Math.sqrt` only, because sine and similar functions may differ between machines;
- random numbers only from the match's seed;
- no clock, browser or network;
- state is plain JSON.

`npm run check` refuses the common mistakes.
