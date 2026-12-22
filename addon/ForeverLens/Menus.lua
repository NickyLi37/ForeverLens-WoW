-- Popovers over the panel: the fight picker, the settings and the note on
-- where the full log goes. Each closes on Esc or a click anywhere else.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui

-- This login's fights, newest first. Boss pulls are grouped by instance;
-- everything else folds into one line.
local picker, slots = {}, 11
F.menus.picker = picker
local modes = {T("全部","All"), T("只看首领","Bosses"), T("只看未击杀","Wipes")}
-- A segment whose every table is empty or unreadable is not worth opening.
local function readable(snap)
    if not snap or not snap.stats then return false end
    for _, meta in ipairs(F.metrics) do
        local data = snap.stats[meta.key]
        if data and data.known and (#data.rows > 0 or (data.total or 0) > 0) then return true end
    end
    return false
end
local function fresh(item)
    local snap = item.id and F.cache[item.id]
    return snap and not snap.dirty and snap or nil
end
local function pick(b)
    local box = ui.picker
    if b.fold then
        box.unfolded = not box.unfolded
        F.draw()
        return
    end
    local item = b.index and F.history[b.index]
    if not item or F.locked() then return end
    if item.id then
        -- Read it before leaving the list. A fight that cannot be read keeps
        -- the list open and says so; the next refresh may try again.
        local snap = fresh(item) or (not F.hint and F.snapshot(item)) or nil
        if not readable(snap) then
            item.unreadable, F.cache[item.id], box.warning = true, nil, true
            F.draw()
            return
        end
        F.cache[item.id] = snap
    end
    F.closeMenu()
    F.select(b.index)
    F.draw()
end
function picker.create(root)
    local box = K.popover(root, K.width-372, 66, 360, 392, F.closeMenu)
    ui.picker = box
    box.mode, box.offset = 1, 0
    box.filter = K.segment(box, 8, 5, 22, modes, function(i)
        if box.mode == i then return end
        box.mode, box.offset, box.native = i, 0, nil
        F.draw()
    end, 12)
    K.line(box, 1, 32, 358)
    box.rows = {}
    for i = 1, slots do
        local b = K.button(box, 4, 33+(i-1)*28, 348, 28, "", pick, nil, "plain")
        b.chosen = K.block(b, 0, 0, 348, 28, "surface")
        b.face = K.icon(b, 6, 4, 20)
        b.title = K.elide(K.text(b, 34, 0, 146, 28, "", 12))
        b.result = K.text(b, 182, 0, 64, 28, "", 12, "muted")
        b.length = K.text(b, 248, 0, 44, 28, "", 12, "muted", "RIGHT")
        b.clock = K.text(b, 296, 0, 46, 28, "", 12, "faint", "RIGHT")
        b.group = K.text(b, 8, 0, 320, 28, "", 12, "faint")
        b.arrow = K.glyph(b, "next", 330, 9, 10, "faint")
        box.rows[i] = b
    end
    box.thumb = K.thumb(box, 354, 33, slots*28)
    box.empty = K.text(box, 30, 110, 300, 80, T("还没有可复盘的战斗。\n打完一场团本或地下城战斗并脱战后再查看。",
        "No fights yet. Finish a raid or dungeon pull and leave combat."), 12, "muted", "CENTER", true)
    K.line(box, 1, 342, 358)
    box.note = K.text(box, 12, 346, 336, 18, "", 12, "faint", "LEFT", true)
    box.demo = K.link(box, 10, 366, 20, T("看一场示例战报","See a sample report"), function() F.showDemo() end)
    K.wheel(box, function(delta)
        local target = K.clamp(box.offset+delta*3, slots, box.total or 0)
        if target == box.offset then return end
        box.offset = target
        F.draw()
    end)
    return box
end
function picker.opened(box)
    box.offset, box.unfolded, box.warning, box.native = 0, false, nil, nil
end
-- Open real segments in their original chronological order even if the
-- previous filter hid them, or the game did not supply a boss name.
function F.findSegments()
    if F.locked() or F.hint or not F.unlinked or F.current~=F.unlinked then return end
    F.open("picker")
    local box=ui.picker
    box.mode, box.offset, box.native = 1, 0, true
    F.draw()
end
function picker.render(box, locked)
    K.choose(box.filter, box.mode)
    local lines, trash, zone, stale = {}, {}, nil, false
    -- A fight with a result or the client's own mark is a boss pull even when
    -- the catalogue does not know the boss. Those are listed under no instance.
    local other = {name=T("其他首领战","Other boss fights")}
    local native=box.native and F.unlinked and F.current==F.unlinked and box.mode==1
    for index, item in ipairs(F.history) do
        local boss = F.bossFor(item)
        stale = stale or item.unreadable or false
        local place = boss and boss.zone or ((item.result or item.boss) and other) or nil
        if native then
            if item.id then lines[#lines+1]={item=item,index=index,boss=boss} end
        elseif place and (box.mode ~= 3 or item.result == "wipe") then
            if place ~= zone then
                zone = place
                lines[#lines+1] = {zone=zone}
            end
            lines[#lines+1] = {item=item, index=index, boss=boss}
        elseif not place then trash[#trash+1] = {item=item, index=index} end
    end
    -- While the meter is unavailable, only what was already read can be opened.
    local hint = not locked and F.hint or nil
    if box.mode == 1 and #trash > 0 then
        lines[#lines+1] = {fold=#trash}
        if box.unfolded then
            for _, line in ipairs(trash) do lines[#lines+1] = line end
        end
    end
    box.offset, box.total = K.clamp(box.offset, slots, #lines), #lines
    for i, b in ipairs(box.rows) do
        local line = lines[box.offset+i]
        b:SetShown(line ~= nil)
        if line then
            local item = line.item
            b.index, b.fold = line.index, line.fold
            b.face:SetShown(item ~= nil)
            b.arrow:SetShown(line.fold ~= nil)
            b.chosen:SetShown(item ~= nil and line.index == F.index and not F.demo)
            b.tip = nil
            if not item then
                b:SetEnabled(not line.zone)
                b:SetAlpha(1)
            else K.can(b, not locked and not item.unreadable and (not item.id or not hint or fresh(item) ~= nil)) end
            if item then
                b.face:Boss(line.boss)
                b.title:SetText(item.name)
                local result, tone = F.outcome(item)
                K.say(b.result, result, tone)
                b.length:SetText(F.time(item.duration))
                b.clock:SetText(item.id and F.seen[item.id] or "")
                b.group:SetText("")
                b.tip = item.name .. "  ·  " .. result .. "  " .. F.time(item.duration)
            else
                b.title:SetText("")
                b.result:SetText("")
                b.length:SetText("")
                b.clock:SetText("")
                K.say(b.group, line.zone and line.zone.name
                    or string.format(T("小怪与其他战斗 · %d 场","Trash and other fights · %d"), line.fold), line.zone and "faint" or "secondary")
                if line.fold and b.unfolded ~= box.unfolded then
                    b.unfolded = box.unfolded
                    K.reglyph(b.arrow, box.unfolded and "caret" or "next")
                end
            end
        end
    end
    K.slide(box.thumb, box.offset, slots, #lines)
    box.empty:SetShown(#lines == 0)
    -- A refresh builds a new list, and with it the notice goes.
    box.warning = box.warning and stale or nil
    local note = box.warning and T("分段已更新或统计暂不可读。请点击「刷新统计」重试。",
        "Session changed or unavailable. Click Refresh to try again.") or hint
    K.ink(box.note, note and "gold" or "faint")
    if native and not note then
        note=F.time(F.unlinked.duration).."  ·  "..#lines..T(" 条分段"," sessions")
    end
    note = note or string.format(F.copy.pickerFoot, #F.history)
    -- A notice may need the second line. The sample link waits while it does.
    local tall = K.fit(box.note, note, 336, 12)
    K.put(box.note, box, 12, 346, 336, tall > 18 and math.min(tall, 40) or 18)
    box.demo:SetShown(not F.demo and tall <= 18)
end

-- Settings. Saved per character; nothing here touches the log file itself.
local settings = {}
F.menus.settings = settings
local switches = {
    {"auto", T("副本自动记录","Instance logging"), T("进本或在本内登录时开启。出本只停止本插件开启的记录。","Log dungeons and raids on entry or login. Stop only logs started here.")},
    {"notify", T("本地聊天提示","Private notices"), T("日志状态和战斗结果只在你的聊天框显示。","Show logging and boss results in your chat only.")},
    {"hideNames", T("隐藏成员名","Hide names"), T("仅在面板内用编号代替队员名。原始日志不变。","Use member numbers in this panel. The original log is unchanged.")},
    {"button", T("小地图按钮","Minimap icon"), T("左键开关战报，右键看概览。支持 LibDBIcon 收纳。","Left-click for reports, right-click for the overview. Supports LibDBIcon.")},
}
local glanceNames = {boss=T("首领战后弹出","After boss fights"), wipe=T("仅未击杀时弹出","After wipes only"), off=T("不弹出","Off")}
local wide = 340
local function row(box, n, label, tip)
    local y = 6+(n-1)*30
    local b = K.button(box, 4, y, wide-8, 30, "", nil, tip, "plain")
    b.caption:SetJustifyH("LEFT")
    b.caption:SetText(label)
    b.tipSide = "ANCHOR_LEFT"
    return b, y
end
-- A row that only names the control on it does not take the pointer. The row
-- and its control sit on one frame level, where the client alone picks who gets a click.
local function still(line)
    line:SetEnabled(false)
    line:EnableMouse(false)
end
-- A label keeps the room to the left of its control.
local function room(line, left)
    K.put(line.caption, line, 8, 0, left-20, 30)
end
function settings.create(root)
    local box = K.popover(root, K.width-wide-8, 32, wide, 312, F.closeMenu)
    ui.settings = box
    box.switches = {}
    local line, y = row(box, 1, T("战斗日志","Combat log"))
    still(line)
    box.log = line
    box.state = K.text(box, 140, y, 168, 30, "", 12, "muted", "RIGHT")
    local resume = T("恢复记录","Resume log")
    local w = K.measure(resume, 12)+16
    box.resumeAt = wide-8-w
    box.resume = K.primary(K.button(box, wide-8-w, y+4, w, 22, resume, function()
        if not K.resumable() then return end
        F.syncLog(true)
        F.checkInstance()
        F.draw()
    end, T("仅恢复本次副本内暂停的自动记录。","Resume logging in this instance.")))
    for i, def in ipairs(switches) do
        local key = def[1]
        local flip = function()
            F.db[key] = not F.db[key]
            if key == "auto" then F.syncLog(F.db.auto); F.checkInstance() end
            if key == "button" then F.minimap() end
            F.draw()
        end
        line, y = row(box, i+1, def[2], def[3])
        line:SetScript("OnClick", flip)
        room(line, wide-42)
        box.switches[key] = K.switch(box, wide-42, y+7, flip)
    end
    line, y = row(box, 6, T("战后速览卡","Glance card"), T("首领战结束、统计到达后弹出，15 秒后自动收起。小怪不弹。",
        "Appears after a boss fight once stats arrive and closes after 15 seconds. Never for trash."))
    w = 0
    for _, name in pairs(glanceNames) do w = math.max(w, K.measure(name, 12)+30) end
    local function cycle()
        local mode = F.db.glance
        F.db.glance = mode == "boss" and "wipe" or (mode == "wipe" and "off" or "boss")
        if F.db.glance == "off" then F.hideGlance() end
        F.draw()
    end
    box.glance = K.button(box, wide-8-w, y+4, w, 22, "", cycle, T("点击切换","Click to change"), "control")
    K.put(box.glance.caption, box.glance, 8, 0, w-26, 22)
    box.glance.caption:SetJustifyH("LEFT")
    K.glyph(box.glance, "caret", w-18, 5, 12, "muted")
    line:SetScript("OnClick", cycle)
    room(line, wide-8-w)
    line, y = row(box, 7, T("窗口缩放","Scale"))
    still(line)
    room(line, wide-104)
    local function resize(by)
        F.db.scale = math.max(.7, math.min(K.fitScale(), ui.root:GetScale()+by))
        F.position()
        F.draw()
    end
    box.larger = K.button(box, wide-30, y+4, 22, 22, "", function() resize(.05) end, T("放大","Zoom in"), "control")
    K.block(box.larger, 7, 10, 8, 2, "secondary", "ARTWORK")
    K.block(box.larger, 10, 7, 2, 8, "secondary", "ARTWORK")
    box.zoom = K.text(box, wide-80, y, 48, 30, "", 12, "accent", "CENTER")
    box.smaller = K.button(box, wide-104, y+4, 22, 22, "", function() resize(-.05) end, T("缩小","Zoom out"), "control")
    K.block(box.smaller, 7, 10, 8, 2, "secondary", "ARTWORK")
    line, y = row(box, 8, T("配色","Theme"))
    still(line)
    box.theme = K.segment(box, 0, y+4, 22, {T("深色","Dark"), T("浅色","Light")}, function(i)
        local light = i == 2
        if F.db.light == light then return end
        F.db.light = light
        F.draw()
    end, 14)
    K.put(box.theme, box, wide-8-box.theme.width, y+4)
    room(line, wide-8-box.theme.width)
    line, y = row(box, 9, T("窗口位置","Window position"))
    still(line)
    local reset = T("重置位置与缩放","Reset position")
    w = K.measure(reset, 12)+16
    box.reset = K.button(box, wide-8-w, y+4, w, 22, reset, function()
        F.position(true)
        F.draw()
    end, nil, "control")
    room(line, wide-8-w)
    K.line(box, 1, 280, wide-2)
    local version = T("版本 ","Version ") .. F.version
    box.version = K.text(box, 12, 281, K.measure(version, 12)+2, 30, version, 12, "faint")
    box.more = K.link(box, 0, 286, 20, F.copy.tool, function() F.open("desktop") end, F.copy.tooltip)
    K.put(box.more, box, wide-10-box.more:GetWidth(), 286)
    return box
end
function settings.render(box)
    local logging = F.logging()
    local tone = logging and F.advanced() and "green" or ((logging or F.suppressed or logging == nil) and "gold" or "muted")
    local resume = K.resumable() and true or false
    box.resume:SetShown(resume)
    local label = resume and "" or F.logLabel()
    local span = K.measure(label, 12)+2
    K.put(box.state, box, wide-12-span, 6, span, 30)
    K.say(box.state, label, tone)
    room(box.log, resume and box.resumeAt or wide-12-span)
    for key, b in pairs(box.switches) do K.flip(b, F.db[key] and true or false) end
    box.glance.caption:SetText(glanceNames[F.db.glance])
    local scale, limit = ui.root:GetScale(), K.fitScale()
    box.zoom:SetText(math.floor(scale*100+.5) .. "%")
    K.can(box.smaller, scale > .7001)
    K.can(box.larger, scale < limit-.0001)
    box.larger.tip = scale >= limit-.0001 and limit < 1.35 and T("已适配当前屏幕","Fitted to this screen") or T("放大","Zoom in")
    K.choose(box.theme, F.db.light and 2 or 1)
end

-- Where the rest of the review happens. The store build keeps this to the
-- game's own log file and never points outside the game.
local desktop = {}
F.menus.desktop = desktop
function desktop.create(root)
    local box = K.popover(root, K.width-448, 32, 440, 300, F.closeMenu)
    ui.desktop = box
    F.copy.desktop(box)
    return box
end
function desktop.opened(box)
    -- A focused field takes every key. In a fight the keyboard stays with the game.
    if box.focusLink and not F.locked() then box.focusLink() end
end
function desktop.render(box)
    if box.state then box.state:SetText(F.logLabel()) end
end
