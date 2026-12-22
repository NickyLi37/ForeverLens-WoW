-- /fl lab: a bench for checks that only the live client can answer. It shows
-- the drawing methods side by side and lists which calls this client has.
-- Nothing else in the addon creates a mask; this page is where to compare them.
local _, F = ...
if not F.active then return end
local K, ui = F.kit, F.ui
local page = {}
F.pages.lab = page
-- A bench for the person testing a build, not a feature: Chinese or English only.
local function L(zh, en) return F.locale == "zhCN" and zh or en end

local sizes = {16, 20, 28, 32}
local function sample(tex, n)
    tex:SetTexture(F.art .. "RaidFaces")
    local x, y = n%8, math.floor(n/8)
    tex:SetTexCoord((x+.02)/8, (x+.98)/8, (y+.02)/4, (y+.98)/4)
end
local function masked(parent, x, y, size, n, file, coords)
    local tex = parent:CreateTexture(nil, "ARTWORK")
    tex:SetPoint("TOPLEFT", parent, "TOPLEFT", x, -y)
    tex:SetSize(size, size)
    sample(tex, n)
    if not parent.CreateMaskTexture or not tex.AddMaskTexture then return false end
    local mask = parent:CreateMaskTexture()
    mask:SetPoint("TOPLEFT", parent, "TOPLEFT", x, -y)
    mask:SetSize(size, size)
    local ok = pcall(mask.SetTexture, mask, file, "CLAMPTOBLACKADDITIVE", "CLAMPTOBLACKADDITIVE")
    if coords then mask:SetTexCoord(coords[1], coords[2], coords[3], coords[4]) end
    return ok and pcall(tex.AddMaskTexture, tex, mask)
end
local function has(fn) return type(fn) == "function" end
local probe
local function probes()
    if not probe then
        probe = UIParent:CreateFontString(nil, "BACKGROUND", "GameFontNormal")
        probe:Hide()
    end
    local root = ui.root
    local scale = F.number(F.call(root.GetEffectiveScale, root))
    local pixel = PixelUtil and scale and F.number(F.call(PixelUtil.GetNearestPixelSize, 1, scale, 1))
    local item, meter, recap = C_Item, C_DamageMeter, C_DeathRecap
    return {
        {"PixelUtil.GetNearestPixelSize", PixelUtil and has(PixelUtil.GetNearestPixelSize),
            pixel and string.format("%.4f", pixel) or nil},
        {"Frame:GetEffectiveScale", has(root.GetEffectiveScale), scale and string.format("%.4f", scale) or nil},
        {"FontString:GetUnboundedStringWidth", has(probe.GetUnboundedStringWidth)},
        {"FontString:GetStringWidth", has(probe.GetStringWidth)},
        {"FontString:GetStringHeight", has(probe.GetStringHeight)},
        {"Frame:CreateMaskTexture", has(root.CreateMaskTexture)},
        {"Frame:IsMouseOver", has(root.IsMouseOver)},
        {"date", has(date), F.text(F.call(date, "%H:%M"))},
        {"C_Item.GetItemInfo", item and has(item.GetItemInfo)},
        {"C_Item.GetItemNameByID", item and has(item.GetItemNameByID)},
        {"C_Item.RequestLoadItemDataByID", item and has(item.RequestLoadItemDataByID)},
        {"C_Item.IsItemDataCachedByID", item and has(item.IsItemDataCachedByID)},
        {"ChatFrameUtil.InsertLink", ChatFrameUtil and has(ChatFrameUtil.InsertLink)},
        {"ChatEdit_InsertLink", has(ChatEdit_InsertLink)},
        {"GameTooltip:SetItemByID", GameTooltip and has(GameTooltip.SetItemByID)},
        {"C_DamageMeter.GetCombatSessionSourceFromID", meter and has(meter.GetCombatSessionSourceFromID)},
        {"C_DeathRecap.GetRecapEvents", recap and has(recap.GetRecapEvents)},
        {"C_Spell.GetSpellName", C_Spell and has(C_Spell.GetSpellName)},
        {"UnitGroupRolesAssigned", has(UnitGroupRolesAssigned)},
    }
end
function page.create(stage)
    local p = K.frame("Frame", stage, 0, 0, K.width, K.stage)
    ui.lab = p
    K.text(p, 12, 8, 500, 20, L("测试页 · 这些只能在游戏里验证", "Bench · things only the live client can confirm"), 13)
    p.back = K.link(p, 0, 8, 20, L("回到战报", "Back to the report"), function() F.show("report") end)
    K.put(p.back, p, K.width-12-p.back:GetWidth(), 8)
    K.line(p, 0, 34, K.width)

    K.text(p, 12, 42, 380, 18, L("图标的三种画法", "Three ways to draw an icon"), 12, "secondary")
    local rows = {
        {L("方形裁切（新界面在用）", "Square crop (what the panel uses)")},
        {L("图集遮罩（0.12 的做法）", "Atlas mask (as in 0.12)"), F.art .. "Shapes", {2.5/128, 61.5/128, 2.5/64, 61.5/64}},
        {L("整图遮罩（游戏自带圆形）", "Whole-file mask (stock circle)"), "Interface\\CharacterFrame\\TempPortraitAlphaMask"},
    }
    p.masks = {}
    for r, row in ipairs(rows) do
        local y = 64+(r-1)*42
        K.text(p, 12, y, 190, 36, row[1], 12, "text", "LEFT", true)
        local x = 206
        for i, size in ipairs(sizes) do
            if r == 1 then
                K.icon(p, x, y+(36-size)/2, size):Tile("RaidFaces", i, 8, 4)
            else
                p.masks[#p.masks+1] = masked(p, x, y+(36-size)/2, size, i, row[2], row[3])
            end
            x = x+size+14
        end
    end
    p.maskNote = K.text(p, 12, 190, 380, 32, "", 12, "faint", "LEFT", true)

    K.line(p, 12, 228, 380)
    K.text(p, 12, 234, 380, 18, L("一个界面单位的边线", "Borders one UI unit thick"), 12, "secondary")
    -- Top row: plain one-unit lines at fractional offsets. Bottom row: the same boxes sized to whole pixels.
    for i = 0, 5 do
        local x = 12+i*62+i*.2
        local box = K.frame("Frame", p, x, 258+i*.2, 50, 30)
        for _, e in ipairs({{0, 0, 50, 1}, {0, 29, 50, 1}, {0, 1, 1, 28}, {49, 1, 1, 28}}) do
            K.block(box, e[1], e[2], e[3], e[4], "line", "BORDER")
        end
        K.panel(p, x, 296+i*.2, 50, 30, nil, "line")
    end
    p.lineNote = K.text(p, 12, 332, 380, 46, "", 12, "faint", "LEFT", true)

    K.line(p, 12, 384, 380)
    K.text(p, 12, 390, 380, 18, L("自己的承伤明细里有没有首领技能编号", "Boss spell IDs in your own damage-taken details"), 12, "secondary")
    p.taken = K.elide(K.text(p, 12, 410, 380, 48, "", 12, "muted", "LEFT", true))

    K.line(p, 404, 35, K.stage-35, true)
    K.text(p, 416, 42, 392, 18, L("这个客户端有哪些接口", "Calls this client offers"), 12, "secondary")
    p.rows = {}
    for i = 1, 19 do
        local y = 62+(i-1)*20
        p.rows[i] = {
            name = K.text(p, 416, y, 316, 20, "", 12),
            state = K.text(p, 736, y, 72, 20, "", 12, "muted", "RIGHT"),
        }
    end
    return p
end
function page.render(p)
    for i, row in ipairs(probes()) do
        local line = p.rows[i]
        line.name:SetText(row[1])
        K.say(line.state, row[2] and (row[3] or L("有", "present")) or L("没有", "missing"), row[2] and "green" or "gold")
    end
    local failed = 0
    for _, ok in ipairs(p.masks) do
        if not ok then failed = failed+1 end
    end
    p.maskNote:SetText(failed > 0 and L("有 " .. failed .. " 个遮罩没能创建。", failed .. " masks could not be created.")
        or L("三行都应是同样的头像。遮罩那两行如果只剩一角或缺一块，就是 0.12 的图片问题。",
            "All three rows should show the same faces. A clipped or missing icon in the mask rows is the 0.12 artwork fault."))
    p.lineNote:SetText(L("上排是普通的一单位线，下排按整像素取整（当前 ", "Top: plain one-unit lines. Bottom: sized to whole pixels (now ")
        .. string.format("%.3f", K.px()) .. L("）。下排四条边应一样粗，上排可能有粗有细。", "). Bottom edges should all match; the top ones may not."))
    -- The interrupt page only says a key cast got through when the boss's
    -- spell ID shows up here. Read after a boss fight to see whether it does.
    local s, found = F.current, nil
    if s and s.stats and not F.locked() then
        for _, row in ipairs(s.stats.DamageTaken.rows) do
            if row.mine then
                found = {}
                for i, e in ipairs(F.details(s, "DamageTaken", row)) do
                    if i > 6 then break end
                    found[i] = (e.name or "?") .. " #" .. (e.spell or 0)
                end
            end
        end
    end
    p.taken:SetText(found and (#found > 0 and table.concat(found, "   ") or L("这一场没有读到明细。", "No details for this fight."))
        or L("打完一场首领战并脱战后再看。", "Look again after a boss fight, out of combat."))
    K.status(L("仅供验证，不影响任何设置或日志。", "For checking only. Changes no setting and writes no log."), "/fl lab")
end
