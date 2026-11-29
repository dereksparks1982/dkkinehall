-- Example: observe playback changes in DK Kinehall's VLC Lua bridge.
function descriptor()
    return {title="Playback event monitor",version="1.0",capabilities={"input-listener","playing-listener","meta-listener"}}
end
local function report(kind)
    local item=vlc.input.item()
    vlc.msg.info(kind .. ": " .. vlc.playlist.status() .. " / " .. (item and item:name() or "No media"))
end
function activate() report("activate") end
function input_changed() report("input_changed") end
function playing_changed(state) report("playing_changed " .. tostring(state)) end
function meta_changed() report("meta_changed") end
function deactivate() vlc.msg.info("Event monitor stopped") end
