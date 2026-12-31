-- The glance card: the outcome of a boss pull in one look. After a wipe it says when the raid
-- began to fall, to what, and what to do about it, and stays until it is closed or the next pull
-- begins. After a kill it has the ranking and leaves by itself. It never opens for trash, never
-- during combat, and never over the panel. The introduction shows it with the sample pull.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local W, edge, token, stay = 300, 12, 0, 15
ui.glanceMode = "DamageDone"

local function hide()
    if ui.glance then ui.glance:Hide() end
end
F.hideGlance = hide
-- Timers only ever hide the card. Nothing reopens it but a new pull. Reading it counts as using
-- it, so it is never gone within five seconds of the pointer.
local function linger(c)
    local now = GetTime()
    if F.call(c.IsMouseOver, c) then c.leaves = math.max(c.leaves, now+5) end
    return c.leaves-now
end
local function wait(c)
    token = token+1
    local mine = token
    C_Timer.After(c.leaves-GetTime(), function()
        if mine ~= token or not c:IsShown() then return end
        if linger(c) > .05 then wait(c) else c:Hide() end
    end)
end
function F.placeGlance()
    local card, db = ui.glance, F.db
    if not card then return end
    local tall = card:GetHeight()
    local scale = math.max(.01, math.min(db.scale or 1, (UIParent:GetWidth()-22)/W, (UIParent:GetHeight()-22)/tall))
    card:SetScale(scale)
    card:ClearAllPoints()
    local reachX = math.max(0, (UIParent:GetWidth()/scale-W)/2-2)
    local reachY = math.max(0, (UIParent:GetHeight()/scale-tall)/2-2)
    -- Until it is dragged somewhere, the card sits at the right edge, clear of the middle.
    card:SetPoint("CENTER", UIParent, "CENTER", math.max(-reachX, math.min(reachX, db.glanceX or reachX-24)),
        math.max(-reachY, math.min(reachY, db.glanceY or 40)))
    K.rescale()
end
local function expand(tab, row, variant)
    if F.unlinked and F.current==F.unlinked and not F.hint and not F.current.preview
        and not F.current.candidate and #F.history>1 then
        F.findSegments()
        return
    end
    if F.current and (F.current.preview or F.current.candidate) then F.openSegment() end
    local s = F.current
    F.open(tab)
    if row and F.current == s then K.jump(tab, row, variant) end
end
-- The page of a figure, with its table where a page has two.
local function visit(key, row)
    local tab = F.folded[key]
    expand(tab or key, row, tab and tab ~= "Actions" and key or nil)
end

-- The parts of a card in the frame "c". The sample takes no clicks, so it has nothing to press.
local function build(c, live)
    c.plate = K.paintCard(c, 0, 0, W, 200, "panel", "line")
    c.face = K.icon(c, edge, 10, 36)
    c.name = K.elide(K.text(c, 58, 10, 150, 20, "", 16))
    c.result = K.pill(c, 58, 11, 18)
    c.facts = K.elide(K.text(c, 58, 30, 200, 16, "", 12, "secondary"))
    -- What this pull is measured by: when the raid began to fall, against the attempt before it.
    c.since = K.flow(c, edge, 56, W-2*edge, 16, 5)
    -- The verdict: when and how many, then the hit and the answer to it.
    local box = K.frame("Frame", c, edge, 84, W-2*edge, 100)
    c.box = box
    box.plate = K.plate(box, 0, 0, W-2*edge, 100, 4)
    box.sign = K.glyph(box, "skull", 10, 11, 16, "red")
    box.head = K.flow(box, 34, 10, W-2*edge-44, 18, 3)
    box.icon = K.icon(box, 10, 35, 16)
    box.cause = K.flow(box, 34, 34, W-2*edge-44, 18, 3)
    box.long = K.text(box, 34, 33, W-2*edge-44, 18, "", 12, "secondary", "LEFT", true)
    box.advice = K.text(box, 34, 54, W-2*edge-44, 36, "", 12, "text", "LEFT", true)
    -- A longer answer stands whole in the report.
    if box.advice.SetMaxLines then box.advice:SetMaxLines(3) end
    -- Who fell first and after whom, and how many in all.
    c.falls = K.button(c, 1, 0, W-2, 28, "", function() expand("Deaths") end, nil, "plain")
    c.order = {}
    for i = 1, 3 do
        c.order[i] = {arrow=K.glyph(c.falls, "arrow", 0, 0, 12, "faint"), name=K.elide(K.text(c.falls, 0, 0, 10, 20, "", 12))}
    end
    c.lead = K.text(c.falls, edge-1, 4, 10, 20, "", 12, "muted")
    c.me = K.text(c.falls, 0, 0, 20, 20, F.me, 11, "gold")
    c.count = K.text(c.falls, 0, 4, 10, 20, "", 12, "secondary", "RIGHT")
    if not live then
        c.tag = K.pill(c, 0, 11, 18)
        c.falls:EnableMouse(false)
        return c
    end
    c.close = K.iconButton(c, W-27, 5, 22, "close", hide)
    K.tint(c.close.glyph, "faint")
    c.falls.next = K.glyph(c.falls, "next", W-22, 8, 12, "faint")
    c.rules = {K.line(c, 1, 0, W-2), K.line(c, 1, 0, W-2), K.line(c, 1, 0, W-2)}
    c.mine = K.mine(c, edge-4, W-2*edge+8, 20, visit)
    -- The player's own record: a line with every use after a wipe, a short way there after a kill.
    c.mana = K.button(c, 1, 0, W-2, 28, "", function() F.personalMana.openReport("me") end, nil, "plain")
    c.mana.sign = K.glyph(c.mana, "mana", edge-1, 7, 13, "power")
    c.mana.label = K.text(c.mana, edge+18, 0, 10, 28, T("我的回蓝","My mana"), 12, "power")
    c.mana.next = K.glyph(c.mana, "next", W-22, 8, 12, "faint")
    c.uses = K.flow(c.mana, edge+80, 0, W-26-edge-80, 28, 6, 6, "RIGHT")

    c.modes = K.segment(c, edge, 56, 26, {F.metric.DamageDone.label, F.metric.HealingDone.label}, function(i)
        ui.glanceMode = i == 2 and "HealingDone" or "DamageDone"
        F.draw()
    end, 20)
    c.figure = K.flow(c, edge+c.modes.width+8, 56, W-2*edge-c.modes.width-8, 26, 2, 0, "RIGHT")
    c.rows = {}
    for i = 1, 5 do
        c.rows[i] = K.memberRow(c, 8, 90+(i-1)*22, W-14, 22, {{182, 54, "muted"}, {238, 42}}, function(b)
            if b.row then expand(ui.glanceMode, b.row) end
        end)
    end
    c.waiting = K.text(c, edge, 90, W-2*edge, 110, "", 12, "muted", "CENTER", true)
    c.band = K.block(c, 1, 208, W-2, 50, "surface", "BORDER")
    c.tiles = {}
    for i, item in ipairs({{"Interrupts","Actions"},{"Dispels","Actions"},{"Deaths","Deaths"},{"AvoidableDamageTaken","DamageTaken"}}) do
        -- The last one has the longest number and word.
        local b = K.tile(c, edge+(i-1)*66, 208, i == 4 and 78 or 66, 50, F.metric[item[1]].label, function() expand(item[2]) end)
        b.key = item[1]
        c.tiles[i] = b
    end
    c.fall = K.button(c, 1, 258, W-2, 28, "", function(b) expand("Deaths", b.row) end, nil, "plain")
    c.fall.sign = K.glyph(c.fall, "skull", edge-1, 7, 13, "red")
    c.fall.who = K.flow(c.fall, edge+18, 0, 180, 28, 3, 1)
    c.fall.hit = K.flow(c.fall, edge-1, 0, W-2*edge, 28, 1, 1, "RIGHT")

    c.open = K.primary(K.button(c, edge, 0, W-2*edge, 28, T("查看战报","View report"), function() expand("Overview") end, nil, "control"))
    c.loot = K.button(c, W/2+4, 0, W/2-edge-4, 28, T("看掉落","See loot"), function()
        local boss = F.bossFor(F.current)
        hide()
        F.openJournal("loot", boss, boss and boss.zone)
    end, nil, "control")
    -- What is left of the time before the card leaves. Its ends stay clear of the round corners.
    c.track = K.block(c, 5, 0, W-10, 2, "surface", "BORDER")
    c.left = K.block(c, 5, 0, W-10, 2, "accent", "ARTWORK")
    return c
end

-- What a finished record holds, each use with its count. The mark in front is for a use that no
-- event showed and only the bags give away. Where the line is too short, the last ones go first.
local function uses(record)
    local parts, n = {}, 0
    for _, row in ipairs(record.rows) do
        if (row.count or 0) > 0 and n < 6 then
            parts[#parts+1] = {icon=F.personalMana.icon(row.id), size=14, gap=8, drop=n}
            parts[#parts+1] = {(row.inferred and "≈" or "") .. row.count, row.inferred and "gold" or "secondary", gap=3, drop=n}
            n = n+1
        end
    end
    return {parts}
end
-- Name and result share a line. A name that is too long for that has it alone. "taken" is what
-- the mana button needs at the end of the second line.
local function head(c, s, name, number, taken)
    local result, tone = F.outcome(s)
    local right = c.close and W-31 or W-edge-K.paintPill(c.tag, T("示例","Sample"), "gold")-8
    if c.tag then K.put(c.tag, c, right+8, 11) end
    local wide = result ~= "" and K.paintPill(c.result, result, tone) or 0
    local room = right-58
    local beside = wide == 0 or K.measure(name, 16)+12+wide <= room
    local size = K.measure(name, 16)+4 > room and 14 or 16
    K.font(c.name, size)
    K.put(c.name, c, 58, 10, math.min(room, K.measure(name, size)+4), 20)
    c.name:SetText(name)
    c.result:SetShown(wide > 0)
    K.put(c.result, c, beside and 66+K.measure(name, size) or 58, beside and 11 or 30)
    local from = beside and 58 or 66+wide
    local span = W-edge-from-taken
    K.put(c.facts, c, from, beside and 30 or 31, span, 16)
    local attempt = number and F.pulls.attempt(number)
    local short = F.time(s.duration)
    local facts = attempt and short .. "  ·  " .. string.format(T("第 %d 次","Attempt %d"), attempt) or short
    c.facts:SetText(K.measure(facts, 12) <= span and facts or short)
end
-- The box in the middle. Returns where it ends.
-- "long" is a cause that takes a line of its own above the name of the hit.
local function say(c, y, tone, sign, words, hit, cause, advice, long)
    local box, room = c.box, W-2*edge-44
    if tone then box.plate:Paint(tone, tone, .13, .32, "panel") else box.plate:Paint("surface", "line") end
    K.reglyph(box.sign, sign)
    K.tint(box.sign, tone or "muted")
    box.head:Set(words)
    local tall = 28
    box.long:SetShown(long ~= nil)
    if long then
        local h = K.fit(box.long, K.clauses(long, room, 12), room, 12)+2
        K.put(box.long, box, 34, tall+5, room, h)
        tall = tall+4+h
    end
    box.icon:SetShown(hit ~= nil)
    if hit then
        box.icon:File(hit.icon)
        box.icon:Move(10, tall+7)
    end
    box.cause.y = tall+6
    box.cause:Set({cause or {}})
    if cause then tall = tall+24 end
    box.advice:SetShown(advice ~= nil)
    if advice then
        local h = math.min(54, K.fit(box.advice, K.clauses(advice, room, 12), room, 12)+2)
        K.put(box.advice, box, 34, tall+2, room, h)
        tall = tall+2+h
    end
    K.put(box, c, edge, y)
    K.resize(box, W-2*edge, tall+10)
    box:Show()
    return y+tall+10
end
local function verdict(c, y, s)
    local v = F.verdict(s)
    local words = v.when and {{{v.when, "text", 14}}, {{v.count, "text", 14}}} or {{{v.count, "text", 14, cut=true}}}
    local cause = v.hit and {{v.hit.name, "text", 14, cut=true}}
    if v.lead and not v.long then table.insert(cause, 1, {v.lead, "secondary", 14}) end
    if v.lead and v.tail ~= "" then cause[#cause+1] = {v.tail, "secondary", 14, gap=1} end
    return say(c, y, v.tone, v.tone == "green" and "check" or v.when and "skull" or "alert", words, v.hit, cause, v.advice, v.long and v.lead or nil)
end
-- The first three to fall, in their order. Names that do not fit beside the label have a line of
-- their own, so that the order is still read in one go.
local function falls(c, y, s)
    local b, list = c.falls, {}
    for _, row in ipairs(s.stats.Deaths.rows) do
        if not row.unconfirmed and not row.sacrifice and #list < 3 then list[#list+1] = row end
    end
    b:SetShown(#list > 0)
    if #list == 0 then return y end
    local label = #list == 1 and T("最先阵亡","First death") or T("最先阵亡","First deaths")
    local total = string.format(T("共 %s 人","%s in all"), (K.crew(s)))
    local span, sum = K.measure(label, 12)+2, K.measure(total, 12)+2
    local right = (b.next and W-29 or W-edge-1)-sum
    K.put(c.lead, b, edge-1, 4, span, 20)
    c.lead:SetText(label)
    K.put(c.count, b, right, 4, sum, 20)
    c.count:SetText(total)
    -- What the arrows and the word behind the player's own name take, then the names.
    local own, fixed, names = K.measure(F.me, 11)+3, 22*(#list-1), 0
    for i, row in ipairs(list) do
        c.order[i].wide = K.measure(F.displayName(s, row), 12)+2
        names = names+c.order[i].wide
        if row.mine and not F.db.hideNames then fixed = fixed+own end
    end
    local x, line, room = edge-1+span+5, 4, W-2*edge
    if x+fixed+names > right-6 then x, line = edge-1, 24 end
    local most = fixed+names > room and (room-fixed)/#list or room
    c.me:Hide()
    for i, part in ipairs(c.order) do
        local row = list[i]
        part.name:SetShown(row ~= nil)
        part.arrow:SetShown(row ~= nil and i > 1)
        if row then
            if i > 1 then
                K.put(part.arrow, b, x+5, line+4)
                x = x+22
            end
            local wide = math.min(part.wide, most)
            K.put(part.name, b, x, line, wide, 20)
            part.name:SetText(F.displayName(s, row))
            K.classInk(part.name, row)
            x = x+wide
            if row.mine and not F.db.hideNames then
                K.put(c.me, b, x+1, line, own-1, 20)
                c.me:Show()
                x = x+own
            end
        end
    end
    local tall = line+24
    K.put(b, c, 1, y)
    K.resize(b, W-2, tall)
    return y+tall
end
local function ranking(c, s)
    local key = ui.glanceMode
    K.choose(c.modes, key == "HealingDone" and 2 or 1)
    local data, meta = s.stats[key], F.metric[key]
    local rows, rate = data.rows, K.rate(key, data)
    local total, d = K.total(s, key), s.duration and s.duration > 0 and s.duration
    local label, figure = T("团队","Team ") .. meta.rate, total and d and F.whole(total/d)
    if figure and K.measure(label, 12)+6+K.measure(figure, 12) > c.figure.w then label = meta.rate end
    c.figure:Set(figure and {{{label, "muted"}, {figure, "text"}}} or {})
    local top, mine = 0, nil
    for i, row in ipairs(rows) do
        top = math.max(top, K.value(row, rate) or 0)
        if row.mine and not mine then mine = i end
    end
    -- Your own line takes the last place when you are not in the top five. The bars begin after the
    -- longest of the names on the card.
    local ranks, shown = {1, 2, 3, 4, mine and mine > 5 and mine or 5}, {}
    for i, n in ipairs(ranks) do shown[i] = rows[n] end
    local names = K.nameRoom(s, shown)
    for i, b in ipairs(c.rows) do
        local row = shown[i]
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            b:Fit(22, names)
            K.paintMember(b, s, row, ranks[i], K.value(row, rate), top, false)
            b.cells[1]:SetText(fmt(row.amount))
            b.cells[2]:SetText(rate and fmt(row.rate) or "")
        end
    end
    c.waiting:SetShown(#rows == 0)
    if #rows == 0 then c.waiting:SetText(K.nothing(data)) end
    for _, b in ipairs(c.tiles) do
        local value = K.total(s, b.key)
        local text = b.key == "Deaths" and K.fallen(s.stats.Deaths)
            or value and (b.key == "AvoidableDamageTaken" and fmt(value) or F.whole(value)) or "—"
        K.say(b.value, text, b.key == "Deaths" and text ~= "0" and text ~= "—" and "red" or "text")
    end
    local v = F.verdict(s)
    local row, b = v.who, c.fall
    b.row = row
    b:SetEnabled(row ~= nil)
    K.reglyph(b.sign, row and "skull" or v.tone == "green" and "check" or "alert")
    K.tint(b.sign, row and "red" or v.tone)
    local words, room = {{v.count, row and "muted" or "secondary", drop=row and 1 or 0}}, W-2*edge-24
    if row then
        words = {{v.when, "red"}, {unit=row, size=14}, {F.displayName(s, row), class=row, cut=true}}
        if s.review.deaths > 1 then table.insert(words, 1, {v.count, "muted", drop=1}) end
    end
    -- The spell has at least a share of the line, and all that the words before it leave.
    b.hit:Set(row and v.hit and {{{icon=v.hit.icon, size=14}, {v.hit.name, "secondary", cut=true}}} or {}, math.max(110, room-8-K.span({words})))
    b.who:Set({words}, room-(b.hit.total or 0))
end

-- Draws a pull into a card and returns its height. "number" is the pull in the list of attempts.
local function paint(c, s, number, record)
    local preview = s.preview
    s = preview or s
    local live, ready = c.close ~= nil, s.stats and true or false
    local boss = F.bossFor(s)
    local wipe = ready and s.result == "wipe"
    local ranked = ready and not wipe
    c.face:Boss(boss, s)
    -- The player's own record needs no meter, and a class without mana has none. Beside a ranking
    -- there is only room for the way to it.
    local held = live and record and #record.rows > 0 or false
    local listed = held and not ranked
    local own = held and K.measure(c.mana.label:GetText(), 12)+2 or 0
    head(c, s, preview and T("未对上的分段","Unmatched segment") or F.fightName(s), number, held and ranked and own+30 or 0)
    local compared = wipe and number and F.pulls.compare(number)
    compared = compared and compared.fell and compared.before and compared
    c.since:Set(compared and {{{T("集中减员","Death cluster"), "muted"}, {compared.fell}},
        {{T("上一次","Previous"), "muted"}, {compared.before, "secondary"}, drop=1}} or {})
    local y = compared and 84 or 58
    if wipe then y = falls(c, verdict(c, y, s)+8, s)
    elseif ready then c.box:Hide()
    else
        local off = F.hint and T("读不到伤害统计","Damage meter unavailable")
        local waits = not off and not s.candidate and (F.pending or s.dirty)
        local words = off or waits and T("正在读取统计…","Reading the meter…") or T("这一场没有统计","No numbers for this fight")
        local note = not waits and (not off and s.candidate and F.previewNote(s.candidate) or F.unread(s, off)) or nil
        y = say(c, y, off and "gold", off and "alert" or waits and "refresh" or "help", {{{words, "text", 14, cut=true}}}, nil, nil, note)+12
    end
    c.falls:SetShown(wipe and c.falls:IsShown())
    if not live then return y+6 end

    for _, part in ipairs({c.modes, c.band, c.tiles[1], c.tiles[2], c.tiles[3], c.tiles[4], c.fall}) do part:SetShown(ranked) end
    if ranked then ranking(c, s) else
        c.figure:Set({})
        c.waiting:Hide()
        for _, b in ipairs(c.rows) do b:Hide() end
    end
    if ranked then y = 286 end
    -- After a wipe the player reads his own pull right under that of the raid.
    local low = c.mine:Set(wipe and s or nil, y+4)
    c.rules[3]:SetShown(low > y+4)
    if low > y+4 then
        K.put(c.rules[3], c, 1, y)
        y = low+6
    end
    K.put(c.rules[1], c, 1, y)
    c.rules[2]:SetShown(listed)
    c.mana:SetShown(held)
    if held then
        local b, tall = c.mana, listed and 28 or 22
        K.resize(b, listed and W-2 or own+22, tall)
        K.put(b, c, listed and 1 or W-edge-own-20, listed and y+1 or 27)
        K.put(b.sign, b, listed and edge-1 or 3, (tall-13)/2)
        K.put(b.label, b, listed and edge+18 or 20, listed and 0 or 3, own, listed and 28 or 16)
        b.next:SetShown(listed)
        c.uses:Set(listed and uses(record) or {}, W-26-edge-26-own)
        if listed then
            y = y+29
            K.put(c.rules[2], c, 1, y)
        end
    end
    -- Loot matters after a kill. Otherwise one button takes the whole foot.
    local loot = ranked and F.moduleEnabled("loot") and s.result == "kill" and boss ~= nil and (boss.guide ~= nil or not F.journalImpl)
    local wide = loot and W/2-edge-4 or W-2*edge
    c.loot:SetShown(loot or false)
    K.put(c.loot, c, W/2+4, y+11)
    K.put(c.open, c, edge, y+11)
    K.resize(c.open, wide, 28)
    K.put(c.open.caption, c.open, 4, 0, wide-8, 28)
    y = y+51
    if not c.stays then
        K.put(c.track, c, 5, y)
        K.put(c.left, c, 5, y)
        y = y+3
    end
    return y
end

function F.sampleCard(parent)
    local c = build(K.frame("Frame", parent, 0, 0, W, 200), false)
    c.pull = F.sample()
    return c
end
function F.paintSample(c)
    local tall = paint(c, c.pull)
    K.resize(c, W, tall)
    return tall
end

local function create()
    local c = CreateFrame("Frame", "ForeverLensGlance", UIParent)
    ui.glance = c
    c:Hide()
    c:SetSize(W, 200)
    c:SetFrameStrata("MEDIUM")
    c:SetClampedToScreen(true)
    c:SetMovable(true)
    c:EnableMouse(true)
    c:RegisterForDrag("LeftButton")
    c:SetScript("OnDragStart", function(self) self:StartMoving() end)
    c:SetScript("OnDragStop", function(self)
        self:StopMovingOrSizing()
        local x, y = self:GetCenter()
        local cx, cy = UIParent:GetCenter()
        if x and cx then F.db.glanceX, F.db.glanceY = x-cx/self:GetScale(), y-cy/self:GetScale() end
    end)
    c:SetScript("OnHide", K.syncTip)
    c:SetScript("OnUpdate", function(self)
        if self.leaves then self.left:SetWidth(math.max(1, (W-10)*math.min(1, linger(self)/stay))) end
    end)
    build(c, true)
end
local function wanted(p)
    local mode = F.db.glance
    return mode == "boss" or (mode == "wipe" and p.result == "wipe")
end
-- Sessions asks before it decides whether a fresh segment is worth reading now.
function F.glanceWanted(p)
    return p and p.encounter and wanted(p) and not (ui.root and ui.root:IsShown()) or false
end
function F.glance(p)
    if not F.glanceWanted(p) or F.locked() then return end
    if not ui.glance then create() end
    local c = ui.glance
    -- A wipe is talked about, so its card stays. The time of the other begins with its numbers.
    c.personal, c.stays, c.leaves, c.phase = p.personal, p.result == "wipe", nil, nil
    token = token+1
    ui.glanceMode = "DamageDone"
    c:Show()
end
function F.drawGlance()
    local c = ui.glance
    if not c or not c:IsShown() then return end
    K.retheme()
    local s = F.current
    if not s or F.demo or F.locked() then c:Hide(); return end
    local phase = (s.preview or s).stats and "ready" or (F.pending or s.dirty) and "wait" or "none"
    if not c.stays and phase ~= "wait" and phase ~= c.phase then
        c.leaves = GetTime()+stay
        wait(c)
    end
    c.phase = phase
    local tall = paint(c, s, s.pull, c.personal)
    c.track:SetShown(c.leaves ~= nil)
    c.left:SetShown(c.leaves ~= nil)
    if c:GetHeight() ~= tall then
        K.resize(c, W, tall)
        F.placeGlance()
    end
end
