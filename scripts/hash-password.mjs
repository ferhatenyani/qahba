// Usage: node scripts/hash-password.mjs "mon mot de passe"
// Prints a value for AUTH_PASSWORD_HASH and a random JWT_SECRET.
import { scryptSync, randomBytes } from "node:crypto";

const plain = process.argv[2];
if (!plain) {
  console.error('Usage: node scripts/hash-password.mjs "mot de passe"');
  process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(plain, salt, 32);
console.log(`AUTH_PASSWORD_HASH=scrypt:${salt.toString("hex")}:${hash.toString("hex")}`);
console.log(`JWT_SECRET=${randomBytes(32).toString("hex")}`);
