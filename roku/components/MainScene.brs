sub init()
    m.bffUrl = "https://arranged-vanilla-rover-notes.trycloudflare.com/api/v1"
    m.reg = CreateObject("roRegistrySection", "echado")

    m.bgWallpaper = m.top.findNode("bgWallpaper")
    m.headerTitle = m.top.findNode("headerTitle")
    m.statusLabel = m.top.findNode("statusLabel")
    m.rowList = m.top.findNode("catalogRowList")
    m.detailGroup = m.top.findNode("detailGroup")
    m.detailPoster = m.top.findNode("detailPoster")
    m.detailTitle = m.top.findNode("detailTitle")
    m.detailMeta = m.top.findNode("detailMeta")
    m.detailSynopsis = m.top.findNode("detailSynopsis")
    m.episodeList = m.top.findNode("episodeList")
    m.timelineRowList = m.top.findNode("timelineRowList")
    m.inTimeline = false
    m.randomSelected = {}
    m.randomMatch = "any"
    m.videoPlayer = m.top.findNode("videoPlayer")
    m.videoPlayer.observeField("state", "onVideoPlayerState")
    m.loadingOverlay = m.top.findNode("loadingOverlay")
    m.introVideo = m.top.findNode("introVideo")
    m.introVideo.observeField("state", "onIntroVideoState")
    m.catEndpoint = ""
    m.catTitle = ""
    m.catNextPage = 4
    m.loadingMoreCat = false

    m.navBar = m.top.findNode("navBar")
    m.navNodes = [
        m.top.findNode("nav0"),
        m.top.findNode("nav1"),
        m.top.findNode("nav2"),
        m.top.findNode("nav3"),
        m.top.findNode("nav4"),
        m.top.findNode("nav5"),
        m.top.findNode("nav6"),
        m.top.findNode("nav7")
    ]
    m.navIndex = 0
    m.inNavBar = false
    m.selectedAnimeId = ""
    m.selectedTitle = ""
    m.selectedPoster = ""
    m.dialogMode = ""

    ' Load saved theme settings (accent color + wallpaper toggle)
    m.accentColor = "0xF47521FF"
    if m.reg.Exists("accentColor")
        savedColor = m.reg.Read("accentColor")
        if savedColor <> "" then m.accentColor = savedColor
    end if
    m.wallpaperEnabled = true
    if m.reg.Exists("wallpaper")
        if m.reg.Read("wallpaper") = "off" then m.wallpaperEnabled = false
    end if
    applyTheme()
    playIntro("ECHADO ANIME", "STREAMING EN FULL HD")

    m.rowList.observeField("rowItemSelected", "onItemSelected")
    m.rowList.observeField("rowItemFocused", "onItemFocused")
    m.episodeList.observeField("itemSelected", "onEpisodeSelected")
    m.timelineRowList.observeField("rowItemSelected", "onTimelineSelected")

    loadCatalog("", "Inicio", "home")
end sub

sub playIntro(titleText as String, subText as String)
    vidUrl = "pkg:/images/intro_anime.mp4"
    if Instr(1, titleText, "PELÍCULAS") > 0 or Instr(1, titleText, "CINE") > 0
        vidUrl = "pkg:/images/intro_movies.mp4"
    end if
    c = CreateObject("roSGNode", "ContentNode")
    c.url = vidUrl
    c.streamFormat = "mp4"
    m.introVideo.content = c
    m.introVideo.visible = true
    m.introVideo.control = "play"
end sub

sub onIntroVideoState()
    st = m.introVideo.state
    if st = "finished" or st = "error" or st = "stopped"
        m.introVideo.visible = false
        if not m.detailGroup.visible and not m.videoPlayer.visible
            m.rowList.setFocus(true)
        end if
    end if
end sub

sub applyTheme()
    m.headerTitle.color = m.accentColor
    m.rowList.focusBitmapBlendColor = m.accentColor
    m.timelineRowList.focusBitmapBlendColor = m.accentColor
    m.detailMeta.color = m.accentColor
    m.episodeList.focusedColor = m.accentColor
    m.bgWallpaper.visible = m.wallpaperEnabled
    updateNavHighlight()
end sub

' --- Local Storage Helpers (roRegistrySection) ---
function readListFromReg(key as String) as Object
    if not m.reg.Exists(key) then return []
    raw = m.reg.Read(key)
    if raw = "" or raw = invalid then return []
    parsed = ParseJson(raw)
    if parsed = invalid or type(parsed) <> "roArray" then return []
    return parsed
end function

sub saveListToReg(key as String, list as Object)
    m.reg.Write(key, FormatJson(list))
    m.reg.Flush()
end sub

function isFavorite(animeId as String) as Boolean
    favs = readListFromReg("favorites")
    for each f in favs
        if f.id = animeId then return true
    end for
    return false
end function

sub toggleFavorite(animeId as String, title as String, poster as String)
    favs = readListFromReg("favorites")
    newFavs = []
    found = false
    for each f in favs
        if f.id = animeId
            found = true
        else
            newFavs.Push(f)
        end if
    end for
    if not found
        newFavs.Unshift({ id: animeId, title: title, poster: poster })
    end if
    saveListToReg("favorites", newFavs)
end sub

sub saveHistory(animeId as String, title as String, poster as String, epNum as Integer)
    hist = readListFromReg("history")
    newHist = []
    newHist.Push({ id: animeId, title: title + " (Ep. " + epNum.toStr() + ")", rawTitle: title, poster: poster })
    for each h in hist
        if h.id <> animeId and newHist.Count() < 15
            newHist.Push(h)
        end if
    end for
    saveListToReg("history", newHist)
end sub

function buildLocalRow(title as String, items as Object) as Object
    row = CreateObject("roSGNode", "ContentNode")
    row.title = title
    for each entry in items
        item = row.createChild("ContentNode")
        item.id = entry.id
        item.title = entry.title
        if entry.poster <> invalid then item.HDPosterUrl = entry.poster
        item.shortDescriptionLine2 = "anime"
    end for
    return row
end function

' --- UI Helpers ---
sub updateNavHighlight()
    for i = 0 to m.navNodes.Count() - 1
        if i = m.navIndex and m.inNavBar
            m.navNodes[i].color = m.accentColor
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
    m.currentMode = mode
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
        root = m.catalogTask.content

        ' Prepend Continuar viendo + Mi Lista on Home if available
        if m.currentMode = "home"
            finalRoot = CreateObject("roSGNode", "ContentNode")
            hist = readListFromReg("history")
            if hist.Count() > 0
                finalRoot.appendChild(buildLocalRow("Continuar viendo", hist))
            end if
            favs = readListFromReg("favorites")
            if favs.Count() > 0
                finalRoot.appendChild(buildLocalRow("Mi Lista (Favoritos)", favs))
            end if
            for i = 0 to root.getChildCount() - 1
                finalRoot.appendChild(root.getChild(i).clone(true))
            end for
            m.rowList.content = finalRoot
        else
            m.rowList.content = root
        end if

        m.statusLabel.text = "Arriba: Menú | OK: Abrir ficha | Flechas: Explorar filas"
        m.inNavBar = false
        updateNavHighlight()
        m.rowList.setFocus(true)

        ' If Random recommendation returned 1 anime, open its Full-Screen HD Detail Card immediately!
        if m.currentMode = "random" and root.getChildCount() > 0
            firstRow = root.getChild(0)
            if firstRow <> invalid and firstRow.getChildCount() > 0
                pick = firstRow.getChild(0)
                if pick <> invalid and pick.id <> ""
                    m.selectedAnimeId = pick.id
                    m.selectedTitle = pick.title
                    m.selectedPoster = pick.HDPosterUrl
                    showLoading("Abriendo recomendación: " + pick.title + "...")
                    m.detailTask = CreateObject("roSGNode", "DetailTask")
                    m.detailTask.bffUrl = m.bffUrl
                    m.detailTask.animeId = pick.id
                    m.detailTask.observeField("done", "onDetailLoaded")
                    m.detailTask.control = "RUN"
                end if
            end if
        end if
    end if
end sub

sub onCatalogError()
    hideLoading()
    if m.catalogTask.errorMsg <> ""
        m.statusLabel.text = m.catalogTask.errorMsg
    end if
end sub

sub onItemFocused()
    focused = m.rowList.rowItemFocused
    if focused = invalid or focused.Count() < 2 then return
    if m.rowList.content = invalid then return

    ' Infinite scroll: when focusing the last row in category mode, load next 3 pages!
    if m.currentMode = "category" and not m.loadingMoreCat and m.catEndpoint <> ""
        totalRows = m.rowList.content.getChildCount()
        if totalRows > 0 and focused[0] >= totalRows - 1
            m.loadingMoreCat = true
            m.statusLabel.text = "Cargando más animes de " + m.catTitle + "..."
            m.moreTask = CreateObject("roSGNode", "CatalogTask")
            m.moreTask.bffUrl = m.bffUrl
            m.moreTask.endpoint = m.catEndpoint
            m.moreTask.rowTitle = m.catTitle
            m.moreTask.mode = "category"
            m.moreTask.startPage = m.catNextPage
            m.moreTask.observeField("content", "onMoreCategoryLoaded")
            m.moreTask.control = "RUN"
        end if
    end if

    if not m.wallpaperEnabled then return
    row = m.rowList.content.getChild(focused[0])
    if row = invalid then return
    item = row.getChild(focused[1])
    if item <> invalid and item.HDPosterUrl <> ""
        m.bgWallpaper.uri = item.HDPosterUrl
    end if
end sub

sub onMoreCategoryLoaded()
    m.loadingMoreCat = false
    if m.moreTask.content <> invalid and m.rowList.content <> invalid
        for i = 0 to m.moreTask.content.getChildCount() - 1
            m.rowList.content.appendChild(m.moreTask.content.getChild(i).clone(true))
        end for
        m.catNextPage = m.catNextPage + 3
        m.statusLabel.text = "Más resultados cargados · Sigue bajando para cargar más"
    end if
end sub

sub activateNavOption()
    if m.navIndex = 0
        if m.currentMode = "movies" then playIntro("ECHADO ANIME", "CATÁLOGO DE ANIME FULL HD")
        m.headerTitle.text = "ECHADO TV"
        loadCatalog("", "Inicio", "home")
    else if m.navIndex = 1
        openSearchKeyboard()
    else if m.navIndex = 2
        openCategoriesDialog()
    else if m.navIndex = 3
        openRandomGenreDialog()
    else if m.navIndex = 4
        m.headerTitle.text = "ECHADO TV"
        loadCatalog("/catalog/schedule?lang=es", "Calendario Semanal", "schedule")
    else if m.navIndex = 5
        openMyListView()
    else if m.navIndex = 6
        playIntro("ECHADO PELÍCULAS", "CINE Y SERIES EN FULL HD")
        m.headerTitle.text = "ECHADO CINE"
        loadCatalog("", "Películas", "movies")
    else if m.navIndex = 7
        openPersonalizeDialog()
    end if
end sub

sub openMyListView()
    favs = readListFromReg("favorites")
    hist = readListFromReg("history")
    root = CreateObject("roSGNode", "ContentNode")
    if favs.Count() > 0
        root.appendChild(buildLocalRow("Mi Lista (Favoritos)", favs))
    end if
    if hist.Count() > 0
        root.appendChild(buildLocalRow("Continuar viendo", hist))
    end if
    if root.getChildCount() = 0
        m.statusLabel.text = "Tu lista está vacía. Abre cualquier anime y elige 'Agregar a Mi Lista'."
        m.inNavBar = false
        updateNavHighlight()
        m.rowList.setFocus(true)
        return
    end if
    m.rowList.content = root
    m.statusLabel.text = "Mi Lista y Continuar viendo · Arriba: Menú | OK: Abrir ficha"
    m.inNavBar = false
    updateNavHighlight()
    m.rowList.setFocus(true)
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

sub openCategoriesDialog()
    if m.currentMode = "movies"
        m.dialogMode = "movie_categories"
        dialog = CreateObject("roSGNode", "Dialog")
        dialog.title = "Categorías de Películas y Series"
        dialog.message = "Elige un género de cine/series:"
        dialog.buttons = ["Acción", "Aventura", "Animación", "Comedia", "Crimen", "Drama", "Fantasía", "Terror", "Romance", "Ciencia Ficción", "Suspenso", "Cancelar"]
        dialog.observeField("buttonSelected", "onDialogChoice")
        m.top.dialog = dialog
        return
    end if
    m.dialogMode = "categories"
    dialog = CreateObject("roSGNode", "Dialog")
    dialog.title = "Categorías de Anime"
    dialog.message = "Elige un género para explorar:"
    dialog.buttons = ["Acción", "Aventura", "Comedia", "Drama", "Fantasía", "Terror", "Romance", "Ciencia Ficción", "Suspenso", "Cancelar"]
    dialog.observeField("buttonSelected", "onDialogChoice")
    m.top.dialog = dialog
end sub

sub openRandomGenreDialog()
    m.dialogMode = "random"
    genresApi = ["Action", "Adventure", "Comedy", "Drama", "Fantasy", "Horror", "Romance", "Sci-Fi", "Thriller"]
    genresLabel = ["Acción", "Aventura", "Comedia", "Drama", "Fantasía", "Terror", "Romance", "Ciencia Ficción", "Suspenso"]

    countSel = 0
    for each g in genresApi
        if m.randomSelected[g] = true then countSel = countSel + 1
    end for

    matchText = "Modo: Al menos uno (OR)"
    if m.randomMatch = "all" then matchText = "Modo: Incluir todos (AND)"

    btns = []
    if countSel > 0
        btns.Push("BUSCAR ALEATORIO (" + countSel.toStr() + " géneros)")
    else
        btns.Push("BUSCAR ALEATORIO (Cualquier género)")
    end if
    btns.Push(matchText)
    for i = 0 to genresApi.Count() - 1
        mark = "[ ] "
        if m.randomSelected[genresApi[i]] = true then mark = "[X] "
        btns.Push(mark + genresLabel[i])
    end for
    btns.Push("Cancelar")

    dialog = CreateObject("roSGNode", "Dialog")
    dialog.title = "Aleatorio Multi-Género"
    dialog.message = "Marca uno o varios géneros, elige el modo y pulsa BUSCAR:"
    dialog.buttons = btns
    dialog.observeField("buttonSelected", "onDialogChoice")
    m.top.dialog = dialog
end sub

sub openPersonalizeDialog()
    m.dialogMode = "personalize"
    wpText = "Fondo de pantalla dinámico: ACTIVADO (pulsar para desactivar)"
    if not m.wallpaperEnabled then wpText = "Fondo de pantalla dinámico: DESACTIVADO (pulsar para activar)"
    dialog = CreateObject("roSGNode", "Dialog")
    dialog.title = "Personalizar Echado TV"
    dialog.message = "Elige tu color de acento o configura el fondo de pantalla:"
    dialog.buttons = [
        wpText,
        "Color: Naranja Crunchyroll",
        "Color: Rojo Netflix",
        "Color: Morado Anime",
        "Color: Cian Neón",
        "Color: Esmeralda",
        "Cerrar"
    ]
    dialog.observeField("buttonSelected", "onDialogChoice")
    m.top.dialog = dialog
end sub

sub onDialogChoice()
    dialog = m.top.dialog
    if dialog = invalid then return
    idx = dialog.buttonSelected
    m.top.dialog = invalid

    if m.dialogMode = "movie_categories"
        mGenresApi = ["accion", "aventura", "animacion", "comedia", "crimen", "drama", "fantasia", "terror", "romance", "ciencia-ficcion", "suspenso"]
        mGenresLabel = ["Acción", "Aventura", "Animación", "Comedia", "Crimen", "Drama", "Fantasía", "Terror", "Romance", "Ciencia Ficción", "Suspenso"]
        if idx >= 0 and idx < mGenresApi.Count()
            m.headerTitle.text = "ECHADO CINE"
            loadCatalog("/movies/catalog?genre=" + mGenresApi[idx], "Cine: " + mGenresLabel[idx], "movies")
            return
        end if
    else if m.dialogMode = "categories"
        genresApi = ["Action", "Adventure", "Comedy", "Drama", "Fantasy", "Horror", "Romance", "Sci-Fi", "Thriller"]
        genresLabel = ["Acción", "Aventura", "Comedia", "Drama", "Fantasía", "Terror", "Romance", "Ciencia Ficción", "Suspenso"]
        if idx >= 0 and idx < genresApi.Count()
            m.headerTitle.text = "ECHADO TV"
            m.catEndpoint = "/catalog/genre/" + genresApi[idx] + "?lang=es"
            m.catTitle = genresLabel[idx]
            m.catNextPage = 4
            m.loadingMoreCat = false
            loadCatalog(m.catEndpoint, m.catTitle, "category")
            return
        end if
    else if m.dialogMode = "random"
        genresApi = ["Action", "Adventure", "Comedy", "Drama", "Fantasy", "Horror", "Romance", "Sci-Fi", "Thriller"]
        if idx = 0
            ' Execute random search with selected genres + match mode
            selList = []
            for each g in genresApi
                if m.randomSelected[g] = true then selList.Push(g)
            end for
            gParam = "Action,Adventure,Fantasy,Comedy"
            if selList.Count() > 0 then gParam = selList.Join(",")
            m.headerTitle.text = "ECHADO TV"
            modeLabel = "Al menos uno"
            if m.randomMatch = "all" then modeLabel = "Incluir todos"
            loadCatalog("/catalog/random?genres=" + gParam + "&match=" + m.randomMatch + "&lang=es", "Aleatorio (" + modeLabel + ")", "random")
            return
        else if idx = 1
            if m.randomMatch = "any"
                m.randomMatch = "all"
            else
                m.randomMatch = "any"
            end if
            openRandomGenreDialog()
            return
        else if idx >= 2 and idx < 2 + genresApi.Count()
            gKey = genresApi[idx - 2]
            if m.randomSelected[gKey] = true
                m.randomSelected[gKey] = false
            else
                m.randomSelected[gKey] = true
            end if
            openRandomGenreDialog()
            return
        end if
    else if m.dialogMode = "personalize"
        if idx = 0
            m.wallpaperEnabled = not m.wallpaperEnabled
            if m.wallpaperEnabled
                m.reg.Write("wallpaper", "on")
            else
                m.reg.Write("wallpaper", "off")
            end if
            m.reg.Flush()
            applyTheme()
        else if idx = 1
            m.accentColor = "0xF47521FF"
            m.reg.Write("accentColor", m.accentColor)
            m.reg.Flush()
            applyTheme()
        else if idx = 2
            m.accentColor = "0xE50914FF"
            m.reg.Write("accentColor", m.accentColor)
            m.reg.Flush()
            applyTheme()
        else if idx = 3
            m.accentColor = "0x8B5CF6FF"
            m.reg.Write("accentColor", m.accentColor)
            m.reg.Flush()
            applyTheme()
        else if idx = 4
            m.accentColor = "0x06B6D4FF"
            m.reg.Write("accentColor", m.accentColor)
            m.reg.Flush()
            applyTheme()
        else if idx = 5
            m.accentColor = "0x10B981FF"
            m.reg.Write("accentColor", m.accentColor)
            m.reg.Flush()
            applyTheme()
        end if
    end if

    m.inNavBar = false
    updateNavHighlight()
    m.rowList.setFocus(true)
end sub

sub onItemSelected()
    selected = m.rowList.rowItemSelected
    row = m.rowList.content.getChild(selected[0])
    item = row.getChild(selected[1])
    if item = invalid then return

    m.selectedAnimeId = item.id
    m.selectedTitle = item.title
    m.selectedPoster = item.HDPosterUrl

    if item.shortDescriptionLine2 = "movie"
        movieTarget = item.url
        if movieTarget = invalid or movieTarget = ""
            m.statusLabel.text = "Película sin enlace disponible: " + item.title
            return
        end if
        showLoading("Resolviendo película: " + item.title + "...")
        m.streamTask = CreateObject("roSGNode", "StreamTask")
        m.streamTask.bffUrl = m.bffUrl
        m.streamTask.movieUrl = movieTarget
        m.streamTask.observeField("streamUrl", "onStreamResolved")
        m.streamTask.observeField("errorMsg", "onStreamError")
        m.streamTask.control = "RUN"
        return
    end if

    showLoading("Cargando ficha de " + item.title + "...")
    m.detailTask = CreateObject("roSGNode", "DetailTask")
    m.detailTask.bffUrl = m.bffUrl
    m.detailTask.animeId = item.id
    m.detailTask.observeField("done", "onDetailLoaded")
    m.detailTask.control = "RUN"
end sub

sub rebuildDetailEpisodeList()
    listRoot = CreateObject("roSGNode", "ContentNode")

    ' Item 0: Favorite toggle button
    favItem = listRoot.createChild("ContentNode")
    favItem.id = "TOGGLE_FAV"
    if isFavorite(m.selectedAnimeId)
        favItem.title = "★ Quitar de Mi Lista"
    else
        favItem.title = "☆ Agregar a Mi Lista"
    end if

    ' Episodes from DetailTask
    if m.detailTask.episodesContent <> invalid
        for i = 0 to m.detailTask.episodesContent.getChildCount() - 1
            ep = m.detailTask.episodesContent.getChild(i)
            newEp = listRoot.createChild("ContentNode")
            newEp.id = ep.id
            newEp.title = ep.title
        end for
    end if

    ' Franchise Timeline / Related Seasons as visual RowList cards
    if m.detailTask.relationsContent <> invalid and m.detailTask.relationsContent.getChildCount() > 0
        m.timelineRowList.content = m.detailTask.relationsContent
        m.timelineRowList.visible = true
    else
        m.timelineRowList.content = invalid
        m.timelineRowList.visible = false
    end if

    m.episodeList.content = listRoot
    m.inTimeline = false
end sub

sub onTimelineSelected()
    selected = m.timelineRowList.rowItemSelected
    if selected = invalid or m.timelineRowList.content = invalid then return
    row = m.timelineRowList.content.getChild(selected[0])
    if row = invalid then return
    item = row.getChild(selected[1])
    if item = invalid then return

    m.selectedAnimeId = item.id
    m.selectedTitle = item.title
    m.selectedPoster = item.HDPosterUrl
    showLoading("Cargando temporada relacionada...")
    m.detailTask = CreateObject("roSGNode", "DetailTask")
    m.detailTask.bffUrl = m.bffUrl
    m.detailTask.animeId = item.id
    m.detailTask.observeField("done", "onDetailLoaded")
    m.detailTask.control = "RUN"
end sub

sub onDetailLoaded()
    hideLoading()
    m.detailTitle.text = m.detailTask.detailTitle
    if m.detailTask.detailPoster <> ""
        m.detailPoster.uri = m.detailTask.detailPoster
        m.selectedPoster = m.detailTask.detailPoster
    end if
    m.detailMeta.text = m.detailTask.detailMeta
    m.detailSynopsis.text = m.detailTask.detailSynopsis
    rebuildDetailEpisodeList()
    m.detailGroup.visible = true
    m.episodeList.setFocus(true)
end sub

sub onEpisodeSelected()
    idx = m.episodeList.itemSelected
    epNode = m.episodeList.content.getChild(idx)
    if epNode = invalid then return

    ' Handle Favorite toggle
    if epNode.id = "TOGGLE_FAV"
        toggleFavorite(m.selectedAnimeId, m.detailTitle.text, m.selectedPoster)
        rebuildDetailEpisodeList()
        return
    end if

    ' Ignore section separator
    if epNode.id = "SEP" then return

    ' Handle Timeline / Related Season jump
    if Left(epNode.id, 4) = "REL:"
        relId = Mid(epNode.id, 5)
        m.selectedAnimeId = relId
        m.selectedTitle = epNode.title
        m.selectedPoster = epNode.HDPosterUrl
        showLoading("Cargando temporada relacionada...")
        m.detailTask = CreateObject("roSGNode", "DetailTask")
        m.detailTask.bffUrl = m.bffUrl
        m.detailTask.animeId = relId
        m.detailTask.observeField("done", "onDetailLoaded")
        m.detailTask.control = "RUN"
        return
    end if

    epNum = Val(epNode.id)
    if epNum < 1 then epNum = 1

    ' Save to Continuar viendo
    saveHistory(m.selectedAnimeId, m.detailTitle.text, m.selectedPoster, epNum)

    showLoading("Resolviendo HLS para " + m.detailTitle.text + " Ep. " + epNum.toStr() + "...")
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
        print "[ECHADO-QA] Playing streamFormat=" + m.streamTask.streamFormat + " url=" + m.streamTask.streamUrl
        videoContent = CreateObject("roSGNode", "ContentNode")
        videoContent.url = m.streamTask.streamUrl
        videoContent.title = m.detailTitle.text
        videoContent.streamFormat = m.streamTask.streamFormat
        m.videoPlayer.setCertificatesFile("common:/certs/ca-bundle.crt")
        m.videoPlayer.initClientCertificates()
        m.videoPlayer.content = videoContent
        m.videoPlayer.visible = true
        m.videoPlayer.setFocus(true)
        m.videoPlayer.control = "play"
    end if
end sub

sub onVideoPlayerState()
    st = m.videoPlayer.state
    print "[ECHADO-QA] VideoPlayer state=" + st
    if st = "error"
        errCode = m.videoPlayer.errorCode.toStr()
        errMsg = m.videoPlayer.errorMsg
        print "[ECHADO-QA] VideoPlayer ERROR code=" + errCode + " msg=" + errMsg
        m.videoPlayer.control = "stop"
        m.videoPlayer.visible = false
        m.detailMeta.text = "Error de reproducción (" + errCode + "): " + errMsg
        if m.detailGroup.visible
            m.episodeList.setFocus(true)
        else
            m.rowList.setFocus(true)
        end if
    end if
end sub

sub onStreamError()
    hideLoading()
    if m.streamTask.errorMsg <> ""
        m.detailMeta.text = m.streamTask.errorMsg
        m.statusLabel.text = m.streamTask.errorMsg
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
            m.inTimeline = false
            m.rowList.setFocus(true)
            return true
        else if m.currentMode <> "home"
            m.navIndex = 0
            m.headerTitle.text = "ECHADO TV"
            loadCatalog("", "Inicio", "home")
            return true
        end if
        return false
    end if

    if m.detailGroup.visible and not m.videoPlayer.visible
        if key = "right" and not m.inTimeline and m.timelineRowList.visible
            m.inTimeline = true
            m.timelineRowList.setFocus(true)
            return true
        else if key = "left" and m.inTimeline
            m.inTimeline = false
            m.episodeList.setFocus(true)
            return true
        end if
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
