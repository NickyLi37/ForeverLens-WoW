-- WoW Forever (Camelot) only. Every other module checks this guard.
local addon, F = ...
if WOW_PROJECT_ID ~= (WOW_PROJECT_CAMELOT or 18) then return end
F.active = true
_G.ForeverLensCore = F
F.addon = addon
F.version = "1.5.1"
local T = F.T
F.title = T("无限战纪", "ForeverLens")
F.art = "Interface\\AddOns\\ForeverLens\\"
F.icon = F.art .. "Mark"
F.me = T("我", "Me")
F.metrics = {
    { key = "DamageDone", label = T("伤害", "Damage"), rate = T("秒伤", "DPS"), index = 0 },
    { key = "HealingDone", label = T("治疗", "Healing"), rate = T("秒疗", "HPS"), index = 2 },
    { key = "DamageTaken", label = T("承伤", "Taken"), index = 7 },
    { key = "Absorbs", label = T("吸收", "Absorbs"), index = 4 },
    { key = "Interrupts", label = T("打断", "Interrupts"), index = 5 },
    { key = "Dispels", label = T("驱散", "Dispels"), index = 6 },
    { key = "Deaths", label = T("阵亡", "Deaths"), index = 9 },
    { key = "AvoidableDamageTaken", label = T("可躲避", "Avoidable"), index = 8 },
}
F.metric = {}
for _, item in ipairs(F.metrics) do F.metric[item.key] = item end
-- Enemies are not party members. Never count these rows in the roster,
-- the party layout or the completeness check for player metrics.
F.metric.EnemyDamageTaken = {key="EnemyDamageTaken", label=T("怪物承伤", "Enemies")}
-- Report pages, in tab order. Absorbs sit with healing, avoidable damage with damage taken.
F.tabs = {"Overview", "DamageDone", "HealingDone", "DamageTaken", "EnemyDamageTaken", "Actions", "Deaths"}
F.glanceModes = {"boss", "wipe", "off"}

-- Never compare, format, cache or route a secret value. A restricted field
-- stays absent even if the API returned other, readable fields alongside it.
function F.plain(v)
    if issecretvalue and issecretvalue(v) then return nil end
    return v
end
local plain = F.plain
local function get(v, key) return v[key] end
function F.read(v, key)
    v = plain(v)
    if type(v) ~= "table" then return nil end
    local ok, field = pcall(get, v, key)
    if ok then return plain(field) end
end
function F.number(v)
    v = plain(v)
    if type(v) == "number" and v == v and v >= 0 and v < math.huge then return v end
    return nil
end
function F.text(v)
    v = plain(v)
    if type(v) ~= "string" or v == "" then return nil end
    -- No formatting escapes, hyperlinks or textures from log/unit names.
    return (v:gsub("|", ""):gsub("[%c]", " "))
end
function F.call(fn, ...)
    if type(fn) ~= "function" then return nil end
    local ok, value = pcall(fn, ...)
    if ok then return plain(value) end
    return nil
end
function F.say(text)
    print("|cfff4c47a" .. F.title .. "|r  " .. text)
end
function F.time(seconds)
    if not seconds then return "—" end
    return string.format("%02d:%02d", math.floor(seconds / 60), math.floor(seconds % 60))
end
function F.fmt(n)
    if not n then return "—" end
    if n >= 1000000 then return string.format("%.2fM", n / 1000000) end
    if n >= 10000 then return string.format("%.1fk", n / 1000) end
    -- One decimal below 100. Above it a decimal only makes the column ragged.
    if n > 0 and n < 99.95 and n ~= math.floor(n) then return string.format("%.1f", n) end
    return tostring(math.floor(n + 0.5))
end
-- Casts and deaths are counted, never abbreviated and never fractional.
function F.whole(n)
    return tostring(math.floor(n + 0.5))
end
-- Item tooltip summaries live in LoadOnDemand sub-addons when enabled.
function F.itemSummary(id)
    if F.journalItemSummary then
        local text = F.journalItemSummary(id)
        if text and text ~= "" then return text end
    end
    if F.bisItemSummary then
        local text = F.bisItemSummary(id)
        if text and text ~= "" then return text end
    end
    return ""
end
-- Static guide/loot and BiS/talent modules ship as native LoadOnDemand
-- sub-addons so players who only want reports and logging can disable them.
local subAddons = {
    guide = "ForeverLens_Journal",
    loot = "ForeverLens_Journal",
    best = "ForeverLens_BiS",
    talents = "ForeverLens_BiS",
}
local subImpl = {
    ForeverLens_Journal = "journalImpl",
    ForeverLens_BiS = "bisImpl",
}
F.subAddons = subAddons
function F.moduleInstalled(key)
    local name = subAddons[key]
    if not name then return true end
    if F[subImpl[name]] then return true end
    local player = F.text(F.call(UnitName, "player"))
    if C_AddOns then
        if C_AddOns.IsAddOnLoaded and F.call(C_AddOns.IsAddOnLoaded, name) then return true end
        if C_AddOns.DoesAddOnExist and F.call(C_AddOns.DoesAddOnExist, name) == false then return false end
        if C_AddOns.GetAddOnEnableState then
            local state = F.number(F.call(C_AddOns.GetAddOnEnableState, name, player))
            if state ~= nil then return state > 0 end
        end
    end
    if IsAddOnLoaded and F.call(IsAddOnLoaded, name) then return true end
    if GetAddOnEnableState then
        local state = F.number(F.call(GetAddOnEnableState, player, name))
        if state ~= nil then return state > 0 end
    end
    local info = C_AddOns and C_AddOns.GetAddOnInfo or GetAddOnInfo
    if info then
        local ok, _, _, _, loadable, reason = pcall(info, name)
        if ok then
            if F.plain(loadable) == true then return true end
            reason = F.text(reason)
            if reason == "DISABLED" or reason == "MISSING" then return false end
        end
    end
    -- An unknown state is not an explicit disable. A direct command
    -- can still ask the client to load it when no state API is available.
    return nil
end
function F.moduleEnabled(key)
    if not subAddons[key] then return true end
    return (F.db and F.db[key] ~= false) and F.moduleInstalled(key) or false
end
-- A partial install can register its entry points even if a data or
-- pane file is missing. Never switch the current view into a broken page.
local function moduleReady(name)
    local impl = F[subImpl[name]]
    if not impl then return false end
    if name == "ForeverLens_Journal" then
        return impl.openGuide and impl.openLoot and impl.browse and impl.openJournal
            and F.guideZones and F.guidePane and F.lootPane and F.items and F.loot
    end
    local classes = F.bis and F.bis.classes
    if not (impl.mode and impl.showBest and impl.bestMode and classes and classes[1]) then return false end
    for _, class in ipairs(classes) do
        if not class.plans or not class.talents then return false end
    end
    return true
end
function F.loadModule(key)
    local name = subAddons[key]
    if not name then return true end
    if moduleReady(name) then return true end
    local installed = F.moduleInstalled(key)
    local load = C_AddOns and C_AddOns.LoadAddOn or LoadAddOn
    local loaded, reason
    if installed ~= false and type(load) == "function" then
        local ok, r1, r2 = pcall(load, name)
        if ok then loaded, reason = F.plain(r1), F.text(r2) end
    end
    if loaded and moduleReady(name) then return true end
    if installed == false or reason == "DISABLED" or reason == "MISSING" then
        F.say(string.format(
            T("未启用子插件 %s。请在角色选择界面或插件列表中勾选启用后重载界面。",
              "Sub-addon %s is not enabled. Enable it in the AddOns list and reload the UI."),
            name))
    else
        F.say(string.format(T("无法加载子插件 %s。", "Could not load sub-addon %s."), name))
    end
    return false
end
function F.browse(view, boss, zone)
    if not F.db[view] then F.open("settings"); return end
    if not F.loadModule(view) then return end
    return F.journalImpl.browse(view, boss, zone)
end
function F.openJournal(view, boss, zone)
    if not F.db[view] then F.open("settings"); return end
    if not F.loadModule(view) then return end
    return F.journalImpl.openJournal(view, boss, zone)
end
function F.openGuide(query, directory)
    if not F.db.guide then F.open("settings"); return end
    if not F.loadModule("guide") then return end
    return F.journalImpl.openGuide(query, directory)
end
function F.openLoot(query)
    if not F.db.loot then F.open("settings"); return end
    if not F.loadModule("loot") then return end
    return F.journalImpl.openLoot(query)
end
function F.bestMode(mode)
    if not mode then return F.bisImpl and F.bisImpl.mode() or "best" end
    if not F.db[mode] then F.open("settings"); return end
    if not F.loadModule(mode) then return end
    return F.bisImpl.bestMode(mode)
end
function F.showBest(mode)
    local key = mode == "talents" and "talents" or "best"
    if not F.db[key] then F.open("settings"); return end
    if not F.loadModule(key) then return end
    return F.bisImpl.showBest(mode)
end
-- Both rune effects use Demonic Rune's spell texture. Keep the inventory
-- icons distinct in meter rows and when the item cache is unavailable.
local runeIcons = {[27869]=136192, [16666]=134417} -- items 20520, 12662
function F.spell(id, given, melee)
    if melee or id == 6603 then return T("近战攻击", "Melee"), 132223 end
    local name, icon = given, runeIcons[id]
    if id and id > 0 and C_Spell then
        name = name or F.text(F.call(C_Spell.GetSpellName, id))
        icon = icon or F.number(F.call(C_Spell.GetSpellTexture, id))
    end
    return name or (id and ("#" .. id)) or T("未知技能", "Unknown ability"), icon or 134400
end
-- The global of the same name is a fallback the client may leave out.
function F.underway()
    return F.call(C_InstanceEncounter and C_InstanceEncounter.IsEncounterInProgress or IsEncounterInProgress)
end
function F.locked()
    if F.inCombat or F.encounter then return true end
    if F.call(InCombatLockdown) or F.call(UnitAffectingCombat, "player") or F.underway() then return true end
    local t = Enum and Enum.AddOnRestrictionType
    local fn = C_RestrictedActions and C_RestrictedActions.IsAddOnRestrictionActive
    if t and fn then
        if t.Combat and F.call(fn, t.Combat) then return true end
        if t.Encounter and F.call(fn, t.Encounter) then return true end
    end
    return false
end

function F.setup(db)
    local d = type(db) == "table" and db or {}
    for key, default in pairs({auto=true, autoRaid=true, autoParty=true, notify=true, button=true,
        guide=true, loot=true, best=true, talents=true, hideNames=false, light=false, iconsOnly=false}) do
        if type(d[key]) ~= "boolean" then d[key] = default end
    end
    -- 0.13 replaced "open the review after a wipe" with the glance card after every boss.
    d.popup = nil
    if d.glance ~= "wipe" and d.glance ~= "off" then d.glance = "boss" end
    for _,key in ipairs({"scale","x","y","glanceX","glanceY"}) do
        if type(d[key]) ~= "number" or d[key]~=d[key] or math.abs(d[key])>20000 then d[key]=nil end
    end
    d.scale = math.min(1.35, math.max(.7, d.scale or 1))
    -- Which boss fights were kills or wipes. See Sessions.lua.
    local fights = {}
    for _, f in ipairs(type(d.fights) == "table" and d.fights or {}) do
        if type(f) == "table" and type(f.id) == "number" and type(f.name) == "string"
            and (f.result == "kill" or f.result == "wipe") and type(f.encounter) == "number" then
            fights[#fights+1] = {id=f.id, name=f.name, result=f.result, encounter=f.encounter, length=F.number(f.length),
                size=F.number(f.size), at=type(f.at) == "string" and f.at or nil, when=F.number(f.when)}
        end
    end
    d.fights = fights
    F.db = d
    return d
end

-- LoggingCombat shares a quota with /combatlog and other addons. C_ChatInfo
-- answers without one, and knows whether the running file has positions.
-- Routine redraws and tooltips only read this cache.
local lastCheck, generation, waiting, tries = -100, 0, false, 0
local cached, rich, format, pending, requested, location, left, logScope
function F.logging() return cached end
-- /combatlog and other addons use the same switch. Whoever uses it after us owns the log.
local switching, external, queued = false, false, false
-- Coalesce manual switches and recheck after the client has applied them.
-- Never call the logging API from its own secure hook or while locked.
local function queueRead()
    if queued or not F.db then return end
    queued = true
    C_Timer.After(math.max(.05, 1.51-(GetTime()-lastCheck)),function()
        queued = false
        if not external or F.locked() then return end
        F.syncLog(false,false,true)
        if F.draw then F.draw() end
    end)
end
if type(hooksecurefunc) == "function" and type(LoggingCombat) == "function" then
    hooksecurefunc("LoggingCombat", function(...)
        if not switching and select("#", ...) > 0 then
            F.ownLog, external = nil, true
            queueRead()
        end
    end)
end
local function probe(...)
    lastCheck, rich = GetTime(), nil
    local result, advanced
    if C_ChatInfo and C_ChatInfo.IsLoggingCombat and select("#", ...) == 0 then
        local ok, on, full = pcall(C_ChatInfo.IsLoggingCombat)
        if ok then result, advanced = plain(on), plain(full) end
    end
    -- A nil argument *disables* logging. Preserve zero arguments for a query.
    if type(result) ~= "boolean" then
        switching = true
        result = F.call(LoggingCombat, ...)
        switching = false
    end
    if type(result) == "boolean" then cached = result else cached = nil end
    external = false
    if cached and type(advanced) == "boolean" then rich = advanced end
    return cached
end
local function retry()
    if waiting then return end
    if tries >= 3 or not LoggingCombat then
        if not F.warned then
            F.warned = true
            F.say(T("未能确认日志状态，请稍后输入 /fl status 检查。","Unable to confirm logging status. Try /fl status in a moment."))
        end
        return
    end
    waiting, tries = true, tries + 1
    local token = generation
    C_Timer.After(11,function()
        if generation ~= token then return end
        waiting, pending = false, true
        F.syncLog(false,true)
        if F.draw then F.draw() end
    end)
end
-- The client's own setting, the same as in its System options.
function F.advancedOn()
    local value = F.call(C_CVar and C_CVar.GetCVar or GetCVar, "advancedCombatLogging")
    return value == "1" or value == true or value == 1
end
-- Whether the log has positions: the running file knows, before that the setting does.
-- A client that cannot tell us leaves the format our own log was started with.
function F.advanced()
    if cached and rich ~= nil then return rich end
    if cached and F.ownLog and format ~= nil then return format end
    return F.advancedOn()
end
-- Only ever called by a click. The setting is never changed on its own.
function F.setAdvanced(on)
    if F.locked() then return end
    F.call(C_CVar and C_CVar.SetCVar or SetCVar, "advancedCombatLogging", on and "1" or "0")
    if F.advancedOn() ~= on then
        F.say(T("这项设置没能改动，请到「选项 > 系统 > 网络」中切换高级战斗日志。","The setting did not change. Switch Advanced Combat Logging in Options > System > Network."))
    elseif cached and F.ownLog and probe() and F.advanced() ~= on then
        -- A file keeps the format it was started with. Begin a new one, if it is ours.
        if probe(false) == false then F.syncLog(true) end
    end
    if F.draw then F.draw() end
end
local function versus(kind) return kind == "pvp" or kind == "arena" end
function F.autoFor(kind)
    return F.db.auto and ((kind == "party" and F.db.autoParty) or (kind == "raid" and F.db.autoRaid))
end
function F.hasAuto()
    return F.db.auto and (F.db.autoRaid or F.db.autoParty)
end
function F.logScope()
    if not F.hasAuto() then return T("副本自动记录已关闭","Auto logging off") end
    if not F.db.autoParty then return T("仅团本","Raids only") end
    if not F.db.autoRaid then return T("仅五人本","Dungeons only") end
    return T("副本自动记录已开启","Auto logging on")
end
function F.zone()
    local ok, _, kind, _, _, _, _, _, map = pcall(GetInstanceInfo)
    kind, map = ok and F.text(kind), ok and F.number(map)
    -- During a port the APIs sometimes disagree in either direction.
    -- A battleground/arena indication from either one always wins.
    if versus(kind) then return false, kind, map end
    -- The two APIs can settle on different frames during login/portals.
    -- Never mistake missing info for an exit, or a PvP map for a dungeon.
    if IsInInstance then
        local read, inside, area = pcall(IsInInstance)
        if read then
            inside, area = F.plain(inside), F.text(area)
            if versus(area) then return false, area end
            if inside and (area=="party" or area=="raid") then
                return true, area, area==kind and map or nil
            end
            if inside and area=="scenario" then
                return false, area, area==kind and map or nil
            end
            if inside==false and not kind and area=="none" then return false, area end
            if inside==false and (kind=="raid" or kind=="party") then return end
        end
    end
    if not kind then return end
    return (kind == "raid" or kind == "party"), kind, map
end
-- A corpse run, a summon or a trip to the bank leaves the instance and comes
-- back. Stopping at once would cut the evening into many files, so our log
-- runs on for five minutes and only then stops. A battleground is no corpse
-- run: strangers fight there, and our log stops at the door.
local patience, armed = 300, nil
local function away(kind)
    if not F.hasAuto() or not left or versus(kind) then return false end
    -- Turning off the last instance's switch cancels its corpse-run grace
    -- period, even when the other PvE instance type is still enabled.
    if logScope and not F.autoFor(logScope) then return false end
    local rest = patience-(GetTime()-left)
    if rest <= 0 then return false end
    if armed ~= left then
        armed = left
        local since = left
        C_Timer.After(rest+.1, function()
            if left ~= since then return end
            F.syncLog(false)
            if F.draw then F.draw() end
        end)
    end
    return true
end
-- The client may go on recording for the next character. Never leave our log behind.
-- A reload in combat cannot switch it: the reloaded addon takes the log over instead.
-- Whoever logs out is not in combat, though the others may still be fighting a boss.
-- After a reload in that fight nobody has asked yet whether the log runs.
function F.endLog()
    if (left or F.leaving) and F.ownLog and cached ~= false and (F.leaving or not F.locked()) and probe(false) == false then F.ownLog = nil end
end
-- Only stop a recording we started. A player's manual stop is respected
-- until re-entry. Two consecutive zone notifications share a single probe.
function F.syncLog(force, background, statusOnly)
    if not F.db then return end
    local inside, kind, map = F.zone()
    if inside==nil then
        if statusOnly then return end
        -- A transient loading screen is not a confirmed instance exit.
        pending=true
        if not F.locked() then retry() end
        return
    end
    local enabled = inside and F.autoFor(kind)
    local key = inside and (kind .. "/" .. (map or 0)) or versus(kind) and kind or "outside"
    if inside and not statusOnly then left = nil end
    if inside and location and location:match("^"..kind.."/") then
        if not map then key=location
        elseif location==kind.."/0" and not statusOnly then
            -- Resolving an initially unknown map is not a second entrance.
            location=key
        end
    end
    local moved = location ~= key
    -- A read-only /fl status can arrive before the zone event. Do not
    -- consume the pending start/stop, or cancel its rate-limit retry.
    if statusOnly then
        if F.locked() or (waiting and not external) or GetTime()-lastCheck<1.5 then return end
        if moved or pending or waiting then
            local on = probe()
            if on == false then
                if not moved and (F.ownLog or F.wasLogging) and enabled then F.suppressed = true end
                F.ownLog, F.wasLogging = nil, false
            elseif on ~= nil then
                F.wasLogging = on
            end
            return
        end
    end
    if moved or force then
        if moved and not inside then left = GetTime() end
        location, generation, waiting, tries = key, generation+1, false, 0
        F.suppressed, F.warned, requested = nil, nil, (moved and enabled) or nil
        pending = true
    end
    if force then requested = true end
    if F.locked() then
        if not statusOnly then pending = true end
        return
    end
    if waiting and background then return end
    if background and not pending and (not enabled or GetTime() - lastCheck < 20) then return end
    pending = nil
    local logging = probe()
    if logging == nil then
        if not statusOnly then retry() end
        return
    end
    if not logging then
        if not moved and (F.ownLog or F.wasLogging) and not requested and enabled then
            if not F.suppressed and F.db.notify then
                F.say(T("副本内的日志已停止。输入 /fl log on 恢复。","Logging stopped in this instance. Use /fl log on to resume."))
            end
            F.suppressed = true
        end
        F.ownLog = nil
    end
    F.wasLogging = logging
    if not statusOnly then
        if not enabled then
            if F.ownLog and logging and not away(kind) then
                local stopped = probe(false)
                if stopped ~= false then retry(); return end
                F.ownLog, F.wasLogging = nil, nil
            end
        elseif not logging and (requested or not F.suppressed) then
            local started = probe(true)
            if not started then retry(); return end
            F.ownLog, F.wasLogging, format = true, true, F.advancedOn()
            if F.db.notify then
                F.say(F.advanced() and T("战斗日志已开启", "Combat log started")
                    or T("战斗日志已开启，但不含站位。输入 /fl settings 打开高级战斗日志。", "Combat log started without positions. Use /fl settings to turn on Advanced Combat Logging."))
            end
        end
    end
    if enabled and F.ownLog then logScope = kind end
    if not statusOnly then generation, waiting, requested, tries = generation+1, false, nil, 0 end
end

-- Recheck the instance independently of meter events. Coalesce loading
-- notifications and keep one low-frequency check while in a PvE instance.
-- A deliberate /combatlog stop remains in effect until a real re-entry.
local checking, settling = false, false
local function verify()
    F.syncLog(false,true)
    if external and not F.locked() then queueRead() end
    if F.draw then F.draw() end
    if checking or not F.db or not F.autoFor(select(2, F.zone())) then return end
    checking = true
    C_Timer.After(45,function()
        checking = false
        verify()
    end)
end
function F.checkInstance()
    verify()
    if settling then return end
    settling = true
    C_Timer.After(2,function()
        settling = false
        verify()
    end)
end
function F.logLabel()
    local logging = F.logging()
    if logging == nil then return T("状态未知", "Status unknown") end
    if logging then
        if F.advanced() then return T("记录中","Recording") end
        return T("记录中 · 无站位", "Recording, no positions")
    end
    local inside, kind = F.zone()
    if versus(kind) then return T("PvP 不自动记录", "PvP logging off") end
    if inside and F.hasAuto() and not F.autoFor(kind) then
        return kind=="party" and T("当前五人本未记录","Dungeon not recording") or T("当前团本未记录","Raid not recording")
    end
    if inside and F.autoFor(kind) and F.suppressed then return T("已暂停记录", "Log paused") end
    if F.hasAuto() and inside==false then return T("等待进本", "Waiting for instance") end
    return T("未在记录", "Not recording")
end
