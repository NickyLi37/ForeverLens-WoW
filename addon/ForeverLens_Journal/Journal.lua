-- Loot and guides share one page: the same instance header and boss list,
-- with a pane on the right that depends on which tab opened it.
local F = ForeverLensCore
if not F or not F.active then return end
F.built.ForeverLens_Journal = "1.7.0"
local T, K, ui = F.T, F.kit, F.ui
local page, book = {}, {query="", offset=0, matches={}}
F.pages.loot, F.pages.guide = page, page
ui.book = book
local visible, tall = 10, 43

-- Both journal pages open the same model. Keep the loot grid and the
-- guide in place, including their scroll positions, while it is enlarged.
local viewer = {}
F.menus.portrait = viewer
local function tile(parent, x, y, size)
    local face = K.icon(parent, x, y, size)
    face.edge:Hide()
    K.round(parent, x, y, size, size, "ground", "ARTWORK", .84)
    return face
end
function F.journalPortrait(p)
    p.face = tile(p, 12, 8, 54)
    local b = K.button(p, 12, 8, 54, 54, "", function()
        if not F.locked() and not F.db.iconsOnly and book.boss and book.boss.npc then
            F.toggleMenu("portrait")
        end
    end, T("放大查看首领模型","Enlarge boss model"), "plain")
    b:SetFrameLevel(p:GetFrameLevel()+3)
    K.round(b, 38, 38, 16, 16, "ground", "BORDER", .88)
    K.glyph(b, "search", 40, 40, 12, "secondary")
    p.enlarge = b
end
function F.paintPortrait(p, boss)
    p.face:Boss(boss)
    p.enlarge:SetShown(boss.npc ~= nil and not F.noModel[boss.npc] and not F.db.iconsOnly and not F.locked()
        and p.face.model ~= nil and p.face.subject ~= nil)
end
function viewer.create(root)
    local box = K.popover(root, 161, 32, 350, 440, F.closeMenu)
    ui.viewer = box
    K.block(box.catcher, 0, 0, root:GetWidth(), root:GetHeight(), "ground", "BACKGROUND", .55)
    box.title = K.elide(K.text(box, 14, 8, 290, 22, "", 16))
    box.zone = K.elide(K.text(box, 14, 31, 320, 24, "", 12, "gold"))
    K.iconButton(box, 310, 8, 28, "close", function() F.closeMenu(); F.draw() end)
    box.choice = K.segment(box, 12, 31, 24, {T("拉弗斯","Ravus"), T("达莉莎","Darlissa")}, function(i)
        box.index = i
        F.draw()
    end, 26)
    K.round(box, 12, 62, 326, 326, "ground")
    box.scene = K.scene(box, 12, 62, 326, 326, .58)
    box.face = K.icon(box, 12, 62, 326)
    box.face.edge:Hide()
    box.face.large = true
    box.hint = K.text(box, 10, 393, 330, 39, T("拖动旋转，滚轮缩放，右键复位","Drag to rotate, scroll to zoom, right-click to reset"),
        12, "muted", "CENTER", true)
    return box
end
function viewer.opened(box)
    box.index = 1
    box.face.loaded, box.face.subject = nil, nil
end
function viewer.render(box, locked)
    local boss = book.boss
    if locked or F.db.iconsOnly or not boss or not boss.npc then F.closeMenu(); return end
    local pair = boss.encounter == 3485
    box.title:SetText(boss.name)
    box.zone:SetShown(not pair)
    box.zone:SetText(boss.zone.name)
    box.choice:SetShown(pair)
    K.choose(box.choice, box.index)
    K.paintScene(box.scene, boss.zone)
    if pair and box.index == 2 then
        box.face:Boss(nil, {npc=259906, name=box.choice.items[2].caption:GetText()})
    else
        box.face:Boss(boss)
    end
end

-- What no boss of an instance does or drops has an entry of its own behind the bosses: on the loot
-- page what is found there (`stock`), in the guide the trash that kills (`trash`). `shelf` and
-- `pages` are the two lists, `guide` stays the bosses.
-- A folder without its guides still gets here. Core.lua says so when a page is opened.
local function behind(zone, entry)
    local list = {}
    for i, boss in ipairs(zone.guide) do list[i] = boss end
    list[#list+1] = entry
    return list
end
for _, zone in ipairs(F.guideZones or {}) do
    local rows = F.zoneLoot and F.zoneLoot[zone.key]
    local entry = {name=T("小怪、稀有与宝箱","Trash, rares and chests"), title=T("危险小怪","Dangerous trash"), zone=zone}
    zone.shelf, zone.pages = zone.guide, zone.guide
    if zone.trash then
        entry.trash = zone.trash
        zone.pages = behind(zone, entry)
    end
    if rows then
        -- `from` lists who drops an item. Creatures can share a recipe.
        local stock = entry
        stock.stock, stock.from, stock.origin = {}, {}, {}
        for _, field in ipairs({"items", "recipes"}) do
            for _, row in ipairs(rows) do
                for _, id in ipairs(row[field] or {}) do
                    if not stock.from[id] then stock.stock[#stock.stock+1], stock.from[id] = id, {} end
                    table.insert(stock.from[id], row)
                    if field == "recipes" then stock.origin[id] = "recipe" end
                end
            end
        end
        zone.shelf = behind(zone, stock)
    end
end
-- The entry behind the bosses has a page in one of the two, or in both.
local function opens(boss, view)
    if boss.guide then return true end
    return (view == "loot" and boss.stock or view ~= "loot" and boss.trash) and true or false
end
local function drops(boss)
    return boss.stock or F.loot and F.loot[boss.encounter] or {}
end
local function newest()
    local list = F.db.pulls
    return #list > 0 and list[#list].n or 0
end
local function turn(boss, picked)
    book.boss, book.zone, book.picked, book.at = boss, boss.zone, picked, newest()
    book.report = F.bossFor(F.current)
end
-- A boss that the player picks stays until another pull ends or the report of another boss is opened.
local function held()
    local report = F.bossFor(F.current)
    return book.picked and book.at == newest() and (not report or report == book.report)
end
-- The boss a page begins with when nobody names one. The guide is read before a pull: in a fight its
-- own boss, after a kill the one that is ahead. Loot stays with what was just killed. A report
-- from before the last pull leads to its own boss.
local function due(view)
    local fighting = F.encounter and F.encounters[F.encounter.encounter]
    if fighting and fighting.guide then return fighting end
    local list, tonight = F.pulls.tonight()
    local s, last = F.current, list[#list]
    local boss, before = F.bossFor(s), tonight and F.encounters[last.encounter]
    if boss and boss.guide and (view == "loot" or not tonight or s.pull ~= last.n) then return boss end
    local zone = F.instFor() or boss and boss.zone or before and before.zone
    local ahead, pulled
    if zone and zone.guide then ahead, pulled = F.standing(zone) end
    -- Without a pull there tonight the page stays as it was left.
    if not pulled and book.boss and (not zone or zone == book.zone) then return book.boss end
    return view == "loot" and pulled or ahead or F.raids[1].guide[1]
end

-- Search the localized guide as well as both sets of boss aliases and
-- historical encounter IDs. On the loot page the names and IDs of items count
-- too. Both lists are built once on demand and never query the game.
local tokens, warnings, goods
-- Nobody types the middle dot of a Chinese name, and a colon can be a wide or a
-- narrow one. Such marks do not count, neither in a name nor in what was typed.
local marks = {["·"]="", ["："]="", ["，"]="", ["《"]="", ["》"]="", ["『"]="", ["』"]=""}
local function bare(text)
    return (F.nameKey(text or ""):gsub("%p", ""):gsub("[\194-\244][\128-\191]*", marks))
end
local function findItems(key)
    if not goods then
        goods = {}
        for id, data in pairs(F.items or {}) do
            local own = F.locale == "zhCN" and data[3] or F.locale == "zhTW" and data[5] or data[6]
            goods[id] = bare(own or (F.provisional and F.provisional[id])) .. "\n" .. bare(data[4])
        end
    end
    local hits, id = nil, tonumber(key)
    if id and goods[id] then return {[id]=true} end
    -- One letter or digit would match half the catalogue.
    if #key < 2 then return end
    for item, name in pairs(goods) do
        if name:find(key, 1, true) then hits = hits or {}; hits[item] = true end
    end
    return hits
end
-- A creature's name marks what it drops, on the page of its instance only.
local function theirs(zone, key, items)
    local hits
    for _, row in ipairs(F.zoneLoot[zone.key]) do
        if row.key:find(key, 1, true) then
            hits = hits or {}
            for _, id in ipairs(row.items) do hits[id] = true end
            for _, id in ipairs(row.recipes or {}) do hits[id] = true end
        end
    end
    for id in pairs(hits and items or {}) do hits[id] = true end
    return hits
end
local function search()
    local exact, key = book.query:gsub("^#", ""), bare(book.query)
    book.matches, book.offset, book.items, book.theirs, book.named = {}, 0, nil, {}, {}
    -- The whole instance is listed again. Keep the chosen boss in view.
    if key == "" then book.reveal = true; return end
    if not tokens then
        tokens, warnings = {}, {}
        for _, zone in ipairs(F.guideZones) do
            if zone.trash then
                local words = {bare(zone.pages[#zone.pages].title), bare(zone.name), bare(zone.en)}
                for _, m in ipairs(zone.trash) do words[#words+1] = bare(m.name) end
                warnings[zone.pages[#zone.pages]] = table.concat(words, "\n")
            end
            for _, boss in ipairs(zone.shelf) do
                tokens[boss] = bare(boss.name) .. "\n" .. bare(zone.name) .. "\n" .. bare(zone.en)
                for _, row in ipairs(boss.stock and F.zoneLoot[zone.key] or {}) do
                    row.key = bare(row.name) .. "\n" .. bare(row.en)
                    tokens[boss] = tokens[boss] .. "\n" .. row.key
                end
            end
        end
        for name, boss in pairs(F.named) do
            if tokens[boss] then tokens[boss] = tokens[boss] .. "\n" .. bare(name) end
        end
        for id, boss in pairs(F.encounters) do
            if tokens[boss] then tokens[boss] = tokens[boss] .. "\n" .. id end
        end
    end
    local listed, rest = {}, {}
    local function add(boss)
        if not listed[boss] then
            book.matches[#book.matches+1] = boss
            listed[boss] = #book.matches
        end
    end
    local first = F.encounters[tonumber(key)] or F.named[exact]
    if first and tokens[first] then add(first) end
    local items = ui.view == "loot" and findItems(key) or nil
    for _, zone in ipairs(F.guideZones) do
        local stocked = ui.view == "loot"
        for _, boss in ipairs(stocked and zone.shelf or zone.pages) do
            if (not stocked and warnings[boss] or tokens[boss]):find(key, 1, true) then
                add(boss)
                if stocked and boss.stock then book.theirs[boss] = theirs(zone, key, items) else book.named[boss] = true end
            elseif items then
                for _, id in ipairs(drops(boss)) do
                    if items[id] then rest[#rest+1] = boss; break end
                end
            end
        end
    end
    -- Bosses that match by name come first, then those that drop a matching item.
    local named = #book.matches
    for _, boss in ipairs(rest) do add(boss) end
    book.items = items
    -- The page beside the list shows a match, not the boss from before the search.
    if #book.matches > 0 and not listed[book.boss] then turn(book.matches[1]) end
    -- Keep the open boss in view, but not at the price of the bosses found by name.
    book.reveal = named == 0 or (listed[book.boss] or 0) <= named
end
-- The client tells of a changed text with the next frame, and of a hidden box only
-- once it is seen again. Until then the old words must not search.
local function forget()
    book.query, book.matches, book.items, book.theirs, book.named = "", {}, nil, nil, nil
    local box = page.frame and page.frame.search.search
    if box and box:GetText() ~= "" then box:SetText("") end
end
local function choose(boss)
    if not boss or not opens(boss, ui.view) then return end
    turn(boss, true)
    F.draw()
end
-- A boss that drops this very item, the open one first.
local function dropper(id)
    local function has(boss)
        for _, item in ipairs(drops(boss)) do
            if item == id then return true end
        end
    end
    if has(book.boss) then return book.boss end
    for _, zone in ipairs(F.guideZones) do
        for _, boss in ipairs(zone.shelf) do
            if has(boss) then return boss end
        end
    end
end
-- The same text once more is a new question. It shows the item again although
-- the page was turned or filtered in the meantime. The text can also be so new that
-- the client has not told of it, when two hooked calls pass on one click.
local function ask(text)
    local box = page.frame.search.search
    if box:GetText() ~= text then box:SetText(text) else book.query = F.nameKey(text); search(); F.draw() end
    -- A long name shows its beginning.
    F.call(box.SetCursorPosition, box, 0)
end
-- Shift-click on an item anywhere in the game writes its name into the search
-- box, as it does in the client's own search boxes.
local function linked(link)
    local box = page.frame and page.frame.search.search
    link = F.plain(link)
    if type(link) ~= "string" or not box or not F.call(box.HasFocus, box) then return end
    local id = tonumber(link:match("|Hitem:(%d+)") or "")
    if not id then return end
    local data = F.items and F.items[id]
    -- An item no boss here drops keeps the name in its link. Its number could be a boss's.
    local name = data and (F.locale == "zhCN" and data[3] or F.locale == "zhTW" and data[5] or data[6] or data[4])
        or F.text(link:match("|h%[(.-)%]|h"))
    if not name then return end
    -- The name can be part of another item's or a boss's. A link means this item.
    if ui.view == "loot" then choose(dropper(id)) end
    ask(name)
end
local function listen()
    if type(hooksecurefunc) ~= "function" then return end
    if ChatFrameUtil and ChatFrameUtil.InsertLink then hooksecurefunc(ChatFrameUtil, "InsertLink", linked) end
    -- The older name is a copy made before this hook, and other addons still call it.
    if ChatEdit_InsertLink then hooksecurefunc("ChatEdit_InsertLink", linked) end
end
local impl = {}
F.journalImpl = impl
function impl.browse(view, boss, zone)
    if not F.db[view] then F.open("settings"); return end
    F.closeMenu()
    local fresh = boss or zone
    if boss and opens(boss, view) then turn(boss, boss == book.boss and held())
    elseif zone and zone.guide then turn(zone.guide[1], true)
    elseif not held() and (not book.boss or ui.view ~= "guide" and ui.view ~= "loot" or book.at ~= newest()) then
        turn(due(view))
    end
    if not opens(book.boss, view) then book.boss = book.zone.guide[1] end
    -- What was searched for is found. The keys go back to the game, here and with every row.
    if fresh then forget(); K.release() end
    local moved = ui.view ~= view
    ui.view = view
    -- Items count on the loot page only, so each page answers the same query itself.
    if moved and book.query ~= "" then search() end
    book.reveal = true
    F.draw()
end
function impl.openJournal(view, boss, zone)
    F.build()
    ui.root:Show()
    F.hideGlance()
    impl.browse(view, boss, zone)
end
function impl.openGuide(query)
    local key = F.nameKey(query or ""):gsub("^#", "")
    local boss
    if key == "" then boss = held() and book.boss or due("guide")
    else
        boss = F.encounters[tonumber(key)] or F.named[key]
        if boss and boss.guide then turn(boss, true)
        else
            boss = nil
            F.say(T("未找到首领，请从副本目录选择。","Unknown boss. Choose from the instance list."))
        end
    end
    impl.openJournal("guide", boss)
end

-- "/fl loot" with a boss opens that boss. Anything else goes to the search box.
function impl.openLoot(query)
    if not F.db.loot then F.open("settings"); return end
    query = query or ""
    local id = tonumber(query:match("|hitem:(%d+)") or "")
    -- A link gives the number of an item listed here and the name of any other: that number could be a boss's.
    query = id and F.items and F.items[id] and "#" .. id or query:match("|h%[(.-)%]|h") or query
    local key = F.nameKey(query):gsub("^#", "")
    local boss = not id and (F.encounters[tonumber(key)] or F.named[key]) or nil
    if boss and not boss.guide then boss = nil end
    if boss then turn(boss, true) end
    impl.openJournal("loot", boss)
    if not boss and key ~= "" then ask(query) end
end

function page.create(stage)
    local j = K.frame("Frame", stage, 0, 0, K.width, K.stage)
    ui.journal = j
    listen()
    K.paintCard(j, 0, 0, K.width, 44)
    j.scene = K.scene(j, 160, 1, 657, 42, .85, true)
    j.name = K.elide(K.text(j, 12, 4, 180, 20, "", 17))
    j.sub = K.text(j, 12, 25, 180, 15, "", 12, "secondary")
    j.search = K.search(j, K.width-12, 11, 190, 22, T("搜索首领或装备","Search bosses or items"), function()
        book.query = j.search.query
        search()
        if ui.view == "loot" or ui.view == "guide" then F.draw() end
    end, function()
        if #book.matches == 1 then choose(book.matches[1]) end
    end)
    -- Raid shortcuts when their names fit. Otherwise one list holds every instance.
    local more = T("地下城","Dungeons")
    local total = K.measure(more, 12)+34
    for _, raid in ipairs(F.raids) do total = total+K.measure(raid.name, 12)+20 end
    local edge = K.width-20-j.search.wide
    local compact = total > edge-240
    local label = compact and T("切换副本","Instances") or more
    local w = K.measure(label, 12)+30
    local x = edge-w
    j.zones = K.button(j, x, 11, w, 22, label, function() F.toggleMenu("zones") end, nil, "field")
    K.put(j.zones.caption, j.zones, 8, 0, w-26, 22)
    j.zones.caption:SetJustifyH("LEFT")
    j.zones.glyph = K.glyph(j.zones, "caret", w-18, 5, 12, "muted")
    j.raids = {}
    if not compact then
        for i = #F.raids, 1, -1 do
            local raid = F.raids[i]
            w = K.measure(raid.name, 12)+16
            x = x-w-4
            local b = K.button(j, x, 11, w, 22, raid.name, function() F.browse(ui.view, nil, raid) end, nil, "field")
            b.zone = raid
            j.raids[#j.raids+1] = b
        end
    end
    j.room = x-24
    K.paintCard(j, 0, 48, 196, K.stage-48)
    K.paintCard(j, 201, 48, K.width-201, K.stage-48)
    -- The rows listen too, so the list scrolls whichever frame the client hands the wheel to.
    local function scroll(delta)
        local target = K.clamp(book.offset+delta*3, visible, book.total or 0)
        if target == book.offset then return end
        book.offset = target
        F.draw()
    end
    j.list = K.frame("Frame", j, 0, 45, 196, K.stage-45)
    K.wheel(j.list, scroll)
    j.rows, j.spare = {}, {}
    for i = 1, visible do
        local b = K.button(j, 4, 52+(i-1)*tall, 186, tall, "", function(self) K.release(); choose(self.boss) end, nil, "plain")
        b.chosen = K.round(b, 0, 1, 186, tall-2, "pick")
        b.side = K.block(b, 0, 5, 2, tall-10, "accent", "ARTWORK")
        b.face = tile(b, 7, 3, 36)
        -- Above the model in the portrait.
        b.fell = K.frame("Frame", b, 29, 25, 16, 16)
        b.fell:SetFrameLevel(b:GetFrameLevel()+4)
        K.round(b.fell, 0, 0, 16, 16, "panel")
        K.glyph(b.fell, "check", 2, 2, 12, "green")
        K.put(b.caption, b, 50, 0, 134, tall)
        b.caption:SetJustifyH("LEFT")
        b.caption:SetWordWrap(true)
        if b.caption.SetMaxLines then b.caption:SetMaxLines(2) end
        K.elide(b.caption)
        K.wheel(b, scroll)
        j.rows[i] = b
    end
    j.thumb = K.thumb(j, 191, 52, visible*tall, scroll)
    j.none = K.text(j, 12, 54, 172, 40, T("没有找到。","No matches."), 12, "muted", "LEFT", true)
    j.body = K.frame("Frame", j, 197, 45, 623, K.stage-45)
    return j
end
function page.hide(j, folded)
    if F.lootPane.frame then F.lootPane.stop(F.lootPane.frame) end
    j.search.search:ClearFocus()
    -- A search belongs to one visit. Coming back starts from the whole list.
    if folded then return end
    forget()
    F.guidePane.forget()
end
function page.render(j, locked)
    local view, boss, zone = ui.view, book.boss, book.zone
    j.search.prompt:SetText(view == "loot" and T("搜索首领或装备","Search bosses or items") or T("搜索首领","Search bosses"))
    K.paintScene(j.scene, zone)
    K.put(j.name, j, 12, 4, j.room, 20)
    j.name:SetText(zone.name)
    K.put(j.sub, j, 12, 25, j.room, 17)
    j.sub:SetText((zone.raid and T("团队副本","Raid") or T("地下城","Dungeon")) .. "  ·  "
        .. string.format(T("%d 个首领","Bosses: %d"), #zone.guide))
    for _, b in ipairs(j.raids) do
        local on = b.zone == zone
        K.ink(b.caption, on and "accent" or "muted")
        K.fill(b.bg, on and "pick" or "surface")
        K.edgeInk(b, on and "accent" or "line")
    end
    K.edgeInk(j.zones, #j.raids > 0 and not zone.raid and "accent" or "line")
    K.tint(j.zones.glyph, ui.menu == "zones" and "accent" or "muted")
    local filtered = book.query ~= "" and book.query ~= "#"
    local list = filtered and book.matches or view == "loot" and zone.shelf or zone.pages
    if book.reveal then
        book.reveal = nil
        for i, item in ipairs(list) do
            if item == boss then
                if i <= book.offset then book.offset = i-1 elseif i > book.offset+visible then book.offset = i-visible end
            end
        end
    end
    book.offset, book.total = K.clamp(book.offset, visible, #list), #list
    -- Scrolling by three rows should only request three new models. Move
    -- buttons with their existing cameras and recycle just the rows that left.
    local shift = j.lastList == list and book.offset - j.first or 0
    if shift ~= 0 and math.abs(shift) < visible then
        for i = 1, visible do
            local row = j.rows[(i-1+shift)%visible+1]
            K.put(row, j, 4, 52+(i-1)*tall)
            j.spare[i] = row
        end
        j.rows, j.spare = j.spare, j.rows
    end
    j.lastList, j.first = list, book.offset
    local _, _, fell = F.standing(zone)
    for i, b in ipairs(j.rows) do
        local item = list[book.offset+i]
        b.boss = item
        b:SetShown(item ~= nil)
        if item then
            local on = item == boss
            b.chosen:SetShown(on)
            b.side:SetShown(on)
            b.face:Boss(item)
            b.fell:SetShown(fell[item] ~= nil)
            -- The list has no room for both names. While searching the instance matters, and the
            -- entries for trash differ in nothing else.
            local name = view ~= "loot" and item.title or item.name
            K.say(b.caption, filtered and not item.guide and item.zone.name or name, on and "text" or "secondary")
            if b.tipItem ~= item or b.tipName ~= name or b.filtered ~= filtered or b.fellAt ~= fell[item] then
                b.tipItem, b.tipName, b.filtered, b.fellAt = item, name, filtered, fell[item]
                b.tip = (filtered or fell[item] or K.measure(name, 12) > 134) and name .. "\n" .. item.zone.name or nil
                if fell[item] then b.tip = b.tip .. "\n" .. T("今晚已击杀","Killed tonight") .. "  " .. fell[item] end
            end
        end
    end
    K.slide(j.thumb, book.offset, visible, #list)
    j.none:SetShown(filtered and #list == 0)
    local pane = view == "loot" and F.lootPane or boss.guide and F.guidePane or F.trashPane
    for _, other in ipairs({F.lootPane, F.guidePane, F.trashPane}) do
        if other ~= pane and other.frame and other.frame:IsShown() then other.frame:SetShown(false) end
    end
    if not pane.frame then pane.frame = pane.create(j.body) end
    pane.frame:SetShown(true)
    pane.render(pane.frame, boss, locked)
end

-- Every instance with a guide, raids first.
local zones = {}
F.menus.zones = zones
function zones.create(root)
    local rows = math.ceil(#F.guideZones/2)
    local box = K.popover(root, K.width-670, 66, 500, rows*22+16, F.closeMenu)
    ui.zones = box
    box.items = {}
    for i, zone in ipairs(F.guideZones) do
        local b = K.button(box, i > rows and 252 or 8, 8+((i-1)%rows)*22, 240, 22, zone.name, function()
            F.browse(ui.view, nil, zone)
        end, nil, "plain")
        K.put(b.caption, b, 8, 0, 224, 22)
        b.caption:SetJustifyH("LEFT")
        K.elide(b.caption)
        b.zone = zone
        box.items[i] = b
    end
    return box
end
function zones.render(box)
    for _, b in ipairs(box.items) do K.ink(b.caption, b.zone == book.zone and "accent" or "text") end
end
