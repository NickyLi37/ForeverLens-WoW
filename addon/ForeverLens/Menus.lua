-- Character settings occupy a full page. Log files and copyable addresses
-- still open over the current page so closing them preserves the selection.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui

-- Settings. Saved per character; nothing here touches the log file itself.
local settings = {title=T("设置","Settings")}
F.pages.settings = settings
-- Key, label, row and panel. The child switches depend on auto logging.
local switches = {
    {"auto", T("副本自动记录","Auto logging"), 2},
    {"autoRaid", T("团队副本","Raids"), 3, sub=true},
    {"autoParty", T("五人副本","Dungeons"), 4, sub=true},
    {"advanced", T("高级战斗日志","Advanced combat logging"), 5},
    {"gameMeter", T("自动开启伤害统计","Turn on damage meter"), 6},
    {"guide", T("首领攻略","Boss guides"), 2, panel="modules"},
    {"loot", T("掉落图鉴","Loot journal"), 3, panel="modules"},
    {"best", T("BiS 配装与试穿","BiS gear and dressing room"), 4, panel="modules"},
    {"talents", T("推荐天赋","Talent builds"), 5, panel="modules"},
    {"notify", T("聊天提示","Chat notices"), 3, panel="notices"},
    {"hideNames", T("隐藏成员名","Hide names"), 5, panel="notices"},
    {"button", T("小地图按钮","Minimap icon"), 6, panel="notices"},
    {"foldAway", T("首领开战时收起窗口","Close window on boss pull"), 5, panel="window"},
}
local tips = {
    auto=T("战场和竞技场不自动记录","No auto logging in battlegrounds or arenas"),
    gameMeter=T("战报的数字来自它。在游戏选项里关掉它，这里也会关掉。","Reports take their numbers from it. Turning it off in the game's options turns this off too."),
}
local glanceNames = {boss=T("首领战后弹出","After boss fights"), wipe=T("仅未击杀时弹出","After wipes only"), off=T("不弹出","Off")}
-- A folder of the addon that is not there, or not ticked in the client's list, has no switch.
local locks = {missing=T("未安装","Not installed"), disabled=T("角色界面已禁用","Disabled in AddOns")}
local wide, edge = (K.width-12)/2, 16
local function at(n) return n == 1 and 5 or 43+(n-2)*32 end
local function row(box, n, label, indent)
    local b = K.button(box, 4, at(n), wide-8, 30, "", nil, nil, "plain")
    K.elide(b.caption)
    b.caption:SetJustifyH("LEFT")
    b.caption:SetText(label)
    b.from = (indent or edge)-4
    return b, at(n)
end
-- A row that only names the control on it does not take the pointer. The row
-- and its control sit on one frame level, where the client alone picks who gets a click.
local function still(line)
    line:SetEnabled(false)
    line:EnableMouse(false)
end
-- A label keeps the room to the left of its control.
local function room(line, left)
    K.put(line.caption, line, line.from, 0, left-12-line.from, 30)
end
local function card(parent, x, y, height, icon, title)
    local c = K.card(parent, x, y, wide, height, "panel", "hair")
    K.glyph(c, icon, edge, 12, 16, "gold")
    K.text(c, edge+23, 5, K.measure(title, 14)+3, 30, title, 14)
    K.line(c, edge, 38, wide-2*edge, false, "line")
    return c
end
-- A button at the right edge of a row, at least as wide as the pickers of its column.
local function control(box, n, least, labels, run)
    local w = least
    for _, value in pairs(labels) do w = math.max(w, K.measure(value, 12)+16) end
    return K.button(box, wide-edge-w, at(n)+4, w, 22, "", run, nil, "control"), wide-edge-w
end
function settings.create(root)
    local box = K.frame("Frame", root, 0, 0, K.width, K.stage)
    local log = card(box, 0, 0, 211, "file", T("战斗日志与统计","Combat log and meter"))
    local right = card(box, wide+12, 0, 211, "horn", T("提醒与隐私","Notices and privacy"))
    local modules = card(box, 0, 223, 177, "slots", T("显示模块","Visible modules"))
    local appearance = card(box, wide+12, 223, 177, "sun", T("窗口与外观","Window and appearance"))
    local panels = {notices=right, modules=modules, window=appearance}
    ui.settings = box
    box.log, box.notices, box.modules, box.appearance = log, right, modules, appearance
    box.switches = {}
    box.dot = K.round(log, 0, at(1)+12, 6, 6, "faint", "ARTWORK", 1, "dot")
    box.state = K.text(log, 0, at(1), 10, 30, "", 12, "muted", "RIGHT")
    local resume = T("恢复记录","Resume log")
    box.resume = K.primary(control(log, 1, 0, {resume}, function()
        if not K.resumable() then return end
        F.syncLog(true)
        F.checkInstance()
        F.draw()
    end))
    box.resume.caption:SetText(resume)
    -- One line ties the two kinds of instance to the switch above them.
    K.line(log, 18, at(3)+4, 52, true, "line")
    local line, y
    for _, def in ipairs(switches) do
        local key = def[1]
        local flip = function()
            if box.switches[key].locked then return end
            -- The client's own setting, not one of ours.
            if key == "advanced" then F.setAdvanced(not F.advancedOn()); return end
            F.db[key] = not F.db[key]
            if key == "auto" then F.syncLog(F.db.auto); F.checkInstance() end
            if def.sub then
                local inside, kind = F.zone()
                -- Changing the other instance type must not undo a manual stop.
                if not inside or (kind == "raid") == (key == "autoRaid") then
                    F.syncLog(inside)
                    F.checkInstance()
                end
            end
            if key == "button" then F.db.iconHinted=true; F.minimap() end
            if F.applied[key] then F.applied[key](F.db[key]) end
            F.draw()
        end
        local parent = panels[def.panel] or log
        line, y = row(parent, def[3], def[2], def.sub and 36)
        line:SetScript("OnClick", flip)
        room(line, wide-edge-30)
        local b = K.switch(parent, wide-edge-30, y+7, flip)
        b.row, b.sub, b.top = line, def.sub, y
        line.tip, b.tip = tips[key], tips[key]
        if F.subAddons[key] then b.lock = K.text(parent, edge, y, 10, 30, "", 12, "muted", "RIGHT") end
        b.panel = parent
        box.switches[key] = b
    end
    local from
    line = row(right, 2, T("团本首位进本通报","First in the raid"))
    still(line)
    local modes = {"raid", "private", "off"}
    box.arrival = K.segment(right, 0, at(2)+3, 24,
        {T("团队","Raid"), T("仅自己","Just me"), T("关闭","Off")}, function(i)
            F.arrival.set(modes[i])
            F.draw()
        end, 18)
    K.put(box.arrival, right, wide-edge-box.arrival.width, at(2)+3)
    room(line, wide-edge-box.arrival.width)
    -- The other two say themselves what they do. This one speaks in the player's name.
    box.arrival.items[1].tip = T("自动用你的名字发到团队频道。隐藏成员名时只有你自己看得到。",
        "Posts to raid chat in your name. With names hidden, only you see it.")
    line = row(right, 4, T("战后速览卡","Glance card"))
    local function cycle()
        local mode = F.db.glance
        F.db.glance = mode == "boss" and "wipe" or (mode == "wipe" and "off" or "boss")
        if F.db.glance == "off" then F.hideGlance() end
        F.draw()
    end
    -- No arrow: a click takes the next value, no list opens.
    box.glance, from = control(right, 4, 108, glanceNames, cycle)
    line:SetScript("OnClick", cycle)
    room(line, from)
    right = appearance
    -- Scale and position are reset together, so the button stands beside the scale.
    line, y = row(right, 2, T("窗口缩放","Scale"))
    still(line)
    local reset = T("重置位置与缩放","Reset position and scale")
    local long = K.measure(reset, 12)+16
    local function resize(by)
        F.db.scale = math.max(.7, math.min(K.fitScale(), ui.root:GetScale()+by))
        F.position()
        F.draw()
    end
    local function step(x, by)
        local b = K.button(right, x, y+4, 22, 22, "", function() resize(by) end, nil, "control")
        K.block(b, 7, 10, 8, 2, "secondary", "ARTWORK")
        if by > 0 then K.block(b, 10, 7, 2, 8, "secondary", "ARTWORK") end
        return b
    end
    box.smaller, box.larger = step(wide-edge-96, -.05), step(wide-edge-22, .05)
    box.zoom = K.text(right, wide-edge-74, y, 52, 30, "", 12, "text", "CENTER")
    box.reset = K.button(right, wide-edge-104-long, y+4, long, 22, reset, function()
        F.position(true)
        F.draw()
    end, nil, "control")
    room(line, wide-edge-104-long)
    local function picker(n, label, labels, pick)
        local named, top = row(right, n, label)
        still(named)
        local list = K.segment(right, 0, top+4, 22, labels, pick, nil, 96)
        K.put(list, right, wide-edge-list.width, top+4)
        room(named, wide-edge-list.width)
        return list
    end
    box.theme = picker(3, T("配色","Theme"), {T("深色","Dark"), T("浅色","Light")}, function(i)
        local light = i == 2
        if F.db.light == light then return end
        F.db.light = light
        F.draw()
    end)
    box.faces = picker(4, T("首领和小怪头像","Enemy portraits"), {"3D", "2D"}, function(i)
        F.db.iconsOnly = i == 2
        F.draw()
    end)
    local foot = K.card(box, 0, 412, K.width, 75, "panel", "hair")
    local actions = K.frame("Frame", foot, wide+12, 0, wide, 75)
    box.version = K.text(foot, edge, 9, wide-2*edge, 24, "", 12, "muted")
    box.intro = K.link(foot, edge, 40, 22, T("使用介绍","Introduction"), function() F.pages.intro.open(true) end)
    box.help = K.link(foot, edge+box.intro:GetWidth()+22, 40, 22, T("命令","Commands"), function() F.help() end, T("在聊天框列出全部命令","Lists every command in the chat"))
    box.more = K.link(actions, edge, #F.links > 0 and 8 or 26, 22, F.copy.tool, function() F.open("desktop") end)
    if #F.links > 0 then
        box.offer = F.copy.buttons(actions)
        local room = wide-2*edge-box.offer:GetWidth()-8
        K.elide(K.text(actions, edge, 39, room, 24, T("获取桌面端","Get the desktop app"), 12, "muted"))
        K.put(box.offer, actions, wide-edge-box.offer:GetWidth(), 40)
    end
    return box
end
function settings.opened()
    -- Reopening settings on a legacy client must not consume its write quota.
    if C_ChatInfo and C_ChatInfo.IsLoggingCombat then F.syncLog(false,false,true) end
end
function settings.render(box, locked)
    local tone, resume = K.logTone(), K.resumable() and true or false
    box.resume:SetShown(resume)
    box.dot:SetShown(not resume)
    local label = resume and "" or F.logLabel()
    local span = K.measure(label, 12)+2
    K.put(box.state, box.log, wide-edge-span, at(1), span, 30)
    K.say(box.state, label, tone)
    K.put(box.dot, box.log, wide-edge-span-12, at(1)+12)
    K.fill(box.dot, tone == "muted" and "faint" or tone)
    for key, b in pairs(box.switches) do
        if b.lock then
            -- The row stays enabled, because a disabled button never tells of the pointer and its
            -- tooltip would not show. A click on it does nothing.
            local lock = locks[F.moduleState(key)]
            local from = wide-edge-(lock and K.measure(lock, 12)+2 or 30)
            b.locked = lock ~= nil
            b:SetShown(not lock)
            b.lock:SetText(lock or "")
            K.put(b.lock, b.panel, from, b.top, wide-edge-from, 30)
            b.row.tip = lock and F.moduleNote(key) or nil
            b.row.hover:SetAlpha(lock and 0 or .07)
            K.ink(b.row.caption, lock and "muted" or "text")
            room(b.row, from)
            K.flip(b, F.db[key] and true or false)
        elseif key == "advanced" or b.sub then
            local active = b.sub and F.db.auto or not b.sub and not locked
            K.flip(b, b.sub and F.db[key] or not b.sub and F.advancedOn())
            K.can(b, active)
            K.can(b.row, active)
            K.ink(b.row.caption, b.sub and "secondary" or "text")
            -- Switched off, the row would only cover its own switch.
            b.row:EnableMouse(active)
        else K.flip(b, F.db[key] and true or false) end
    end
    box.glance.caption:SetText(glanceNames[F.db.glance])
    local version = "v" .. F.version .. "  ·  " .. (F.slash == "/fl" and "/fl  /flens" or F.slash)
    local long = K.measure(version, 12)+2
    box.version:SetText(version)
    box.version:SetWidth(long)
    K.choose(box.arrival, F.db.arrival == "off" and 3 or F.db.arrival == "private" and 2 or 1)
    local scale, limit = ui.root:GetScale(), K.fitScale()
    box.zoom:SetText(math.floor(scale*100+.5) .. "%")
    K.can(box.smaller, scale > .7001)
    K.can(box.larger, scale < limit-.0001)
    K.choose(box.theme, F.db.light and 2 or 1)
    K.choose(box.faces, F.db.iconsOnly and 2 or 1)
end

-- Where the game keeps the full log, and where to get the app that reads it. Copy.lua has the words.
local desktop = {}
F.menus.desktop = desktop
function desktop.create(root)
    local box = K.popover(root, K.width-480, 70, 480, 408, F.closeMenu)
    ui.desktop = box
    F.copy.desktop(box)
    return box
end
function desktop.opened(box)
    F.syncLog(false,false,true)
    F.copy.opened(box)
end
function desktop.render(box) F.copy.paint(box) end
