-- Drawing kit shared by every page: palette, lines of one physical pixel,
-- square icons, text, buttons and the tooltip. No page knows a colour value.
local _, F = ...
if not F.active then return end
local T = F.T
local K, ui = {}, {}
F.kit, F.ui = K, ui

-- Each painted region remembers its palette key. A theme switch repaints
-- the same frames, so the pool never grows.
local shades, painted, themed = {}, {}, nil
local function digits(hex)
    return tonumber(hex:sub(1,2),16)/255, tonumber(hex:sub(3,4),16)/255, tonumber(hex:sub(5,6),16)/255
end
-- Instance covers keep their dark veil and light lettering in both themes.
local cover = {artBed="ground", artTitle="text", artNote="secondary", artGold="gold",
    artTrack="line", artWipe="red", artSeen="muted"}
local function shade(key)
    local set = F.db and F.db.light and F.palette.light or F.palette.dark
    local hex = cover[key] and F.palette.dark[cover[key]] or set[key] or F.palette.dark[key]
    local c = shades[hex]
    if not c then
        c = {digits(hex)}
        shades[hex] = c
    end
    return c[1], c[2], c[3]
end
-- The game's colour of a class, or ours where that one cannot be read on the ground of the theme.
local function classTone(class, set)
    local hex = class and set and set[class]
    if hex then return digits(hex) end
    local c = class and RAID_CLASS_COLORS and RAID_CLASS_COLORS[class]
    if c then return c.r, c.g, c.b end
    return shade("power")
end
local function apply(region, how)
    local r, g, b
    if how[1] == 6 then r, g, b = classTone(how[2], F.db.light and F.palette.classLight or F.palette.classDark)
    else r, g, b = shade(how[2]) end
    if how[1] == 1 then region:SetColorTexture(r, g, b, how[3] or 1)
    elseif how[1] == 5 then
        local x, y, z = shade(how[4])
        r, g, b = x+(r-x)*how[3], y+(g-y)*how[3], z+(b-z)*how[3]
        if region.curve then region:SetVertexColor(r, g, b, 1) else region:SetColorTexture(r, g, b, 1) end
    elseif how[1] == 2 or how[1] == 6 then
        region:SetTextColor(r, g, b)
        -- The game's own text has a shadow. On a light ground, and under dark
        -- letters on a filled tag, it would only blur them.
        local soft = F.db and F.db.light or how[2] == "onAccent"
        if region.SetShadowColor then region:SetShadowColor(0, 0, 0, soft and 0 or .22) end
        -- The client marks what is selected in a field in white. On a light ground nobody sees that.
        if region.SetHighlightColor then
            local x, y, z = shade("accent")
            region:SetHighlightColor(x, y, z, .35)
        end
    elseif how[1] == 4 then
        region:SetColorTexture(1, 1, 1, 1)
        region:SetGradient(how[5] and "VERTICAL" or "HORIZONTAL", CreateColor(r, g, b, how[3]), CreateColor(r, g, b, how[4]))
    else region:SetVertexColor(r, g, b, how[3] or 1) end
end
local function paint(region, mode, key, alpha, over)
    local how = painted[region]
    if how and how[1] == mode and how[2] == key and how[3] == alpha and how[4] == over then return end
    how = {mode, key, alpha, over}
    painted[region] = how
    apply(region, how)
end
function K.fill(tex, key, alpha) paint(tex, tex.curve and 3 or 1, key, alpha) end
function K.ink(text, key) paint(text, 2, key) end
function K.tint(tex, key, alpha) paint(tex, 3, key, alpha) end
-- One palette colour laid over another in this share, as a tint that hides what is below it.
function K.mix(tex, key, share, over) paint(tex, 5, key, share, over or "ground") end
-- A name in the colour of its class.
function K.classInk(text, row) paint(text, 6, row and row.class or "") end
-- One palette colour running from one opacity to another.
function K.fade(tex, key, from, to, upright)
    local how = {4, key, from, to, upright}
    painted[tex] = how
    apply(tex, how)
end
function K.retheme()
    local now = F.db and F.db.light or false
    if themed == now then return end
    themed = now
    for region, how in pairs(painted) do apply(region, how) end
end
-- The bar of a member. It is larger than a letter and may be brighter than the name.
function K.classRGB(row) return classTone(row and row.class, F.db.light and F.palette.barLight) end

-- Every anchor is a top-left offset from the parent. The offline preview
-- draws the same numbers the client receives.
function K.put(region, parent, x, y, w, h)
    region:ClearAllPoints()
    region:SetPoint("TOPLEFT", parent, "TOPLEFT", x, -y)
    if w then region:SetSize(w, h) end
end
-- Every input box is made here and nowhere else, so that K.release knows all of them.
local inputs = {}
function K.frame(kind, parent, x, y, w, h, name)
    local box = CreateFrame(kind, name, parent)
    box:SetSize(w, h)
    box:SetPoint("TOPLEFT", parent, "TOPLEFT", x, -y)
    if kind == "EditBox" then inputs[#inputs+1] = box end
    return box
end
-- In a fight the keys belong to the game. Whoever was still typing would neither walk nor cast.
function K.release()
    for _, box in ipairs(inputs) do
        if F.call(box.HasFocus, box) then box:ClearFocus() end
    end
end
function K.block(parent, x, y, w, h, key, layer, alpha)
    local tex = parent:CreateTexture(nil, layer or "BACKGROUND")
    tex:SetPoint("TOPLEFT", parent, "TOPLEFT", x, -y)
    tex:SetSize(w, h)
    if key then K.fill(tex, key, alpha) end
    return tex
end

-- A single skin sheet for both themes. Pick the closest aspect ratio so
-- thin tabs and tall icons don't acquire the same stretched corners.
local function skin(tex, x, y, w, h)
    tex:SetTexCoord(x/512, (x+w)/512, y/256, (y+h)/256)
end
local function curve(tex, w, h)
    if not tex.curve then return end
    local ratio = w/h
    if tex.curve == "dot" then skin(tex, 444, 76, 64, 64)
    elseif h > 46 then skin(tex, 264, 196, 244, 56)
    elseif ratio < 1.7 then skin(tex, 4, 4, 64, 64)
    elseif ratio < 3.3 then skin(tex, 76, 4, 160, 64)
    elseif ratio < 5 then skin(tex, 244, 4, 264, 64)
    elseif ratio < 7 then skin(tex, 4, 76, 432, 72)
    else skin(tex, 264, 156, 244, 32) end
end
function K.round(parent, x, y, w, h, key, layer, alpha, shape)
    local tex = K.block(parent, x, y, w, h, nil, layer)
    tex.curve = shape or true
    tex:SetTexture(F.art .. "Skin")
    curve(tex, w, h)
    if key then K.fill(tex, key, alpha) end
    return tex
end
-- A pill with round ends and a thin outline. Its width follows the text, so the ends are
-- two halves of a disc and only the part between them stretches.
local function capsule(parent, x, y, h, layer)
    local ends = {K.round(parent, x, y, h/2, h, "ground", layer, 1, "dot"), K.round(parent, x, y, h/2, h, "ground", layer, 1, "dot")}
    skin(ends[1], 444, 76, 32, 64)
    skin(ends[2], 476, 76, 32, 64)
    local span = K.block(parent, x+h/2, y, 1, h, "ground", layer)
    return function(w, key, alpha)
        if w then
            K.put(ends[2], parent, x+w-h/2, y, h/2, h)
            K.put(span, parent, x+h/2, y, w-h, h)
        end
        for _, tex in ipairs(ends) do K.fill(tex, key, alpha) end
        K.fill(span, key, alpha)
    end
end
function K.capsule(parent, h)
    local rim, bed = capsule(parent, 0, 0, h, "BACKGROUND"), capsule(parent, 1, 1, h-2, "BORDER")
    return function(w, key)
        rim(w, key == "muted" and "line" or key, key == "muted" and 1 or .45)
        bed(w and w-2, "ground", 1)
    end
end
function K.brand(mark)
    mark:SetTexture(F.art .. "Skin")
    skin(mark, F.db.light and 132 or 4, 168, 120, 70)
end

-- A border one UI unit thick covers 1 or 2 screen pixels depending on where
-- it lands. Size it to whole pixels when the client says how big one is.
local unit, lines, boxes, icons = 1, {}, {}, {}
function K.px() return unit end
local function outline(box)
    local w, h, e = box.bw, box.bh, box.edges
    K.put(e[1], box, 0, 0, w, unit)
    K.put(e[2], box, 0, h-unit, w, unit)
    K.put(e[3], box, 0, unit, unit, h-2*unit)
    K.put(e[4], box, w-unit, unit, unit, h-2*unit)
end
local function inset(ic)
    K.put(ic.tex, ic.parent, ic.x+unit, ic.y+unit, ic.size-2*unit, ic.size-2*unit)
    if ic.model then K.put(ic.model, ic.parent, ic.x+unit, ic.y+unit, ic.size-2*unit, ic.size-2*unit) end
end
function K.rescale()
    local root, util = ui.root or ui.glance, PixelUtil
    local scale = root and F.number(F.call(root.GetEffectiveScale, root))
    local size = util and scale and scale > 0 and F.number(F.call(util.GetNearestPixelSize, 1, scale, 1))
    size = size and size > 0 and size < 4 and size or 1
    K.snapped = util and scale and size ~= 1 or false
    if size == unit then return end
    unit = size
    for _, tex in ipairs(lines) do
        if tex.upright then tex:SetWidth(unit) else tex:SetHeight(unit) end
    end
    for _, box in ipairs(boxes) do outline(box) end
    for _, ic in ipairs(icons) do inset(ic) end
end
function K.line(parent, x, y, length, upright, key, layer)
    local tex = K.block(parent, x, y, upright and unit or length, upright and length or unit, key or "hair", layer or "BORDER")
    tex.upright = upright or false
    lines[#lines+1] = tex
    return tex
end
function K.edge(box, w, h, key, layer)
    box.bw, box.bh, box.edges = w, h, {}
    for i = 1, 4 do box.edges[i] = K.block(box, 0, 0, 1, 1, key or "line", layer or "BORDER") end
    outline(box)
    boxes[#boxes+1] = box
    return box
end
function K.edgeInk(box, key, alpha)
    if box.rim then K.fill(box.rim, key, alpha); return end
    for _, tex in ipairs(box.edges) do K.fill(tex, key, alpha) end
end
function K.panel(parent, x, y, w, h, fill, edge, kind)
    local box = K.frame(kind or "Frame", parent, x, y, w, h)
    if fill then box.bg = K.block(box, 0, 0, w, h, fill) end
    if edge then K.edge(box, w, h, edge) end
    return box
end
function K.resize(box, w, h)
    box:SetSize(w, h)
    if box.plate then box.plate:Place(0, 0, w, h) end
    local gap = box.rim and 2 or 0
    if box.rim then box.rim:SetSize(w, h); curve(box.rim, w, h) end
    if box.bg then box.bg:SetSize(w-gap, h-gap); curve(box.bg, w-gap, h-gap) end
    if box.hover then box.hover:SetSize(w, h); curve(box.hover, w, h) end
    if box.edges then
        box.bw, box.bh = w, h
        outline(box)
    end
end

-- One layer of a box with round corners. The corners keep their size and only the flat strips
-- between them stretch, so a tall tree and a wide footer have the same ones. A solid corner
-- reaches one unit into the strips, because a seam shows where two parts only meet. Two
-- see-through parts would add up there instead.
local function sheet(parent, sublevel, r, clear)
    local set = {r=r, reach=clear and r or r+1}
    local cut = 10*set.reach/r
    for n = 1, 7 do
        local tex = K.block(parent, 0, 0, 1, 1)
        if n > 3 then
            tex.curve = true
            tex:SetTexture(F.art .. "Skin")
            skin(tex, n%2 == 0 and 4 or 68-cut, n < 6 and 4 or 68-cut, cut, cut)
        end
        if tex.SetDrawLayer then tex:SetDrawLayer("BACKGROUND", sublevel) end
        set[n] = tex
    end
    return set
end
local function spread(set, parent, x, y, w, h)
    local r, reach = set.r, set.reach
    K.put(set[1], parent, x+r, y, w-2*r, h)
    K.put(set[2], parent, x, y+r, r, h-2*r)
    K.put(set[3], parent, x+w-r, y+r, r, h-2*r)
    for n = 4, 7 do K.put(set[n], parent, n%2 == 0 and x or x+w-reach, n < 6 and y or y+h-reach, reach, reach) end
end
-- A box with an outline. The outline is a second layer under the first: both are opaque, and a
-- tint is mixed with what is below it (K.mix), never laid over.
-- The client draws two textures of one level in no fixed order, so the plates lie below all else.
local Plate = {}
function Plate:Place(x, y, w, h)
    spread(self.rim, self.parent, x, y, w, h)
    spread(self.bed, self.parent, x+1, y+1, w-2, h-2)
end
-- With shares both colours are tints of the ground, or of the colour "over": "tint" is the share
-- of the fill, "line" the share of the outline.
function Plate:Paint(fill, edge, tint, line, over)
    for n = 1, 7 do
        if tint then K.mix(self.bed[n], fill, tint, over); K.mix(self.rim[n], edge, line, over)
        else K.fill(self.bed[n], fill); K.fill(self.rim[n], edge) end
    end
end
function Plate:SetShown(shown)
    for n = 1, 7 do self.rim[n]:SetShown(shown); self.bed[n]:SetShown(shown) end
end
function K.plate(parent, x, y, w, h, r)
    r = r or 6
    local plate = {parent=parent, rim=sheet(parent, -8, r), bed=sheet(parent, -7, r-1)}
    for name, method in pairs(Plate) do plate[name] = method end
    plate:Place(x, y, w, h)
    return plate
end
function K.paintCard(parent, x, y, w, h, fill, edge, r)
    local plate = K.plate(parent, x, y, w, h, r)
    plate:Paint(fill or "panel", edge or "line")
    return plate
end
function K.card(parent, x, y, w, h, fill, edge, r)
    local box = K.frame("Frame", parent, x, y, w, h)
    box.plate = K.paintCard(box, 0, 0, w, h, fill, edge, r)
    return box
end

-- The body text is the client's tooltip face. In Chinese and Korean that is a
-- plain sans at 13; the title face at 12 is a thin brush script there.
-- A name can be in any alphabet and the client keeps one file for each, so
-- every size is a family of all of them. One file alone leaves names blank.
local alphabets = {"roman", "korean", "simplifiedchinese", "traditionalchinese", "russian"}
local families, dense = {}, F.locale == "zhCN" or F.locale == "zhTW" or F.locale == "koKR"
K.dense = dense
function K.size(n)
    n = n or 12
    return n == 12 and dense and 13 or n
end
local function family(size)
    if families[size] ~= nil then return families[size] end
    families[size] = false
    local base, members = GameTooltipText or GameFontNormal, {}
    if type(CreateFontFamily) ~= "function" or not base.GetFontObjectForAlphabet then return false end
    for i, alphabet in ipairs(alphabets) do
        local font = F.call(base.GetFontObjectForAlphabet, base, alphabet)
        local file = font and F.call(font.GetFont, font)
        if type(file) ~= "string" then return false end
        members[i] = {alphabet=alphabet, file=file, height=size, flags=""}
    end
    families[size] = F.call(CreateFontFamily, "ForeverLensText" .. size, members) or false
    return families[size]
end
function K.font(label, size)
    size = K.size(size)
    local made = family(size)
    if not (made and label.SetFontObject and pcall(label.SetFontObject, label, made)) then
        local face = F.call((GameTooltipText or GameFontNormal).GetFont, GameTooltipText or GameFontNormal)
        if face then label:SetFont(face, size, "") end
    end
    -- A font object brings its own colour.
    if painted[label] then apply(label, painted[label]) end
end
function K.families() return families end
function K.text(parent, x, y, w, h, value, size, key, align, wrap)
    local s = parent:CreateFontString(nil, "OVERLAY", "GameFontNormal")
    s:SetPoint("TOPLEFT", parent, "TOPLEFT", x, -y)
    K.font(s, size)
    s:SetSize(w, h)
    s:SetJustifyH(align or "LEFT")
    s:SetJustifyV("MIDDLE")
    s:SetWordWrap(wrap or false)
    if s.SetShadowOffset then s:SetShadowOffset(1, -1) end
    K.ink(s, key or "text")
    s:SetText(value or "")
    return s
end
function K.say(label, value, key)
    label:SetText(value or "")
    if key then K.ink(label, key) end
end
-- Names that come from the game (members, spells, items, bosses) can be any
-- length. The client cuts them with an ellipsis; a tooltip carries the rest.
function K.elide(label)
    label.elide = true
    return label
end
-- The client measures a string exactly. Tests and the offline preview have
-- no font engine, so they budget by script: one em for CJK, about half otherwise.
local probe
local function estimate(value, size)
    local total, i, n = 0, 1, #value
    while i <= n do
        local b = value:byte(i)
        if b >= 240 then total, i = total+1, i+4
        elseif b >= 226 then total, i = total+1, i+3
        elseif b >= 224 then total, i = total+.66, i+3
        elseif b >= 208 then total, i = total+.68, i+2
        elseif b >= 194 then total, i = total+.62, i+2
        else
            local c = value:sub(i, i)
            if c:find("[MW@%%]") then total = total+.92
            elseif c:find("[%u%dmw&]") then total = total+.72
            elseif c:find("[ ijlIft%.,:;'|!%(%)%[%]/]") then total = total+.36
            else total = total+.58 end
            i = i+1
        end
    end
    return total*size
end
function K.measure(value, size)
    if not probe then
        probe = UIParent:CreateFontString(nil, "BACKGROUND", "GameFontNormal")
        probe:Hide()
    end
    local width
    local read = probe.GetUnboundedStringWidth or probe.GetStringWidth
    if read then
        K.font(probe, size)
        probe:SetText(value)
        width = F.number(F.call(read, probe))
    end
    if not width or width <= 0 then width = estimate(value, K.size(size)) end
    return math.ceil(width)
end

-- Height of a wrapped paragraph at a given width. The client knows it
-- exactly; elsewhere the estimate leaves room for words that break early.
function K.fit(label, value, width, size)
    -- Tall enough that the box itself never cuts the text being measured.
    label:SetSize(width, 2000)
    label:SetText(value)
    local tall = label.GetStringHeight and F.number(F.call(label.GetStringHeight, label))
    if not tall or tall <= 0 then
        local lines = 0
        for part in (value .. "\n"):gmatch("(.-)\n") do
            local span = K.measure(part, size)
            lines = lines+(span <= width and 1 or math.ceil(span/(width*.93)))
        end
        tall = lines*(K.size(size)+3)
    end
    return math.ceil(tall)
end
-- The client breaks a Chinese sentence anywhere, often one character before its end, and two short
-- sentences inside the second one. A text that is too long for a line breaks here after a Chinese
-- comma or a full stop, if both parts fit then.
function K.clauses(value, width, size)
    if K.measure(value, size) <= width then return value end
    local best, at = nil, 1
    while true do
        local comma, stop = value:find("，", at, true)
        local dot = value:find(". ", at, true)
        if dot and (not comma or dot < comma) then stop = dot+1 end
        if not stop then return best or value end
        local head, tail = value:sub(1, stop), value:sub(stop+1)
        if K.measure(head, size) <= width and K.measure(tail, size) <= width then best = head .. "\n" .. tail end
        at = stop+1
    end
end

-- Square icons with a border. The image is cropped inside the game's own
-- frame art; nothing is masked, so nothing depends on mask texture coordinates.
local Icon = {}
Icon.__index = Icon
function Icon:SetShown(shown)
    self.edge:SetShown(shown)
    self.tex:SetShown(shown and (not self.loaded or self.paused == true))
    if self.model then self.model:SetShown(shown and not self.paused and self.subject ~= nil) end
end
function Icon:Show() self:SetShown(true) end
function Icon:Hide() self:SetShown(false) end
function Icon:Move(x, y)
    self.x, self.y = x, y
    K.put(self.edge, self.parent, x, y, self.size, self.size)
    inset(self)
end
function Icon:Resize(size, x, y)
    if self.size == size then return end
    self.size = size
    self:Move(x, y)
end
function Icon:File(file)
    self.tex:SetTexture(file or 134400)
    self.tex:SetTexCoord(.07, .93, .07, .93)
end
function Icon:Tile(name, index, columns, rows)
    local x, y = index%columns, math.floor(index/columns)
    self.tex:SetTexture(F.art .. name)
    self.tex:SetTexCoord((x+.02)/columns, (x+.98)/columns, (y+.02)/rows, (y+.98)/rows)
end
local classTiles = {
    MAGE=0, DRUID=1, HUNTER=2, PALADIN=3, PRIEST=4, ROGUE=5, SHAMAN=6, WARLOCK=7, WARRIOR=8,
}
function Icon:Unit(row)
    local index = classTiles[row.class]
    if not row.icon and index then self:Tile("Glyphs", index, 16, 4) else self:File(row.icon) end
end
-- The drawn portrait of a boss in the catalogue.
function Icon:Face(boss)
    -- The entry behind the bosses: a chest among the drops, a skull in the guide.
    if boss.stock or boss.trash then self:File(F.ui.view == "loot" and 132594 or 133730)
    elseif boss.face then self:Tile("RaidFaces", boss.face-1, 8, 4)
    else
        local n = boss.portrait-1
        self:Tile("DungeonFaces" .. (n < 128 and "1" or "2"), n%128, 16, 8)
    end
end
-- Only track the pointer while it is held down. The fitting room and
-- enlarged boss portrait use the same gestures and respect lockdown.
function K.modelControls(m, ready, angle, rotate, zoom)
    local function stop()
        m:SetScript("OnUpdate", nil)
    end
    m:EnableMouse(true)
    m:SetScript("OnHide", stop)
    m:SetScript("OnMouseUp", stop)
    m:SetScript("OnMouseDown", function(_, button)
        if F.locked() or not ready() then return end
        if button == "RightButton" then
            stop()
            rotate(0)
            zoom()
        elseif button == "LeftButton" then
            local x, initial = F.number(F.call(GetCursorPosition)), angle()
            local scale = F.number(F.call(m.GetEffectiveScale, m)) or 1
            if not x or scale == 0 then return end
            m:SetScript("OnUpdate", function()
                if F.locked() or not ready() or not m:IsVisible() then stop(); return end
                local at = F.number(F.call(GetCursorPosition))
                if at then rotate((initial+(at-x)/scale*.022) % (2*math.pi)) end
            end)
        end
    end)
    if m.SetCamDistanceScale then
        m:EnableMouseWheel(true)
        m:SetScript("OnMouseWheel", function(_, step)
            if not F.locked() and ready() then zoom(step) end
        end)
    end
end

-- One reusable widget per visible icon slot. Do not subscribe to combat
-- events or drive the pose on every frame. The client loops Stand itself.
-- Keep recovered visuals only for this login. Creature IDs, not player
-- names or complete GUIDs, key the table. The client may have newer data.
local resolved = {}
local function stillPortrait(ic, display)
    if not display or F.locked() or type(SetPortraitTextureFromCreatureDisplayID) ~= "function" then return end
    local ok, result = pcall(SetPortraitTextureFromCreatureDisplayID, ic.tex, display)
    if ok and F.plain(result) ~= false then ic.still = display end
end
-- A dragon rotates around its body, far behind its head. The banshee's
-- portrait camera also clips at small sizes. Keep both facing forward.
local portraitZoom = {[8570]=.54, [136184]=.62}
local function camera(ic)
    local m = ic.model
    local zoom = portraitZoom[ic.requested]
    F.call(m.SetPortraitZoom, m, ic.large and .32 or zoom or .82)
    local angle = ic.angle or (zoom and 0 or .15)
    if m.SetRotation then F.call(m.SetRotation, m, angle, false)
    else F.call(m.SetFacing, m, angle) end
    if ic.large then F.call(m.SetCamDistanceScale, m, ic.distance or 1) end
end
local function readyFile(ic)
    local m = ic.model
    if m.GetModelFileID and (F.number(F.call(m.GetModelFileID, m)) or 0) <= 0 then return end
    local display = F.number(F.call(m.GetDisplayInfo, m))
    if ic.requested and m.GetDisplayInfo and display ~= ic.requested then return end
    return true, display
end
local function faceReady(ic)
    local model, npc = ic.model, ic.subject
    if not npc or F.locked() or ic.loaded or ic.paused then return end
    local ready, display = readyFile(ic)
    if not ready then return end
    if display and display > 0 then
        if not ic.requested then resolved[npc] = display end
    end
    if ic.probe then
        ic.subject, ic.probe = nil, nil
        model:Hide()
        if resolved[npc] then stillPortrait(ic, resolved[npc]) end
        return
    end
    if F.db.iconsOnly then return end
    ic.loaded = true
    F.call(model.SetAnimation, model, 0)
    camera(ic)
    model:SetAlpha(1)
    ic.tex:Hide()
end
-- SetDisplayInfo can fire OnModelLoaded synchronously. Coalesce both paths
-- and every recycled row in the same frame into one delayed camera check.
local pending, checking = {}, false
local function checkCameras()
    if F.locked() then pending, checking = {}, false; return end
    local now, soonest = GetTime()
    for ic, due in pairs(pending) do
        if not ic.subject or not ic.model:IsVisible() then
            pending[ic] = nil
        elseif due > now then
            soonest = math.min(soonest or due, due)
        else
            pending[ic] = nil
            if ic.loaded and readyFile(ic) then camera(ic)
            else
                ic.loaded = nil
                ic.model:SetAlpha(0)
                ic.tex:Show()
                faceReady(ic)
            end
        end
    end
    checking = soonest ~= nil
    if checking then C_Timer.After(math.max(.01, soonest-now), checkCameras) end
end
local function settle(ic)
    pending[ic] = GetTime()+.10
    if not checking then
        checking = true
        C_Timer.After(.10, checkCameras)
    end
end
local portraitUnsupported = false
local function modelFor(ic)
    if ic.model then return ic.model end
    if portraitUnsupported or ic.unavailable then return end
    local ok, model = pcall(K.frame, "PlayerModel", ic.parent, ic.x+1, ic.y+1, ic.size-2, ic.size-2)
    if not ok or not model then ic.unavailable = true; return end
    model:Hide()
    if not (model.SetDisplayInfo or model.SetCreature) then portraitUnsupported = true; return end
    ic.model = model
    model:EnableMouse(false)
    if model.EnableMouseWheel then model:EnableMouseWheel(false) end
    if model.SetKeepModelOnHide then F.call(model.SetKeepModelOnHide, model, true) end
    pcall(model.SetScript, model, "OnModelLoaded", function()
        if ic.loaded then return end
        faceReady(ic)
        if ic.subject and not F.locked() then settle(ic) end
    end)
    if ic.large then
        K.modelControls(model, function() return ic.loaded end, function() return ic.angle or 0 end,
            function(angle)
                ic.angle = angle
                if model.SetRotation then F.call(model.SetRotation, model, angle, false)
                else F.call(model.SetFacing, model, angle) end
            end,
            function(step)
                ic.distance = step and math.max(.52, math.min(1.65, (ic.distance or 1)-step*.08)) or 1
                F.call(model.SetCamDistanceScale, model, ic.distance)
            end)
    end
    inset(ic)
    return model
end
function Icon:Boss(boss, session)
    local npc = F.portraitID(boss, session)
    local display = npc and (resolved[npc] or F.displays[npc])
    local locked = F.locked()
    -- Keep the binding, but let the client stop drawing the models behind
    -- the enlarged portrait. Recheck the mesh on return just like any hide.
    local covered = not self.large and F.ui.menu == "portrait" and not locked
    if covered and self.model and self.subject and self.subject == npc then
        if not self.paused then
            self.paused = true
            self.model:Hide()
            self.tex:Show()
        end
        return
    end
    local resumed = self.paused
    self.paused = nil
    local hint = (session and session.enemyIcon) or (npc and F.creatureIcons[npc])
    -- SetCreature may know an NPC missing from the offline catalogue. In
    -- icon mode use it only to ask the client for a portrait texture.
    local probe = F.db.iconsOnly and not display and not boss and type(SetPortraitTextureFromCreatureDisplayID) == "function"
    local use = npc and not F.noModel[npc] and not locked and not covered and (not F.db.iconsOnly or probe)
    if self.model and (self.subject ~= (use and npc or nil) or self.probe ~= probe) then
        self.subject, self.loaded, self.probe, self.requested = nil, nil, nil, nil
        self.model:Hide()
    end
    if self.loaded and self.subject == npc then
        if not self.model:IsShown() then self.model:Show() end
        if readyFile(self) then
            if resumed then settle(self) end
            if self.tex:IsShown() then self.tex:Hide() end
            return
        end
        -- The client can discard a mesh while the row's parent is hidden.
        self.loaded, self.subject = nil, nil
    end
    self.tex:Show()
    if boss or self.still ~= display then self.still = nil end
    if not boss then
        if not self.still then
            self.tex:SetTexture(hint or F.icon)
            self.tex:SetTexCoord(0, 1, 0, 1)
            stillPortrait(self, display)
        end
    else self:Face(boss) end
    if not use then return end
    local m = modelFor(self)
    if not m then return end
    if self.subject == npc then
        m:Show()
        faceReady(self)
        return
    end
    m:SetAlpha(0)
    if m.ClearModel then F.call(m.ClearModel, m) end
    m:Show()
    if self.large then self.angle, self.distance = 0, 1 end
    self.subject, self.loaded, self.probe, self.requested = npc, nil, probe, display
    local ok, result
    if display and m.SetDisplayInfo then ok, result = pcall(m.SetDisplayInfo, m, display) end
    if (not ok or F.plain(result) == false) and m.SetCreature then
        self.requested = nil
        ok, result = pcall(m.SetCreature, m, npc)
    end
    if ok and F.plain(result) ~= false then
        faceReady(self)
        if self.subject then settle(self) end
    else
        self.subject = nil
        m:Hide()
    end
end
function K.icon(parent, x, y, size, layer)
    local ic = setmetatable({parent=parent, x=x, y=y, size=size}, Icon)
    ic.edge = K.block(parent, x, y, size, size, "line", layer or "ARTWORK")
    ic.tex = parent:CreateTexture(nil, "OVERLAY")
    inset(ic)
    icons[#icons+1] = ic
    return ic
end
-- An instance picture that fades into the page. It is drawn behind text, so
-- the side the text sits on is always clear.
-- Two textures on one level are drawn in no fixed order, so the picture and its veil name
-- theirs: above the ground of the frame, below everything that is written on it.
-- "stops" say how much of the picture shows from left to right, as {share of the width, share of
-- its strength}. The client's gradients have two ends, so there is one cut of it between any two.
function K.scene(parent, x, y, w, h, strength, raised, bed, stops, deep)
    local layer = raised and "ARTWORK" or "BACKGROUND"
    local scene = {parent=parent, x=x, y=y, w=w, deep=deep, cuts={}, strength=strength or .6, bed=bed or raised and "panel" or "ground"}
    stops = stops or {{0, 0}, {1, 1}}
    -- Two cuts meet on an even unit, where the usual scales have a whole pixel.
    local function edge(share) return share%1 == 0 and w*share or 2*math.floor((x+w*share)/2+.5)-x end
    for i = 2, #stops do
        local a, b = stops[i-1], stops[i]
        local cut = {tex=parent:CreateTexture(nil, layer), from=edge(a[1]), to=edge(b[1]), low=a[2], high=b[2]}
        scene.cuts[i-1] = cut
    end
    -- In the corner of a card the picture goes down in two steps, which keep it inside the curve.
    if stops.corner then
        local last = scene.cuts[#scene.cuts]
        last.to = w-3
        for _, step in ipairs({{3, 1, 1}, {1, 0, 3}}) do
            scene.cuts[#scene.cuts+1] = {tex=parent:CreateTexture(nil, layer), from=w-step[1], to=w-step[2], low=last.high, high=last.high, drop=step[3]}
        end
    end
    for _, cut in ipairs(scene.cuts) do
        if cut.tex.SetDrawLayer then cut.tex:SetDrawLayer(layer, raised and -7 or 2) end
    end
    scene.tex = scene.cuts[1].tex
    scene.veil = K.block(parent, x, y, w, h, nil, raised and "ARTWORK" or "BORDER")
    if scene.veil.SetDrawLayer then scene.veil:SetDrawLayer(raised and "ARTWORK" or "BORDER", raised and -6 or 0) end
    K.fitScene(scene, h)
    return scene
end
function K.fitScene(scene, h)
    if scene.h == h then return end
    scene.h, scene.ratio = h, scene.w/h
    for _, cut in ipairs(scene.cuts) do
        local drop = cut.drop or 0
        K.put(cut.tex, scene.parent, scene.x+cut.from, scene.y+drop, cut.to-cut.from, h-drop)
    end
    local deep = scene.deep or h
    K.put(scene.veil, scene.parent, scene.x, scene.y+h-deep, scene.w, deep)
end
-- A picture between two texts: it fades out on both sides.
function K.band(parent, x, y, w, h, strength)
    return K.scene(parent, x, y, w, h, strength, true, "ground", {{0, 0}, {.5, 1}, {1, 0}})
end
function K.paintScene(scene, zone)
    local shown = zone and zone.texture and true or false
    for _, cut in ipairs(scene.cuts) do cut.tex:SetShown(shown) end
    scene.veil:SetShown(shown)
    if not shown then return end
    local span = math.min(1, zone.aspect/scene.ratio)
    local top = (1-span)*zone.y
    local inset = (1-math.min(1, scene.ratio/zone.aspect))*.5
    local a = F.db.light and scene.bed ~= "artBed" and scene.strength*.75 or scene.strength
    for _, cut in ipairs(scene.cuts) do
        local wide = 1-2*inset
        cut.tex:SetTexture(zone.texture)
        cut.tex:SetTexCoord(inset+wide*cut.from/scene.w, inset+wide*cut.to/scene.w, top+span*(cut.drop or 0)/scene.h, top+span)
        cut.tex:SetGradient("HORIZONTAL", CreateColor(1,1,1,a*cut.low), CreateColor(1,1,1,a*cut.high))
    end
    K.fade(scene.veil, scene.bed, 1, 0, true)
end
-- A tag: a tint, an outline and the word in one colour. One that has more to say needs a
-- frame that notices the cursor.
function K.pill(parent, x, y, h, hover)
    local box = K.frame(hover and "Button" or "Frame", parent, x, y, 40, h)
    box.bg = K.block(box, 0, 0, 40, h, "surface")
    K.edge(box, 40, h, "line")
    box.caption = K.text(box, 0, 0, 40, h, "", 12, "muted", "CENTER")
    if hover then
        box:SetScript("OnEnter", K.enter)
        box:SetScript("OnLeave", K.leave)
        box:SetScript("OnHide", K.leave)
    end
    return box
end
function K.paintPill(box, value, key)
    local w = K.measure(value, 12)+12
    K.resize(box, w, box:GetHeight())
    K.put(box.caption, box, 0, 0, w, box:GetHeight())
    K.say(box.caption, value, key)
    K.fill(box.bg, key == "muted" and "surface" or key, key == "muted" and 1 or .16)
    K.edgeInk(box, key == "muted" and "line" or key, key == "muted" and 1 or .38)
    return w
end
-- A figure with its label under it.
function K.tile(parent, x, y, w, h, label, action)
    local b = K.button(parent, x, y, w, h, "", action, nil, "plain")
    b.value = K.text(b, 4, math.floor(h/2)-18, w-8, 20, "", 16, "text", "CENTER")
    b.label = K.elide(K.text(b, 2, math.floor(h/2)+2, w-4, 16, label, 12, "muted", "CENTER"))
    return b
end
-- White line art from the glyph sheet, tinted with a palette key.
K.metricGlyph = {DamageDone=16, HealingDone=17, DamageTaken=18, Absorbs=19, Interrupts=20, Dispels=21, Deaths=22, AvoidableDamageTaken=23, EnemyDamageTaken=61}
K.metricTone = {DamageDone="gold", HealingDone="green", DamageTaken="red", Absorbs="power", Interrupts="accent", Dispels="teal", Deaths="red",
    AvoidableDamageTaken="red", EnemyDamageTaken="gold"}
K.glyphs = {caret=9, settings=10, check=11, fold=12, prev=13, next=14, search=15, refresh=29, close=30,
    list=32, library=33, shirt=34, talents=35, sun=36, moon=37, file=38, help=39, rotate=40, unseen=55, nga=56, github=57,
    blocked=41, undo=42, home=43, slots=44, eye=45, save=46, crate=47, mana=48,
    copy=49, monitor=50, info=51, alert=52, pause=53, gem=54, swords=16, skull=22, book=26, crown=27, ban=59, arrow=60, target=61, horn=62, bulb=63}
function K.reglyph(tex, name)
    local index = K.glyphs[name] or name
    local column, line = index%16, math.floor(index/16)
    tex:SetTexCoord((column+.02)/16, (column+.98)/16, (line+.02)/4, (line+.98)/4)
end
function K.glyph(parent, name, x, y, size, key)
    local tex = parent:CreateTexture(nil, "ARTWORK")
    tex:SetPoint("TOPLEFT", parent, "TOPLEFT", x, -y)
    tex:SetSize(size, size)
    tex:SetTexture(F.art .. "Glyphs")
    K.reglyph(tex, name)
    if name ~= "nga" then K.tint(tex, key or "muted") end
    return tex
end

-- One tooltip owner at a time. Rows are reused, so the text under a
-- stationary cursor can change without another OnEnter.
local pointed, tipText, tipItem, tipLink
local function inspectItem(b)
    return b.inspect and not F.locked() and b.itemID or nil
end
local function ownsTip(b)
    local tip = GameTooltip
    if not tip then return false end
    local owned = F.call(tip.IsOwned, tip, b)
    if owned == nil then return F.call(tip.GetOwner, tip) == b end
    return owned
end
local function nativeItem(tip, set, value, id)
    if not set then return false end
    F.call(tip.ClearLines, tip)
    local ok, result = pcall(set, tip, value)
    if not ok or F.plain(result) == false then return false end
    -- A cache miss can leave just the title or the loading placeholder.
    if tip.NumLines and (F.number(F.call(tip.NumLines, tip)) or 0) < 2 then return false end
    if tip.GetItem then
        local read, _, link, itemID = pcall(tip.GetItem, tip)
        if read then
            local text = F.text(link)
            local shown = F.number(itemID) or (text and tonumber(text:match("item:(%d+)") or ""))
            if shown and shown ~= id then return false end
        end
    end
    return true
end
local function own(tip, b) return pcall(tip.SetOwner, tip, b, b.tipSide or "ANCHOR_RIGHT") end
local function showTip(b)
    local tip = GameTooltip
    if not tip or not own(tip, b) then return end
    pointed, tipText, tipItem = b, b.tip, inspectItem(b)
    tipLink = tipItem and b.itemLink
    local native = tipItem and (tipLink and nativeItem(tip, tip.SetHyperlink, tipLink, tipItem)
        or own(tip, b) and nativeItem(tip, tip.SetItemByID, tipItem, tipItem)
        or own(tip, b) and nativeItem(tip, tip.SetHyperlink, "item:" .. tipItem, tipItem))
    if not native then
        -- An item the client has no data for hides the tooltip, and hiding drops its owner.
        if tipItem then own(tip, b) end
        F.call(tip.ClearLines, tip)
        local facts = b.facts or b.summary and b.itemID and F.itemSummary(b.itemID) or ""
        F.call(tip.SetText, tip, tipText .. facts .. (b.origin and "\n" .. b.origin or ""), 1, .92, .75, 1, true)
        if tipItem and b.loadDetails and (tip.SetItemByID or tip.SetHyperlink) then b:loadDetails() end
    elseif b.origin then F.call(tip.AddLine, tip, b.origin, 1, .82, .55, true) end
    F.call(tip.Show, tip)
end
local function leave(b)
    if b.hover then b.hover:Hide() end
    if pointed == b then
        pointed, tipText, tipItem, tipLink = nil, nil, nil, nil
        local tip = GameTooltip
        if ownsTip(b) and not pcall(tip.Hide, tip) and tip == GameTooltip and ownsTip(b) then
            -- A tooltip hook may have failed or transferred ownership.
            F.call(tip.SetShown, tip, false)
        end
    end
end
local function enter(b)
    if not b:IsEnabled() then return end
    -- SetAlpha overrides SetVertexColor's opacity on a WoW texture.
    -- Keep the tint in the palette and the overlay under the label.
    if b.hover then b.hover:Show() end
    if b.tip and GameTooltip then showTip(b) end
end
K.enter, K.leave = enter, leave
function K.forgetItem(id)
    if pointed and pointed.itemID == id then tipItem = nil end
end
function K.dropTip()
    if pointed then leave(pointed) end
end
function K.syncTip()
    local b = pointed
    if not b then return end
    if not b.tip or not b:IsEnabled() or not b:IsVisible() then leave(b)
    elseif (b.tip ~= tipText or inspectItem(b) ~= tipItem or (tipItem and tipLink ~= b.itemLink)) and ownsTip(b) then showTip(b) end
end

-- The ground of a control: an outline with round corners and its fill.
local function bed(b, w, h, fill)
    b.rim = K.round(b, 0, 0, w, h, "line")
    b.bg = K.round(b, 1, 1, w-2, h-2, fill, "BORDER")
end
-- Buttons. "plain" has no resting fill and "soft", the default, no outline. A "control" stands on
-- a card, a "field" on the page itself.
function K.button(parent, x, y, w, h, value, action, tip, look)
    local b = K.frame("Button", parent, x, y, w, h)
    if look == "control" or look == "field" then bed(b, w, h, look == "field" and "panel" or "surface")
    elseif look ~= "plain" then b.bg = K.round(b, 0, 0, w, h, "surface") end
    b.hover = K.round(b, 0, 0, w, h, "text", "ARTWORK", .07)
    -- A separate texture alpha also caps the tint on older clients.
    b.hover:SetAlpha(.07)
    b.hover:Hide()
    b.caption = K.text(b, 4, 0, w-8, h, value, 12, "text", "CENTER")
    b.tip = tip
    b:SetScript("OnEnter", enter)
    b:SetScript("OnLeave", leave)
    b:SetScript("OnHide", leave)
    b:SetScript("OnClick", action)
    return b
end
function K.can(b, enabled)
    b:SetEnabled(enabled and true or false)
    b:SetAlpha(enabled and 1 or .45)
    if not enabled then leave(b) end
end
function K.iconButton(parent, x, y, size, name, action, tip, look)
    local b = K.button(parent, x, y, size, size, "", action, tip, look or "plain")
    local inner = size-8
    b.glyph = K.glyph(b, name, 4, 4, inner, "secondary")
    return b
end
-- Text followed by a chevron, for jumps to another page.
function K.link(parent, x, y, h, value, action, tip, key)
    local w = K.measure(value, 12)+16
    local b = K.button(parent, x, y, w, h, value, action, tip, "plain")
    K.put(b.caption, b, 0, 0, w-12, h)
    b.caption:SetJustifyH("LEFT")
    K.ink(b.caption, key or "accent")
    b.glyph = K.glyph(b, "next", w-11, (h-10)/2, 10, key or "accent")
    return b
end
function K.relabel(b, value, limit)
    local w = math.min(K.measure(value, 12)+16, limit or 2000)
    b.caption:SetText(value)
    K.resize(b, w, b:GetHeight())
    K.put(b.caption, b, 0, 0, w-12, b:GetHeight())
    K.put(b.glyph, b, w-11, (b:GetHeight()-10)/2, 10, 10)
    return w
end

-- A row of choices inside one border. Widths follow the labels, so no
-- language needs its own layout. A given width is shared out evenly.
function K.segment(parent, x, y, h, labels, pick, pad, wide)
    local box = K.frame("Frame", parent, x, y, 10, h)
    bed(box, 10, h, "surface")
    K.fill(box.rim, "hair")
    box.items, box.pick = {}, pick
    local at, even = 1, nil
    if wide then
        even = math.floor((wide-2)/#labels)
        for _, value in ipairs(labels) do even = math.max(even, K.measure(value, 12)+8) end
    end
    for i, value in ipairs(labels) do
        local w = even or K.measure(value, 12)+(pad or 16)
        local b = K.button(box, at, 1, w, h-2, value, function() pick(i) end, nil, "plain")
        b.bg = K.round(b, 0, 0, w, h-2, "text", "BACKGROUND", .07)
        box.items[i] = b
        at = at+w
    end
    K.resize(box, at+1, h)
    box.width = at+1
    return box
end
function K.choose(box, index)
    for i, b in ipairs(box.items) do
        b.bg:SetShown(i == index)
        K.ink(b.caption, i == index and "text" or "muted")
    end
end

-- A list shows a fixed pool of rows and moves an offset. The wheel scrolls it, and the thumb says
-- where the window sits. The thumb can be dragged: it takes the steps of the wheel until it is
-- under the cursor. Its button is wider than the line and keeps the drag to itself, so the
-- window stays where it is. "move" is the page's answer to the wheel, unless the parent has one.
local function cursor(frame)
    local ok, _, y = pcall(GetCursorPosition)
    local scale = F.number(F.call(frame.GetEffectiveScale, frame)) or 1
    y = ok and F.number(y)
    return y and scale > 0 and y/scale or nil
end
function K.thumb(parent, x, y, h, move)
    local t = {h=h, x=x, y=y, parent=parent, offset=0, spare=0, size=h}
    t.track = K.block(parent, x, y, 3, h, "hair", "ARTWORK")
    t.bar = K.block(parent, x, y, 3, h, "line", "OVERLAY")
    local grip, stride = K.frame("Button", parent, x-3, y, 9, h), 1
    grip:SetFrameLevel(parent:GetFrameLevel()+4)
    t.grip = grip
    local function scroll(target)
        local go = move or parent.scroll
        for _ = 1, 60 do
            local before = t.offset
            -- Nearer than half a step is as near as the wheel can bring it.
            if not go or math.abs(target-before)*2 < stride then return end
            go(target > before and 1 or -1)
            if t.offset == before then return end
            stride = math.max(stride, math.abs(t.offset-before))
        end
    end
    local function stop()
        grip:SetScript("OnUpdate", nil)
        K.fill(t.bar, "line")
    end
    grip:SetScript("OnMouseDown", function(_, button)
        local at, from = cursor(grip), t.offset
        if button ~= "LeftButton" or not at or t.spare < 1 then return end
        K.fill(t.bar, "muted")
        grip:SetScript("OnUpdate", function()
            local now = cursor(grip)
            if now and t.h > t.size then
                scroll(math.floor(math.max(0, math.min(t.spare, from+(at-now)/(t.h-t.size)*t.spare))+.5))
            end
        end)
    end)
    grip:SetScript("OnMouseUp", stop)
    grip:SetScript("OnHide", stop)
    return t
end
function K.slide(t, offset, visible, total)
    local shown = total > visible
    t.offset, t.spare = offset, math.max(0, total-visible)
    t.track:SetShown(shown)
    t.bar:SetShown(shown)
    t.grip:SetShown(shown)
    if not shown then return end
    -- A list can begin or end somewhere else than when it was made: the page sets y and h.
    t.size = math.max(12, t.h*visible/total)
    K.put(t.track, t.parent, t.x, t.y, 3, t.h)
    K.put(t.grip, t.parent, t.x-3, t.y, 9, t.h)
    K.put(t.bar, t.parent, t.x, t.y+(t.h-t.size)*offset/t.spare, 3, t.size)
end
function K.wheel(frame, move)
    frame.scroll = move
    frame:EnableMouseWheel(true)
    frame:SetScript("OnMouseWheel", function(_, delta) move(delta > 0 and -1 or 1) end)
end
function K.clamp(offset, visible, total)
    return math.max(0, math.min(offset or 0, total-visible))
end

-- The field grows leftwards to show its whole hint.
function K.search(parent, right, y, w, h, hint, changed, submit)
    w = math.max(w, K.measure(hint, 12)+48)
    local field = K.frame("Frame", parent, right-w, y, w, h)
    bed(field, w, h, "panel")
    field.wide = w
    K.glyph(field, "search", 5, (h-12)/2, 12, "faint")
    field.prompt = K.text(field, 22, 0, w-42, h, hint, 12, "faint")
    -- The field ends where the clear button begins, so a click there has one owner.
    local box = K.frame("EditBox", field, 22, 0, w-h-21, h)
    field.search, field.query = box, ""
    box:SetAutoFocus(false)
    K.font(box, 12)
    -- A field without a template types in white, which the light theme cannot show.
    K.ink(box, "text")
    -- The longest item name in any language has 68 letters.
    box:SetMaxLetters(80)
    field.clear = K.iconButton(field, w-h+1, 1, h-2, "close", function()
        box:SetText("")
        box:SetFocus()
    end, T("清除搜索","Clear search"))
    field.clear:Hide()
    box:SetScript("OnTextChanged", function(self, byUser)
        local raw = F.text(self:GetText()) or ""
        field.prompt:SetShown(raw == "")
        field.clear:SetShown(raw ~= "")
        field.query = F.nameKey(raw)
        changed(byUser)
    end)
    box:SetScript("OnEscapePressed", function(self)
        if self:GetText() ~= "" then self:SetText("") end
        self:ClearFocus()
    end)
    box:SetScript("OnEnterPressed", function(self)
        self:ClearFocus()
        if submit then submit() end
    end)
    field:SetScript("OnHide", function() box:ClearFocus() end)
    return field
end

function K.switch(parent, x, y, action)
    local b = K.button(parent, x, y, 30, 16, "", action, nil, "plain")
    b.plate = K.plate(b, 0, 0, 30, 16, 4)
    b.knob = K.round(b, 2, 2, 12, 12, "muted", "ARTWORK")
    return b
end
function K.flip(b, on)
    b.plate:Paint(on and "accent" or "line", on and "accent" or "line")
    K.fill(b.knob, on and "onAccent" or "muted")
    K.put(b.knob, b, on and 16 or 2, 2, 12, 12)
    b.on = on
end

-- A popover sits above its page. The catcher beneath it turns a click
-- anywhere else into "close".
function K.popover(root, x, y, w, h, close)
    local catcher = K.frame("Button", root, 0, 0, root:GetWidth(), root:GetHeight())
    catcher:SetFrameLevel(root:GetFrameLevel()+40)
    -- The control that opened the popover is drawn as open until the next draw.
    catcher:SetScript("OnClick", function()
        close()
        F.draw()
    end)
    catcher:Hide()
    -- Popovers are positioned against the workspace. The catcher still
    -- covers the entire window, including the rail.
    x, y = K.inset+x, K.top+y-30
    local box = K.frame("Frame", catcher, x, y, w, h)
    local plate, halo = K.paintCard(box, 0, 0, w, h), {}
    -- The page beneath goes on in the same colours. A soft margin of its ground sets the two apart.
    for i, grow in ipairs({12, 7, 3}) do
        halo[i] = sheet(catcher, -8, 6+grow, true)
        halo[i].grow = grow
        for n = 1, 7 do K.fill(halo[i][n], "ground", .3) end
    end
    local place = plate.Place
    function plate:Place(_, _, wide, tall)
        place(self, 0, 0, wide, tall)
        for _, set in ipairs(halo) do spread(set, catcher, x-set.grow, y-set.grow, wide+2*set.grow, tall+2*set.grow) end
    end
    plate:Place(0, 0, w, h)
    box.plate = plate
    box:EnableMouse(true)
    box.catcher = catcher
    return box
end
