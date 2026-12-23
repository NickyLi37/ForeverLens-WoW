-- Character dressing room and Phase 1 shopping list. All recommendations
-- are static. Only the visible page may read the local player, out of combat.
local _, F = ...
if not F.active then return end
local K, T, B = F.kit, F.T, F.bis
local page, menu = {}, {}
F.pages.best, F.menus.classes = page, menu
local state = {class=1, spec=1, picked=1, mode="best"}
local myGear, talents = T("我的装备","My gear"), T("天赋","Talents")
local worn, empty = T("已装备","Equipped"), T("空","Empty")
local tryOn, reset = T("试穿","Try on"), T("还原","Reset")
local missing = T("无数据","No data")
local tryLater = T("暂时无法预览","Preview unavailable")
local talentNote = T("基础效果，实际数值受角色属性影响。","Base effects may scale with your character.")
local function className(c)
    return F.text(F.read(LOCALIZED_CLASS_NAMES_MALE, c.class)) or c.name
end
local function chooseClass(index, spec)
    state.class, state.spec, state.picked = index, spec or 1, 1
    state.prep, state.mode = nil, "best"
end
function F.showBest(gear)
    state.mode = gear and "gear" or "best"
    F.open("best")
end
function menu.create(root)
    local box = K.popover(root, 12, 78, 206, 296, F.closeMenu)
    box.buttons = {}
    for i, c in ipairs(B.classes) do
        local b = K.button(box, 4, 4+(i-1)*32, 198, 32, "", function()
            chooseClass(i)
            F.closeMenu()
            F.draw()
        end, nil, "plain")
        K.icon(b, 6, 5, 22):Unit(c)
        K.put(b.caption, b, 38, 0, 132, 32)
        b.caption:SetJustifyH("LEFT")
        b.check = K.glyph(b, "check", 171, 8, 16, "accent")
        box.buttons[i] = b
    end
    return box
end
function menu.render(box)
    for i, b in ipairs(box.buttons) do
        local c = B.classes[i]
        b.caption:SetText(className(c))
        b.caption:SetTextColor(K.classRGB(c))
        b.check:SetShown(i == state.class)
    end
end

-- One read per equipment or talent change. No inspect, unit names, saved
-- equipment, polling, or access to the group's loadouts.
local function points(tab)
    local api = C_SpecializationInfo
    if not api or not api.GetSpecializationInfo then return end
    local ok, id, _, _, _, _, _, score = pcall(api.GetSpecializationInfo, tab)
    if ok and (F.number(id) or 0) > 0 then return F.number(score) end
end
local function equippedData(id, icon, quality, raw)
    local data = {icon, quality}
    local label = raw and raw:match("h%[(.-)%]h")
    if F.gearIndex and not B.items[id] and not F.items[id] then
        local _, pos = F.gearIndex:find("\n" .. id .. "\t", 1, true)
        if pos then
            local level, color, name, numbers = F.gearIndex:match("^(%d+)\t(%d+)\t([^\t]+)\t([^\n]*)", pos+1)
            if level then
                data[8], data[2], label = tonumber(level), quality or tonumber(color), name
                local lines = {}
                for n in numbers:gmatch("%d+") do lines[#lines+1] = F.gearLabels[tonumber(n)] end
                data.facts = "\n" .. table.concat(lines, "\n")
            end
        end
    end
    data[F.locale == "zhCN" and 3 or F.locale == "zhTW" and 5 or F.locale == "enUS" and 4 or 6] = label
    return data
end
local function readPlayer(p)
    local ok, _, file = pcall(UnitClass, "player")
    local token = ok and F.text(file)
    local old = p.items
    p.player, p.points, p.items, p.ranks = nil, {}, {}, nil
    for i, c in ipairs(B.classes) do if c.class == token then p.player = i end end
    local main, high = 1, 0
    for tab = 1, 3 do
        local n = points(tab)
        p.points[tab] = n
        if n and n > high then high, main = n, tab end
    end
    p.playerSpec, p.unavailable = 1, {}
    if p.player then
        for i, s in ipairs(B.classes[p.player].specs) do
            if s.tab == main then p.playerSpec = i; break end
        end
    end
    if not state.initial then
        if p.player then state.class, state.spec = p.player, p.playerSpec end
        state.horde = F.text(F.call(UnitFactionGroup, "player")) == "Horde"
        state.initial = true
    end
    p.readable = type(GetInventoryItemID) == "function"
    for i, slot in ipairs(B.slots) do
        local ok, value = pcall(GetInventoryItemID, "player", slot[1])
        if not ok or issecretvalue and issecretvalue(value) then
            p.readable, p.unavailable[i] = false, true
        elseif F.number(value) and value > 0 then
            local id = value
            local raw = F.text(F.call(GetInventoryItemLink, "player", slot[1]))
            local link = raw and raw:match("item:[%d:%-]+")
            if link and tonumber(link:match("item:(%d+)")) ~= id then link = nil end
            local quality = F.number(F.call(GetInventoryItemQuality, "player", slot[1]))
            local icon = F.number(F.call(GetInventoryItemTexture, "player", slot[1]))
            local previous = old[i]
            local data = previous and previous.id == id and previous.link == link and previous.data
            p.items[i] = {id=id, link=link, data=data or equippedData(id, icon, quality, raw)}
        end
    end
    p.scanned = true
end
local function playerChanged(p)
    p.scanned, p.dressed = nil, nil
    if p.refresh or not p:IsVisible() or F.locked() then return end
    p.refresh = true
    C_Timer.After(.1, function()
        p.refresh = nil
        if p:IsVisible() then F.draw() end
    end)
end
local function readRanks(p, c)
    local api = C_SpecializationInfo
    if not api or not api.GetTalentInfo then return {} end
    local ranks = {}
    for tab, tree in ipairs(c.talents) do
        for i = 1, #tree.nodes do
            local node = F.call(api.GetTalentInfo, {specializationIndex=tab, talentIndex=i})
            local tier, col = F.number(F.read(node, "tier")), F.number(F.read(node, "column"))
            local n, max = F.number(F.read(node, "rank")), F.number(F.read(node, "maxRank"))
            if tier and col and n and max and n <= max then
                for _, target in ipairs(tree.nodes) do
                    if target.tier == tier and target.col == col and #target.ranks == max then
                        ranks[target.id] = n
                    end
                end
            end
        end
    end
    return ranks
end

-- A missing or restricted DressUpModel leaves the class crest in place.
-- Hold one model, reset it on a new visit, never spin it on an OnUpdate.
local visibleSlots = {[1]=true,[3]=true,[4]=true,[5]=true,[6]=true,[7]=true,
    [8]=true,[9]=true,[10]=true,[15]=true,[16]=true,[17]=true}
local function turn(p, step)
    if F.locked() or not p.ready then return end
    p.angle = ((p.angle or 0)+step*math.pi/4) % (math.pi*2)
    local m = p.model
    if m.SetRotation then F.call(m.SetRotation, m, p.angle, false)
    else F.call(m.SetFacing, m, p.angle) end
end
local function preview(p)
    if F.locked() or not p.ready then return end
    local m = p.model
    if p.tried then
        p.dressed, p.tried, p.failed = nil, nil, nil
    elseif p.active and visibleSlots[state.picked] and state.mode == "best" then
        local ok, result = pcall(m.TryOn, m, "item:" .. p.active)
        local code = F.plain(result)
        if ok and (code == nil or code == 0 or code == true) then
            p.tried, p.failed = p.active, nil
        else p.failed = p.active end
    end
    F.draw()
end
local function dress(p, locked, c, boss)
    if not locked and not p.dressed then
        if not p.created then
            p.created = true
            local ok, model = pcall(K.frame, "DressUpModel", p.stage, 0, 0, 202, 232)
            if ok then p.model = model end
        end
        local m = p.model
        if m then m:Show() end
        p.ready = m and F.call(m.SetUnit, m, "player", false, true) == true or false
        p.dressed, p.tried, p.failed, p.angle = true, nil, nil, 0
        if p.ready then F.call(m.Dress, m); turn(p, 0) end
    end
    local live = not locked and p.ready or false
    if p.model then p.model:SetShown(live) end
    p.badge:SetShown(not live)
    if boss then p.badge:Boss(boss) else p.badge:Unit(c) end
    p.badge:Resize(boss and 54 or 38, boss and 74 or 82, boss and 69 or 78)
    p.center:SetShown(not live)
    p.place:SetShown(not live)
    p.place:SetText(boss and boss.zone.name or c.specs[state.spec].name)
    p.center:SetText(locked and T("战斗中","In combat") or boss and boss.name or className(c))
    p.prev:SetShown(live)
    p.next:SetShown(live)
    p.look:SetShown(live and p.model.TryOn and state.mode == "best" and true or false)
    K.can(p.look, live and (p.tried or p.active and visibleSlots[state.picked]))
    K.say(p.look.caption, p.tried and reset or tryOn, p.tried and "gold" or "text")
    p.look.tip = p.tried and (p.names[p.tried] or "#" .. p.tried) or p.active and p.names[p.active]
end

local function createHero(p)
    local h = K.panel(p, 12, 54, 206, 423, "panel", "hair")
    p.hero = h
    p.header = K.elide(K.text(h, 12, 8, 118, 24, "", 16))
    p.progress = K.text(h, 132, 8, 62, 24, "", 15, "gold", "RIGHT")
    K.block(h, 12, 38, 182, 4, "line")
    p.bar = K.block(h, 12, 38, 182, 4, "gold", "ARTWORK")
    p.stage = K.frame("Frame", h, 2, 52, 202, 232)
    p.scene = K.scene(p.stage, 0, 0, 202, 232, .78)
    p.badge = K.icon(p.stage, 74, 69, 54)
    p.center = K.elide(K.text(p.stage, 4, 130, 194, 48, "", 14, "text", "CENTER", true))
    p.place = K.elide(K.text(h, 10, 286, 186, 26, "", 13, "gold", "CENTER"))
    p.prev = K.iconButton(h, 12, 286, 26, "prev", function() turn(p,-1) end, nil, "control")
    p.next = K.iconButton(h, 168, 286, 26, "next", function() turn(p,1) end, nil, "control")
    p.look = K.button(h, 44, 286, 118, 26, tryOn, function() preview(p) end, nil, "control")
    p.pointsLabel = K.elide(K.text(h, 8, 316, 190, 25, "", 12, "secondary", "CENTER"))
    K.line(h, 10, 343, 186)
    p.modes = {}
    for i, mode in ipairs({"best","gear","talents"}) do
        local b = K.button(h, i == 1 and 10 or 10+(i-2)*95, i == 1 and 351 or 383,
            i == 1 and 186 or 91, 28, "", function()
                state.mode = mode
                F.draw()
            end, nil, "control")
        K.elide(b.caption)
        b.title = i == 1 and T("毕业推荐","Best in slot") or i == 2 and myGear or talents
        b.tip = b.title
        p.modes[mode] = b
    end
end

local function createGrid(p, inspect, load)
    for i = 1, #B.slots do
        local y = (i-1)%9
        local row = K.button(p, i <= 9 and 228 or 522, 54+y*39, 286, 38, "", function()
            state.picked = i
            p.failed = nil
            F.draw()
        end)
        row.tipSide, row.loadDetails, row.summary = "ANCHOR_LEFT", load, true
        row:SetScript("OnEnter", inspect)
        row.side = K.block(row, 0, 0, 2, 38, "accent", "ARTWORK")
        row.icon = K.icon(row, 6, 4, 30)
        K.elide(row.caption)
        K.put(row.caption, row, 43, 1, 215, 18)
        K.font(row.caption, 13)
        row.caption:SetJustifyH("LEFT")
        row.caption:SetWordWrap(false)
        row.detail = K.elide(K.text(row, 43, 19, 236, 16, "", 12, "muted"))
        row.check = K.glyph(row, "check", 264, 4, 15, "green")
        p.rows[i] = row
    end
    p.note = K.button(p, 522, 54+8*39, 286, 38, "", nil, nil, "plain")
    K.elide(p.note.caption)
    p.note.caption:SetWordWrap(true)
    local foot = K.panel(p, 228, 413, 580, 64, "panel", "line")
    p.footer = foot
    p.name = K.elide(K.text(foot, 12, 2, 445, 20, "", 14))
    p.path = K.elide(K.text(foot, 12, 22, 445, 38, "", 12, "secondary", "LEFT", true))
    p.jump = K.button(foot, 470, 16, 98, 30, T("查看掉落","View loot"), function()
        if p.drop then F.openLoot("#" .. p.drop) end
    end, nil, "control")
    K.elide(p.jump.caption)
    K.ink(p.jump.caption, "gold")
end
local function talentGrid(p)
    local frame = K.frame("Frame", p, 228, 54, 580, 351)
    p.talentGrid, p.trees = frame, {}
    for tab = 1, 3 do
        local box = K.panel(frame, (tab-1)*196, 0, 188, 351, "panel", "line")
        box.title = K.elide(K.text(box, 6, 4, 176, 29, "", 14, "gold", "CENTER"))
        K.line(box, 9, 35, 170)
        box.nodes = {}
        for i = 1, 24 do
            local b = K.button(box, 0, 0, 38, 38, "", function(self)
                p.name:SetText(self.title)
                p.path:SetText(self.effect)
            end, nil, "plain")
            b.icon = K.icon(b, 2, 2, 34)
            b.rankBg = K.block(b, 17, 23, 22, 15, "ground", "OVERLAY", .95)
            b.rank = K.text(b, 17, 23, 22, 15, "", 12, "green", "CENTER")
            b.tipSide = "ANCHOR_LEFT"
            box.nodes[i] = b
        end
        p.trees[tab] = box
    end
end
local function showTalents(p, c, locked)
    if not p.talentGrid then talentGrid(p) end
    p.talentGrid:Show()
    local own = state.class == p.player
    if own and not p.ranks and not locked then p.ranks = readRanks(p, c) end
    local ranks = own and p.ranks or {}
    for tab, tree in ipairs(c.talents) do
        local box = p.trees[tab]
        local points = own and p.points[tab]
        box.title:SetText(tree.name .. (points and ("  ·  " .. points) or ""))
        K.ink(box.title, c.specs[state.spec].tab == tab and "gold" or "secondary")
        for i, b in ipairs(box.nodes) do
            local node = tree.nodes[i]
            b:SetShown(node ~= nil)
            if node then
                K.put(b, box, 9+(node.col-1)*44, 43+(node.tier-1)*43)
                local rank, max = ranks[node.id], #node.ranks
                b.icon:File(node.icon)
                b.icon.tex:SetDesaturated(rank == 0)
                K.fill(b.icon.edge, rank == max and "gold" or rank and rank > 0 and "green" or "line")
                b.rankBg:SetShown(rank ~= nil)
                K.say(b.rank, rank and tostring(rank) or "", rank == max and "gold" or rank == 0 and "muted" or "green")
                b.title = node.name .. (rank and "   " .. rank .. "/" .. max or "")
                b.effect = node.ranks[rank and rank > 0 and rank or 1]
                local also = rank and rank > 0 and rank < max and rank+1 or not rank and max > 1 and max
                b.tip = b.title .. "\n" .. T("等级 ","Rank ") .. (rank and rank > 0 and rank or 1)
                    .. "  ·  " .. b.effect
                    .. (also and "\n\n" .. T("等级 ","Rank ") .. also .. "  ·  " .. node.ranks[also] or "")
                    .. "\n\n" .. talentNote
            end
        end
    end
    p.name:SetText(className(c) .. "  ·  " .. talents)
    K.ink(p.name, "gold")
    p.path:SetText(talentNote)
end

function page.create(stage)
    local p = K.frame("Frame", stage, 0, 0, K.width, K.stage)
    F.ui.best = p
    local inspect, load = F.lootPane.prepare(p)
    p.events = CreateFrame("Frame", nil, p)
    p.events:SetScript("OnEvent", function() playerChanged(p) end)
    p.items, p.points, p.names, p.specs = {}, {}, {}, {}
    p.class = K.button(p, 12, 10, 206, 35, "", function() F.toggleMenu("classes") end, nil, "control")
    p.classIcon = K.icon(p.class, 6, 4, 27)
    K.put(p.class.caption, p.class, 44, 0, 131, 35)
    p.class.caption:SetJustifyH("LEFT")
    K.font(p.class.caption, 15)
    K.elide(p.class.caption)
    K.glyph(p.class, "caret", 179, 11, 13, "secondary")
    for i = 1, 4 do
        local b = K.button(p, 228+(i-1)*96, 10, 94, 35, "", function()
            state.spec, state.prep, state.picked = i, nil, 1
            if state.mode == "gear" then state.mode = "best" end
            F.draw()
        end, nil, "plain")
        b.line = K.block(b, 7, 33, 80, 2, "accent", "ARTWORK")
        K.elide(b.caption)
        K.font(b.caption, 13)
        p.specs[i] = b
    end
    p.phase = K.button(p, 618, 12, 94, 31, "", function()
        state.prep = not state.prep
        F.draw()
    end, nil, "control")
    p.faction = K.button(p, 718, 12, 90, 31, "", function()
        state.horde = not state.horde
        F.draw()
    end, nil, "control")
    K.elide(p.phase.caption)
    K.elide(p.faction.caption)
    createHero(p)
    createGrid(p, inspect, load)
    return p
end
function page.hide(p)
    F.lootPane.stop(p)
    if p.watching then
        p.events:UnregisterEvent("PLAYER_EQUIPMENT_CHANGED")
        p.events:UnregisterEvent("PLAYER_TALENT_UPDATE")
    end
    p.scanned, p.watching, p.dressed = nil, nil, nil
end

local function fillRow(p, b, i, id, equipped, mine, locked)
    local slot = B.slots[i][2]
    local pick, gear = i == state.picked, p.items[i]
    b.itemLink, b.origin, b.facts = nil, nil, nil
    b.side:SetShown(pick)
    K.fill(b.bg, pick and "pick" or i%2 == 1 and "panel" or "surface")
    b.check:SetShown(equipped)
    b.icon:SetShown(id > 0)
    b.itemID = id > 0 and id or nil
    local name, tone, level = empty, "faint", nil
    if id > 0 then
        local info = B.items[id]
        local data = F.items[id] or info or gear and gear.data
        local label, icon, color, readable = F.lootPane.read(p, id, data, locked)
        name, tone = label or info and info[4] or "#" .. id, color
        p.names[id] = name
        level = info and info.level or data and data[8]
        b.inspect, b.itemLink = readable, mine and gear and gear.link or nil
        b.origin, b.facts = info and info.path, data and data.facts
        b.icon:File(icon)
        K.fill(b.icon.edge, tone)
        b.tip = name .. "  ·  #" .. id .. (level and level > 0 and "  ·  " .. T("物品等级 ","iLvl ") .. level or "")
        local detail = info and info.source or ("#" .. id)
        K.say(b.detail, slot .. "  ·  " .. detail, equipped and "green" or "muted")
        if pick then
            p.active = id
            p.drop = info and info.drop or F.items[id] and id
            p.path:SetText(b.origin or slot .. "  ·  #" .. id)
        end
    else
        b.tip, b.inspect = nil, nil
        if mine and (not p.unavailable or p.unavailable[i]) then name = missing end
        if i == 16 and not mine then name = T("双手武器占用","Two-handed weapon") end
        K.say(b.detail, slot, "muted")
        if pick then p.path:SetText(slot) end
    end
    K.say(b.caption, name, tone)
    if pick then
        K.say(p.name, name .. (level and level > 0 and "  ·  " .. level or ""), tone)
    end
end
function page.render(p, locked)
    if locked then p.scanned, p.dressed = nil, nil
    elseif not p.scanned then
        if not p.watching then
            pcall(p.events.RegisterEvent, p.events, "PLAYER_EQUIPMENT_CHANGED")
            pcall(p.events.RegisterEvent, p.events, "PLAYER_TALENT_UPDATE")
            p.watching = true
        end
        readPlayer(p)
    end
    F.lootPane.language(p)
    if state.mode == "gear" and p.player and state.class ~= p.player then
        state.class, state.spec, state.prep = p.player, p.playerSpec, nil
    end
    local c = B.classes[state.class]
    local set = c.specs[state.spec]
    local prep = set.prep and state.prep
    local ids = prep and set.prep or set.ids
    local mine, tree = state.mode == "gear", state.mode == "talents"
    if p.group ~= ids or p.mode ~= state.mode or p.horde ~= state.horde then
        F.lootPane.stop(p)
        p.group, p.mode, p.horde = ids, state.mode, state.horde
        p.dressed = nil
    end
    p.classIcon:Unit(c)
    p.class.caption:SetText(className(c))
    p.class.caption:SetTextColor(K.classRGB(c))
    local width = math.floor(384/#c.specs)
    for i, b in ipairs(p.specs) do
        local spec = c.specs[i]
        b:SetShown(spec ~= nil)
        if spec then
            K.put(b, p, 228+(i-1)*width, 10)
            K.resize(b, width-2, 35)
            b.caption:SetWidth(width-10)
            b.line:SetWidth(width-16)
            K.say(b.caption, spec.name, i == state.spec and "text" or "muted")
            b.line:SetShown(i == state.spec)
            b.tip = spec.name .. "\n" .. spec.note
        end
    end
    K.say(p.faction.caption, state.horde and T("部落","Horde") or T("联盟","Alliance"), state.horde and "red" or "power")
    K.say(p.phase.caption, prep and T("团本前","Pre-raid") or "P" .. B.phase, "gold")
    p.phase.tip = set.prep and ("P" .. B.phase .. "  /  " .. T("团本前","Pre-raid")) or nil
    K.can(p.phase, set.prep and not mine and not tree)
    if not set.prep and not mine and not tree then p.phase:SetAlpha(1) end
    K.can(p.faction, not mine and not tree)
    for mode, b in pairs(p.modes) do
        local on = mode == state.mode
        K.fill(b.bg, on and "pick" or "surface")
        K.edgeInk(b, on and "accent" or "line")
        K.say(b.caption, b.title, on and "accent" or "secondary")
    end
    local compare = p.player == state.class and p.readable
    local total, count, wornIds = 0, 0, {}
    for _, v in pairs(p.items) do wornIds[v.id] = (wornIds[v.id] or 0)+1 end
    p.active, p.drop = nil, nil
    for i, id in ipairs(ids) do
        if state.horde then id = B.horde[id] or id end
        local owned = compare and (wornIds[id] or 0) > 0 or false
        if id > 0 then total = total+1 end
        if owned then
            wornIds[id], count = wornIds[id]-1, count+1
        end
        local b = p.rows[i]
        b:SetShown(not tree)
        if not tree then
            if mine then id = p.items[i] and p.items[i].id or 0 end
            fillRow(p, b, i, id, owned and not mine, mine, locked)
        end
    end
    if tree then showTalents(p, c, locked)
    elseif p.talentGrid then p.talentGrid:Hide() end
    p.jump:SetShown(p.drop and true or false)
    p.path:SetWidth(p.drop and 446 or 556)
    p.note:SetShown(not tree)
    p.note.tip = mine and (locked and tryLater or myGear) or set.note
    K.say(p.note.caption, p.note.tip, "secondary")
    K.say(p.header, compare and worn or set.name, "text")
    p.progress:SetText(compare and count .. " / " .. total or "BiS")
    p.bar:SetShown(compare and count > 0 or false)
    if count > 0 then p.bar:SetWidth(182*count/total) end
    local from = B.items[p.active]
    local boss = from and F.encounters[from.boss]
    K.paintScene(p.scene, boss and boss.zone or F.raids[1])
    dress(p, locked, c, boss)
    local points = p.points
    local text = state.class == p.player and points[1] and points[2] and points[3] and talents .. "  ·  " .. table.concat(points, " / ")
    if p.failed and p.failed == p.active then text = tryLater
    elseif p.tried then text = tryOn .. "  ·  " .. (p.names[p.tried] or "#" .. p.tried)
    elseif not text and p.active then text = "#" .. p.active end
    p.pointsLabel:SetText(text or set.name)
end
