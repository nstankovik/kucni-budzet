// Pre svih E2E testova: čista lokalna baza i test korisnici.
import { execSync } from 'node:child_process'
import { rmSync } from 'node:fs'

export default function globalSetup() {
  execSync('bash dev/setup.sh', { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' })
  rmSync(new URL('./.auth/', import.meta.url).pathname, { recursive: true, force: true })
}
