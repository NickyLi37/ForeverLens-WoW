import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { host, settled, type Area } from './hostFake.ts'

const pull = (id: string, result = 'kill') => ({
  notify: true,
  data: {
    id, result, duration: 60, team: [{}, {}], deaths: [], fights: [{ id }],
    mana: { tracked: true, recorder: 0, rows: [{ member: 0 }] },
  },
})
/** The quick review window as it is after a first fight, with one of the two systems. */
async function afterFight(t: TestContext, platform: 'win32' | 'darwin', pinned: boolean) {
  const app = host(t, { platform, prefs: { pop: 'all', pinned } })
  app.api.brief(pull('first'))
  await settled()
  return app
}

for (const platform of ['win32', 'darwin'] as const) {
  test('战后弹出的小窗没置顶也在游戏上面，不抢焦点，用过就退下：' + platform, async (t) => {
    const { api, panel } = await afterFight(t, platform, false)
    const mac = platform === 'darwin'
    const state = () => {
      const { visible, minimized, focused, top, spaces } = panel()
      return { shown: visible && !minimized, focused, top, spaces }
    }
    const above = { shown: true, focused: false, top: true, spaces: mac }
    const behind = { shown: true, focused: false, top: false, spaces: false }
    assert.deepEqual(state(), above)

    // The first click takes it off the top, or it would lie on the game that is clicked next. The
    // Space of a full-screen game keeps it until the player has left it.
    panel().focus()
    assert.deepEqual(state(), { shown: true, focused: true, top: false, spaces: mac })
    // While the player reads it, the next fight changes nothing about the window.
    api.brief(pull('second'))
    assert.deepEqual(state(), { shown: true, focused: true, top: false, spaces: mac })
    panel().blur()
    assert.deepEqual(state(), behind)

    // It lies behind the game now, in the task bar or in the Dock. Each time the fight brings it up.
    api.brief(pull('third'))
    assert.deepEqual(state(), above)
    panel().minimize()
    assert.deepEqual(state(), { ...behind, shown: false })
    api.brief(pull('fourth'))
    assert.deepEqual(state(), above)

    // Hidden without a click it does not stay on top either.
    panel().hide()
    assert.deepEqual(state(), { ...behind, shown: false })
    api.quick()
    assert.deepEqual(state(), { ...behind, focused: true })
  })

  test('置顶的小窗用过还在最上面，取消置顶马上生效：' + platform, async (t) => {
    const { api, panel, command } = await afterFight(t, platform, true)
    const mac = platform === 'darwin'
    for (const act of [() => panel().focus(), () => panel().blur(), () => panel().minimize()]) {
      act()
      assert.deepEqual([panel().top, panel().spaces], [true, mac])
    }
    api.brief(pull('second'))
    assert.deepEqual([panel().minimized, panel().focused, panel().top], [false, false, true])
    command({ type: 'pin' })
    assert.deepEqual([panel().top, panel().spaces], [false, false])
    // The switch in the settings says the same as the pin on the window.
    api.desktopSettings({ pinned: true })
    assert.deepEqual([panel().top, panel().spaces], [true, mac])
    // On a Mac the window follows into every Space because it is pinned, whatever else is on.
    api.desktopSettings({ pop: 'off' })
    assert.deepEqual([panel().top, panel().spaces], [true, mac])
  })
}

test('战后速览按三选一弹出，记录者是没有蓝条的战士也一样', async (t) => {
  const { api, panel } = host(t)
  let count = 0
  const shown = async (pop: string, result: string, change: object = {}) => {
    api.desktopSettings({ pop })
    if (panel()) panel().hide()
    const { data, notify } = pull('pull ' + count++, result)
    api.brief({ notify, data: { ...data, ...change } })
    await settled()
    return !!panel()?.visible
  }
  const sorts = {
    healer: {},
    // He is in the raid, but the table of mana gains only has the others.
    warrior: { mana: { tracked: true, recorder: 1, rows: [{ member: 0 }] } },
    // Nobody in the group has mana, or the log says nothing about it.
    fighters: { mana: { tracked: true, recorder: 0, rows: [] } },
    untracked: { mana: { tracked: false, recorder: -1, rows: [] } },
  }
  for (const [name, change] of Object.entries(sorts))
    for (const [pop, result, expected] of [
      ['all', 'kill', true], ['all', 'wipe', true], ['wipe', 'kill', false],
      ['wipe', 'wipe', true], ['off', 'kill', false], ['off', 'wipe', false],
    ] as const)
      assert.equal(await shown(pop, result, change), expected, [name, pop, result].join(' '))
  // Trash and a pull without an end never open it.
  for (const result of ['pack', 'partial']) assert.equal(await shown('all', result), false, result)
})

test('小窗的位置和大小都看保存时的那块屏，鼠标在哪块屏不影响', (t) => {
  const wide = { x: 0, y: 0, width: 1920, height: 1040 }
  const laptop = { x: 0, y: 0, width: 1366, height: 728 }
  const right = { x: 1920, y: 0, width: 2560, height: 1400 }
  const smaller = { x: 1920, y: 0, width: 1280, height: 680 }
  const { api, panel, world, profile } = host(t)
  const opens = (saved: string | Area | undefined, displays: Area[]) => {
    const file = path.join(profile, 'brief-position.json')
    if (saved) fs.writeFileSync(file, typeof saved === 'string' ? saved : JSON.stringify(saved))
    world.displays = displays
    api.quick()
    const { x, y, width, height } = panel().options
    panel().destroy()
    fs.rmSync(file, { force: true })
    assert.ok(
      displays.some((r) => x >= r.x && y >= r.y && x + width <= r.x + r.width && y + height <= r.y + r.height),
      'Hangs over the edge',
    )
    return [x, y, width, height]
  }
  // Tall on the big display, while the mouse is on the small one.
  assert.deepEqual(opens({ x: 3000, y: 100, width: 700, height: 900 }, [laptop, right]), [3000, 100, 700, 900])
  // The display it was on has fewer pixels now.
  assert.deepEqual(opens({ x: 2000, y: 20, width: 700, height: 900 }, [wide, smaller]), [2000, 20, 700, 656])
  assert.deepEqual(opens({ x: 1800, y: 900, width: 460, height: 584 }, [wide]), [1460, 456, 460, 584])
  // That display is gone, or nothing readable was saved: beside the mouse, at the right.
  const usual = [1436, 228, 460, 584]
  assert.deepEqual(opens({ x: 3000, y: 300, width: 700, height: 900 }, [wide]), usual)
  for (const damaged of [undefined, 'null', '{"x":1e999', '{"x":1,"y":2}'])
    assert.deepEqual(opens(damaged, [wide]), usual, damaged)
})

test('小窗能打开施法时间线里某个人死亡的时刻，超出这一场的请求不理', async (t) => {
  const { api, win, panel, command } = host(t)
  api.brief(pull('pull', 'wipe'))
  api.quick()
  await settled()
  const links = () => win.webContents.sent.filter(([name]) => name === 'brief-link').map(([, link]) => link)
  const link = { id: 'pull', page: 'casts', member: 1, time: 42.5 }
  for (const wrong of [{ id: 'other' }, { member: 2 }, { member: -1 }, { time: 61 }, { time: -1 }, { time: '3' }, { page: 'home' }])
    command({ type: 'open', link: { ...link, ...wrong } })
  assert.deepEqual(links(), [])
  assert.equal(panel().visible, true)
  command({ type: 'open', link })
  assert.deepEqual(links(), [{ ...link, section: undefined }])
  assert.equal(panel().visible, false)
})

test('设置窗口在托盘、Dock 和菜单栏里都叫设置', (t) => {
  for (const [platform, locale, name] of [
    ['win32', 'zh-CN', '设置…'], ['win32', 'zh-TW', '設定…'], ['darwin', 'en', 'Settings…'],
  ] as const) {
    const { win, world } = host(t, { platform, prefs: { locale } })
    const entries = platform === 'darwin' ? world.menu[0].submenu : world.menu
    const entry = entries.find((x: { label?: string }) => x.label === name)
    entry.click()
    assert.deepEqual(win.webContents.sent.at(-1), ['open-control'], platform + ' ' + locale)
  }
})
