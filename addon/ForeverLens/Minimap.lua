-- Register a single launcher early enough for minimap drawer discovery.
-- Collectors own the parent, size, alpha and position after this point.
local addon, F = ...
if not F.active then return end
local T, ui = F.T, F.ui
local broker, native, visible
local function open(_,mouse)
    if not F.demo and not F.locked() and not (ui.root and ui.root:IsShown()) then F.refresh() end
    if mouse=="RightButton" then F.open("Overview") else F.toggle() end
end
local function tooltip(tip)
    if not tip then return end
    tip:SetText(F.title .. "  ·  " .. F.logLabel())
    tip:AddLine(T("左键开关战报，右键看概览。","Left-click for reports. Right-click for the overview."),1,1,1)
end
local function library(name)
    return LibStub and F.call(LibStub.GetLibrary,LibStub,name,true)
end
local function register()
    local icons, ldb = library("LibDBIcon-1.0"), library("LibDataBroker-1.1")
    if not icons or not ldb or not icons.Register or not icons.Show or not icons.Hide then return end
    broker = broker or F.call(ldb.GetDataObjectByName,ldb,addon) or F.call(ldb.NewDataObject,ldb,addon,{
        type="launcher", label=F.title, icon=F.icon, OnClick=open, OnTooltipShow=tooltip,
    })
    if not broker then return end
    local opts = type(F.db.minimap)=="table" and F.db.minimap or {}
    F.db.minimap=opts
    local existing = F.call(icons.IsRegistered,icons,addon)
    if not existing then
        -- LibDBIcon defers creating hidden launchers. A minimap drawer may
        -- only discover new buttons during the addon load pass. Create the
        -- frame synchronously, then apply the user's visibility before paint.
        opts.hide=false
        local ok=pcall(icons.Register,icons,addon,broker,opts)
        opts.hide=not F.db.button
        if not ok then return end
    end
    if native then native:Hide() end
    F.iconLibrary=icons
    ui.mini=F.call(icons.GetMinimapButton,icons,addon) or _G["LibDBIcon10_"..addon]
    visible=not existing and true or nil
end
local function nativeButton()
    local b = CreateFrame("Button","ForeverLensMinimapButton",Minimap)
    b:SetSize(32,32)
    b:SetFrameStrata("MEDIUM")
    b:SetFrameLevel(Minimap:GetFrameLevel()+8)
    b:SetPoint("TOPRIGHT",Minimap,"TOPRIGHT",-3,-3)
    b.icon=b:CreateTexture(nil,"ARTWORK")
    b.icon:SetPoint("TOPLEFT",b,"TOPLEFT",0,0)
    b.icon:SetSize(32,32)
    if b.icon.SetAllPoints then b.icon:SetAllPoints(b) end
    b.icon:SetTexture(F.icon)
    b:RegisterForClicks("LeftButtonUp","RightButtonUp")
    b:SetScript("OnClick",open)
    b:SetScript("OnEnter",function(self)
        if not GameTooltip then return end
        GameTooltip:SetOwner(self,"ANCHOR_LEFT")
        tooltip(GameTooltip)
        GameTooltip:Show()
    end)
    b:SetScript("OnLeave",function(self)
        if GameTooltip and GameTooltip:IsOwned(self) then GameTooltip:Hide() end
    end)
    return b
end
function F.minimap()
    if not F.db then return end
    if F.locked() then F.iconPending=true; return end
    F.iconPending=nil
    if not F.iconLibrary then register() end
    if not F.iconLibrary and not native and Minimap then
        -- Create even a hidden button at load. A later settings toggle
        -- should fire the drawer's Show hook, not create an untracked icon.
        native=nativeButton()
        ui.mini=native
    end
    -- Never force-show a button the drawer has hidden between openings.
    if visible==F.db.button then return end
    if F.iconLibrary then
        local lib=F.iconLibrary
        F.db.minimap.hide=not F.db.button
        -- Show() in LibDBIcon re-anchors to Minimap. Once a drawer has
        -- reparented the button it must retain its own position.
        local b=ui.mini
        local parent=b and F.call(b.GetParent,b)
        if F.db.button and parent and parent~=Minimap then b:Show()
        elseif not pcall(F.db.button and lib.Show or lib.Hide,lib,addon) then return end
        if not b then ui.mini=F.call(lib.GetMinimapButton,lib,addon) or _G["LibDBIcon10_"..addon] end
    elseif native then
        if F.db.button then native:Show() else native:Hide() end
    else return end
    visible=F.db.button
end
function F.iconStatus()
    if F.iconPending then return T("图标将在脱战后更新","Icon updates after combat") end
    if not F.db.button then return T("小地图图标已关闭","Minimap icon off") end
    return F.iconLibrary and T("小地图 · LibDBIcon","Minimap · LibDBIcon")
        or T("小地图 · 原生按钮","Minimap · Native")
end
