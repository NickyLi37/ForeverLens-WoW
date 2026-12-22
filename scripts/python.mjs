// npm scripts start Python through here, so one setting picks the interpreter
// on every system: PYTHON when it is set, otherwise the python on the path.
import { spawnSync } from 'node:child_process'
const python = process.env.PYTHON || 'python'
const done = spawnSync(python, process.argv.slice(2), { stdio: 'inherit' })
if (done.error) {
  console.error(
    'Could not start ' + python + '. Set PYTHON to a Python 3 that has lupa, such as .venv/bin/python.',
  )
  process.exit(1)
}
process.exit(done.status ?? 1)
