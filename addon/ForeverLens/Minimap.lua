-- Register a single launcher early enough for minimap drawer discovery.
-- Collectors own the parent, size, alpha and position after this point.
local addon, F = ...
if not F.active then return end
local T, ui = F.T, F.ui
local broker, native, visible, registered
local function open(_,mouse) F.launch(mouse) end
local function tooltip(tip)
    if not tip then return end
    tip:SetText(F.title .. "  ·  " .. F.logLabel())
    tip:AddLine(T("左键开关窗口，右键打开设置。","Left-click for the window. Right-click for settings."),1,1,1)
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
    local opts = F.db.minimap
    local existing = registered==icons or F.call(icons.IsRegistered,icons,addon)
    if not existing then
        -- LibDBIcon defers creating hidden launchers. A minimap drawer may
        -- only discover new buttons during the addon load pass. Create the
        -- frame synchronously, then apply the user's visibility before paint.
        opts.hide=false
        local ok=pcall(icons.Register,icons,addon,broker,opts)
        opts.hide=not F.db.button
        if not ok then return end
        registered=icons
    end
    -- A deferred registration can succeed without supplying a frame.
    -- Keep the native launcher until we have an actual replacement.
    local launcher=F.call(icons.GetMinimapButton,icons,addon) or _G["LibDBIcon10_"..addon]
    if not launcher then return end
    if native then native:Hide() end
    F.iconLibrary=icons
    ui.mini=launcher
    visible=not existing and true or nil
end
-- Without that library our own button sits on the edge of the map, where it can be dragged around.
-- The angle has the name and the unit of LibDBIcon, which takes it over once another addon brings it.
local function place()
    local angle=math.rad(F.number(F.db.minimap.minimapPos) or 135)
    local x,y=math.cos(angle),math.sin(angle)
    if F.call(GetMinimapShape)=="SQUARE" then
        x,y=math.max(-1,math.min(1,x*math.sqrt(2))),math.max(-1,math.min(1,y*math.sqrt(2)))
    end
    native:ClearAllPoints()
    native:SetPoint("CENTER",Minimap,"CENTER",x*(Minimap:GetWidth()/2+5),y*(Minimap:GetHeight()/2+5))
end
local function both(fn,...)
    local ok,x,y=pcall(fn,...)
    if ok then return F.number(x),F.number(y) end
end
local atan2=math.atan2 or math.atan
local function follow()
    local scale=F.number(F.call(Minimap.GetEffectiveScale,Minimap)) or 1
    local x,y=both(GetCursorPosition)
    local mx,my=both(Minimap.GetCenter,Minimap)
    if not y or not my then return end
    F.db.minimap.minimapPos=math.deg(atan2(y/scale-my,x/scale-mx))%360
    place()
end
local function art(b,layer,file,size,at,y)
    local t=b:CreateTexture(nil,layer)
    t:SetTexture(file)
    t:SetSize(size,size)
    t:SetPoint(at,b,at,0,y)
    return t
end
local function nativeButton()
    local b = CreateFrame("Button","ForeverLensMinimapButton",Minimap)
    b:SetSize(31,31)
    b:SetFrameStrata("MEDIUM")
    b:SetFrameLevel(Minimap:GetFrameLevel()+8)
    art(b,"BACKGROUND","Interface\\Minimap\\UI-Minimap-Background",24,"CENTER",1)
    b.icon=art(b,"ARTWORK",F.icon,18,"CENTER",1)
    art(b,"OVERLAY","Interface\\Minimap\\MiniMap-TrackingBorder",50,"TOPLEFT",0)
    b:SetHighlightTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight")
    b:RegisterForClicks("LeftButtonUp","RightButtonUp")
    b:RegisterForDrag("LeftButton")
    b:SetScript("OnClick",open)
    b:SetScript("OnDragStart",function(self)
        -- A drawer that took the button in keeps it where it is.
        if self:GetParent()~=Minimap then return end
        if GameTooltip then GameTooltip:Hide() end
        self:SetScript("OnUpdate",follow)
    end)
    b:SetScript("OnDragStop",function(self) self:SetScript("OnUpdate",nil) end)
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
function F.minimap(recover)
    if not F.db then return end
    if type(F.db.minimap)~="table" then F.db.minimap={} end
    if F.locked() then F.iconPending=true; F.recoverIcon=recover or F.recoverIcon; return end
    recover=recover or F.recoverIcon
    F.iconPending,F.recoverIcon=nil,nil
    if not F.iconLibrary then register() end
    if not F.iconLibrary and not native and Minimap then
        -- Create even a hidden button at load. A later settings toggle
        -- should fire the drawer's Show hook, not create an untracked icon.
        native=nativeButton()
        ui.mini=native
    end
    -- Another addon may have changed the size or the shape of the map since.
    if native and ui.mini==native and native:GetParent()==Minimap then place() end
    -- Never force-show a button the drawer has hidden between openings.
    -- An explicit /fl icon on can restore a hidden button on the minimap.
    local b=ui.mini
    if recover and b and F.db.button and F.call(b.GetParent,b)==Minimap and F.call(b.IsShown,b)==false then
        visible=nil
    end
    if visible==F.db.button then return end
    if F.iconLibrary then
        local lib=F.iconLibrary
        F.db.minimap.hide=not F.db.button
        -- Show() in LibDBIcon re-anchors to Minimap. Once a drawer has
        -- reparented the button it must retain its own position.
        local parent=b and F.call(b.GetParent,b)
        if F.db.button and parent and parent~=Minimap then b:Show()
        elseif not pcall(F.db.button and lib.Show or lib.Hide,lib,addon) then return end
    elseif native then
        if F.db.button then native:Show() else native:Hide() end
    else return end
    visible=F.db.button
end
function F.iconStatus()
    if F.iconPending then return T("按钮将在脱战后更新","Icon updates after combat") end
    return F.db.button and T("小地图按钮已开启","Minimap icon on") or T("小地图按钮已关闭","Minimap icon off")
end
