-- Wording that depends on where the rest of the review happens. The listing
-- build keeps to the game and its own log file; nothing in it points outside.
local _, F = ...
if not F.active then return end
local T = F.T
local copy = {
    reportHint = T("站位与技能时间轴只在战斗日志里", "Positions and cast timelines are only in the combat log"),
    actionsHint = T("漏断与补断的时机请核对战斗日志", "Check the combat log for missed and backup kicks"),
    dispelNote = T("驱散的对象与时机请核对战斗日志。", "Check the combat log for dispel targets and timing."),
    deathsHint = T("更早的经过请核对战斗日志", "Check the combat log for anything earlier"),
    pickerFoot = T("共 %d 场 · 仅含游戏仍保留的分段", "Fights: %d · Only segments the game still keeps"),
    journal = T("攻略按《魔兽世界：无限》整理。请以实战和队伍分工为准。", "Tactics for WoW Forever. Check them against your encounter and assignments."),
    manual = T("副本自动记录已关闭。可在设置中开启，或确认尚未记录后输入 /combatlog。", "Auto logging is off. Enable it in settings or check the log status before using /combatlog."),
    automatic = T("进入地下城或团本时自动记录。在设置里打开「本地日志」查看文件位置。", "Logging starts in dungeons and raids. Open Log files in settings to find your combat log."),
    tool = T("本地日志", "Log files"),
    tooltip = T("查看如何记录战斗、停止记录以及找到日志文件。", "See how to start, stop and locate a combat log."),
    missingStat = T("没有完整的统计，请核对本场战斗日志。", "Incomplete metric. Check the combat log for this fight."),
    hunter = T("缺少致死证据，可能包含假死。请核对本场阵亡记录。", "No fatal hit confirmed. Check for Feign Death in the combat log."),
    noDetails = T("客户端没有返回可读的明细。\n记录开启后可在本地日志中核对原始事件。", "No readable details.\nCheck the local file if logging was active."),
}
F.copy = copy

-- Reading this guide never toggles logging. /combatlog is the game's own
-- chat command, so check the current state before using it.
function copy.desktop(box)
    local K = F.kit
    box.state = K.text(box, 14, 10, 412, 16, "", 12, "gold")
    K.text(box, 14, 28, 412, 22, T("在本机记录战斗", "Record combat locally"), 15)
    local lead = K.text(box, 14, 54, 412, 34, "", 12, "secondary", "LEFT", true)
    local y = 54+K.fit(lead, T("自动记录开启时，进入地下城或团本就会开始记录。手动记录前，先确认当前状态。",
        "With automatic logging on, recording starts when you enter a dungeon or raid. Check the current status before starting a manual log."), 412, 12)+10
    lead:SetHeight(y-64)
    for i, step in ipairs({
        {T("手动开始", "Start manually"), T("脱战后在聊天框输入 /fl status 检查。若尚未记录，输入 /combatlog 开始。", "Out of combat, type /fl status in chat. If logging is off, type /combatlog to start.")},
        {T("战后关闭", "Stop after combat"), T("战斗结束后再次确认状态。若手动开启的日志仍在记录，再输入一次 /combatlog 关闭。", "Check the status again after combat. If your manual log is still active, type /combatlog again to stop it.")},
        {T("找到文件", "Find the file"), T("在游戏安装目录中打开当前版本的 Logs 文件夹。按修改时间查找这场战斗的文本文件。", "Open the Logs folder for your game version. Sort the text files by modification time to find this fight.")},
    }) do
        K.line(box, 14, y, 412)
        K.text(box, 14, y+6, 20, 18, tostring(i), 12, "accent")
        K.text(box, 34, y+6, 392, 18, step[1], 12)
        local body = K.text(box, 34, y+24, 392, 30, "", 12, "muted", "LEFT", true)
        local tall = K.fit(body, step[2], 392, 12)
        body:SetHeight(tall)
        y = y+30+tall
    end
    K.line(box, 14, y, 412)
    box.path = K.text(box, 14, y+6, 412, 20, "_forever_/Logs/WoWCombatLog*.txt", 13)
    K.text(box, 14, y+30, 412, 18, T("分享前检查隐私", "Check privacy before sharing"), 12, "secondary")
    local privacy = K.text(box, 14, y+48, 412, 44, "", 12, "faint", "LEFT", true)
    local tall = K.fit(privacy, T("隐藏姓名只影响面板。日志仍可能含角色名和服务器信息。向他人提供玩家数据前请先取得许可，请勿将战报用于筛选或考评团员。",
        "Hiding names affects only this panel. Logs can contain character names and realms. Get permission before sharing player data. Do not use reports to screen or rate recruits."), 412, 12)
    privacy:SetHeight(tall)
    K.resize(box, 440, y+60+tall)
end
-- PRIVATE-BEGIN
if not F.store then
    copy.reportHint = T("站位、技能时间轴与漏断在桌面端查看", "Positions, cast timelines and missed kicks are on desktop")
    copy.actionsHint = T("漏断与补断的时机请看桌面端时间轴", "See the desktop timeline for missed and backup kicks")
    copy.dispelNote = T("驱散的对象与时机请看桌面端时间轴。", "See the desktop timeline for dispel targets and timing.")
    copy.deathsHint = T("更早的经过与站位在桌面端回放", "Replay earlier events and positions on desktop")
    copy.pickerFoot = T("共 %d 场 · 更早的战斗在桌面端查看", "Fights: %d · Older ones are on desktop")
    copy.journal = T("攻略按《魔兽世界：无限》整理 · 桌面端图鉴可查技能详情与日志定位。", "Tactics for WoW Forever · Open the desktop journal for ability cards and log links.")
    copy.manual = T("副本自动记录已关闭。需要桌面复盘时，可在设置中开启或手动输入 /combatlog。", "Auto logging is off. To review on desktop, turn it on in settings or use /combatlog.")
    copy.automatic = T("进入地下城或团本时自动开始。桌面端可用高级日志回看站位和时间轴。", "Logging starts in dungeons and raids. Use the advanced log on desktop to replay positions and events.")
    copy.tool = T("桌面端  ·  GitHub", "Desktop  ·  GitHub")
    copy.tooltip = T("下载桌面端，回看站位、查找事件和对比战斗。", "Download the desktop app for replays, events and comparisons.")
    copy.missingStat = T("没有完整的统计，请查看桌面端时间轴。", "Incomplete metric. Check the desktop timeline.")
    copy.hunter = T("缺少致死证据，可能包含假死。请在桌面端核对阵亡记录。", "No fatal hit confirmed. Check for Feign Death in the desktop log.")
    copy.noDetails = T("客户端没有返回可读的明细。\n请在桌面端查看原始事件。", "No readable details. Open the event log on desktop.")
    function copy.desktop(box)
        local K = F.kit
        local releases = "https://github.com/NickyLi37/ForeverLens-WoW/releases"
        local function pick()
            local field = box.link
            field:SetText(releases)
            field:SetFocus()
            field:HighlightText()
        end
        box.focusLink = pick
        K.text(box, 14, 10, 412, 16, "ForeverLens Desktop", 12, "gold")
        K.text(box, 14, 28, 412, 22, T("下载桌面端，回看整场战斗", "Review the full fight on desktop"), 15)
        local lead = K.text(box, 14, 54, 412, 34, "", 12, "secondary", "LEFT", true)
        local y = 54+K.fit(lead, T("在电脑上打开游戏写出的战斗日志，查看每次命中、治疗与移动。",
            "Open a combat log on your computer to inspect damage, healing and movement."), 412, 12)+10
        lead:SetHeight(y-64)
        for _, item in ipairs({
            {T("站位回放", "Position replay"), T("用高级战斗日志查看移动轨迹，回到阵亡前几秒。", "Replay movement before a death using Advanced Combat Logging.")},
            {T("数据分析", "Analysis"), T("按目标看伤害、查找事件，按相同时长对比两次尝试。", "Filter damage by target, find events and compare pulls over equal time.")},
            {T("跨场复盘", "Across fights"), T("导入多份日志，核对消耗品、技能覆盖和装备天赋。", "Import multiple logs to check consumables, aura uptime and gear.")},
        }) do
            K.line(box, 14, y, 412)
            K.text(box, 14, y+6, 412, 18, item[1], 12)
            local body = K.text(box, 14, y+24, 412, 30, "", 12, "muted", "LEFT", true)
            local tall = K.fit(body, item[2], 412, 12)
            body:SetHeight(tall)
            y = y+30+tall
        end
        K.line(box, 14, y, 412)
        local hint = K.text(box, 14, y+6, 412, 30, "", 12, "secondary", "LEFT", true)
        local copyKeys = T("GitHub 发行页  ·  选中链接后按 Ctrl+C，粘贴到浏览器打开。",
            "GitHub Releases  ·  Press Ctrl+C to copy the link and paste it into your browser.")
        -- The game's macOS client copies with Command.
        if F.call(IsMacClient) then copyKeys = copyKeys:gsub("Ctrl%+C", "Cmd+C") end
        local tall = K.fit(hint, copyKeys, 412, 12)
        hint:SetHeight(tall)
        y = y+12+tall
        local label = T("选中链接", "Select link")
        local w = K.measure(label, 12)+20
        local field = K.panel(box, 14, y, 412, 24, "ground", "line")
        local edit = K.frame("EditBox", field, 6, 0, 400, 24)
        box.link = edit
        edit:SetAutoFocus(false)
        edit:SetFont(GameFontNormal:GetFont(), 12, "")
        K.ink(edit, "text")
        edit:SetText(releases)
        edit:SetScript("OnEscapePressed", function(self) self:ClearFocus() end)
        edit:SetScript("OnEnterPressed", function(self) self:ClearFocus() end)
        edit:SetScript("OnMouseUp", pick)
        edit:SetScript("OnTextChanged", function(self, byUser)
            if byUser then self:SetText(releases); self:HighlightText() end
        end)
        box.select = K.primary(K.button(box, 14, y+30, w, 24, label, pick))
        -- Closing hides the catcher under the box. Let go of the keyboard with it.
        box.catcher:SetScript("OnHide", function() edit:ClearFocus() end)
        y = y+64
        for _, line in ipairs({
            T("在发布页的 Assets 中选择 Windows x64 安装包或离线网页版。插件也可以独立使用。", "Choose the Windows x64 installer or the offline browser version under Assets. The addon also works on its own."),
            T("安装后选择游戏目录下的 Logs 文件夹，或直接拖入 WoWCombatLog 文本。战斗日志留在本机。", "Select the Logs folder in your game directory or drop a WoWCombatLog text file into the app. Parsing runs locally."),
        }) do
            local note = K.text(box, 14, y, 412, 30, "", 12, "faint", "LEFT", true)
            tall = K.fit(note, line, 412, 12)
            note:SetHeight(tall)
            y = y+tall+6
        end
        K.resize(box, 440, y+6)
    end
end
-- PRIVATE-END
