# Lab 07 · Crowd poll — the tool is ALL OF US

> Goal: scatter-gather as a tool. One tool call broadcasts a question to the
> room, collects every answer for ~10 seconds, and the LLM summarizes.

Join the room — **pre-type your answer**, press Enter when the instructor says
go:

```sh
nats reply --queue '' 'room.poll' '<your answer>'
```

> ⚠️ **The `--queue ''` is required.** Remember [Lab 05](05-queue-groups.md):
> `nats reply` joins a queue group *by default*, and queue groups
> load-balance — only **one** of the room would answer each poll.
> Queue group ON = fleet. Queue group OFF = crowd. Same mechanism, one flag.

The instructor polls the room a few times. Between polls: Ctrl-C, change your
answer text, run the command again — you have ~10 seconds once a poll fires.

Answer examples (short answers summarize best):

- `Berlin + coffee`
- `Tokyo — hello from tomorrow`
- `a basement in Ohio`
- `tabs, obviously` / `spaces, fight me`
- `coffee. always coffee.`

**Expected:** the pollster's console (on screen) shows answers streaming in
live during the window, then the agent reports the count, the trends, and the
funniest outlier.

*Self-study?* Run the pollster yourself
(`cd projects/crowd-poll/typescript && npm install && npm start`), open 2–3
terminals as "the room" with different answers, and prompt it:
`Ask the room: coffee or tea? Declare a winner with appropriate drama.`
Walkthrough: [`projects/crowd-poll`](../projects/crowd-poll).

**Next:** [Lab 08 · Memory](08-memory.md)
