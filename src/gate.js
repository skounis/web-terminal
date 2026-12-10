// Optional plugin: after a few free commands, ask for an email before going on.
// The email is kept ONLY in this browser (localStorage); nothing is sent anywhere.
// A command opts out with `gated: false` in its table entry (help, clear, ...).
//
//   createTerminal({ ..., plugins: [emailGate({ free: 3, prefix: "myapp" })] })

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

export function emailGate({ free = 3, prefix = "terminal" } = {}) {
  const EMAIL = `${prefix}.email`;
  const COUNT = `${prefix}.commands`;
  const used = () => Number(store.get(COUNT) || 0);

  function askEmail(term, pending) {
    term.print("");
    term.print(`You've tried ${free} commands. To keep going, please enter your email.`, "ok");
    term.print("  It stays in this browser for now. Type cancel to stop.", "dim");
    const options = { prompt: "email:", type: "email", placeholder: "you@example.com", blockedMessage: "Please enter your email first, or type cancel." };
    term.ask(options, function answer(email) {
      if (!email || email.toLowerCase() === "cancel") {
        term.endAsk();
        return term.print("No problem. help, about and clear still work.", "dim");
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return term.print("That doesn't look like an email. Try again, or type cancel.", "err");
      }
      store.set(EMAIL, email);
      term.endAsk();
      term.print(`Thanks! You're in as ${email}.`, "ok");
      term.print("");
      term.run(pending);
    });
  }

  return {
    beforeRun(cmd, text, term) {
      if (cmd.gated === false || store.get(EMAIL)) return true;
      if (used() >= free) { askEmail(term, text); return false; }
      store.set(COUNT, String(used() + 1));
      return true;
    },
    commands: [
      { name: "whoami", gated: false, help: "show the email you entered (kept in this browser only)",
        run: (_, term) => {
          const email = store.get(EMAIL);
          term.print(email ? `Signed in as ${email} (saved in this browser only).` : `Not signed in. ${Math.max(0, free - used())} free commands left.`, "dim");
        } },
      { name: "forget", gated: false, help: "forget your email in this browser",
        run: (_, term) => {
          store.del(EMAIL); store.del(COUNT);
          term.print("Forgot your email and command count in this browser.", "dim");
        } },
    ],
  };
}
