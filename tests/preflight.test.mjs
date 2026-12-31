import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, execSync, spawnSync } from 'node:child_process'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs'
import { hostname, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { addonData } from '../scripts/addon-data.mjs'
import { codeOf, digestOf } from '../scripts/content-pack.mjs'

const script = resolve('scripts/preflight.mjs')
const safe = '1234567+sample@users.noreply.github.com'
const helper = '7654321+helper@users.noreply.github.com'
const web = 'noreply@github.com'
const secret = 'secret.person@mail.example'
const home = 'https://github.com/NickyLi37/ForeverLens-WoW.git'

/** A throwaway repository that sees none of this computer's Git settings. */
function repository(t, email = safe) {
  const root = mkdtempSync(join(tmpdir(), 'lens-preflight-'))
  t.after(() => {
    try {
      rmSync(root, { recursive: true, force: true })
    } catch {
      // Git writes its objects read-only, and Windows may refuse to delete them.
    }
  })
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(?:GIT_.*|EMAIL)$/i.test(key)),
  )
  writeFileSync(join(root, 'settings'), '')
  Object.assign(env, {
    HOME: root, USERPROFILE: root, XDG_CONFIG_HOME: root,
    GIT_CONFIG_GLOBAL: join(root, 'settings'), GIT_CONFIG_NOSYSTEM: '1',
    // Skips a pause of ten seconds.
    FILTER_BRANCH_SQUELCH_WARNING: '1',
  })
  const cwd = join(root, 'source')
  mkdirSync(cwd)
  const git = (...args) =>
    execFileSync('git', args, { cwd, env, stdio: 'pipe', maxBuffer: 32 * 1024 * 1024 }).toString().trim()
  git('init', '-q')
  git('config', 'user.name', 'Sample')
  if (email) git('config', 'user.email', email)
  let count = 0
  const write = (file, text) => {
    mkdirSync(join(cwd, file, '..'), { recursive: true })
    writeFileSync(join(cwd, file), text)
    git('add', file)
  }
  write('README.md', 'Sample\n')
  return {
    git,
    write,
    /** Commits as the given author and committer and returns the short hash. */
    commit: (author = safe, committer = safe) => {
      const who = { GIT_AUTHOR_EMAIL: author, GIT_COMMITTER_EMAIL: committer }
      // A file of its own, so that branches merge without a conflict.
      write('step-' + ++count + '.md', 'Step ' + count + '\n')
      execFileSync('git', ['commit', '-q', '-m', 'Step ' + count], {
        cwd, env: { ...env, ...who }, stdio: 'pipe',
      })
      return git('rev-parse', '--short', 'HEAD')
    },
    shell: (command) => execSync(command, { cwd, env, stdio: 'pipe' }),
    /** Stages the files of this checkout. */
    copy: () => {
      const real = (...args) => execFileSync('git', args, { maxBuffer: 96 * 1024 * 1024 }).toString()
      const objects = resolve(real('rev-parse', '--git-path', 'objects').trim())
      env.GIT_ALTERNATE_OBJECT_DIRECTORIES = objects.replaceAll('\\', '/')
      const input = real('ls-files', '--stage', '-z')
      execFileSync('git', ['update-index', '-z', '--index-info'], { cwd, env, input })
    },
    check: (...args) =>
      spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: 'utf8' }),
    preflight: () => {
      const { status, stdout, stderr } = spawnSync(process.execPath, [script], { cwd, env })
      // The sample tree is not a release, so the script always stops somewhere.
      assert.equal(status, 1)
      const output = stdout.toString() + stderr
      assert.ok(!output.includes('secret') && !output.includes('mail.example'), 'Printed an address')
      return output
    },
  }
}
const address = /noreply address/

test('当前暂存的文件通得过发布检查', (t) => {
  // The source archive has no repository to ask.
  if (!existsSync('.git')) return t.skip('No Git checkout')
  // The files alone. Who commits here is up to npm run preflight.
  const repo = repository(t)
  repo.copy()
  // The build of a tag is a release.
  const tags = execFileSync('git', ['tag', '--points-at', 'HEAD']).toString()
  const { status, stdout, stderr } = repo.check(...(/^v\d/m.test(tags) ? ['--release'] : []))
  assert.equal(status, 0, stderr)
  assert.match(stdout, /PASS staged source/)
})

test('正式发布不能留下测试版的下载链接、标记和未发布条目，没打标签的测试版可以', async (t) => {
  if (!existsSync('.git')) return t.skip('No Git checkout')
  const repo = repository(t)
  repo.copy()
  // Build the fixture from one snapshot. An edited README can refer to a
  // screenshot that has not joined the staged release yet.
  const { version, addonVersion } = JSON.parse(repo.git('show', ':package.json'))
  const ready = (file) =>
    repo.git('show', ':' + file)
      .replace(/releases\/(\w+)\/v\d+\.\d+\.\d+/g, 'releases/$1/v' + version)
      .replace(/ForeverLens-(\w+)-\d+\.\d+\.\d+/g, (_, kind) =>
        'ForeverLens-' + kind + '-' + (kind === 'Addon' ? addonVersion : version))
      .replace(/play-?test|测试版|unreleased|未发布/gi, 'release')
  const files = ['README.md', 'README.zh-CN.md', 'CHANGELOG.md']
  for (const file of files) repo.write(file, ready(file))
  // The guide data of a release have their own number. It belongs to these tables, to the addon data
  // made from them and to the code of this version.
  const text = (name) => repo.git('show', ':' + name)
  const lua = await addonData()
  const right = { digest: digestOf((name) => lua.get(name) ?? text(name)), code: codeOf(Object.fromEntries(lua)) }
  const number = (now) => repo.write('src/content.json', JSON.stringify({ ...JSON.parse(text('src/content.json')), ...now }))
  for (const wrong of [{ digest: '0'.repeat(64) }, { code: '0'.repeat(64) }]) {
    number({ ...right, ...wrong })
    assert.match(repo.check('--release').stderr, /Run npm run content/)
  }
  number(right)
  repo.git('commit', '-q', '-m', 'Release')
  repo.git('tag', 'v' + version)
  const clean = repo.check()
  assert.equal(clean.status, 0, clean.stderr)

  const link = 'https://github.com/NickyLi37/ForeverLens-WoW/releases/download/v0.9.0'
  repo.write(files[0], ready(files[0]) + '\n[Installer](' + link + '/ForeverLens-Setup-0.9.0-x64.exe)\n')
  repo.write(files[1], ready(files[1]) + '\n**' + version + ' 测试版**\n')
  repo.write(files[2], ready(files[2]).replace(/^## .*/m, '$& · Playtest') + '\n## 未发布\n')
  const left = [
    'README.md: releases/download/v0.9.0',
    'README.md: ForeverLens-Setup-0.9.0',
    'README.zh-CN.md: 测试版',
    'CHANGELOG.md: ' + version,
    'CHANGELOG.md: ## 未发布',
  ]
  const { status, stderr } = repo.check()
  assert.equal(status, 1)
  for (const line of left) assert.ok(stderr.includes('\n  ' + line), stderr)
  repo.git('tag', '-d', 'v' + version)
  assert.equal(repo.check().status, 0)
  // Before there is a tag.
  assert.ok(repo.check('--release').stderr.includes('\n  ' + left[0]))
})

test('发布检查拒绝用私人邮箱提交，给出改正命令，不显示邮箱', (t) => {
  const mine = repository(t, secret)
  const output = mine.preflight()
  assert.match(output, address)
  assert.match(output, /git config user\.email "ID\+NAME@users\.noreply\.github\.com"/)
  mine.git('config', 'user.email', safe)
  assert.doesNotMatch(mine.preflight(), address)
  // Author and committer can be set apart from user.email.
  mine.git('config', 'committer.email', secret)
  assert.match(mine.preflight(), address)

  // Without a setting Git guesses one from the account and the computer's name.
  const none = repository(t, '')
  const guess = none.preflight()
  assert.match(guess, address)
  assert.ok(!guess.includes('@' + hostname()) && !guess.includes('auto-detect'))

  // Git refuses an identity without a name too. The address is fine then.
  const nameless = repository(t)
  nameless.git('config', 'user.name', '')
  const advice = nameless.preflight()
  assert.doesNotMatch(advice, address)
  assert.match(advice, /git config user\.name "NAME"/)
  nameless.git('config', 'user.email', secret)
  assert.match(nameless.preflight(), address)
})

/** Runs the command that preflight printed. */
function repair(repo, output) {
  // Windows ends the lines of an error with CR LF.
  const command = output.split(/\r?\n/).find((line) => line.startsWith('  git filter-branch '))
  assert.ok(command, output)
  repo.shell(command.trim())
  assert.doesNotMatch(repo.preflight(), address)
  return command
}

test('发布检查点出尚未发布的私人邮箱提交，给出的命令能改正，已发布的不再追究', (t) => {
  const repo = repository(t)
  repo.git('remote', 'add', 'origin', home)
  repo.commit(secret, secret)
  repo.git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  const good = repo.commit()
  // Merged or edited on GitHub's website.
  const merged = repo.commit(safe, web)
  assert.doesNotMatch(repo.preflight(), address)

  const author = repo.commit(secret, safe)
  repo.commit()
  const committer = repo.commit(safe, secret)
  const output = repo.preflight()
  assert.ok(output.includes('noreply address: ' + committer + ', ' + author + '.'), output)
  assert.ok(!output.includes(good) && !output.includes(merged))
  assert.ok(repair(repo, output).endsWith(' refs/remotes/origin/main..HEAD'))
  assert.equal(repo.git('rev-list', '--count', 'HEAD'), '6')
  // What came before the first of them keeps its hash.
  assert.equal(repo.git('rev-parse', '--short', 'HEAD~3'), merged)

  // Nothing is published here, so the very first commit can still change.
  const fresh = repository(t)
  fresh.commit(secret, secret)
  assert.ok(repair(fresh, fresh.preflight()).endsWith(' HEAD'))
})

test('发布检查也读提交说明，点出带本机目录的提交，不显示目录', (t) => {
  const repo = repository(t)
  const folder = ['', 'Users', 'secret', 'Source'].join('/')
  const say = (message) => {
    repo.commit()
    repo.git('commit', '-q', '--amend', '-m', message)
    return repo.git('rev-parse', '--short', 'HEAD')
  }
  const old = say("Merge branch 'main' of " + folder)
  repo.git('remote', 'add', 'origin', home)
  repo.git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  const good = say("Merge branch 'main' of ../Source\n\nRead logs from every time zone")
  assert.doesNotMatch(repo.preflight(), /private data/)

  const subject = say("Merge branch 'main' of " + folder + ' into release')
  const body = say('Read logs from every time zone\n\nTried with ' + folder + '/Logs')
  const output = repo.preflight()
  assert.ok(
    output.includes('message: ' + body + ' (personal path), ' + subject + ' (personal path).'),
    output,
  )
  assert.ok(!output.includes(old) && !output.includes(good))
})

test('只有公开仓库的 main 算已发布，旧私有仓库里的提交照样检查', (t) => {
  const repo = repository(t)
  repo.git('remote', 'add', 'origin', 'https://github.com/NickyLi37/ForeverLens-WoW-old.git')
  const old = [repo.commit(secret, secret), repo.commit(), repo.commit(secret, secret)]
  repo.git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  assert.ok(repo.preflight().includes('noreply address: ' + old[2] + ', ' + old[0] + '.'))

  // The published history starts afresh, as the real one does.
  repo.git('checkout', '-q', '--orphan', 'release')
  repo.commit()
  repo.git('remote', 'add', 'public', home)
  repo.git('update-ref', 'refs/remotes/public/main', 'HEAD')
  repo.commit()
  assert.doesNotMatch(repo.preflight(), address)
  repo.git('merge', '-q', '-s', 'ours', '--allow-unrelated-histories', '-m', 'Merge', 'origin/main')
  assert.ok(repo.preflight().includes('noreply address: ' + old[2] + ', ' + old[0] + '.'))

  // Ways to write the address of the public repository, and some that only look like it.
  repo.git('update-ref', 'refs/remotes/public/main', 'HEAD')
  for (const url of [
    'https://sample@github.com/nickyli37/foreverlens-wow/',
    'git@github.com:NickyLi37/ForeverLens-WoW.git',
    'ssh://git@github.com/NickyLi37/ForeverLens-WoW',
  ]) {
    repo.git('remote', 'set-url', 'public', url)
    assert.doesNotMatch(repo.preflight(), address, url)
  }
  for (const url of [
    'https://github.com/NickyLi37/ForeverLens-WoW-old.git',
    'https://github.com/sample/ForeverLens-WoW.git',
    'https://git.example/github.com/NickyLi37/ForeverLens-WoW.git',
  ]) {
    repo.git('remote', 'set-url', 'public', url)
    assert.match(repo.preflight(), address, url)
  }
  // A remote that is pushed elsewhere says nothing about the public repository.
  repo.git('remote', 'set-url', 'public', home)
  repo.git('remote', 'set-url', '--push', 'public', 'https://github.com/NickyLi37/ForeverLens-WoW-old.git')
  assert.match(repo.preflight(), address)
})

test('给出的命令只改邮箱：已发布的提交、别人的署名和手工合并的内容都不动', (t) => {
  const repo = repository(t)
  repo.git('remote', 'add', 'public', home)
  repo.commit()
  // My fix was cut before the last two published commits and merged after them.
  repo.git('branch', 'fix')
  repo.commit(helper, web)
  repo.commit()
  repo.git('update-ref', 'refs/remotes/public/main', 'HEAD')
  repo.git('checkout', '-q', 'fix')
  const mine = repo.commit(secret, secret)
  // Picked from a contributor while my own address was still set.
  const picked = repo.commit(helper, secret)
  repo.git('checkout', '-q', '-')
  repo.commit(helper)
  repo.git('merge', '-q', '--no-commit', '--no-ff', 'fix')
  repo.write('settled.md', 'Added while merging\n')
  repo.git('commit', '-q', '-m', 'Merge')
  repo.commit(helper, helper)

  const log = () => repo.git('log', '--topo-order', '--format=%s, %ae, %ce, %aI, %cI, %T')
  const before = log().replaceAll(secret, safe)
  const output = repo.preflight()
  assert.ok(output.includes('noreply address: ' + picked + ', ' + mine + '.'), output)
  repair(repo, output)
  assert.equal(log(), before)
  assert.equal(repo.git('rev-list', '--count', 'HEAD..public/main'), '0')
})

test('发布检查拦下 Warcraft Logs 的角色、用户、公会和战报链接，团本页面放行', (t) => {
  const repo = repository(t)
  const site = 'https://forever.warcraftlogs' + '.com/'
  for (const page of [
    'character/id/1?zone=3002', 'character/eu/realm/name', 'user/reports-list/1', 'guild/id/1',
    'guild/calendar/1/', 'reports/' + 'a1b2c3d4e5f6',
  ]) {
    repo.write('docs/CATALOG.md', 'See [the raid](' + site + page + ').\n')
    assert.match(repo.preflight(), /Check (?:player or guild page|report link) in docs\/CATALOG\.md/, page)
  }
  repo.write('docs/CATALOG.md', 'See [the raid](' + site + 'zone/rankings/3002).\n')
  assert.doesNotMatch(repo.preflight(), /Check /)
})
