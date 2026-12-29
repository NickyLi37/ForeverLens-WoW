-- The meter shows who took damage. Only the desktop log can associate a
-- fixate with a particular spirit. Keep pasted reports separate and volatile.
local _, F = ...
if not F.active then return end
local T, K, transfer = F.T, F.kit, F.transfer
local number = transfer.integer
local page = {title=T("荒野之灵","Wild Spirits")}
F.pages.spirits = page
-- FLW1, encounter, clock, seconds, spirits, detonations, players
-- P, label; B, spirit number, time ms, target, aura, count, missed; H, player, amount, lethal
function F.parseSpirits(value)
    local fields, nextLine = transfer.reader(value, "FLW1")
    if not fields then return end
    local header = fields("FLW1", 7)
    if not header or header[2] ~= "3349" or not header[3]:match("^[0-2]%d:[0-5]%d:[0-5]%d$") or header[3]:sub(1,2) > "23" then return end
    local seconds, count = number(header[4], 86400), number(header[5], 1000)
    local blasts, size = number(header[6], 128), number(header[7], 80)
    if not seconds or seconds == 0 or not count or not blasts or blasts < 1 or blasts > count or not size then return end
    local s = {clock=header[3], duration=seconds, count=count, alias={}, people={}, rows={}, multi=0}
    local seen, used, last = {}, {}, 0
    for i=1,size do
        local label = fields("P", 2)
        if not label or not transfer.valid(label[2]) then return end
        s.people[i], s.alias[i] = {name=label[2], person=i}, i
    end
    for i=1,blasts do
        local d = fields("B", 7)
        if not d then return end
        local id, time, target = number(d[2],count), number(d[3],seconds*1000), number(d[4],size)
        local applied, hits, misses = number(d[5],1), number(d[6],size), number(d[7],80)
        if not id or id < 1 or seen[id] or not time or time < last or not target or not applied
            or (target == 0 and applied == 1) or not hits or not misses then return end
        seen[id], last = true, time
        if target > 0 then used[target] = true end
        local row = {id=id, time=time/1000, target=s.people[target], applied=applied==1, hits={}, misses=misses, damage=0}
        local marked = {}
        for j=1,hits do
            local h = fields("H", 4)
            if not h then return end
            local p, amount, lethal = number(h[2],size), number(h[3],2147483647), number(h[4],1)
            if not p or p == 0 or marked[p] or not amount or amount == 0 or not lethal then return end
            row.hits[j] = {player=s.people[p], amount=amount, lethal=lethal==1}
            row.damage = row.damage+amount
            used[p], marked[p] = true, true
        end
        if hits > 1 then s.multi = s.multi+1 end
        s.rows[i] = row
    end
    for i=1,size do if not used[i] then return end end
    if nextLine() == "END" and not nextLine() then return s end
end

local function current()
    local s = F.current
    local boss = s and not s.demo and F.bossFor(s)
    if boss and boss.encounter == 3349 then return s end
end
-- One row per member. Retain missing spell details as unknown and require
-- actual lethal evidence for a fatality. No death is counted as a fixate.
function F.spiritDamage(s)
    local rows, dead, sum = {}, {}, 0
    for _, r in ipairs(K.rows(s, "Deaths")) do
        if r.person and not r.unconfirmed and r.lastHit and r.lastHit.lethal and r.lastHit.spell == 1269508 then
            dead[r.person] = true
        end
    end
    for i, r in ipairs(K.rows(s, "DamageTaken")) do
        local amount = 0
        for _, entry in ipairs(F.details(s, "DamageTaken", r, true)) do
            if entry.spell == 1269508 then amount = amount+entry.amount end
        end
        if amount > 0 and not r.conflictingSpells then
            rows[#rows+1] = {player=r, amount=amount, lethal=dead[r.person], index=i}
            sum = sum+amount
        end
    end
    table.sort(rows, function(a,b)
        if a.amount == b.amount then return a.index < b.index end
        return a.amount > b.amount
    end)
    return rows, sum
end
local size, wide = 8, (K.width-12)/2
local function reset(v)
    v.selected, v.left.offset, v.right.offset = 1, 0, 0
end
local function mode(v, imported)
    v.imported = imported
    reset(v)
    F.draw()
end
function page.open(imported)
    -- The report link always opens this pull. The slash command always
    -- opens the paste field, even with a Wild King report selected.
    page.startImport = imported
    if page.frame then page.frame.imported = imported end
    F.open("spirits")
end
local function box(v, x, selectBlast)
    local c = K.card(v, x, 98, wide, 348, "panel", "hair")
    c.title = K.elide(K.text(c, 14, 6, wide-28, 24, "", 14))
    c.note = K.elide(K.text(c, 14, 31, wide-28, 22, "", 12, "muted"))
    K.line(c, 14, 58, wide-28, false, "line")
    c.rows, c.offset = {}, 0
    local function scroll(delta)
        c.offset = K.clamp(c.offset + delta, size, c.total or 0)
        F.draw()
    end
    c.thumb = K.thumb(c, wide-6, 64, 272, scroll)
    K.wheel(c, scroll)
    for i=1,size do
        local b = K.button(c, 6, 64+(i-1)*34, wide-16, 33, "", function(self)
            if selectBlast then
                v.selected, v.right.offset = self.index, 0
                F.draw()
            elseif not v.imported and self.detail and current() == v.pull then
                F.open("DamageTaken")
                K.remember(self.detail.player)
                F.ui.selected, F.ui.revealing = self.detail.index, true
                F.draw()
            end
        end, nil, "plain")
        b.chosen = K.round(b, 0, 0, wide-16, 33, "pick")
        b.first = K.elide(K.text(b, 8, 0, 88, 33, "", 12, "muted"))
        b.name = K.elide(K.text(b, 100, 0, wide-218, 33, "", 13))
        b.value = K.elide(K.text(b, wide-112, 0, 86, 33, "", 13, "secondary", "RIGHT"))
        K.wheel(b, scroll)
        c.rows[i] = b
    end
    c.empty = K.text(c, 26, 136, wide-52, 124, "", 13, "muted", "CENTER", true)
    return c
end
function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    v.back = K.link(v, 0, 0, 27, T("返回战报","Back to report"), function() F.show("report") end)
    v.tabs = K.segment(v, 0, 0, 27, {T("本场承伤","Damage taken"), T("凝视明细 · 桌面导入","Fixates · Desktop import")},
        function(i) mode(v,i==2) end)
    K.put(v.tabs, v, K.width-v.tabs.width, 0)
    v.note = K.text(v, 0, 33, K.width, 57, "", 13, "secondary", "LEFT", true)
    v.left, v.right = box(v,0,true), box(v,wide+12,false)
    local intro = K.frame("Frame", v.left, 1, 65, wide-2, 280)
    v.intro = intro
    local cover = K.scene(intro, 10, 0, wide-22, 112, .96, true, "panel", {{0, 1}, {1, 1}}, 72)
    K.paintScene(cover, F.zones["2981"])
    K.text(intro, 16, 123, wide-32, 88, T("在桌面端打开荒野之王的「机制复盘」（或「战斗总览」），展开「荒野之灵」并点「复制到插件」，脱战后粘贴到此页。","Open the Wild King in Review on desktop. Expand Wild Spirits, choose Copy to addon and paste here after combat."), 13, "secondary", "LEFT", true)
    v.guide = K.link(intro, 16, 225, 30, T("首领攻略","Boss guides"), function() F.openGuide("3349") end)
    v.imported = page.startImport or not current()
    transfer.input(v, F.parseSpirits, T("在此粘贴荒野之灵明细","Paste Wild Spirit details"), function(data)
        reset(v)
        if data then
            for i,b in ipairs(data.rows) do if #b.hits > #data.rows[v.selected].hits then v.selected=i end end
            v.left.offset = K.clamp(v.selected-1,size,#data.rows)
        end
    end)
    v.more = K.link(v, 0, K.stage-30, 30, T("查看凝视目标","View fixates"), function() mode(v,true) end)
    return v
end

page.hide = transfer.hide
local function showRows(c, rows, paint)
    c.total = #rows
    c.offset = K.clamp(c.offset, size, c.total)
    K.slide(c.thumb, c.offset, size, c.total)
    for i, b in ipairs(c.rows) do
        local j = i+c.offset
        local row = rows[j]
        b.index, b.detail, b.tip = j, nil, nil
        b:SetShown(row ~= nil)
        if row then paint(b, row, j)
        else b.name:SetText("") end
    end
end
local function people(c, s, rows, hint, pasted)
    c.empty:SetShown(#rows==0)
    c.empty:SetText(hint or "")
    showRows(c,rows,function(b,hit,i)
        b.detail = hit
        b.chosen:Hide()
        b.first:SetText(hit.lethal and T("致命","Fatal") or "#"..i)
        K.ink(b.first, hit.lethal and "red" or "muted")
        local label = F.displayName(s,hit.player)
        K.say(b.name,label,"text")
        if hit.player.class then K.classInk(b.name,hit.player) end
        K.say(b.value,F.fmt(hit.amount),"secondary")
        b.tip = label .. "  ·  " .. F.fmt(hit.amount)
        if not pasted then b.tip = b.tip .. "\n" .. T("查看承伤明细","View damage taken") end
        b.hover:SetAlpha(pasted and 0 or .07)
    end)
end
local function target(s,row)
    if not row.target then return T("未确认","Unknown") end
    return F.displayName(s,row.target) .. (row.applied and "" or " *")
end
local function time(t)
    local n = math.floor(t*10+.5)
    return F.time(n/10) .. "." .. (n%10)
end
function page.render(v, locked)
    local pull, imported = current(), v.imported
    local data = imported and v.data or nil
    if pull ~= v.pull and not imported then reset(v) end
    v.pull = pull
    local left, right = v.left, v.right
    K.choose(v.tabs,imported and 2 or 1)
    transfer.paint(v,locked,not imported)
    v.more:SetShown(not imported)
    v.intro:SetShown(not data)
    v.guide:SetShown(F.moduleEnabled("guide"))
    left.empty:Hide()
    if data then
        -- This clock belongs to the imported pull, even if a different fight
        -- is currently selected. It is never joined onto a meter session.
        left.title:SetText(T("最后凝视","Last fixate") .. "  ·  " .. data.clock .. "  /  " .. F.time(data.duration))
        left.note:SetText(string.format(T("%d 次引爆  ·  %d 次多人受伤","%d detonations  ·  %d multi-hit"), #data.rows, data.multi))
        v.note:SetText(T("左侧选择一次引爆，右侧查看实际受伤的成员。* 表示只记录到凝视施法。凝视目标不能单独证明团灭责任。",
            "Select a detonation to see who took damage. * means only the fixate cast was logged. A fixate alone does not establish fault."))
        showRows(left,data.rows,function(b,row,i)
            b.chosen:SetShown(i==v.selected)
            local n = #row.hits
            b.first:SetText(time(row.time))
            b.name:SetText(target(data,row))
            K.say(b.value,string.format(T("%d 人受伤","%d hit"), n),n>1 and "red" or "secondary")
            b.tip = "#"..row.id.."  ·  "..time(row.time).."  ·  "..target(data,row)
        end)
        local row = data.rows[v.selected]
        right.title:SetText(T("引爆","Detonation") .. "  #" .. row.id .. "  ·  " .. time(row.time))
        right.note:SetText(T("引爆伤害","Damage") .. "  " .. F.fmt(row.damage)
            .. "   ·   " .. T("未命中或抵抗","Missed or resisted") .. "  " .. row.misses)
        people(right,data,row.hits,T("未记录到玩家实际掉血","No logged player damage"),true)
        return
    end
    left.title:SetText(F.encounters[3349].name)
    left.note:SetText(F.zones["2981"].name .. "   ·   " .. T("荒野之灵","Wild Spirits"))
    showRows(left,{},nil)
    if imported then
        v.note:SetText(T("每只荒野之灵单独追踪。导入明细仅在当前会话保留，重载界面后清空，不会写入战报或发送到聊天频道。",
            "Each spirit is tracked separately. Imported details stay in memory only and are never written to a report or sent to chat."))
        right.title:SetText(T("最后凝视","Last fixate"))
        right.note:SetText(T("桌面端","Desktop app") .. "  ·  /fl spirits")
        people(right,nil,{},T("粘贴后可逐次查看引爆时间、最后凝视目标、受伤成员和伤害。桌面端默认使用匿名编号。",
            "Paste a report to see each detonation, final fixate, players hit and damage. Names are hidden by default on desktop."),true)
    else
        v.note:SetText(T("游戏统计能看到谁受到「引爆」伤害。要查每只荒野之灵最后在追谁，请导入桌面端的凝视明细。",
            "The game meter shows who took detonation damage. Import fixates from desktop to see whom each spirit was chasing."))
        local rows,total = F.spiritDamage(pull)
        right.title:SetText(T("本场承伤","Damage taken") .. "  ·  " .. (pull and F.time(pull.duration) or "—"))
        right.note:SetText(T("引爆伤害","Damage") .. "  " .. (#rows > 0 and F.fmt(total) or "—"))
        people(right,pull,rows,pull and T("本场统计没有可读取的引爆伤害。","No readable detonation damage in this pull.")
            or T("在「首领战记录」选择荒野之王，或直接导入桌面端明细。","Select a Wild King pull or import a desktop report."),false)
    end
end
