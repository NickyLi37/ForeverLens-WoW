-- The creatures between the bosses that kill people: what each does and how to answer it.
-- Bundled text; opening it never reads the meter.
local F = ForeverLensCore
if not F or not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local pane = {}
F.trashPane = pane
local top, bottom, most = 58, 440, 6
function pane.create(parent)
    local p = K.frame("Frame", parent, 0, 0, 623, 444)
    ui.trash = p
    p.title = K.elide(K.text(p, 12, 14, 599, 22, "", 16))
    p.code = K.text(p, 12, 37, 599, 16, "", 12, "muted")
    p.thumb = K.thumb(p, 616, top, bottom-top)
    K.wheel(p, function(delta)
        local target = K.clamp((p.offset or 0)+delta, p.shown or most, p.total or 0)
        if target == p.offset then return end
        p.offset = target
        F.draw()
    end)
    p.rows = {}
    for i = 1, most do
        local b = K.frame("Frame", p, 12, 0, 599, 50)
        b.back = K.round(b, 0, 0, 599, 50, "surface")
        b.icon = K.icon(b, 8, 8, 30)
        b.name = K.elide(K.text(b, 48, 4, 541, 18, "", 13))
        b.what = K.text(b, 48, 22, 541, 18, "", 12, "muted", "LEFT", true)
        b.how = K.text(b, 48, 40, 541, 18, "", 12, "text", "LEFT", true)
        p.rows[i] = b
    end
    return p
end
function pane.render(p, item)
    local list = item.trash
    if p.item ~= item then p.item, p.offset = item, 0 end
    p.title:SetText(item.title)
    p.code:SetText(T("更新于 ","Updated ") .. list.checked)
    -- Every text takes the lines it needs. Six creatures of one line each fit, the rest scrolls.
    local y, shown = top, 0
    for i, b in ipairs(p.rows) do
        local m = list[p.offset+i]
        local on = m ~= nil and (shown == i-1)
        if on then
            local _, icon = F.spell(m.spell)
            b.icon:File(icon)
            b.name:SetText(m.name)
            local what = K.fit(b.what, m.what, 541, 12)
            local how = K.fit(b.how, m.how, 541, 12)
            local h = 22+what+how+6
            on = y+h <= bottom
            if on then
                K.put(b.what, b, 48, 22, 541, what)
                K.put(b.how, b, 48, 22+what, 541, how)
                K.put(b, p, 12, y, 599, h)
                K.put(b.back, b, 0, 0, 599, h)
                y, shown = y+h+3, i
            end
        end
        b:SetShown(on)
    end
    p.shown, p.total = shown, #list
    K.slide(p.thumb, p.offset, shown, #list)
end
