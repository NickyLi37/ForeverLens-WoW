-- The window: title bar and top-level pages. Pages and popovers register
-- themselves and are built the first time they are shown.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
-- Keep one coordinate system for the workspace on every page. The rail
-- and toolbar are outside it, including when a saved scale is restored.
local width, height, rail = 1000, 568, 148
K.width, K.height, K.stage = 820, height, 489
K.inset, K.top = rail+16, 62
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
-- Only the report page reads the meter.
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
function K.resumable()
    return F.suppressed and F.logging() == false and not F.locked() and F.autoFor(select(2,F.zone()))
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
    K.block(panel, 0, 0, rail, height, "panel", "BORDER")
    K.line(panel, rail, 0, height, true, "line", "ARTWORK")
    K.line(panel, rail, 46, width-rail, false, "line", "ARTWORK")
    K.edge(panel, width, height, "line", "ARTWORK")
    ui.brand = K.block(panel, 12, 20, 34, 20, nil, "ARTWORK")
    ui.title = K.elide(K.text(panel, 53, 10, rail-59, 20, F.title, F.title == "ForeverLens" and 13 or 17))
    K.text(panel, 53, 31, rail-59, 15, F.title == "ForeverLens" and "WoW Forever" or "ForeverLens", 11, "gold")
    ui.nav = {}
    local function entry(name, y, icon, title, action, tip)
        local b = K.button(panel, 9, y, rail-18, 34, title, action, tip or title, "plain")
        b.title, b.icon = title, icon
        b.line = K.round(b, 0, 0, rail-18, 34, "accent")
        K.put(b.caption, b, 34, 0, rail-56, 34)
        K.elide(b.caption)
        b.caption:SetJustifyH("LEFT")
        b.glyph = K.glyph(b, icon, 10, 10, 14)
        ui.nav[name] = b
    end
    entry("picker", 65, "list", T("战斗列表","Fight list"), function() F.open("picker") end)
    entry("report", 102, 26, T("战斗总览","Battle overview"), function() F.show("report") end, T("战报","Report"))
    ui.booksLine = K.line(panel, 12, 148, rail-24, false, "hair", "ARTWORK")
    entry("guide", 161, "library", T("首领攻略","Boss guides"), function() F.browse("guide") end, T("攻略","Guides"))
    entry("loot", 198, "crate", T("掉落图鉴","Loot journal"), function() F.browse("loot") end, T("掉落","Loot"))
    ui.buildsLine = K.line(panel, 12, 244, rail-24, false, "hair", "ARTWORK")
    entry("best", 257, 27, T("BiS 配装","BiS gear"), function() F.bestMode("best") end, T("毕业推荐","Best in slot"))
    entry("talents", 294, "talents", T("推荐天赋","Talent builds"), function() F.bestMode("talents") end)
    K.line(panel, 12, 381, rail-24, false, "hair", "ARTWORK")
    ui.recent = K.button(panel, 9, 398, rail-18, 48, "", function() F.show("report") end, nil, "soft")
    ui.portrait = K.icon(ui.recent, 8, 9, 30)
    K.put(ui.recent.caption, ui.recent, 45, 4, rail-69, 19)
    K.elide(ui.recent.caption)
    ui.recent.caption:SetJustifyH("LEFT")
    ui.recentTime = K.elide(K.text(ui.recent, 45, 24, rail-69, 17, "", 11, "muted"))
    entry("desktop", 470, "file", F.copy.tool, function() F.toggleMenu("desktop") end)
    entry("settings", 507, "settings", T("设置","Settings"), function() F.toggleMenu("settings") end)
    K.text(panel, 19, height-25, rail-31, 18, "v" .. F.version, 11, "muted")
    ui.pageIcon = K.glyph(panel, 26, K.inset, 15, 17, "gold")
    ui.pageTitle = K.elide(K.text(panel, K.inset+26, 0, 276, 46, "", 16))
    ui.close = K.iconButton(panel, width-36, 9, 28, "close", function() panel:Hide() end)
    ui.config = K.iconButton(panel, width-68, 9, 28, "settings", function() F.toggleMenu("settings") end, T("设置","Settings"))
    ui.theme = K.iconButton(panel, width-100, 9, 28, "sun", function()
        F.db.light = not F.db.light
        F.draw()
    end)
    ui.logButton = K.button(panel, 0, 10, 100, 26, "", function() F.toggleMenu("settings") end, nil, "soft")
    ui.logDot = K.round(ui.logButton, 10, 10, 6, 6, "green", "ARTWORK", 1, "dot")
    ui.log = ui.logButton.caption
    ui.log:SetJustifyH("LEFT")
    ui.lock = K.text(panel, 0, 0, 190, 46, "", 12, "gold", "RIGHT")
    ui.stage = K.frame("Frame", panel, K.inset, K.top, K.width, K.stage)
    F.position()
end

local logWidth
local function modules(line, y, first, second)
    local a, b = ui.nav[first], ui.nav[second]
    local showA, showB = F.moduleEnabled(first), F.moduleEnabled(second)
    a:SetShown(showA)
    b:SetShown(showB)
    line:SetShown(showA or showB)
    if not showA and not showB then return y end
    K.put(line,ui.root,12,y)
    y=y+13
    if showA then K.put(a,ui.root,9,y); y=y+37 end
    if showB then K.put(b,ui.root,9,y); y=y+37 end
    return y+9
end
local function render()
    if not ui.root or not ui.root:IsShown() then return end
    K.retheme()
    local locked = F.locked()
    -- Loot and guides are real even while the sample report is open.
    local y = modules(ui.booksLine,148,"guide","loot")
    modules(ui.buildsLine,y,"best","talents")
    local current = ui.view == "best" and F.bestMode() or ui.view
    if not F.moduleEnabled(current) or not F.pages[ui.view] then
        ui.view, current = "report", "report"
        F.loadReport()
    end
    if current == "mana" then current = "report" end
    local demo = F.demo and current == "report"
    K.say(ui.lock, demo and T("示例数据","Sample data") or (locked and T("战斗中","In combat") or ""),
        locked and not demo and "red" or "gold")
    local advanced = F.logging() and F.advanced()
    local tone = advanced and "green" or ((F.logging() or F.suppressed or F.logging() == nil) and "gold" or "faint")
    local label = F.logLabel()
    K.say(ui.log, label, tone == "faint" and "muted" or tone)
    K.fill(ui.logDot, tone)
    K.fill(ui.logButton.bg, tone == "faint" and "surface" or tone, tone == "faint" and 1 or .1)
    local w = K.measure(label, 12)+36
    if w ~= logWidth then
        logWidth = w
        ui.artRoom = width-122-w-K.inset
        K.resize(ui.logButton, w, 26)
        K.put(ui.logButton, ui.root, width-108-w, 10)
        K.put(ui.log, ui.logButton, 23, 0, w-31, 26)
        K.put(ui.lock, ui.root, K.inset+310, 0, width-434-w-K.inset, 46)
    end
    local page = F.pages[ui.view]
    K.brand(ui.brand)
    K.reglyph(ui.theme.glyph, F.db.light and "moon" or "sun")
    ui.theme.tip = F.db.light and T("深色","Dark") or T("浅色","Light")
    local section = ui.nav[current]
    K.reglyph(ui.pageIcon, section and section.icon or "settings")
    ui.pageTitle:SetText(ui.view == "mana" and T("战斗总览  /  回蓝","Battle overview  /  Mana") or (section and section.title or F.title))
    for name, b in pairs(ui.nav) do
        local on = name == current or ui.menu == name
        b.line:SetShown(on)
        K.ink(b.caption, on and "onAccent" or "secondary")
        K.tint(b.glyph, on and "onAccent" or "secondary")
    end
    local last = F.current
    ui.recent:SetShown(last ~= nil)
    if last then
        ui.portrait:Boss(F.bossFor(last), last)
        ui.recent.tip = last.name or F.title
        ui.recent.caption:SetText(ui.recent.tip)
        ui.recentTime:SetText(F.demo and T("示例数据","Sample data") or F.time(last.duration))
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
    if tab == "lab" or tab == "mana" then ui.view = tab
    elseif tab == "best" then
        if not F.loadModule("best") then return end
        ui.view = "best"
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
