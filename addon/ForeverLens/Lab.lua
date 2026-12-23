-- /fl lab: a bench for checks that only the live client can answer: which
-- font files it draws with and how large, names in other alphabets, borders,
-- bar textures, and which calls it has. One screenshot holds all of it.
local _, F = ...
if not F.active then return end
local K, ui = F.kit, F.ui
local page = {}
F.pages.lab = page
-- A bench for the person testing a build, not a feature: Chinese or English only.
local function L(zh, en) return F.locale == "zhCN" and zh or en end

local sizes = {12, 13, 15, 17, 24}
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
function page.create(stage)
    local p = K.frame("Frame", stage, 0, 0, K.width, K.stage)
    ui.lab = p
    K.text(p, 12, 8, 500, 20, L("测试页 · v", "Bench · v") .. F.version .. " · " .. F.locale, 13)
    p.back = K.link(p, 0, 8, 20, L("回到战报", "Back to the report"), function() F.show("report") end)
    K.put(p.back, p, K.width-12-p.back:GetWidth(), 8)
    K.line(p, 0, 34, K.width)

    K.text(p, 12, 40, 110, 16, L("字体", "Fonts"), 12, "secondary")
    for i, name in ipairs({L("字号", "Size"), L("一行", "1 line"), L("四行", "4 lines"), L("宽", "Width")}) do
        K.text(p, 134+(i-1)*46, 40, 44, 16, name, 12, "faint", "RIGHT")
    end
    p.faces, p.probe = {}, K.text(p, 0, 0, 300, 40, "", 12)
    p.probe:Hide()
    local y = 58
    for i, size in ipairs(sizes) do
        local tall = math.max(20, size+8)
        local row = {sample=K.text(p, 12, y, 118, tall, "战报 Ab", size), cells={}}
        for n = 1, 4 do row.cells[n] = K.text(p, 134+(n-1)*46, y, 44, tall, "", 12, "text", "RIGHT") end
        row.file = K.elide(K.text(p, 326, y, 72, tall, "", 12, "muted"))
        p.faces[i] = row
        y = y+tall
    end
    p.names = {}
    for i, size in ipairs({12, 17}) do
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

    K.line(p, 404, 35, K.stage-35, true)
    K.text(p, 416, 40, 392, 16, L("客户端接口", "Calls this client offers"), 12, "secondary")
    p.rows = {}
    for i = 1, 13 do
        y = 58+(i-1)*18
        p.rows[i] = {name=K.elide(K.text(p, 416, y, 220, 18, "", 12)), state=K.text(p, 638, y, 170, 18, "", 12, "muted", "RIGHT")}
    end
    K.line(p, 416, 298, 392)
    p.listNote = K.text(p, 416, 302, 392, 16, "", 12, "secondary")
    p.list = {}
    for i = 1, 6 do
        y = 320+(i-1)*17
        p.list[i] = {id=K.text(p, 416, y, 36, 17, "", 12, "faint"), name=K.elide(K.text(p, 456, y, 280, 17, "", 12)),
            length=K.text(p, 740, y, 68, 17, "", 12, "muted", "RIGHT")}
    end
    K.line(p, 416, 428, 392)
    K.text(p, 416, 432, 392, 16, L("自己的承伤明细", "Your own damage taken"), 12, "secondary")
    p.taken = K.elide(K.text(p, 416, 449, 392, 34, "", 12, "muted", "LEFT", true))
    return p
end
function page.render(p)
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
