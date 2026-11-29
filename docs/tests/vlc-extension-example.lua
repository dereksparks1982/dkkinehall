-- DK Kinehall VLC-subset example. Import manually and review before running.
function descriptor()
  return { title = "Normal volume and play", version = "1.0", author = "DK Softworks", capabilities = {} }
end

function activate()
  vlc.volume.set(256)
  vlc.playlist.play()
end

function deactivate()
end
