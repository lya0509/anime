sub init()
    m.top.functionName = "fetchCatalog"
end sub

sub addItemToRow(row as Object, anime as Object, isMovie as Boolean)
    item = row.createChild("ContentNode")
    if anime.title <> invalid then item.title = anime.title else item.title = "Sin título"
    if anime.poster <> invalid then item.HDPosterUrl = anime.poster
    if anime.id <> invalid then item.id = anime.id
    if isMovie and anime.url <> invalid
        item.url = anime.url
        item.shortDescriptionLine2 = "movie"
    else
        item.url = ""
        item.shortDescriptionLine2 = "anime"
    end if
end sub

function fetchJson(url as String) as Dynamic
    req = CreateObject("roUrlTransfer")
    req.SetUrl(url)
    req.SetCertificatesFile("common:/certs/ca-bundle.crt")
    raw = req.GetToString()
    if raw = "" or raw = invalid then return invalid
    return ParseJson(raw)
end function

sub appendRowFromEndpoint(root as Object, endpoint as String, title as String, isMovie as Boolean)
    json = fetchJson(m.top.bffUrl + endpoint)
    if json = invalid then return
    items = invalid
    if json.trending <> invalid
        items = json.trending
    else if json.results <> invalid
        items = json.results
    else if json.items <> invalid
        items = json.items
    end if
    if items = invalid or items.Count() = 0 then return
    row = root.createChild("ContentNode")
    row.title = title
    for each entry in items
        addItemToRow(row, entry, isMovie)
    end for
end sub

sub fetchCatalog()
    root = CreateObject("roSGNode", "ContentNode")

    ' Multi-row Home (fills entire 1080p TV screen)
    if m.top.mode = "home"
        appendRowFromEndpoint(root, "/catalog/trending?lang=es", "Tendencias", false)
        appendRowFromEndpoint(root, "/catalog/genre/Action?lang=es", "Acción", false)
        appendRowFromEndpoint(root, "/catalog/genre/Fantasy?lang=es", "Fantasía", false)
        appendRowFromEndpoint(root, "/catalog/genre/Comedy?lang=es", "Comedia", false)
        if root.getChildCount() = 0
            m.top.errorMsg = "No se pudo conectar al BFF"
            return
        end if
        m.top.content = root
        return
    end if

    ' Multi-row Category (loads 3 pages from startPage = 72 animes per batch, supports infinite scroll)
    if m.top.mode = "category"
        allItems = []
        pStart = m.top.startPage
        if pStart < 1 then pStart = 1
        for p = pStart to pStart + 2
            sep = "&"
            if Instr(1, m.top.endpoint, "?") = 0 then sep = "?"
            json = fetchJson(m.top.bffUrl + m.top.endpoint + sep + "page=" + p.toStr())
            if json <> invalid
                pageItems = invalid
                if json.results <> invalid
                    pageItems = json.results
                else if json.items <> invalid
                    pageItems = json.items
                end if
                if pageItems <> invalid
                    for each it in pageItems
                        allItems.Push(it)
                    end for
                end if
            end if
        end for
        if allItems.Count() = 0
            m.top.errorMsg = "No se encontraron más resultados en esta categoría"
            return
        end if
        chunkSize = 8
        idx = 0
        baseOffset = (pStart - 1) * 24
        while idx < allItems.Count()
            row = root.createChild("ContentNode")
            endIdx = idx + chunkSize - 1
            if endIdx >= allItems.Count() then endIdx = allItems.Count() - 1
            row.title = m.top.rowTitle + " (" + (baseOffset + idx + 1).toStr() + "-" + (baseOffset + endIdx + 1).toStr() + ")"
            for j = idx to endIdx
                addItemToRow(row, allItems[j], false)
            end for
            idx = idx + chunkSize
        end while
        m.top.content = root
        return
    end if

    ' Multi-row Movies (fills entire 1080p TV screen)
    if m.top.mode = "movies"
        if m.top.endpoint <> ""
            appendRowFromEndpoint(root, m.top.endpoint + "&page=1", m.top.rowTitle + " (1)", true)
            appendRowFromEndpoint(root, m.top.endpoint + "&page=2", m.top.rowTitle + " (2)", true)
            appendRowFromEndpoint(root, m.top.endpoint + "&page=3", m.top.rowTitle + " (3)", true)
        else
            appendRowFromEndpoint(root, "/movies/catalog?page=1", "Películas Destacadas", true)
            appendRowFromEndpoint(root, "/movies/catalog?page=2", "Estrenos Recientes", true)
            appendRowFromEndpoint(root, "/movies/catalog?page=3", "Más Populares", true)
        end if
        if root.getChildCount() = 0
            m.top.errorMsg = "No se pudo cargar el catálogo de películas"
            return
        end if
        m.top.content = root
        return
    end if

    json = fetchJson(m.top.bffUrl + m.top.endpoint)
    if json = invalid
        m.top.errorMsg = "No se pudo conectar al BFF"
        return
    end if

    isMovie = (m.top.mode = "movies")

    ' Weekly schedule (7 rows clearly divided by day: Lunes -> Domingo)
    if json.days <> invalid
        for each day in json.days
            if day.items <> invalid and day.items.Count() > 0
                row = root.createChild("ContentNode")
                dayLabel = "Día"
                if day.dayName <> invalid then dayLabel = day.dayName
                row.title = dayLabel + " (" + day.items.Count().toStr() + " estrenos)"
                for each anime in day.items
                    addItemToRow(row, anime, false)
                end for
            end if
        end for
        if root.getChildCount() = 0
            m.top.errorMsg = "No hay estrenos programados esta semana"
            return
        end if
        m.top.content = root
        return
    end if

    ' Random single anime
    if json.anime <> invalid
        row = root.createChild("ContentNode")
        row.title = m.top.rowTitle
        addItemToRow(row, json.anime, false)
        m.top.content = root
        return
    end if

    ' Standard lists: trending, results, or items (movies)
    items = invalid
    if json.trending <> invalid
        items = json.trending
    else if json.results <> invalid
        items = json.results
    else if json.items <> invalid
        items = json.items
    end if

    if items = invalid or items.Count() = 0
        m.top.errorMsg = "No se encontraron resultados"
        return
    end if

    row = root.createChild("ContentNode")
    row.title = m.top.rowTitle
    for each entry in items
        addItemToRow(row, entry, isMovie)
    end for

    m.top.content = root
end sub
