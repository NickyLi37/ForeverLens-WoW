-- Read only Blizzard's post-combat session API. No combat log event hooks.
local _, F = ...
if not F.active then return end
local read, num, str, call, T = F.read, F.number, F.text, F.call, F.T
-- Lua's length operator can stop before a hole (e.g. 1,2,3,nil,5,6).
-- Inspect only the keys of this bounded list. Read each item via F.read.
local function extent(t,cap)
    local highest,visited=0,0
    for key in next,t do
        visited=visited+1
        if visited>cap then return cap+1 end
        local i=num(key)
        if i and i>highest and i%1==0 then
            if i>cap then return cap+1 end
            highest=i
        end
    end
    return highest
end
local function list(t, cap, metric)
    -- An unreadable source between two visible members is not an end marker.
    -- Keep the remaining rows, but never advertise a complete team total.
    local n=type(t)=="table" and num(call(extent,t,cap)) or nil
    if metric and (not n or n>cap) then metric.partial=true end
    local i, limit = 0, math.min(n or 0,cap)
    return function()
        while i<limit do
            i = i + 1
            local v = read(t, i)
            if type(v) == "table" then return i, v end
            if metric then metric.partial=true end
        end
    end
end
local function meterType(key)
    local types = Enum and Enum.DamageMeterType
    if types then return num(types[key]) end
    return F.metric[key].index
end
-- The client writes "(!) " before the name of a boss fight. That is its own
-- mark, not part of the name.
local function title(raw)
    local name = str(raw)
    if not name then return end
    local bare, marked = name:gsub("^%s*%(!%)%s*", "")
    return bare ~= "" and bare or nil, marked > 0 or nil
end
-- The list of segments stays readable in combat. The numbers in them do not.
function F.segments()
    local raw = C_DamageMeter and call(C_DamageMeter.GetAvailableCombatSessions)
    if type(raw) ~= "table" then return end
    local result = {}
    for _, item in list(raw, 200) do
        local id = num(read(item, "sessionID"))
        if id then
            local name, boss = title(read(item, "name"))
            result[#result + 1] = {
                id = id, name = name or T("战斗", "Fight"), boss = boss,
                duration = num(read(item, "durationSeconds"))
            }
        end
    end
    table.sort(result, function(a, b) return a.id > b.id end)
    return result
end
function F.available()
    if F.locked() then return nil, T("脱战后更新", "Updates after combat") end
    local api = C_DamageMeter
    if not api or not api.GetAvailableCombatSessions then
        return nil, T("读不到伤害统计","Damage meter unavailable")
    end
    if api.IsDamageMeterAvailable then
        local ok, enabled, reason = pcall(api.IsDamageMeterAvailable)
        if not ok or not F.plain(enabled) then
            return nil, str(reason) or T("读不到伤害统计","Damage meter unavailable")
        end
    end
    local result = F.segments()
    if not result then return nil, T("暂时读不到战斗分段", "Segments cannot be read yet") end
    return result
end

-- Falling, drowning and lava have no spell. The client names them itself.
local natural = {
    DROWNING = "spell_shadow_demonbreath", FALLING = "ability_rogue_quickrecovery",
    FIRE = "spell_fire_fire", LAVA = "spell_fire_fire", SLIME = "inv_misc_slime_01",
}
local function environment(kind)
    kind = (kind or ""):upper()
    -- The Chinese client calls a fall 掉落, which on these pages means loot.
    local fall = kind == "FALLING" and F.zh and (F.locale == "zhCN" and "坠落" or "墜落")
    return fall or str(_G["ACTION_ENVIRONMENTAL_DAMAGE_"..kind]) or T("环境伤害", "Environment"),
        "Interface\\Icons\\"..(natural[kind] or "ability_creature_cursed_05")
end
-- Divine Intervention. The paladin dies at once so that another member lives. Only its number tells:
-- several boss abilities are credited to the member they kill as well.
local gift = 19752
local function recap(id)
    local entries, last = {}, nil
    if not id or id <= 0 or not C_DeathRecap then return entries end
    local raw = call(C_DeathRecap.GetRecapEvents, id)
    local full = num(call(C_DeathRecap.GetRecapMaxHealth, id))
    for i, ev in list(raw, 128) do
        local ts, amount = num(read(ev, "timestamp")), num(read(ev, "amount"))
        local kind = str(read(ev, "event")) or ""
        local heal = kind:find("HEAL", 1, true) ~= nil
        local spell = num(read(ev, "spellId")) or num(read(ev, "spellID"))
        -- Some abilities kill without an amount of damage.
        local instant = kind:find("INSTAKILL", 1, true) ~= nil or spell == gift and not heal
        local hit = instant or kind:find("DAMAGE", 1, true) ~= nil
        local melee = kind == "SWING_DAMAGE"
        local name, icon
        if kind == "ENVIRONMENTAL_DAMAGE" then name, icon = environment(str(read(ev, "environmentalType")))
        else name, icon = F.spell(spell, str(read(ev, "spellName")), melee) end
        -- Health before this event. Zero means that the client does not know it.
        local hp, over = num(read(ev, "currentHP")), num(read(ev, "overkill"))
        if hp == 0 then hp = nil end
        -- A heal names its healer, a hit only a creature: the client credits some
        -- boss abilities to the member who carries them.
        local from = str(read(ev, "sourceGUID")) or ""
        local mob = from:find("^Creature%-") or from:find("^Vehicle%-")
        local by = (mob or heal) and read(ev, "hideCaster") ~= true and str(read(ev, "sourceName")) or nil
        if ts and (not last or ts > last) then last = ts end
        if amount or spell or kind ~= "" then
            entries[#entries + 1] = {
                ts = ts, index = i, heal = heal, hit = hit, amount = amount,
                name = name, spell = spell, icon = icon, hp = hp, over = over, by = by, from = from, melee = melee,
                share = hp and full and full > 0 and math.min(1, hp/full) or nil,
                lethal = instant or hit and ((over and over > 0) or (hp and amount and amount >= hp)) or false,
            }
        end
    end
    for _, e in ipairs(entries) do
        if e.ts and last then e.delta = last - e.ts end
    end
    table.sort(entries, function(a, b)
        if a.ts == b.ts then return a.index < b.index end
        return (a.ts or -1) > (b.ts or -1)
    end)
    -- The newest hit is the killing blow, as in the client's own recap. A
    -- recap can include healing: never label the last heal as one.
    for _, e in ipairs(entries) do
        if e.hit then e.fatal = true; break end
    end
    return entries, full and full > 0 and full or nil
end
-- The client's recap puts a made-up last name behind a creature's name, a new
-- one with each hit. What the names of one kind share is the real one.
local function cut(name) return name and name:match("^(.+)[ %-][^ %-]+$") end
local function begins(name, start)
    return name:sub(1, #start) == start and (#name == #start or name:find("^[ %-]", #start+1) ~= nil)
end
local function creatures(snap, rows)
    local kinds, title = {}, F.segmentKey(snap.name or "")
    local function each(fn)
        for _, row in ipairs(rows) do
            for _, e in ipairs(row.entries) do
                local kind = e.by and e.from:match("^%a+%-%d+%-%d+%-%d+%-%d+%-(%d+)%-")
                if kind then fn(e, kind) end
            end
        end
    end
    each(function(e, kind)
        local own = kinds[kind]
        if not own then kinds[kind] = {name = e.by, from = e.from}; return end
        if own.name ~= e.by then
            while own.name and not begins(e.by, own.name) do own.name = cut(own.name) end
            own.sure = true
        elseif own.from ~= e.from then own.sure = true end -- two units with one name: nothing was added
    end)
    -- With one name to go by, only a listed boss or the fight itself is certain.
    local function known(name)
        local key = name and F.nameKey(name)
        return key and (F.named[key] ~= nil or key == title) and name or nil
    end
    each(function(e, kind)
        if kinds[kind].sure then e.by = kinds[kind].name else e.by = known(e.by) or known(cut(e.by)) end
    end)
end
-- A recap or enemy detail may add the realm to a name that the meter gives without.
local function bareName(name) return name and name:match("^[^%-]+") or name end
-- What the spells of a source add up to against its total. Some clients group pets or parts of a
-- spell differently, so the sum can be the larger one.
local function weigh(row, sum)
    row.spellSum = sum
    row.conflictingSpells = sum > row.amount
    row.spellSubtotal = sum > 0 and sum < row.amount and sum or nil
end
-- In the enemy view Blizzard can return one unit per detail, several
-- spells for that unit, or only spell totals. Don't count both totals.
local function contributors(s, row, raw)
    local members, shorts, byName, grouped, skills, bySkill = {}, {}, {}, {}, {}, {}
    -- A short roster name is usable only if the details contain one
    -- possible realm. Check all rows before assigning the first hit.
    local realms = {}
    for _, spell in list(raw, 500) do
        local unit = read(spell, "combatSpellDetails")
        local name = str(read(unit, "unitName"))
        local short = bareName(name)
        if name and short ~= name and read(unit,"isPet")~=true and read(unit,"isMob")~=true then
            if realms[short] == nil then realms[short] = name
            elseif realms[short] ~= name then realms[short] = false end
        end
    end
    -- Whoever shares a short name with a member of another realm keeps the exact one.
    local function claim(names, name, member)
        if names[name] == nil then names[name] = member else names[name] = false end
    end
    for _, member in ipairs(s.stats.DamageDone.rows) do
        local name = member.name
        if name then
            local short = bareName(name)
            claim(members, name, member)
            if short ~= name then claim(shorts, short, member) end
        end
    end
    for i, spell in list(raw, 500, row) do
        local unit = read(spell, "combatSpellDetails")
        local name = str(read(unit, "unitName"))
        local amount = num(read(spell, "totalAmount"))
        local value = num(read(unit, "amount"))
        if not value or value == 0 then value = amount end
        local pet = read(unit, "isPet") == true
        -- Some details name the target instead of the attacker. Keep
        -- their spell totals, without presenting the boss as a player.
        if name and value and value > 0 and (pet or (read(unit,"isMob")~=true and name~=row.name)) then
            local class = str(read(unit, "unitClassFilename"))
            local short = bareName(name)
            local member = nil
            if pet then -- The client names its owner nowhere.
            elseif members[name] ~= nil then member = members[name]
            elseif short == name then member = shorts[name]
            elseif realms[short] == name then member = members[short] end
            member = member or nil
            local key = (pet and "pet:" or "unit:") .. (member and member.person or ((class or "") .. ":" .. name))
            local e = byName[key]
            if not e then
                e = {name=member and member.name or name, class=not pet and (class or (member and member.class)) or nil, amount=0,
                    person=member and member.person or nil, mine=member and member.mine or nil,
                    order=i, contributor=true, pet=pet}
                grouped[#grouped+1], byName[key] = e, e
            end
            e.amount = e.amount + value
        end
        local id = num(read(spell, "spellID"))
        if id and amount and amount > 0 then
            local entry = bySkill[id]
            if not entry then
                local label, icon = F.spell(id, nil, id==0)
                entry = {name=label, icon=icon, spell=id, amount=0, order=i}
                skills[#skills+1], bySkill[id] = entry, entry
            end
            entry.amount = entry.amount + amount
        end
    end
    -- The two totals answer different questions. Never add one to the other.
    if #grouped > 0 and #skills > 0 then row.skills = skills end
    local entries = #grouped > 0 and grouped or skills
    row.byUnit = #grouped > 0
    table.sort(entries, function(a,b)
        if a.amount == b.amount then return a.order < b.order end
        return a.amount > b.amount
    end)
    local sum = 0
    for i, entry in ipairs(entries) do
        entry.localIndex = i
        sum = sum + entry.amount
    end
    weigh(row, sum)
    return entries
end
-- A spell can describe just one of several attackers. Only charge the
-- amount actually named by the meter. It supplies no spawn GUID here.
local function attacker(s, e, unit, total, victim)
    local mob, pet = read(unit, "isMob"), read(unit, "isPet")
    local creature, name = str(read(e, "creatureName")), str(read(unit, "unitName"))
    if pet then return end
    -- Some details describe the victim. Trust the spell's separate
    -- creature label only for an exact victim and a known enemy.
    if name and name == victim and mob ~= true and creature and s.enemyNames and s.enemyNames[creature] then
        name = nil
    elseif mob ~= true and str(read(unit, "unitClassFilename")) then return end
    if creature and name and creature ~= name then return end
    local label = creature or (mob == true and name)
    if not label and name and s.enemyNames and s.enemyNames[name] then label = name end
    if not label or label:match("^%s*$") or (s.member and s.member[bareName(label)]) then return end
    local value = num(read(unit, "amount"))
    if value and (value > total or value == 0) then return end
    if not value and name and not creature then return end
    return label, value or total
end
-- The client finds a breakdown by the GUID of its source. It can keep that to itself and still name
-- the member. Then the group knows it, and the player's own is never a secret.
local roster, counted
local function identity(row)
    if row.mine then return str(call(UnitGUID, "player")) end
    if not row.name then return end
    if counted ~= GetTime() then
        roster, counted = {}, GetTime()
        local size, raid = num(call(GetNumGroupMembers)) or 0, call(IsInRaid) == true
        for i = 1, math.min(40, size) do
            local unit = (raid and "raid" or "party") .. i
            local guid, ok, name, realm = str(call(UnitGUID, unit)), pcall(UnitName, unit)
            name, realm = ok and str(name), ok and str(realm)
            for _, known in ipairs(name and guid and {name, realm and name .. "-" .. realm} or {}) do
                -- Two members with one name: neither is this one for certain.
                roster[known] = (roster[known] == nil or roster[known] == guid) and guid or false
            end
        end
    end
    return roster[row.name] or nil
end
local function spells(snap, key, row)
    local result, sum = {}, 0
    local api, kind = C_DamageMeter, meterType(key)
    local guid = row.guid or not row.enemy and identity(row) or nil
    row.hidden = not guid and not row.cid or nil
    if not api or not kind or row.ambiguous or row.hidden then return result end
    local detail
    if snap.currentType then
        detail=call(api.GetCombatSessionSourceFromType,snap.currentType,kind,guid,row.cid)
    else
        detail=call(api.GetCombatSessionSourceFromID,snap.id,kind,guid,row.cid)
    end
    if row.enemy then return contributors(snap, row, read(detail, "combatSpells")) end
    for _, e in list(read(detail, "combatSpells"), 500) do
        local id, amount = num(read(e, "spellID")), num(read(e, "totalAmount"))
        if amount and amount > 0 then
            sum=sum+amount
            local melee = id == 0 and (key == "DamageDone" or key == "DamageTaken")
            local name, icon = F.spell(id ~= 0 and id or nil, nil, melee)
            -- A pet's spell names the pet, a hit taken names the attacker.
            local unit = read(e, "combatSpellDetails")
            local by = str(read(e, "creatureName")) or str(read(unit, "unitName"))
            local entry = {spell = id, name = name, icon = icon, amount = amount, by = by}
            if key == "DamageTaken" then
                entry.enemyName, entry.attributed = attacker(snap, e, unit, amount, row.name)
                if not entry.enemyName or entry.attributed ~= amount then row.unnamed = true end
            end
            if str(read(unit, "unitClassFilename")) and read(unit, "isPet") ~= true and read(unit, "isMob") ~= true then
                entry.player = true
            end
            result[#result+1] = entry
        end
    end
    table.sort(result, function(a,b)
        if a.amount == b.amount then return a.name < b.name end
        return a.amount > b.amount
    end)
    weigh(row, sum)
    return result
end
-- Whether the client still has this fight and lets an addon read it.
local function readable(snap)
    return not (snap.demo or snap.expired or not (snap.id or snap.currentType) or F.locked())
end
-- An answer without spells can be an early one. It is never taken for the last word: the client is
-- asked again, but not with every drawing of a page and not for ever.
local asks, again = 6, 1.4
function F.unanswered(row)
    return not row.ambiguous and (not row.entries or row.stale or false) and (row.tries or 0) < asks
end
-- What a breakdown consists of. All of it is replaced together, or nothing.
local parts = {"entries", "byUnit", "skills", "unnamed", "partial", "spellSum", "conflictingSpells", "spellSubtotal"}
-- The spells of a member or the attackers of an enemy, read once and kept with the report. "ahead"
-- is a read that nobody waits for.
function F.details(snap, key, row, ahead)
    -- Unnamed attackers can be filled in between the snapshot and the
    -- first explicit inspection. Never discard a usable saved breakdown.
    local held = row.entries
    if held and not row.stale and (ahead or not row.pendingDetail) then return held end
    if not held and not F.unanswered(row) or row.asked and GetTime()-row.asked < again or not readable(snap) then return held or {} end
    local before = {}
    for _, part in ipairs(parts) do before[part], row[part] = row[part], nil end
    local entries = spells(snap, key, row)
    if #entries > 0 then
        row.entries, row.stale, row.tries, row.asked = entries, nil, nil, nil
        if held then snap.enemyIncoming = nil end
    else
        for _, part in ipairs(parts) do row[part] = before[part] end
        row.tries, row.asked = (row.tries or 0)+1, GetTime()
        if row.tries >= asks then row.stale = nil end
        if held then row.unnamed = true end
    end
    row.pendingDetail = ahead and key == "DamageTaken" and row.unnamed and not row.mine
    return row.entries or {}
end

-- What an earlier read of this fight knows about its members. A total that has grown since then
-- makes the spells stale: they stand until the client gave the newer ones.
local function inherit(s, kept, key)
    local known = {}
    local function note(id, row)
        if id then known[id] = known[id] == nil and row or false end
    end
    for _, row in ipairs(kept and kept.stats[key] and kept.stats[key].rows or {}) do
        if row.entries and not row.ambiguous then
            note(row.person, row)
            if row.name ~= row.person then note(row.name, row) end
        end
    end
    for _, row in ipairs(s.stats[key].rows) do
        local prior = not row.ambiguous and (row.person and known[row.person] or row.name and known[row.name])
        if prior and prior.name == row.name then
            for _, part in ipairs(parts) do row[part] = prior[part] end
            -- Own hits prove interruptions. An attacker or spell can arrive
            -- late, even when the damage total has not changed.
            row.stale = prior.stale or prior.amount ~= row.amount or prior.partial or prior.conflictingSpells or prior.spellSubtotal
                or key == "DamageTaken" and (row.mine or prior.unnamed) or nil
            if row.spellSum then weigh(row, row.spellSum) end
        end
    end
end
-- The tables of a fight whose members have a breakdown, in the order in which they are read.
F.broken = {"DamageDone", "HealingDone", "DamageTaken", "AvoidableDamageTaken", "Interrupts", "Dispels", "Absorbs", "EnemyDamageTaken"}
-- What the overview and the card need at once is read with the fight: what could have been avoided,
-- who hit the enemies, and the player's own hits. Everybody else follows in Breakdown.lua. An
-- ordinary fight stays lazy.
local function readAhead(s, kept)
    for _, key in ipairs(F.broken) do inherit(s, kept, key) end
    local boss = (s.boss or s.result) and not s.currentType
    for key, whom in pairs({AvoidableDamageTaken="all", EnemyDamageTaken=boss and "all", DamageTaken=boss and "mine"}) do
        for _, row in ipairs(whom and s.stats[key].rows or {}) do
            if whom == "all" or row.mine then F.details(s, key, row, true) end
        end
    end
end
-- Avoidable damage by ability: how much it dealt and to how many. One mechanic can have several
-- spells under one name. What no spell accounts for is the last line, without a number of members.
-- "only" is the row of one member.
function F.hazards(s, only)
    local list, seen, rest = {}, {}, 0
    for _, row in ipairs(only and {only} or s.stats.AvoidableDamageTaken.rows) do
        local left = row.amount
        for _, e in ipairs(not row.conflictingSpells and F.details(s, "AvoidableDamageTaken", row) or {}) do
            local c = seen[e.name]
            if not c then
                c = {name=e.name, icon=e.icon, spell=e.spell, amount=0, people=0}
                seen[e.name], list[#list+1] = c, c
            end
            if c.last ~= row then c.people, c.last = c.people+1, row end
            c.amount, left = c.amount+e.amount, left-e.amount
        end
        rest = rest+math.max(0, left)
    end
    table.sort(list, function(a, b)
        if a.amount == b.amount then return a.name < b.name end
        return a.amount > b.amount
    end)
    if rest > 0 and #list > 0 then list[#list+1] = {name=T("其他","Other"), amount=rest} end
    return list
end

-- A recap may add a last name or the realm to a name that the meter gives without.
local function bare(name) return name:match("^[^ %-]+") or name end
local function readMetric(snap, meta)
    local key, id, api = meta.key, meterType(meta.key), C_DamageMeter
    local data = {rows = {}, total = 0, known = false}
    snap.stats[key] = data
    if not id or not api then return end
    local raw
    if snap.currentType then raw=call(api.GetCombatSessionFromType,snap.currentType,id)
    else raw=call(api.GetCombatSessionFromID,snap.id,id) end
    local sources = read(raw, "combatSources")
    if type(sources) ~= "table" then return end
    data.known = true
    local duration = num(read(raw, "durationSeconds"))
    if not snap.duration and duration and duration>0 then snap.duration=duration end
    local deaths = key == "Deaths"
    local seen = {}
    for i, src in list(sources, 250, data) do
        local guid, name = str(read(src, "sourceGUID")), str(read(src, "name"))
        local rid, t = num(read(src, "deathRecapID")), num(read(src, "deathTimeSeconds"))
        local amount = num(read(src, "totalAmount"))
        local mine = read(src, "isLocalPlayer") == true
        local cid = num(read(src, "sourceCreatureID"))
        local keyID = guid or name or (mine and "$me") or nil
        local hasRecap = rid and rid > 0
        local deathKey = hasRecap and rid or (keyID and t and t > 0 and (keyID .. "/" .. t))
        local validDeath = deaths and deathKey and not seen[deathKey]
        if validDeath or (not deaths and amount and amount > 0) then
            if validDeath then
                seen[deathKey] = true
                if hasRecap and not t then data.partial = true end
            end
            local row = {
                guid = guid, cid = cid, mine = mine, person = keyID, order = i,
                name = name, class = str(read(src, "classFilename")), time = deaths and t or nil,
                amount = deaths and 1 or amount, rate = meta.rate and num(read(src, "amountPerSecond")) or nil,
                rid = deaths and hasRecap and rid or nil,
            }
            if name and not snap.member[bare(name)] then snap.member[bare(name)] = row end
            if guid and not snap.member[guid] then snap.member[guid] = row end
            if keyID and not snap.alias[keyID] then
                snap.people = snap.people + 1
                snap.alias[keyID] = snap.people
            end
            if validDeath then
                row.entries, row.top = recap(row.rid)
                for _, e in ipairs(row.entries) do
                    if e.fatal then row.lastHit = e; break end
                end
                row.sacrifice = row.lastHit and row.lastHit.spell == gift or nil
                -- A meter death row alone can include a hunter's Feign Death.
                -- Retain the record, but require a hit that took all remaining
                -- health before using it in a death cluster or a tip.
                if not hasRecap or (row.class == "HUNTER" and not (row.lastHit and row.lastHit.lethal)) then
                    row.unconfirmed = true
                    data.pending = (data.pending or 0) + 1
                end
            end
            data.rows[#data.rows+1] = row
            if not row.unconfirmed then data.total = data.total + row.amount end
        elseif not deaths and not amount then
            data.partial = true
        elseif deaths and (not rid or rid <= 0) then
            data.partial = true
        end
    end
    -- A record that waits for confirmation is known. Only a gap means that some may be missing.
    if data.pending then data.gap, data.partial = data.partial, true end
    if deaths then creatures(snap, data.rows) end
    if not deaths then
        local total = num(read(raw, "totalAmount"))
        if total and total~=data.total then
            data.reported, data.partial = total, true
        end
    end
    -- Under an empty list the client itself says that avoidable damage may not be
    -- tracked in this place. So an empty list does not prove that nobody was hit.
    if key == "AvoidableDamageTaken" and #data.rows == 0 and not data.partial then data.known, data.silent = false, true end
end
local function rank(snap,meta)
    local data=snap.stats[meta.key]
    local deaths=meta.key=="Deaths"
    -- Use a single positive session duration across all fallback rates. A
    -- late metric may be the first one that exposes durationSeconds.
    if meta.rate then
        -- A list without anybody on it says nothing against its rate.
        data.byAmount=#data.rows>0
        for _,row in ipairs(data.rows) do
            if not row.rate or row.rate==0 then
                row.rate=snap.duration and row.amount/snap.duration or nil
            end
            if row.rate then data.byAmount=false end
        end
    end
    table.sort(data.rows, function(a,b)
        if deaths then
            if a.time == b.time then return a.order < b.order end
            return (a.time or math.huge) < (b.time or math.huge)
        end
        local x,y=a.amount,b.amount
        if meta.rate and not data.byAmount then
            x,y=a.rate or -1,b.rate or -1
        end
        if x == y then return a.order < b.order end
        return x > y
    end)
end
-- Members who leave the group lose their names in the meter. A later read of
-- the same fight must not replace a report that still knows them.
local function named(s)
    local known, hidden = 0, 0
    for _, meta in ipairs(F.metrics) do
        for _, row in ipairs(s.stats[meta.key].rows) do
            if row.name then known = known+1 else hidden = hidden+1 end
        end
    end
    return known, hidden
end
-- Resolve a portrait, never a fight result. Use the finished session, not the
-- current target. This works for pulls with no deaths and for new creatures
-- that do not have an entry in the bundled directory.
local function creatureID(guid)
    if not guid or not (guid:find("^Creature%-") or guid:find("^Vehicle%-")) then return end
    return tonumber(guid:match("^%a+%-%d+%-%d+%-%d+%-%d+%-(%d+)%-"))
end
F.creatureID = creatureID
-- Share a single read between the portrait and the ranking. Only use
-- identifiers supplied by this session for drill-down, never guesses
-- from a translated name or the current target.
local function enemies(s)
    local stats = {rows={}, total=0, known=false}
    local kind = Enum and Enum.DamageMeterType and num(Enum.DamageMeterType.EnemyDamageTaken)
    local api = C_DamageMeter
    if not kind or not api or s.expired or s.demo or F.locked() then return stats end
    local raw
    if s.currentType then raw = call(api.GetCombatSessionFromType, s.currentType, kind)
    elseif s.id then raw = call(api.GetCombatSessionFromID, s.id, kind) end
    local sources = read(raw, "combatSources")
    if type(sources) ~= "table" then return stats end
    local ally = (Enum.DamageMeterSourceDisplayType and Enum.DamageMeterSourceDisplayType.Ally) or 1
    local portraits = {}
    for i, src in list(sources, 250, stats) do
        local guid = str(read(src, "sourceGUID"))
        local id = num(read(src, "sourceCreatureID"))
        local fromGuid = creatureID(guid)
        if id == 0 then id = nil end
        local role = num(read(src, "sourceDisplayType"))
        local name, amount = str(read(src, "name")), num(read(src, "totalAmount"))
        local icon = num(read(src, "specIconID"))
        if icon and (icon < 1 or icon > 2147483647 or icon%1 ~= 0 or icon == 134400) then icon=nil end
        if read(src, "isLocalPlayer") == true or role == ally or guid and not fromGuid
            or id and (id%1~=0 or id>2147483647 or fromGuid and id~=fromGuid)
            or not id and not fromGuid and name and s.member and s.member[name] then
            stats.partial = true
        else
            local npc = id or fromGuid
            portraits[#portraits+1] = {id=npc, name=name, amount=amount, icon=icon}
            if amount and amount > 0 and (name or npc) then
                local row = {name=name or ("NPC #"..npc), amount=amount, enemy=true,
                    guid=guid, cid=id, npc=npc, order=i, person=guid or (id and "npc:"..id) or name,
                    icon=icon or F.creatureIcons[npc] or 132337}
                stats.rows[#stats.rows+1] = row
                stats.total = stats.total + amount
            elseif amount ~= 0 then stats.partial = true end
        end
    end
    table.sort(stats.rows, function(a,b)
        if a.amount==b.amount then return a.order < b.order end
        return a.amount > b.amount
    end)
    local reported = num(read(raw, "totalAmount"))
    if reported and reported ~= stats.total then stats.partial = true end
    stats.known = #stats.rows > 0
    return stats, portraits
end
local function enemyID(s, portraits)
    local key = F.segmentKey(s.name or "")
    local totals, matches, exact, icons = {}, {}, false, {}
    local namedIcon, onlyIcon
    local function distinct(previous, icon)
        if previous == nil or previous == icon then return icon end
        return false
    end
    local function add(id, label, amount, texture)
        local named = label and key ~= "" and F.segmentKey(label) == key
        local valid = id and id > 0 and id <= 2147483647 and id%1 == 0
        if texture and texture > 0 and texture <= 2147483647 and texture%1 == 0 and texture ~= 134400 then
            -- Some clients return only the name and the texture of an enemy.
            if named then namedIcon = distinct(namedIcon, texture) end
            onlyIcon = distinct(onlyIcon, texture)
            if valid then icons[id] = distinct(icons[id], texture) end
        end
        if not valid then return end
        totals[id] = (totals[id] or 0) + math.max(0, amount or 0)
        if named then matches[id], exact = true, true end
    end
    if not portraits then local _, direct = enemies(s); portraits = direct end
    for _, source in ipairs(portraits or {}) do
        local id, name = source.id, source.name
        if not id and name and not s.encounter then id = F.creatureNames[F.segmentKey(name)] end
        add(id, name, source.amount, source.icon)
    end
    if (not next(totals) or (namedIcon and not exact)) and s.stats and s.stats.Deaths then
        for _, row in ipairs(s.stats.Deaths.rows) do
            for _, e in ipairs(row.entries or {}) do
                if e.hit and (e.from or e.by) then
                    local id = creatureID(e.from)
                    if not id and not e.from and e.by and not s.encounter then id = F.creatureNames[F.segmentKey(e.by)] end
                    if not namedIcon or (e.by and F.segmentKey(e.by) == key) then add(id, e.by, e.amount) end
                end
            end
        end
    end
    local top, amount, tie = nil, -1, false
    for id, value in pairs(totals) do
        if not exact or matches[id] then
            if value > amount then top, amount, tie = id, value, false
            elseif value == amount then tie = true end
        end
    end
    if namedIcon and (not exact or tie) then
        s.enemyIcon = namedIcon
    elseif not tie and top and (exact or not (s.boss or s.encounter)) then
        s.enemyIcon = icons[top] or nil
        return top
    elseif not top and onlyIcon and not (s.boss or s.encounter) then
        s.enemyIcon = onlyIcon
    end
end
function F.portraitID(boss, s)
    if boss and boss.npc then return boss.npc end
    if not s or not s.name then return end
    local cache = s.id and F.cache and F.cache[s.id]
    if cache and cache.name == s.name then
        s.enemyIcon = cache.enemyIcon or s.enemyIcon
        if cache.npc then return cache.npc end
    end
    if not s.npc and not s.portraitChecked and not F.locked() then
        s.npc = enemyID(s)
        s.portraitChecked = true
    end
    -- An unlisted encounter may share a name with a boss in another instance.
    -- It needs a creature ID from the session itself to disambiguate the two.
    return s.npc or (not s.encounter and F.creatureNames[F.segmentKey(s.name)]) or nil
end

function F.snapshot(info)
    if F.locked() or not info or not (info.id or info.currentType) then return end
    local s = {
        id = info.id, name = info.name, boss = info.boss, result = info.result, inferred = info.inferred, encounter = info.encounter, currentType=info.currentType,
        duration = info.duration and info.duration>0 and info.duration or nil,
        size = info.size, pull = info.pull, kind = info.kind, map = info.map, stats = {}, alias = {}, member = {}, people = 0,
    }
    for _, meta in ipairs(F.metrics) do readMetric(s, meta) end
    for _, meta in ipairs(F.metrics) do rank(s,meta) end
    s.named, s.hidden = named(s)
    local kept = info.id and F.kept[info.id]
    -- A later read that finds nothing at all does not replace a report either.
    local lost = kept and s.named+s.hidden == 0 and kept.named+kept.hidden > 0
    -- Names win unless the fight went on since then. Its length alone proves nothing:
    -- the client still corrects it for a few seconds after the end.
    if lost or kept and kept.named > s.named and s.hidden > kept.hidden
        and s.stats.DamageDone.total <= kept.stats.DamageDone.total then
        kept.result, kept.encounter, kept.size, kept.pull = info.result, info.encounter, info.size, info.pull
        kept.kind, kept.map, kept.inferred = info.kind, info.map, info.inferred
        kept.dirty, kept.expired = nil, nil
        s = kept
    end
    local portraits
    if s ~= kept then
        s.stats.EnemyDamageTaken, portraits = enemies(s)
        local prior = kept and kept.stats.EnemyDamageTaken
        if prior and prior.known and not s.stats.EnemyDamageTaken.known and
            s.stats.DamageDone.total == kept.stats.DamageDone.total and s.name == kept.name then
            s.stats.EnemyDamageTaken = prior
        end
        -- Repeated lookup keys cannot identify different combat sources.
        s.enemyNames = {}
        local unique = {}
        for _, row in ipairs(s.stats.EnemyDamageTaken.rows) do
            s.enemyNames[row.name] = true
            local priorRow = unique[row.person]
            if priorRow then
                row.ambiguous, priorRow.ambiguous = true, true
                s.stats.EnemyDamageTaken.partial = true
            end
            unique[row.person] = row
        end
        readAhead(s, kept)
    end
    if not F.bossFor(s) then
        s.enemyIcon = info.enemyIcon or s.enemyIcon
        s.npc = info.npc or s.npc or enemyID(s, portraits or {})
        s.portraitChecked = true
        info.npc, info.enemyIcon = s.npc, s.enemyIcon
    end
    if info.id then
        F.kept[info.id] = s
        if s.boss or s.result then F.readMembers(s) end
    end
    F.review(s)
    F.pulls.note(s)
    -- The client answers only while it keeps the segment. The spell list that
    -- can prove a key cast is read with it, not when somebody opens the report.
    F.alarms(s)
    return s
end

-- Who is behind a hit or a heal. Whoever healed before a death can be a member
-- of the group, and hidden names cover them.
function F.actor(s, e)
    if not e.by or not F.db.hideNames then return e.by end
    local unit = e.from or ""
    if unit:find("^Creature%-") or unit:find("^Vehicle%-") then return e.by end
    local row = s.member and (s.member[unit] or s.member[bare(e.by)])
    if row then return F.displayName(s, row) end
    -- Anyone else in a recap is a player from outside, and so may be a healer without an ID. In the
    -- list of a member's spells the class tells.
    return not e.from and not e.heal and not e.player and e.by or nil
end
function F.spellLabel(s, e)
    if e.contributor then return F.displayName(s, e) end
    local by = F.actor(s, e)
    return by and e.name .. " · " .. by or e.name
end
function F.hasMeterRows(s)
    return s and s.stats and #s.stats.DamageDone.rows+#s.stats.HealingDone.rows+#s.stats.DamageTaken.rows>0
end
-- Current is a volatile, independent view. Never use Overall, synthesize
-- a session ID or attach a result to a segment based only on its duration.
function F.peekCurrent(p)
    local key = Enum and Enum.DamageMeterSessionType and num(Enum.DamageMeterSessionType.Current)
    if not key or F.locked() or F.hint or not C_DamageMeter or not C_DamageMeter.GetCombatSessionFromType
        or not p.duration or p.duration<5 then return end
    local s=F.snapshot({currentType=key,name=T("未对上的分段","Unmatched segment")})
    if not s or not s.duration or math.abs(s.duration-(p.length or p.duration))>math.max(4,p.duration*.05) then return end
    if F.hasMeterRows(s) then return s end
end

function F.displayName(s, row)
    if not row then return "—" end
    if row.enemy then return row.label or row.name end
    if row.check then return row.label end
    if row.mine and (F.db.hideNames or not row.name) then return F.me end
    if row.name and not F.db.hideNames then return row.name end
    if row.contributor and not row.person then return T("来源", "Source") .. " " .. row.localIndex end
    local alias = row.person and s.alias[row.person]
    return alias and (T("成员 ", "Member ") .. alias) or T("身份未提供", "Unidentified")
end
