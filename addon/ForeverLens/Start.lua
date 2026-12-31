-- The page in place of a report: nothing recorded yet, no numbers to read, or no segment for a fight.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
-- First use, an unavailable meter and an unmatched result are different
-- states. Each keeps a way to the sample, the guides and the log settings.
local start = {}
F.sections.Start = start
local page = {title=T("战报","Report")}
F.pages.start = page
-- The text edge of the main card, its bottom row and the height of what stands below it.
local edge, foot, low, gap = 24, 40, 132, 12
-- One line of the bottom row.
local line = 28
local faces = 24

-- The class of the character that is logged in: the two class pages open on it.
function start.class()
    local name, class = nil, nil
    if type(UnitClass) == "function" then
        local ok, first, second = pcall(UnitClass, "player")
        if ok then name, class = F.text(first), F.text(second) end
    end
    return name and class and {name=name, class=class} or nil
end
-- A way to another page: an icon on a block, its name and the class the page opens on. A card has
-- a second line for the class, with "note" behind it. A low tile has the class behind the name.
function start.entry(parent, icon, label, note, action)
    local b = K.button(parent, 0, 0, 200, 40, "", action, nil, "plain")
    b.plate = K.paintCard(b, 0, 0, 200, 40, "panel", "line", 4)
    b.block = K.round(b, 0, 0, 28, 28, "surface", "BORDER")
    b.mark = K.glyph(b, icon, 0, 0, 15, "accent")
    b.name = K.elide(K.text(b, 0, 0, 10, 18, label, note and 14 or 12))
    b.badge = K.icon(b, 0, 0, 14)
    b.class = K.elide(K.text(b, 0, 0, 10, 18, "", 12))
    b.more = K.elide(K.text(b, 0, 0, 10, 18, "", 12, "muted"))
    b.arrow = K.glyph(b, "next", 0, 0, 13, "faint")
    b.label, b.note = label, note
    return b
end
-- Whether a low tile of this width has room for the name of the class behind its own.
function start.roomy(b, w, class) return K.measure(b.label, 12)+K.measure(class.name, 12)+30 <= w-69 end
-- "short" leaves the name of the class out of a low tile. Its icon stays.
function start.paintEntry(b, x, y, w, h, class, short)
    local card = b.note ~= nil
    local size, side = card and 36 or 28, card and 12 or 6
    local inner, top = math.floor(size/2)+1, (h-size)/2
    local from, arrow = side+size+(card and 12 or 8), w-(card and 25 or 21)
    K.put(b, b:GetParent(), x, y)
    K.resize(b, w, h)
    K.put(b.block, b, side, top, size, size)
    K.put(b.mark, b, side+(size-inner)/2, top+(size-inner)/2, inner, inner)
    K.put(b.arrow, b, arrow, (h-13)/2)
    local room, span = arrow-6-from, class and K.measure(class.name, 12)+2 or 0
    if card then
        local at = class and 22+span or 0
        K.put(b.name, b, from, top-1, room, 18)
        if class then b.badge:Move(from, top+21) end
        K.put(b.class, b, from+18, top+19, math.max(1, span), 18)
        b.more:SetText((class and "·  " or "") .. b.note)
        K.put(b.more, b, from+at, top+19, room-at, 18)
    else
        local wide = math.min(K.measure(b.label, 12)+2, room-(class and 22 or 0))
        K.put(b.name, b, from, 0, wide, h)
        if class then b.badge:Move(from+wide+8, (h-14)/2) end
        K.put(b.class, b, from+wide+26, 0, math.max(1, span), h)
    end
    b.badge:SetShown(class ~= nil)
    b.class:SetShown(class ~= nil and not short)
    if class then
        b.badge:Unit(class)
        b.class:SetText(class.name)
        K.classInk(b.class, class)
    end
end

local function log() F.open("desktop") end
local function mana() F.personalMana.openReport() end
local function guides() F.openGuide("", true) end
-- What the button of the second item does. Its label asks the same question.
local function choices()
    local inside, kind = F.zone()
    return F.db.auto and inside and not F.autoFor(kind) or not (F.db.autoRaid or F.db.autoParty)
end
local function record()
    if choices() then F.open("settings"); return end
    F.db.auto = true
    F.syncLog(true)
    F.checkInstance()
    F.draw()
end
-- What a report needs, side by side: a check for a setting that is on, a dot for the log, and
-- gold with the button that helps where the player would miss something later.
local function check(v, title, label, run, primary)
    local c = K.frame("Frame", v, 0, 0, 100, line)
    c.dot = K.round(c, 3, (line-6)/2, 6, 6, "faint", "ARTWORK", 1, "dot")
    c.glyph = K.glyph(c, "check", 0, (line-13)/2, 13, "green")
    c.title = K.text(c, 19, 0, 80, line, title, 12, "muted")
    c.value = K.text(c, 0, 0, 80, line, "", 12, "secondary")
    c.fix = K.button(c, 0, 3, 40, 22, label, run, nil, "control")
    if primary then K.primary(c.fix) end
    return c
end
-- "how" is on or warn for a setting; log, wait (gold) or idle for the log. Returns the width.
local function paintCheck(c, how, title, value, fix)
    local setting = how == "on" or how == "warn"
    c.dot:SetShown(not setting)
    c.glyph:SetShown(setting)
    if setting then
        K.reglyph(c.glyph, how == "on" and "check" or "alert")
        K.tint(c.glyph, how == "on" and "green" or "gold")
    else K.fill(c.dot, how == "log" and "green" or how == "wait" and "gold" or "faint") end
    local w, span = K.measure(title, 12)+2, K.measure(value, 12)+2
    K.put(c.title, c, 19, 0, w, line)
    c.title:SetText(title)
    K.put(c.value, c, 23+w, 0, span, line)
    K.say(c.value, value, (how == "warn" or how == "wait") and "gold" or "secondary")
    local wide = 23+w+span
    c.fix:SetShown(fix ~= nil)
    if fix then
        local b = K.measure(fix, 12)+20
        c.fix.caption:SetText(fix)
        K.resize(c.fix, b, 22)
        K.put(c.fix.caption, c.fix, 4, 0, b-8, 22)
        K.put(c.fix, c, wide+8, 3)
        wide = wide+8+b
    end
    c:SetWidth(wide)
    return wide
end

-- The state of the page: how its mark looks, a title and what there is to say about it.
local function read(s, locked, ready)
    local logging, inside, kind = F.logging(), F.zone()
    if locked then
        return "gold", "swords", T("战斗中","In combat"), T("战斗中没有数字，脱战后更新","No numbers during combat. They update right after.")
    end
    if F.hint then
        local title = T("读不到伤害统计","Damage meter unavailable")
        return "gold", "alert", title, F.unread(s, title)
    end
    if s then
        local other = s == F.unlinked and (s.preview or s.candidate)
        if not other and (s.dirty or F.pending) then return "plain", "refresh", T("正在读取统计…","Reading the meter…") end
        return "plain", "help", T("这一场没有统计","No numbers for this fight"),
            other and F.previewNote(other) or F.unread(s)
    end
    -- A page that promises reports is not ready while the source of their numbers is off.
    if F.meterOn() == false then
        return "gold", "alert", T("伤害统计未开启","Damage meter is off"), T("战报的数字来自它。","Every report takes its numbers from it.")
    end
    local here = T("脱战后可在这里查看首领战报。","Boss reports appear here after combat.")
    if logging and ready and not F.advanced() then
        return "gold", "dot", F.logLabel(), T("这份日志是手动开始的，停止后重新开始才有站位","This log was started by hand. Stop it and start it again to get positions.")
    elseif logging and ready then return "green", "dot", F.logLabel(), here
    elseif not logging and (kind == "pvp" or kind == "arena") then
        return "plain", "ban", T("战场和竞技场","Battlegrounds and arenas"), T("PvP 不自动记录","PvP fights are not logged automatically.")
    elseif K.resumable() then
        return "gold", "pause", T("已暂停记录","Log paused"), T("副本内的日志已停止","The log was stopped in this instance.")
    elseif logging == false and not F.hasAuto() then
        return "green", "check", T("已就绪","All set"), T("游戏内战报照常，不写战斗日志","Reports in the game work as usual. No combat log is written.")
    elseif not ready and not (logging == false and inside and not F.autoFor(kind)) then
        return "gold", "alert", T("高级战斗日志未开启","Advanced combat logging is off"),
            T("日志里没有站位，桌面端回放不了","The log has no positions, so the desktop app cannot replay it."),
            logging and F.ownLog and T("开启后另起一份日志","Turning it on starts a new log file.") or nil
    end
    return "green", "check", T("已就绪","All set"), logging == nil and here
        or not F.db.autoParty and T("仅团本自动写入日志。脱战后可查看首领战报。","Only raids are logged automatically. Boss reports appear here after combat.")
        or not F.db.autoRaid and T("仅五人本自动写入日志。脱战后可查看首领战报。","Only dungeons are logged automatically. Boss reports appear here after combat.")
        or T("五人本和团本自动写入日志。脱战后可查看首领战报。","Raids and dungeons are logged automatically. Boss reports appear here after combat.")
end

-- The bosses of an instance in the order they are met. A mark under a face says what the last
-- visit left there, and a click opens the guide.
local function strip(v)
    local box = K.card(v, 0, 0, K.width, low-24, "panel", "hair")
    box.faces = {}
    for i = 1, faces do
        local b = K.button(box, 0, 0, 52, 76, "", function(self)
            if F.moduleEnabled("guide") then F.openGuide(tostring(self.boss.encounter)) end
        end, nil, "plain")
        b.hover:Hide()
        b.hover = nil
        b.icon = K.icon(b, 0, 0, 52)
        b:SetScript("OnEnter", function(self)
            if F.moduleEnabled("guide") then K.fill(self.icon.edge, "accent") end
            K.enter(self)
        end)
        b:SetScript("OnLeave", function(self)
            K.fill(self.icon.edge, "line")
            K.leave(self)
        end)
        b.done = K.glyph(b, "check", 0, 0, 14, "green")
        b.left = K.text(b, 0, 0, 60, 16, "", 12, "red", "CENTER")
        box.faces[i] = b
    end
    return box
end
local function paintStrip(box, list, visit)
    local n = math.min(#list, faces)
    local space = n > 13 and 6 or 8
    local size = math.min(52, math.floor((K.width-2*edge-(n-1)*space)/n))
    local below = visit and 24 or 0
    local x, y = edge, math.floor((low-24-size-below)/2)
    for i, b in ipairs(box.faces) do
        local boss = i <= n and list[i] or nil
        b:SetShown(boss ~= nil)
        if boss then
            local last = visit and visit.bosses[boss.encounter]
            local fell = last and last.kills > 0
            local left = last and not fell and last.wipes or 0
            b.boss = boss
            K.put(b, box, x, y)
            K.resize(b, size, size+below)
            b.icon:Resize(size, 0, 0)
            b.icon:Boss(boss)
            b.done:SetShown(fell or false)
            K.put(b.done, b, (size-14)/2, size+9)
            b.left:SetText(left > 0 and string.format(T("%d 次","%d×"), left) or "")
            K.put(b.left, b, -space/2, size+8, size+space, 16)
            b.tip = boss.name .. (fell and "\n" .. T("上次已击杀","Killed on the last visit")
                or left > 0 and "\n" .. string.format(T("上次 %d 次未击杀","Wipes on the last visit: %d"), left) or "")
            x = x+size+space
        end
    end
end
-- What the last evening in this instance came to.
local function recall(visit)
    if not visit then return end
    local day, stuck = visit.when and F.pulls.day(visit.when, true), visit.stuck
    local when = day and " " .. day or ""
    if visit.kills > 0 and stuck then
        return string.format(T("上次%s：击杀 %d，%s %d 次未击杀","Last visit%s: %d killed, wipes on %s: %d"), when, visit.kills, stuck.name, stuck.wipes)
    elseif stuck then return string.format(T("上次%s：%s %d 次未击杀","Last visit%s: no kills, wipes on %s: %d"), when, stuck.name, stuck.wipes) end
    return visit.kills > 0 and string.format(T("上次%s：击杀 %d","Last visit%s: %d killed"), when, visit.kills) or nil
end

-- The way to the desktop app, and what goes with the log it reads.
local function desktop(v)
    local box = K.card(v, 0, 0, 404, low, "panel", "hair")
    K.round(box, 12, 12, 36, 36, "surface", "BORDER")
    K.glyph(box, "monitor", 20, 20, 19, "secondary")
    K.text(box, 60, 11, 332, 18, T("桌面端","Desktop app"), 14)
    K.elide(K.text(box, 60, 31, 332, 18, T("时间轴、站位回放、多次尝试对比","Timelines, position replay, pull comparison"), 12, "muted"))
    F.copy.offer(box, 60, 60)
    box.logs = K.link(box, 60, low-34, 22, F.copy.tool, log)
    box.import = K.link(box, 76+box.logs:GetWidth(), low-34, 22, T("团队回蓝导入","Import team mana"), function() F.personalMana.openReport("team") end)
    return box
end

local function action(v, label, run, primary)
    local b = K.button(v, 0, 0, K.measure(label, 12)+28, 28, label, run, nil, "control")
    return primary and K.primary(b) or b
end
function start.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    local hero = K.card(v, 0, 0, K.width, 336, "panel", "hair")
    v.hero = hero
    -- It runs to the rim of the card on the right and has faded out where the text begins.
    v.scene = K.scene(hero, 308, 1, 511, 295, .9, true, "panel", {{0, 0}, {.22, .18}, {.58, .7}, {.86, 1}, {1, 1}, corner=true}, 96)
    v.disc = K.round(hero, edge, 0, 44, 44, "surface", "BORDER", 1, "dot")
    v.sign = K.glyph(hero, "check", edge+11, 0, 22, "green")
    v.point = K.round(hero, edge+16, 0, 12, 12, "green", "ARTWORK", 1, "dot")
    v.caption = K.text(hero, edge, 0, 560, 34, "", 26)
    v.note = K.text(hero, edge, 0, 460, 18, "", 12, "secondary", "LEFT", true)
    v.more = K.text(hero, edge, 0, 560, 18, "", 12, "muted")
    v.last = K.elide(K.text(hero, edge, 0, 620, 18, "", 12))
    v.quiet = K.text(hero, edge, 0, 560, 18, T("游戏进新副本时会清空统计，完整记录在战斗日志里","The game clears its meter in a new instance. The combat log has everything."), 12, "muted")
    v.segment = action(hero, T("查看分段","View segment"), F.openSegment, true)
    v.browse = action(hero, T("全部场次","All fights"), F.findSegments, true)
    v.reload = action(hero, T("刷新统计","Refresh"), F.head.reload)
    v.try = action(hero, T("看示例战报","See a sample report"), F.showDemo, true)
    v.logs = K.link(hero, 0, 0, 22, F.copy.tool, log)
    v.mana = K.link(hero, 0, 0, 22, T("回蓝记录","Mana history"), mana)
    v.guide = K.link(hero, 0, 0, 22, T("首领攻略","Boss guides"), guides)
    v.order = {v.segment, v.browse, v.reload, v.try, v.logs, v.mana, v.guide}
    v.rule = K.line(hero, 1, 0, K.width-2, false, "hair", "ARTWORK")
    v.lead = K.text(hero, edge, 0, 60, line, T("状态","Status"), 12, "faint")
    v.checks = {
        check(hero, F.text(_G.DAMAGE_METER_LABEL) or T("伤害统计","Damage meter"), T("刷新统计","Refresh"), function()
            if F.meterOn() == false then F.setMeter(true) else F.head.reload() end
        end),
        check(hero, T("副本自动记录","Auto logging"), T("开启","Turn on"), record),
        check(hero, T("高级战斗日志","Advanced combat logging"), T("开启","Turn on"), function() F.setAdvanced(true) end, true),
    }
    v.title = K.elide(K.text(v, 0, 0, K.width, 18, "", 12, "faint"))
    v.bosses = strip(v)
    v.best = start.entry(v, "crown", T("BiS 配装","BiS gear"), T("毕业推荐","recommended gear"), function() F.bestMode("best") end)
    v.talents = start.entry(v, "talents", T("推荐天赋","Talent builds"), T("推荐加点","recommended points"), function() F.bestMode("talents") end)
    v.desktop = desktop(v)
    return v
end

-- The three items stand in one line. A language that needs more room takes more lines.
local function status(v, tall, ready)
    local logging, inside, kind = F.logging(), F.zone()
    local meter, auto, advanced = v.checks[1], v.checks[2], v.checks[3]
    local title, scope = T("副本自动记录","Auto logging"), nil
    if not F.hasAuto() then scope = T("已关闭","Off")
    elseif not F.db.autoParty then scope = T("仅团本","Raids only")
    elseif not F.db.autoRaid then scope = T("仅五人本","Dungeons only") end
    if scope then title = title .. "  ·  " .. scope end
    local paused = K.resumable()
    local how = logging and (F.advanced() and "log" or "wait") or paused and "wait" or "idle"
    -- Nothing is missing while a log runs, whoever started it.
    local off = not F.hasAuto() or inside and not F.autoFor(kind)
    local fix = logging == false and (paused or off) and (choices() and T("设置","Settings") or T("开启","Turn on")) or nil
    local dark = F.meterOn() == false
    local widths = {
        dark and paintCheck(meter, "warn", meter.title:GetText(), T("未开启","Off"), T("开启","Turn on"))
            or F.hint and paintCheck(meter, "warn", meter.title:GetText(), T("不可用","Unavailable"), T("刷新统计","Refresh"))
            or paintCheck(meter, "on", meter.title:GetText(), T("已开启","On")),
        paintCheck(auto, how, title, F.logLabel(), fix),
        ready and paintCheck(advanced, "on", advanced.title:GetText(), T("已开启","On"))
            or paintCheck(advanced, "warn", advanced.title:GetText(), T("未开启","Off"), T("开启","Turn on")),
    }
    local lead = K.measure(v.lead:GetText(), 12)+2
    local space = math.floor((K.width-2*edge-lead-widths[1]-widths[2]-widths[3])/3)
    space = space < 14 and 28 or math.min(28, space)
    local from, rows = edge+lead+space, 1
    local x = from
    for i, c in ipairs(v.checks) do
        if x > from and x+widths[i] > K.width-edge then x, rows = from, rows+1 end
        c.from, c.row = x, rows
        x = x+widths[i]+space
    end
    local top = tall-foot-(rows-1)*line
    local y = top+(foot-line)/2
    K.put(v.rule, v.hero, 1, top)
    K.put(v.lead, v.hero, edge, y, lead, line)
    for _, c in ipairs(v.checks) do K.put(c, v.hero, c.from, y+(c.row-1)*line) end
    return top
end
local tones = {gold="gold", green="green"}
function start.render(v, s, locked)
    -- The client's setting, and whether our own running log has it too. A log the player
    -- started keeps its format whatever the setting says, and the title names it then.
    local ready = F.advancedOn() and (F.advanced() or not F.ownLog)
    local tone, sign, title, note, more = read(s, locked, ready)
    local zone = F.instFor(s)
    local list = not s and zone and #zone.bosses > 0 and zone.bosses or nil
    local visit = list and F.pulls.visit(tonumber(zone.key:match("^%d+"))) or nil
    local tall = s and 294 or 336
    K.put(v, v:GetParent(), 0, s and 0 or 4)
    K.resize(v.hero, K.width, tall)
    local top = status(v, tall, ready)
    K.fitScene(v.scene, top-1)
    K.paintScene(v.scene, zone or F.instFor({encounter=3341}))

    local quiet = not s and not locked
    local missing = s and s == F.unlinked and not locked and not F.hint
    local other = missing and (s.preview or s.candidate)
    v.segment:SetShown(other and true or false)
    v.browse:SetShown(missing and not other and not F.pending and #F.history > 1 or false)
    v.reload:SetShown(s and not locked and not F.hint or false)
    v.try:SetShown(quiet and not list and not F.demo)
    v.logs:SetShown(quiet and list ~= nil)
    v.mana:SetShown(not s and not F.personalMana.noMana())
    v.guide:SetShown(F.moduleEnabled("guide") and not list and (quiet or locked))
    local high = 0
    for _, b in ipairs(v.order) do high = b:IsShown() and math.max(high, b:GetHeight()) or high end
    local last = quiet and recall(visit) or nil
    v.last:SetText(last or "")
    v.quiet:SetShown(last ~= nil)

    v.caption:SetText(title)
    K.put(v.caption, v.hero, edge, 0, K.measure(title, 26)+8, 34)
    local lines = note and math.max(18, K.fit(v.note, K.clauses(note, 460, 12), 460, 12)) or 0
    if not note then v.note:SetText("") end
    v.more:SetText(more or "")
    local block = 44+12+34+(note and 2+lines or 0)+(more and 18 or 0)+(last and 16+40 or 0)+(high > 0 and (last and 8 or 16)+high or 0)
    local y = math.floor((top-block)/2)
    K.put(v.disc, v.hero, edge, y)
    K.put(v.sign, v.hero, edge+11, y+11)
    K.put(v.point, v.hero, edge+16, y+16)
    K.fill(v.disc, tones[tone] or "surface", tones[tone] and .18 or 1)
    v.sign:SetShown(sign ~= "dot")
    v.point:SetShown(sign == "dot")
    if sign == "dot" then K.fill(v.point, tone)
    else K.reglyph(v.sign, sign); K.tint(v.sign, tones[tone] or "muted") end
    y = y+56
    K.put(v.caption, v.hero, edge, y)
    y = y+36
    K.put(v.note, v.hero, edge, y, 460, math.max(18, lines))
    y = y+lines
    K.put(v.more, v.hero, edge, y)
    y = y+(more and 18 or 0)+16
    if last then
        K.put(v.last, v.hero, edge, y)
        K.put(v.quiet, v.hero, edge, y+22)
        y = y+48
    end
    local x, before = edge, nil
    for _, b in ipairs(v.order) do
        if b:IsShown() then
            local h = b:GetHeight()
            -- Two buttons stand close together. A link has no edge and needs more room.
            if before then x = x+(before == 28 and h == 28 and 8 or 16) end
            K.put(b, v.hero, x, y+(high-h)/2)
            x, before = x+b:GetWidth(), h
        end
    end

    v.title:SetShown(list ~= nil)
    v.bosses:SetShown(list ~= nil)
    v.desktop:SetShown(not list)
    y = tall+gap
    if list then
        v.title:SetText(string.format(T("%s的首领","Bosses in %s"), zone.name))
        K.put(v.title, v, 0, y)
        K.put(v.bosses, v, 0, y+24)
        paintStrip(v.bosses, list, visit)
    end
    -- Without the two class pages the desktop app has the whole line.
    local cards, class = {}, start.class()
    for _, key in ipairs({"best", "talents"}) do
        local shown = not list and F.moduleEnabled(key)
        v[key]:SetShown(shown)
        if shown then cards[#cards+1] = v[key] end
    end
    for i, b in ipairs(cards) do
        local h = (low-gap*(#cards-1))/#cards
        start.paintEntry(b, 0, y+(i-1)*(h+gap), 404, h, class)
    end
    K.put(v.desktop, v, #cards > 0 and 416 or 0, y)
    K.resize(v.desktop, #cards > 0 and 404 or K.width, low)
    for _, c in ipairs(v.checks) do K.can(c.fix, not locked) end
    for _, b in ipairs({v.browse, v.segment}) do K.can(b, not locked) end
end

function page.subtitle()
    if F.hint and not F.locked() then return end
    local zone = F.instFor()
    return zone and zone.name or T("还没有首领战记录","No boss fights yet")
end
function page.create(parent)
    start.frame = start.create(parent)
    return start.frame
end
function page.render(v, locked) start.render(v, F.current, locked) end
