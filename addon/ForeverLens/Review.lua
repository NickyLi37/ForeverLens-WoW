local _, F = ...
if not F.active then return end
local T = F.T
-- How to answer one spell in one fight. Shown only beside that very spell.
local spells = {
    [1269532] = {3349, T("同化水池会给首领回血，踩到秒出，坦克第一时间带首领挪开。", "Assimilation pools heal the boss. Leave them and move the boss out.")},
    [1269877] = {3349, T("看清冲锋落点，趁 3 秒读条撤出 15 码，砸完再回。", "Move 15 yards from the charge during the 3-second cast. Return after the slam.")},
    [1269624] = {3349, T("恶毒约每 3 秒跳一次，中毒立刻报位置，赶在下一跳前解掉。", "Call for a poison cure and stay in range. Try to cleanse before the next tick in about 3 seconds.")},
    [1269603] = {3349, T("重度撕裂会让治疗效果减半，一中秒换坦，换下来的坦克也别漏奶。", "Swap tanks on Dire Laceration. Keep healing the off-tank through the bleed.")},
    [18435] = {1084, T("低沉咆哮前先站到龙身侧面，恐惧期间火息术可能直接起手。", "Stay on the flank before Bellowing Roar. Flame Breath can start during fear.")},
    [1297588] = {1084, T("看清奥妮克希亚悬停朝向，往飞行路线两侧跑开躲深呼吸。", "Check Onyxia’s facing and move to either side of her flight path.")},
    [1294728] = {3341, T("星辰坠落锁定落点后，全团朝同一侧挪开。", "Once Starfall locks its targets, everyone moves to the same side.")},
    [1297898] = {3487, T("第二球炸完先回中场，看首领闪到哪面墙再集体跑对面，别穿影像。", "Regroup near center; when the boss teleports to a wall, run to the opposite wall without crossing images.")},
    [1297905] = {3487, T("绕开残留的溢出法力池，给下一轮推进留出空道。", "Stay out of lingering mana pools and keep a lane clear for the next advance.")},
    [1305343] = {3490, T("暗影弹幕会留永久暗影池，沿外圈轮着放，给自己留退路。", "Keep moving along the edge to avoid the pools left by Shadow Barrage.")},
    [1310753] = {3490, T("被渡鸦光线追就往空地带，别横穿人群，也别踩暗影池。", "Kite the beam into open space, away from the group and clear of pools.")},
    [1304936] = {3491, T("寒冷风暴一吸人就跑出 20 码，别等暴怒打击读条才动。", "Move beyond 20 yards as Frigid Squall begins, before Furious Smash lands.")},
    [1295641] = {3487, T("影像一闪到身边立刻挪开，留神宝珠和法力池别挡路。", "Move as the images land. Check for orbs or pools in the way.")},
    [1305053] = {3490, T("首领闪进人群就按约定方向跑出 10 码，躲完再集合引下一轮。", "Step out of Shadow Barrage after the blink. Regroup for the next one.")},
    [1313148] = {3339, T("中混沌烙印往场边带火，其余人绕开新留下的邪能火焰。", "Take Chaos Brand to the edge and stay off the fresh fire.")},
    [1271394] = {3410, T("脚下出暴风雪秒走开，被冰霜新星定在里面的先驱散。", "Step out of Blizzard right away. Dispel players rooted by Frost Nova first.")},
    [8398] = {3410, T("安排两人轮断连发寒冰箭，近战被冻或躲暴风雪时远程补断。", "Rotate kicks on Frostbolt Volley; ranged cover melee during roots or Blizzard.")},
    [1302846] = {3491, T("雪球读完锁点立刻横移 5 码，别交叉撞车，留在治疗视野内。", "Leave snowball impacts without crossing paths. Stay in healer sight.")},
    [1272606] = {3340, T("脚下出箭雨秒走开，砸到近战或坦克脚下就带首领挪位。", "Step out of Rain of Arrows as soon as it appears. If it lands on melee or the tank, move the boss.")},
    [1263738] = {3345, T("躲开喷吐毒池，给中瘴气要下水的队友留出空道。", "Avoid spit pools and leave an open path to the water.")},
    [15847] = {1084, T("全程站龙身两侧避龙尾，转头和落地后先确认朝向。", "Stand on the flank. Check the tail again after turns and landings.")},
    [21868] = {429, T("灰尘力场时非坦先退近战位，坦克背墙拉别卡治疗视野。", "Step away during Dust Field unless tanking. Check healer sight.")},
    [1258971] = {3344, T("中真菌感染先去外侧祛病区站定再喊解，别把蘑菇留走位线上。", "Move Mycosis to the edge, call ready, then dispel.")},
    [1271351] = {3341, T("月光印记跑去落点再秒驱，提前排好补驱。", "Move Lunar Mark to the drop point before dispelling. Assign backup.")},
    [1271352] = {3341, T("晦暗印记跑去场边再驱，别走出治疗视野。", "Move Umbral Mark to the drop point before dispelling. Stay in healer sight.")},
    [1289435] = {3346, T("按小队包干解诅咒并留替补，12 秒到期前必须清完。", "Assign decurse groups with backups. Each curse must go within 12 seconds.")},
    [1269546] = {3346, T("尖啸排好主断和补断，读条过半补断随时准备接手。", "Assign a primary and a backup kick for Shriek. The backup gets ready at half cast.")},
    [17274] = {477, T("留打断给炎爆术，主断被控或距离不够马上喊补断。", "Reserve a kick for Pyroblast. Call for backup if out of range.")},
    [15493] = {476, T("打断留给圣光术，提前排好补断别漏奶。", "Save a kick for Holy Light and plan backup.")},
}
-- Hits that say how to read a death, not how to play the mechanic. Both apps print the same
-- lines: the desktop has them as deathNotes (src/reviewRules.ts).
local notes = {
    -- The tick of the darkness over the whole raid. The guide's card is about leaving the barrage.
    [1293002] = {3490, T("暗影渐深叠其他伤害最容易减员，提前铺好持续治疗、残血开自保，赶在下一轮前抬稳团血。",
        "Check what overlapped with Deepening Shadows and plan sustained healing plus defensives before the next wave.")},
    -- It hurts the moment it lands. The line about dispelling would blame a dispel nobody missed.
    [1289435] = {3346, T("受折磨的心智上身瞬间就会出伤，先看点名前血量和减伤覆盖，刚点就倒不能据此断定漏驱。",
        "Tortured Mind deals damage immediately on application—check pre-hit health and raid mitigation first; an instant death does not establish a missed decurse.")},
}
-- A meter total has no target cast, so a count alone never says that one was
-- missed. These are the casts where the numbers can prove it.
local keys = {
    [3349] = {{"Dispels", 1269624, T("恶毒","Malignancy")}},
    [3346] = {
        {"Interrupts", 1269546, T("尖啸","Shriek")},
        {"Dispels", 1289435, T("解诅咒","Decurse")},
    },
    [3341] = {{"Dispels", 1271351, T("月光 / 晦暗印记","Lunar / Umbral Mark"),
        T("印记到位后再驱散，约好顺序与补位。", "Dispel marks in position. Assign order and backup.")}},
    [3344] = {{"Dispels", 1258971, T("真菌感染","Mycosis")}},
    [477]  = {{"Interrupts", 17274, T("炎爆术","Pyroblast")}},
    [3410] = {{"Interrupts", 8398, T("连发寒冰箭","Frostbolt Volley")}},
}
-- The answer to the damage of one spell: ours first, then the guide's card that lists it. The
-- guide explains its mechanics in Chinese and English only.
function F.advice(s, spell)
    if not spell or spell == 0 then return end
    for _, set in ipairs({notes, spells}) do
        local rule = set[spell]
        if rule and s.encounter == rule[1] then return rule[2] end
    end
    local boss = (F.zh or F.locale == "enUS") and F.bossFor(s)
    return boss and boss.advice and boss.advice[spell] or nil
end
-- Health right after an event of a recap, which gives the health at the moment of the event.
local function after(e)
    if not e or not e.hp then return end
    if e.heal then return e.hp+(e.amount or 0) end
    return e.fatal and 0 or math.max(0, e.hp-(e.amount or 0))
end
F.healthAfter = after
-- What healing put back between an event and the one before it.
function F.regained(list, i)
    local e, prior = list[i], after(list[i+1])
    return e.hp and prior and e.hp > prior and e.hp-prior or nil
end
-- Plain hits have no spell to answer. What helps a tank is how fast it went from good health to
-- none, and whether any healing arrived on the way. Without the health at every step nobody knows.
local function beaten(row)
    local list = row.entries or {}
    local n, taken, healed, unsure, first = 0, 0, 0, false, nil
    local gap, blind = 0, false
    for i, e in ipairs(list) do
        blind = blind or not e.hp
        -- What came in before the first of these hits does not lie between them.
        if e.hit and e.amount then n, taken, healed, unsure, first, gap = n+1, taken+e.amount, healed+gap, blind, e, 0 end
        if (e.share or 0) >= .85 then break end
        gap = gap+(F.regained(list, i) or 0)+(e.heal and e.amount or 0)
    end
    if n == 0 then return end
    if n == 1 then
        return row.top and string.format(T("最后一击 %s，占生命上限的 %d%%。", "The last hit took %s, %d%% of maximum health."),
            F.whole(taken), math.floor(100*taken/row.top+.5)) or nil
    end
    if not first.delta then return end
    local span = string.format("%.1f", first.delta)
    if unsure then
        return string.format(T("受击 %d 次，共 %s，历时 %s 秒。", "%d hits for %s within %s s."), n, F.whole(taken), span)
    elseif healed == 0 then
        return string.format(T("受击 %d 次，共 %s，历时 %s 秒，期间没有治疗。", "%d hits for %s within %s s and no healing in between."), n, F.whole(taken), span)
    end
    return string.format(T("受击 %d 次，共 %s，历时 %s 秒，期间治疗 %s。", "%d hits for %s within %s s, with %s healed in between."), n, F.whole(taken), span, F.whole(healed))
end
-- What to take from one death. Only the answer to a spell is worth sending to a group: "own" is
-- a fact about this member alone.
function F.lesson(s, row)
    local e = not row.unconfirmed and row.lastHit
    if not e then return end
    local advice = F.advice(s, e.spell)
    if advice then return advice end
    if e.melee or e.spell == 6603 then return beaten(row), true end
end
-- A cast that hurt you, or that shows in a death, was not stopped.
local function landed(s, id)
    for _, row in ipairs(s.stats.Deaths.rows) do
        for _, e in ipairs(row.entries or {}) do
            if e.hit and e.spell == id then return true end
        end
    end
    for _, row in ipairs(s.stats.DamageTaken.rows) do
        if row.mine then
            for _, e in ipairs(F.details(s, "DamageTaken", row)) do
                if e.spell == id then return true end
            end
        end
    end
    return false
end
function F.alarms(s)
    local list = {}
    for _, plan in ipairs(keys[s.encounter] or {}) do
        local key, id = plan[1], plan[2]
        local data, note = s.stats[key], nil
        if key == "Interrupts" then
            note = landed(s, id) and T("没有断住","Got through") or nil
        elseif data.known and not data.partial and data.total == 0 and (s.duration or 0) >= 60 and F.hasMeterRows(s) then
            note = T("驱散 0 次","0 dispels")
        end
        if note then
            local _, icon = F.spell(id)
            list[#list+1] = {key=key, spell=id, icon=icon, name=plan[3], note=note, advice=plan[4] or spells[id][2]}
        end
    end
    return list
end
local function cluster(s, deaths)
    local need = math.max(2, math.ceil((s.size or s.people or 0) * .15))
    for i, start in ipairs(deaths) do
        if not start.time then break end
        local members, used = {}, {}
        for j = i, #deaths do
            local d = deaths[j]
            if not d.time or d.time - start.time > 8 then break end
            -- The client no longer says who somebody is that left. The death still counts.
            local who = d.person or d
            if not used[who] then members[#members+1], used[who] = d, true end
        end
        if #members >= need then return members end
    end
    return {}
end
function F.review(s)
    local falls = {}
    for _, row in ipairs(s.stats.Deaths.rows) do
        if not row.unconfirmed then falls[#falls+1] = row end
    end
    local group = s.result == "wipe" and cluster(s, falls) or {}
    local groups, top, second = {}, 0, 0
    -- Without a time nobody can be called the first.
    local review = {group = group, first = falls[1] and falls[1].time and falls[1] or nil, only = #falls == 1, deaths = #falls, before = 0}
    s.review = review
    -- Who fell before the collapse began. Their deaths may well be what brought it on. Somebody
    -- who was raised and fell again is still one person.
    local early = {}
    for _, d in ipairs(falls) do
        local who = d.person or d
        if group[1] and d.time and d.time < group[1].time and not early[who] then
            review.before, early[who] = review.before + 1, true
        end
    end
    for _, d in ipairs(group) do
        local e = d.lastHit
        if e and e.spell and e.spell > 0 and e.spell ~= 6603 then
            groups[e.spell] = (groups[e.spell] or 0) + 1
            if groups[e.spell] > top then
                top, review.common = groups[e.spell], e
            end
        end
    end
    for id, count in pairs(groups) do
        if review.common.spell ~= id then second = math.max(count, second) end
    end
    if top < 2 or top <= second then review.common = nil else review.count = top end
end
-- The colour of the verdict. Green only when it is certain that nobody died.
function F.tone(s)
    local deaths = s.stats.Deaths
    if #s.review.group > 0 then return "red" end
    return deaths.known and not deaths.partial and #deaths.rows == 0 and "green" or "gold"
end
-- What the numbers say about the deaths, in parts, so that every page can lay them out its own
-- way: "when" (01:17–01:21), "count" (3 人阵亡), "cause" (3 人死于 星辰坠落) with the hit it names
-- and the words around that name ("lead", "tail"), "earlier" (此前 2 人阵亡 · 最早 00:50), and
-- "advice", the answer to that hit. No part holds a member's name, except "who" for a death that
-- stands alone. The facts come from a report or from the saved record of a pull.
local function verdict(f, place)
    local v = {tone=f.tone, hit=f.hit}
    if f.group then
        local from, to = F.time(f.from), F.time(f.to)
        v.when = (from == to or not f.to) and from or from .. "–" .. to
        v.count = string.format(T("%d 人阵亡", "%d died"), f.group)
        if (f.before or 0) > 0 then
            v.earlier = string.format(f.before == 1 and T("此前 %d 人阵亡 · %s", "%d died before · %s")
                or T("此前 %d 人阵亡 · 最早 %s", "%d died before · first at %s"), f.before, F.time(f.first))
        end
        if f.hit then
            local form = T("%d 人死于 %s", "%d to %s")
            local lead, tail = form:match("^(.-)%s*%%s(.*)$")
            v.cause = string.format(form, f.hits, f.hit.name)
            -- An icon stands in front of the name, so it needs no quotation marks.
            v.lead, v.tail = string.format(lead:gsub("«$", ""), f.hits), (tail:gsub("^»", ""))
        end
    elseif f.first then
        v.when = F.time(f.first)
        v.count = f.deaths == 1 and T("1 人阵亡", "1 died") or T("最先阵亡", "First death")
        v.who, v.cause = f.who, f.hit and f.hit.name or nil
    elseif f.pending then
        v.count = string.format(T("%d 条阵亡记录待核实", "Unconfirmed deaths: %d"), f.pending)
    elseif f.unsure then
        v.count = T("阵亡记录不完整", "Death data incomplete")
    else
        v.count = T("无人阵亡", "No deaths")
    end
    v.advice = v.hit and F.advice(place, v.hit.spell) or nil
    return v
end
function F.verdict(s)
    local r, deaths = s.review, s.stats.Deaths
    local group, first = r.group, r.first
    local f = {tone=F.tone(s), deaths=r.deaths, pending=deaths.pending, unsure=not deaths.known or deaths.partial,
        first=first and first.time, who=first, hit=first and first.lastHit}
    if #group > 0 then
        f.group, f.from, f.to, f.before = #group, group[1].time, group[#group].time, r.before
        f.hit, f.hits = r.common, r.count
    end
    return verdict(f, s)
end
-- The same from a pull whose report may be gone. Nothing when nobody could read its deaths.
function F.recall(r)
    if not r.deaths then return end
    local id = r.group and r.cause or not r.group and r.spell or nil
    local name, icon
    if id then name, icon = F.spell(id, nil, id == 6603) end
    return verdict({tone=r.group and "red" or r.deaths == 0 and not r.pending and "green" or "gold", deaths=r.deaths, first=r.first,
        pending=r.pending, unsure=r.deaths > 0,
        group=r.group, from=r.fell, to=r.till, before=r.before, hits=r.hits,
        hit=id and {spell=id, name=name, icon=icon} or nil}, r)
end
