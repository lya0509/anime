sub init()
    m.top.functionName = "resolveStream"
end sub

sub resolveStream()
    port = CreateObject("roMessagePort")
    req = CreateObject("roUrlTransfer")
    req.SetMessagePort(port)
    if m.top.movieUrl <> ""
        url = m.top.bffUrl + "/movies/roku/stream?url=" + req.Escape(m.top.movieUrl)
    else
        url = m.top.bffUrl + "/catalog/roku/stream?animeId=" + m.top.animeId + "&ep=" + m.top.episode.toStr()
    end if
    req.SetUrl(url)
    req.SetCertificatesFile("common:/certs/ca-bundle.crt")
    req.InitClientCertificates()

    if not req.AsyncGetToString()
        m.top.errorMsg = "No se pudo iniciar la petición al BFF"
        return
    end if

    msg = wait(25000, port)
    if type(msg) <> "roUrlEvent"
        req.AsyncCancel()
        m.top.errorMsg = "Tiempo de espera agotado buscando el stream"
        return
    end if

    code = msg.GetResponseCode()
    raw = msg.GetString()

    if code = 404
        m.top.errorMsg = "Este episodio no tiene stream directo para Roku"
        return
    else if code < 200 or code >= 300
        m.top.errorMsg = "Error del servidor BFF (HTTP " + code.toStr() + ")"
        return
    end if

    if raw = "" or raw = invalid
        m.top.errorMsg = "Respuesta vacía del BFF"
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
