local addon, F = ...
if not F.active then return end
local T, events = F.T, CreateFrame("Frame")
local epoch, debounce, ready = 0, false, false
local priorOwner
local function init()
    if ready then return end
    ready = true
    ForeverLensDB = F.setup(ForeverLensDB)
    priorOwner=F.db.startedBeforeReload==true
    F.db.startedBeforeReload=nil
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
        F.syncLog(false,true)
        F.refresh(true, true)
    end
    C_Timer.After(.45,reread)
    C_Timer.After(2,reread)
    -- Some clients lift the restriction after the last scheduled read
    -- without sending ADDON_RESTRICTION_STATE_CHANGED. Retry only briefly,
    -- and allow five seconds from the first readable list for late rows.
    local retries=0
    local function settle()
        if token~=epoch or not ready or F.inCombat or F.encounter then return end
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
        if ready and not F.locked() then F.refresh(true, true) end
    end)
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
        F.minimap()
        F.checkInstance()
        return
    end
    if not ready then return end
    if event == "PLAYER_ENTERING_WORLD" then
        local _,reloading=...
        F.inCombat = F.call(InCombatLockdown) or F.call(UnitAffectingCombat,"player")
        if F.encounter and not F.call(IsEncounterInProgress) then F.encounter = nil end
        -- A UI reload can preserve the running client log but recreates
        -- this Lua state. Never inherit ownership across a fresh login.
        if priorOwner and F.plain(reloading)==true and F.logging()~=false and not F.ownLog then
            F.ownLog=true
            F.syncLog(false)
        end
        priorOwner=nil
        F.checkInstance()
        if not F.locked() then F.refresh(false,true) end
        afterCombat()
    elseif event == "PLAYER_LOGOUT" then
        F.db.startedBeforeReload=F.ownLog and F.logging()==true or nil
    elseif event == "DISPLAY_SIZE_CHANGED" or event == "UI_SCALE_CHANGED" then
        F.position()
        F.draw()
    elseif event == "ZONE_CHANGED_NEW_AREA" or event == "LOADING_SCREEN_DISABLED" then
        F.checkInstance()
        afterCombat()
    elseif event == "PLAYER_REGEN_DISABLED" then
        epoch = epoch + 1
        if F.unlinked then
            if F.unlinked.preview then F.unlinked.preview.expired=true end
            F.unlinked.retry,F.unlinked.candidate,F.unlinked.preview=nil,nil,nil
        end
        F.pending=nil
        -- The next pull came before the second read: read this fight again when it is opened.
        local early = F.fight and not F.fight.again and F.cache[F.fight.id]
        if early then early.dirty = true end
        F.inCombat = true
        F.draw()
    elseif event == "PLAYER_REGEN_ENABLED" then
        F.inCombat = nil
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
    elseif event == "ADDON_RESTRICTION_STATE_CHANGED" then
        -- Do not query restrictions in the event callback itself.
        C_Timer.After(.15,function()
            if not F.locked() then
                if F.iconPending then F.minimap() end
                F.syncLog(false,true)
                changed()
            end
        end)
    else
        changed()
    end
end)
for _, name in ipairs({
    "ADDON_LOADED", "PLAYER_LOGIN", "PLAYER_LOGOUT", "PLAYER_ENTERING_WORLD", "ZONE_CHANGED_NEW_AREA", "LOADING_SCREEN_DISABLED",
    "PLAYER_REGEN_DISABLED", "PLAYER_REGEN_ENABLED", "ENCOUNTER_START","ENCOUNTER_END",
    "DAMAGE_METER_COMBAT_SESSION_UPDATED", "DAMAGE_METER_CURRENT_SESSION_UPDATED",
    "DAMAGE_METER_RESET", "ADDON_RESTRICTION_STATE_CHANGED",
    "DISPLAY_SIZE_CHANGED", "UI_SCALE_CHANGED",
}) do
    pcall(events.RegisterEvent,events,name)
end

SLASH_FOREVERLENS1 = "/fl"
SLASH_FOREVERLENS2 = "/foreverlens"
SlashCmdList.FOREVERLENS = function(msg)
    init()
    local cmd = (msg or ""):lower():match("^%s*(.-)%s*$")
    if cmd == "" then
        if not F.locked() and not F.demo then F.refresh() end
        F.toggle()
    elseif cmd=="guide" or cmd=="攻略" or cmd:match("^guide%s") or cmd:match("^攻略%s") then
        F.openGuide(cmd:match("^%S+%s+(.+)$"))
    elseif cmd == "review" or cmd == "概览" or cmd == "概覽" or cmd == "机制复盘" or cmd == "機制複盤" or cmd == "抓战犯" then
        if not F.locked() and not F.demo then F.refresh(true) end
        F.open("Overview")
    elseif cmd == "home" or cmd == "主页" or cmd == "主頁" or cmd == "raids" or cmd == "团本" or cmd == "團本"
        or cmd == "fights" or cmd == "场次" or cmd == "場次" then
        -- The home and raid pages became the fight list.
        if not F.locked() and not F.demo then F.refresh() end
        F.open("picker")
    elseif cmd == "loot" or cmd == "掉落" then
        F.openJournal("loot")
    elseif cmd == "lab" then
        F.open("lab")
    elseif cmd == "theme" or cmd == "主题" or cmd == "主題" then
        F.db.light = not F.db.light
        if F.ui.root and F.ui.root:IsShown() then F.draw() else F.open() end
    elseif cmd == "demo" then
        if F.demo then F.leaveDemo(); F.open() else F.showDemo() end
    elseif cmd == "settings" or cmd == "设置" or cmd == "設定" then
        F.open("settings")
    elseif cmd == "desktop" or cmd == "桌面端" or cmd == "logs" or cmd == "日志" or cmd == "日誌" then
        F.open("desktop")
    elseif cmd == "icon" or cmd == "图标" or cmd == "圖示" then
        F.db.button=not F.db.button
        F.minimap()
        F.say(F.iconStatus())
        F.draw()
    elseif cmd == "reset" then
        F.open()
        F.position(true)
        F.draw()
    elseif cmd == "log on" or cmd == "log off" then
        F.db.auto = cmd == "log on"
        F.syncLog(F.db.auto)
        if F.db.auto then F.checkInstance() end
        F.say((F.db.auto and T("副本自动记录已开启","Auto logging on") or T("副本自动记录已关闭","Auto logging off")) .. " · " .. F.logLabel())
        F.draw()
    elseif cmd == "status" then
        F.syncLog(false,false,true)
        if not F.locked() then F.refresh() end
        F.say("v" .. F.version .. " · " .. F.logLabel() .. " · " ..
            (F.locked() and T("战后更新","Updates after combat") or F.hint or
                ((#F.history-(F.unlinked and 1 or 0)) .. T(" 条分段"," sessions"))) ..
            " · " .. F.iconStatus())
        if not F.locked() and F.unlinked and not F.hint then
            local s=F.unlinked.candidate or F.unlinked.preview
            F.say(F.time(F.unlinked.duration).." · "..(s and (T("查看分段","View segment").." "..F.time(s.duration))
                or T("全部场次","All fights")))
        end
    else
        F.say(T("/fl 打开面板   /fl review 概览   /fl demo 演示   /fl settings 设置","/fl Toggle panel   /fl review Overview   /fl demo Demo   /fl settings Settings"))
        F.say(T("/fl home 全部场次   /fl loot 掉落   /fl theme 切换亮暗主题","/fl home All fights   /fl loot Loot   /fl theme Toggle light/dark"))
        F.say(T("/fl guide [首领名或编号]  查看开荒注意与职责攻略","/fl guide [boss name or ID]  Alerts and role tips"))
        F.say(T("/fl status 日志状态   /fl log on|off 自动记录   /fl reset 重置窗口","/fl status Log status   /fl log on|off Auto logging   /fl reset Reset window"))
-- PRIVATE-BEGIN
        if not F.store then
            F.say(T("/fl icon 小地图图标   /fl desktop 下载桌面端","/fl icon Minimap icon   /fl desktop Download desktop app"))
            return
        end
-- PRIVATE-END
        F.say(T("/fl icon 小地图图标   /fl logs 本地日志","/fl icon Minimap icon   /fl logs Log files"))
    end
end
function ForeverLens_CompartmentClick(_, mouse)
    init()
    if mouse == "RightButton" then F.open("settings") else F.toggle() end
end
