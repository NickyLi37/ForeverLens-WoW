-- WoW Forever (Camelot) only. Every other module checks this guard.
local addon, F = ...
if WOW_PROJECT_ID ~= (WOW_PROJECT_CAMELOT or 18) then return end
F.active = true
_G.ForeverLensCore = F
F.addon = addon
F.version = "1.7.0"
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
function F.gold(text) return "|cfff4c47a" .. text .. "|r" end
-- What opens the window. Another addon can take /fl away, but not /flens. See F.checkSlash.
F.slash = "/fl"
function F.typed(text) return (text:gsub("/fl%f[%W]", F.slash)) end
function F.say(text)
    print(F.gold(F.title) .. "  " .. F.typed(text))
end
function F.time(seconds)
    if not seconds then return "—" end
    return string.format("%02d:%02d", math.floor(seconds / 60), math.floor(seconds % 60))
end
function F.fmt(n)
    if not n then return "—" end
    -- 999,950 would be written as 1000.0k.
    if n >= 999950 then return string.format("%.2fM", n / 1000000) end
    if n >= 10000 then return string.format("%.1fk", n / 1000) end
    -- One decimal below 100. Above it a decimal only makes the column ragged.
    if n > 0 and n < 99.95 and n ~= math.floor(n) then return string.format("%.1f", n) end
    return F.whole(n)
end
-- Casts and deaths are counted, never abbreviated and never fractional.
function F.whole(n)
    local text, count = tostring(math.floor(n + 0.5)), nil
    repeat text, count = text:gsub("^(%d+)(%d%d%d)", "%1,%2") until count == 0
    return text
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
local subTitle = {
    ForeverLens_Journal = T("首领攻略与掉落图鉴", "Guides & Loot"),
    ForeverLens_BiS = T("BiS 配装与推荐天赋", "BiS Gear & Talents"),
}
F.subAddons = subAddons
-- The last file of each writes in here which version it was made for.
F.built = {}
-- A partial install can register its entry points even if a data or
-- pane file is missing. Never switch the current view into a broken page.
local function complete(name)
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
-- What its files left behind, or nil while none of them ran.
local function loadedState(name)
    local built = F.built[name]
    if built and built ~= F.version then return "outdated" end
    if built and complete(name) then return "ready" end
    if built or F[subImpl[name]] or F.call(C_AddOns and C_AddOns.IsAddOnLoaded or IsAddOnLoaded, name) then
        return "incomplete"
    end
end
-- What the client's AddOns list says about it, or nil when no call answers.
local function listedState(name)
    local api = C_AddOns or {}
    if F.call(api.DoesAddOnExist, name) == false then return "missing" end
    local ok, _, _, _, loadable, reason = pcall(api.GetAddOnInfo or GetAddOnInfo, name)
    reason = ok and F.text(reason)
    if reason == "MISSING" then return "missing" elseif reason == "DISABLED" then return "disabled" end
    if ok and plain(loadable) == true or reason == "DEMAND_LOADED" then return "ready" end
    local player = F.text(F.call(UnitName, "player"))
    local enabled = F.number(F.call(api.GetAddOnEnableState, name, player))
        or F.number(F.call(GetAddOnEnableState, player, name))
    if enabled then return enabled > 0 and "ready" or "disabled" end
end
-- "ready", "missing" (no folder), "disabled" (not ticked), "outdated" (another version),
-- "incomplete" (files are missing) or nil when the client does not tell.
function F.moduleState(key)
    local name = subAddons[key]
    if not name then return "ready" end
    return loadedState(name) or listedState(name)
end
-- An unknown state is not an explicit disable. A click can still ask the client to load it.
function F.moduleInstalled(key)
    local state = F.moduleState(key)
    if state then return state ~= "missing" and state ~= "disabled" end
end
function F.moduleEnabled(key)
    return F.db ~= nil and F.db[key] ~= false and F.moduleInstalled(key) ~= false
end
-- The name of a sub-addon in the client's AddOns list, where the player has to find it.
function F.moduleTitle(key)
    local name = subAddons[key]
    local title = F.call(C_AddOns and C_AddOns.GetAddOnMetadata or GetAddOnMetadata, name, "Title")
    title = type(title) == "string" and F.text((title:gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|r", "")))
    return title or subTitle[name]
end
-- A folder is only named where it has to be found on the disk.
local function refusal(key, state, reason)
    local title, folder = F.moduleTitle(key), subAddons[key]
    if state == "missing" then
        return string.format(T("没有安装「%s」（%s）。请把压缩包里的三个文件夹都放进 AddOns，再重启游戏。",
            "%s (%s) is not installed. Put all three folders of the download into AddOns, then restart the game."), title, folder)
    elseif state == "incomplete" then
        return string.format(T("「%s」（%s）缺少文件。请重新安装三个文件夹，再重启游戏。",
            "%s (%s) has missing files. Install all three folders again, then restart the game."), title, folder)
    elseif state == "outdated" then
        return string.format(T("「%s」是 %s 版，主插件是 %s 版。请把三个文件夹一起更新，再重启游戏。",
            "%s is version %s, the main addon is version %s. Update all three folders together, then restart the game."),
            title, F.built[folder], F.version)
    elseif state == "disabled" then
        return string.format(T("「%s」未启用。请在插件列表中勾选，再重载界面。",
            "%s is not enabled. Tick it in the AddOns list, then reload the UI."), title)
    elseif F.locked() then
        return string.format(T("战斗中不能加载「%s」，脱战后再打开。", "%s cannot load in combat. Open it after the fight."), title)
    end
    -- The client has a sentence of its own for most reasons.
    local why = reason and F.text(_G["ADDON_" .. reason])
    return string.format(T("无法加载「%s」。", "Could not load %s."), title) .. (why and " " .. why or "")
end
function F.moduleNote(key) return refusal(key, F.moduleState(key)) end
local wanted, loading = {}, false
function F.loadModule(key, quietly)
    local name = subAddons[key]
    if not name then return true end
    local state, reason = loadedState(name), nil
    if not state then
        state = listedState(name)
        if state ~= "missing" and state ~= "disabled" then
            -- Some clients return nothing here. What the files left behind tells more than the answer.
            local ok, _, why = pcall(C_AddOns and C_AddOns.LoadAddOn or LoadAddOn, name)
            reason = ok and F.text(why)
            state = loadedState(name) or (reason == "MISSING" or reason == "DISABLED") and reason:lower() or nil
        end
    end
    if state == "ready" then return true end
    if not state and F.locked() then wanted[name] = key end
    if not quietly then F.say(refusal(key, state, reason)) end
    return false
end
-- A fight can refuse a load, and parsing a book of guides takes a moment. What is likely to be
-- opened is loaded before the fight, one folder at a time. Without keys the rest is loaded.
function F.preload(...)
    for _, key in ipairs({...}) do
        if F.moduleEnabled(key) and not loadedState(subAddons[key]) then wanted[subAddons[key]] = key end
    end
    if loading or not next(wanted) then return end
    loading = true
    C_Timer.After(1, function()
        loading = false
        local name, key = next(wanted)
        if not name or F.locked() then return end
        wanted[name] = nil
        F.loadModule(key, true)
        F.preload()
    end)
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
function F.openGuide(query)
    if not F.db.guide then F.open("settings"); return end
    if not F.loadModule("guide") then return end
    return F.journalImpl.openGuide(query)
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
-- /fl lab answers what only the live client can. Every module adds its own questions while it loads:
-- F.lab.add(210, F.lab.L("聊天限制","Chat restriction"), function() return text, tone end)
-- Rows stand in the order of their numbers, with a line between the hundreds. The page is made
-- for a screenshot that leaves the computer, so no row may name a player. See Lab.lua.
F.lab = {rows={}}
function F.lab.L(zh, en) return F.locale == "zhCN" and zh or en end
function F.lab.add(order, label, fn)
    local rows = F.lab.rows
    local at = #rows+1
    while at > 1 and rows[at-1].order > order do at = at-1 end
    table.insert(rows, at, {order=order, label=label, fn=fn})
end
-- The global of the same name is a fallback the client may leave out.
function F.underway()
    return F.call(C_InstanceEncounter and C_InstanceEncounter.IsEncounterInProgress or IsEncounterInProgress)
end
-- Whether one of the client's restrictions on addons is on: "Combat", "Encounter", "Chat".
function F.restricted(kind)
    local t = Enum and Enum.AddOnRestrictionType
    local fn = C_RestrictedActions and C_RestrictedActions.IsAddOnRestrictionActive
    return t and fn and t[kind] and F.call(fn, t[kind]) == true or false
end
local function units()
    local total, raid = math.max(1, F.number(F.call(GetNumGroupMembers)) or 1), F.call(IsInRaid) == true
    local list = {}
    for i = 1, total do list[i] = raid and "raid" .. i or i == 1 and "player" or "party" .. i-1 end
    return list
end
-- Whether anybody in the group is seen fighting, how many are seen alive, and how many there are.
-- Somebody out of sight counts for neither.
function F.group()
    local list, fighting, alive = units(), false, 0
    for _, unit in ipairs(list) do
        fighting = fighting or F.call(UnitAffectingCombat, unit) == true
        if F.call(UnitIsVisible, unit) ~= false and F.call(UnitIsDeadOrGhost, unit) == false then alive = alive+1 end
    end
    return fighting, alive, #list
end
-- Who of the group is alive, and whether one of these is seen dead later on. For the client a hunter
-- who feigns death is dead as well, and that is what he does after a shot by mistake.
function F.living()
    local list = {}
    for _, unit in ipairs(units()) do
        if F.call(UnitIsDeadOrGhost, unit) == false then list[#list+1] = unit end
    end
    return list
end
function F.fallen(list)
    for _, unit in ipairs(list) do
        if F.call(UnitIsVisible, unit) ~= false and F.call(UnitIsDeadOrGhost, unit) == true
            and F.call(UnitIsFeignDeath, unit) ~= true then return true end
    end
    return false
end
-- A boss that never reports its end leaves the client's encounter restriction on until the instance
-- is left. The meter only hides its numbers in combat, so once the whole group is out of it F.calm
-- opens the pages again, see Controller.lua. "strict" asks for the restriction all the same: the log
-- is not switched while it is on.
function F.locked(strict)
    if F.inCombat or F.encounter then return true end
    if F.call(InCombatLockdown) or F.call(UnitAffectingCombat, "player") or F.restricted("Combat") then return true end
    if F.calm and not strict then return false end
    return F.underway() == true or F.restricted("Encounter")
end

local switches = {auto=true, autoRaid=true, autoParty=true, notify=true, button=true,
    guide=true, loot=true, best=true, talents=true, hideNames=false, light=false, iconsOnly=false,
    gameMeter=true, foldAway=true}
-- What has to happen at once when the player flips one of them on the settings page. The module
-- that does it puts its function in here: F.applied.gameMeter = function(on) ... end
F.applied = {}
local arrivals = {raid=true, private=true, off=true}
-- F.account holds what the characters of an account share: "seen", whether the introduction was
-- shown, the choices a new character begins with, "log" while a log of ours runs on without this
-- addon, and what was said once: "slash" that /fl is taken, "meter" that the client's damage meter
-- was turned on, "spoken" that the addon speaks in raid chat. No fight and no name goes in there.
function F.setup(db, account)
    local a, known = {}, type(account) == "table" and account or {}
    -- Whoever used it before 1.5.1, which began to keep the pulls, knows the addon.
    a.seen = known.seen == true or type(db) == "table" and db.pulls == nil or nil
    a.settings = type(known.settings) == "table" and known.settings or nil
    a.log = type(known.log) == "table" and known.log or nil
    a.slash = known.slash == true or nil
    a.meter = known.meter == true or nil
    a.spoken = known.spoken == true or nil
    F.account = a
    local d = type(db) == "table" and db or {}
    if type(db) ~= "table" and a.settings then
        d.glance, d.scale, d.arrival = a.settings.glance, a.settings.scale, a.settings.arrival
    end
    -- A switch that this character never had is set as on the one that logged out last: all of them on
    -- a new character, and on an older one those that came with an update.
    for key, default in pairs(switches) do
        if type(d[key]) ~= "boolean" and a.settings then d[key] = a.settings[key] end
        if type(d[key]) ~= "boolean" then d[key] = default end
    end
    -- Until 1.7.0 "private" was saved for everybody who had not chosen anything. It moves once to
    -- what a new character gets: the last choice made on this account, or else raid chat. The mark
    -- keeps a "private" that was chosen after that. "off" was always a choice.
    if not arrivals[d.arrival] or d.arrival == "private" and d.arrivalMoved ~= true and type(db) == "table" then
        d.arrival = a.settings and arrivals[a.settings.arrival] and a.settings.arrival or "raid"
    end
    d.arrivalMoved = true
    -- The raids this group has entered, by map, each with the time somebody was last inside. See Arrival.lua.
    if type(d.entered) ~= "table" then d.entered = nil end
    -- 0.13 replaced "open the review after a wipe" with the glance card after every boss.
    d.popup = nil
    if d.glance ~= "wipe" and d.glance ~= "off" then d.glance = "boss" end
    for _,key in ipairs({"scale","x","y","glanceX","glanceY"}) do
        if type(d[key]) ~= "number" or d[key]~=d[key] or math.abs(d[key])>20000 then d[key]=nil end
    end
    d.scale = math.min(1.35, math.max(.7, d.scale or 1))
    -- The role last chosen in the guide: 1 tank, 2 damage, 3 healer. It belongs to this character only.
    if d.role ~= 1 and d.role ~= 2 and d.role ~= 3 then d.role = nil end
    -- Which boss fights were kills or wipes. See Sessions.lua.
    local fights = {}
    for _, f in ipairs(type(d.fights) == "table" and d.fights or {}) do
        if type(f) == "table" and type(f.id) == "number" and type(f.name) == "string"
            and F.pulls.ended(f.result) and type(f.encounter) == "number" then
            fights[#fights+1] = {id=f.id, name=f.name, result=f.result, encounter=f.encounter, length=F.number(f.length),
                inferred=f.result == "kill" and f.inferred == true or nil,
                size=F.number(f.size), at=type(f.at) == "string" and f.at or nil, when=F.number(f.when), pull=F.number(f.pull),
                map=F.number(f.map), kind=(f.kind == "party" or f.kind == "raid") and f.kind or nil}
        end
    end
    d.fights = fights
    d.pulls = F.pulls.load(d.pulls)
    F.db = d
    return d
end
-- Which of two addons gets a command they share is up to the client, so ours counts as taken.
-- Commands move to the hash once one was typed. Others may register theirs as late as at login.
function F.checkSlash(tell)
    local hash = type(hash_SlashCmdList) == "table" and hash_SlashCmdList["/FL"]
    local taken = hash and hash ~= SlashCmdList.FOREVERLENS
    for key in pairs(SlashCmdList) do
        local i = 1
        while not taken and key ~= "FOREVERLENS" and _G["SLASH_" .. key .. i] do
            taken = tostring(_G["SLASH_" .. key .. i]):lower() == "/fl"
            i = i+1
        end
    end
    F.slash = "/fl"
    if taken and tell and F.db.notify and not F.account.slash then
        F.account.slash = true
        F.say(T("另一个插件也在用 /fl。本插件请用 /flens 打开。","Another addon uses /fl as well. Open this one with /flens."))
    end
    if taken then F.slash = "/flens" end
end
-- The choices of the character that logs out last are the ones the next new character gets.
function F.remember()
    if not F.db then return end
    local kept = {glance=F.db.glance, scale=F.db.scale, arrival=F.db.arrival}
    for key in pairs(switches) do kept[key] = F.db[key] end
    F.account.settings = kept
end

-- LoggingCombat shares a quota with /combatlog and other addons. C_ChatInfo
-- answers without one, and knows whether the running file has positions.
-- Routine redraws and tooltips only read this cache.
local lastCheck, generation, waiting, tries = -100, 0, false, 0
local cached, rich, format, pending, requested, location, left, logScope
function F.logging() return cached end
-- /combatlog and other addons use the same switch. Whoever uses it after us owns the log.
local switching, external, queued, others = false, false, false, false
-- Coalesce manual switches and recheck after the client has applied them.
-- Never call the logging API from its own secure hook or while locked.
local function queueRead()
    if queued or not F.db then return end
    queued = true
    C_Timer.After(math.max(.05, 1.51-(GetTime()-lastCheck)),function()
        queued = false
        if not external or F.locked(true) then return end
        F.syncLog(false,false,true)
        if F.draw then F.draw() end
    end)
end
if type(hooksecurefunc) == "function" and type(LoggingCombat) == "function" then
    hooksecurefunc("LoggingCombat", function(...)
        if not switching and select("#", ...) > 0 then
            F.ownLog, external, others = nil, true, true
            queueRead()
        end
    end)
end
-- The client tells of every switch, also of one that did not come past this hook.
function F.logSwitched()
    if switching or not F.db then return end
    external = true
    if not F.locked(true) then queueRead() end
end
local function running()
    if not (C_ChatInfo and C_ChatInfo.IsLoggingCombat) then return end
    local ok, on, full = pcall(C_ChatInfo.IsLoggingCombat)
    if ok then return plain(on), plain(full) end
end
local function probe(...)
    lastCheck, rich = GetTime(), nil
    local result, advanced
    if select("#", ...) == 0 then result, advanced = running() end
    -- A nil argument *disables* logging. Preserve zero arguments for a query.
    if type(result) ~= "boolean" then
        switching = true
        result = F.call(LoggingCombat, ...)
        switching = false
        -- A refused switch gets no answer. Whether the log runs can still be read.
        if type(result) ~= "boolean" then result, advanced = running() end
    end
    if type(result) == "boolean" then cached = result else cached = nil end
    external = false
    if cached and type(advanced) == "boolean" then rich = advanced end
    return cached
end
-- Asks again soon and then once in a while, until the client has done it. Our log would run on
-- for the whole evening if we gave up on a stop, and a raid would go unrecorded without its start.
local function retry(wish)
    if waiting then return end
    if (tries == 3 or not LoggingCombat) and not F.warned and (cached == nil or wish ~= nil) then
        F.warned = true
        F.say(cached == nil and T("未能确认日志状态，请稍后输入 /fl status 检查。","Unable to confirm logging status. Try /fl status in a moment.")
            or wish and T("战斗日志没能开启，正在重试。","The combat log did not start. Trying again.")
            or T("战斗日志没能停止，正在重试。","The combat log did not stop. Trying again."))
    end
    if not LoggingCombat then return end
    waiting, tries = true, tries + 1
    local token = generation
    C_Timer.After(tries <= 3 and 11 or 45,function()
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
-- Without a countdown this is a reload or a lost connection, in the instance or on the way back to
-- it, and the log goes on. Only a rest area lets a player log out at once.
-- Whoever logs out is not in combat, though the others may still be fighting a boss.
-- After a reload in that fight nobody has asked yet whether the log runs.
function F.endLog()
    local stays = not F.leaving and (not left or F.call(IsResting) == false)
    if F.ownLog and cached ~= false and not stays and (F.leaving or not F.locked(true)) and probe(false) == false then
        F.ownLog = nil
    end
    F.account.log = F.ownLog and cached ~= false
        and {at=F.number(F.call(time)), away=left and GetTime()-left or nil, scope=logScope} or nil
end
-- Whoever is next on this account answers for a log of ours that still runs. After a login that
-- only counts for an hour: the client keeps the log for as long as it is open.
function F.adoptLog(fresh, reloading)
    local old = F.account.log
    F.account.log = nil
    if not old or F.ownLog or others or cached == false then return end
    local now, at = F.number(F.call(time)), F.number(old.at)
    local gone = now and at and now >= at and now-at or nil
    if not reloading and not (fresh and gone and gone < 3600) then return end
    F.ownLog, logScope = true, F.text(old.scope)
    -- The five minutes outside go on where they were.
    if F.number(old.away) then left = GetTime()-old.away-(gone or 0) end
    F.syncLog(false)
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
        if not F.locked(true) then retry() end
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
        if F.locked(true) or (waiting and not external) or GetTime()-lastCheck<1.5 then return end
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
        if moved and not inside then left = left or GetTime() end
        location, generation, waiting, tries = key, generation+1, false, 0
        F.suppressed, F.warned, requested = nil, nil, (moved and enabled) or nil
        pending = true
    end
    if force then requested = true end
    if F.locked(true) then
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
                if stopped ~= false then retry(false); return end
                F.ownLog, F.wasLogging = nil, nil
            end
        elseif not logging and (requested or not F.suppressed) then
            local started = probe(true)
            if not started then retry(true); return end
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
    if external and not F.locked(true) then queueRead() end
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
        if not F.advanced() then return T("记录中 · 无站位", "Recording, no positions") end
        if not F.ownLog then return T("记录中 · 手动", "Recording, manual") end
        return T("记录中","Recording")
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
