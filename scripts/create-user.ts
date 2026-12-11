// Creates or resets the login for this private app. There is no public sign-up page
// on purpose — this is how mum's (or your) account gets created/updated.
//
// Usage:
//   npm run create-user -- --email=mum@example.com --name="Mum" --password="a-strong-password"

import { createInterface } from "readline/promises";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";

function parseArgs() {
  const args: Record<string, string> = {};
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--([^=]+)=(.*)$/);
    if (match) args[match[1]] = match[2];
  }
  return args;
}

async function prompt(question: string, hidden = false): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  if (!hidden) {
    const answer = await rl.question(question);
    rl.close();
    return answer;
  }
  // Minimal hidden input for the password prompt.
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    stdin.resume();
    stdin.setRawMode?.(true);
    let input = "";
    const onData = (char: Buffer) => {
      const c = char.toString("utf8");
      if (c === "\n" || c === "\r" || c === "\u0004") {
        stdin.setRawMode?.(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        rl.close();
        resolve(input);
      } else if (c === "\u0003") {
        process.exit(1);
      } else if (c === "\u007f") {
        input = input.slice(0, -1);
      } else {
        input += c;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const args = parseArgs();
  const email = args.email ?? (await prompt("Email: "));
  const name = args.name ?? (await prompt("Name: "));
  const password = args.password ?? (await prompt("Password: ", true));

  if (!email || !password || password.length < 8) {
    console.error("Email and a password of at least 8 characters are required.");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name: name || email, passwordHash },
    update: { name: name || undefined, passwordHash },
  });

  console.log(`Saved login for ${user.email} (${user.name}).`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
