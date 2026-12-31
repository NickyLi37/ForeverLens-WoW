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

-- For /fl lab: how the last boss ended, when the client switched its restrictions, and the pulls that
-- were lost because the player left first. Nothing of it is saved.
local last, ends, held, lost, moved = {}, {}, {}, {n=0, late=0, on=0}, nil
local function ended(id, how, at)
    if not id then return end
    last, ends[id] = {id=id, how=how, at=at or GetTime()}, how
end
do
    local L = F.lab.L
    local words = {event=L("收到结束事件","its end was reported"), none=L("没有结束事件","no end was reported"), left=L("没打完就离开了副本","left before its end")}
    local function tone(how) return how == "event" and "green" or how and "gold" or "muted" end
    F.lab.add(300, L("上一场首领","Last boss"), function()
        return last.id and "#" .. last.id .. " · " .. words[last.how] or L("还没有打过","none so far"), tone(last.how)
    end)
    local function since(kind)
        local off, over = held[kind], last.at
        if F.restricted(kind) then
            if F.encounter then return L("首领战进行中","boss fight under way"), "muted" end
            return over and string.format(L("还开着，战斗结束后 %d 秒","still on %d s after the fight"), GetTime()-over) or L("开着","on"), "gold"
        end
        if not off or not over or off < over-2 then return L("没有记录","nothing noted"), "muted" end
        local left = moved and math.abs(off-moved) < 5
        return string.format(L("战斗结束后 %.1f 秒解除","lifted %.1f s after the fight"), math.max(0, off-over)) .. (left and L("，离开副本时",", on leaving the instance") or ""),
            left and "gold" or "green"
    end
    F.lab.add(310, L("首领战限制","Encounter restriction"), function() return since("Encounter") end)
    F.lab.add(311, L("首领战后的聊天限制","Chat restriction after it"), function() return since("Chat") end)
    F.lab.add(320, L("没打完就离开副本","Left before the end"), function()
        if lost.n+lost.on == 0 then return L("没有发生过","never so far"), "muted" end
        return string.format(L("丢了 %d 场，其中 %d 场后来收到结束事件 · 仍算进行中 %d 场","lost %d, end reported later for %d · still under way %d"), lost.n, lost.late, lost.on), "gold"
    end)
    F.lab.add(330, L("斯坦索姆 #3760 · 黑石塔 #3761","Stratholme #3760 · Spire #3761"), function()
        local a, b = ends[3760], ends[3761]
        local function say(how) return how and words[how] or L("没打过","not fought") end
        return say(a) .. " · " .. say(b), tone(a or b)
    end)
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
        F.meterFight(false)
        F.watchMeter()
        if F.iconPending then F.minimap() end
        F.preload()
        F.syncLog(false,true)
        F.refresh(true, true)
        F.readOn()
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
        local e = F.encounter
        if e and not e.silent and F.underway()==false then
            F.closeEncounter(e.rested or now)
            ended(e.encounter, "none", e.rested or now)
        end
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
-- Some bosses never report their end, and the client then holds its encounter restriction until the
-- instance is left. For us a fight is over once the whole group has been out of combat for ten
-- seconds. From then on until the next boss F.calm says that the restriction is a leftover, and
-- trash locks the pages only as long as it is fought. What the client still hides stays unread.
local calm, looks = 10, 0
local function lookout()
    looks = looks+1
    local token, quiet, turns = looks, nil, 0
    local function look()
        if token ~= looks then return end
        if not F.encounter and (F.calm or not F.locked()) then return end
        local fighting, alive, total = F.group()
        local e, now = F.encounter, GetTime()
        if fighting then
            quiet = nil
            if e then e.fought, e.rested = true, nil end
        -- A boss can be under way for some seconds before anybody is in combat.
        elseif not e or e.fought then
            quiet = quiet or F.fought and now-F.fought < 2 and F.fought or now
            if e then e.rested = quiet end
            if F.judge(quiet, alive, total) or now-quiet >= calm then
                F.calm = true
                if F.encounter then F.closeEncounter(quiet) end
                ended(e and e.encounter, "none", quiet)
                F.draw()
                afterCombat()
                return
            end
        end
        turns = turns+1
        C_Timer.After((quiet or turns < 20) and 2.5 or 5, look)
    end
    C_Timer.After(1, look)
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
        moved = GetTime()
        if F.encounter and F.underway() then lost.on = lost.on+1
        elseif F.encounter then
            lost.n, lost.id = lost.n+1, F.encounter.encounter
            ended(lost.id, "left")
            F.dropEncounter()
        end
        F.personalMana.prepare()
        F.adoptLog(F.plain(fresh)==true, F.plain(reloading)==true)
        arrive()
        F.arrival.enter()
        F.markSegments()
        if not F.locked() then F.refresh(false,true) elseif not F.inCombat then lookout() end
        afterCombat()
        -- Should the client never say that its settings are loaded.
        C_Timer.After(20, function() F.watchMeter(true) end)
    elseif event == "PLAYER_CAMPING" or event == "PLAYER_QUITING" then
        -- The countdown in an instance. Only a logout has one, a reload does not.
        F.leaving = true
    elseif event == "LOGOUT_CANCEL" then
        F.leaving = nil
    elseif event == "PLAYER_LOGOUT" then
        F.personalMana.cancel()
        F.arrival.save()
        F.remember()
        F.endLog()
    elseif event == "DISPLAY_SIZE_CHANGED" or event == "UI_SCALE_CHANGED" then
        F.position()
        F.draw()
    elseif event == "ZONE_CHANGED_NEW_AREA" or event == "LOADING_SCREEN_DISABLED" then
        arrive()
        F.arrival.watch()
        afterCombat()
    elseif event == "PLAYER_LEAVING_WORLD" then
        F.arrival.leave()
    elseif event == "GROUP_ROSTER_UPDATE" or event == "RAID_ROSTER_UPDATE" or event == "UNIT_CONNECTION" then
        F.arrival.watch(event)
    elseif event == "GROUP_JOINED" then
        F.arrival.join(...)
    elseif event == "GROUP_LEFT" then
        F.arrival.clear(...)
    elseif event == "CHAT_MSG_RAID" or event == "CHAT_MSG_RAID_LEADER" then
        F.arrival.hear(...)
    elseif event == "CHAT_MSG_ADDON" then
        F.arrival.word(...)
    elseif event == "ADDON_ACTION_BLOCKED" or event == "ADDON_ACTION_FORBIDDEN" then
        F.share.blocked(...)
    elseif event == "PLAYER_REGEN_DISABLED" then
        epoch, looks = epoch+1, looks+1
        if F.encounter then F.encounter.fought, F.encounter.rested = true, nil end
        F.setAside()
        if F.unlinked then
            if F.unlinked.preview then F.unlinked.preview.expired=true end
            F.unlinked.retry,F.unlinked.candidate,F.unlinked.preview=nil,nil,nil
        end
        -- A claimed result waits for the end of this fight. A guess would go stale.
        if F.pending and not F.pending.segment then F.pending=nil end
        F.meterFight(true)
        F.inCombat = GetTime()
        F.kit.release()
        F.draw()
    elseif event == "PLAYER_REGEN_ENABLED" then
        F.inCombat, F.fought = nil, GetTime()
        F.arrival.watch()
        F.personalMana.prepare()
        F.checkInstance()
        if F.iconPending then F.minimap() end
        afterCombat()
        lookout()
    elseif event == "ENCOUNTER_START" then
        local before = F.encounter
        epoch, F.calm = epoch+1, nil
        F.startEncounter(...)
        if not F.inCombat then lookout() end
        F.kit.release()
        if F.encounter and F.encounter ~= before then F.fold(F.encounter) end
        F.draw()
    elseif event == "ENCOUNTER_END" then
        local id = F.number((...))
        if id and id == lost.id then lost.late, lost.id = lost.late+1, nil else ended(id, "event") end
        F.endEncounter(...)
        afterCombat()
    elseif event == "DAMAGE_METER_RESET" then
        F.resetSessions()
        F.draw()
        afterCombat()
    elseif event == "VARIABLES_LOADED" then
        C_Timer.After(1, function() F.watchMeter(true) end)
    elseif event == "CVAR_UPDATE" then
        if F.plain((...)) == "damageMeterEnabled" then F.watchMeter() end
    elseif event == "CHAT_LOGGING_CHANGED" then
        F.logSwitched()
    elseif event == "ADDON_RESTRICTION_STATE_CHANGED" then
        local kind, state = ...
        local types = Enum and Enum.AddOnRestrictionType or {}
        for _, name in ipairs({"Encounter", "Chat"}) do
            if F.number(kind) == types[name] then held[name] = F.number(state) == 0 and GetTime() or nil end
        end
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
    "PLAYER_LEAVING_WORLD", "GROUP_ROSTER_UPDATE", "RAID_ROSTER_UPDATE", "UNIT_CONNECTION", "GROUP_JOINED", "GROUP_LEFT",
    "CHAT_MSG_RAID", "CHAT_MSG_RAID_LEADER", "CHAT_MSG_ADDON", "ADDON_ACTION_BLOCKED", "ADDON_ACTION_FORBIDDEN",
    "DISPLAY_SIZE_CHANGED", "UI_SCALE_CHANGED", "CHAT_LOGGING_CHANGED",
    "VARIABLES_LOADED", "CVAR_UPDATE",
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
            (F.locked() and T("脱战后更新","Updates after combat") or F.unread() or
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
