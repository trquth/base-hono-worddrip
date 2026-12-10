// Prints a new random ADMIN_API_KEY: 32 random bytes as base64url (43 characters, no `+`, `/` or `=`, so it is safe in
// a shell, a `.env` file and an HTTP header). Nothing is written or stored; paste it where it is needed.
import { randomBytes } from 'node:crypto'

console.log(randomBytes(32).toString('base64url'))
