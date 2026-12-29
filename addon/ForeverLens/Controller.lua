local addon, F = ...
if not F.active then return end
local T, events = F.T, CreateFrame("Frame")
local epoch, debounce, ready = 0, false, false
local function init()
    if ready then return end
    ready = true
    ForeverLensDB = F.setup(ForeverLensDB, ForeverLensAccount)
    ForeverLensAccount = F.account
    F.minimap()
end

-- Meter rows may be late relative to ENCOUNTER_END. Allow delayed rows,
-- but do not poll continuously, read during lockdown, or cross into a new pull.
local scheduledAt, scheduledEpoch = -1, -1
local function afterCombat()
    local now = GetTime()
    if epoch == scheduledEpoch and now - scheduledAt < .05 then return end
    epoch = epoch + 1
    local token = epoch
    scheduledAt, scheduledEpoch = now, token
    local function reread()
        if token ~= epoch or not ready or F.locked() then return end
        if F.iconPending then F.minimap() end
        F.preload()
        F.syncLog(false,true)
        F.refresh(true, true)
        F.readListed()
    end
    C_Timer.After(.45,reread)
    C_Timer.After(2,reread)
    -- Some clients lift the restriction after the last scheduled read
    -- without sending ADDON_RESTRICTION_STATE_CHANGED. Retry only briefly,
    -- and allow five seconds from the first readable list for late rows.
    local retries=0
    local function settle()
        if token~=epoch or not ready or F.inCombat then return end
        -- No end was announced, and the client says that the fight is over.
        if F.encounter and F.underway()==false then F.encounter=nil; F.personalMana.cancel() end
        if F.encounter then return end
        if F.locked() then
            if retries<3 then
                retries=retries+1
                C_Timer.After(3,settle)
            end
            return
        end
        reread()
        local p, fight = F.pending, F.fight
        if p and p.ready and GetTime()-p.ready<5 then
            C_Timer.After(5.1-(GetTime()-p.ready),settle)
        elseif fight and GetTime()-fight.at<4 then
            -- A fight recognized this late has had no second read yet.
            C_Timer.After(4.1,settle)
        end
    end
    C_Timer.After(6,settle)
    -- A wipe can take longer to settle than the glance card stays on
    -- screen. These reads are only for an unresolved, observed pull.
    local function retry()
        local p=F.unlinked and F.unlinked.retry
        if token==epoch and p and p.before and F.current and
            (F.unlinked==F.current or F.unlinked.preview==F.current and F.current.currentType)
            and not F.locked() then
            reread()
        end
    end
    C_Timer.After(10,retry)
    C_Timer.After(24,retry)
end
local function changed()
    if debounce or F.inCombat or F.encounter then return end
    debounce = true
    C_Timer.After(.65,function()
        debounce = false
        if ready and not F.locked() and F.refresh(true, true, true) then changed() end
    end)
end
-- What a guide or a loot table is asked for happens here, often in the middle of a fight.
local function arrive()
    F.checkInstance()
    if F.zone() then F.preload("guide", "loot") end
end
events:SetScript("OnEvent",function(_, event, ...)
    if event == "ADDON_LOADED" then
        local name = ...
        if name == addon then init()
        elseif ready and not F.iconLibrary and LibStub then F.minimap() end
        return
    end
    if event == "PLAYER_LOGIN" then
        init()
        F.checkSlash()
        -- Somebody who has just installed this would not know how to open it.
        if not F.account.seen and not F.account.settings and F.db.notify then
            F.say(F.slash == "/fl" and T("输入 /fl 或 /flens 打开。","Type /fl or /flens to open it.")
                or T("输入 /flens 打开。","Type /flens to open it."))
        end
        C_Timer.After(5, function() F.checkSlash(true) end)
        F.minimap()
        F.checkInstance()
        return
    end
    if not ready then return end
    if event == "PLAYER_ENTERING_WORLD" then
        local fresh,reloading=...
        -- Older versions saved false by default. Respect the saved setting
        -- and make the way back discoverable just once on upgrade.
        if not F.db.button and not F.db.iconHinted and F.db.notify then
            F.db.iconHinted=true
            F.say(T("小地图按钮已关闭，输入 /fl icon on 可显示。","Minimap icon hidden. Type /fl icon on to show it."))
        end
        if not F.iconLibrary then F.minimap() end
        if F.plain(fresh)==true then F.fresh = true end
        -- Holds the time the fight began, or zero when nobody saw it begin.
        F.inCombat = (F.call(InCombatLockdown) or F.call(UnitAffectingCombat,"player")) and 0 or nil
        -- After a reload, what others begin from here on is not this player's fight either.
        if not F.inCombat then F.fought = F.fought or GetTime() end
        if F.encounter and not F.underway() then F.encounter = nil; F.personalMana.cancel() end
        F.personalMana.prepare()
        F.adoptLog(F.plain(fresh)==true, F.plain(reloading)==true)
        arrive()
        F.arrival.watch()
        F.markSegments()
        if not F.locked() then F.refresh(false,true) end
        afterCombat()
    elseif event == "PLAYER_CAMPING" or event == "PLAYER_QUITING" then
        -- The countdown in an instance. Only a logout has one, a reload does not.
        F.leaving = true
    elseif event == "LOGOUT_CANCEL" then
        F.leaving = nil
    elseif event == "PLAYER_LOGOUT" then
        F.personalMana.cancel()
        F.arrival.clear()
        F.remember()
        F.endLog()
    elseif event == "DISPLAY_SIZE_CHANGED" or event == "UI_SCALE_CHANGED" then
        F.position()
        F.draw()
    elseif event == "ZONE_CHANGED_NEW_AREA" or event == "LOADING_SCREEN_DISABLED" then
        arrive()
        F.arrival.watch()
        afterCombat()
    elseif event == "GROUP_ROSTER_UPDATE" then
        F.arrival.watch()
    elseif event == "GROUP_LEFT" then
        F.arrival.clear()
    elseif event == "CHAT_MSG_RAID" or event == "CHAT_MSG_RAID_LEADER" then
        F.arrival.hear(...)
    elseif event == "PLAYER_REGEN_DISABLED" then
        epoch = epoch + 1
        if F.unlinked then
            if F.unlinked.preview then F.unlinked.preview.expired=true end
            F.unlinked.retry,F.unlinked.candidate,F.unlinked.preview=nil,nil,nil
        end
        -- A claimed result waits for the end of this fight. A guess would go stale.
        if F.pending and not F.pending.segment then F.pending=nil end
        F.arrival.pause()
        F.inCombat = GetTime()
        F.draw()
    elseif event == "PLAYER_REGEN_ENABLED" then
        F.inCombat, F.fought = nil, GetTime()
        F.arrival.watch()
        F.personalMana.prepare()
        F.checkInstance()
        if F.iconPending then F.minimap() end
        afterCombat()
    elseif event == "ENCOUNTER_START" then
        epoch = epoch + 1
        F.startEncounter(...)
        F.draw()
    elseif event == "ENCOUNTER_END" then
        F.endEncounter(...)
        afterCombat()
    elseif event == "DAMAGE_METER_RESET" then
        F.resetSessions()
        F.draw()
        afterCombat()
    elseif event == "CHAT_LOGGING_CHANGED" then
        F.logSwitched()
    elseif event == "ADDON_RESTRICTION_STATE_CHANGED" then
        -- Do not query restrictions in the event callback itself.
        C_Timer.After(.15,function()
            if not F.locked() then
                if F.iconPending then F.minimap() end
                F.syncLog(false,true)
                F.draw()
                changed()
            end
        end)
    else
        changed()
    end
end)
for _, name in ipairs({
    "ADDON_LOADED", "PLAYER_LOGIN", "PLAYER_LOGOUT", "PLAYER_CAMPING", "PLAYER_QUITING", "LOGOUT_CANCEL", "PLAYER_ENTERING_WORLD", "ZONE_CHANGED_NEW_AREA", "LOADING_SCREEN_DISABLED",
    "PLAYER_REGEN_DISABLED", "PLAYER_REGEN_ENABLED", "ENCOUNTER_START","ENCOUNTER_END",
    "DAMAGE_METER_COMBAT_SESSION_UPDATED", "DAMAGE_METER_CURRENT_SESSION_UPDATED",
    "DAMAGE_METER_RESET", "ADDON_RESTRICTION_STATE_CHANGED",
    "GROUP_ROSTER_UPDATE", "GROUP_LEFT", "CHAT_MSG_RAID", "CHAT_MSG_RAID_LEADER",
    "DISPLAY_SIZE_CHANGED", "UI_SCALE_CHANGED", "CHAT_LOGGING_CHANGED",
}) do
    pcall(events.RegisterEvent,events,name)
end

-- The minimap button, the addon compartment and a bare /fl do the same.
function F.launch(mouse)
    init()
    if mouse == "RightButton" then F.open("settings"); return end
    if not F.locked() and not F.demo and not (F.ui.root and F.ui.root:IsShown()) then
        F.syncLog(false,false,true)
        F.refresh(false, true)
    end
    F.toggle()
end
function ForeverLens_CompartmentClick(_, mouse) F.launch(mouse) end

-- A page opens with the newest numbers, but a fight and the sample keep theirs.
local function update(force)
    if not F.locked() and not F.demo then F.refresh(force) end
end
local sides = {me="me", ["我的"]="me", team="team", ["团队"]="team", ["團隊"]="team"}
-- What can be typed behind /fl. The first name is the one /fl help shows, with what may follow it.
-- A page that is switched off is left out there. "run" returns false for a word it does not know.
local commands = {
    {"home 首页 首頁 主页 主頁", T("首页","Home"), run=function()
        if not F.demo then F.refresh(false, true) end
        F.open("home")
    end},
    {"fights 场次 場次 列表 raids 团本 團本", T("首领战记录","Boss fights"), run=function()
        if not F.demo then F.refresh(false, true) end
        F.open("picker")
    end},
    {"review 概览 概覽 机制复盘 機制複盤", T("最近一场的概览","Overview of the latest fight"), run=function()
        update(true)
        F.open("Overview")
    end},
    {"enemies 敌人明细 敵人明細 怪物承伤 怪物承傷 targets", T("敌人明细","Enemies"), takes="[import]", run=function(rest)
        if rest == "import" or rest == "导入" or rest == "匯入" then F.open("enemyImport"); return end
        if rest ~= "" then return false end
        update()
        F.open("EnemyDamageTaken")
    end},
    {"mana 回蓝 回藍", T("我的回蓝、团队导入","My mana, team import"), takes="me/team", run=function(rest)
        local side = sides[rest]
        if rest ~= "" and not side then return false end
        F.personalMana.openReport(side)
    end},
    {"spirits 荒野之灵 荒野之靈", T("荒野之灵","Wild Spirits"), run=function() F.pages.spirits.open(true) end},
    {"guide 攻略", T("首领攻略","Boss guides"), module="guide", takes="["..T("首领","boss").."]", run=function(rest)
        F.openGuide(rest ~= "" and rest or nil)
    end},
    {"loot 掉落", T("掉落图鉴","Loot journal"), module="loot", takes="["..T("首领或物品","boss or item").."]", run=function(rest)
        F.openLoot(rest ~= "" and rest or nil)
    end},
    {"bis 配装 配裝 毕业 畢業 装备 裝備 best gear", T("BiS 配装","BiS gear"), module="best", run=function() F.showBest() end},
    {"talents 天赋 天賦", T("推荐天赋","Talent builds"), module="talents", run=function() F.showBest("talents") end},
    {"log", T("副本自动记录","Auto logging"), takes="on/off", run=function(rest)
        if rest ~= "on" and rest ~= "off" then return false end
        F.db.auto = rest == "on"
        F.syncLog(F.db.auto)
        if F.db.auto then F.checkInstance() end
        if F.db.auto and not F.hasAuto() then
            F.open("settings")
            F.say(T("团队副本和五人副本都没有勾选，请选择要记录的类型。","Neither raids nor dungeons are selected. Choose what to log."))
            return
        end
        F.say(F.logScope() .. " · " .. F.logLabel())
        F.draw()
    end},
    {"logs 日志 日誌 desktop 桌面端", T("日志文件和桌面端","Log files and desktop app"), run=function() F.open("desktop") end},
    {"status 状态 狀態", T("版本和日志状态","Version and log status"), run=function()
        F.syncLog(false,false,true)
        if not F.locked() then F.refresh() end
        F.say("v" .. F.version .. " · " .. F.logScope() .. " · " .. F.logLabel() .. " · " .. F.iconStatus() .. " · " ..
            (F.locked() and T("脱战后更新","Updates after combat") or F.hint or
                string.format(T("%d 个分段","Segments: %d"), #F.history-(F.unlinked and 1 or 0))))
        if not F.locked() and F.unlinked and not F.hint then
            local s=F.unlinked.candidate or F.unlinked.preview
            F.say(F.time(F.unlinked.duration).." · "..(s and F.previewNote(s)
                or F.pending and T("正在读取统计…","Reading the meter…")
                or T("没有匹配到这一场的统计。","No meter segment matches this fight.")))
        end
    end},
    {"demo 示例 範例", T("示例战报","Sample report"), run=function()
        if F.demo then F.leaveDemo(); if not F.ui.root:IsShown() then F.open() end else F.showDemo() end
    end},
    {"settings 设置 設定", T("设置","Settings"), run=function() F.open("settings") end},
    {"icon 图标 圖示", T("小地图按钮","Minimap icon"), takes="on/off", run=function(rest)
        if rest ~= "" and rest ~= "on" and rest ~= "off" then return false end
        F.db.button = rest == "on" or rest == "" and not F.db.button
        F.db.iconHinted = true
        F.minimap(rest == "on")
        F.say(F.iconStatus())
        F.draw()
    end},
    {"theme 主题 主題", T("深色或浅色","Dark or light"), run=function()
        F.db.light = not F.db.light
        if F.ui.root and F.ui.root:IsShown() then F.draw() else F.open() end
    end},
    {"reset 重置", T("窗口复位","Reset window"), run=function()
        if not F.ui.root or not F.ui.root:IsShown() then F.open() end
        F.position(true)
        F.draw()
    end},
    {"lab", T("实机验证页","Client checks"), run=function() F.open("lab") end},
    {"help 帮助 幫助 ?", T("全部命令","All commands"), run=function() F.help() end},
}
local called = {}
for _, command in ipairs(commands) do
    for name in command[1]:gmatch("%S+") do called[name] = command end
end
function F.help()
    F.say(F.slash == "/fl" and T("/fl 或 /flens 打开和关闭窗口","/fl or /flens opens and closes the window")
        or T("/flens 打开和关闭窗口","/flens opens and closes the window"))
    for _, command in ipairs(commands) do
        if not command.module or F.moduleEnabled(command.module) then
            local typed = F.slash .. " " .. command[1]:match("^%S+") .. (command.takes and " " .. command.takes or "")
            print("  " .. F.gold(typed) .. "  " .. command[2])
        end
    end
end
SLASH_FOREVERLENS1 = "/fl"
SLASH_FOREVERLENS2 = "/foreverlens"
-- At least seven other addons for this client also use /fl.
SLASH_FOREVERLENS3 = "/flens"
SlashCmdList.FOREVERLENS = function(msg)
    init()
    local word, rest = (msg or ""):lower():match("^%s*(%S*)%s*(.-)%s*$")
    local command = called[word]
    if word == "" then F.launch(); return end
    if command and (rest == "" or command.takes) and command.run(rest) ~= false then return end
    F.say(string.format(T("没有命令 %s。","There is no command %s."), F.text(F.slash .. " " .. word .. (rest ~= "" and " " .. rest or ""))))
    F.help()
end
