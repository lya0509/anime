sub init()
    m.top.functionName = "fetchDetail"
end sub

sub fetchDetail()
    req1 = CreateObject("roUrlTransfer")
    req1.SetUrl(m.top.bffUrl + "/catalog/anime/" + m.top.animeId + "?lang=es")
    req1.SetCertificatesFile("common:/certs/ca-bundle.crt")
    raw1 = req1.GetToString()

    if raw1 <> "" and raw1 <> invalid
        d = ParseJson(raw1)
        if d <> invalid
            if d.title <> invalid then m.top.detailTitle = d.title
            if d.poster <> invalid then m.top.detailPoster = d.poster
            statusText = "Anime"
            if d.status = "RELEASING" then statusText = "En emisión"
            if d.status = "FINISHED" then statusText = "Finalizado"
            if d.year <> invalid then statusText = statusText + " · " + d.year.toStr()
            if d.rating <> invalid then statusText = statusText + " · " + d.rating
            m.top.detailMeta = statusText
            if d.synopsis <> invalid and d.synopsis <> ""
                m.top.detailSynopsis = d.synopsis
            else
                m.top.detailSynopsis = "Sin sinopsis disponible."
            end if
        end if
    end if

    req2 = CreateObject("roUrlTransfer")
    req2.SetUrl(m.top.bffUrl + "/catalog/anime/" + m.top.animeId + "/episodes?lang=es")
    req2.SetCertificatesFile("common:/certs/ca-bundle.crt")
    raw2 = req2.GetToString()

    epRoot = CreateObject("roSGNode", "ContentNode")
    if raw2 <> "" and raw2 <> invalid
        epJson = ParseJson(raw2)
        if epJson <> invalid and epJson.episodes <> invalid
            for each ep in epJson.episodes
                node = epRoot.createChild("ContentNode")
                node.title = "Episodio " + ep.number.toStr()
                node.id = ep.number.toStr()
            end for
        end if
    end if

    if epRoot.getChildCount() = 0
        fallback = epRoot.createChild("ContentNode")
        fallback.title = "Episodio 1"
        fallback.id = "1"
    end if

    m.top.episodesContent = epRoot
    m.top.done = true
end sub
