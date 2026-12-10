// A reusable web terminal: the look, the input line, history, Tab completion,
// output helpers and built-in commands. It knows nothing about any one app.
//
// An app gives it a title, a prompt, a command table (see shell.js) and,
// optionally, plugins. Everything app-specific lives in the app's own file.
//
//   import { createTerminal } from "/terminal/terminal.js";
//   const term = createTerminal({
//     root: document.body,
//     title: "my app",
//     prompt: "me $",
//     commands: [{ name: "hello", help: "say hello", run: (ctx, t) => t.print("hi") }],
//   });
//   term.start(async (t) => t.print("Welcome. Type help."));
//
// A command's run(ctx, term) gets the parsed { args, flags } and this terminal.
// While it runs (async included) the terminal is busy and refuses new commands.
//
// `app: { name, version }` is shown by the built-in `version` command and in
// the header. If the version is only known later (e.g. from a server), call
// term.setApp({ version }).
//
// A plugin is { commands?, beforeRun?(cmd, text, term) }. beforeRun returns
// false to stop a command (the email gate in gate.js does this).

import { createShell } from "./shell.js";

/** This library's version. Kept equal to package.json (checked by a test). */
export const VERSION = "0.4.0";

export function createTerminal({ root, title = "", prompt = "$", app = {}, commands = [], plugins = [], help = {} }) {
  root.insertAdjacentHTML(
    "beforeend",
    `<header class="term-header">
       <span class="dot" style="background:#ff5f56"></span>
       <span class="dot" style="background:#ffbd2e"></span>
       <span class="dot" style="background:#27c93f"></span>
       <span class="title"></span>
       <span class="versions"></span>
     </header>
     <main class="term-screen" aria-live="polite">
       <div class="term-out"></div>
       <div class="inputline">
         <span class="prompt"></span>
         <input class="term-input" autocomplete="off" spellcheck="false" autofocus aria-label="command">
       </div>
     </main>`,
  );
  const screen = root.querySelector(".term-screen");
  const out = root.querySelector(".term-out");
  const input = root.querySelector(".term-input");
  const promptEl = root.querySelector(".inputline .prompt");
  root.querySelector(".term-header .title").textContent = title;
  promptEl.textContent = prompt;
  const versionsEl = root.querySelector(".term-header .versions");

  /** "thesis v0.0.4 · web-terminal v0.2.0" (the app part only when known). */
  function versions() {
    const appPart = app.name ? `${app.name}${app.version ? ` v${String(app.version).replace(/^v/, "")}` : ""}` : "";
    return [appPart, `web-terminal v${VERSION}`].filter(Boolean).join(" · ");
  }
  function setApp(next) {
    app = { ...app, ...next };
    versionsEl.textContent = versions();
  }
  setApp({});

  let busy = false;
  let capture = null; // when set, Enter goes to this handler instead of run()
  const past = [];
  let pastIndex = 0;

  // ---------- output ----------
  function scroll() { screen.scrollTop = screen.scrollHeight; }

  function print(text = "", cls = "") {
    const div = document.createElement("div");
    div.className = "line " + cls;
    div.textContent = text;
    out.appendChild(div);
    scroll();
    return div;
  }

  function printNode(node) { out.appendChild(node); scroll(); return node; }

  function span(text, cls) {
    const el = document.createElement("span");
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  function echo(text, promptText = prompt) {
    const div = document.createElement("div");
    div.className = "line";
    div.appendChild(span(promptText, "prompt"));
    div.append(" " + text);
    printNode(div);
  }

  /** Clickable text that runs a command as if typed. */
  function link(text, command = text, tooltip = `run: ${command}`) {
    const a = span(text, "cmdlink");
    a.title = tooltip;
    a.onclick = () => run(command);
    return a;
  }

  /** A row of clickable commands, e.g. a "Try" line. */
  function links(label, list, cls = "dim") {
    const line = print(label, cls);
    list.forEach((c, i) => { line.appendChild(link(c)); if (i < list.length - 1) line.append("   "); });
    return line;
  }

  /** Append a spinner to a line; returns a function that removes it. */
  function spinner(line) {
    const s = span("", "spinner");
    line.appendChild(s);
    return () => s.remove();
  }

  /** A framed panel for rendered HTML (a report, a blog post). The HTML must be trusted. */
  function panel(html, label = "") {
    const box = document.createElement("section");
    box.className = "panel";
    if (label) box.appendChild(span(label, "label"));
    const body = document.createElement("div");
    body.innerHTML = html;
    box.appendChild(body);
    printNode(box);
    return body;
  }

  function clear() { out.innerHTML = ""; }

  // ---------- commands ----------
  const builtins = [
    { name: "help", aliases: ["?"], gated: false, help: "show the commands", run: () => showHelp() },
    { name: "clear", gated: false, help: "clear the screen", run: () => clear() },
    { name: "version", gated: false, help: "show the app and terminal versions", run: () => print(versions(), "dim") },
  ];
  const appNames = new Set(commands.flatMap((c) => [c.name, ...(c.aliases ?? [])]));
  const all = [
    ...builtins.filter((b) => !appNames.has(b.name)), // an app may replace a built-in
    ...commands,
    ...plugins.flatMap((p) => p.commands ?? []),
  ];
  const shell = createShell(all);

  async function showHelp() {
    print("Commands", "ok");
    const rows = shell.helpRows();
    const width = Math.max(...rows.map(([c]) => c.length)) + 2;
    for (const [c, d] of rows) print(`  ${c.padEnd(width)} ${d}`);
    if (help.after) { print(""); await help.after(api); }
  }

  async function run(line) {
    const text = line.trim();
    if (!text) return;
    if (busy) return print("Still running, please wait for it to finish.", "dim");
    if (capture) return print(capture.blockedMessage ?? "Please answer the question first.", "dim");
    echo(text);
    past.push(text);
    pastIndex = past.length;
    const { cmd, ctx, error } = shell.parse(text);
    if (error) return print(error, "err");
    for (const p of plugins) if (p.beforeRun && p.beforeRun(cmd, text, api) === false) return;
    busy = true;
    try {
      await cmd.run(ctx, api);
    } catch (err) {
      print(`${cmd.name} failed: ${err.message}`, "err");
    } finally {
      busy = false;
    }
  }

  /**
   * Ask for one line of free text (e.g. an email). The next Enter goes to
   * onAnswer instead of the command runner, then the prompt is restored.
   */
  function ask({ prompt: askPrompt, type = "text", placeholder = "", blockedMessage }, onAnswer) {
    capture = { onAnswer, askPrompt, blockedMessage };
    promptEl.textContent = askPrompt;
    input.type = type;
    input.setAttribute("aria-label", askPrompt);
    input.placeholder = placeholder;
  }

  /**
   * Ask the user a question and wait for the reply: the general way for any
   * command to get an answer back. Resolves with the reply, or null when the
   * user types nothing or "cancel".
   *
   *   const ticker = await term.prompt("Which stock do you mean?");
   */
  function promptUser(question, { placeholder = "your reply, or cancel", label = "reply:" } = {}) {
    if (question) print(`  ${question}`);
    return new Promise((resolve) => {
      ask({ prompt: label, placeholder, blockedMessage: "Reply to the question first, or type cancel." }, (reply) => {
        endAsk();
        resolve(!reply || reply.toLowerCase() === "cancel" ? null : reply);
      });
    });
  }

  function endAsk() {
    capture = null;
    promptEl.textContent = prompt;
    input.type = "text";
    input.setAttribute("aria-label", "command");
    input.placeholder = "";
  }

  // ---------- keyboard ----------
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const v = input.value;
      input.value = "";
      if (capture) {
        const { onAnswer, askPrompt } = capture;
        echo(v.trim(), askPrompt);
        onAnswer(v.trim());
      } else run(v);
    } else if (e.key === "ArrowUp" && past.length && !capture) {
      pastIndex = Math.max(0, pastIndex - 1);
      input.value = past[pastIndex];
      e.preventDefault();
    } else if (e.key === "ArrowDown" && !capture) {
      pastIndex = Math.min(past.length, pastIndex + 1);
      input.value = past[pastIndex] ?? "";
      e.preventDefault();
    } else if (e.key === "Tab") {
      e.preventDefault();
      const completed = capture ? null : shell.complete(input.value);
      if (completed) input.value = completed;
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      clear();
    }
  });
  root.addEventListener("click", (e) => {
    if (!window.getSelection().toString() && !e.target.closest("a, .cmdlink")) input.focus();
  });

  /** Run the app's welcome, e.g. a banner and a row of commands to try. */
  async function start(welcome) {
    if (welcome) await welcome(api);
  }

  const api = { print, printNode, span, echo, link, links, spinner, panel, clear, run, ask, prompt: promptUser, endAsk, start, setApp, versions, shell };
  return api;
}
