sub init()
    m.statusLabel = m.top.findNode("statusLabel")
    m.rowList = m.top.findNode("catalogRowList")
    m.videoPlayer = m.top.findNode("videoPlayer")

    m.rowList.setFocus(true)
    m.rowList.observeField("rowItemSelected", "onItemSelected")

    m.catalogTask = CreateObject("roSGNode", "CatalogTask")
    m.catalogTask.bffUrl = "http://172.16.0.19:4000/api/v1"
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
    if item <> invalid and item.id <> ""
        m.selectedTitle = item.title
        m.statusLabel.text = "Resolviendo stream HLS para " + item.title + "..."
        m.streamTask = CreateObject("roSGNode", "StreamTask")
        m.streamTask.bffUrl = m.catalogTask.bffUrl
        m.streamTask.animeId = item.id
        m.streamTask.episode = 1
        m.streamTask.observeField("streamUrl", "onStreamResolved")
        m.streamTask.observeField("errorMsg", "onStreamError")
        m.streamTask.control = "RUN"
    end if
end sub

sub onStreamResolved()
    if m.streamTask.streamUrl <> ""
        videoContent = CreateObject("roSGNode", "ContentNode")
        videoContent.url = m.streamTask.streamUrl
        videoContent.title = m.selectedTitle
        videoContent.streamFormat = m.streamTask.streamFormat
        m.videoPlayer.content = videoContent
        m.videoPlayer.visible = true
        m.videoPlayer.setFocus(true)
        m.videoPlayer.control = "play"
    end if
end sub

sub onStreamError()
    if m.streamTask.errorMsg <> ""
        m.statusLabel.text = m.streamTask.errorMsg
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
