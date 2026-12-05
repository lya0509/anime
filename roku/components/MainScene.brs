sub init()
    m.statusLabel = m.top.findNode("statusLabel")
    m.rowList = m.top.findNode("catalogRowList")
    m.videoPlayer = m.top.findNode("videoPlayer")

    m.rowList.setFocus(true)
    m.rowList.observeField("rowItemSelected", "onItemSelected")

    m.catalogTask = CreateObject("roSGNode", "CatalogTask")
    m.catalogTask.bffUrl = "http://192.168.1.100:4000/api/v1"
    m.catalogTask.observeField("content", "onCatalogLoaded")
    m.catalogTask.control = "RUN"
end sub

sub onCatalogLoaded()
    if m.catalogTask.content <> invalid
        m.rowList.content = m.catalogTask.content
        m.statusLabel.text = "Tendencias cargadas desde BFF"
    else
        m.statusLabel.text = "No se pudo conectar al BFF (verifica IP local en MainScene.brs)"
    end if
end sub

sub onItemSelected()
    selected = m.rowList.rowItemSelected
    row = m.rowList.content.getChild(selected[0])
    item = row.getChild(selected[1])
    if item <> invalid and item.url <> ""
        videoContent = CreateObject("roSGNode", "ContentNode")
        videoContent.url = item.url
        videoContent.title = item.title
        videoContent.streamFormat = "hls"
        m.videoPlayer.content = videoContent
        m.videoPlayer.visible = true
        m.videoPlayer.setFocus(true)
        m.videoPlayer.control = "play"
    end if
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "back" and m.videoPlayer.visible
        m.videoPlayer.control = "stop"
        m.videoPlayer.visible = false
        m.rowList.setFocus(true)
        return true
    end if
    return false
end function
