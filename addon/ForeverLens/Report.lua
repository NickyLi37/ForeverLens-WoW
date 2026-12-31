-- The report page shows one fight, under the head that picks the fight and the view (Header.lua).
-- Every number is a finished post-combat snapshot.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local page, sections = {}, {}
F.pages.report, F.sections = page, sections
local labels = {EnemyDamageTaken=T("敌人明细","Enemies"), Overview = T("概览","Overview"), Actions = T("打断与驱散","Interrupts & dispels")}
local tabIndex = {}
for i, key in ipairs(F.tabs) do tabIndex[key] = i end
function K.tabLabel(key) return labels[key] or F.metric[key].label end
-- Won or lost. A fight without a known result says nothing. A few bosses never report their end, and
-- the kill follows from a group that left the fight alive.
function F.outcome(s)
    if s.result == "wipe" then return T("未击杀","Wipe"), "red" end
    if s.result == "kill" then return s.inferred and T("击杀（推定）","Kill (inferred)") or T("击杀","Kill"), "green" end
    return "", "muted"
end

-- A partial metric has no trustworthy team total, so it has no shares either.
function K.total(s, key)
    local data = s and s.stats and s.stats[key]
    if not data or not data.known or data.partial then return end
    return data.total
end
-- Confirmed deaths. A record that waits for confirmation is not one of them, and
-- none at all is only certain when the list is complete.
function K.fallen(data)
    return data.known and (data.total > 0 or not data.partial) and tostring(data.total) or "—"
end
function K.rate(key, data)
    if data and data.byAmount then return nil end
    return F.metric[key] and F.metric[key].rate
end
function K.value(row, rate)
    if rate then return row.rate end
    return row.amount
end
-- In a column of three-digit rates a decimal behind the smallest ones only makes noise.
function K.pace(rate) return fmt(rate and rate >= 10 and math.floor(rate+.5) or rate) end
function K.rows(s, key)
    local data = s and s.stats and key and s.stats[key]
    return data and data.rows or {}
end
function K.metricKey()
    local tab = F.tab
    if tab == "Deaths" then return tab end
    return F.metric[tab] and (ui.variant[tab] or tab) or nil
end
function K.remember(row)
    ui.focus = nil
    if row and (row.person or row.rid) then ui.focus = {person=row.person, rid=row.rid, at=row.time} end
end
function K.restore(rows)
    local focus, match = ui.focus, nil
    if not focus then
        if ui.selected > #rows then F.resetPages() end
        return
    end
    for i, r in ipairs(rows) do
        if r.person == focus.person and r.rid == focus.rid and (focus.rid or r.time == focus.at) then
            if match then F.resetPages(); return end
            match = i
        end
    end
    if not match then F.resetPages(); return end
    -- A late update can move the chosen row. Keep it in view.
    if ui.selected ~= match then ui.revealing = true end
    ui.selected = match
end
-- Scroll just far enough to show a row that was chosen somewhere else.
function K.reveal(visible, total)
    if ui.revealing then
        ui.revealing = nil
        if ui.selected <= ui.offset then ui.offset = ui.selected-1
        elseif ui.selected > ui.offset+visible then ui.offset = ui.selected-visible end
    end
    ui.offset = K.clamp(ui.offset, visible, total)
end
-- The same for a list of members. The player's own line never lies below the window: it takes the
-- last place there until the list has come down to it. Returns its number as long as it does. A row
-- that was asked for keeps its place.
function K.ownLine(visible, rows)
    local asked = ui.revealing
    K.reveal(visible, #rows)
    local function below()
        for n = ui.offset+1, #rows do
            if rows[n].mine then return n > ui.offset+visible and n or nil end
        end
    end
    local own = below()
    if own and asked and ui.selected == ui.offset+visible then
        ui.offset = ui.offset+1
        own = below()
    end
    return own
end
function K.jump(tab, row, variant)
    F.closeMenu()
    F.tab = tab
    ui.variant[tab] = variant
    F.resetPages()
    K.remember(row)
    if row and not ui.focus then
        -- A member without a name can only be found by the row itself.
        for i, r in ipairs(K.rows(F.current, K.metricKey())) do
            if r == row then ui.selected = i end
        end
    end
    ui.revealing = true
    F.draw()
end
-- The page that lists a metric, on the given row if there is one.
function K.visit(key, row)
    local tab = F.folded[key]
    K.jump(tab or key, row, tab and tab ~= "Actions" and key or nil)
end
-- What this fight's numbers lack, one metric per line. Nothing when they are
-- whole. A hunter who may have feigned death is marked on the row instead.
function K.gaps(s)
    local list = {}
    for _, meta in ipairs(F.metrics) do
        local data = s.stats[meta.key]
        if not data.known then
            if not data.silent then list[#list+1] = meta.label .. "  ·  " .. T("无数据","No data") end
        elseif data.partial and (data.gap or not data.pending) then
            list[#list+1] = meta.label .. "  ·  " .. (data.reported and (fmt(data.total) .. " / " .. fmt(data.reported))
                or T("部分数据","Partial"))
        end
    end
    return #list > 0 and table.concat(list, "\n") or nil
end
-- One word for an empty list: nothing happened, or the game did not say.
-- Beside a figure the 0 has said the first already.
function K.nothing(data, counted)
    if not data.known or data.partial then return T("无数据","No data") end
    return counted and "" or T("无记录","None")
end
function K.primary(b)
    K.fill(b.bg, "accent")
    if b.rim then K.fill(b.rim, "accent") end
    K.ink(b.caption, "onAccent")
    return b
end
-- Other words on a button, which stays as wide as they need. Says whether anything changed.
function K.rename(b, label)
    if b.label == label then return end
    b.label = label
    local w = K.measure(label, 12)+28
    b.caption:SetText(label)
    K.resize(b, w, b:GetHeight())
    K.put(b.caption, b, 4, 0, w-8, b:GetHeight())
    return true
end

page.desk = true
function page.create(parent) return K.frame("Frame", parent, 0, 0, K.width, K.desk) end
function page.render(p, locked)
    local s, key = F.current, F.tab
    if not tabIndex[key] then key = "Overview"; F.tab = key end
    local which = sections[key] and key or "Ranking"
    for id, section in pairs(sections) do
        if section.frame and id ~= which and id ~= "Start" then section.frame:SetShown(false) end
    end
    local section = sections[which]
    if not section.frame then section.frame = section.create(p) end
    section.frame:SetShown(true)
    section.render(section.frame, s, locked)
end
