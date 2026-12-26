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
local empty = {T("还没有战斗记录","No fights yet"), T("没有首领战","No boss fights"), T("没有未击杀的场次","No wipes")}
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
        b.chosen = K.block(b, 0, 0, 348, 28, "pick")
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
    box.empty = K.text(box, 30, 130, 300, 40, "", 12, "muted", "CENTER", true)
    K.line(box, 1, 342, 358)
    box.note = K.text(box, 12, 346, 336, 18, "", 12, "faint", "LEFT", true)
    box.demo = K.link(box, 10, 366, 20, T("看示例战报","See a sample report"), function() F.showDemo() end)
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
                b.face:Boss(line.boss, item)
                b.title:SetText(item.name)
                local result, tone = F.outcome(item)
                K.say(b.result, result, tone)
                b.length:SetText(F.time(item.duration))
                b.clock:SetText(item.id and F.seen[item.id] or "")
                b.group:SetText("")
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
    box.empty:SetText(empty[#F.history == 0 and 1 or box.mode])
    -- A refresh builds a new list, and with it the notice goes.
    box.warning = box.warning and stale or nil
    local note = box.warning and T("这一场暂时读不出来，请刷新统计后再试。","This fight cannot be read right now. Refresh and try again.") or hint
    K.ink(box.note, note and "gold" or "faint")
    if native and not note then
        note=F.time(F.unlinked.duration).."  ·  "..string.format(T("%d 个分段","Segments: %d"), #lines)
    end
    local shown = 0
    for _, line in ipairs(lines) do shown = shown + (line.item and 1 or not box.unfolded and line.fold or 0) end
    note = note or string.format(T("共 %d 场","Fights: %d"), shown)
    -- A notice may need the second line. The sample link waits while it does.
    local tall = K.fit(box.note, note, 336, 12)
    K.put(box.note, box, 12, 346, 336, tall > 18 and math.min(tall, 40) or 18)
    box.demo:SetShown(not F.demo and tall <= 18)
end

-- Settings. Saved per character; nothing here touches the log file itself.
local settings = {}
F.menus.settings = settings
local switches = {
    {"auto", T("副本自动记录","Auto logging"), 2},
    {"autoRaid", T("团队副本","Raids"), 3},
    {"autoParty", T("五人副本","Dungeons"), 4},
    {"advanced", T("高级战斗日志","Advanced combat logging"), 5},
    {"guide", T("首领攻略","Boss guides"), 8},
    {"loot", T("掉落图鉴","Loot journal"), 9},
    {"best", T("BiS 配装与试穿","BiS gear and dressing room"), 10},
    {"talents", T("推荐天赋","Talent builds"), 11},
    {"notify", T("聊天提示","Chat notices"), 2, true},
    {"hideNames", T("隐藏成员名","Hide names"), 3, true},
    {"button", T("小地图按钮","Minimap icon"), 4, true},
}
local glanceNames = {boss=T("首领战后弹出","After boss fights"), wipe=T("仅未击杀时弹出","After wipes only"), off=T("不弹出","Off")}
local wide = 340
local function row(box, n, label)
    local y = 6+(n-1)*30
    local b = K.button(box, 4, y, wide-8, 30, "", nil, nil, "plain")
    K.elide(b.caption)
    b.caption:SetJustifyH("LEFT")
    b.caption:SetText(label)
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
    local box = K.popover(root, K.width-2*wide-8, 32, 2*wide, 372, F.closeMenu)
    local right = K.frame("Frame", box, wide, 0, wide, 340)
    K.line(box, wide, 8, 324, true)
    K.line(box, 12, 186, wide-24)
    K.line(right, 12, 156, wide-24)
    K.text(box, 12, 156, wide-24, 30, T("战场和竞技场不自动记录","No auto logging in battlegrounds or arenas"), 12, "muted")
    K.text(box, 12, 186, wide-24, 30, T("显示模块","Visible modules"), 13, "accent")
    K.text(right, 12, 6, wide-24, 30, T("常规","General"), 13, "accent")
    K.text(right, 12, 156, wide-24, 30, T("外观","Appearance"), 13, "accent")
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
    end))
    for _, def in ipairs(switches) do
        local key = def[1]
        local flip = function()
            -- The client's own setting, not one of ours.
            if key == "advanced" then F.setAdvanced(not F.advancedOn()); return end
            F.db[key] = not F.db[key]
            if key == "auto" then F.syncLog(F.db.auto); F.checkInstance() end
            if key == "autoRaid" or key == "autoParty" then
                local inside, kind = F.zone()
                -- Changing the other instance type must not undo a manual stop.
                if not inside or (kind == "raid") == (key == "autoRaid") then
                    F.syncLog(inside)
                    F.checkInstance()
                end
            end
            if key == "button" then F.db.iconHinted=true; F.minimap() end
            F.draw()
        end
        local parent = def[4] and right or box
        line, y = row(parent, def[3], def[2])
        line:SetScript("OnClick", flip)
        room(line, wide-42)
        box.switches[key] = K.switch(parent, wide-42, y+7, flip)
        box.switches[key].row = line
    end
    line, y = row(right, 5, T("战后速览卡","Glance card"))
    w = 0
    for _, name in pairs(glanceNames) do w = math.max(w, K.measure(name, 12)+16) end
    local function cycle()
        local mode = F.db.glance
        F.db.glance = mode == "boss" and "wipe" or (mode == "wipe" and "off" or "boss")
        if F.db.glance == "off" then F.hideGlance() end
        F.draw()
    end
    -- No arrow: a click takes the next value, no list opens.
    box.glance = K.button(right, wide-8-w, y+4, w, 22, "", cycle, nil, "control")
    line:SetScript("OnClick", cycle)
    room(line, wide-8-w)
    line, y = row(right, 7, T("窗口缩放","Scale"))
    still(line)
    room(line, wide-104)
    local function resize(by)
        F.db.scale = math.max(.7, math.min(K.fitScale(), ui.root:GetScale()+by))
        F.position()
        F.draw()
    end
    box.larger = K.button(right, wide-30, y+4, 22, 22, "", function() resize(.05) end, nil, "control")
    K.block(box.larger, 7, 10, 8, 2, "secondary", "ARTWORK")
    K.block(box.larger, 10, 7, 2, 8, "secondary", "ARTWORK")
    box.zoom = K.text(right, wide-80, y, 48, 30, "", 12, "accent", "CENTER")
    box.smaller = K.button(right, wide-104, y+4, 22, 22, "", function() resize(-.05) end, nil, "control")
    K.block(box.smaller, 7, 10, 8, 2, "secondary", "ARTWORK")
    line, y = row(right, 8, T("配色","Theme"))
    still(line)
    box.theme = K.segment(right, 0, y+4, 22, {T("深色","Dark"), T("浅色","Light")}, function(i)
        local light = i == 2
        if F.db.light == light then return end
        F.db.light = light
        F.draw()
    end, 14)
    K.put(box.theme, right, wide-8-box.theme.width, y+4)
    room(line, wide-8-box.theme.width)
    line, y = row(right, 9, T("首领和小怪头像","Enemy portraits"))
    still(line)
    box.faces = K.segment(right, 0, y+4, 22, {"3D", "2D"}, function(i)
        F.db.iconsOnly = i == 2
        F.draw()
    end, 24)
    K.put(box.faces, right, wide-8-box.faces.width, y+4)
    room(line, wide-8-box.faces.width)
    line, y = row(right, 10, T("窗口位置","Window position"))
    still(line)
    local reset = T("重置位置与缩放","Reset position and scale")
    w = K.measure(reset, 12)+16
    box.reset = K.button(right, wide-8-w, y+4, w, 22, reset, function()
        F.position(true)
        F.draw()
    end, nil, "control")
    room(line, wide-8-w)
    K.line(box, 1, 340, 2*wide-2)
    local version = "v" .. F.version .. "  ·  /fl  /flens"
    box.version = K.text(box, 12, 341, K.measure(version, 12)+2, 30, version, 12, "faint")
    box.more = K.link(box, 0, 346, 20, F.copy.tool, function() F.open("desktop") end)
    K.put(box.more, box, 2*wide-10-box.more:GetWidth(), 346)
    return box
end
function settings.opened()
    -- Reopening settings on a legacy client must not consume its write quota.
    if C_ChatInfo and C_ChatInfo.IsLoggingCombat then F.syncLog(false,false,true) end
end
function settings.render(box, locked)
    local logging = F.logging()
    local tone = logging and F.advanced() and "green" or ((logging or F.suppressed or logging == nil) and "gold" or "muted")
    local resume = K.resumable() and true or false
    box.resume:SetShown(resume)
    local label = resume and "" or F.logLabel()
    local span = K.measure(label, 12)+2
    K.put(box.state, box, wide-12-span, 6, span, 30)
    K.say(box.state, label, tone)
    room(box.log, resume and box.resumeAt or wide-12-span)
    for key, b in pairs(box.switches) do
        local scope = key == "autoRaid" or key == "autoParty"
        local sub = F.subAddons and F.subAddons[key]
        if key == "advanced" or scope then
            local active = (scope and F.db.auto) or (not scope and not locked)
            K.flip(b, scope and F.db[key] or (not scope and F.advancedOn()))
            K.can(b, active)
            K.can(b.row, active)
            -- Switched off, the row would only cover its own switch.
            b.row:EnableMouse(active)
        elseif sub then
            local installed = F.moduleInstalled(key) == true
            K.flip(b, installed and F.db[key] and true or false)
            K.can(b, installed)
            K.can(b.row, installed)
            b.row:EnableMouse(installed)
            local tip = not installed and string.format(
                T("子插件 %s 已在角色选择界面禁用，启用后可恢复此模块。",
                  "Sub-addon %s is disabled in the AddOns list. Enable it to use this module."),
                sub) or nil
            b.tip, b.row.tip = tip, tip
        else K.flip(b, F.db[key] and true or false) end
    end
    box.glance.caption:SetText(glanceNames[F.db.glance])
    local scale, limit = ui.root:GetScale(), K.fitScale()
    box.zoom:SetText(math.floor(scale*100+.5) .. "%")
    K.can(box.smaller, scale > .7001)
    K.can(box.larger, scale < limit-.0001)
    K.choose(box.theme, F.db.light and 2 or 1)
    K.choose(box.faces, F.db.iconsOnly and 2 or 1)
end

-- Where the game keeps the full log and what can read it.
local desktop = {}
F.menus.desktop = desktop
function desktop.create(root)
    local box = K.popover(root, K.width-448, 32, 440, 200, F.closeMenu)
    ui.desktop = box
    F.copy.desktop(box)
    return box
end
function desktop.opened()
    F.syncLog(false,false,true)
end
function desktop.render(box)
    box.state:SetText(F.logLabel())
    box.auto:SetText(F.db.auto and F.db.autoRaid and F.db.autoParty and box.autoText or F.logScope())
end
