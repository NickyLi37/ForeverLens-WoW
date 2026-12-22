local _, F = ...
if not F.active then return end
local T = F.T
-- These are next-pull checks, not assertions that a cast was missed.
local spells = {
    [1269532] = {3349, T("同化水池会给首领回血。先离开水池，坦克带首领挪开。实际回血量请核对战斗日志。", "Leave Assimilation pools and move the boss. Check the combat log for actual healing.")},
    [1269877] = {3349, T("看清冲锋落点，趁读条的 3 秒撤出 15 码，砸完再回去。", "Move 15 yards from the charge during the 3-second cast. Return after the slam.")},
    [1269624] = {3349, T("恶毒约每 3 秒跳一次。中毒就报位置，尽量在下一跳前解掉。", "Call for a poison cure and stay in range. Try to cleanse before the next tick in about 3 seconds.")},
    [1269603] = {3349, T("重度撕裂让治疗效果减半。中了就换坦，换下的坦克也要补血。", "Swap tanks on Dire Laceration. Keep healing the off-tank through the bleed.")},
    [18435] = {1084, T("低沉咆哮前站到龙身侧面。恐惧期间火息术就可能开始读条。", "Stay on the flank before Bellowing Roar. Flame Breath can start during fear.")},
    [1297588] = {1084, T("看奥妮克希亚面朝哪边，沿飞行路线的两侧躲开深呼吸。", "Check Onyxia’s facing and move to either side of her flight path.")},
    [1294728] = {3341, T("星辰坠落锁定落点后全团同向挪开，并核对印记驱散与移动限制。", "Move together once Starfall locks, and check marks or movement restrictions.")},
    [1297898] = {3487, T("先靠中场集中，首领传送到墙边后全团跑向对面墙，切勿穿过影像。", "Regroup near center; when the boss teleports to a wall, run to the opposite wall without crossing images.")},
    [1297905] = {3487, T("核对推进路线，绕开残留的溢出法力池，给下一轮留出通道。", "Review the route, avoid lingering mana pools, and keep a lane clear for the next advance.")},
    [1305343] = {3490, T("暗影弹幕后会留下暗影之池，沿外圈移动，留出退路。", "Keep moving along the edge to avoid the pools left by Shadow Barrage.")},
    [1310753] = {3490, T("被光线追就往空地带，别横穿人群。先看是否被暗影之池堵路。", "Kite the beam into open space away from the group. Check if pools blocked the exit.")},
    [1304936] = {3491, T("寒冷风暴一开始就跑到 20 码外，别等暴怒打击读完。", "Move beyond 20 yards as Frigid Squall begins, before Furious Smash lands.")},
    [1295641] = {3487, T("影像落位就换边，留意宝珠或法力池有没有挡路。", "Move as the images land. Check for orbs or pools in the way.")},
    [1305053] = {3490, T("首领闪过来就沿约定方向跑出弹幕，再集合引下一轮。", "Step out of Shadow Barrage after the blink. Regroup for the next one.")},
    [1313148] = {3339, T("混沌烙印往场边带，其他人绕开新留下的火。", "Take Chaos Brand to the edge and stay off the fresh fire.")},
    [1271394] = {3410, T("脚下出暴风雪立刻走开。先确认是否被冰环定身，再核对驱散与解控。", "Step out of Blizzard right away. Check for Frost Nova roots and dispels before blaming movement.")},
    [8398] = {3410, T("安排轮流打断连发寒冰箭；近战被定身或躲暴风雪时由远程补断。", "Rotate kicks on Frostbolt Volley; ranged cover melee during roots or Blizzard.")},
    [1302846] = {3491, T("雪球飞出后离开落点，避免交叉走位，保持治疗视野。", "Leave snowball impacts without crossing paths. Stay in healer sight.")},
    [1272606] = {3340, T("箭雨第一跳后马上移出，必要时由坦克带离首领。", "Move after the first Rain of Arrows tick. Reposition the boss if needed.")},
    [1263738] = {3345, T("避开喷吐残留区，给需要入水的队友留出通道。", "Avoid spit pools and leave an open path to the water.")},
    [15847] = {1084, T("龙尾扫击前站在侧面，转头和落地后重看朝向。", "Stand on the flank. Check the tail again after turns and landings.")},
    [21868] = {429, T("灰尘力场期间非坦克离开近战区，坦克确认治疗视野。", "Step away during Dust Field unless tanking. Check healer sight.")},
    [1258971] = {3344, T("点名者到外侧报到位后再驱散，给转场预留通道。", "Move Mycosis to the edge, call ready, then dispel.")},
    [1271351] = {3341, T("月光印记到指定位置再驱散，提前约定补驱。", "Move Lunar Mark to the drop point before dispelling. Assign backup.")},
    [1271352] = {3341, T("晦暗印记到位后再驱散，核对顺序和治疗视野。", "Drop Umbral Mark before dispelling. Check order and healer sight.")},
    [1289435] = {3346, T("按小队分工解诅咒并安排补位，核对是否在 12 秒到期前解除。", "Assign decurse groups with backups and verify curses were removed before expiring.")},
    [1269546] = {3346, T("为尖啸排主断和补断，过半时让补位准备接手。", "Assign primary and backup kicks for Shriek. Check at half cast.")},
    [17274] = {477, T("留打断给炎爆术，主断受控或距离不够时让补断接手。", "Reserve a kick for Pyroblast. Call for backup if out of range.")},
    [15493] = {476, T("留打断给圣光术，提前分好补位。", "Save a kick for Holy Light and plan backup.")},
}
-- Aggregate meter counts have no target cast or assignment. A checklist
-- points to a spell ID to look up, never to the person who "should" have acted.
local checks = {
    [3349] = {{"Dispels",1269624,T("恶毒","Malignancy")}},
    [3346] = {
        {"Interrupts",1269546,T("尖啸","Shriek")},
        {"Dispels",1289435,T("解诅咒","Decurse")},
    },
    [3341] = {{"Dispels",1271351,T("月光 / 晦暗印记","Lunar / Umbral Mark"),1271352}},
    [3344] = {{"Dispels",1258971,T("真菌感染","Mycosis")}},
    [476]  = {{"Interrupts",15493,T("圣光术","Holy Light")}},
    [477]  = {{"Interrupts",17274,T("炎爆术","Pyroblast")}},
    [3410] = {{"Interrupts",8398,T("连发寒冰箭","Frostbolt Volley")}},
}
local function addChecks(s, review)
    for _, plan in ipairs(checks[s.encounter] or {}) do
        local key, id, name = plan[1], plan[2], plan[3]
        local data = s.stats[key]
        if data then
            local _, icon = F.spell(id)
            local ids = "#" .. id .. (plan[4] and (" / #" .. plan[4]) or "")
            local label = key == "Interrupts" and T("复核打断", "Check interrupts") or T("复核驱散", "Check dispels")
            local row = {check=true, label=label, icon=icon, amount=data.total, entries=data.rows}
            local action = spells[id][2]
            if plan[4] then
                action = T("印记到位后再驱散，约好顺序与补位。", "Dispel marks in position. Assign order and backup.")
            end
            review.checkIndex = review.checkIndex or #review.rows+1
            review.rows[#review.rows+1] = {row=row, key=key, name=name, ids=ids,
                spells={id, plan[4]},
                count=data.known and not data.partial and data.total or nil,
                advice=action, label=label}
        end
    end
end
function F.advice(s, spell)
    local rule = spells[spell or 0]
    if rule and s.encounter == rule[1] then return rule[2] end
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
    local review = {group = group, first = falls[1], rows = {}}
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
    for _, d in ipairs(falls) do
        local why = d.lastHit and F.advice(s, d.lastHit.spell)
        review.rows[#review.rows+1] = {key = "Deaths", row = d, advice = why}
    end
    addChecks(s, review)
    for _, row in ipairs(s.stats.AvoidableDamageTaken.rows) do
        local first = row.entries and row.entries[1]
        local tip = first and F.advice(s, first.spell)
        review.rows[#review.rows+1] = {key = "AvoidableDamageTaken", row = row, advice = tip}
    end
end
function F.headline(s)
    if not s or not s.review then return T("等待客户端提供战后统计", "Waiting for post-combat data") end
    local r = s.review
    if #r.group > 0 then
        local at, n = F.time(r.group[1].time), #r.group
        local label = at .. "   " .. n .. T(" 人在 8 秒内阵亡", " deaths in 8s")
        if r.common then
            return label .. "\n" .. r.count .. T(" 人最后受到的伤害来自", " last hit by ") .. r.common.name
        end
        return label .. T("\n最后受到的伤害来源各异或不明", "\nLast hits differ or are unknown")
    end
    if r.first then
        return F.time(r.first.time) .. T(" 首条阵亡记录 · ", " First death · ") .. F.displayName(s,r.first)
            .. (r.first.lastHit and " · " .. r.first.lastHit.name or "")
    end
    if #s.stats.AvoidableDamageTaken.rows > 0 then return T("有可规避伤害，点击成员查看来源", "Select a member to review avoidable damage") end
    if s.stats.Deaths.pending then
        return s.stats.Deaths.pending .. T(" 条阵亡记录待核实，请打开「阵亡」查看详情。"," unconfirmed. Open Deaths to inspect the records.")
    end
    if not s.stats.Deaths.known or s.stats.Deaths.partial then
        return T("阵亡记录不完整，建议核对完整的战斗日志。", "Death data incomplete. Check the full combat log.")
    end
    if r.checkIndex then return T("暂无减员线索，可按分工复核关键打断与驱散。", "No death clues. Check key interrupt and dispel assignments.") end
    return T("本场未发现可确认的阵亡或可规避伤害线索。", "No confirmed deaths or avoidable damage clues.")
end
-- The native meter exposes total amounts, not attempts at a mechanic. Compare
-- compatible denominators only. A recap can include several ticks of one cast.
function F.impact(s, key, row)
    if not row or row.check or row.unconfirmed then return end
    if key=="Deaths" then
        local last=row.lastHit
        if not last or not last.fatal or not last.spell or last.spell==0 then return end
        local n=0
        for _,h in ipairs(row.entries or {}) do
            if h.hit and h.delta and h.delta>=0 and h.delta<=5 and h.spell==last.spell then n=n+1 end
        end
        if n>1 then
            return T("倒地前 5 秒，同技能命中 ","Last 5s, same spell hit ") .. n ..
                T(" 次，可能含持续伤害。"," times, including possible ticks."), T("5 秒 ","5s ") .. n .. T(" 次"," hits")
        end
    elseif key=="AvoidableDamageTaken" and row.amount and row.amount>0 then
        local data=s.stats.AvoidableDamageTaken
        if not data.known or data.partial or data.total<row.amount then return end
        local percent=string.format("%.1f%%",row.amount/data.total*100)
        local line=T("占全队可规避伤害 ","Share of party avoidable damage ") .. percent
        local taken=s.stats.DamageTaken
        if row.person and taken and taken.known and not taken.partial then
            local value
            for _,r in ipairs(taken.rows) do
                if r.person==row.person then
                    if value then value=nil;break end
                    value=r.amount
                end
            end
            if value and value>=row.amount then
                line=line .. T("  ·  占个人承伤 ","  ·  Of own damage taken ") .. string.format("%.1f%%",row.amount/value*100)
            end
        end
        return line,T("全队占比 ","Team share ") .. percent
    end
end
function F.tip(s, entry)
    if entry and entry.advice then return entry.advice end
    if entry and entry.key == "AvoidableDamageTaken" then
        local first = entry.row.entries and entry.row.entries[1]
        return F.advice(s, first and first.spell) or T("客户端标注为可规避伤害。请结合站位、分摊分工和当时的受控状态判断。", "Flagged avoidable by the game. Verify positioning, soak assignments, and crowd control.")
    end
    local tip = s.review.common and F.advice(s, s.review.common.spell)
    if tip then return tip end
    if s.encounter == 3346 then return spells[1269546][2] .. T(" 是否漏断需查原始日志。", " Check the log for missed casts.") end
    if s.encounter == 477 then return spells[17274][2] end
    if s.encounter == 476 then return spells[15493][2] end
    return T("建议从首名成员阵亡前 5 秒查起，核对减伤覆盖、治疗视野与技能重叠。", "Start from the 5s before the first death and check mitigation, line of sight, and overlaps.")
end
