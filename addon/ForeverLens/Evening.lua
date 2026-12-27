-- The fights of an evening as a page of its own. At the left every boss with a block for each
-- attempt, at the right the attempts at the chosen boss side by side and what the chosen one came
-- to. The attempts are the saved pulls (Pulls.lua), so they outlive a reload and the client's own
-- list. A report opens as long as the client or this login still has its numbers.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
-- A page that lists the fights is drawn again when their names and lengths change.
local page = {title=T("战斗列表","Fight list"), lists=true}
F.pages.evening = page
local modes = {T("全部","All"), T("只看首领","Bosses"), T("只看未击杀","Wipes")}
local empty = {T("还没有战斗记录","No fights yet"), T("没有首领战","No boss fights"), T("没有未击杀的场次","No wipes")}
local gone = T("游戏已清掉这一场的统计，战报打不开了。","The game has cleared the numbers of this fight.")
local other = T("其他首领战","Other boss fights")
-- The list and the panel beside it. Rows begin ten units before the edge of the text.
local top, tall, wide, foot = 36, 417, 412, 458
local side, room, line = 416, 404, 35
local blocks, bossRows, smallRows, fightRows = 12, 7, 15, 7
-- What the reader chose. Everything but the filter begins anew when the page is opened.
local state = {mode=1}

-- A segment whose every table is empty or unreadable is not worth opening.
local function readable(snap)
    for _, meta in ipairs(snap and snap.stats and F.metrics or {}) do
        local data = snap.stats[meta.key]
        if data and data.known and (#data.rows > 0 or (data.total or 0) > 0) then return true end
    end
    return false
end
local function fresh(item)
    local snap = item.id and F.cache[item.id]
    return snap and not snap.dirty and snap or nil
end
-- Read it before leaving the list. A fight that cannot be read keeps the list open and says so;
-- the next refresh may try again.
local function read(item)
    local snap = fresh(item) or (not F.hint and F.snapshot(item)) or nil
    if not readable(snap) then
        item.unreadable, F.cache[item.id], state.warning = true, nil, true
        return false
    end
    F.cache[item.id] = snap
    return true
end
-- While the meter is unavailable, only what was already read can be opened.
local function open(index, tab)
    local item = index and F.history[index]
    if not item or F.locked() or item.unreadable or item.id and F.hint and not fresh(item) then return end
    if item.id and not read(item) then F.draw(); return end
    ui.view = "report"
    F.select(index, tab or "Overview")
end

-- The evening's bosses, newest first, each with its attempts in the order they were made, and what
-- else the client lists. A boss fight without a saved pull stands among them without a number.
local function unsaved(item)
    local boss, snap = F.bossFor(item), fresh(item)
    local r = snap and F.pulls.facts(snap) or {}
    r.result, r.length, r.at, r.name = item.result, item.duration, item.id and F.seen[item.id] or nil, item.name
    r.encounter = boss and boss.encounter or item.encounter
    return r
end
local function gather()
    local tonight, bosses, others, groups, at, done = F.pulls.tonight(), {}, {}, {}, {}, {}
    local night = tonight[1] and tonight[1].n or 0
    for i, item in ipairs(F.history) do if item.pull then at[item.pull] = at[item.pull] or i end end
    local function add(r, index)
        if done[r] then return end
        done[r] = true
        if r.reset then others[#others+1] = index; return end
        local count, _, _, first = F.pulls.attempt(r.n)
        night = first or night
        local boss, name = F.pulls.boss(r)
        local key = night .. "/" .. (r.encounter or F.segmentKey(name))
        local b = groups[key]
        if not b then
            b = {key=key, boss=boss, name=name, fights={}}
            groups[key], bosses[#bosses+1] = b, b
        end
        if r.result == "kill" then b.kill = b.kill or r elseif r.result == "wipe" then b.wiped = true end
        b.item = b.item or index and F.history[index]
        table.insert(b.fights, 1, {r=r, id=r.n or index and tostring(F.history[index].id), index=index, count=count})
    end
    local last = #tonight
    for index, item in ipairs(F.history) do
        local r = F.pulls.find(item.pull)
        if r then
            -- What the client has lost between this fight and the newer one.
            while last > 0 and tonight[last].n >= r.n do add(tonight[last], at[tonight[last].n]); last = last-1 end
            add(r, index)
        elseif F.bossFor(item) or item.result or item.boss then add(unsaved(item), index)
        else others[#others+1] = index end
    end
    while last > 0 do add(tonight[last], at[tonight[last].n]); last = last-1 end
    return bosses, others
end
local function place(b) return b.boss and b.boss.zone.name or other end
-- What the filter leaves, as the lines of the list. Names of instances stand over their bosses
-- only when there is more than one, or a boss that nobody can place.
local function lineup(bosses, others)
    local shown, lines, total, several, zone = {}, {}, 0, false, nil
    for _, b in ipairs(state.native and {} or bosses) do
        b.shown = b.fights
        if state.mode == 3 then
            b.shown = {}
            for _, a in ipairs(b.fights) do if a.r.result == "wipe" then b.shown[#b.shown+1] = a end end
        end
        if #b.shown > 0 then shown[#shown+1] = b end
    end
    for _, b in ipairs(shown) do several = several or not b.boss or place(b) ~= place(shown[1]) end
    for _, b in ipairs(shown) do
        if several and place(b) ~= zone then
            zone = place(b)
            lines[#lines+1] = {tall=26, heading=zone}
        end
        lines[#lines+1], total = {tall=58, boss=b}, total+#b.shown
    end
    local rest = {}
    -- Real segments in their own order, whatever the filter hid and whether or not they have a name.
    if state.native then for i, item in ipairs(F.history) do if item.id then rest[#rest+1] = i end end
    elseif state.mode == 1 then rest = others end
    if #rest > 0 and #shown > 0 then lines[#lines+1] = {tall=40, fold=#rest} end
    for _, index in ipairs((state.unfolded or #shown == 0) and rest or {}) do lines[#lines+1] = {tall=28, index=index} end
    return shown, lines, total+#rest
end
-- What was clicked, else the fight in the report, else the newest one.
local function chosen(shown)
    local boss, fight
    for _, b in ipairs(shown) do
        for _, a in ipairs(b.shown) do
            local mine = state.boss == b.key and a.id == state.fight
            if mine or not state.boss and not F.demo and a.index and a.index == F.index then boss, fight = b, a end
        end
        if state.boss == b.key then boss = b end
    end
    boss = boss or shown[1]
    return boss, fight or boss and boss.shown[#boss.shown] or nil
end
-- The first click shows an attempt, a second one on the same opens its report. A fight that nobody
-- has looked at yet is read now, for the deaths it is told by.
local function choose(b, a)
    local v = page.frame
    if a and v.fight and a.id == v.fight.id and b.key == v.boss.key then open(a.index); return end
    state.boss, state.fight = b.key, a and a.id
    a = a or b.shown[#b.shown]
    local item = a.index and F.history[a.index]
    if item and item.id and not a.r.deaths and not item.unreadable and not F.hint and not F.locked() then read(item) end
    F.draw()
end

-- "开怪 %d 次" with the figure set apart from the words.
local function figure(parts, form, value, key, gap)
    local before, after = form:match("^(.-)%s*%%d%s*(.-)$")
    if before ~= "" then parts[#parts+1] = {before, "muted", sink=2, gap=gap} end
    parts[#parts+1] = {tostring(value), key, 19, gap=before ~= "" and 5 or gap}
    if after ~= "" then parts[#parts+1] = {after, "muted", sink=2, gap=5} end
end
local function summary(v, bosses)
    local killed, alive, pulls, seconds, parts = 0, 0, 0, 0, {}
    for _, b in ipairs(bosses) do
        if b.kill then killed = killed+1 elseif b.wiped then alive = alive+1 end
        pulls = pulls+#b.fights
        for _, a in ipairs(b.fights) do seconds = seconds+(a.r.length or 0) end
    end
    if pulls > 0 then
        parts[1] = {T("首领","Bosses"), "muted", sink=2, drop=1}
        figure(parts, T("已击杀 %d","Killed: %d"), killed, killed > 0 and "green" or "muted", 8)
        parts[#parts+1] = {"·", "faint", sink=2, gap=8}
        figure(parts, T("未击杀 %d","Not killed: %d"), alive, alive > 0 and "red" or "muted", 8)
        figure(parts, T("开怪 %d 次","Attempts: %d"), pulls, "text", 24)
        local from = #parts+1
        figure(parts, T("首领战 %d 分钟","Boss fights: %d min"), math.max(1, math.floor(seconds/60+.5)), "text", 24)
        for i = from, #parts do parts[i].drop = 2 end
    end
    v.summary:Set({parts}, v.reload.left-12)
end

local function named(a)
    return a.count and string.format(T("第 %d 次","Attempt %d"), a.count) .. (a.r.at and "  ·  " or "") or ""
end
local function said(r)
    if r.result then return F.outcome(r) end
    return "—", "faint"
end
local function block(b, i)
    local m = K.button(b, 0, 28, 18, 22, "", function(m) choose(b.boss, m.fight) end, nil, "plain")
    m.rim = K.round(m, 2, 4, 14, 14, "red", "BORDER")
    m.bed = K.round(m, 3, 5, 12, 12, "ground", "BORDER")
    if m.bed.SetDrawLayer then m.bed:SetDrawLayer("BORDER", 1) end
    m.check = K.glyph(m, "check", 4, 6, 10, "ground")
    b.blocks[i] = m
end
local function bossRow(v, i)
    local b
    b = K.button(v.list, 0, 0, wide, 56, "", function() choose(b.boss) end, nil, "plain")
    b.chosen = K.plate(b, 0, 0, wide, 56, 4)
    b.chosen:Paint("pick", "accent", 1, .45)
    b.face = K.icon(b, 10, 9, 38)
    b.name = K.elide(K.text(b, 58, 6, 10, 22, "", 14))
    b.check = K.glyph(b, "check", 0, 11, 12, "green")
    b.outcome = K.flow(b, 200, 6, 178, 22, 2, 0, "RIGHT")
    b.tries = K.text(b, 200, 28, 178, 22, "", 12, "muted", "RIGHT")
    b.plus = K.text(b, 58, 28, 30, 22, "", 11, "muted")
    b.under = K.block(b, 0, 48, 14, 2, "text", "ARTWORK")
    b.arrow = K.glyph(b, "next", 388, 21, 14, "faint")
    b.blocks = {}
    for n = 1, blocks do block(b, n) end
    v.bosses[i] = b
end
local function paintBoss(v, b, boss)
    local here, shown = boss == v.boss, boss.shown
    b.boss = boss
    b.chosen:SetShown(here)
    K.tint(b.arrow, here and "accent" or "faint")
    b.face:Boss(boss.boss, boss.item)
    local result, tone = said(boss.kill or boss.wiped and {result="wipe"} or {})
    local parts = {{result, tone}}
    if boss.kill then parts[2] = {F.time(boss.kill.length), "secondary", gap=5} end
    local used = b.outcome:Set({parts})
    b.check:SetShown(boss.kill ~= nil)
    K.put(b.check, b, 378-used-16, 11)
    K.put(b.name, b, 58, 6, 378-used-(boss.kill and 26 or 10)-58, 22)
    b.name:SetText(boss.name)
    local tries = string.format(state.mode == 3 and T("未击杀 %d 次","Wipes: %d") or T("开怪 %d 次","Attempts: %d"), #shown)
    local span = K.measure(tries, 12)+2
    K.put(b.tries, b, 378-span, 28, span, 22)
    b.tries:SetText(tries)
    -- The oldest at the left. Those that find no room are counted before them.
    local free = 378-span-8-56
    local n = math.min(blocks, #shown, math.floor(free/18))
    if n < #shown then n = math.min(n, math.floor((free-24)/18)) end
    local x = n < #shown and 80 or 56
    b.plus:SetText(n < #shown and "+" .. #shown-n or "")
    b.under:Hide()
    for i, m in ipairs(b.blocks) do
        local a = i <= n and shown[#shown-n+i] or nil
        m:SetShown(a ~= nil)
        if a then
            local r, kill = a.r, a.r.result == "kill"
            m.fight = a
            K.put(m, b, x+(i-1)*18, 28)
            K.fill(m.rim, kill and "green" or r.result and "red" or "muted", kill and 1 or .7)
            -- Hollow: the result is known, the numbers are gone.
            m.bed:SetShown(not a.index)
            K.fill(m.bed, here and "pick" or "ground")
            m.check:SetShown(kill)
            K.tint(m.check, a.index and "ground" or "green")
            m.tip = named(a) .. (r.at or "") .. "\n" .. said(r) .. "  ·  " .. F.time(r.length) .. (a.index and "" or "\n" .. gone)
            if a == v.fight then
                b.under:Show()
                K.put(b.under, b, x+(i-1)*18+2, 48)
            end
        end
    end
end
-- The low rows: the name of an instance, the line that folds the other fights, and those fights.
local function smallRow(v, i)
    local b
    b = K.button(v.list, 0, 0, wide, 28, "", function()
        if b.line.index then open(b.line.index)
        elseif b.line.fold then state.unfolded = not state.unfolded; F.draw() end
    end, nil, "plain")
    b.chosen = K.round(b, 0, 0, wide, 28, "pick")
    b.face = K.icon(b, 19, 4, 20)
    b.swords = K.glyph(b, "swords", 21, 12, 16, "faint")
    b.name = K.elide(K.text(b, 58, 0, 200, 28, "", 12))
    b.length = K.text(b, 268, 0, 50, 28, "", 12, "muted", "RIGHT")
    b.clock = K.text(b, 326, 0, 52, 28, "", 12, "faint", "RIGHT")
    b.arrow = K.glyph(b, "next", 388, 13, 14, "faint")
    v.small[i] = b
end
local function paintSmall(b, line, locked)
    local item = line.index and F.history[line.index]
    b.line = line
    K.resize(b, wide, line.tall)
    b.face:SetShown(item ~= nil)
    b.swords:SetShown(line.fold ~= nil)
    b.arrow:SetShown(line.fold ~= nil)
    b.chosen:SetShown(item ~= nil and line.index == F.index and not F.demo)
    K.put(b.name, b, line.heading and 10 or 58, 0, item and 200 or 318, line.tall)
    K.say(b.name, item and item.name or line.heading or string.format(T("小怪与其他战斗 · %d 场","Trash and other fights · %d"), line.fold),
        line.heading and "faint" or "secondary")
    b.length:SetText(item and F.time(item.duration) or "")
    b.clock:SetText(item and F.seen[item.id] or "")
    if item then
        b.face:Boss(F.bossFor(item), item)
        K.can(b, not locked and not item.unreadable and (not item.id or not F.hint or fresh(item) ~= nil))
    else
        b:SetEnabled(line.fold ~= nil)
        b:SetAlpha(1)
        K.reglyph(b.arrow, state.unfolded and "caret" or "next")
    end
end
-- How far down the list goes until its last line stands at the bottom.
local function reach(lines)
    local free = tall
    for i = #lines, 1, -1 do
        free = free-lines[i].tall
        if free < 0 then return i end
    end
    return 0
end
local function list(v, lines, locked)
    local most = reach(lines)
    if not state.offset then
        -- Opened: the chosen boss is in the window.
        state.offset = 0
        local y = 0
        for i, line in ipairs(lines) do
            y = y+line.tall
            while line.boss and line.boss == v.boss and y > tall do state.offset = state.offset+1; y = y-lines[state.offset].tall end
        end
    end
    state.offset, state.most = math.min(state.offset, most), most
    local y, bosses, small = 0, 0, 0
    for i = state.offset+1, #lines do
        local line, b = lines[i], nil
        -- The name of an instance never stands at the foot without a boss below it.
        if y+line.tall+(line.heading and lines[i+1].tall or 0) > tall+2 then break end
        if line.boss then
            bosses = bosses+1
            b = v.bosses[bosses]
            paintBoss(v, b, line.boss)
        else
            small = small+1
            b = v.small[small]
            paintSmall(b, line, locked)
        end
        K.put(b, v.list, 0, y)
        b:Show()
        y = y+line.tall
    end
    for i = bosses+1, bossRows do v.bosses[i]:Hide() end
    for i = small+1, smallRows do v.small[i]:Hide() end
    K.slide(v.thumb, state.offset, #lines-most, #lines)
end

-- The attempts at one boss, the newest on top. A column is as wide as its widest word.
local heads = {{T("次","#"), 30, "88"}, {T("时间","Ended"), 47, "00:00"}, {T("结果","Result"), 55, T("未击杀","Wipe")}, {T("用时","Length"), 49, "00:00"},
    {T("集中减员","Cluster"), 57, "00:00"}, {T("最先阵亡","First death")}}
local function fightRow(v, i)
    local b, at = nil, v.spots
    b = K.button(v.card, 12, 69+(i-1)*line, 380, line-1, "", function() choose(v.boss, b.fight) end, nil, "plain")
    b.chosen = K.block(b, 0, 0, 380, line-1, "pick")
    b.rule = K.line(b, 0, line-1, 380)
    b.cells = {}
    for n = 1, 5 do b.cells[n] = K.text(b, at[n]-12, 0, at[n+1]-at[n]-2, line-1, "", 12) end
    b.check = K.glyph(b, "check", at[3]-12, 11, 12, "green")
    b.first = K.flow(b, at[6]-12, 0, 392-8-at[6], line-1, 3, 1)
    v.rows[i] = b
end
local function paintFight(v, b, a, last)
    local r, here = a.r, a == v.fight
    local at, result, tone = v.spots, said(r)
    b.fight = a
    b.chosen:SetShown(here)
    b.rule:SetShown(not last)
    K.say(b.cells[1], a.count and tostring(a.count) or "—", here and "text" or "muted")
    K.say(b.cells[2], r.at or "—", "muted")
    b.check:SetShown(r.result == "kill")
    local mark = r.result == "kill" and 16 or 0
    K.put(b.cells[3], b, at[3]-12+mark, 0, at[4]-at[3]-2-mark, line-1)
    K.say(b.cells[3], result, tone)
    K.say(b.cells[4], F.time(r.length), "secondary")
    K.say(b.cells[5], r.fell and F.time(r.fell) or "—", r.fell and "text" or "faint")
    b.tip = nil
    if r.first then
        local name, icon
        if r.spell then name, icon = F.spell(r.spell, nil, r.spell == 6603) end
        b.first:Set({{{F.time(r.first), "secondary"}}, name and {{icon=icon, gap=5}, {name, "secondary", gap=5, cut=true}} or {}})
        b.tip = T("最先阵亡","First death") .. "\n" .. F.time(r.first) .. (name and "  ·  " .. name or "")
    else b.first:Set({{{"—", "faint"}}}) end
end
local function attempts(v, height)
    local fights, shown = v.boss.shown, math.floor((height-12-69)/line)
    -- An attempt that was chosen by its block is brought into view.
    if v.seen ~= v.fight.id then
        v.seen = v.fight.id
        for i, a in ipairs(fights) do
            local row = #fights-i+1
            if a == v.fight then v.below = math.max(math.min(v.below, row-1), row-shown) end
        end
    end
    v.below = K.clamp(v.below, shown, #fights)
    for i, b in ipairs(v.rows) do
        local a = i <= shown and fights[#fights-v.below-i+1] or nil
        b:SetShown(a ~= nil)
        if a then paintFight(v, b, a, i == shown or i == #fights-v.below) end
    end
    v.scroll.h = shown*line
    K.slide(v.scroll, v.below, shown, #fights)
end
-- What the chosen attempt came to, in the words of its report. Returns its upper edge.
local function verdict(v, a)
    local r = a.r
    local told = F.recall(r)
    v.when:SetText(named(a) .. (r.at or ""))
    v.toll:SetText(told and r.deaths > (r.group or 1) and string.format(T("共阵亡 %d 次","%d deaths in total"), r.deaths) or "")
    v.told:Set(told and K.sentence(nil, told) or {{{T("没有读到这一场的阵亡。","The deaths of this fight were not read."), "muted"}}})
    local advice, height = told and told.advice, 60
    v.advice:SetShown(advice ~= nil)
    if advice then
        local lines = K.fit(v.advice, K.clauses(advice, room-40, 12), room-40, 12)+2
        v.advice:SetHeight(lines)
        height = 62+lines
    end
    v.box:SetHeight(height)
    K.put(v.box, v, side, foot-10-height)
    v.plate:Place(0, 0, room, height)
    if told then v.plate:Paint(told.tone, told.tone, .13, .32) else v.plate:Paint("panel", "hair") end
    return foot-10-height
end
local function detail(v, locked)
    local a = v.fight
    for _, part in ipairs({v.box, v.open, v.deaths, v.gone, v.table, v.note}) do part:SetShown(false) end
    v.title:SetText(state.native and F.unlinked.name or v.boss and v.boss.name or "")
    for _, b in ipairs(v.rows) do b:SetShown(a ~= nil) end
    local height = foot+28-top
    if a then
        v.table:Show()
        v.box:Show()
        height = verdict(v, a)-10-top
        attempts(v, height)
        local item = a.index and F.history[a.index]
        v.gone:SetShown(not item)
        v.open:SetShown(item ~= nil)
        if item then
            local can = not locked and not item.unreadable and (not item.id or not F.hint or fresh(item) ~= nil)
            -- Who died is a page of the report. Nobody did, or there is no report: then there is one way.
            local two = item.id and (a.r.deaths ~= 0 or a.r.pending)
            v.deaths:SetShown(two or false)
            v.open.caption:SetText(a.count and string.format(T("查看第 %d 次的战报","Open attempt %d"), a.count) or T("查看这一场的战报","Open this report"))
            local w = room-(two and v.deaths:GetWidth()+8 or 0)
            K.resize(v.open, w, 28)
            v.open.caption:SetWidth(w-8)
            K.can(v.open, can)
            K.can(v.deaths, can)
        end
    else
        K.slide(v.scroll, 0, 1, 1)
        v.note:Show()
        if state.native then
            local s = F.unlinked
            v.note:SetText(table.concat({F.outcome(s), string.format(T("用时 %s","Length %s"), F.time(s.duration))}, "  ·  ")
                .. "\n" .. T("没有匹配到这一场的统计。","No meter segment matches this fight."))
        else v.note:SetText(empty[2]) end
        K.put(v.note, v.card, 20, state.native and 40 or 0, room-40, state.native and 50 or height)
        v.note:SetJustifyH(state.native and "LEFT" or "CENTER")
    end
    K.resize(v.card, room, height)
end

function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    v.summary = K.flow(v, 0, 0, K.width, 24, 14, 0)
    v.filter = K.segment(v, 0, 0, 22, modes, function(i)
        if state.mode == i and not state.native then return end
        page.hide()
        state.mode = i
        F.draw()
    end)
    K.put(v.filter, v, K.width-v.filter.width, 0)
    v.reload = K.iconButton(v, K.width-v.filter.width-30, 0, 22, "refresh", F.head.reload, T("刷新统计","Refresh"))
    v.reload.left = K.width-v.filter.width-30
    v.list = K.frame("Frame", v, -10, top, wide, tall)
    v.bosses, v.small, v.rows, v.spots, v.below = {}, {}, {}, {}, 0
    for i = 1, bossRows do bossRow(v, i) end
    for i = 1, smallRows do smallRow(v, i) end
    v.thumb = K.thumb(v.list, 416, 0, tall-2)
    K.wheel(v.list, function(delta)
        local target = math.max(0, math.min(state.most or 0, (state.offset or 0)+delta*2))
        if target == state.offset then return end
        state.offset = target
        F.draw()
    end)
    v.rule = K.line(v, 0, top+tall, 392)
    v.count = K.text(v, 0, foot, 392, 28, "", 12, "muted", "LEFT", true)
    v.demo = K.link(v, 0, foot, 28, T("看示例战报","See a sample report"), function() F.showDemo() end)
    v.empty = K.text(v, 0, 180, K.width, 28, "", 14, "muted", "CENTER")

    v.card = K.card(v, side, top, room, 100, "panel", "hair")
    v.title = K.elide(K.text(v.card, 20, 12, room-40, 24, "", 16))
    v.note = K.text(v.card, 20, 40, room-40, 50, "", 12, "muted", "LEFT", true)
    v.table = K.frame("Frame", v.card, 0, 42, room, 27)
    local x = 20
    for i, h in ipairs(heads) do
        v.spots[i] = x
        local w = h[2] and math.max(h[2], K.measure(h[1], 12)+8, K.measure(h[3], 12)+8, i == 3 and K.measure(T("击杀","Kill"), 12)+26 or 0) or 384-x
        K.text(v.table, x, 0, w-2, 26, h[1], 12, "muted")
        x = x+w
    end
    K.line(v.table, 12, 26, 380, false, "line")
    for i = 1, fightRows do fightRow(v, i) end
    v.scroll = K.thumb(v.card, room-9, 69, line)
    K.wheel(v.card, function(delta)
        local target = math.max(0, math.min(v.scroll.spare, v.below+delta))
        if target == v.below then return end
        v.below = target
        F.draw()
    end)
    v.box = K.frame("Frame", v, side, 0, room, 60)
    v.plate = K.plate(v.box, 0, 0, room, 60, 4)
    v.when = K.text(v.box, 20, 9, 180, 18, "", 12, "muted")
    v.toll = K.text(v.box, 200, 9, room-220, 18, "", 12, "muted", "RIGHT")
    v.told = K.flow(v.box, 20, 30, room-40, 20, 10, 1)
    v.advice = K.text(v.box, 20, 52, room-40, 19, "", 12, "secondary", "LEFT", true)
    v.gone = K.text(v, side, foot, room, 28, gone, 12, "muted", "CENTER")
    v.open = K.primary(K.button(v, side, foot, room, 28, "", function() open(v.fight.index) end, nil, "soft"))
    local label = T("看阵亡经过","See the deaths")
    local w = K.measure(label, 12)+24
    v.deaths = K.button(v, side+room-w, foot, w, 28, label, function() open(v.fight.index, "Deaths") end, nil, "field")
    return v
end
function page.render(v, locked)
    local bosses, others = gather()
    local native = state.native and F.unlinked and F.current == F.unlinked
    state.native = native or nil
    local shown, lines, total = lineup(bosses, others)
    v.boss, v.fight = chosen(shown)
    K.choose(v.filter, state.native and 0 or state.mode)
    K.can(v.reload, not locked and not F.demo)
    summary(v, bosses)
    list(v, lines, locked)
    local some = #lines > 0
    v.card:SetShown(some)
    v.rule:SetShown(some)
    v.empty:SetText(some and "" or empty[#bosses+#others == 0 and 1 or state.mode])
    if some then detail(v, locked)
    else for _, part in ipairs({v.box, v.open, v.deaths, v.gone}) do part:Hide() end end
    -- A refresh builds a new list, and with it the notice goes.
    local stale = false
    for _, item in ipairs(F.history) do stale = stale or item.unreadable or false end
    state.warning = state.warning and stale or nil
    local note = not locked and (state.warning and T("这一场暂时读不出来，请刷新统计后再试。","This fight cannot be read right now. Refresh and try again.") or F.hint) or nil
    -- A notice may need the whole width, or two lines of it. The sample waits while it does.
    local text, beside = note or some and string.format(T("共 %d 场","Fights: %d"), total) or "", 392-v.demo:GetWidth()-8
    local alone = K.fit(v.count, text, beside, 12) > 20
    local double = alone and K.fit(v.count, text, 392, 12) > 20
    v.demo:SetShown(not F.demo and not alone)
    K.put(v.count, v, 0, double and foot-4 or foot, alone and 392 or beside, double and 36 or 28)
    K.ink(v.count, note and "gold" or "muted")
    K.put(v.demo, v, some and 392-v.demo:GetWidth() or (K.width-v.demo:GetWidth())/2, some and foot or 214)
end
function page.hide()
    state.boss, state.fight, state.offset, state.unfolded, state.native, state.warning = nil, nil, nil, nil, nil, nil
    if page.frame then page.frame.below = 0 end
end
function page.subtitle()
    local night = F.pulls.tonight()
    local first = night[1]
    if not first then return end
    local parts, zone, size = {first.when and F.pulls.day(first.when)}, nil, first.size
    for i, r in ipairs(night) do
        local boss = F.pulls.boss(r)
        local name = boss and boss.zone.name or false
        if i == 1 then zone = name elseif zone ~= name then zone = false end
        if r.size ~= size then size = nil end
    end
    if zone then
        parts[#parts+1] = zone
        if size then parts[#parts+1] = string.format(T("%d 人","%d-player"), size) end
    end
    return #parts > 0 and table.concat(parts, "  ·  ") or nil
end
-- Open the client's own segments in their order, for a fight that none of them could be matched to.
function F.findSegments()
    if F.locked() or F.hint or not F.unlinked or F.current ~= F.unlinked then return end
    F.open("evening")
    state.native = true
    F.draw()
end
