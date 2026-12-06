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

sub fetchCatalog()
    url = m.top.bffUrl + m.top.endpoint
    req = CreateObject("roUrlTransfer")
    req.SetUrl(url)
    req.SetCertificatesFile("common:/certs/ca-bundle.crt")
    raw = req.GetToString()

    if raw = "" or raw = invalid
        m.top.errorMsg = "No se pudo conectar al BFF"
        return
    end if

    json = ParseJson(raw)
    if json = invalid
        m.top.errorMsg = "Respuesta inválida del BFF"
        return
    end if

    root = CreateObject("roSGNode", "ContentNode")
    isMovie = (m.top.mode = "movies")

    ' Weekly schedule (7 rows: Lunes -> Domingo)
    if json.days <> invalid
        for each day in json.days
            if day.items <> invalid and day.items.Count() > 0
                row = root.createChild("ContentNode")
                row.title = day.dayName + " (" + day.items.Count().toStr() + ")"
                for each anime in day.items
                    addItemToRow(row, anime, false)
                end for
            end if
        end for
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
