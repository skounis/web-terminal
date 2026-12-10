// The command layer of the web terminal: the Command pattern with a registry.
//
// Each command is a plain object that DESCRIBES itself (name, aliases, arguments,
// flags, help text, and any extra fields a plugin reads, such as `gated`) and
// carries a `run` function. The shell never needs an if/else per command: parsing, lookup,
// validation, help and Tab completion are all generated from the same table.
// Same idea as an LLM tool definition: a schema the caller reads, kept apart
// from the code that does the work.
//
// No DOM in this file, so the tests can import it (test/shell.test.ts).
// The DOM side is terminal.js.

/**
 * Split a typed line into a command name, positional words and --flags.
 * "score nvda --sample" -> { name: "score", words: ["nvda"], flags: { sample: true } }
 */
export function tokenize(line) {
  const [name = "", ...rest] = line.trim().split(/\s+/).filter(Boolean);
  const words = [];
  const flags = {};
  for (const token of rest) {
    if (token.startsWith("--") && token.length > 2) flags[token.slice(2).toLowerCase()] = true;
    else words.push(token);
  }
  return { name: name.toLowerCase(), words, flags };
}

/** "score <TICKER> [--sample]": the usage line, built from the spec. */
export function usage(cmd) {
  const args = (cmd.args ?? []).map((a) => (a.required ? `<${a.name}>` : `[${a.name}]`));
  const flags = Object.keys(cmd.flags ?? {}).map((f) => `[--${f}]`);
  return [cmd.name, ...args, ...flags].join(" ");
}

export function createShell(commands) {
  const byName = new Map();
  for (const cmd of commands) {
    for (const n of [cmd.name, ...(cmd.aliases ?? [])]) {
      if (byName.has(n)) throw new Error(`Command name "${n}" is used twice`);
      byName.set(n, cmd);
    }
  }

  /**
   * Turn a line into a ready-to-run call, or an error message for the user.
   * Returns { cmd, ctx } or { error }.
   */
  function parse(line) {
    const { name, words, flags } = tokenize(line);
    const cmd = byName.get(name);
    if (!cmd) return { error: `Unknown command: ${name}. Type help.` };

    const known = cmd.flags ?? {};
    const unknownFlag = Object.keys(flags).find((f) => !(f in known));
    if (unknownFlag) return { cmd, error: `Unknown option --${unknownFlag}. Usage: ${usage(cmd)}` };

    const args = {};
    for (const [i, spec] of (cmd.args ?? []).entries()) {
      let value = words[i];
      if (value == null) {
        if (spec.required) return { cmd, error: `usage: ${usage(cmd)}` };
        continue;
      }
      if (spec.upper) value = value.toUpperCase();
      const choices = spec.choices?.();
      if (choices && !choices.includes(value.toLowerCase())) {
        return { cmd, error: `Unknown ${spec.name.toLowerCase()} "${value}". Try: ${choices.join(" | ")}` };
      }
      args[spec.key ?? spec.name.toLowerCase()] = value;
    }
    for (const f of Object.keys(known)) flags[f] = Boolean(flags[f]);
    return { cmd, ctx: { args, flags } };
  }

  /** Help rows: one per command, then one per flag, from the same table. */
  function helpRows() {
    const rows = [];
    for (const cmd of commands) {
      if (cmd.hidden) continue;
      rows.push([usage(cmd), cmd.help]);
      for (const [f, text] of Object.entries(cmd.flags ?? {})) rows.push([`  --${f}`, text]);
    }
    return rows;
  }

  /**
   * Tab completion for what is typed so far. The first word completes to a
   * command name; later words to that argument's suggestions, plus the flags.
   */
  function complete(text) {
    const parts = text.split(" ");
    const last = parts.pop() ?? "";
    if (!last) return null;
    let candidates;
    if (parts.length === 0) {
      candidates = commands.filter((c) => !c.hidden).map((c) => c.name);
    } else {
      const cmd = byName.get(parts[0].toLowerCase());
      if (!cmd) return null;
      const position = parts.slice(1).filter((p) => p && !p.startsWith("--")).length;
      const spec = (cmd.args ?? [])[position];
      candidates = [
        ...(spec?.suggest?.() ?? spec?.choices?.() ?? []),
        ...Object.keys(cmd.flags ?? {}).map((f) => `--${f}`),
      ];
    }
    const match = candidates.find((w) => w.toLowerCase().startsWith(last.toLowerCase()));
    return match ? [...parts, match].join(" ") + " " : null;
  }

  return { parse, helpRows, complete, commands };
}
