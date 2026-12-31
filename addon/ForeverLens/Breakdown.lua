-- What every member did with what, read right after a boss fight. The client drops a fight with the
-- next instance or after thirty more, and until then nobody may have looked at a member. A few of
-- them in each frame, so that the game does not stutter, and the player's own first.
local _, F = ...
if not F.active then return end
local T = F.T
-- The most members and milliseconds in one frame, and the pauses before those without an answer are
-- asked for again.
local most, budget, waits = 8, 2, {1.5, 3, 6, 12}
local queue, turn = {}, 0

local function plan(item)
    local s, mine, rest = item.s, {}, {}
    for _, key in ipairs(F.broken) do
        for _, row in ipairs(s.stats[key].rows) do
            if F.unanswered(row) then
                local list = row.mine and mine or rest
                list[#list+1] = {key=key, row=row}
            end
        end
    end
    for _, job in ipairs(rest) do mine[#mine+1] = job end
    item.jobs, item.at = mine, 1
    return #mine
end
local step
local function wake(delay)
    turn = turn+1
    local mine = turn
    C_Timer.After(delay, function() if mine == turn then step() end end)
end
-- A page that shows this fight learns what came late, or that nothing will come.
local function tell(item)
    if item.news and F.current == item.s and F.watching() then F.draw() end
    item.news = nil
end
function step()
    -- After the fight F.readOn goes on where this stopped.
    if F.locked() then return end
    local clock = type(debugprofilestop) == "function" and debugprofilestop
    local began, count, i = clock and clock(), 0, 1
    while queue[i] and count < most and not (count > 0 and began and clock()-began > budget) do
        local item = queue[i]
        local s, job = item.s, item.jobs and item.jobs[item.at]
        if s.expired or F.kept[s.id] ~= s then table.remove(queue, i)
        elseif item.due and item.due > GetTime() then i = i+1
        elseif job then
            item.at = item.at+1
            if F.unanswered(job.row) then
                F.details(s, job.key, job.row, true)
                -- Somebody the client does not identify costs no question.
                if not job.row.hidden then count = count+1 end
                -- The first round finds nobody waiting: a page reads what it shows by itself.
                item.news = item.news or item.pass > 0 and (job.row.entries ~= nil or not F.unanswered(job.row))
            end
        elseif not item.jobs then
            item.due = nil
            if plan(item) == 0 then table.remove(queue, i) end
        else
            item.jobs, item.pass = nil, item.pass+1
            tell(item)
            if waits[item.pass] then item.due = GetTime()+waits[item.pass] else table.remove(queue, i) end
        end
    end
    local soon
    for _, item in ipairs(queue) do soon = math.min(soon or math.huge, math.max(0, (item.due or 0)-GetTime())) end
    if soon then wake(soon) end
end
function F.readMembers(s)
    for i = #queue, 1, -1 do if queue[i].s.id == s.id then table.remove(queue, i) end end
    table.insert(queue, 1, {s=s, pass=0})
    wake(0)
end
function F.readOn()
    if queue[1] then wake(0) end
end
-- How many entries of a fight have their breakdown, of how many.
function F.breakdown(s)
    local done, all = 0, 0
    for _, key in ipairs(F.broken) do
        for _, row in ipairs(s.stats[key].rows) do
            all = all+1
            if row.entries then done = done+1 end
        end
    end
    return done, all
end
-- Asks once more for a member the client had no spells for.
local function ask(s, key, row)
    row.tries, row.asked = nil, nil
    F.details(s, key, row)
    F.draw()
end
-- Why a member has no spells and, where something can be done about it, the name of the step and
-- the step itself.
function F.lacking(s, key, row)
    if s.demo then return T("无明细","No details") end
    if F.locked() then return T("脱战后更新","Updates after combat") end
    if s.expired then return T("游戏已清掉这一场，技能没来得及读取","The game dropped this fight before its abilities were read") end
    if row.hidden then return T("游戏没有说明这是谁，读不到技能","The game does not say who this is, so there are no abilities") end
    if F.unanswered(row) then return T("正在读取技能…","Reading abilities…") end
    if F.meterOn() == false then
        return T("游戏自带的伤害统计没有开启","The built-in damage meter is off"), T("开启","Turn on"), function() F.setMeter(true) end
    end
    return T("游戏没有给出技能","The game gave no abilities"), T("再读一次","Read again"), function() ask(s, key, row) end
end
