-- Keys carried over from ghostty/config. Themes and fonts live in the app's
-- settings, see apply-settings.sh

-- Splits
rex.bind("ctrl+v", "pane.split", { direction = "right" })

-- Pane focus
rex.bind("ctrl+shift+left", "pane.focus", { direction = "left" })
rex.bind("ctrl+shift+right", "pane.focus", { direction = "right" })
rex.bind("ctrl+shift+up", "pane.focus", { direction = "up" })
rex.bind("ctrl+shift+down", "pane.focus", { direction = "down" })

-- Font size
rex.bind("cmd+0", "client.font.reset")
