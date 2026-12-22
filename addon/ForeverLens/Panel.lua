-- The window: title bar, top-level pages and a status line. Pages and
-- popovers register themselves and are built the first time they are shown.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local width, height = 820, 520
K.width, K.height, K.stage = width, height, height-53
F.pages, F.menus = {}, {}
ui.variant, ui.view = {}, "report"

-- Late meter updates can reorder a table, so a list position is never an
-- identity. A bookmark carries the member or death record instead.
function F.resetPages(bookmark)
    ui.offset, ui.selected, ui.offsetR = 0, 1, bookmark and bookmark.detail or 0
    ui.focus = bookmark and bookmark.focus or nil
    ui.overviewOffset, ui.actionOffset, ui.unfolded = 0, {}, {}
end
F.resetPages()

local function fitScale()
    return math.max(.01, math.min(1.35, (UIParent:GetWidth()-22)/width, (UIParent:GetHeight()-22)/height))
end
K.fitScale = fitScale
function F.position(reset)
    local panel, db = ui.root, F.db
    if reset then db.x, db.y, db.scale, db.glanceX, db.glanceY = nil, nil, 1, nil, nil end
    if F.placeGlance then F.placeGlance() end
    if not panel then return end
    local scale = math.min(db.scale or 1, fitScale())
    panel:SetScale(scale)
    panel:ClearAllPoints()
    -- Keep an old large-screen anchor in the saved settings. Clamp only
    -- the displayed position so it can be restored on the larger screen.
    local function offset(value, screen, size)
        local limit = math.max(0, (screen/scale-size)/2-2)
        return math.max(-limit, math.min(limit, value or 0))
    end
    panel:SetPoint("CENTER", UIParent, "CENTER", offset(db.x, UIParent:GetWidth(), width),
        offset(db.y, UIParent:GetHeight(), height))
    K.rescale()
end

local function closeMenu()
    local menu = ui.menu and F.menus[ui.menu]
    ui.menu = nil
    if menu and menu.frame then menu.frame.catcher:Hide() end
end
F.closeMenu = closeMenu
local function openMenu(name)
    if ui.menu == name then return end
    closeMenu()
    -- The popover covers what the pointer was resting on.
    K.dropTip()
    local menu = F.menus[name]
    if not menu.frame then menu.frame = menu.create(ui.root) end
    ui.menu = name
    menu.frame.catcher:Show()
    if menu.opened then menu.opened(menu.frame) end
end
function F.toggleMenu(name)
    if ui.menu == name then closeMenu() else openMenu(name) end
    F.draw()
end
-- The report page reads all eight metrics; the journal pages read none.
function F.show(view)
    closeMenu()
    if view == "report" and ui.view ~= "report" then F.loadReport() end
    ui.view = view
    F.draw()
end
-- A fresh segment is read at once only while somebody is looking at it.
function F.watching()
    if ui.glance and ui.glance:IsShown() then return true end
    return ui.root and ui.root:IsShown() and ui.view == "report" or false
end
function K.font(label, size)
    local face = GameFontNormal:GetFont()
    if face then label:SetFont(face, size, "") end
end
function K.resumable()
    return F.suppressed and F.db.auto and F.logging() == false and not F.locked() and F.zone()
end
-- Left: what the numbers are. Right: what this page cannot tell you.
function K.status(left, right)
    left, right = left or "", right or ""
    local need = K.measure(left, 12)+4
    local span = right ~= "" and K.measure(right, 12)+4 or 0
    -- The line on the left says what the numbers are. It keeps its room.
    if need+span > width-48 then right, span = "", 0 end
    K.put(ui.hint, ui.root, width-12-span, height-22, span, 22)
    ui.hint:SetText(right)
    K.put(ui.status, ui.root, 12, height-22, width-36-span, 22)
    ui.status:SetText(left)
end

local function create()
    if ui.root then return end
    local panel = CreateFrame("Frame", "ForeverLensPanel", UIParent)
    ui.root = panel
    panel:Hide()
    panel:SetSize(width, height)
    panel:SetFrameStrata("DIALOG")
    panel:SetClampedToScreen(true)
    panel:SetMovable(true)
    panel:EnableMouse(true)
    panel:RegisterForDrag("LeftButton")
    panel:SetScript("OnDragStart", function(self) self:StartMoving() end)
    panel:SetScript("OnDragStop", function(self)
        self:StopMovingOrSizing()
        local x, y = self:GetCenter()
        local cx, cy = UIParent:GetCenter()
        if x and cx then F.db.x, F.db.y = x-cx/self:GetScale(), y-cy/self:GetScale() end
    end)
    panel:SetScript("OnHide", function()
        K.dropTip()
        closeMenu()
        for _, page in pairs(F.pages) do
            if page.frame and page.hide then page.hide(page.frame) end
        end
    end)
    table.insert(UISpecialFrames, "ForeverLensPanel")
    K.block(panel, 0, 0, width, height, "ground")
    K.block(panel, 0, 0, width, 30, "panel", "BORDER")
    K.block(panel, 0, height-23, width, 23, "panel", "BORDER")
    K.line(panel, 0, 30, width, false, "hair", "ARTWORK")
    K.line(panel, 0, height-23, width, false, "hair", "ARTWORK")
    K.edge(panel, width, height, "line", "ARTWORK")
    local mark = K.block(panel, 10, 7, 16, 16, nil, "ARTWORK")
    mark:SetTexture(F.icon)
    local span = K.measure(F.title, 13)
    ui.title = K.text(panel, 32, 1, span+4, 29, F.title, 13)
    ui.nav = {}
    local x = 32+span+16
    for _, item in ipairs({
        {"report", T("战报","Report")}, {"loot", T("掉落","Loot")}, {"guide", T("攻略","Guides")},
    }) do
        local w = K.measure(item[2], 13)+20
        local b = K.button(panel, x, 1, w, 29, item[2], function()
            if item[1] == "report" then F.show("report") else F.browse(item[1]) end
        end, nil, "plain")
        K.font(b.caption, 13)
        b.line = K.block(b, 6, 27, w-12, 2, "accent", "ARTWORK")
        ui.nav[item[1]] = b
        x = x+w
    end
    ui.navEnd = x
    ui.close = K.iconButton(panel, width-30, 4, 22, "close", function() panel:Hide() end, T("关闭 · Esc","Close · Esc"))
    ui.close.tipSide = "ANCHOR_LEFT"
    ui.config = K.iconButton(panel, width-56, 4, 22, "settings", function() F.toggleMenu("settings") end, T("设置","Settings"))
    ui.config.tipSide = "ANCHOR_LEFT"
    ui.logButton = K.button(panel, 0, 4, 100, 22, "", function() F.toggleMenu("settings") end, nil, "plain")
    ui.logButton.tipSide = "ANCHOR_LEFT"
    ui.logDot = K.block(ui.logButton, 8, 8, 6, 6, "green", "ARTWORK")
    ui.log = ui.logButton.caption
    ui.log:SetJustifyH("LEFT")
    ui.lock = K.text(panel, 0, 1, 190, 29, "", 12, "gold", "RIGHT")
    ui.stage = K.frame("Frame", panel, 0, 30, width, K.stage)
    ui.status = K.text(panel, 12, height-22, 440, 22, "", 12, "faint")
    ui.hint = K.text(panel, width-352, height-22, 340, 22, "", 12, "faint", "RIGHT")
    F.position()
end

local logWidth
local function render()
    if not ui.root or not ui.root:IsShown() then return end
    K.retheme()
    local locked = F.locked()
    K.say(ui.lock, F.demo and T("演示数据","Demo data") or (locked and T("战斗中 · 暂停更新","In combat · Updates paused") or ""),
        locked and not F.demo and "red" or "gold")
    local advanced = F.logging() and F.advanced()
    local tone = advanced and "green" or ((F.logging() or F.suppressed or F.logging() == nil) and "gold" or "faint")
    local label = F.logLabel()
    K.say(ui.log, label, tone == "faint" and "muted" or tone)
    K.fill(ui.logDot, tone)
    local w = K.measure(label, 12)+28
    if w ~= logWidth then
        logWidth = w
        K.resize(ui.logButton, w, 22)
        K.put(ui.logButton, ui.root, width-64-w, 4)
        K.put(ui.log, ui.logButton, 20, 0, w-24, 22)
        K.put(ui.lock, ui.root, ui.navEnd+8, 1, width-80-w-ui.navEnd, 29)
    end
    ui.logButton.tip = T("打开日志设置","Open log settings") .. (F.logging() and not advanced and
        T("\n要回看站位，请在系统设置中开启高级战斗日志。","\nEnable Advanced Combat Logging in System settings for position replays.")
        or (K.resumable() and T("\n可恢复本次副本的记录。","\nResume logging in this instance.") or ""))
    local page = F.pages[ui.view]
    for name, b in pairs(ui.nav) do
        local on = ui.view == name
        b.line:SetShown(on)
        K.ink(b.caption, on and "text" or "muted")
    end
    K.tint(ui.config.glyph, ui.menu == "settings" and "accent" or "secondary")
    for _, other in pairs(F.pages) do
        if other.frame and other ~= page and other.frame:IsShown() then
            other.frame:SetShown(false)
            if other.hide then other.hide(other.frame) end
        end
    end
    if not page.frame then page.frame = page.create(ui.stage) end
    page.frame:SetShown(true)
    page.render(page.frame, locked)
    local menu = ui.menu and F.menus[ui.menu]
    if menu then menu.render(menu.frame, locked) end
end
function F.draw()
    render()
    if F.drawGlance then F.drawGlance() end
    K.syncTip()
end

-- Old names still work: Review became the overview, and the pages that
-- were folded into another one open there on the matching view.
local folded = {
    Review="Overview", Interrupts="Actions", Dispels="Actions",
    Absorbs="HealingDone", AvoidableDamageTaken="DamageTaken",
}
local menus = {settings="settings", home="picker", raids="picker", picker="picker", desktop="desktop", logs="desktop"}
F.build = create
function F.open(tab)
    create()
    local menu = menus[tab]
    local shown = ui.root:IsShown()
    closeMenu()
    if tab == "lab" then ui.view = "lab"
    elseif menu == "picker" or not menu or not shown then
        -- Settings and the log guide open over whatever page is showing.
        if ui.view ~= "report" or not shown then F.loadReport() end
        ui.view = "report"
    end
    local target = folded[tab] or tab
    if target == "Overview" or target == "Actions" or target == "Deaths" or F.metric[target] then
        ui.variant[target] = folded[tab] and F.metric[tab] and tab or nil
        F.tab = target
        F.resetPages()
    end
    ui.root:Show()
    if F.hideGlance then F.hideGlance() end
    if menu then openMenu(menu) end
    F.draw()
end
function F.toggle()
    if ui.root and ui.root:IsShown() then ui.root:Hide() else F.open() end
end
