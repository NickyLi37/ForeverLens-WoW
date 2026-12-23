-- Character dressing room and Phase 1 shopping list. All recommendations
-- are static. Only the visible page may read the local player, out of combat.
local _, F = ...
if not F.active then return end
local K, T, B = F.kit, F.T, F.bis
local page, menu = {}, {}
F.pages.best, F.menus.classes = page, menu
local state = {class=1, spec=1, picked=1, mode="best"}
local talents = T("天赋","Talents")
local worn, empty = T("已装备","Equipped"), T("空","Empty")
local idle, combat = T("普通待机","Idle"), T("战斗待机","Combat ready")
local tryLater = T("暂时无法预览","Preview unavailable")
local function className(c)
    return F.text(F.read(LOCALIZED_CLASS_NAMES_MALE, c.class)) or c.name
end
local function chooseClass(index, spec)
    state.class, state.spec, state.picked = index, spec or 1, 1
    state.prep = nil
end
function F.bestMode(mode)
    if not mode then return state.mode end
    state.mode = mode
    F.show("best")
end
function F.showBest(mode)
    state.mode = mode == "talents" and "talents" or "best"
    F.open("best")
end
function menu.create(root)
    local box = K.popover(root, 0, 70, 206, 296, F.closeMenu)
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
    p.player, p.points, p.items = nil, {}, {}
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
    p.scanned, p.dressed, p.pending, p.loading = nil, nil, nil, nil
    if p.refresh or not p:IsVisible() or F.locked() then return end
    p.refresh = true
    C_Timer.After(.1, function()
        p.refresh = nil
        if p:IsVisible() then F.draw() end
    end)
end
-- A single native dressing room, owned by this page. Only mouse drags
-- install an OnUpdate. No unit or appearance calls run during combat.
-- Melee and ranged weapons share a grip. The ranged column on these
-- three classes contains a relic, which has no visible appearance.
local visibleSlots = {1, 3, 4, 5, 6, 7, 8, 9, 10, 15, 16}
local rangedSlots = {1, 3, 4, 5, 6, 7, 8, 9, 10, 17}
local relic = {PALADIN=true, DRUID=true, SHAMAN=true}
local wearable, hands = {}, {[15]="MAINHANDSLOT", [16]="SECONDARYHANDSLOT"}
for _, i in ipairs(visibleSlots) do wearable[i] = true end
local function visible(i)
    return wearable[i] or i == 17 and not relic[B.classes[state.class].class]
end
local myCharacter = T("我的角色","My character")
local artOnly = T("职业立绘","Class art")
local rotateTip = T("拖动旋转，滚轮缩放，右键复位","Drag to rotate, scroll to zoom, right-click to reset")
local function position(p)
    if F.locked() or not p.ready then return end
    local m = p.model
    if m.SetRotation then F.call(m.SetRotation, m, p.angle, false)
    else F.call(m.SetFacing, m, p.angle) end
end
local function turn(p, step)
    if F.locked() or not p.ready then return end
    p.angle = (p.angle+step*math.pi/4) % (math.pi*2)
    position(p)
end
local function zoom(p, step)
    if F.locked() or not p.ready then return end
    p.distance = step and math.max(.55, math.min(1.45, p.distance-step*.09)) or 1
    F.call(p.model.SetCamDistanceScale, p.model, p.distance)
end
local function modelFrame(p)
    local m
    for _, kind in ipairs({"DressUpModel", "PlayerModel"}) do
        local ok, frame = pcall(K.frame, kind, p.stage, 1, 1, 302, 278)
        if ok and frame then
            frame:Hide()
            if frame.SetUnit then m = frame; break end
        end
    end
    if not m then return end
    local function stopDrag()
        m:SetScript("OnUpdate", nil)
    end
    m:EnableMouse(true)
    m:SetScript("OnHide", stopDrag)
    m:SetScript("OnMouseUp", stopDrag)
    m:SetScript("OnMouseDown", function(_, button)
        if F.locked() or not p.ready then return end
        if button == "RightButton" then
            stopDrag()
            p.angle = 0
            position(p)
            zoom(p)
        elseif button == "LeftButton" then
            local x, angle = F.number(F.call(GetCursorPosition)), p.angle
            local scale = F.number(F.call(m.GetEffectiveScale, m)) or 1
            if not x or scale == 0 then return end
            m:SetScript("OnUpdate", function()
                if F.locked() or not p.ready or not m:IsVisible() then stopDrag(); return end
                local at = F.number(F.call(GetCursorPosition))
                if not at then stopDrag(); return end
                p.angle = (angle+(at-x)/scale*.022) % (2*math.pi)
                position(p)
            end)
        end
    end)
    if m.SetCamDistanceScale then
        m:EnableMouseWheel(true)
        m:SetScript("OnMouseWheel", function(_, step) zoom(p, step) end)
    end
    return m
end
local function restore(p)
    p.stance, p.outfit, p.pending, p.failed, p.partial = nil, nil, nil, nil, nil
    p.dressed, p.ready, p.loading = nil, false, nil
    p.previewed, p.ranged = nil, nil
end

-- Stand and Ready are looping client sequences. Change them only when
-- the model, weapon or stance changes so a panel redraw never restarts a loop.
local function pose(p)
    local m = p.model
    if not p.ready or p.pending or not m.SetAnimation or F.locked() then return end
    local item = B.items[p.rows[p.ranged and 17 or 15].itemID]
    local id = p.combat and (item and item.stance or 25) or 0
    if id ~= 0 and F.call(m.HasAnimation, m, id) == false then id = 25 end
    if id == 25 and F.call(m.HasAnimation, m, id) == false then id = 0 end
    if id == p.stance then return end
    if pcall(m.SetAnimation, m, id) then p.stance = id end
end

-- An appearance can be pending even after the item name is cached.
-- Retry only pending slots, for a bounded time, and discard stale callbacks.
local function tryItems(p, request, drawing)
    if p.pending ~= request or F.locked() or not p.ready or not p:IsVisible() then return end
    local waiting = {}
    for _, i in ipairs(request.slots) do
        local row = p.rows[i]
        local id = row.itemID
        if id then
            local ok, result = pcall(p.model.TryOn, p.model, "item:" .. id, hands[i])
            if ok and not (issecretvalue and issecretvalue(result)) then
                if result == nil or result == 0 or result == true then
                    request.count = request.count+1
                    if hands[i] or i == 17 then F.call(p.model.SetSheathed, p.model, false) end
                elseif result == 3 and request.round < 5 then
                    waiting[#waiting+1] = i
                    if request.round == 0 and row.loadDetails then row:loadDetails() end
                else request.failed = true end
            else request.failed = true end
        end
    end
    if #waiting > 0 then
        request.slots, request.round = waiting, request.round+1
        C_Timer.After(.25*request.round, function() tryItems(p, request) end)
    else
        p.pending = nil
        if request.count == 0 then
            p.failed = true
            F.call(p.model.Dress, p.model)
            F.call(p.model.SetSheathed, p.model, true)
        else p.outfit, p.partial = true, request.failed end
    end
    if not drawing then F.draw() end
end

local function fit(p)
    local m = p.model
    p.previewed, p.stance = true, nil
    p.ranged = state.picked == 17 and visible(17) or false
    if m.Undress then
        F.call(m.Undress, m)
    elseif p.outfit or p.pending then
        F.call(m.Dress, m)
    end
    p.outfit, p.failed, p.partial = nil, nil, nil
    local request = {count=0, round=0, slots=p.ranged and rangedSlots or visibleSlots}
    p.pending = request
    tryItems(p, request, true)
end

-- A successful SetUnit does not guarantee that the geometry is on hand.
-- Leave the painting visible until the client confirms it. A request belongs
-- to one visit, so it cannot resurrect a hidden frame or an old spec.
local function readyModel(p, request)
    if p.loading ~= request or not p:IsVisible() or F.locked() then return end
    local m = p.model
    if not request.bound then
        request.bound = F.call(m.SetUnit, m, "player", false, true) == true
        if request.bound then F.call(m.Dress, m) end
    end
    if request.bound and F.call(m.IsGeoReady, m) ~= false then
        p.ready, p.loading = true, nil
        F.call(m.SetSheathed, m, true)
        position(p)
        F.call(m.SetCamDistanceScale, m, p.distance)
    elseif request.step < 5 then
        request.step = request.step+1
        C_Timer.After(.1*request.step^2, function()
            if p.loading ~= request or not p:IsVisible() or F.locked() then return end
            readyModel(p, request)
            if not p.loading then F.draw() end
        end)
    else
        p.loading = nil
    end
end

local function dress(p, locked, c, set)
    if not locked and not p.dressed then
        restore(p)
        if not p.created then
            p.created, p.model = true, modelFrame(p)
        end
        p.dressed, p.angle, p.distance = true, p.angle or 0, p.distance or 1
        if p.model then
            p.model:Show()
            p.loading = {step=0}
            readyModel(p, p.loading)
        end
    end
    local live = not locked and p.ready or false
    local canTry = live and p.model.TryOn and state.mode == "best" or false
    if canTry then
        local ranged = state.picked == 17 and visible(17) or false
        local whole = p.outfit or p.pending
        if not p.previewed or (whole and p.ranged ~= ranged) then
            fit(p)
        end
    end
    -- A cold client can return DataPending for all pieces. Keep the model
    -- in the scene to load it, but never show the intermediate undressed frame.
    local waiting = p.pending
    local shown = live and not waiting
    if p.model then
        p.model:SetShown(live or p.loading ~= nil)
        if not locked then
            p.model:SetAlpha(shown and 1 or 0)
            p.model:EnableMouse(shown)
        end
    end
    if p.art ~= set.art then
        p.art = set.art
        p.scene:SetTexture(set.art)
        p.banner:SetTexture(set.art)
        p.banner:SetGradient("HORIZONTAL", CreateColor(1,1,1,0), CreateColor(1,1,1,1))
        local top = math.max(.01, set.focus-.125)
        p.banner:SetTexCoord(.01, .99, top, top+.25)
        -- Keep the painted figure in the banner; the center of the
        -- painting makes a quiet backdrop behind the live player.
        p.scene:SetTexCoord(.085, .627, .01, .99)
        p.figure:SetTexture(F.art .. "Hero" .. state.class)
    end
    local room = F.ui.artRoom
    p.banner:SetShown(not locked and room >= 360)
    p.shade:SetShown(not locked and room >= 360)
    if p.room ~= room then
        p.room = room
        K.put(p.banner, p, room-360, 1-K.top)
        K.put(p.shade, p, room-28, 1-K.top)
    end
    p.figure:SetShown(not shown)
    p.liveLabel:SetShown(shown)
    p.liveText:SetText(p.partial and T("部分装备","Partial set") or p.outfit and "BiS · 3D" or p.pending and "…" or myCharacter)
    p.badge:SetShown(not live)
    p.badge:Unit(c)
    p.center:SetShown(not live)
    p.center:SetText(className(c) .. "  ·  " .. set.name)
    p.place:SetShown(not live)
    p.place:SetText(locked and T("战斗中","In combat") or p.loading and T("加载外观中","Loading appearance") or artOnly)
    p.prev:SetShown(live)
    p.next:SetShown(live)
    local animate = live and p.model.SetAnimation ~= nil
    p.hint:SetShown(live and not animate)
    p.hint.tip = rotateTip
    if animate then pose(p) end
    for i, b in ipairs(p.poses) do
        b:SetShown(animate)
        K.can(b, animate and not waiting)
        local selected = i == (p.stance and p.stance ~= 0 and 2 or 1)
        K.fill(b.bg, selected and "accent" or "panel")
        K.ink(b.caption, selected and "onAccent" or "text")
    end
end

local function createHero(p)
    -- The narrow page header uses the same hand-framed crop as desktop.
    p.banner = K.block(p, 156, 1-K.top, 360, 45)
    p.shade = K.block(p, 488, 1-K.top, 28, 45, nil, "BORDER")
    K.fade(p.shade, "ground", 0, 1)
    local h = K.card(p, 258, 46, 304, 317)
    p.hero = h
    p.stage = K.frame("Frame", h, 0, 0, 304, 280)
    p.scene = K.block(p.stage, 1, 1, 302, 278)
    local vignette = K.block(p.stage, 1, 175, 302, 104, nil, "BORDER")
    vignette:SetColorTexture(1, 1, 1, 1)
    vignette:SetGradient("VERTICAL", CreateColor(0,0,0,.54), CreateColor(0,0,0,0))
    p.figure = K.block(p.stage, 21, 7, 262, 262, nil, "ARTWORK")
    p.liveLabel = K.frame("Frame", p.stage, 205, 9, 90, 21)
    p.liveLabel:SetFrameLevel(p.stage:GetFrameLevel()+3)
    K.round(p.liveLabel, 0, 0, 90, 21, "ground", "BACKGROUND", .89)
    p.liveText = K.elide(K.text(p.liveLabel, 2, 0, 86, 21, myCharacter, 11, "secondary", "CENTER"))
    p.dock = K.frame("Frame", p.stage, 9, 9, 84, 43)
    p.dock:SetFrameLevel(p.stage:GetFrameLevel()+3)
    K.round(p.dock, 0, 0, 84, 43, "ground", "BACKGROUND", .89)
    p.header = K.elide(K.text(p.dock, 6, 1, 72, 17, "", 11, "secondary", "CENTER"))
    p.progress = K.text(p.dock, 5, 16, 74, 18, "", 14, "gold", "CENTER")
    K.block(p.dock, 9, 36, 66, 3, "line", "BORDER")
    p.bar = K.block(p.dock, 9, 36, 66, 3, "green", "ARTWORK")
    p.badge = K.icon(h, 10, 286, 24)
    p.center = K.elide(K.text(h, 41, 279, 168, 37, "", 12, "text"))
    p.place = K.elide(K.text(h, 211, 279, 83, 37, "", 11, "muted", "RIGHT"))
    p.prev = K.iconButton(h, 7, 284, 27, "prev", function() turn(p,-1) end, rotateTip)
    p.next = K.iconButton(h, 270, 284, 27, "next", function() turn(p,1) end, rotateTip)
    p.poses = {}
    for i, name in ipairs({idle, combat}) do
        local b = K.button(h, 41+(i-1)*114, 284, 108, 27, name, function()
            if F.locked() or not p.ready or p.pending then return end
            p.combat = i == 2
            F.draw()
        end, name, "field")
        K.elide(b.caption)
        p.poses[i] = b
    end
    p.hint = K.button(h, 37, 284, 230, 27, rotateTip, nil, rotateTip, "plain")
    K.elide(p.hint.caption)
    K.font(p.hint.caption, 11)
    K.ink(p.hint.caption, "muted")
    p.modes = {best=F.ui.nav.best, talents=F.ui.nav.talents}
end

local function createGrid(p, inspect, load)
    -- Two mirrored banks with the icons toward the character. Weapon
    -- slots stay in place even when a two-hander occupies the off hand.
    for i = 1, #B.slots do
        local left, weapon = i <= 7, i > 14
        local w = weapon and 268 or 248
        local x = weapon and (i-15)*276 or (left and 0 or 572)
        local y = weapon and 370 or 46+(i-1)%7*46
        local row = K.button(p, x, y, w, 41, "", function()
            state.picked = i
            p.failed = nil
            F.draw()
        end, nil, "field")
        row.tipSide, row.loadDetails, row.summary = left and "ANCHOR_RIGHT" or "ANCHOR_LEFT", load, true
        row:SetScript("OnEnter", inspect)
        row.icon = K.icon(row, left and w-39 or 7, 4.5, 32)
        row.empty = K.glyph(row, i == 16 and "blocked" or "slots", left and w-32 or 14, 11, 18, "faint")
        K.elide(row.caption)
        K.put(row.caption, row, left and 8 or 47, 3, w-55, 18)
        K.font(row.caption, 13)
        row.caption:SetJustifyH(left and "RIGHT" or "LEFT")
        row.detail = K.elide(K.text(row, left and w-141 or 47, 21, 94, 17, "", 11, "muted", left and "RIGHT" or "LEFT"))
        row.method = K.elide(K.text(row, left and 10 or w-99, 21, 89, 17, "", 11, "muted", left and "LEFT" or "RIGHT"))
        row.check = K.glyph(row, "check", left and 8 or w-22, 21, 15, "green")
        p.rows[i] = row
    end
    local foot = K.card(p, 0, 419, K.width, 70)
    p.footer = foot
    p.name = K.elide(K.text(foot, 14, 5, 441, 20, "", 14))
    p.pointsLabel = K.elide(K.text(foot, 460, 5, 222, 20, "", 12, "muted", "RIGHT"))
    p.path = K.elide(K.text(foot, 14, 26, 668, 38, "", 12, "secondary", "LEFT", true))
    p.jump = K.button(foot, 698, 19, 108, 32, T("查看掉落","View loot"), function()
        if p.drop then F.openLoot("#" .. p.drop) end
    end, nil, "soft")
    p.jump.tip = T("查看掉落","View loot")
    K.elide(p.jump.caption)
    K.fill(p.jump.bg, "accent")
    K.ink(p.jump.caption, "onAccent")
end
-- The recommendation never consults the player's learned ranks. The compiler
-- has already checked every step against the rank, tier and parent limits.
local function range(step)
    local n = step.first == step.last and tostring(step.first) or step.first .. "–" .. step.last
    return string.format(T("第 %s 点","Points %s"), n)
end
local function selectStep(p, i)
    local step = p.plan.steps[i]
    if not step then return end
    if p.focus then p.focus:Hide() end
    local button = p.byId[step.id]
    p.step, p.focus = i, button.focus
    p.focus:Show()
    K.say(p.name, range(step) .. "    " .. button.node.name .. "  +" .. step.rank, "gold")
    p.steps:SetText(i .. " / " .. #p.plan.steps)
    p.pointsLabel:SetText(table.concat(p.plan.points, "/") .. "   ·   51/51")
    p.path:SetText(p.plan.note ~= "" and p.plan.note or
        T("按箭头逐步加点，也可以点击亮起的天赋查看顺序。","Use the arrows to step through the build, or pick a lit talent to see when to learn it."))
    K.can(p.backStep, i > 1)
    K.can(p.nextStep, i < #p.plan.steps)
end
local function talentGrid(p)
    local frame = K.frame("Frame", p, 0, 46, K.width, 365)
    p.talentGrid, p.trees = frame, {}
    p.backStep = K.iconButton(p.footer, 689, 19, 32, "prev", function() selectStep(p, p.step-1) end, T("上一步","Previous step"))
    p.steps = K.text(p.footer, 721, 19, 55, 32, "", 12, "secondary", "CENTER")
    p.nextStep = K.iconButton(p.footer, 776, 19, 32, "next", function() selectStep(p, p.step+1) end, T("下一步","Next step"))
    for tab = 1, 3 do
        local box = K.card(frame, (tab-1)*277, 0, 266, 365)
        box.title = K.elide(K.text(box, 14, 3, 195, 29, "", 14))
        box.score = K.text(box, 210, 3, 40, 29, "", 16, "gold", "RIGHT")
        K.line(box, 12, 34, 242)
        box.nodes, box.links = {}, {}
        for i = 1, 24 do
            local b = K.button(box, 0, 0, 40, 40, "", function(self)
                if self.order then selectStep(p, self.order) end
            end, nil, "plain")
            b.focus = K.round(b, -2, -2, 44, 44, "accent", "BORDER")
            b.focus:Hide()
            b.icon = K.icon(b, 2, 2, 36)
            b.rankBg = K.block(b, 12, 24, 31, 18, "ground", "OVERLAY", .96)
            b.rank = K.text(b, 12, 24, 31, 18, "", 12, "green", "CENTER")
            b.tipSide = tab == 1 and "ANCHOR_RIGHT" or "ANCHOR_LEFT"
            box.nodes[i] = b
        end
        p.trees[tab] = box
    end
end
local function line(box, x, y, w, h, active)
    local i = box.linkCount+1
    local link = box.links[i] or K.block(box, 0, 0, 1, 1, nil, "ARTWORK")
    box.links[i], box.linkCount = link, i
    K.put(link, box, x, y, w, h)
    K.fill(link, active and "gold" or "line")
    link:Show()
end
local function talentTip(box, byId, b)
    local n, step = b.node, b.step
    local max, rank = #n.ranks, step and step.rank or 0
    local text = {n.name .. "    " .. rank .. "/" .. max,
        step and (range(step) .. "    +" .. rank) or T("这套方案不点此天赋","Skip this talent in this build")}
    if n.tier > 1 then
        text[#text+1] = string.format(T("本系先投入 %d 点","Requires %d points in this tree"), (n.tier-1)*5)
    end
    for _, id in ipairs(n.requires) do
        local parent = byId[id]
        text[#text+1] = string.format(T("先点满%s","Requires %s"), parent.node.name) .. "  " .. #parent.node.ranks .. "/" .. #parent.node.ranks
        if b.cx ~= parent.cx then line(box, math.min(b.cx, parent.cx), parent.cy-1, math.abs(b.cx-parent.cx), 2, step) end
        if b.cy > parent.cy then line(box, b.cx-1, parent.cy, 2, b.cy-parent.cy, step) end
    end
    for i, effect in ipairs(n.ranks) do
        text[#text+1] = "\n" .. T("等级 ","Rank ") .. i .. (i == rank and T(" · 推荐"," · Recommended") or "") .. "\n" .. effect
    end
    b.tip = table.concat(text, "\n")
end
local function showTalents(p, c)
    if not p.talentGrid then talentGrid(p) end
    p.talentGrid:Show()
    for _, part in ipairs({p.steps, p.backStep, p.nextStep}) do part:Show() end
    local plan = c.plans[state.spec][state.pvp and 2 or 1]
    if p.plan == plan then selectStep(p, p.step); return end
    p.byId, p.plan = {}, plan
    local order = {}
    for i, step in ipairs(plan.steps) do order[step.id] = i end
    for tab, tree in ipairs(c.talents) do
        local box = p.trees[tab]
        box.title:SetText(tree.name)
        box.score:SetText(tostring(plan.points[tab]))
        box.linkCount = 0
        for i, b in ipairs(box.nodes) do
            local node = tree.nodes[i]
            b:SetShown(node ~= nil)
            if node then
                b.node, b.cx, b.cy = node, 43+(node.col-1)*60, 62+(node.tier-1)*45
                K.put(b, box, b.cx-20, b.cy-20)
                b.order, b.step = order[node.id], plan.steps[order[node.id]]
                p.byId[node.id] = b
                local rank, max = b.step and b.step.rank or 0, #node.ranks
                b.icon:File(node.icon)
                b.icon.tex:SetDesaturated(rank == 0)
                b.icon.tex:SetAlpha(rank == 0 and .48 or 1)
                K.fill(b.icon.edge, rank == max and "gold" or rank > 0 and "green" or "line")
                K.say(b.rank, rank .. "/" .. max, rank == max and "gold" or rank == 0 and "muted" or "green")
            end
        end
        for i = 1, #tree.nodes do talentTip(box, p.byId, box.nodes[i]) end
        for i = box.linkCount+1, #box.links do box.links[i]:Hide() end
    end
    selectStep(p, 1)
end

function page.create(stage)
    local p = K.frame("Frame", stage, 0, 0, K.width, K.stage)
    F.ui.best = p
    local inspect, load = F.lootPane.prepare(p)
    p.events = CreateFrame("Frame", nil, p)
    p.events:SetScript("OnEvent", function() playerChanged(p) end)
    p.items, p.points, p.names, p.specs = {}, {}, {}, {}
    p.class = K.button(p, 0, 0, 206, 36, "", function() F.toggleMenu("classes") end, nil, "field")
    p.classIcon = K.icon(p.class, 6, 4, 27)
    K.put(p.class.caption, p.class, 44, 0, 131, 35)
    p.class.caption:SetJustifyH("LEFT")
    K.font(p.class.caption, 15)
    K.elide(p.class.caption)
    K.glyph(p.class, "caret", 179, 11, 13, "secondary")
    p.specBack = K.round(p, 216, 0, 400, 36, "surface")
    for i = 1, 4 do
        local b = K.button(p, 218+(i-1)*98, 3, 96, 30, "", function()
            state.spec, state.prep, state.picked = i, nil, 1
            F.draw()
        end, nil, "plain")
        b.line = K.round(b, 0, 0, 96, 30, "panel")
        K.elide(b.caption)
        K.font(b.caption, 13)
        p.specs[i] = b
    end
    p.phase = K.button(p, 626, 0, 92, 36, "", function()
        state.prep = not state.prep
        F.draw()
    end, nil, "field")
    p.faction = K.button(p, 728, 0, 92, 36, "", function()
        state.horde = not state.horde
        F.draw()
    end, nil, "field")
    p.styles = {}
    for i, name in ipairs({"PvE", "PvP"}) do
        p.styles[i] = K.button(p, 626+(i-1)*102, 0, 92, 36, name, function()
            state.pvp = i == 2
            F.draw()
        end, nil, "field")
    end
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
    p.scanned, p.watching, p.angle, p.distance = nil, nil, nil, nil
    restore(p)
end

local function fillRow(p, b, i, id, equipped, locked)
    local slot, rowWidth = B.slots[i][2], b:GetWidth()
    local pick, gear = i == state.picked, p.items[i]
    if gear and gear.id ~= id then gear = nil end
    b.itemLink, b.origin, b.facts = nil, nil, nil
    K.edgeInk(b, pick and "accent" or "hair")
    K.fill(b.bg, pick and "pick" or "panel")
    b.selected = pick
    b.method:SetText("")
    b.empty:SetShown(id <= 0)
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
        b.inspect, b.itemLink = readable, equipped and gear and gear.link or nil
        b.origin, b.facts = info and info.path, data and data.facts
        b.icon:File(icon)
        K.fill(b.icon.edge, tone)
        b.tip = name .. "  ·  #" .. id .. (level and level > 0 and "  ·  " .. T("物品等级 ","iLvl ") .. level or "")
        b.method:SetText(not equipped and info and info.method or "")
        local detail = level and level > 0 and "  ·  " .. level or ""
        local short = slot .. detail
        local wide = not info or equipped
        if b.wide ~= wide then
            local span = wide and rowWidth-74 or 94
            K.put(b.detail, b, i <= 7 and rowWidth-47-span or 47, 21, span, 17)
            b.wide = wide
        end
        K.say(b.detail, short, equipped and "green" or "muted")
        if pick then
            p.active = id
            p.drop = info and info.drop or F.items[id] and id
            p.path:SetText(b.origin or slot .. "  ·  #" .. id)
        end
    else
        b.tip, b.inspect = nil, nil
        if i == 16 then name = T("双手武器占用","Two-handed weapon") end
        K.say(b.detail, slot, "muted")
        if pick then p.path:SetText(slot) end
    end
    K.say(b.caption, name, tone)
    if pick then
        K.say(p.name, name .. (level and level > 0 and "  ·  " .. level or ""), tone)
    end
end
function page.render(p, locked)
    if locked then p.scanned = nil; restore(p)
    elseif not p.scanned then
        if not p.watching then
            pcall(p.events.RegisterEvent, p.events, "PLAYER_EQUIPMENT_CHANGED")
            pcall(p.events.RegisterEvent, p.events, "PLAYER_TALENT_UPDATE")
            p.watching = true
        end
        readPlayer(p)
    end
    F.lootPane.language(p)
    local c = B.classes[state.class]
    local set = c.specs[state.spec]
    local prep = set.prep and state.prep
    local ids = prep and set.prep or set.ids
    local tree = state.mode == "talents"
    if p.group ~= ids or p.mode ~= state.mode or p.horde ~= state.horde then
        F.lootPane.stop(p)
        p.group, p.mode, p.horde = ids, state.mode, state.horde
        restore(p)
    end
    p.classIcon:Unit(c)
    p.class.caption:SetText(className(c))
    p.class.caption:SetTextColor(K.classRGB(c))
    local width = math.floor(396/#c.specs)
    for i, b in ipairs(p.specs) do
        local spec = c.specs[i]
        b:SetShown(spec ~= nil)
        if spec then
            K.put(b, p, 219+(i-1)*width, 3)
            K.resize(b, width-2, 30)
            b.caption:SetWidth(width-10)
            b.line:SetWidth(width-2)
            K.say(b.caption, spec.name, i == state.spec and "text" or "muted")
            b.line:SetShown(i == state.spec)
            b.tip = tree and spec.name or spec.name .. "\n" .. spec.note
        end
    end
    K.say(p.faction.caption, state.horde and T("部落","Horde") or T("联盟","Alliance"), state.horde and "red" or "power")
    K.say(p.phase.caption, prep and T("团本前","Pre-raid") or "P" .. B.phase, "gold")
    p.phase.tip = set.prep and ("P" .. B.phase .. "  /  " .. T("团本前","Pre-raid")) or nil
    K.can(p.phase, set.prep and not tree)
    if not set.prep and not tree then p.phase:SetAlpha(1) end
    K.can(p.faction, not tree)
    p.faction:SetShown(not tree)
    p.phase:SetShown(not tree)
    for i, b in ipairs(p.styles) do
        b:SetShown(tree)
        local active = i == (state.pvp and 2 or 1)
        K.fill(b.bg, active and "accent" or "panel")
        K.ink(b.caption, active and "onAccent" or "text")
    end
    p.hero:SetShown(not tree)
    for _, b in ipairs(p.rows) do b:SetShown(not tree) end
    if tree then
        p.banner:Hide()
        p.shade:Hide()
        p.jump:Hide()
        p.path:SetWidth(661)
        showTalents(p, c)
        return
    elseif p.talentGrid then
        p.talentGrid:Hide()
        for _, part in ipairs({p.steps, p.backStep, p.nextStep}) do part:Hide() end
    end
    local points = p.points
    local spent = state.class == p.player and points[1] and points[2] and points[3]
        and talents .. "  ·  " .. table.concat(points, " / ")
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
        fillRow(p, p.rows[i], i, id, owned, locked)
    end
    p.jump:SetShown(p.drop and true or false)
    p.path:SetWidth(p.drop and 668 or 792)
    K.say(p.header, compare and worn or set.name, "secondary")
    p.progress:SetText(compare and count .. " / " .. total or "BiS")
    p.dock:SetShown(compare or false)
    p.bar:SetShown(compare and count > 0 or false)
    if count > 0 then p.bar:SetWidth(66*count/total) end
    dress(p, locked, c, set)
    local text = spent or nil
    if p.failed then text = tryLater
    elseif p.pending then text = T("加载外观中","Loading appearance")
    elseif p.outfit then text = p.partial and T("部分装备无法预览","Some items unavailable") or rotateTip
    elseif not text and p.active then text = "#" .. p.active end
    K.say(p.pointsLabel, text or set.name, p.failed and "gold" or "muted")
end
