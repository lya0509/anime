sub init()
    m.bffUrl = "http://172.16.0.19:4000/api/v1"
    m.headerTitle = m.top.findNode("headerTitle")
    m.statusLabel = m.top.findNode("statusLabel")
    m.rowList = m.top.findNode("catalogRowList")
    m.detailGroup = m.top.findNode("detailGroup")
    m.detailPoster = m.top.findNode("detailPoster")
    m.detailTitle = m.top.findNode("detailTitle")
    m.detailMeta = m.top.findNode("detailMeta")
    m.detailSynopsis = m.top.findNode("detailSynopsis")
    m.episodeList = m.top.findNode("episodeList")
    m.videoPlayer = m.top.findNode("videoPlayer")
    m.loadingOverlay = m.top.findNode("loadingOverlay")

    m.navBar = m.top.findNode("navBar")
    m.navNodes = [
        m.top.findNode("nav0"),
        m.top.findNode("nav1"),
        m.top.findNode("nav2"),
        m.top.findNode("nav3"),
        m.top.findNode("nav4"),
        m.top.findNode("nav5")
    ]
    m.navIndex = 0
    m.inNavBar = false
    m.selectedAnimeId = ""
    m.selectedTitle = ""

    m.rowList.observeField("rowItemSelected", "onItemSelected")
    m.episodeList.observeField("itemSelected", "onEpisodeSelected")

    loadCatalog("/catalog/trending?lang=es", "Tendencias", "anime")
end sub

sub updateNavHighlight()
    for i = 0 to m.navNodes.Count() - 1
        if i = m.navIndex and m.inNavBar
            m.navNodes[i].color = "0xF47521FF"
        else if i = m.navIndex
            m.navNodes[i].color = "0xFFFFFFFF"
        else
            m.navNodes[i].color = "0x9CA3AFFF"
        end if
    end for
end sub

sub showLoading(msg as String)
    m.loadingOverlay.message = msg
    m.loadingOverlay.visible = true
end sub

sub hideLoading()
    m.loadingOverlay.visible = false
end sub

sub loadCatalog(endpoint as String, title as String, mode as String)
    showLoading("Cargando " + title + "...")
    m.catalogTask = CreateObject("roSGNode", "CatalogTask")
    m.catalogTask.bffUrl = m.bffUrl
    m.catalogTask.endpoint = endpoint
    m.catalogTask.rowTitle = title
    m.catalogTask.mode = mode
    m.catalogTask.observeField("content", "onCatalogLoaded")
    m.catalogTask.observeField("errorMsg", "onCatalogError")
    m.catalogTask.control = "RUN"
end sub

sub onCatalogLoaded()
    hideLoading()
    if m.catalogTask.content <> invalid
        m.rowList.content = m.catalogTask.content
        m.statusLabel.text = "Catálogo cargado · Arriba: Menú | OK: Abrir ficha"
        m.inNavBar = false
        updateNavHighlight()
        m.rowList.setFocus(true)
    end if
end sub

sub onCatalogError()
    hideLoading()
    if m.catalogTask.errorMsg <> ""
        m.statusLabel.text = m.catalogTask.errorMsg
    end if
end sub

sub activateNavOption()
    if m.navIndex = 0
        m.headerTitle.text = "ECHADO ANIME — TV"
        loadCatalog("/catalog/trending?lang=es", "Tendencias", "anime")
    else if m.navIndex = 1
        openSearchKeyboard()
    else if m.navIndex = 2
        m.headerTitle.text = "ECHADO ANIME — TV"
        loadCatalog("/catalog/genre/Action?lang=es", "Categoría: Acción", "anime")
    else if m.navIndex = 3
        m.headerTitle.text = "ECHADO ANIME — TV"
        loadCatalog("/catalog/random?genres=Action,Fantasy&match=any&lang=es", "Recomendación Aleatoria", "anime")
    else if m.navIndex = 4
        m.headerTitle.text = "ECHADO ANIME — TV"
        loadCatalog("/catalog/schedule?lang=es", "Calendario Semanal", "anime")
    else if m.navIndex = 5
        m.headerTitle.text = "ECHADO PELÍCULAS — TV"
        loadCatalog("/movies/catalog?page=1", "Películas Destacadas", "movies")
    end if
end sub

sub openSearchKeyboard()
    dialog = CreateObject("roSGNode", "KeyboardDialog")
    dialog.title = "Buscar Anime"
    dialog.buttons = ["Buscar", "Cancelar"]
    dialog.observeField("buttonSelected", "onSearchButton")
    m.top.dialog = dialog
end sub

sub onSearchButton()
    dialog = m.top.dialog
    if dialog = invalid then return
    idx = dialog.buttonSelected
    query = dialog.text
    m.top.dialog = invalid
    if idx = 0 and query <> ""
        escaped = query.Replace(" ", "%20")
        loadCatalog("/catalog/search?q=" + escaped + "&lang=es", "Resultados: " + query, "anime")
    else
        m.rowList.setFocus(true)
    end if
end sub

sub onItemSelected()
    selected = m.rowList.rowItemSelected
    row = m.rowList.content.getChild(selected[0])
    item = row.getChild(selected[1])
    if item = invalid then return

    m.selectedAnimeId = item.id
    m.selectedTitle = item.title

    ' If Movie, try direct stream
    if item.shortDescriptionLine2 = "movie"
        m.statusLabel.text = "Película seleccionada: " + item.title + " (requiere stream directo HLS/MP4)"
        return
    end if

    ' Open Anime Detail Screen
    showLoading("Cargando ficha de " + item.title + "...")
    m.detailTask = CreateObject("roSGNode", "DetailTask")
    m.detailTask.bffUrl = m.bffUrl
    m.detailTask.animeId = item.id
    m.detailTask.observeField("done", "onDetailLoaded")
    m.detailTask.control = "RUN"
end sub

sub onDetailLoaded()
    hideLoading()
    m.detailTitle.text = m.detailTask.detailTitle
    m.detailPoster.uri = m.detailTask.detailPoster
    m.detailMeta.text = m.detailTask.detailMeta
    m.detailSynopsis.text = m.detailTask.detailSynopsis
    m.episodeList.content = m.detailTask.episodesContent
    m.detailGroup.visible = true
    m.episodeList.setFocus(true)
end sub

sub onEpisodeSelected()
    idx = m.episodeList.itemSelected
    epNode = m.episodeList.content.getChild(idx)
    if epNode = invalid then return
    epNum = Val(epNode.id)
    if epNum < 1 then epNum = 1

    showLoading("Resolviendo HLS para " + m.selectedTitle + " Ep. " + epNum.toStr() + "...")
    m.streamTask = CreateObject("roSGNode", "StreamTask")
    m.streamTask.bffUrl = m.bffUrl
    m.streamTask.animeId = m.selectedAnimeId
    m.streamTask.episode = epNum
    m.streamTask.observeField("streamUrl", "onStreamResolved")
    m.streamTask.observeField("errorMsg", "onStreamError")
    m.streamTask.control = "RUN"
end sub

sub onStreamResolved()
    hideLoading()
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
    hideLoading()
    if m.streamTask.errorMsg <> ""
        m.detailMeta.text = m.streamTask.errorMsg
    end if
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false

    if key = "back"
        if m.videoPlayer.visible
            m.videoPlayer.control = "stop"
            m.videoPlayer.visible = false
            m.episodeList.setFocus(true)
            return true
        else if m.detailGroup.visible
            m.detailGroup.visible = false
            m.rowList.setFocus(true)
            return true
        end if
        return false
    end if

    if not m.detailGroup.visible and not m.videoPlayer.visible
        if key = "up" and not m.inNavBar
            m.inNavBar = true
            updateNavHighlight()
            m.navBar.setFocus(true)
            return true
        else if m.inNavBar
            if key = "left" and m.navIndex > 0
                m.navIndex = m.navIndex - 1
                updateNavHighlight()
                return true
            else if key = "right" and m.navIndex < m.navNodes.Count() - 1
                m.navIndex = m.navIndex + 1
                updateNavHighlight()
                return true
            else if key = "down"
                m.inNavBar = false
                updateNavHighlight()
                m.rowList.setFocus(true)
                return true
            else if key = "OK"
                activateNavOption()
                return true
            end if
        end if
    end if

    return false
end function
