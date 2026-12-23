-- The note on the full log. It names files and commands of the game itself and
-- links nowhere, so every channel ships the same addon.
local _, F = ...
if not F.active then return end
local T = F.T
local copy = {tool = T("日志文件", "Log files")}
F.copy = copy

function copy.desktop(box)
    local K = F.kit
    K.text(box, 14, 10, 200, 20, T("战斗日志", "Combat log"), 15)
    box.state = K.text(box, 214, 10, 212, 20, "", 12, "muted", "RIGHT")
    K.line(box, 1, 38, 438)
    local rows = {
        {T("位置", "Location"), "_forever_/Logs/WoWCombatLog*.txt"},
        {T("自动", "Automatic"), T("进入副本时开始，离开 5 分钟后停止", "Starts in an instance and stops 5 minutes after you leave")},
        {T("手动", "By hand"), T("输入 /combatlog 开始，再输一次停止", "Type /combatlog to start and again to stop")},
        {T("回放", "Replay"), T("ForeverLens 桌面端可以打开这份日志，回放站位和时间轴", "ForeverLens for desktop opens this file and replays positions and timelines")},
    }
    local wide = 0
    for _, row in ipairs(rows) do wide = math.max(wide, K.measure(row[1], 12)+2) end
    local y = 46
    for i, row in ipairs(rows) do
        K.text(box, 14, y, wide, 18, row[1], 12, "muted"):SetJustifyV("TOP")
        local body = K.text(box, 26+wide, y, 400-wide, 18, "", 12, "text", "LEFT", true)
        local tall = math.max(18, K.fit(body, row[2], 400-wide, 12))
        body:SetSize(400-wide, tall)
        body:SetJustifyV("TOP")
        if i == 2 then box.auto, box.autoText = body, row[2] end
        y = y+tall+8
    end
    K.line(box, 1, y, 438)
    -- Passing on a log with other players in it can be punished in China.
    local note = K.text(box, 14, y+8, 412, 18, "", 12, "gold", "LEFT", true)
    local tall = math.max(18, K.fit(note, T("日志里有全队的角色名，分享前先征得同意。", "The log names everyone in the group. Ask them before you share it."), 412, 12))
    note:SetSize(412, tall)
    K.resize(box, 440, y+tall+18)
end
