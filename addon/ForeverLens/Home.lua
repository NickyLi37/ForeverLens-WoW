-- The instance directory uses only the base addon's catalogue and scenery.
-- Never load the journal or open a meter segment to paint a tile.
local _, F = ...
if not F.active then return end
local T, K = F.T, F.kit
local page = {title=T("首页","Home"), lists=true}
F.pages.home = page

local raidSize = {["3052"]=10, ["2981"]=20, ["249"]=40}
local first = {"329", "229", "229-upper", "289", "3001", "2974"}
local dungeons = {}
for _, zone in pairs(F.zones) do
    if not zone.raid then dungeons[#dungeons+1] = zone end
end
table.sort(dungeons, function(a, b) return a.key < b.key end)
local columns, perPage, gap = 3, 6, 8
local width = (K.width-2*gap)/columns
local pages = math.ceil(#dungeons/perPage)
local function book()
    if F.moduleEnabled("guide") then return "guide", T("首领攻略","Boss guides") end
    if F.moduleEnabled("loot") then return "loot", T("掉落图鉴","Loot journal") end
end
-- One bar per distinct boss, irrespective of resets, repeat kills or the
-- length of the meter. Keep unlisted encounters out of the denominator.
local function directory(bosses, here)
    local index, order, seen = {}, {}, {}
    local function push(zone)
        if zone and not zone.raid and not seen[zone] then
            seen[zone], order[#order+1] = true, zone
        end
    end
    push(here)
    for _, b in ipairs(bosses) do
        local z = b.zone
        if z then
            push(z)
            local card = index[z] or {pulls=0, kills=0, slots={}}
            index[z] = card
            card.pulls = card.pulls+#b.fights
            if b.boss and card.slots[b.boss] ~= "kill" then
                if b.kill then card.kills = card.kills+1 end
                card.slots[b.boss] = b.kill and "kill" or b.wiped and "wipe" or "seen"
            end
        end
    end
    for _, key in ipairs(first) do push(F.zones[key]) end
    for _, zone in ipairs(dungeons) do push(zone) end
    return index, order
end
local function visit(b)
    if b.progress then F.showFights(b.zone)
    elseif b.book then F.browse(b.book, nil, b.zone) end
end
-- Raid covers have room for a group size and a progress track. Shorter
-- dungeon covers keep the name and the next action against the shaded edge.
local function tile(parent, x, y, h, large)
    local b = K.button(parent, x, y, width, h, "", visit, nil, "plain")
    b.plate = K.paintCard(b, 0, 0, width, h, "artBed", "line", 4)
    b.large = large
    -- One unbroken image avoids seams at fractional UI scales. Shade the
    -- caption edge separately to keep bright skies away from the lettering.
    b.scene = K.scene(b, 1, 1, width-2, h-2, 1, true, "artBed", {{0, 1}, {1, 1}}, large and h-14 or 36)
    local veil = K.block(b, 1, 1, width-2, h-2, nil, "ARTWORK")
    if veil.SetDrawLayer then veil:SetDrawLayer("ARTWORK", -5) end
    K.fade(veil, "artBed", large and .38 or .87, large and 0 or .19)
    local yName = large and h-63 or 10
    b.name = K.elide(K.text(b, 13, yName, width-46, 24, "", large and 18 or 15, "artTitle"))
    b.note = K.elide(K.text(b, 13, yName+26, width-46, 18, "", 12, "artNote"))
    b.arrow = K.glyph(b, "arrow", width-30, yName+6, 16, "artTitle")
    if large then
        b.chip = K.round(b, 12, 11, 56, 21, "artBed", "ARTWORK", .85)
        b.players = K.text(b, 12, 11, 56, 21, "", 12, "artTitle", "CENTER")
        b.track = {}
        for i = 1, 13 do b.track[i] = K.block(b, 0, h-12, 1, 3, "artTrack", "ARTWORK") end
    end
    return b
end
local function paintTile(b, zone, data, view, label)
    b:SetShown(zone ~= nil)
    if not zone then return end
    b.zone, b.progress, b.book = zone, data, view
    b:SetEnabled(data ~= nil or view ~= nil)
    b.arrow:SetShown(b:IsEnabled())
    K.reglyph(b.arrow, data and "arrow" or "next")
    K.tint(b.arrow, data and "artGold" or "artNote")
    b.name:SetText(zone.name)
    local total = #zone.bosses
    local action = data and T("首领战记录","Boss fights") or label
    local note = string.format(T("%d 个首领","Bosses: %d"), total)
    if data then
        note = string.format(T("已击杀 %d / %d","Defeated %d / %d"), data.kills, total)
            .. "  ·  " .. string.format(T("开怪 %d 次","Attempts: %d"), data.pulls)
    end
    K.say(b.note, note, data and "artGold" or "artNote")
    b.tip = zone.name .. "\n" .. note .. (action and "\n" .. action or "")
    if b.large then
        local size = raidSize[zone.key] or 5
        local text = string.format(T("%d 人","%d-player"), size)
        local span = K.measure(text, 12)+15
        b.chip:SetWidth(span)
        b.players:SetWidth(span)
        b.players:SetText(text)
        local n = math.min(total, #b.track)
        for i, mark in ipairs(b.track) do
            mark:SetShown(data ~= nil and i <= n)
            if data and i <= n then
                local x = math.floor((width-24)*(i-1)/n)
                local status = data.slots[zone.bosses[i]]
                K.put(mark, b, 13+x, b:GetHeight()-12, math.floor((width-24)*i/n)-x-2, 3)
                K.fill(mark, status == "kill" and "artGold" or status == "wipe" and "artWipe" or status and "artSeen" or "artTrack")
            end
        end
    end
    if b.texture ~= zone.texture then
        b.texture = zone.texture
        K.paintScene(b.scene, zone)
    end
end
local function heading(v, y, icon, name)
    K.glyph(v, icon, 0, y+3, 18, "gold")
    return K.text(v, 26, y, 450, 24, name, 16)
end
local function turn(v, delta)
    local to = math.max(1, math.min(pages, v.number+delta))
    if v.number ~= to then v.number = to; F.draw() end
end
local function press(b) if b:IsEnabled() and b.run then b.run(b) end end
local function action(b, x, y, label, run, enabled)
    local span = K.measure(label, 12)+28
    K.put(b, b:GetParent(), x, y)
    K.resize(b, span, 28)
    K.put(b.caption, b, 4, 0, span-8, 28)
    b.caption:SetText(label)
    b.run = run
    K.can(b, enabled ~= false)
    return x+span+8
end
local function intro() F.pages.intro.open(true) end
local function settings() F.open("settings") end
local function desktop() F.toggleMenu("desktop") end
local function home() F.show("home") end
local function fights() F.showFights() end
local function latest(b) F.openFight(b.index) end
local function details(b) F.showFights(b.zone) end
local function guide(b) F.browse(b.book, nil, b.zone) end

function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    local hero = K.card(v, 0, 0, K.width, 122, "panel", "hair")
    v.hero = hero
    hero.scene = K.scene(hero, 246, 1, 573, 120, 1, true, "panel",
        {{0, 0}, {.23, .1}, {.62, .95}, {1, 1}, corner=true}, 30)
    hero.title = K.elide(K.text(hero, 20, 11, 510, 34, "", 24))
    hero.badge = K.pill(hero, 0, 19, 20)
    hero.note = K.elide(K.text(hero, 20, 47, 535, 19, "", 12, "secondary"))
    hero.main = K.primary(K.button(hero, 20, 78, 100, 28, "", press, nil, "control"))
    hero.more = K.button(hero, 20, 78, 100, 28, "", press, nil, "control")
    heading(v, 134, "swords", T("团队副本","Raids"))
    v.raids, v.tiles, v.number = {}, {}, 1
    for i = 1, columns do v.raids[i] = tile(v, (i-1)*(width+gap), 165, 128, true) end
    heading(v, 305, "target", T("五人地下城","Dungeons"))
    v.next = K.iconButton(v, K.width-22, 306, 22, "next", function() turn(v, 1) end, T("下一页","Next page"))
    v.prev = K.iconButton(v, K.width-104, 306, 22, "prev", function() turn(v, -1) end, T("上一页","Previous page"))
    v.count = K.text(v, K.width-80, 306, 56, 22, "", 12, "muted", "CENTER")
    v.grid = K.frame("Frame", v, 0, 336, K.width, 151)
    K.wheel(v.grid, function(delta) turn(v, delta) end)
    for i = 1, perPage do
        local b = tile(v.grid, (i-1)%columns*(width+gap), math.floor((i-1)/columns)*81, 70)
        v.tiles[i] = b
    end
    return v
end

local explain = T("五人本或团本的首领战结束后，脱战就能查看战报。","After a dungeon or raid boss fight, leave combat to see your report.")
local sample = T("看示例战报","See a sample report")
local all = T("首领战记录","Boss fights")
local function banner(h, newest, here, view, label, locked)
    local a = newest and newest.fights[#newest.fights]
    local zone = newest and newest.zone
    local title, note, scene = T("你的副本战报","Your boss reports"), explain, F.zones["2959"]
    local primary, run, enabled = sample, F.showDemo, not locked
    local secondary, more = T("记录设置","Logging settings"), settings
    local result, tone = "", "muted"
    if a then
        title, scene = newest.name, zone or scene
        local r, parts = a.r, {}
        result, tone = F.outcome(r)
        parts[1] = T("最近一战","Latest fight")
        if zone then parts[#parts+1] = zone.name end
        if r.at then parts[#parts+1] = r.at end
        if a.count then parts[#parts+1] = string.format(T("第 %d 次","Attempt %d"), a.count) end
        if r.length then parts[#parts+1] = string.format(T("用时 %s","Length %s"), F.time(r.length)) end
        note = table.concat(parts, "  ·  ")
        h.main.index, h.main.zone = a.index, zone
        local item = a.index and F.history[a.index]
        if item and item.id and F.canOpenFight(item) then
            primary, run, secondary, more = T("查看战报","View report"), latest, all, fights
        else
            primary, run, enabled = all, details, true
            if item and not locked then
                secondary, more = T("刷新统计","Refresh"), F.head.reload
            else
                secondary, more = T("日志与桌面端","Logs and desktop app"), desktop
            end
        end
    elseif F.hint and not locked then
        title, note = T("读不到伤害统计","Damage meter unavailable"), F.hint
        primary, run, secondary, more = T("刷新统计","Refresh"), F.head.reload, sample, F.showDemo
    elseif here then
        title, scene = here.name, here
        if view then
            h.main.zone, h.main.book = here, view
            primary, run, enabled = label, guide, true
        end
    end
    if locked and not a then
        title, note = T("战斗中","In combat"), T("战斗中没有数字，脱战后更新","No numbers during combat. They update right after.")
    end
    h.badge:SetShown(result ~= "")
    local span = result ~= "" and K.paintPill(h.badge, result, tone)+10 or 0
    local w = math.min(500-span, K.measure(title, 24)+4)
    h.title:SetWidth(w)
    h.title:SetText(title)
    K.put(h.badge, h, 20+w+8, 19)
    h.note:SetText(note)
    K.paintScene(h.scene, scene)
    local x = action(h.main, 20, 78, primary, run, enabled)
    action(h.more, x, 78, secondary, more)
end
function page.render(v, locked)
    local here, groups = locked and v.here or F.instFor(), F.bossGroups()
    local index, order = directory(groups, here)
    local view, label = book()
    -- In a new instance, lead with its guide until its first boss.
    -- Outside, the most recent encounter is always the way back in.
    local newest = groups[1]
    if here and newest and newest.zone ~= here then
        newest = nil
        for _, b in ipairs(groups) do
            if b.zone == here then newest = b; break end
        end
    end
    banner(v.hero, newest, here, view, label, locked)
    for i, b in ipairs(v.raids) do
        local zone = F.raids[i]
        paintTile(b, zone, index[zone], view, label)
    end
    if v.here ~= here then v.number, v.here = 1, here end
    v.count:SetText(v.number .. " / " .. pages)
    K.can(v.prev, v.number > 1)
    K.can(v.next, v.number < pages)
    for i, b in ipairs(v.tiles) do
        local zone = order[(v.number-1)*perPage+i]
        paintTile(b, zone, index[zone], view, label)
    end
end

-- Keep empty results in context. A filter can be cleared in one click.
-- A player without any attempts can try a report or open a real instance.
function page.empty(parent)
    local v = K.frame("Frame", parent, 0, 36, K.width, K.stage-36)
    local hero = K.card(v, 0, 0, K.width, 236, "panel", "hair")
    v.scene = K.scene(hero, 253, 1, 566, 234, 1, true, "panel",
        {{0, 0}, {.27, .1}, {.75, 1}, {1, 1}, corner=true}, 65)
    v.disc = K.round(hero, 24, 25, 40, 40, "surface", "BORDER", 1, "dot")
    v.icon = K.glyph(hero, "swords", 34, 35, 20, "gold")
    v.title = K.elide(K.text(hero, 24, 77, 510, 36, "", 24))
    v.note = K.text(hero, 24, 116, 435, 39, "", 12, "secondary", "LEFT", true)
    v.main = K.primary(K.button(hero, 24, 179, 100, 28, "", press, nil, "control"))
    v.more = K.button(hero, 24, 179, 100, 28, "", press, nil, "control")
    v.label = heading(v, 256, "library", "")
    v.home = K.link(v, 0, 257, 22, T("首页","Home"), home)
    K.put(v.home, v, K.width-v.home:GetWidth(), 257)
    v.tiles = {}
    for i = 1, columns do v.tiles[i] = tile(v, (i-1)*(width+gap), 291, 158, true) end
    return v
end
local blanks = {T("还没有首领战记录","No boss fights yet"), T("还没有团本记录","No raid fights yet"),
    T("还没有五人本记录","No dungeon fights yet"), T("没有未击杀的场次","No wipes")}
function page.paintEmpty(v, bosses, mode, locked)
    local filtered, here = #bosses > 0, F.instFor()
    local index, order = directory(bosses, here)
    local view, label = book()
    local dungeon = mode == 3 or mode == 1 and here and not here.raid
    local zones = dungeon and order or F.raids
    local title, note = blanks[mode], explain
    local primary, run, enabled = sample, F.showDemo, not locked
    local secondary, more = T("使用介绍","Introduction"), intro
    if filtered then
        note = T("切换到「全部」，查看其他首领战。","Switch to All to see your other boss fights.")
        primary, run, enabled = T("显示全部","Show all"), fights, true
    elseif locked then
        note = T("战斗中没有数字，脱战后更新","No numbers during combat. They update right after.")
    elseif F.hint then
        title, note = T("读不到伤害统计","Damage meter unavailable"), F.hint
        primary, run, secondary, more = T("刷新统计","Refresh"), F.head.reload, sample, F.showDemo
    end
    v.title:SetText(title)
    v.note:SetText(note)
    if v.note.SetMaxLines then v.note:SetMaxLines(2) end
    K.reglyph(v.icon, F.hint and "alert" or filtered and "list" or "swords")
    if here and (mode == 2 and not here.raid or mode == 3 and here.raid) then here = nil end
    K.paintScene(v.scene, here or mode == 2 and F.raids[2] or F.zones["2974"])
    local x = action(v.main, 24, 179, primary, run, enabled)
    action(v.more, x, 179, secondary, more)
    v.label:SetText(dungeon and T("五人地下城","Dungeons") or T("团队副本","Raids"))
    for i, b in ipairs(v.tiles) do
        local zone = zones[i]
        paintTile(b, zone, index[zone], view, label)
    end
end
