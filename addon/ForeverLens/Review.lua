local _, F = ...
if not F.active then return end
local T = F.T
-- How to answer one spell in one fight. Shown only beside that very spell.
local spells = {
    [1269532] = {3349, T("同化水池会给首领回血。先离开水池，坦克带首领挪开。", "Assimilation pools heal the boss. Leave them and move the boss out.")},
    [1269877] = {3349, T("看清冲锋落点，趁读条的 3 秒撤出 15 码，砸完再回去。", "Move 15 yards from the charge during the 3-second cast. Return after the slam.")},
    [1269624] = {3349, T("恶毒约每 3 秒跳一次。中毒就报位置，尽量在下一跳前解掉。", "Call for a poison cure and stay in range. Try to cleanse before the next tick in about 3 seconds.")},
    [1269603] = {3349, T("重度撕裂让治疗效果减半。中了就换坦，换下的坦克也要补血。", "Swap tanks on Dire Laceration. Keep healing the off-tank through the bleed.")},
    [18435] = {1084, T("低沉咆哮前站到龙身侧面。恐惧期间火息术就可能开始读条。", "Stay on the flank before Bellowing Roar. Flame Breath can start during fear.")},
    [1297588] = {1084, T("看奥妮克希亚面朝哪边，沿飞行路线的两侧躲开深呼吸。", "Check Onyxia’s facing and move to either side of her flight path.")},
    [1294728] = {3341, T("星辰坠落锁定落点后，全团朝同一侧挪开。", "Once Starfall locks its targets, everyone moves to the same side.")},
    [1297898] = {3487, T("先靠中场集中，首领传送到墙边后全团跑向对面墙，切勿穿过影像。", "Regroup near center; when the boss teleports to a wall, run to the opposite wall without crossing images.")},
    [1297905] = {3487, T("绕开残留的溢出法力池，给下一轮推进留出通道。", "Stay out of lingering mana pools and keep a lane clear for the next advance.")},
    [1305343] = {3490, T("暗影弹幕后会留下暗影之池，沿外圈移动，留出退路。", "Keep moving along the edge to avoid the pools left by Shadow Barrage.")},
    [1310753] = {3490, T("被光线追就往空地带，别横穿人群，也别踩进暗影之池。", "Kite the beam into open space, away from the group and clear of pools.")},
    [1304936] = {3491, T("寒冷风暴一开始就跑到 20 码外，别等暴怒打击读完。", "Move beyond 20 yards as Frigid Squall begins, before Furious Smash lands.")},
    [1295641] = {3487, T("影像落位就换边，留意宝珠或法力池有没有挡路。", "Move as the images land. Check for orbs or pools in the way.")},
    [1305053] = {3490, T("首领闪过来就沿约定方向跑出弹幕，再集合引下一轮。", "Step out of Shadow Barrage after the blink. Regroup for the next one.")},
    [1313148] = {3339, T("混沌烙印往场边带，其他人绕开新留下的火。", "Take Chaos Brand to the edge and stay off the fresh fire.")},
    [1271394] = {3410, T("脚下出暴风雪立刻走开。被冰霜新星定身的人先驱散。", "Step out of Blizzard right away. Dispel players rooted by Frost Nova first.")},
    [8398] = {3410, T("安排轮流打断连发寒冰箭；近战被定身或躲暴风雪时由远程补断。", "Rotate kicks on Frostbolt Volley; ranged cover melee during roots or Blizzard.")},
    [1302846] = {3491, T("雪球飞出后离开落点，避免交叉走位，保持治疗视野。", "Leave snowball impacts without crossing paths. Stay in healer sight.")},
    [1272606] = {3340, T("箭雨第一跳后马上移出，必要时由坦克带离首领。", "Move after the first Rain of Arrows tick. Reposition the boss if needed.")},
    [1263738] = {3345, T("避开喷吐残留区，给需要入水的队友留出通道。", "Avoid spit pools and leave an open path to the water.")},
    [15847] = {1084, T("龙尾扫击前站在侧面，转头和落地后重看朝向。", "Stand on the flank. Check the tail again after turns and landings.")},
    [21868] = {429, T("灰尘力场期间非坦克离开近战区，坦克确认治疗视野。", "Step away during Dust Field unless tanking. Check healer sight.")},
    [1258971] = {3344, T("点名者到外侧报到位后再驱散，给转场预留通道。", "Move Mycosis to the edge, call ready, then dispel.")},
    [1271351] = {3341, T("月光印记到指定位置再驱散，提前约定补驱。", "Move Lunar Mark to the drop point before dispelling. Assign backup.")},
    [1271352] = {3341, T("晦暗印记到位后再驱散，留在治疗视野内。", "Move Umbral Mark to the drop point before dispelling. Stay in healer sight.")},
    [1289435] = {3346, T("按小队分工解诅咒并安排补位，12 秒到期前要解掉。", "Assign decurse groups with backups. Each curse must go within 12 seconds.")},
    [1269546] = {3346, T("为尖啸排主断和补断，过半时让补位准备接手。", "Assign a primary and a backup kick for Shriek. The backup gets ready at half cast.")},
    [17274] = {477, T("留打断给炎爆术，主断受控或距离不够时让补断接手。", "Reserve a kick for Pyroblast. Call for backup if out of range.")},
    [15493] = {476, T("留打断给圣光术，提前分好补位。", "Save a kick for Holy Light and plan backup.")},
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
-- The answer to one spell: ours first, then the guide's for the same spell.
-- The guide explains its mechanics in Chinese and English only.
function F.advice(s, spell)
    if not spell or spell == 0 then return end
    local rule = spells[spell]
    if rule and s.encounter == rule[1] then return rule[2] end
    local boss = (F.zh or F.locale == "enUS") and F.bossFor(s)
    -- The report can explain the hit before the optional journal is loaded.
    if boss and boss.advice and boss.advice[spell] then return boss.advice[spell] end
    for _, m in ipairs(boss and boss.mechanics or {}) do
        if m.spell == spell then return m.how end
    end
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
            if d.person and not used[d.person] then
                members[#members+1], used[d.person] = d, true
            end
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
    local review = {group = group, first = falls[1] and falls[1].time and falls[1] or nil, only = #falls == 1}
    s.review = review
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
-- The colour beside the headline. Green only when it is certain that nobody died.
function F.tone(s)
    local deaths = s.stats.Deaths
    if #s.review.group > 0 then return "red" end
    return deaths.known and not deaths.partial and #deaths.rows == 0 and "green" or "gold"
end
function F.headline(s)
    local r, deaths = s.review, s.stats.Deaths
    if #r.group > 0 then
        local label = F.time(r.group[1].time) .. "   " .. #r.group .. T(" 人在 8 秒内阵亡", " deaths in 8s")
        return r.common and label .. "\n" .. r.count .. T(" 人死于", " killed by ") .. r.common.name or label
    end
    if r.first then
        return F.time(r.first.time) .. (r.only and T(" 阵亡", " · Died") .. " · " or T(" 最先阵亡 · ", " First death · ")) .. F.displayName(s, r.first)
            .. (r.first.lastHit and " · " .. r.first.lastHit.name or "")
    end
    if deaths.pending then return string.format(T("%d 条阵亡记录待核实", "Unconfirmed deaths: %d"), deaths.pending) end
    if not deaths.known or deaths.partial then return T("阵亡记录不完整", "Death data incomplete") end
    return T("无人阵亡", "No deaths")
end
