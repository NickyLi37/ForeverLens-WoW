"""WoW surface and event tests. Run with Python 3 + lupa >= 2, no WoW process required."""
from pathlib import Path
from lupa.lua51 import LuaRuntime as Lua51
from lupa.lua54 import LuaRuntime as Lua54
import locale
import json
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
        assert g.C_AddOns.LoadAddOn('ForeverLens_Journal'), code
        assert g.F.encounters[3349].name, code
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


def main():
    # spec.lua first, then the files for single areas.
    files = sorted(HERE.glob('spec*.lua'), key=lambda p: (p.stem != 'spec', p.stem))
    tests = [piece.split('\n',1) for file in files for piece in file.read_text(encoding='utf-8').split('-- CASE ')[1:]]
    assert len(tests) > 5
    for version, runtime in [('5.1',Lua51),('5.4',Lua54)]:
        localized(runtime)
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
