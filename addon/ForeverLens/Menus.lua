-- Popovers over the panel: the settings and the note on where the full log goes.
-- Each closes on Esc or a click anywhere else.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui

-- Settings. Saved per character; nothing here touches the log file itself.
local settings = {}
F.menus.settings = settings
-- Key, label, row and column. "sub" switches only count while the one above them is on.
local switches = {
    {"auto", T("副本自动记录","Auto logging"), 2},
    {"autoRaid", T("团队副本","Raids"), 3, sub=true},
    {"autoParty", T("五人副本","Dungeons"), 4, sub=true},
    {"advanced", T("高级战斗日志","Advanced combat logging"), 5},
    {"guide", T("首领攻略","Boss guides"), 8},
    {"loot", T("掉落图鉴","Loot journal"), 9},
    {"best", T("BiS 配装与试穿","BiS gear and dressing room"), 10},
    {"talents", T("推荐天赋","Talent builds"), 11},
    {"notify", T("聊天提示","Chat notices"), 2, right=true},
    {"hideNames", T("隐藏成员名","Hide names"), 3, right=true},
    {"button", T("小地图按钮","Minimap icon"), 4, right=true},
}
local glanceNames = {boss=T("首领战后弹出","After boss fights"), wipe=T("仅未击杀时弹出","After wipes only"), off=T("不弹出","Off")}
-- A folder of the addon that is not there, or not ticked in the client's list, has no switch.
local locks = {missing=T("未安装","Not installed"), disabled=T("角色界面已禁用","Disabled in AddOns")}
local wide, edge = 340, 12
local function at(n) return 6+(n-1)*30 end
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
local function heading(box, n, label) return K.text(box, edge, at(n), K.measure(label, 12)+2, 30, label, 12, "faint") end
-- A button at the right edge of a row, at least as wide as the pickers of its column.
local function control(box, n, least, labels, run)
    local w = least
    for _, value in pairs(labels) do w = math.max(w, K.measure(value, 12)+16) end
    return K.button(box, wide-edge-w, at(n)+4, w, 22, "", run, nil, "control"), wide-edge-w
end
function settings.create(root)
    local offered = #F.links > 0
    local tall = offered and 402 or 371
    local box = K.popover(root, K.width-2*wide, 70, 2*wide, tall, F.closeMenu)
    local right = K.frame("Frame", box, wide, 0, wide, tall-30)
    K.line(box, wide, 1, tall-31, true)
    K.line(box, edge, 186, wide-2*edge)
    K.line(right, edge, 186, wide-2*edge)
    heading(box, 1, T("战斗日志","Combat log"))
    heading(box, 7, T("显示模块","Visible modules"))
    heading(right, 1, T("常规","General"))
    heading(right, 7, T("外观","Appearance"))
    K.text(box, edge, at(6), wide-2*edge, 30, T("战场和竞技场不自动记录","No auto logging in battlegrounds or arenas"), 12, "muted")
    ui.settings = box
    box.switches = {}
    box.dot = K.round(box, 0, at(1)+12, 6, 6, "faint", "ARTWORK", 1, "dot")
    box.state = K.text(box, 0, at(1), 10, 30, "", 12, "muted", "RIGHT")
    local resume = T("恢复记录","Resume log")
    box.resume = K.primary(control(box, 1, 0, {resume}, function()
        if not K.resumable() then return end
        F.syncLog(true)
        F.checkInstance()
        F.draw()
    end))
    box.resume.caption:SetText(resume)
    -- One line ties the two kinds of instance to the switch above them.
    K.line(box, 18, at(3)+4, 52, true, "line")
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
            F.draw()
        end
        local parent = def.right and right or box
        line, y = row(parent, def[3], def[2], def.sub and 36)
        line:SetScript("OnClick", flip)
        room(line, wide-edge-30)
        local b = K.switch(parent, wide-edge-30, y+7, flip)
        b.row, b.sub, b.top = line, def.sub, y
        if F.subAddons[key] then b.lock = K.text(parent, edge, y, 10, 30, "", 12, "muted", "RIGHT") end
        box.switches[key] = b
    end
    local from
    line = row(right, 5, T("战后速览卡","Glance card"))
    local function cycle()
        local mode = F.db.glance
        F.db.glance = mode == "boss" and "wipe" or (mode == "wipe" and "off" or "boss")
        if F.db.glance == "off" then F.hideGlance() end
        F.draw()
    end
    -- No arrow: a click takes the next value, no list opens.
    box.glance, from = control(right, 5, 108, glanceNames, cycle)
    line:SetScript("OnClick", cycle)
    room(line, from)
    local show = T("打开","Open")
    line = row(right, 6, T("使用介绍","Introduction"))
    local function again() F.pages.intro.open(true) end
    box.intro, from = control(right, 6, 0, {show}, again)
    box.intro.caption:SetText(show)
    line:SetScript("OnClick", again)
    room(line, from)
    line, y = row(right, 8, T("窗口缩放","Scale"))
    still(line)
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
    room(line, wide-edge-96)
    local function picker(n, label, labels, pick)
        local named, top = row(right, n, label)
        still(named)
        local list = K.segment(right, 0, top+4, 22, labels, pick, nil, 96)
        K.put(list, right, wide-edge-list.width, top+4)
        room(named, wide-edge-list.width)
        return list
    end
    box.theme = picker(9, T("配色","Theme"), {T("深色","Dark"), T("浅色","Light")}, function(i)
        local light = i == 2
        if F.db.light == light then return end
        F.db.light = light
        F.draw()
    end)
    box.faces = picker(10, T("首领和小怪头像","Enemy portraits"), {"3D", "2D"}, function(i)
        F.db.iconsOnly = i == 2
        F.draw()
    end)
    local reset = T("重置位置与缩放","Reset position and scale")
    line = row(right, 11, T("窗口位置","Window position"))
    still(line)
    box.reset, from = control(right, 11, 108, {reset}, function()
        F.position(true)
        F.draw()
    end)
    box.reset.caption:SetText(reset)
    room(line, from)
    if offered then
        K.line(right, edge, at(12), wide-2*edge)
        line, y = row(right, 12, T("获取桌面端","Get the desktop app"))
        still(line)
        box.offer = F.copy.buttons(right)
        from = wide-edge-box.offer:GetWidth()
        K.put(box.offer, right, from, y+4)
        room(line, from)
    end
    K.line(box, 1, tall-30, 2*wide-2)
    box.version = K.text(box, edge, tall-26, 200, 22, "", 12, "faint")
    box.help = K.link(box, 0, tall-26, 22, T("命令","Commands"), function() F.help() end, T("在聊天框列出全部命令","Lists every command in the chat"))
    box.more = K.link(box, 0, tall-26, 22, F.copy.tool, function() F.open("desktop") end)
    K.put(box.more, box, 2*wide-10-box.more:GetWidth(), tall-26)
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
    K.put(box.state, box, wide-edge-span, at(1), span, 30)
    K.say(box.state, label, tone)
    K.put(box.dot, box, wide-edge-span-12, at(1)+12)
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
            K.put(b.lock, box, from, b.top, wide-edge-from, 30)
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
    K.put(box.help, box, edge+long+12, box:GetHeight()-26)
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
