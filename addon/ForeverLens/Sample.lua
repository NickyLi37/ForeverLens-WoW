-- Explicit, in-memory walkthrough. Never inserted into the session list or SavedVariables.
local _, F = ...
if not F.active then return end
local T = F.T
local unpack = unpack or table.unpack
function F.sample()
    local s = {
        name = T("月蚀女祭司", "Priestess of the Eclipse"), demo = true, result = "wipe",
        encounter = 3341, size = 20, duration = 104, stats = {}, people = 20, alias = {},
    }
    local party = {
        {T("流光", "Starlit"), "MAGE"}, {T("橡木", "Oak"), "WARRIOR"},
        {T("雾行", "Mist"), "ROGUE"}, {T("晨风", "Dawn"), "HUNTER"},
        {T("拾穗", "Harvest"), "PRIEST"}, {T("林歌", "Pine"), "DRUID"},
        {T("霜火", "Cinder"), "WARLOCK"}, {T("远澜", "Tides"), "SHAMAN"},
        {T("铁砧", "Anvil"), "WARRIOR"}, {T("溪声", "Brook"), "PRIEST"},
        {T("垂柳", "Willow"), "DRUID"}, {T("余烬", "Ember"), "WARLOCK"},
        {T("燧石", "Flint"), "WARRIOR"}, {T("惊雷", "Storm"), "SHAMAN"},
        {T("渡鸦", "Raven"), "ROGUE"}, {T("凝霜", "Frost"), "MAGE"},
        {T("枫红", "Maple"), "HUNTER"}, {T("青岚", "Haze"), "DRUID"},
        {T("白露", "Dew"), "MAGE"}, {T("云雀", "Lark"), "HUNTER"},
    }
    for _, m in ipairs(F.metrics) do s.stats[m.key] = {known = true, total = 0, rows = {}} end
    for i, who in ipairs(party) do s.alias[who[1]] = i end
    local function skill(spell, name, icon, amount)
        return {spell=spell, name=name, icon=icon, amount=amount}
    end
    -- Rows are listed in rank order, as the meter returns them.
    local function row(key, i, amount, skills, time)
        local data = s.stats[key]
        local who = party[i]
        local r = {
            mine = i == 1, name = who[1], person = who[1], class = who[2], amount = amount,
            entries = skills, rate = F.metric[key].rate and amount / s.duration or nil, time = time,
        }
        data.rows[#data.rows+1] = r
        data.total = data.total + amount
        return r
    end
    local function star(n) return skill(1294728, T("星辰坠落","Starfall"),236168,n) end
    local function melee(n) return skill(6603,T("近战攻击","Melee"),132223,n) end
    local function flash(n) return skill(2061,T("快速治疗","Flash Heal"),135907,n) end
    local function fireball(n) return skill(133,T("火球术","Fireball"),135812,n) end
    local function frostbolt(n) return skill(116,T("寒冰箭","Frostbolt"),135846,n) end
    local function blast(n) return skill(2136,T("火焰冲击","Fire Blast"),135807,n) end
    local function strike(n) return skill(1752,T("邪恶攻击","Sinister Strike"),136189,n) end
    local function shot(n) return skill(75,T("自动射击","Auto Shot"),132369,n) end
    local function renew(n) return skill(139,T("恢复","Renew"),135953,n) end
    local function touch(n) return skill(5185,T("治疗之触","Healing Touch"),136041,n) end
    local function shield(n) return skill(17,T("真言术：盾","Power Word: Shield"),135940,n) end
    -- The client supplies the icon for these three.
    local function cast(id, name, n)
        local _, icon = F.spell(id)
        return skill(id, name, icon, n)
    end
    local function bolt(n) return cast(686, T("暗影箭","Shadow Bolt"), n) end
    local function lightning(n) return cast(403, T("闪电箭","Lightning Bolt"), n) end
    local function wrath(n) return cast(5176, T("愤怒","Wrath"), n) end
    row("DamageDone",1,84380,{fireball(42050), frostbolt(32330), blast(10000)})
    row("DamageDone",16,79960,{frostbolt(61960), blast(18000)})
    row("DamageDone",3,68410,{melee(43210), strike(25200)})
    row("DamageDone",15,66120,{melee(38120), strike(28000)})
    row("DamageDone",12,61540,{bolt(61540)})
    row("DamageDone",17,57730,{shot(57730)})
    row("DamageDone",14,52980,{lightning(52980)})
    row("DamageDone",4,48360,{shot(48360)})
    row("DamageDone",7,46870,{bolt(46870)})
    row("DamageDone",19,44290,{fireball(44290)})
    row("DamageDone",20,41750,{shot(41750)})
    row("DamageDone",18,39410,{wrath(39410)})
    row("DamageDone",13,37260,{melee(37260)})
    row("DamageDone",8,34820,{lightning(34820)})
    row("DamageDone",2,30770,{melee(30770)})
    row("DamageDone",9,27480,{melee(27480)})
    row("HealingDone",5,57330,{flash(39330), renew(18000)})
    row("HealingDone",6,48190,{touch(48190)})
    row("HealingDone",10,44760,{flash(30760), renew(14000)})
    row("HealingDone",11,39850,{touch(39850)})
    row("Absorbs",5,9420,{shield(9420)})
    row("Absorbs",10,7180,{shield(7180)})
    row("Interrupts",3,3,{skill(1766,T("脚踢","Kick"),132219,3)})
    row("Interrupts",15,2,{skill(1766,T("脚踢","Kick"),132219,2)})
    row("Dispels",5,6,{skill(527,T("驱散魔法","Dispel Magic"),135894,6)})
    row("Dispels",10,4,{skill(527,T("驱散魔法","Dispel Magic"),135894,4)})
    row("DamageTaken",2,54860,{melee(44730), star(10130)})
    row("DamageTaken",9,41320,{melee(33900), star(7420)})
    row("AvoidableDamageTaken",2,10130,{star(10130)})
    -- Health in a recap is the health at the moment of the hit, as the game reports it.
    local depths = {{7400, 3350, 2.2}, {6900, 2980, 2.6}, {7100, 5160, 3.1}}
    for i, who in ipairs({1,3,4}) do
        local n, top, held, gap = 9400-i*235, unpack(depths[i])
        local function mark(m) return cast(1271351, T("月光印记","Lunar Mark"), m) end
        row("DamageTaken",who,n+420,{star(n), mark(420)})
        row("AvoidableDamageTaken",who,n,{star(n)})
        local fatal = star(held+375)
        local prior = star(n-held-375)
        local first = mark(420)
        fatal.hit, fatal.delta, fatal.hp, fatal.fatal, fatal.lethal, fatal.over = true, 0, held, true, true, 375
        prior.hit, prior.delta, prior.hp = true, gap, top-420
        first.hit, first.delta, first.hp = true, gap+1.9, top
        for _, e in ipairs({fatal, prior, first}) do e.share, e.by = e.hp/top, s.name end
        local d = row("Deaths",who,1,{fatal,prior,first},76+i*1.7)
        d.lastHit, d.top = fatal, top
    end
    row("AvoidableDamageTaken",9,7420,{star(7420)})
    for _, hit in ipairs({{15,6240},{13,5880},{16,3120}}) do
        row("DamageTaken",hit[1],hit[2],{star(hit[2])})
        row("AvoidableDamageTaken",hit[1],hit[2],{star(hit[2])})
    end
    -- Split the demo's existing damage, so totals agree across both tabs.
    local targets = {known=true, total=s.stats.DamageDone.total, rows={}}
    s.stats.EnemyDamageTaken = targets
    for i, title in ipairs({s.name, T("镜像","Mirror Image")}) do
        local mob = {person="enemy"..i, name=title, enemy=true, icon=i==1 and F.creatureIcons[249787] or 236168,
            amount=0, byUnit=true, entries={}}
        targets.rows[i] = mob
        for n, source in ipairs(s.stats.DamageDone.rows) do
            local add = math.floor(source.amount*.2)
            local amount = i==1 and source.amount-add or add
            mob.entries[n] = {name=source.name, person=source.person, class=source.class, mine=source.mine,
                contributor=true, amount=amount}
            mob.amount = mob.amount + amount
        end
    end
    -- Exercise the same decoder as a pasted desktop fight.
    local potion = "S,17531," .. T("特效法力药水","Major Mana Potion")
    local wisdom = "S,25894," .. T("强效智慧祝福","Greater Blessing of Wisdom")
    s.mana = F.parseMana(table.concat({
        "FLM1,"..s.name..",20:30:00,"..s.duration..",1,5",
        "P,"..party[5][1]..",1487,6",
        potion..",1850,0,1", "S,27869,"..T("黑暗符文","Dark Rune")..",1250,0,1", wisdom..",738,18,21",
        "S,450554,"..T("刹那洞见 · 坚贞 4 件","Sudden Insight · Virtuous 4pc")..",550,50,3",
        "B,29166,"..T("激活","Innervate")..",20.0,1,0,3000,3375",
        "B,23684,"..T("蓝龙光环","Aura of the Blue Dragon")..",15.0,1,0,141,281",
        "P,"..party[6][1]..",1484,2", potion..",1710,105,1", wisdom..",714,42,21",
        "P,"..party[10][1]..",1487,2", potion..",1417,283,1", wisdom..",630,126,21",
        "P,"..party[1][1]..",1482,1", potion..",1860,0,1",
        "P,"..party[11][1]..",1484,1", wisdom..",756,0,21", "END",
    }, ";"))
    -- Keep the public trace, restricted trace and logged gains distinct.
    s.personal = {
        {name=s.name, clock="20:30:00", result="wipe", duration=s.duration, set=true, hidden=true, rows={
            {id=29166,count=1,first="00:29",seconds=20,low=3000,high=3750},
            {id=17531,count=1,times={"00:54"},low=1350,high=2250},
            {id=27869,count=1,times={"01:12"},low=900,high=1500,inferred=true},
            {id=25894,count=0,seconds=104,low=720,high=756},
            {id=450554,count=3,times={"00:13","00:28","01:02"},low=600,high=600},
            {id=23684,count=1,first="00:06",seconds=15,low=0,high=281},
        }},
        {name=s.name, clock="20:23:18", result="wipe", duration=80, hidden=true, rows={
            {id=17531,count=1,times={"00:28"},low=1350,high=2250},
            {id=25894,count=0,seconds=80,low=576,high=576},
            {id=23684,count=0},
        }},
        {name=s.name, clock="20:18:34", result="wipe", duration=178, rise=7480, other=3670, set=true, rows={
            {id=17531,count=2,times={"00:37","02:42"},net=2160,matched=2,low=2700,high=4500},
            {id=27869,count=1,times={"01:23"},net=1050,matched=1,low=900,high=1500},
            {id=450554,count=4,times={"00:19","00:50","01:13","02:12"},net=600,matched=3,low=800,high=800},
            {id=29166,count=1,first="01:17",seconds=20,during=2890,duringOther=1840,low=3000,high=3750},
            {id=23684,count=1,first="01:00",seconds=15,during=472,duringOther=272,low=0,high=281},
        }},
    }
    F.review(s)
    return s
end
