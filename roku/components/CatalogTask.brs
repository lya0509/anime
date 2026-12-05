sub init()
    m.top.functionName = "fetchCatalog"
end sub

sub fetchCatalog()
    url = m.top.bffUrl + "/catalog/trending?lang=en"
    req = CreateObject("roUrlTransfer")
    req.SetUrl(url)
    req.SetCertificatesFile("common:/certs/ca-bundle.crt")
    raw = req.GetToString()

    if raw = "" or raw = invalid then return

    json = ParseJson(raw)
    if json = invalid or json.trending = invalid then return

    root = CreateObject("roSGNode", "ContentNode")
    row = root.createChild("ContentNode")
    row.title = "Tendencias"

    for each anime in json.trending
        item = row.createChild("ContentNode")
        item.title = anime.title
        item.HDPosterUrl = anime.poster
        item.id = anime.id
        item.url = ""
    end for

    m.top.content = root
end sub
