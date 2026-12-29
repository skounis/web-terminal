# web-terminal

A small terminal-style UI for web pages. No dependencies and no build step: plain ES modules and one CSS file.

You declare your commands in a table. The library generates parsing, validation, `help` and Tab completion from that table and dispatches to each command's `run`. That is the Command pattern with a registry, so there is no if/switch per command.

## Use it

```html
<link rel="stylesheet" href="terminal.css">
<body>
<script type="module">
import { createTerminal } from "./terminal.js";

const term = createTerminal({
  root: document.body,
  title: "my app",
  prompt: "me $",
  app: { name: "my-app", version: "1.0.0" },
  commands: [
    { name: "hello", args: [{ name: "NAME" }], flags: { loud: "shout it" }, help: "say hello",
      run: ({ args, flags }, t) => t.print(`Hello, ${args.name ?? "world"}!`, "ok") },
  ],
});
term.start((t) => t.links("Try  ", ["help", "hello Ada --loud"]));
</script>
```

To try it locally, run `npm run example` and open `/example/`.

## A command

| Field | Meaning |
| --- | --- |
| `name`, `aliases` | what the user types |
| `args` | positional arguments, in order: `{ name, key?, required?, upper?, rest?, choices?(), suggest?() }`. `choices` validates and completes; `suggest` only completes. `rest: true` (last argument only) takes the rest of the line as free text, e.g. `ask is NVDA expensive?`; a `--word` the command doesn't declare stays part of that text. |
| `flags` | `{ flagName: "help text" }`. They arrive as `flags.flagName` (true or false), and an unknown `--flag` is an error. |
| `help` | one line for `help` |
| `run(ctx, term)` | `ctx = { args, flags }`. It may be async: the terminal stays busy until it finishes. |
| `hidden`, `gated` | `hidden` leaves it out of help; `gated: false` lets the email gate skip it |

`help`, `clear` and `version` are built in. `version` (and the header) show `app.name` and `app.version` next to the library's own `VERSION`; if the app version arrives later, call `term.setApp({ version })`. An app can replace any of them by declaring a command with the same name.

## The terminal object

`print(text, cls)`, `printNode(node)`, `span(text, cls)`, `link(text, command)`, `links(label, commands)`, `spinner(line)` (it returns `stop`), `panel(html, label)` (for trusted HTML), `echo`, `clear`, `run(line)`, `prompt(question)` (ask the user something and `await` the reply; `null` if they cancel), `ask(options, onAnswer)` and `endAsk()` (the lower-level version), `start(welcome)`, `setApp(app)` and `versions()`.

The classes `ok`, `err` and `dim` colour a line. Override the CSS variables in `:root` to re-theme it.

## Plugins

A plugin is `{ commands?, beforeRun?(cmd, text, term) }`. `beforeRun` returns `false` to stop a command.

`gate.js` is the one included: after a few free commands it asks for an email, which is kept only in the browser's localStorage. It adds `whoami` and `forget`.

```js
import { emailGate } from "./gate.js";
createTerminal({ ..., plugins: [emailGate({ free: 3, prefix: "myapp" })] });
```

## Files

- `src/shell.js`: the command registry (no DOM, tested in `test/`)
- `src/terminal.js`: the screen, input, history, keyboard and output helpers
- `src/gate.js`: the email gate plugin
- `src/terminal.css`: the look

The terminal fills the page, because `terminal.css` styles `body`.

## Licence

Copyright 2026 Stavros Kounis. Licensed under the [Apache License 2.0](LICENSE).
