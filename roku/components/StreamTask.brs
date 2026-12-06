sub init()
    m.top.functionName = "resolveStream"
end sub

sub resolveStream()
    url = m.top.bffUrl + "/catalog/roku/stream?animeId=" + m.top.animeId + "&ep=" + m.top.episode.toStr()
    req = CreateObject("roUrlTransfer")
    req.SetUrl(url)
    req.SetCertificatesFile("common:/certs/ca-bundle.crt")
    raw = req.GetToString()

    if raw = "" or raw = invalid
        m.top.errorMsg = "No se pudo contactar al BFF"
        return
    end if

    json = ParseJson(raw)
    if json = invalid or json.url = invalid
        m.top.errorMsg = "Sin stream directo HLS/MP4 para este episodio"
        return
    end if

    m.top.streamFormat = json.streamFormat
    m.top.streamUrl = json.url
end sub
