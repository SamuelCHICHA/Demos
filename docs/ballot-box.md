# How votes stay secret

Demos promises that how you voted is always secret, and that whether you
voted can be checked. The ballot box keeps that promise for the advisory
votes of the pilot. Binding votes will need a verifiable voting system such
as [Belenios](https://www.belenios.org), which uses cryptography so that no
one, not even the people running the servers, can learn a vote.

## Two databases

| Main database (`DATABASE_URL`)            | Ballot box (`BALLOT_DATABASE_URL`)            |
| ----------------------------------------- | --------------------------------------------- |
| Who you are, where you live               | No user id, no name, no time                  |
| That you voted on a question, and the day | A pseudonym, your choice, a hash of your code |
| Never your choice                         | Never anything about you                      |

The **pseudonym** is a keyed hash of your user id and the question, made with
`BALLOT_KEY`. It is different for every question, and can't be turned back
into a user id without that key. With it, you can change your vote until the
vote closes: the ballot box finds your ballot and replaces it.

Only **the day** you voted is kept in the main database, and no time at all
in the ballot box, so the two can't be matched by when a vote was cast.

When you vote, you get a **verification code** like `K7QX-2MWP-9TZC`. Only
its hash is stored. With the results, Demos publishes every hash and one hash
of the whole set of ballots, so you can check that your vote was counted.
The code doesn't say how you voted, so it can't be used to prove it to
someone else. Changing your vote gives you a new code.

## Results

When a vote ends, the lifecycle engine freezes its results in the main
database (`vote_results`): the counts, how many people could vote, what was
adopted, every verification code hash and the hash of the whole set of
ballots. They never change after that, and anyone can download them from the
results page, as CSV or JSON.

**Breakdown by sub-area.** Each ballot also records the area just below the
question's area where the voter lives (their région, for a national vote).
It is erased from the ballots as soon as the results are frozen. A sub-area
is shown only if at least 10 people voted there; the others are merged into
"Autres territoires", and when that group would have fewer than 10 voters,
the smallest sub-areas shown join it, so no small group's votes can be found
by subtraction.

## What this protects against

- Someone who reads the main database, or a copy of it, learns who voted but
  never how.
- Someone who reads the ballot box learns how many people chose what, but not
  who they are.

## Limits

- While a vote is open, someone with both databases could guess the vote of
  someone who is the only voter from their sub-area. That information is
  erased when the results are frozen.

- Someone with both databases **and** `BALLOT_KEY` can find a person's vote,
  by computing their pseudonym. In production, the key must live only in the
  server's secret settings, and the ballot database must have its own user,
  which the main database's user can't read. Backups must be kept apart too.
- Someone with both databases might try to match rows by the order they were
  stored in. Moving the ballot box to its own server and periodically
  rewriting its table would reduce that; cryptographic voting removes it.
- `BALLOT_KEY` must never change while a vote is open: people's earlier
  ballots could no longer be found. Demos then refuses their new ballot
  rather than count them twice.
- The ballot box runs inside the same app for now, behind a narrow interface
  (`src/ballot-box/`), so it can move to a service of its own later.
- Votes reveal political opinions, which the GDPR treats as sensitive data.
  This design needs a privacy review, following the CNIL's guidance, before
  launch.

## Delegation (after the pilot)

No one can delegate yet, but the data model is ready, so the ballot box
won't need to change when it comes.

- **Rules in the database.** The `delegations` table refuses delegating to
  yourself, a second delegation at a time, a delegate carrying more than 10
  votes besides their own, and passing votes on (a delegate can't delegate,
  and someone who delegated can't carry votes). A trigger checks these,
  whatever code writes the rows.
- **How delegated votes are cast.** When a delegate votes, the ballot box
  also casts a ballot under the pseudonym of each person who delegated to
  them and can vote on that question, marked `cast_by = 'delegate'`. When the
  delegate changes their vote, those ballots change too.
- **Your own vote wins.** A ballot you cast yourself is never replaced by
  your delegate's. Voting yourself replaces your delegate's ballot.
- **Taking your vote back** ends the delegation and withdraws the ballots
  your delegate cast for you on votes still open.

### Who sees what

| Who                         | Sees                                                                              |
| --------------------------- | --------------------------------------------------------------------------------- |
| You                         | Your own ballot, and whether you or your delegate cast it                         |
| People who delegated to you | How you voted on each question where you voted for them, through their own ballot |
| Everyone else               | Nothing about anyone's choice, only how many people voted                         |

So a delegate's vote is not secret from the people whose votes they carry.
A delegate who wants their vote to stay secret gives those votes back first.
