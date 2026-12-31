-- /fl lab: what only the live client can answer. The first page has the open questions of every
-- module, one row each, so that one screenshot after an evening of raiding settles them all.
-- Rows come from F.lab.add in Core.lua. The second page is a bench for what the client draws:
-- font files and their sizes, names in other alphabets, borders, bars, and which calls it has.
local _, F = ...
if not F.active then return end
local K, ui = F.kit, F.ui
-- For the person testing a build, not a feature: Chinese or English only.
local L = F.lab.L
-- What the rows remember began with the last loading of the addon.
local since = date and date("%H:%M") or nil
local page = {title=L("实机验证", "Client checks"), headWidth=300, subtitle=function()
    return "v" .. F.version .. "  ·  " .. F.locale .. (since and "  ·  " .. L(since .. " 起", "since " .. since) or "")
end}
F.pages.lab = page

-- Whether an addon may read the auras of others between two fights, and whether it knows a flask or
-- food among them. The numbers are those of src/consumables.json. Only counts are shown.
local supplies = {}
for id in ("17626 17627 17628 17629 1293740 1293741 1293742 1293743"):gmatch("%d+") do supplies[tonumber(id)] = 1 end
for id in ("15852 18124 18140 19705 19706 19708 19709 19710 19711 24799 24870 25660 25941 26030 1225778 1225779 1225780 1225782 " ..
    "1248406 1248420 1248421 1248422 1249519 1249520 1249523 1249926 1249927 1319310"):gmatch("%d+") do supplies[tonumber(id)] = 2 end
F.lab.add(140, L("队友身上的增益", "Buffs of others"), function()
    local count = F.call(IsInRaid) and F.number(F.call(GetNumGroupMembers))
    if not count then return L("不在团队里", "not in a raid group"), "muted" end
    if F.locked() then return L("战斗中不读", "not read in a fight"), "muted" end
    local get = C_UnitAuras and (C_UnitAuras.GetBuffDataByIndex or C_UnitAuras.GetAuraDataByIndex)
    local others, read, hidden, with = 0, 0, 0, {0, 0}
    for i = 1, math.min(count, 40) do
        if F.call(UnitIsUnit, "raid" .. i, "player") ~= true then
            others = others+1
            local seen, secret, has = false, false, {}
            for n = 1, 40 do
                local ok, aura = pcall(get, "raid" .. i, n, "HELPFUL")
                if not ok or aura == nil then break end
                local id = F.number(F.read(aura, "spellId"))
                if id then seen, has[supplies[id] or 0] = true, true else secret = true end
            end
            if seen then read = read+1 elseif secret then hidden = hidden+1 end
            for kind = 1, 2 do if has[kind] then with[kind] = with[kind]+1 end end
        end
    end
    return string.format(L("%d 人中能读 %d 人，被隐藏 %d 人 · 合剂 %d · 食物 %d", "%d others: %d readable, %d hidden · flask %d · food %d"),
        others, read, hidden, with[1], with[2]), read > 0 and "green" or nil
end)

local sizes = {11, 12, 14, 16, 19, 26}
local ruler, names = "无限战纪 ForeverLens 0123456789", "Thrall 萨尔 薩爾 스랄 Тралл"
local function has(fn) return type(fn) == "function" end
local function figure(label, method)
    return label[method] and F.number(F.call(label[method], label)) or nil
end
local function round(n) return n and string.format("%.1f", n) or "—" end
-- What the client draws a size with, and how large that comes out.
local function face(p, i)
    local label = p.faces[i].sample
    local file, size = nil, nil
    local ok, path, height = pcall(label.GetFont, label)
    if ok then file, size = F.text(path), F.number(height) end
    p.probe:SetWidth(300)
    K.font(p.probe, sizes[i])
    p.probe:SetWordWrap(true)
    p.probe:SetText("一")
    local one = figure(p.probe, "GetStringHeight")
    p.probe:SetText("一\n二\n三\n四")
    local four = figure(p.probe, "GetStringHeight")
    p.probe:SetText(ruler)
    return round(size), round(one), round(four), round(figure(p.probe, "GetUnboundedStringWidth")),
        (file or "—"):gsub("^.*[\\/]", "")
end
local function probes()
    local root = ui.root
    local scale = F.number(F.call(root.GetEffectiveScale, root))
    local pixel = PixelUtil and scale and F.number(F.call(PixelUtil.GetNearestPixelSize, 1, scale, 1))
    local item, meter, recap, chat = C_Item, C_DamageMeter, C_DeathRecap, C_ChatInfo
    local logging
    if chat and has(chat.IsLoggingCombat) then
        local ok, on, full = pcall(chat.IsLoggingCombat)
        logging = ok and tostring(F.plain(on)) .. " / " .. tostring(F.plain(full)) or nil
    end
    return {
        {"PixelUtil.GetNearestPixelSize", PixelUtil and has(PixelUtil.GetNearestPixelSize), pixel and string.format("%.4f", pixel)},
        {"Frame:GetEffectiveScale", has(root.GetEffectiveScale), scale and string.format("%.4f", scale)},
        {"CreateFontFamily", has(CreateFontFamily), K.families()[K.size(12)] and "OK" or nil},
        {"GetFontObjectForAlphabet", GameTooltipText and has(GameTooltipText.GetFontObjectForAlphabet)},
        {"C_ChatInfo.IsLoggingCombat", chat and has(chat.IsLoggingCombat), logging},
        {"C_CVar.SetCVar", C_CVar and has(C_CVar.SetCVar), "advancedCombatLogging " .. (F.advancedOn() and "1" or "0")},
        {"C_Item.GetItemNameByID", item and has(item.GetItemNameByID)},
        {"C_Item.RequestLoadItemDataByID", item and has(item.RequestLoadItemDataByID)},
        {"ChatFrameUtil.InsertLink", ChatFrameUtil and has(ChatFrameUtil.InsertLink)},
        {"GameTooltip:SetItemByID", GameTooltip and has(GameTooltip.SetItemByID)},
        {"C_DamageMeter.GetCombatSessionSourceFromID", meter and has(meter.GetCombatSessionSourceFromID)},
        {"C_DeathRecap.GetRecapMaxHealth", recap and has(recap.GetRecapMaxHealth)},
        {"UnitGroupRolesAssigned", has(UnitGroupRolesAssigned)},
    }
end
-- The recap puts a made-up last name behind a creature's name. How it is joined, and
-- whether every hit gets a new one, shows here: raw name, creature, end of the unit's ID.
local function recapNames(s)
    local seen, found = {}, {}
    for _, row in ipairs(s.stats.Deaths.rows) do
        local raw = row.rid and C_DeathRecap and F.call(C_DeathRecap.GetRecapEvents, row.rid)
        for i = 1, type(raw) == "table" and math.min(#raw, 128) or 0 do
            local ev = F.read(raw, i)
            local name, unit = F.text(F.read(ev, "sourceName")), F.text(F.read(ev, "sourceGUID"))
            local id, tail = (unit or ""):match("^%a+%-%d+%-%d+%-%d+%-%d+%-(%d+)%-(%x+)$")
            if name and id and not seen[name] then
                seen[name] = true
                found[#found+1] = name .. " #" .. id .. "/" .. tail:sub(-3)
                if #found == 8 then return found end
            end
        end
    end
    return found
end
-- Our gradient, the bar of the client's own damage meter, and its oldest one.
local bars = {
    {L("现在用的渐变", "Gradient in use")},
    {L("自带伤害统计的条", "Client's own meter"), atlas="UI-HUD-CoolDownManager-Bar"},
    {L("经典状态条", "Classic status bar"), file="Interface\\TargetingFrame\\UI-StatusBar"},
}
-- The rows of the open questions, at most as many as fit a page without scrolling.
local function answers(v)
    local rows = F.lab.rows
    local tall = math.min(28, K.pitch(#rows, K.stage-8))
    for i, row in ipairs(rows) do
        local line = v.rows[i]
        if not line then
            line = {name=K.elide(K.text(v, 12, 0, 190, tall, "", 12, "secondary")), value=K.elide(K.text(v, 210, 0, K.width-222, tall, "", 12)),
                rule=K.line(v, 12, 0, K.width-24, false, "hair")}
            v.rows[i] = line
        end
        local y = 4+(i-1)*tall
        K.put(line.name, v, 12, y, 190, tall)
        K.put(line.value, v, 210, y, K.width-222, tall)
        K.put(line.rule, v, 12, y)
        line.rule:SetShown(i > 1 and math.floor(rows[i-1].order/100) ~= math.floor(row.order/100))
        line.name:SetText(row.label)
        local ok, value, tone = pcall(row.fn)
        -- A question that fails must not take the others with it. The error is an answer as well.
        if not ok then value, tone = tostring(value):gsub("^.-:%d+: ", ""), "red" end
        value = F.plain(value)
        value = F.text(type(value) == "number" and tostring(value) or value)
        K.say(line.value, value or "—", value and tone or value and "text" or "muted")
    end
end
local function bench(p)
    K.text(p, 12, 6, 110, 16, L("字体", "Fonts"), 12, "secondary")
    for i, name in ipairs({L("字号", "Size"), L("一行", "1 line"), L("四行", "4 lines"), L("宽", "Width")}) do
        K.text(p, 134+(i-1)*46, 6, 44, 16, name, 12, "faint", "RIGHT")
    end
    p.faces, p.probe = {}, K.text(p, 0, 0, 300, 40, "", 12)
    p.probe:Hide()
    local y = 24
    for i, size in ipairs(sizes) do
        local tall = math.max(20, size+8)
        local row = {sample=K.text(p, 12, y, 118, tall, "战报 Ab", size), cells={}}
        for n = 1, 4 do row.cells[n] = K.text(p, 134+(n-1)*46, y, 44, tall, "", 12, "text", "RIGHT") end
        row.file = K.elide(K.text(p, 326, y, 72, tall, "", 12, "muted"))
        p.faces[i] = row
        y = y+tall
    end
    p.names = {}
    for i, size in ipairs({12, 16}) do
        p.names[i] = K.text(p, 12, y+4, 380, size+8, names, size)
        y = y+size+10
    end

    K.line(p, 12, y+6, 380)
    K.text(p, 12, y+10, 380, 16, L("色条", "Bars"), 12, "secondary")
    y = y+30
    p.bars = {}
    for i, bar in ipairs(bars) do
        local tex = K.block(p, 12, y, 230, 18, nil, "ARTWORK")
        local ok = true
        if bar.atlas then ok = tex.SetAtlas and pcall(tex.SetAtlas, tex, bar.atlas) or false
        elseif bar.file then tex:SetTexture(bar.file)
        else
            tex:SetColorTexture(1, 1, 1, 1)
            tex:SetGradient("HORIZONTAL", CreateColor(.25, .78, .92, .06), CreateColor(.25, .78, .92, .36))
        end
        if i > 1 then tex:SetVertexColor(.25, .78, .92, 1) end
        p.bars[i] = ok
        K.text(p, 20, y, 200, 18, "Thrall", 12)
        K.text(p, 254, y, 140, 18, bar[1], 12, "muted")
        y = y+22
    end

    K.line(p, 12, y+4, 380)
    p.lineNote = K.text(p, 12, y+8, 380, 16, "", 12, "secondary")
    -- Top row: plain one-unit lines at fractional offsets. Bottom row: the same boxes sized to whole pixels.
    y = y+30
    for i = 0, 5 do
        local x = 12+i*62+i*.2
        local box = K.frame("Frame", p, x, y+i*.2, 50, 24)
        for _, e in ipairs({{0, 0, 50, 1}, {0, 23, 50, 1}, {0, 1, 1, 22}, {49, 1, 1, 22}}) do
            K.block(box, e[1], e[2], e[3], e[4], "line", "BORDER")
        end
        K.panel(p, x, y+30+i*.2, 50, 24, nil, "line")
    end

    K.line(p, 12, 414, 380)
    K.text(p, 12, 418, 380, 16, L("死亡摘要里的原名", "Raw names in the death recap"), 12, "secondary")
    p.recap = K.elide(K.text(p, 12, 435, 380, 48, "", 12, "muted", "LEFT", true))

    K.line(p, 404, 0, K.stage, true)
    K.text(p, 416, 6, 392, 16, L("客户端接口", "Calls this client offers"), 12, "secondary")
    p.rows = {}
    for i = 1, 13 do
        y = 24+(i-1)*18
        p.rows[i] = {name=K.elide(K.text(p, 416, y, 220, 18, "", 12)), state=K.text(p, 638, y, 170, 18, "", 12, "muted", "RIGHT")}
    end
    K.line(p, 416, 264, 392)
    p.listNote = K.text(p, 416, 270, 392, 16, "", 12, "secondary")
    p.list = {}
    for i = 1, 8 do
        y = 290+(i-1)*17
        p.list[i] = {id=K.text(p, 416, y, 36, 17, "", 12, "faint"), name=K.elide(K.text(p, 456, y, 280, 17, "", 12)),
            length=K.text(p, 740, y, 68, 17, "", 12, "muted", "RIGHT")}
    end
    K.line(p, 416, 428, 392)
    K.text(p, 416, 432, 392, 16, L("自己的承伤明细", "Your own damage taken"), 12, "secondary")
    p.taken = K.elide(K.text(p, 416, 449, 392, 34, "", 12, "muted", "LEFT", true))
end
function page.create(stage)
    local p = K.frame("Frame", stage, 0, 0, K.width, K.stage)
    ui.lab = p
    p.live, p.bench = K.frame("Frame", p, 0, 0, K.width, K.stage), K.frame("Frame", p, 0, 0, K.width, K.stage)
    p.live.rows, p.side = {}, 1
    bench(p.bench)
    p.sides = K.segment(p, 0, 9-K.top, 22, {L("实测", "Live answers"), L("画面", "Drawing")}, function(i)
        p.side = i
        F.draw()
    end)
    return p
end
function page.render(p)
    -- In the head of the window, left of the state of the log.
    K.put(p.sides, p, ui.artRoom-p.sides.width, 9-K.top)
    K.choose(p.sides, p.side)
    p.live:SetShown(p.side == 1)
    p.bench:SetShown(p.side == 2)
    if p.side == 1 then answers(p.live); return end
    p = p.bench
    for i, row in ipairs(p.faces) do
        local values = {face(p, i)}
        for n = 1, 4 do row.cells[n]:SetText(values[n]) end
        row.file:SetText(values[5])
    end
    for i, row in ipairs(probes()) do
        local line = p.rows[i]
        line.name:SetText(row[1])
        K.say(line.state, row[2] and (row[3] or L("有", "present")) or L("没有", "missing"), row[2] and "green" or "gold")
    end
    p.lineNote:SetText(L("边线：上排一单位，下排整像素 ", "Borders: one unit above, whole pixels below ") .. string.format("%.3f", K.px()))
    -- The raw names: a boss fight carries the client's own mark.
    local raw = C_DamageMeter and F.call(C_DamageMeter.GetAvailableCombatSessions)
    local total = type(raw) == "table" and #raw or 0
    p.listNote:SetText(L("战斗分段 ", "Segments ") .. total)
    for i, row in ipairs(p.list) do
        local item = total > 0 and F.read(raw, total-i+1) or nil
        row.id:SetText(item and "#" .. (F.number(F.read(item, "sessionID")) or "?") or "")
        row.name:SetText(item and (F.text(F.read(item, "name")) or "?") or "")
        row.length:SetText(item and F.time(F.number(F.read(item, "durationSeconds"))) or "")
    end
    -- The interrupt page only says that a key cast got through when the boss's
    -- spell shows up here.
    local s, found, units = F.current, nil, nil
    if s and s.stats and not F.locked() then
        units = not s.demo and s.stats.Deaths and recapNames(s) or nil
        for _, row in ipairs(s.stats.DamageTaken.rows) do
            if row.mine then
                found = {}
                for i, e in ipairs(F.details(s, "DamageTaken", row)) do
                    if i > 6 then break end
                    found[i] = F.spellLabel(s, e) .. " #" .. (e.spell or 0)
                end
            end
        end
    end
    p.taken:SetText(found and #found > 0 and table.concat(found, "   ") or "—")
    p.recap:SetText(units and #units > 0 and table.concat(units, "   ") or "—")
end
