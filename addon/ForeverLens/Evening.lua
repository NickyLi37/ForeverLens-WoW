-- The fights of an evening as a page of its own. At the left every boss with a block for each
-- attempt, at the right the attempts at the chosen boss side by side and what the chosen one came
-- to. The attempts are the saved pulls (Pulls.lua), so they outlive a reload and the client's own
-- list. A report opens as long as the client or this login still has its numbers.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
-- A page that lists the fights is drawn again when their names and lengths change.
local page = {title=T("首领战记录","Boss fights"), lists=true}
F.pages.evening = page
local modes = {T("全部","All"), T("团本","Raids"), T("五人本","Dungeons"), T("未击杀","Wipes")}
local gone = T("游戏已清掉这一场的统计，战报打不开了。","The game has cleared the numbers of this fight.")
local other = T("其他首领战","Other boss fights")
-- The list and the panel beside it. Rows begin ten units before the edge of the text.
local top, tall, wide, foot = 36, 417, 412, 458
local side, room, line = 416, 404, 35
local blocks, bossRows, smallRows, fightRows = 12, 7, 5, 7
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
function F.canOpenFight(item)
    return item and not item.unreadable and (not item.id or not F.hint or fresh(item) ~= nil)
end
local function open(index, tab)
    local item = index and F.history[index]
    if F.locked() or not F.canOpenFight(item) then return end
    if item.id and not read(item) then
        if ui.view == "home" then F.showFights(F.instFor(item)) else F.draw() end
        return
    end
    ui.view = "report"
    F.select(index, tab or "Overview")
end
F.openFight = open

-- The home page and the list use the same attempts. A meter entry without
-- a saved result has no attempt number and never counts as a kill.
local function unsaved(item)
    local boss, snap = F.bossFor(item), fresh(item)
    local r = snap and F.pulls.facts(snap) or {}
    r.result, r.inferred, r.length, r.at, r.name = item.result, item.inferred, item.duration, item.id and F.seen[item.id] or nil, F.fightName(item)
    r.encounter = boss and boss.encounter or item.encounter
    r.map, r.kind = item.map, item.kind
    return r
end
function F.bossGroups()
    local tonight, bosses, groups, at, done = F.pulls.tonight(true), {}, {}, {}, {}
    local records, counts, nights = F.pulls.index()
    local night = tonight[1] and tonight[1].n or 0
    for i, item in ipairs(F.history) do if item.pull then at[item.pull] = at[item.pull] or i end end
    local function add(r, index)
        if done[r] then return end
        done[r] = true
        local kind = F.instanceKind(r)
        if r.reset or not kind then return end
        local count, first = counts[r.n], nights[r.n]
        night = first or night
        local boss, name = F.pulls.boss(r)
        local zone = F.instFor(r)
        local key = night .. "/" .. (zone and zone.key or kind) .. "/" .. (r.encounter or F.segmentKey(name))
        local b = groups[key]
        if not b then
            b = {key=key, boss=boss, zone=zone, kind=kind, name=name, fights={}}
            groups[key], bosses[#bosses+1] = b, b
        end
        if r.result == "kill" then b.kill = b.kill or r elseif r.result == "wipe" then b.wiped = true end
        b.item = b.item or index and F.history[index]
        b.fights[#b.fights+1] = {r=r, id=r.n or index and tostring(F.history[index].id), index=index, count=count}
    end
    local last = #tonight
    for index, item in ipairs(F.history) do
        local r = records[item.pull]
        if r then
            -- What the client has lost between this fight and the newer one.
            while last > 0 and tonight[last].n >= r.n do add(tonight[last], at[tonight[last].n]); last = last-1 end
            add(r, index)
        else add(unsaved(item), index) end
    end
    while last > 0 do add(tonight[last], at[tonight[last].n]); last = last-1 end
    for _, b in ipairs(bosses) do
        local a = b.fights
        for i = 1, math.floor(#a/2) do a[i], a[#a+1-i] = a[#a+1-i], a[i] end
    end
    return bosses
end
local function place(b) return b.zone and b.zone.name or other end
-- What the filter leaves, as the lines of the list. Names of instances stand over their bosses
-- only when there is more than one, or a boss that nobody can place.
local function matches(kind, zone)
    if state.zone and zone ~= state.zone then return false end
    if state.mode == 2 then return kind == "raid" end
    if state.mode == 3 then return kind == "party" end
    return true
end
local function lineup(bosses)
    local shown, lines, total, several, zone = {}, {}, 0, false, nil
    for _, b in ipairs(bosses) do
        b.shown = b.fights
        if not matches(b.kind, b.zone) then
            b.shown = {}
        elseif state.mode == 4 then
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
    return shown, lines, total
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
        if state.mode ~= 4 and b.kill then killed = killed+1 elseif b.wiped then alive = alive+1 end
        pulls = pulls+#b.shown
        for _, a in ipairs(b.shown) do seconds = seconds+(a.r.length or 0) end
    end
    if pulls > 0 then
        parts[1] = {T("首领","Bosses"), "muted", sink=2, drop=2}
        figure(parts, T("已击杀 %d","Killed: %d"), killed, killed > 0 and "green" or "muted", 8)
        parts[#parts+1] = {"·", "faint", sink=2, gap=8}
        figure(parts, T("未击杀 %d","Not killed: %d"), alive, alive > 0 and "red" or "muted", 8)
        -- On narrow localized headings, drop duration first, then the boss
        -- prefix and finally attempts. The count remains visible below.
        local from = #parts+1
        figure(parts, T("开怪 %d 次","Attempts: %d"), pulls, "text", 24)
        for i = from, #parts do parts[i].drop = 1 end
        from = #parts+1
        figure(parts, T("首领战 %d 分钟","Boss fights: %d min"), math.max(1, math.floor(seconds/60+.5)), "text", 24)
        for i = from, #parts do parts[i].drop = 3 end
    end
    v.summary:Set({parts}, v.reload.left-12-(state.zone and v.scope:GetWidth()+12 or 0))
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
    local kill = state.mode ~= 4 and boss.kill or nil
    local result, tone = said(kill or boss.wiped and {result="wipe"} or {})
    local parts = {{result, tone}}
    if kill then parts[2] = {F.time(kill.length), "secondary", gap=5} end
    local used = b.outcome:Set({parts})
    b.check:SetShown(kill ~= nil)
    K.put(b.check, b, 378-used-16, 11)
    K.put(b.name, b, 58, 6, 378-used-(kill and 26 or 10)-58, 22)
    b.name:SetText(boss.name)
    local tries = string.format(state.mode == 4 and T("未击杀 %d 次","Wipes: %d") or T("开怪 %d 次","Attempts: %d"), #shown)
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
-- Only instance headings separate boss rows. No individual trash pulls.
local function smallRow(v, i)
    local b = K.frame("Frame", v.list, 0, 0, wide, 26)
    b.name = K.elide(K.text(b, 10, 0, wide-20, 26, "", 12, "gold"))
    v.small[i] = b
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
local function list(v, lines)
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
            b.line = line
            b.name:SetText(line.heading)
        end
        K.put(b, v.list, 0, y)
        b:Show()
        y = y+line.tall
    end
    for i = bosses+1, bossRows do v.bosses[i]:Hide() end
    for i = small+1, smallRows do v.small[i]:Hide() end
    K.slide(v.thumb, state.offset, #lines-most, #lines)
    return tall-y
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
    -- The column is narrow and the check beside it says the rest.
    if r.inferred then result = T("推定","Inferred") end
    K.put(b.cells[3], b, at[3]-12+mark, 0, at[4]-at[3]-2-mark, line-1)
    K.say(b.cells[3], result, tone)
    K.say(b.cells[4], F.time(r.length), "secondary")
    K.say(b.cells[5], r.fell and F.time(r.fell) or "—", r.fell and "text" or "faint")
    b.tip = nil
    if r.first then
        local name, icon
        if r.spell then name, icon = F.spell(r.spell, nil, r.spell == 6603) end
        -- Keep the full name ahead of its icon. When even the name alone
        -- cannot fit, use the icon and keep the full cause in the row tooltip.
        local label = name and {name, "secondary", gap=5, cut=true}
        local first = {{{F.time(r.first), "secondary"}}, {label}}
        if icon and label then
            if K.span(first) <= b.first.w then first[2] = {{icon=icon, gap=5, drop=1}, label}
            else first[2] = {{icon=icon, gap=5}} end
        end
        b.first:Set(first)
        b.tip = T("最先阵亡","First death") .. "\n" .. F.time(r.first) .. (name and "  ·  " .. name or "")
    else b.first:Set({{{"—", "faint"}}}) end
end
local function attempts(v, height)
    local fights = v.boss.shown
    -- Use the spare rows of a short history for the instance illustration.
    -- A longer history keeps the entire table and its original scroll range.
    local extra = math.max(0, height-81-#fights*line)
    local y = 69+extra
    local shown = math.min(fightRows, math.floor((height-12-y)/line))
    K.fitScene(v.scene, 56+extra)
    K.paintScene(v.scene, v.boss.zone)
    K.put(v.title, v.card, 20, 11+extra)
    v.area:SetShown(extra >= 32)
    if extra >= 32 then
        local zone, size = v.boss.zone, v.fight.r.size
        local title = zone and zone.name or (v.boss.kind == "raid" and modes[2] or modes[3])
        v.area:SetText(title .. (size and "  ·  " .. string.format(T("%d 人","%d-player"),size) or ""))
        K.put(v.area, v.card, 20, extra-10)
    end
    K.put(v.table, v.card, 0, y-27)
    v.scroll.y = y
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
        if a then
            K.put(b, v.card, 12, y+(i-1)*line)
            paintFight(v, b, a, i == shown or i == #fights-v.below)
        end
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
    -- A cause that comes from all deaths before half of the group was down has a line of its own.
    local groups, long = told and K.sentence(nil, told), told and told.long
    v.cause:Set({long and table.remove(groups) or {}})
    if long then for _, group in ipairs(groups) do group.drop = nil end end
    v.told:Set(groups or {{{T("没有读到这一场的阵亡。","The deaths of this fight were not read."), "muted"}}})
    local advice, height = told and told.advice, long and 82 or 60
    v.advice:SetShown(advice ~= nil)
    if advice then
        local lines = K.fit(v.advice, K.clauses(advice, room-40, 12), room-40, 12)+2
        K.put(v.advice, v.box, 20, height-8, room-40, lines)
        height = height+2+lines
    end
    v.box:SetHeight(height)
    K.put(v.box, v, side, foot-10-height)
    v.plate:Place(0, 0, room, height)
    if told then v.plate:Paint(told.tone, told.tone, .13, .32) else v.plate:Paint("panel", "hair") end
    return foot-10-height
end
local function detail(v, locked)
    local a = v.fight
    v.title:SetText(v.boss.name)
    v.box:Show()
    local height = verdict(v, a)-10-top
    attempts(v, height)
    local item = a.index and F.history[a.index]
    v.gone:SetShown(not item)
    v.open:SetShown(item ~= nil)
    local two = item and item.id and (a.r.deaths ~= 0 or a.r.pending)
    v.deaths:SetShown(two or false)
    if item then
        local can = not locked and F.canOpenFight(item)
        v.open.caption:SetText(a.count and string.format(T("查看第 %d 次的战报","Open attempt %d"), a.count) or T("查看这一场的战报","Open this report"))
        local w = room-(two and v.deaths:GetWidth()+8 or 0)
        K.resize(v.open, w, 28)
        v.open.caption:SetWidth(w-8)
        K.can(v.open, can)
        K.can(v.deaths, can)
    end
    K.resize(v.card, room, height)
end

function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    v.summary = K.flow(v, 0, 0, K.width, 24, 14, 0)
    v.filter = K.segment(v, 0, 0, 22, modes, function(i)
        if state.mode == i and not state.zone then return end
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
    v.demo = K.link(v, 0, foot, 28, "", function(self) self.run() end)
    v.scope = K.link(v, 0, 0, 24, "", function() F.showFights() end, T("全部场次","All fights"))
    K.reglyph(v.scope.glyph, "close")
    K.elide(v.scope.caption)

    v.card = K.card(v, side, top, room, 100, "panel", "hair")
    v.title = K.elide(K.text(v.card, 20, 11, room-40, 26, "", 17))
    v.area = K.elide(K.text(v.card, 20, 0, room-40, 19, "", 12, "gold"))
    v.scene = K.scene(v.card, 1, 1, room-2, 56, 1, true, "panel", {{0, .48}, {1, 1}})
    v.preview = F.sections.Overview.preview(v, 392, function(key, row)
        if F.locked() or not v.fight then return end
        open(v.fight.index, key)
        if row and ui.view == "report" then K.visit(key, row) end
    end)
    v.guide = F.sections.Start.entry(v, "library", T("首领攻略","Boss guides"), nil,
        function() F.browse("guide", v.boss.boss, v.boss.zone) end)
    v.loot = F.sections.Start.entry(v, "crate", T("掉落图鉴","Loot journal"), nil,
        function() F.browse("loot", v.boss.boss, v.boss.zone) end)
    v.table = K.frame("Frame", v.card, 0, 42, room, 27)
    local x = 20
    for i, h in ipairs(heads) do
        v.spots[i] = x
        local w = h[2] and math.max(h[2], K.measure(h[1], 12)+8, K.measure(h[3], 12)+8, i == 3 and math.max(K.measure(T("击杀","Kill"), 12), K.measure(T("推定","Inferred"), 12))+26 or 0) or 384-x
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
    v.cause = K.flow(v.box, 20, 52, room-40, 20, 4, 1)
    v.advice = K.text(v.box, 20, 52, room-40, 19, "", 12, "secondary", "LEFT", true)
    v.gone = K.text(v, side, foot, room, 28, gone, 12, "muted", "CENTER")
    v.open = K.primary(K.button(v, side, foot, room, 28, "", function() open(v.fight.index) end, nil, "soft"))
    local label = T("看阵亡经过","See the deaths")
    local w = K.measure(label, 12)+24
    v.deaths = K.button(v, side+room-w, foot, w, 28, label, function() open(v.fight.index, "Deaths") end, nil, "field")
    return v
end
function page.render(v, locked)
    local bosses = F.bossGroups()
    local shown, lines, total = lineup(bosses)
    v.boss, v.fight = chosen(shown)
    K.choose(v.filter, state.zone and 0 or state.mode)
    K.can(v.reload, not locked and not F.demo)
    v.scope:SetShown(state.zone ~= nil)
    if state.zone then
        v.scope.tip = state.zone.name .. "\n" .. T("全部场次","All fights")
        local w = K.relabel(v.scope, state.zone.name, 208)
        K.put(v.scope, v, v.reload.left-12-w, 0)
    end
    summary(v, shown)
    local free = list(v, lines)
    local item = not locked and v.fight and v.fight.index and F.history[v.fight.index]
    local snap = item and not item.unreadable and fresh(item)
    local used = snap and snap.stats and free >= 108 and F.sections.Overview.previewHeight(v.preview, snap, free-12) or 0
    v.preview:SetShown(used > 0)
    if used > 0 then K.put(v.preview, v, 0, top+tall-used, 392, used) end
    -- Give short lists another destination, even after the meter has
    -- discarded a report. Leave all the space to the attempts on long lists.
    local links = free-used >= 60 and v.boss and v.boss.zone ~= nil or false
    local guide, loot = links and F.moduleEnabled("guide"), links and F.moduleEnabled("loot")
    v.guide:SetShown(guide)
    v.loot:SetShown(loot)
    local w, y = guide and loot and 192 or 392, top+tall-free+10
    if guide then F.sections.Start.paintEntry(v.guide, 0, y, w, 40) end
    if loot then F.sections.Start.paintEntry(v.loot, 392-w, y, w, 40) end
    local some = #lines > 0
    v.card:SetShown(some)
    v.rule:SetShown(some)
    v.list:SetShown(some)
    if some then
        if v.blank then v.blank:Hide() end
        detail(v, locked)
    else
        for _, part in ipairs({v.box, v.open, v.deaths, v.gone, v.demo, v.count}) do part:Hide() end
        if not v.blank then v.blank = F.pages.home.empty(v) end
        v.blank:Show()
        F.pages.home.paintEmpty(v.blank, bosses, state.mode, locked)
        return
    end
    v.count:Show()
    -- A refresh builds a new list, and with it the notice goes.
    local stale = false
    for _, item in ipairs(F.history) do stale = stale or item.unreadable or false end
    state.warning = (state.warning or item and item.unreadable) and stale or nil
    local note = not locked and (state.warning and T("这一场暂时读不出来，请刷新统计后再试。","This fight cannot be read right now. Refresh and try again.") or F.unread()) or nil
    -- A meter that is off can be turned on beside the words that say so.
    local step, run = T("看示例战报","See a sample report"), F.showDemo
    if note and not state.warning and F.meterOn() == false then step, run = F.remedy() end
    v.demo.run = run
    K.relabel(v.demo, step)
    -- A notice may need the whole width, or two lines of it. The sample waits while it does.
    local text, beside = note or some and string.format(T("共 %d 场","Fights: %d"), total) or "", 392-v.demo:GetWidth()-8
    local alone = K.fit(v.count, text, beside, 12) > 20
    local double = alone and K.fit(v.count, text, 392, 12) > 20
    v.demo:SetShown(not F.demo and not alone)
    K.can(v.demo, not locked)
    K.put(v.count, v, 0, double and foot-4 or foot, alone and 392 or beside, double and 36 or 28)
    K.ink(v.count, note and "gold" or "muted")
    K.put(v.demo, v, 392-v.demo:GetWidth(), foot)
end
function page.hide(_, folded)
    if folded then return end
    state = {mode=1}
    if page.frame then page.frame.below, page.frame.seen = 0, nil end
end
function page.subtitle()
    local night = F.pulls.tonight(true)
    local visible = {}
    for _, r in ipairs(night) do
        local kind = F.instanceKind(r)
        if not r.reset and kind and matches(kind, F.instFor(r)) and (state.mode ~= 4 or r.result == "wipe") then
            visible[#visible+1] = r
        end
    end
    night = visible
    local first = night[1]
    if not first then return end
    local parts, zone, size = {first.when and F.pulls.day(first.when)}, nil, first.size
    for i, r in ipairs(night) do
        local instance = F.instFor(r)
        local name = instance and instance.name or false
        if i == 1 then zone = name elseif zone ~= name then zone = false end
        if r.size ~= size then size = nil end
    end
    if zone then
        parts[#parts+1] = zone
        if size then parts[#parts+1] = string.format(T("%d 人","%d-player"), size) end
    end
    return #parts > 0 and table.concat(parts, "  ·  ") or nil
end
-- A home tile can narrow the list to one instance. All other entries start unfiltered.
function F.showFights(zone)
    page.hide()
    state.zone = zone
    F.show("evening")
end
function F.findSegments()
    if F.locked() or F.hint or not F.unlinked or F.current ~= F.unlinked then return end
    page.hide()
    F.open("evening")
end
