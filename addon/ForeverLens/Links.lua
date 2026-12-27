-- The only two web addresses in the addon, both of the free companion app. An addon cannot
-- open a page: the player copies the address from a field in /fl logs. The release checks
-- accept these two lines and refuse an address anywhere else. An address that is missing here
-- takes its row and its buttons with it. "mac" is a line for the game's Mac client alone.
local _, F = ...
if not F.active then return end
local T = F.T
local thread = {
    key="nga", name=T("NGA 主帖", "NGA thread"), url="https://bbs.nga.cn/read.php?tid=48155549",
    note=T("国内网盘见「获取渠道」一节 · 安装说明 · 回帖反馈", "Download mirrors in China, setup notes and feedback"),
}
local releases = {
    key="releases", name=T("GitHub 发布页", "GitHub releases"), url="https://github.com/NickyLi37/ForeverLens-WoW/releases",
    note=T("Windows 安装包 · 离线网页 · 校验值 · 源码", "Windows installer, offline web page, checksums and source"),
    mac=T("Mac 用离线网页，安装包只有 Windows", "On a Mac, use the offline web page. The installer is Windows only."),
}
-- The thread is in Chinese, so only Chinese clients are shown the way to it.
F.links = F.zh and {thread, releases} or {releases}
