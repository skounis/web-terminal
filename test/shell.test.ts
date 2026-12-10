import { describe, expect, it, vi } from "vitest";
import { createShell, tokenize, usage, type Command } from "../src/shell.js";

const LISTS = ["active", "gainers"];
const watchlist = ["NVDA", "SPY"];
const commands: Command[] = [
  { name: "help", aliases: ["?"], gated: false, help: "show help", run: vi.fn() },
  {
    name: "score",
    args: [{ name: "TICKER", key: "ticker", required: true, upper: true, suggest: () => watchlist }],
    flags: { sample: "offline data" },
    help: "run the agent",
    run: vi.fn(),
  },
  { name: "tickers", aliases: ["list"], args: [{ name: "LIST", choices: () => LISTS }], help: "lists", run: vi.fn() },
  { name: "ask", args: [{ name: "QUESTION", required: true, rest: true }], flags: { sample: "offline" }, help: "free text", run: vi.fn(), hidden: true },
];
const shell = createShell(commands);

describe("tokenize", () => {
  it("splits name, words and flags", () => {
    expect(tokenize("  SCORE nvda --sample ")).toEqual({ name: "score", words: ["nvda"], flags: { sample: true } });
  });
});

describe("parse", () => {
  it("builds named args and fills every known flag", () => {
    const { cmd, ctx } = shell.parse("score nvda");
    expect(cmd?.name).toBe("score");
    expect(ctx).toEqual({ args: { ticker: "NVDA" }, flags: { sample: false } });
    expect(shell.parse("score nvda --sample").ctx?.flags.sample).toBe(true);
  });
  it("resolves aliases", () => {
    expect(shell.parse("?").cmd?.name).toBe("help");
    expect(shell.parse("list gainers").ctx?.args.list).toBe("gainers");
  });
  it("reports usage, unknown commands, flags and choices", () => {
    expect(shell.parse("score").error).toBe("usage: score <TICKER> [--sample]");
    expect(shell.parse("dance").error).toMatch(/Unknown command: dance/);
    expect(shell.parse("score nvda --fast").error).toMatch(/Unknown option --fast/);
    expect(shell.parse("tickers losers").error).toMatch(/Try: active \| gainers/);
  });
});

describe("rest-of-line argument", () => {
  it("takes the free text, keeps case and unknown --words, still reads known flags", () => {
    expect(shell.parse("ask Is NVDA --really expensive? --sample").ctx).toEqual({
      args: { question: "Is NVDA --really expensive?" },
      flags: { sample: true },
    });
    expect(shell.parse("ask").error).toBe("usage: ask <QUESTION...> [--sample]");
  });
});

describe("help and completion come from the same table", () => {
  it("lists usage and flags", () => {
    expect(shell.helpRows()).toEqual([
      ["help", "show help"],
      ["score <TICKER> [--sample]", "run the agent"],
      ["  --sample", "offline data"],
      ["tickers [LIST]", "lists"],
    ]);
    expect(usage(commands[2])).toBe("tickers [LIST]");
  });
  it("completes command names, argument suggestions and flags", () => {
    expect(shell.complete("sc")).toBe("score ");
    expect(shell.complete("score nv")).toBe("score NVDA ");
    expect(shell.complete("score NVDA --s")).toBe("score NVDA --sample ");
    expect(shell.complete("tickers ga")).toBe("tickers gainers ");
    expect(shell.complete("nothing")).toBeNull();
  });
  it("rejects a name used twice", () => {
    expect(() => createShell([...commands, { name: "list", help: "", run: vi.fn() }])).toThrow(/used twice/);
  });
});
