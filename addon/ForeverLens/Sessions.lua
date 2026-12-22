-- Snapshots and identities are session-local. SavedVariables only hold UI preferences.
local _, F = ...
if not F.active then return end
local T = F.T
F.history, F.cache, F.kept, F.known, F.results, F.seen = {}, {}, {}, {}, {}, {}
F.tab = "Overview"
local demoReturn
local function invalidate()
    demoReturn=nil
    F.history, F.cache, F.kept, F.known, F.results, F.seen = {}, {}, {}, {}, {}, {}
    F.pending, F.selected, F.current, F.baseline, F.demo = nil, nil, nil, nil, nil
    F.hint, F.unlinked, F.index, F.fight = nil, nil, nil, nil
end
function F.resetSessions()
    invalidate()
    -- A reset during a pull invalidates the pre-pull baseline.
    if F.encounter then F.encounter.before = nil end
end
function F.startEncounter(id, name, _, size)
    F.encounter = {
        encounter = F.number(id), name = F.text(name) or T("首领", "Boss"),
        size = F.number(size), started = GetTime(), before = F.baseline and F.known or nil,
    }
    F.pending, F.unlinked = nil, nil
end
function F.endEncounter(id, name, _, size, success)
    local old = F.encounter
    F.encounter = nil
    id, success = F.number(id), F.number(success)
    if not id or (success ~= 0 and success ~= 1) then return end
    local paired = old and old.encounter == id
    F.pending = {
        encounter = id, name = F.text(name) or (paired and old.name) or T("首领", "Boss"),
        result = success == 1 and "kill" or "wipe", size = F.number(size) or (paired and old.size),
        duration = paired and math.max(0,GetTime()-old.started) or nil,
        before = paired and old.before or nil, finished = GetTime(),
    }
end
-- A stale session for the same boss is never evidence about the next pull.
-- Do not link unnamed pulls on duration alone, or guess between two matches.
function F.correlate(p, available)
    if not p or not p.before or not p.duration or p.duration < 1 then return end
    local found
    local token = F.nameKey(p.name)
    if #token < 2 then return end
    local boss = F.named[token]
    if boss and F.encounters[p.encounter] and F.encounters[p.encounter]~=boss then return end
    for _, item in ipairs(available) do
        -- The meter appends a pull number. A boss name occurring inside a
        -- different name is not evidence, even if both pulls took as long.
        local name = F.segmentKey(item.name)
        -- Two boss fights cannot overlap. A new fight with the client's mark
        -- is this pull, even under a name the catalogue does not list.
        local matches = name==token or (boss and F.named[name]==boss) or (item.boss and item.duration and not F.named[name])
        if not matches and boss and not F.named[name] and token:find("·",1,true) then
            matches = name:gsub("・",""):gsub("·","")==token:gsub("·","")
        end
        local delta = item.duration and item.duration>0 and math.abs(item.duration-p.duration)
        if matches and not p.before[item.id] and not F.results[item.id]
            and (not delta or delta <= math.max(8, p.duration*.10)) then
            if found then return end
            found = item
        end
    end
    return found
end

-- A client's segment label need not be the encounter name. Offer a direct
-- preview for one fresh, close-duration segment. Never attach a result or
-- replace a known boss using elapsed time alone.
local function preview(p, list)
    if not p.before or not p.duration or p.duration<5 then return end
    local found
    for _,s in ipairs(list) do
        local boss = F.bossFor(s)
        if not p.before[s.id] and not s.result and not F.results[s.id] and s.duration and s.duration>0
            and (not boss or boss.encounter==p.encounter)
            and math.abs(s.duration-p.duration)<=math.max(3,p.duration*.03) then
            if found then return end
            found=s
        end
    end
    return found
end
function F.previewNote(s)
    local note=F.time(s.duration).." · "..T("有一段时长接近的统计。可先查看，暂不关联本场。","Similar duration. Preview this new segment without linking it.")
    if s.stats then
        local values={}
        for _,key in ipairs({"DamageDone","HealingDone","DamageTaken"}) do
            local total=F.kit.total(s,key)
            if total then values[#values+1]=F.metric[key].label.." "..F.fmt(total) end
        end
        if #values>0 then note=note.."\n"..table.concat(values,"   ") end
    end
    return note
end
function F.openSegment()
    local s=F.current
    if F.locked() or F.demo or F.hint or not s or s~=F.unlinked then return end
    if s.preview and s.preview.currentType and not s.preview.expired then
        F.current, F.tab = s.preview, "Overview"
        F.resetPages()
        F.draw()
        return
    end
    if not s.candidate then return end
    for i,item in ipairs(F.history) do
        if item.id==s.candidate.id and F.known[item.id] then
            if s.preview and s.preview.id==item.id then F.cache[item.id]=s.preview end
            F.select(i,"Overview")
            return
        end
    end
end

local function selectSession(index, tab, bookmark, defer)
    local item = F.history[index]
    if not item then return end
    local snap = item.id and F.cache[item.id] or nil
    if snap and snap.dirty and not F.locked() then snap = nil end
    if defer and item.id and not snap then
        item.dirty = true
    elseif not snap and item.id then
        if F.locked() then return end
        snap = F.snapshot(item)
        if snap then F.cache[item.id] = snap end
    end
    demoReturn=nil
    F.index, F.selected, F.demo, F.current = index, item.id, nil, snap or item
    if tab then F.tab = tab end
    if F.resetPages then F.resetPages(bookmark) end
    return true
end
function F.select(index, tab, bookmark)
    if not selectSession(index,tab,bookmark) then return end
    -- A player chose a native segment. A remaining fast poll must not
    -- bounce them back to the unresolved result.
    if F.selected and F.unlinked and F.pending==F.unlinked.retry then F.pending=nil end
    if F.draw then F.draw() end
end
-- Opening the report from a guide, history, or the minimap must see the
-- latest meter data. Other pages only need the lightweight session list.
function F.loadReport()
    local s = F.current
    if not s or not s.dirty or F.demo or F.hint or F.locked() then return end
    local item = F.history[F.index]
    if not item or not item.id or item.id~=s.id or not F.known[item.id] then return end
    local snap = F.snapshot(item)
    if snap then F.current, F.cache[item.id] = snap, snap end
end
function F.showDemo()
    if not F.demo and F.current then
        demoReturn={id=F.current.id,tab=F.tab,focus=F.ui.focus,detail=F.ui.offsetR}
    end
    F.demo, F.index, F.selected, F.current, F.tab = true, nil, nil, F.sample(), "Overview"
    F.resetPages()
    F.open()
end
function F.leaveDemo()
    local bookmark=demoReturn
    demoReturn=nil
    F.demo, F.current, F.selected, F.index = nil, nil, nil, nil
    F.tab = "Overview"
    F.resetPages()
    if bookmark and bookmark.id then
        for i,item in ipairs(F.history) do
            if item.id==bookmark.id then
                F.select(i,bookmark.tab,bookmark)
                if F.current then return end
                break
            end
        end
    end
    F.select(1)
    F.draw()
end
function F.refresh(force, fromTimer)
    if F.locked() then return end
    local available, reason = F.available()
    local p, match = F.pending, nil
    if p then p.ready = p.ready or GetTime() end
    F.hint = reason
    if available then
        -- Keep a late result eligible for a bounded retry even after the
        -- fast poll ended. Do not pull users out of an older report.
        local late=F.unlinked and F.unlinked.retry
        local viewing=F.unlinked and F.current and F.current.currentType and F.current==F.unlinked.preview
        if not p and late and (F.current==F.unlinked or viewing) and not F.demo and late.before
            and GetTime()-late.ready<=60 and (F.correlate(late,available) or preview(late,available)
                or (#available==0 and force)) then
            p=late
        end
        local ids = {}
        -- The meter has no wall clock. A segment that appears while we are
        -- watching gets the time it was first seen; older ones stay undated.
        local clock = F.baseline and F.text(F.call(date, "%H:%M"))
        for _, item in ipairs(available) do
            ids[item.id] = true
            if clock and not F.known[item.id] and not F.seen[item.id] then F.seen[item.id] = clock end
        end
        for sid in pairs(F.seen) do if not ids[sid] then F.seen[sid] = nil end end
        F.known, F.baseline = ids, true
        for sid, snap in pairs(F.cache) do
            if not ids[sid] then snap.expired = true; F.cache[sid] = nil end
        end
        for sid in pairs(F.kept) do if not ids[sid] then F.kept[sid] = nil end end
        for sid in pairs(F.results) do if not ids[sid] then F.results[sid] = nil end end
        if p then
            match = F.correlate(p, available)
            if match then
                F.results[match.id] = {result = p.result, encounter = p.encounter, size = p.size}
                F.cache[match.id] = nil
                F.pending = nil
                F.fight = {id = match.id, at = GetTime()}
            elseif GetTime() - p.ready >= 5 then
                F.pending = nil
            end
        end
        local latest = F.history[1] and F.history[1].id
        local nextList = {}
        for _, item in ipairs(available) do
            local result = F.results[item.id]
            if result then
                item.encounter, item.result, item.size = result.encounter, result.result, result.size
            end
            if #nextList < 30 then nextList[#nextList+1] = item end
        end
        F.history = nextList
        -- Read a finished boss fight in full although nothing shows it yet, and
        -- again while late rows arrive, after the next fight if that began at once.
        -- Whoever leaves the group loses the name.
        local fight, fresh = F.fight, nil
        if fight and (match or force) and (not fight.again or GetTime()-fight.at<=12) then
            for _, item in ipairs(nextList) do
                if item.id==fight.id then
                    fresh, fight.again = F.snapshot(item), not match
                    if fresh then F.cache[item.id] = fresh end
                end
            end
        end
        if match then
            F.unlinked = nil
        elseif p then
            F.unlinked = {name=p.name, result=p.result, duration=p.duration, encounter=p.encounter,
                size=p.size, retry=p, candidate=preview(p,nextList)}
        elseif F.unlinked and F.history[1] and not F.unlinked.beforeID then
            F.unlinked.beforeID = F.history[1].id
        end
        if F.unlinked then
            if p then F.unlinked.beforeID = F.history[1] and F.history[1].id or -1 end
            if p or not F.history[1] or F.unlinked.beforeID == F.history[1].id then
                local s=F.unlinked
                local attempt=s.retry
                if s.candidate and not ids[s.candidate.id] then s.candidate,s.preview=nil,nil end
                if attempt and (p or force or not s.preview) and GetTime()-attempt.ready<=60
                    and (not fromTimer or F.watching() or F.glanceWanted(p)) then
                    -- A near-duration segment is separate from the result.
                    -- Let the card display its real rows under an unlinked
                    -- title instead of leaving the member list empty.
                    local snap=s.candidate and F.snapshot(s.candidate)
                    if F.hasMeterRows(snap) then s.preview=snap
                    else s.preview=F.peekCurrent(attempt) end
                end
                table.insert(F.history, 1, F.unlinked)
            else
                F.unlinked = nil
            end
        end
        local target = 1
        local preserve = not p and F.index and F.index > 1 and F.selected
        for i, item in ipairs(F.history) do
            if (match and item.id == match.id) or (preserve and item.id == F.selected) then target = i; break end
        end
        if p or not F.demo then
            local item = F.history[target]
            if item then
                local changed = F.selected ~= item.id or not F.current or (p and not p.announced)
                    or (not item.id and F.current~=item)
                -- A freshly created segment can be incomplete for several seconds.
                local defer = fromTimer and not F.watching() and not F.glanceWanted(p)
                if fresh and fresh.id==item.id then
                    if not changed then F.current = fresh end
                elseif force and defer and not changed and not match and item.id and F.current then
                    F.current.dirty = true
                elseif force and item.id and (target == 1 or F.selected == item.id) then
                    F.cache[item.id] = nil
                    if not changed then
                        local snap = F.snapshot(item)
                        if snap then F.current, F.cache[item.id] = snap, snap end
                    end
                end
                if viewing and item.preview and item.preview.currentType and not match then
                    F.current, F.index=item.preview,target
                elseif changed or match or (latest ~= item.id and not preserve) then
                    selectSession(target, p and "Overview" or nil, nil, defer)
                else
                    F.index = target
                end
            else
                F.current, F.selected, F.index = nil, nil, nil
            end
        end
    elseif p then
        demoReturn=nil
        F.unlinked = {name=p.name, result=p.result, duration=p.duration, encounter=p.encounter, size=p.size, retry=p}
        F.history, F.selected, F.index, F.demo, F.current = {F.unlinked}, nil, 1, nil, F.unlinked
        if GetTime()-p.ready>=5 then F.pending=nil end
    end
    if p and not p.announced then
        p.announced = true
        if F.db.notify then
            local result = p.result == "wipe" and T("未击杀", "Wipe") or T("击杀", "Kill")
            F.say(p.name .. " · " .. result .. " " .. F.time(p.duration) .. T("   /fl 查看复盘", "   /fl to review"))
        end
        F.glance(p)
    end
    if F.draw then F.draw() end
end
