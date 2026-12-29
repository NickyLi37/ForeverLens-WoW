-- The popover on the full log and the desktop app: files and commands of the game itself, and the
-- addresses of the companion app. Those are in Links.lua, and nothing here knows one of them.
local _, F = ...
if not F.active then return end
local T = F.T
local copy = {tool = T("日志文件", "Log files")}
F.copy = copy
local wide, edge = 480, 16

-- Without an address the popover is about the log alone.
function copy.title() return #F.links > 0 and T("日志与桌面端", "Logs and desktop app") or copy.tool end
-- An addon can neither open a page nor write to the clipboard. So each address has a button, and
-- the button opens the popover with the address selected, ready for the player's own keys.
function copy.show(key)
    copy.wanted = key
    F.open("desktop")
end
function copy.buttons(parent)
    local K, at = F.kit, 0
    local box = K.frame("Frame", parent, 0, 0, 1, 22)
    for _, link in ipairs(F.links) do
        local span = K.measure(link.name, 12)+2
        local b = K.button(box, at, 0, 34+span, 22, link.name, function() copy.show(link.key) end, nil, "control")
        b.logo = K.glyph(b, link.key == "nga" and "nga" or "github", 6, 4, 14, "text")
        K.put(b.caption, b, 26, 0, span, 22)
        b.caption:SetJustifyH("LEFT")
        box[link.key] = b
        at = at+40+span
    end
    box:SetWidth(math.max(1, at-6))
    return box
end
-- The buttons behind the words that say what they lead to. Without an address both are missing.
function copy.offer(parent, x, y)
    if #F.links == 0 then return end
    local K, label = F.kit, T("获取桌面端", "Get the desktop app")
    local span = K.measure(label, 12)+2
    parent.offered = K.text(parent, x, y, span, 22, label, 12, "muted")
    parent.offer = copy.buttons(parent)
    K.put(parent.offer, parent, x+span+6, y)
end

-- Reading this popover never toggles logging. /combatlog is the game's own chat command.
local function automatic()
    local db = F.db
    if not F.hasAuto() then return T("已关闭，在设置里开启", "Off. Turn it on in the settings") end
    if not db.autoParty then return T("进入团队副本时开始，离开 5 分钟后停止", "Starts in a raid and stops 5 minutes after you leave") end
    if not db.autoRaid then return T("进入五人副本时开始，离开 5 分钟后停止", "Starts in a dungeon and stops 5 minutes after you leave") end
    return T("进入副本时开始，离开 5 分钟后停止", "Starts in an instance and stops 5 minutes after you leave")
end
local function focused(row, on)
    row.plate:Paint("ground", on and "accent" or "line")
    F.kit.ink(row.edit, on and "text" or "secondary")
    if not on then row.edit:HighlightText(0, 0) end
end
-- The whole address is selected again after every click, and typing cannot change it.
local function pick(row)
    row.edit:SetText(row.link.url)
    row.edit:SetFocus()
    row.edit:HighlightText()
end
local function address(box, link)
    local K = F.kit
    local row = {link = link}
    row.name = K.text(box, edge, 0, 10, 20, link.name, 12)
    row.note = K.text(box, edge, 0, 10, 20, "", 12, "muted", "LEFT", true)
    row.field = K.frame("Frame", box, edge, 0, wide-2*edge, 28)
    row.plate = K.plate(row.field, 0, 0, wide-2*edge, 28, 4)
    row.edit = K.frame("EditBox", row.field, 8, 0, wide-2*edge-16, 28)
    row.mac = link.mac and F.call(IsMacClient) and K.text(box, edge, 0, wide-2*edge, 20, "", 12, "muted", "LEFT", true)
    local function choose()
        box.chosen = link.key
        pick(row)
        copy.paint(box)
    end
    row.choose = choose
    local edit = row.edit
    edit:SetAutoFocus(false)
    K.font(edit, 12)
    edit:SetText(link.url)
    focused(row, false)
    row.field:EnableMouse(true)
    row.field:SetScript("OnMouseUp", choose)
    edit:SetScript("OnMouseUp", choose)
    edit:SetScript("OnEditFocusGained", function() focused(row, true) end)
    edit:SetScript("OnEditFocusLost", function() focused(row, false) end)
    edit:SetScript("OnTextChanged", function(_, byUser) if byUser then pick(row) end end)
    -- The field takes the key before the client looks for something to close.
    edit:SetScript("OnEscapePressed", function(self)
        self:ClearFocus()
        F.closeMenu()
        F.draw()
    end)
    edit:SetScript("OnEnterPressed", function(self) self:ClearFocus() end)
    edit:SetScript("OnHide", function(self) self:ClearFocus() end)
    return row
end
function copy.desktop(box)
    local K = F.kit
    K.text(box, edge, 0, wide-60, 39, copy.title(), 16)
    box.close = K.iconButton(box, wide-32, 8, 24, "close", function()
        F.closeMenu()
        F.draw()
    end)
    K.line(box, 1, 39, wide-2)
    K.text(box, edge, 48, 200, 24, T("战斗日志", "Combat log"), 12, "faint")
    box.dot = K.round(box, 0, 57, 6, 6, "faint", "ARTWORK", 1, "dot")
    box.state = K.text(box, 0, 48, 10, 24, "", 12, "muted", "RIGHT")
    box.rows = {}
    local lead = 0
    for i, row in ipairs({
        {T("位置", "Location"), "_forever_/Logs/WoWCombatLog*.txt"},
        {T("自动", "Automatic")},
        {T("手动", "By hand"), T("输入 /combatlog 开始，再输一次停止", "Type /combatlog to start and again to stop")},
    }) do
        lead = math.max(lead, K.measure(row[1], 12)+2)
        box.rows[i] = {name = K.text(box, edge, 0, 10, 22, row[1], 12, "muted"), body = K.text(box, edge, 0, 10, 22, "", 12, "text", "LEFT", true), text = row[2]}
    end
    box.lead, box.auto = lead, box.rows[2].body
    -- Passing on a log with other players in it can be punished in China.
    box.privacy = K.text(box, edge, 0, wide-2*edge, 20, "", 12, "gold", "LEFT", true)
    box.links = {}
    if #F.links > 0 then
        box.rule = K.line(box, edge, 0, wide-2*edge)
        box.head = K.text(box, edge, 0, 300, 24, T("获取桌面端", "Get the desktop app"), 12, "faint")
        box.what = K.text(box, edge, 0, wide-2*edge, 20, "", 12, "secondary", "LEFT", true)
        box.hint = K.text(box, edge, 0, wide-2*edge, 20, "", 12, "secondary", "LEFT", true)
        for i, link in ipairs(F.links) do box.links[i] = address(box, link) end
    end
end
-- The address a button asked for is selected at once. In a fight the keys belong to the game, so
-- there it waits for a click.
function copy.opened(box)
    box.chosen, copy.wanted = copy.wanted, nil
    for _, row in ipairs(box.links) do
        if row.link.key == box.chosen and not F.locked() then pick(row) end
    end
end
function copy.paint(box)
    local K, locked = F.kit, F.locked()
    local tone, label = K.logTone(), F.logLabel()
    local span = K.measure(label, 12)+2
    K.put(box.state, box, wide-edge-span, 48, span, 24)
    K.say(box.state, label, tone)
    K.put(box.dot, box, wide-edge-span-12, 57)
    K.fill(box.dot, tone == "muted" and "faint" or tone)
    -- A line of text in a row of its own, and as tall as a language needs it.
    local function flow(text, value, x, y, w, least)
        local tall = math.max(least, K.fit(text, K.clauses(value, w, 12), w, 12)+4)
        K.put(text, box, x, y, w, tall)
        return y+tall
    end
    local y, at = 72, edge+box.lead+12
    for i, row in ipairs(box.rows) do
        K.put(row.name, box, edge, y, box.lead, 22)
        y = flow(row.body, i == 2 and automatic() or row.text, at, y, wide-edge-at, 22)
    end
    y = flow(box.privacy, T("日志里有全队的角色名，分享前先征得同意。", "The log names everyone in the group. Ask them before you share it."), edge, y+2, wide-2*edge, 20)+11
    if #box.links == 0 then K.resize(box, wide, y); return end
    K.put(box.rule, box, edge, y)
    K.put(box.head, box, edge, y+9, 300, 24)
    y = flow(box.what, T("时间轴、站位回放、多次尝试对比，读的是游戏写在本机的战斗日志", "Timelines, position replay and comparisons, read from the log the game writes on this computer"), edge, y+33, wide-2*edge, 20)+12
    local names = 88
    for _, row in ipairs(box.links) do names = math.max(names, K.measure(row.link.name, 12)+2) end
    box.hint:SetShown(box.chosen ~= nil)
    for _, row in ipairs(box.links) do
        K.put(row.name, box, edge, y, names, 20)
        y = flow(row.note, row.link.note, edge+names+12, y, wide-2*edge-names-12, 20)+8
        K.put(row.field, box, edge, y)
        y = y+28
        -- A fight that begins takes the keys back.
        if locked and not box.locked then row.edit:ClearFocus() end
        local chosen = row.link.key == box.chosen
        if chosen then
            -- The game's Mac client copies with the Command key.
            local keys = F.call(IsMacClient) and "Cmd+C" or T("Ctrl+C", "Ctrl+C")
            y = flow(box.hint, string.format(T("按 %s 复制，再粘贴到浏览器地址栏", "Press %s to copy, then paste it into your browser"), keys), edge, y+8, wide-2*edge, 20)
        end
        if row.mac then y = flow(row.mac, row.link.mac, edge, y+(chosen and 4 or 8), wide-2*edge, 20) end
        y = y+16
    end
    box.locked = locked
    K.resize(box, wide, y)
end
