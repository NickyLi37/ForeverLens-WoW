"""WoW surface and event tests. Run with Python 3 + lupa >= 2, no WoW process required."""
from pathlib import Path
from lupa.lua51 import LuaRuntime as Lua51
from lupa.lua54 import LuaRuntime as Lua54
import locale
import json
import random
import re
import sys

# The game client classifies bytes with the C locale. Python may start in a UTF-8 locale, where
# macOS counts 0x80-0x9F as control characters and Lua's %c then cuts Chinese names apart.
locale.setlocale(locale.LC_CTYPE, 'C')

HERE = Path(__file__).resolve().parent
ADDONS_ROOT = HERE.parent.parent / 'addon'
ADDON = ADDONS_ROOT / 'ForeverLens'
toc = (ADDON / 'ForeverLens.toc').read_text(encoding='utf-8').splitlines()
assert '## Interface: 16001, 16002' in toc
modules = [line for line in toc if line.endswith('.lua')]
assert set(modules) == {p.name for p in ADDON.glob('*.lua')}
SUB_ADDONS, TITLES = {}, {}
for sub_name in ('ForeverLens_Journal', 'ForeverLens_BiS'):
    sub_dir = ADDONS_ROOT / sub_name
    sub_toc = (sub_dir / f'{sub_name}.toc').read_text(encoding='utf-8').splitlines()
    assert '## Interface: 16001, 16002' in sub_toc, sub_name
    assert '## Dependencies: ForeverLens' in sub_toc, sub_name
    # The AddOns list of the client shows these. Without a line of its own a language falls back to English.
    for field in ('Title', 'Notes'):
        named = {line.split(':', 1)[0].removeprefix(f'## {field}-') for line in sub_toc if line.startswith(f'## {field}-')}
        assert named == set('zhCN zhTW deDE esES esMX frFR koKR ptBR ruRU'.split()), (sub_name, field, named)
    TITLES[sub_name] = dict(re.match(r'## Title(?:-(\w+))?: (.+)', line).groups() for line in sub_toc if line.startswith('## Title'))
    assert '## LoadOnDemand: 1' in sub_toc, sub_name
    sub_mods = [line for line in sub_toc if line.endswith('.lua')]
    assert set(sub_mods) == {p.name for p in sub_dir.glob('*.lua')}, sub_name
    SUB_ADDONS[sub_name] = (sub_dir, sub_mods)
tga = (ADDON / 'Mark.tga').read_bytes()
assert len(tga) == 18 + 128 * 128 * 4 and tga[2] == 2 and tga[16] == 32
atlas = (ADDON / 'RaidFaces.tga').read_bytes()
assert len(atlas) == 18 + 512 * 256 * 4 and atlas[2] == 2
assert atlas[12:18] == bytes([0, 2, 0, 1, 32, 0x28])

def launch(runtime=Lua51, project=18, locale='zhCN'):
    lua = runtime(unpack_returned_tuples=True)
    g = lua.globals()
    g.WOW_PROJECT_ID, g.LOCALE = project, locale
    g.F = lua.table()
    lua.execute((HERE / 'mock.lua').read_text(encoding='utf-8'))
    def load_sub(name):
        sub_dir, sub_mods = SUB_ADDONS[name]
        ns = lua.table()
        for mod in sub_mods:
            if g.MissingFiles[mod]:
                continue
            body = (sub_dir / mod).read_text(encoding='utf-8')
            fn = lua.compile(body, name='@' + name + '/' + mod)
            fn(name, ns)
    g.SubAddonLoader = load_sub
    g.AddOnTitles = lua.table_from({name: titles.get(locale) or titles[None] for name, titles in TITLES.items()})
    for module in modules:
        body = (ADDON / module).read_text(encoding='utf-8')
        fn = lua.compile(body, name='@'+module)
        fn('ForeverLens', g.F)
    return lua

LANGUAGES = {
    'enUS': 'Damage', 'zhCN': '伤害', 'zhTW': '傷害',
    'deDE': 'Schaden', 'frFR': 'Dégâts', 'esES': 'Daño', 'esMX': 'Daño',
    'koKR': '피해량', 'ptBR': 'Dano', 'ruRU': 'Урон',
}


def localized(runtime):
    for code, damage in LANGUAGES.items():
        lua = launch(runtime, locale=code)
        g = lua.globals()
        assert g.F.locale == code, code
        assert g.F.metric.DamageDone.label == damage, (code, g.F.metric.DamageDone.label)
        assert not g.C_AddOns.IsAddOnLoaded('ForeverLens_Journal'), code
        assert not g.C_AddOns.IsAddOnLoaded('ForeverLens_BiS'), code
        # The guides bring their Traditional Chinese with them.
        said = json.loads((HERE.parent.parent / 'src' / 'guides' / 'raids.json').read_text(encoding='utf-8'))['3349']
        assert code != 'zhTW' or g.F.T(*said['tank']) == said['tank'][0]
        assert g.C_AddOns.LoadAddOn('ForeverLens_Journal'), code
        assert g.F.encounters[3349].name, code
        if code == 'zhTW':
            told = g.F.T(*said['tank'])
            assert told != said['tank'][0] and told == g.F.encounters[3349].guide[1]
        assert g.F.encounters[3312] is None and g.F.loot[3312] is None
        # Loot outside the encounters. A creature is named only where a name was verified.
        for key, rows in g.F.zoneLoot.items():
            assert g.F.zones[key], key
            assert all(g.F['items'][i] for row in rows.values() for i in row['items'].values()), key
        bly, trash = g.F.zoneLoot['209'][4], g.F.zoneLoot['2981'][1]
        assert (bly.kind, bly.npc, bly.en, trash.kind, trash.name) == ('elite', 7604, 'Sergeant Bly', 'trash', None)
        assert bly.name == {'zhCN': '布莱中士', 'enUS': 'Sergeant Bly', 'zhTW': '布萊中士'}.get(code), code
        assert g.F.zoneLoot['429'][2].object == 179501
        assert g.F.bossLabels[3312] is None
        assert len(g.F.zones["2959"].guide) == 8
        assert g.F.zones["2959"].guide[8].encounter == 3303
        for identifier, boss in g.F.encounters.items():
            if identifier != boss.encounter:
                continue
            token = g.F.nameKey(boss.name)
            assert token == g.F.nameKey(boss.name.lower()), (code, boss.name)
            assert token == g.F.nameKey(boss.name.replace('ß', 'ẞ').upper()), (code, boss.name)
            assert token == g.F.nameKey(boss.name.replace('‧', '·').replace('\xa0', ' '))
        if code not in ('enUS', 'zhCN', 'zhTW'):
            assert g.F.metric.HealingDone.label != 'Healing'
            assert g.F.T('全部场次', 'All fights') != 'All fights'
            # Read the final Lua values, including the Spanish fallback for esMX.
            # A valid source translation can still be omitted by the compiler.
            source = 'esES' if code == 'esMX' else code
            locales = HERE.parent.parent / 'src' / 'locales'
            replacements = json.loads((locales / 'guide-esMX.json').read_text(encoding='utf-8'))
            spells = json.loads((locales / 'guide-spells-esMX.json').read_text(encoding='utf-8'))
            for group, count in (('raids', 23), ('dungeons', 245)):
                file = locales / f'{group}-{source}.json'
                cards = json.loads(file.read_text(encoding='utf-8'))
                assert len(cards) == count
                if group == 'dungeons':
                    del cards['3312']  # Client data is retained while the entry is hidden.
                for key, lines in cards.items():
                    if code == 'esMX':
                        pairs = spells.get(key, []) + ([replacements[key]] if key in replacements else [])
                        for pair in pairs:
                            lines = [x.replace(*pair) for x in lines]
                    encounter = g.F.encounters[int(key)]
                    actual = [encounter.guide[i] for i in range(1, 4)]
                    if encounter.alerts:
                        actual.extend(encounter.alerts[i] for i in range(1, len(encounter.alerts) + 1))
                    assert lines == actual, (code, group, key)
        lua.execute("""
            setup()
            local b = F.encounters[3349]
            local ui = F.ui
            assert(F.named[F.nameKey(b.name)] == b)
            if F.locale=="ruRU" then
                F.openGuide("дикий король")
                assert(ui.book.boss==b)
            end
            assert(#b.guide == 3 and #b.alerts == 4)
            assert(F.zones["229"].name ~= F.zones["229-upper"].name)
            -- Longer texts leave room for fewer mechanics. These must not be the ones that go.
            local function seen(id, role, spell)
                F.openGuide(tostring(id))
                click(ui.tactics.roles.items[role])
                for _, row in ipairs(ui.tactics.mechs) do
                    if row.shown and row.tip:find("#"..spell,1,true) then return true end
                end
            end
            for role = 1, 3 do assert(seen(3342,role,1331079), "Moonfire "..F.locale.." "..role) end
            assert(F.locale=="ruRU" or seen(3485,1,1293180), "Passion Nova "..F.locale)
            -- A click tells what a mechanic does, in the game's words where the guide has none.
            C_Spell.GetSpellDescription = function(id) return "About "..id end
            F.openGuide("3341")
            local box, ours = ui.tactics, F.zh or F.locale=="enUS"
            for _, row in ipairs(box.mechs) do
                local m = row.mech
                if row.shown then
                    click(row)
                    assert(box.what.shown and box.what.text==(ours and m.what or "About "..m.spell), F.locale)
                    assert(box.how.shown and box.how.text==(ours and m.how or table.concat(m.labels," · ")) and #box.how.text>1, F.locale)
                end
            end
            F.openGuide(b.name)
            assert(ui.journal.shown and ui.view=="guide" and ui.book.boss==b and ui.tactics.title.text==b.name)
            local cmd = SlashCmdList.FOREVERLENS
            cmd("loot")
            assert(ui.view=="loot" and ui.loot.title.text==b.name)
            F.showDemo()
            -- Every page formats its own strings. A broken translation fails here.
            for _, key in ipairs(F.tabs) do
                F.open(key)
                assert(F.tab==key and ui.report.shown)
            end
            cmd("mana")
            local mana=F.pages.mana.frame
            local potion=mana.mine.sheet.rows[2]
            assert(mana.mine.veiled.shown and potion.last.text=="1,350–2,250" and potion.time.text=="00:54")
            assert(mana.mine.sheet.rows[7].count.text=="—" and #F.personalMana.fights==0)
            click(mana.modes.items[2])
            local team=mana.team
            assert(team.data.demo and team.total==11475 and team.sum.amount.text=="11,475")
            click(team.detail.rows[1])
            assert(team.filter.id==17531)
            click(team.sum)
            assert(not team.filter and team.total==11475)
            F.open("DamageDone")
            assert(F.demo and F.sections.Ranking.frame.shown and ui.report.tabs.DamageDone.caption.text==F.metric.DamageDone.label)
            cmd("home")
            assert(ui.view=="home" and not ui.menu and not F.demo)
            cmd("fights")
            assert(ui.view=="evening" and not ui.menu)
            cmd("settings")
            assert(ui.view=="settings")
            cmd("logs")
            assert(ui.menu=="desktop" and ui.desktop.catcher.shown and ui.settings:IsVisible())
            -- The note names the file. Its fields hold the only addresses, one of them for Chinese readers.
            local found, fields = nil, {}
            for _, row in ipairs(ui.desktop.links) do fields[row.edit] = row.link.url end
            assert(#ui.desktop.links==(F.zh and 2 or 1) and F.links[#F.links].url:find("github",1,true))
            for _, region in ipairs(UIObjects) do
                local text = ((region.text or "") .. " " .. (region.tip or "")):lower()
                if fields[region] then assert(region.text==fields[region]) else assert(not text:find("http",1,true)) end
                if region.text and region.text:find("Logs/WoWCombatLog*.txt",1,true) then found = true end
            end
            assert(found)
            cmd("settings")
            click(ui.settings.more)
            assert(ui.menu=="desktop")
            assert(Violations == 0 and #LogWrites == 0)
        """)
    for code in ('enGB', 'itIT', 'unsupported'):
        lua = launch(runtime, locale=code)
        lua.execute('assert(F.locale == "enUS" and F.title == "ForeverLens")')
    print(f"PASS {len(LANGUAGES)} client languages + 3 fallbacks")


class Evening:
    """One raid with the addon on several computers. What one of them sends, each of them hears after a
    delay of its own, and no two look at the raid in the same moment. "walk" says who goes through the
    door when: (second, slot, seconds of loading)."""
    def __init__(self, runtime, size, slots, languages=('zhCN',), radio=True, door=False, seed=0, delay=(.1, .6), loss=0):
        self.runtime, self.languages, self.radio, self.random, self.delay = runtime, languages, radio, random.Random(seed), delay
        self.loss, self.drops = loss, random.Random(seed+707)
        self.clock, self.queue, self.lines, self.size, self.door = 0, [], [], size, door
        self.clients, self.votes = {}, {}
        for slot in slots:
            self.start(slot)
    def start(self, slot, entered=None):
        """A client that has just come: at the beginning, by an invite, or after a reload with what it kept."""
        lua = launch(self.runtime, locale=self.languages[len(self.clients) % len(self.languages)])
        g = lua.globals()
        g.Said = lambda text: self.said(slot, text)
        g.Mailed = lambda tag, text, channel: self.send('CHAT_MSG_ADDON', (tag, text, channel, f'Guest{slot}'))
        self.clients[slot] = lua
        lua.execute("""
            local size, slot, radio, door, later, entered = ...
            math.randomseed(slot*7919)
            M = formRaid("raid", nil, size)
            M.mine, M.echo = slot, nil
            local send = C_ChatInfo.SendChatMessage
            C_ChatInfo.SendChatMessage = function(line, channel) send(line, channel); Said(line) end
            C_ChatInfo.SendAddonMessage = function(tag, text, channel) if radio then Mailed(tag, text, channel) end return 0 end
            for i = 1, size do M.near[i] = door or nil end
            -- The first look at the group comes with these settings.
            fire("GROUP_LEFT", 1)
            F.db.entered, F.arrival.joined = entered, nil
            fire("GROUP_ROSTER_UPDATE")
            advance(3+later)
        """, self.size, slot, self.radio, self.door, self.random.random(), lua.table_from(entered) if entered else None)
    def reload(self, slot):
        lua = self.clients.pop(slot)
        lua.execute('fire("PLAYER_LEAVING_WORLD") fire("PLAYER_LOGOUT")')
        self.start(slot, dict(lua.globals().F.db.entered or {}))
    def home(self):
        """Whoever went in comes out again. For players without the addon."""
        for lua in self.clients.values():
            lua.execute('for i = 1, #M.names do M.locations[i] = "City" end advance(3)')
    def fight(self, on):
        for lua in self.clients.values():
            lua.execute('Combat = ... fire(Combat and "PLAYER_REGEN_DISABLED" or "PLAYER_REGEN_ENABLED")', on)
    def send(self, event, args):
        if event == 'CHAT_MSG_ADDON' and args[1].startswith('A1 2981 1 '):
            self.votes[args[-1]] = self.votes.get(args[-1], 0) + 1
        for slot in self.clients:
            at = self.clock+self.random.uniform(*self.delay)
            if event == 'CHAT_MSG_ADDON' and self.loss and self.drops.random() < self.loss:
                continue
            self.queue.append((at, event, args, slot))
    def said(self, slot, text):
        self.lines.append((self.clock, slot, text))
        self.send('CHAT_MSG_RAID', (text, f'Guest{slot}'))
    def run(self, walk, seconds=26, zone='2981', also=()):
        todo = [(at, what, args) for at, what, *args in also]
        for at, slot, loading in walk:
            todo += [(at, self.leave, (slot,)), (at+loading, self.enter, (slot, zone))]
        start = self.clock
        while self.clock < start+seconds:
            self.clock += .1
            for item in [x for x in todo if x[0] <= self.clock-start]:
                todo.remove(item)
                item[1](*item[2])
            for item in [x for x in self.queue if x[0] <= self.clock]:
                self.queue.remove(item)
                _, event, args, *to = item
                for slot in to or self.clients:
                    if slot in self.clients:
                        self.clients[slot].globals().fire(event, *args)
            for lua in self.clients.values():
                lua.globals().advance(.1)
                assert lua.globals().Violations == 0
        inside = start+min(at+loading for at, _, loading in walk)
        lines, self.lines = self.lines, []
        return [(at-inside, slot, text) for at, slot, text in lines]
    def leave(self, slot):
        for own, lua in self.clients.items():
            lua.execute('local slot, mine = ... M.near[slot] = nil if mine then M.near = {} fire("PLAYER_LEAVING_WORLD") end', slot, own == slot)
    def enter(self, slot, zone):
        for own, lua in self.clients.items():
            lua.execute("""
                local slot, mine, zone = ...
                -- The roster learns of a change of place a moment later, and without an event.
                C_Timer.After(.4, function() M.locations[slot] = F.zones[zone].name end)
                if mine then
                    Zone, InstanceID = "raid", tonumber(zone)
                    fire("PLAYER_ENTERING_WORLD", false, false)
                    fire("ZONE_CHANGED_NEW_AREA")
                end
            """, slot, own == slot, zone)


def together(runtime):
    """Twenty players with the addon are one voice, and it names whoever is inside first."""
    everybody = list(range(1, 21))
    walk = [(1+n*1.5, slot, 3+slot % 4) for n, slot in enumerate([8, 7, 12, 3, 1, 2, 4, 5, 6, 9])]
    languages = ('zhCN', 'enUS', 'deDE', 'koKR', 'ruRU', 'frFR', 'zhTW', 'esES')
    waits = []
    def expect(name, lines, *who):
        assert len(lines) == 1, (name, lines)
        at, slot, text = lines[0]
        assert {int(n) for n in re.findall(r'Guest(\d+)', text)} == set(who), (name, text)
        waits.append(at)
    # Everybody has it, and they stand at the door together. Another raid later in the evening.
    raid = Evening(runtime, 20, everybody, door=True)
    expect('all', raid.run(walk, 16), 8)
    expect('the next raid', raid.run([(1, 9, 3), (4, 8, 3)], 12, '3052'), 9)
    assert max(waits) < 2.5, waits
    # The second one at the door has the faster computer.
    expect('faster', Evening(runtime, 20, [7, 12, 3, 20], door=True).run([(1, 7, 12), (2, 12, 3)], 20), 12)
    # The addon channel may stay silent. Then the turns are longer, and it is one line all the same.
    for radio in (True, False):
        seconds = 16 if radio else 36
        # One player of twenty has it, last in the roster, and is not the first.
        expect(f'one, radio {radio}', Evening(runtime, 20, [20], radio=radio).run(walk, seconds), 8)
        # Languages that do not know each other's words, in a raid of forty, with and without the first one.
        for slot in (8, 13):
            raid = Evening(runtime, 40, [40, 33, 29, 21, 17, 15, 9, slot], languages, radio=radio)
            expect(f'languages, radio {radio}, slot {slot}', raid.run(walk, seconds), 8)
        # Two arrive in the same moment.
        expect(f'two, radio {radio}', Evening(runtime, 20, [1, 2, 20], radio=radio).run([(1, 7, 4), (1.4, 12, 4), (9, 3, 4)], seconds), 7, 12)
    # The two entrants both have the addon. Even asymmetric loss of their anonymous
    # messages must leave one voice. Ordinary raid chat still reaches everybody.
    for size in (10, 20, 40):
        for loss in (0, .3, .6, 1):
            raid = Evening(runtime, size, [8, 9, 4], languages, seed=size, loss=loss)
            expect(f'tie, size {size}, loss {loss}', raid.run([(1, 8, 3), (1, 9, 3)], 62), 8, 9)
    for radio in (True, False):
        for slots in ([5, 6, 7], [3, 13, 16]):
            raid = Evening(runtime, 20, slots, languages, delay=(2.1, 2.4), radio=radio, seed=1)
            expect(f'late echo, radio {radio}, slots {slots}', raid.run([(1, 8, 3)], 62), 8)
    for loss in (.1, .3, .6):
        raid = Evening(runtime, 20, [3, 7, 5], languages, loss=loss)
        expect(f'observers, loss {loss}', raid.run([(1, 8, 3)], 62), 8)
    # Some clients hear only their own vote, others miss their own vote or the
    # eventual winner's. The receipt of the ordinary line can take another 2 s.
    for size, slots, guest, seed, delay, loss in (
        (10, [1, 6, 8], 9, 733, (2.1, 2.4), .6),
        (20, [9, 12, 18], 11, 1728, (.1, .6), .6),
        (20, [2, 7], 20, 1793, (2.1, 2.4), .3),
        (20, [15, 14, 5, 8, 4], 13, 779, (1.1, 1.5), .6),
        (40, [6, 21, 9, 30], 8, 846, (1.1, 1.5), .3),
    ):
        raid = Evening(runtime, size, slots, languages, seed=seed, delay=delay, loss=loss)
        expect(f'slow with loss, size {size}', raid.run([(1, guest, 3)], 65), guest)
        # One vote per observer, up to three retries and a single relay.
        assert len(raid.votes) == len(slots) and max(raid.votes.values()) <= 5, raid.votes
    # Slow connections, and then a fight at the door that begins and ends for all of them at once.
    for seed in range(8):
        slots = random.Random(seed).sample([i for i in everybody if i != 8], 3)
        expect(f'slow, seed {seed}', Evening(runtime, 20, slots, languages, seed=seed, delay=(.5, .8)).run([(1, 8, 4)], 14), 8)
        raid = Evening(runtime, 20, slots, languages, seed=seed)
        expect(f'fight, seed {seed}', raid.run([(1, 8, 4)], 20, also=[(5.4+seed*.5, raid.fight, True), (11, raid.fight, False)]), 8)
    print(f'PASS several clients: one line in each of {len(waits)} raids, {min(waits):.1f} to {max(waits):.1f} s after the first one was inside')
    # The first one comes out again. A client that was not there, or that reloads, says nothing when the raid goes in.
    for slots, late, change in (([5, 11], 18, 'start'), ([5, 11], 11, 'reload'), ([11], 11, 'reload')):
        raid = Evening(runtime, 20, slots, languages)
        expect(f'{change} {slots}', raid.run([(1, 8, 4)], 12), 8)
        raid.home()
        getattr(raid, change)(late)
        assert raid.run([(3+n*2, slot, 4) for n, slot in enumerate([2, 5, 11, 8, 18])], 26) == [], (change, slots)
    print('PASS several clients: no second line after an invite or a reload')


def main():
    # spec.lua first, then the files for single areas.
    files = sorted(HERE.glob('spec*.lua'), key=lambda p: (p.stem != 'spec', p.stem))
    tests = [piece.split('\n',1) for file in files for piece in file.read_text(encoding='utf-8').split('-- CASE ')[1:]]
    assert len(tests) > 5
    # The kit makes every input box, so that all of them give the keys back when a fight begins.
    boxes = re.compile(r'(\S*)\(\s*"EditBox"')
    made = [(p.name, call) for p in ADDONS_ROOT.glob('*/*.lua') for call in boxes.findall(p.read_text(encoding='utf-8'))]
    assert len(made) > 5 and all(call == 'K.frame' for _, call in made), made
    for version, runtime in [('5.1',Lua51),('5.4',Lua54)]:
        localized(runtime)
        together(runtime)
        for project in (1,2,14):
            launch(runtime,project).execute('assert(not F.active and not next(Subscriptions) and not next(SlashCmdList))')
        for label, script in tests:
            try:
                lua = launch(runtime, locale='enUS' if label.startswith('English') else 'zhCN')
                lua.execute(script + '\nassert(Violations==0, "protected field or combat API violation")', name='@'+label)
            except Exception:
                print('FAIL',version,label,file=sys.stderr)
                raise
            print('PASS',version,label)
        print(f'Lua {version} passed {len(tests)} scenarios and three foreign-project checks')
if __name__ == '__main__':
    main()
