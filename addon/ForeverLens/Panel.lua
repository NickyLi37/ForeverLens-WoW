-- The window: the rail at the left and the page beside it. Pages and popovers register
-- themselves and are built the first time they are shown.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
-- Keep one coordinate system for the workspace on every page. The rail and the
-- header are outside it, including when a saved scale is restored. A page with a title
-- of its own begins at K.top. Under the tabs of a fight there is room from K.deskTop on.
local width, height, rail = 904, 568, 52
K.width, K.height, K.stage = 820, height, 489
K.inset, K.top, K.rail = rail+16, 68, rail
K.deskTop, K.desk = 114, 442
F.pages, F.menus = {}, {}
ui.variant, ui.view = {}, "home"

-- Late meter updates can reorder a table, so a list position is never an
-- identity. A bookmark carries the member or death record instead.
function F.resetPages(bookmark)
    ui.offset, ui.selected, ui.offsetR = 0, 1, bookmark and bookmark.detail or 0
    ui.focus = bookmark and bookmark.focus or nil
    ui.overviewOffset, ui.actionOffset = 0, {}
    ui.enemyTaken, ui.enemySplit, ui.enemySkills = nil, false, false
    ui.enemyReturn = nil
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

-- Escape hides every frame the client finds under a name in this list. While a popover is open
-- its own name stands there, so the first press closes the popover and the next one the window.
local function listen(name)
    for i, value in ipairs(UISpecialFrames) do
        if value == "ForeverLensPanel" or value == "ForeverLensPopover" then UISpecialFrames[i] = name; return end
    end
    table.insert(UISpecialFrames, name)
end
local function closeMenu()
    local menu = ui.menu and F.menus[ui.menu]
    ui.menu = nil
    if not menu then return end
    listen("ForeverLensPanel")
    ui.escape:Hide()
    if menu.frame then menu.frame.catcher:Hide() end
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
    listen("ForeverLensPopover")
    ui.escape:Show()
    menu.frame.catcher:Show()
    if menu.opened then menu.opened(menu.frame) end
end
function F.toggleMenu(name)
    if ui.menu == name then closeMenu() else openMenu(name) end
    F.draw()
end
-- Only the pages of a fight need its numbers.
function F.show(view)
    closeMenu()
    if view == "home" and F.demo then F.leaveDemo("home") end
    if (view == "report" or view == "mana") and ui.view ~= view then F.loadReport() end
    ui.view = view
    F.draw()
end
-- A fresh segment is read at once only while somebody is looking at it.
local meter = {report=true, mana=true, evening=true}
function F.watching()
    if ui.glance and ui.glance:IsShown() then return true end
    return ui.root and ui.root:IsShown() and meter[ui.view] or false
end
function K.resumable()
    return F.suppressed and F.logging() == false and not F.locked() and F.autoFor(select(2,F.zone()))
end
-- Green is for a log with positions, gold for one that lacks them or waits for the player.
function K.logTone()
    local logging = F.logging()
    if logging and F.advanced() then return "green" end
    return (logging or logging == nil or F.suppressed) and "gold" or "muted"
end

-- What the pages forget once the window is closed. "folded" is a window that made room for a boss: its
-- pages keep what was chosen on them, so that they can come back as they were.
local function leave(folded)
    for _, page in pairs(F.pages) do
        if page.frame and page.hide then page.hide(page.frame, folded) end
    end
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
        ui.closed = (ui.closed or 0)+1
        leave(ui.folded)
    end)
    listen("ForeverLensPanel")
    ui.escape = K.frame("Frame", panel, 0, 0, 1, 1, "ForeverLensPopover")
    ui.escape:Hide()
    ui.escape:SetScript("OnHide", function()
        if not ui.menu then return end
        closeMenu()
        F.draw()
    end)
    K.block(panel, 0, 0, width, height, "ground")
    K.block(panel, 0, 0, rail, height, "rail", "BORDER")
    K.line(panel, rail-1, 0, height, true, "hair", "ARTWORK")
    K.edge(panel, width, height, "line", "ARTWORK")
    ui.mark = K.button(panel, 4, 6, 44, 42, "", function() F.show("home") end,
        T("首页","Home") .. "\n" .. F.title .. "  " .. F.version, "plain")
    ui.mark.tipSide = "ANCHOR_BOTTOMRIGHT"
    ui.brand = K.block(ui.mark, 7, 12, 30, 18, nil, "OVERLAY")
    ui.nav = {}
    -- An icon over one short word. The tooltip has the full name and opens below, clear of
    -- the title of the page.
    local function entry(name, y, icon, label, title, action, tip)
        local b = K.button(panel, 4, y, 44, 44, label, action, tip or title, "plain")
        b.title, b.icon, b.tipSide = title, icon, y < 400 and "ANCHOR_BOTTOMRIGHT" or nil
        b.here = K.round(b, 0, 0, 44, 44, "pick")
        b.rim, b.bed = K.round(b, 0, 0, 44, 44, "line"), K.round(b, 1, 1, 42, 42, "surface", "BORDER")
        b.line = K.block(b, -4, 9, 2, 26, "accent", "ARTWORK")
        b.glyph = K.glyph(b, icon, 13, 5, 18)
        K.put(b.caption, b, -3, 24, 50, 17)
        K.font(b.caption, K.dense and 12 or 11)
        K.elide(b.caption)
        ui.nav[name] = b
    end
    entry("home", 52, "home", T("首页","Home"), T("首页","Home"), function() F.show("home") end)
    entry("evening", 98, "list", T("列表","Fights"), T("首领战记录","Boss fights"), function() F.showFights() end)
    entry("report", 144, "book", T("战报","Report"), T("战报","Report"), function() F.show("report") end)
    ui.booksLine = K.line(panel, 14, 194, 24, false, "line", "ARTWORK")
    entry("guide", 201, "library", T("攻略","Guides"), T("首领攻略","Boss guides"), function() F.browse("guide") end)
    entry("loot", 247, "crate", T("掉落","Loot"), T("掉落图鉴","Loot journal"), function() F.browse("loot") end)
    ui.buildsLine = K.line(panel, 14, 297, 24, false, "line", "ARTWORK")
    entry("best", 304, "crown", T("配装","BiS"), T("BiS 配装","BiS gear"), function() F.bestMode("best") end)
    entry("talents", 350, "talents", T("天赋","Talents"), T("推荐天赋","Talent builds"), function() F.bestMode("talents") end)
    -- The fight the report holds, on pages that are not the report. It leads back there.
    ui.recent = K.button(panel, 10, 430, 32, 32, "", function() F.show("report") end, nil, "plain")
    ui.portrait = K.icon(ui.recent, 0, 0, 32)
    ui.recent.ring = K.round(ui.recent, 24, 24, 13, 13, "rail", "OVERLAY", 1, "dot")
    ui.recent.dot = K.round(ui.recent, 26, 26, 9, 9, "red", "OVERLAY", 1, "dot")
    if ui.recent.dot.SetDrawLayer then
        ui.recent.ring:SetDrawLayer("OVERLAY", 2)
        ui.recent.dot:SetDrawLayer("OVERLAY", 3)
    end
    entry("desktop", 470, "file", T("日志","Logs"), F.copy.title(), function() F.toggleMenu("desktop") end)
    entry("settings", 516, "settings", T("设置","Options"), T("设置","Settings"), function() F.open("settings") end)
    ui.pageTitle = K.elide(K.text(panel, K.inset, 0, 420, 56, "", 16))
    ui.pageSub = K.elide(K.text(panel, K.inset, 29, 520, 18, "", 12, "muted"))
    ui.pageRule = K.line(panel, rail, 56, width-rail, false, "hair", "ARTWORK")
    ui.intro = K.link(panel, 0, 9, 22, T("使用介绍","Introduction"), function() F.pages.intro.open(true) end, nil, "muted")
    ui.report = F.head.create(panel)
    -- Over the head of a fight, whose picture reaches below them.
    local top = panel:GetFrameLevel()+3
    ui.close = K.iconButton(panel, width-40, 8, 24, "close", function() panel:Hide() end)
    ui.theme = K.iconButton(panel, width-68, 8, 24, "sun", function()
        F.db.light = not F.db.light
        F.draw()
    end)
    ui.logButton = K.button(panel, 0, 9, 100, 22, "", function() F.open("settings") end, nil, "plain")
    ui.logButton.paint = K.capsule(ui.logButton, 22)
    ui.logDot = K.round(ui.logButton, 9, 8, 6, 6, "green", "ARTWORK", 1, "dot")
    ui.log = ui.logButton.caption
    ui.log:SetJustifyH("LEFT")
    -- The sample report says so and is closed here. During a fight the same place says that.
    ui.state = K.button(panel, 0, 9, 100, 22, "", function() if F.demo then F.leaveDemo() end end, nil, "plain")
    ui.state.paint = K.capsule(ui.state, 22)
    ui.state.cross = K.glyph(ui.state, "close", 0, 6, 10, "gold")
    ui.lock = ui.state.caption
    ui.lock:SetJustifyH("LEFT")
    for _, b in ipairs({ui.close, ui.theme, ui.logButton, ui.state}) do b:SetFrameLevel(top) end
    ui.stage = K.frame("Frame", panel, K.inset, K.top, K.width, K.stage)
    ui.desk = K.frame("Frame", panel, K.inset, K.deskTop, K.width, K.desk)
    F.position()
    F.preload("guide", "loot", "best", "talents")
end

local function modules(line, y, first, second)
    local a, b = ui.nav[first], ui.nav[second]
    local showA, showB = F.moduleEnabled(first), F.moduleEnabled(second)
    a:SetShown(showA)
    b:SetShown(showB)
    line:SetShown(showA or showB)
    if not showA and not showB then return y end
    K.put(line,ui.root,14,y+4)
    y=y+11
    if showA then K.put(a,ui.root,4,y); y=y+46 end
    if showB then K.put(b,ui.root,4,y); y=y+46 end
    return y
end
-- A pill as wide as its text, with its right edge at "right". Returns its left edge.
local function pill(b, right, label, tone, lead, tail)
    local w = K.measure(label, 12)+lead+tail
    if b.wide ~= w or b.right ~= right or b.tone ~= tone then
        b.paint(b.wide ~= w and w or nil, tone)
        b.wide, b.right, b.tone = w, right, tone
        K.resize(b, w, 22)
        K.put(b, ui.root, right-w, 9)
        K.put(b.caption, b, lead, 0, w-lead-tail+4, 22)
    end
    K.say(b.caption, label, tone)
    return right-w
end
local function render()
    if not ui.root or not ui.root:IsShown() then return end
    K.retheme()
    local locked = F.locked()
    -- Loot and guides are real even while the sample report is open.
    modules(ui.buildsLine,modules(ui.booksLine,190,"guide","loot"),"best","talents")
    local current = ui.view == "best" and F.bestMode() or ui.view
    if not F.moduleEnabled(current) or not F.pages[ui.view] then
        ui.view, current = "home", "home"
    end
    -- The mana page is a tab of the fight. A fight without numbers has the start page in its place.
    local fight = current == "report" or current == "mana"
    if current == "mana" or current == "enemyImport" or current == "spirits" then current = "report" end
    if current == "intro" then current = "home" end
    local headed = fight and F.current ~= nil
    local page = F.pages[ui.view]
    if ui.view == "report" and not (F.current and F.current.stats) then page = F.pages.start end
    local demo = F.demo and fight
    local tone = K.logTone()
    local left = pill(ui.logButton, width-72, F.logLabel(), tone, 21, 9)
    K.fill(ui.logDot, tone)
    ui.state:SetShown(demo or locked)
    ui.lock:SetText("")
    if demo or locked then
        left = pill(ui.state, left-6, demo and T("示例数据","Sample data") or T("战斗中","In combat"), demo and "gold" or "red", 9, demo and 22 or 9)
        ui.state.cross:SetShown(demo or false)
        K.put(ui.state.cross, ui.state, ui.state.wide-17, 6)
        ui.state.tip = demo and T("退出示例","Close sample") or nil
    end
    ui.artRoom = left-14-K.inset
    ui.intro:SetShown(ui.view == "home")
    if ui.view == "home" then K.put(ui.intro, ui.root, left-14-ui.intro:GetWidth(), 9) end
    K.brand(ui.brand)
    K.reglyph(ui.theme.glyph, F.db.light and "moon" or "sun")
    ui.theme.tip = F.db.light and T("深色","Dark") or T("浅色","Light")
    local section = ui.nav[current]
    local sub = not headed and page.subtitle and page.subtitle() or nil
    ui.pageTitle:SetShown(not headed)
    ui.pageSub:SetShown(sub ~= nil)
    ui.pageRule:SetShown(not headed)
    ui.pageTitle:SetText(page.title or section and section.title or F.title)
    ui.pageSub:SetText(sub or "")
    -- A page with a control of its own up there says how much is left for these two lines.
    ui.pageSub:SetWidth(page.headWidth or 520)
    K.put(ui.pageTitle, ui.root, K.inset, sub and 7 or 0, page.headWidth or 420, sub and 22 or 56)
    ui.report:SetShown(headed)
    if headed then F.head.render(ui.report, locked) end
    local y = headed and K.deskTop or K.top
    if ui.deskY ~= y then
        ui.deskY = y
        K.put(ui.stage, ui.root, K.inset, y)
        K.put(ui.desk, ui.root, K.inset, y)
    end
    for name, b in pairs(ui.nav) do
        -- One page is the current one. A popover over it has an outline, never the same mark.
        local on = name == current
        local up = ui.menu == name and not on
        b.here:SetShown(on)
        b.line:SetShown(on)
        b.rim:SetShown(up)
        b.bed:SetShown(up)
        K.ink(b.caption, (on or up) and "text" or "muted")
        K.tint(b.glyph, on and "accent" or up and "text" or "muted")
    end
    local last = not fight and F.current or nil
    ui.recent:SetShown(last ~= nil)
    if last then
        ui.portrait:Boss(F.bossFor(last), last)
        ui.recent.tip = F.fightName(last) .. "  ·  " .. (F.demo and T("示例数据","Sample data") or F.time(last.duration))
        K.fill(ui.recent.dot, last.result == "kill" and "green" or last.result == "wipe" and "red" or "muted")
    end
    for _, other in pairs(F.pages) do
        if other.frame and other ~= page and other.frame:IsShown() then
            other.frame:SetShown(false)
            if other.hide then other.hide(other.frame) end
        end
    end
    if not page.frame then page.frame = page.create(page.desk and ui.desk or ui.stage) end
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
F.folded = {
    Review="Overview", Interrupts="Actions", Dispels="Actions",
    Absorbs="HealingDone", AvoidableDamageTaken="DamageTaken",
}
local menus = {desktop="desktop", logs="desktop"}
local views = {settings="settings", evening="evening", picker="evening", home="home", raids="evening", enemyImport="enemyImport", spirits="spirits", mana="mana", lab="lab"}
-- Everything that opens the window on a page of its own comes through here.
function F.build()
    create()
    if ui.folded then
        ui.folded = nil
        leave()
    end
end
-- A boss is pulled while the window is open: it makes room. A pull by mistake is over within this
-- time, so whoever runs out again at once keeps the page. A window that is opened during the fight
-- stays, and so does one that is open when a second boss joins in.
local pause = 1.5
function F.fold(pull)
    if F.db.foldAway == false or pull.under or not ui.root or not ui.root:IsShown() then return end
    local closed = ui.closed
    C_Timer.After(pause, function()
        local running = F.encounter
        while running and running ~= pull do running = running.under end
        if not running or ui.closed ~= closed or F.db.foldAway == false then return end
        ui.folded = true
        ui.root:Hide()
    end)
end
-- The way back into it: the same page, with what was chosen on it and the newest numbers.
local function unfold()
    ui.folded = nil
    if ui.view == "report" or ui.view == "mana" then F.loadReport() end
    ui.root:Show()
    F.hideGlance()
    F.draw()
end
function F.open(tab)
    if ui.folded and not tab then unfold(); return end
    F.build()
    local menu = menus[tab]
    local shown = ui.root:IsShown()
    closeMenu()
    if views[tab] then
        if tab == "settings" and F.pages.settings.opened then F.pages.settings.opened() end
        if tab == "home" and F.demo then F.leaveDemo("home") end
        -- The tabs above the mana page need the numbers of the fight as well.
        if tab == "mana" and (ui.view ~= tab or not shown) then F.loadReport() end
        ui.view = views[tab]
    -- Direct links (a glance card, a report tab) bypass onboarding and the home page.
    elseif not tab and not F.account.seen and not F.demo and not F.locked() then F.pages.intro.open()
    elseif not tab or menu and not shown then
        if F.demo then F.leaveDemo("home") end
        ui.view = "home"
    elseif tab == "best" then
        if not F.loadModule("best") then return end
        ui.view = "best"
    elseif not menu then
        -- The log guide opens over the current page.
        if ui.view ~= "report" or not shown then F.loadReport() end
        ui.view = "report"
    end
    local target = F.folded[tab] or tab
    if target == "Overview" or target == "Actions" or target == "Deaths" or F.metric[target] then
        ui.variant[target] = F.folded[tab] and F.metric[tab] and tab or nil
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
