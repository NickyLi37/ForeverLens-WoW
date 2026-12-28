-- Explicit, in-memory walkthrough. Never inserted into the session list or SavedVariables.
local _, F = ...
if not F.active then return end
local T = F.T
local unpack = unpack or table.unpack
function F.sample()
    local s = {
        name = T("月蚀女祭司", "Priestess of the Eclipse"), demo = true, result = "wipe",
        encounter = 3341, size = 20, duration = 104, stats = {}, people = 20, alias = {},
        -- The third pull of an evening nobody had. The one before began to fall at 00:52.
        clock = "20:30", pull = {count=3, tonight=true, fell="01:17", before="00:52"},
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
    -- Rows are listed in rank order, as the meter returns them. A row is as large as its spells.
    local function row(key, i, skills, time)
        local data, amount = s.stats[key], 0
        local who = party[i]
        for _, e in ipairs(skills) do amount = amount + e.amount end
        if key == "Deaths" then amount = 1 end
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
    -- The client supplies the icon for these.
    local function cast(id, name, n)
        local _, icon = F.spell(id)
        return skill(id, name, icon, n)
    end
    local function bolt(n) return cast(686, T("暗影箭","Shadow Bolt"), n) end
    local function lightning(n) return cast(403, T("闪电箭","Lightning Bolt"), n) end
    local function wrath(n) return cast(5176, T("愤怒","Wrath"), n) end
    local function smite(n) return cast(585, T("惩击","Smite"), n) end
    local function mark(n) return cast(1271351, T("月光印记","Lunar Mark"), n) end
    row("DamageDone",1,{fireball(42050), frostbolt(32330), blast(10000)})
    row("DamageDone",16,{frostbolt(61960), blast(18000)})
    row("DamageDone",3,{melee(43210), strike(25200)})
    row("DamageDone",15,{melee(38120), strike(28000)})
    row("DamageDone",12,{bolt(61540)})
    row("DamageDone",17,{shot(57730)})
    row("DamageDone",14,{lightning(52980)})
    row("DamageDone",4,{shot(48360)})
    row("DamageDone",7,{bolt(46870)})
    row("DamageDone",19,{fireball(44290)})
    row("DamageDone",20,{shot(41750)})
    row("DamageDone",18,{wrath(39410)})
    row("DamageDone",13,{melee(37260)})
    row("DamageDone",8,{lightning(34820)})
    row("DamageDone",2,{melee(30770)})
    row("DamageDone",9,{melee(27480)})
    row("DamageDone",5,{smite(9870)})
    row("DamageDone",10,{smite(8420)})
    row("DamageDone",6,{wrath(7960)})
    row("DamageDone",11,{wrath(6310)})
    row("HealingDone",5,{flash(39330), renew(18000)})
    row("HealingDone",6,{touch(48190)})
    row("HealingDone",10,{flash(30760), renew(14000)})
    row("HealingDone",11,{touch(39850)})
    row("Absorbs",5,{shield(9420)})
    row("Absorbs",10,{shield(7180)})
    row("Interrupts",3,{skill(1766,T("脚踢","Kick"),132219,3)})
    row("Interrupts",15,{skill(1766,T("脚踢","Kick"),132219,2)})
    row("Dispels",5,{skill(527,T("驱散魔法","Dispel Magic"),135894,6)})
    row("Dispels",10,{skill(527,T("驱散魔法","Dispel Magic"),135894,4)})
    -- Starfall is what could be avoided: two hits on each of the first three who fell and one on
    -- every other member it killed. Four more were hit and died to something else, or not at all.
    local avoided = {
        {2,10130}, {1,9165}, {3,8930}, {4,8695}, {9,7420}, {15,6240}, {13,5880}, {7,5260}, {5,5120},
        {17,5010}, {12,4980}, {6,4880}, {14,4730}, {8,4620}, {16,4410}, {10,4350}, {11,4190}, {19,3890},
    }
    local starred = {}
    for _, hit in ipairs(avoided) do
        starred[hit[1]] = hit[2]
        row("AvoidableDamageTaken",hit[1],{star(hit[2])})
    end
    -- One tick of the mark reached all but the two tanks and one rogue.
    local mirror = T("镜像","Mirror Image")
    local swings, spared = {[2]=44730, [9]=33900, [13]=6160}, {[2]=true, [9]=true, [15]=true}
    for _, i in ipairs({2,9,13,1,3,4,15,7,5,17,12,6,14,8,16,10,11,19,18,20}) do
        local skills = {}
        if swings[i] then skills[1] = melee(swings[i]) end
        if starred[i] then skills[#skills+1] = star(starred[i]) end
        if not spared[i] then skills[#skills+1] = mark(420) end
        for _, e in ipairs(skills) do
            e.enemyName, e.attributed = e.spell == 1271351 and mirror or s.name, e.amount
        end
        row("DamageTaken",i,skills)
    end
    -- What a recap lists, the last hit first: the seconds before the end, the hit and the health
    -- it met. The tanks and one warrior fell to melee as the healers went down.
    local function fall(i, time, top, hits)
        for n, e in ipairs(hits) do
            local hit = e[2]
            hit.hit, hit.delta, hit.hp, hit.share, hit.by, hit.melee = true, e[1], e[3], e[3]/top, s.name, hit.spell == 6603
            hits[n] = hit
        end
        local last = hits[1]
        last.fatal, last.lethal, last.over = true, true, last.amount-last.hp
        local d = row("Deaths",i,hits,time)
        d.lastHit, d.top = last, top
    end
    for i, d in ipairs({{1, 7400, 3350, 2.2}, {3, 6900, 2980, 2.6}, {4, 7100, 5160, 3.1}}) do
        local who, top, held, gap = unpack(d)
        fall(who, 76+i*1.7, top, {{0, star(held+375), held}, {gap, star(starred[who]-held-375), top-420}, {gap+1.9, mark(420), top}})
    end
    local function tail(i, time, share)
        local hit = starred[i]
        fall(i, time, math.floor(hit*100/share+.5), {{0, star(hit), hit}, {2+i%4*.7, mark(420), hit+420}})
    end
    tail(12,86,61); tail(16,87,52); tail(5,88,58); tail(19,89,44); tail(7,90,66)
    tail(14,91,49); tail(10,93,51); tail(17,94,57); tail(8,96,47); tail(6,97,55)
    fall(13,99,13364,{{0, melee(2940), 2940}, {1.9, melee(3220), 6160}, {3.1, mark(420), 6580}, {4.4, star(5880), 12460}})
    tail(11,100,46)
    fall(9,102,17421,{{0, melee(3310), 3310}, {1.6, melee(5940), 7830}, {3.2, melee(5480), 11900}})
    fall(2,104,23250,{{0, melee(3720), 3720}, {1.5, melee(6120), 8940}, {3, melee(5860), 13600}})
    -- Split the demo's existing damage, so totals agree across both tabs.
    local targets = {known=true, total=s.stats.DamageDone.total, rows={}}
    s.stats.EnemyDamageTaken = targets
    for i, title in ipairs({s.name, mirror, mirror}) do
        local npc = i==1 and 249787 or 250002
        local guid = "Creature-0-1-1-1-"..npc.."-0"..i
        local mob = {person=guid, guid=guid, npc=npc, name=title, enemy=true, icon=i==1 and F.creatureIcons[249787] or 236168,
            amount=0, byUnit=true, entries={}, skills={}}
        targets.rows[i] = mob
        for n, source in ipairs(s.stats.DamageDone.rows) do
            local amount = 0
            for _, e in ipairs(source.entries) do
                local add = math.floor(e.amount*.2)
                local share = math.floor(add*(n%2==0 and .7 or .3))
                local value = i==1 and e.amount-add or i==2 and share or add-share
                mob.skills[#mob.skills+1] = skill(e.spell, e.name, e.icon, value)
                amount = amount+value
            end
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
    -- What the first member recorded in the same fight. The client hid the bar, so there is no curve.
    s.personal = {
        name=s.name, clock="20:30", result="wipe", duration=s.duration, set=true, hidden=true, deaths={77}, fallen=true, rows={
            {id=29166,count=1,seconds=20,spans={{from=29,length=20}},low=3000,high=3750},
            {id=17531,count=1,times={54},low=1350,high=2250},
            {id=27869,count=1,times={72},low=900,high=1500,inferred=1},
            {id=450554,count=3,times={13,28,62},low=600,high=600},
            {id=25894,count=0,seconds=77,steady=true,spans={{from=0,length=77}},low=540,high=576},
            {id=23684,count=1,seconds=15,spans={{from=6,length=15}},low=0,high=281},
            {id=18327,slot=0,count=0,mp5=12,items={{id=18327,slot=6,mp5=6},{id=18371,slot=13,mp5=6}}},
        },
    }
    F.review(s)
    return s
end
