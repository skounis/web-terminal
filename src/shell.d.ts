// Types for shell.js, so the TypeScript tests can import it.
export interface ArgSpec {
  name: string;
  key?: string;
  required?: boolean;
  upper?: boolean;
  /** Last argument only: takes the rest of the line as free text. */
  rest?: boolean;
  choices?: () => string[];
  suggest?: () => string[];
}
export interface Ctx { args: Record<string, string>; flags: Record<string, boolean> }
export interface Command {
  name: string;
  aliases?: string[];
  args?: ArgSpec[];
  flags?: Record<string, string>;
  help: string;
  gated?: boolean;
  hidden?: boolean;
  run: (ctx: Ctx) => unknown;
}
export function tokenize(line: string, keepFlag?: (flag: string) => boolean): { name: string; words: string[]; flags: Record<string, boolean> };
export function usage(cmd: Command): string;
export function createShell(commands: Command[]): {
  parse(line: string): { cmd?: Command; ctx?: Ctx; error?: string };
  helpRows(): [string, string][];
  complete(text: string): string | null;
  commands: Command[];
};
