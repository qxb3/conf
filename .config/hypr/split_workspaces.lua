-- split_workspaces.lua
-- The old config used the hyprpm C++ plugin split-monitor-workspaces
-- (dispatchers split-workspace / split-movetoworkspace / split-movetoworkspacesilent).
-- On Hyprland >= 0.55 the Lua package replaces it. Install once with:
--
--   mkdir -p ~/.config/hypr/plugins
--   git clone https://github.com/zjeffer/split-monitor-workspaces ~/.config/hypr/plugins/split-monitor-workspaces
--   (on a release build, also: git checkout release/0.55.x   -- match your Hyprland minor version)
--
-- and disable the old C++ plugin so both don't fight:  hyprpm disable split-monitor-workspaces

package.path = package.path .. ";./?.lua;./?/init.lua"
local smw = require("plugins.split-monitor-workspaces")

smw.setup({
    -- The old plugin's default was count = 10 workspaces per monitor (the old config never set it).
    workspace_count = 10,

    -- Pin the ranges (DP-1: 1-10, HDMI-A-1: 11-20) instead of letting the
    -- plugin auto-assign priorities in monitor-add order. Auto-assigned
    -- priorities are dropped on monitor disconnect and on config reload, so
    -- a monitor that comes back in a different order gets a different range
    -- and its windows end up on the wrong screen. (Live evidence: rules for
    -- 1-20 all said monitor=DP-1 and HDMI-A-1 had none at all.)
    monitor_priority = { "DP-1", "HDMI-A-1" },

    -- Upstream fix for issue #309 / PR #310 ("Preserve workspaces through
    -- monitor reconnect"): keep persistent-workspace rules and priorities
    -- when a monitor drops off (power off, mode switch, cable), so Hyprland
    -- puts its workspaces on the backup monitor and restores them -- with
    -- their windows -- when it reconnects, instead of destroying all but
    -- the active workspace and renumbering the rest.
    restore_workspaces_on_monitor_reconnect = true,
})

return smw
