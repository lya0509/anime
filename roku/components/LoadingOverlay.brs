sub init()
    m.msgLabel = m.top.findNode("msgLabel")
end sub

sub onMessageChange()
    if m.msgLabel <> invalid
        m.msgLabel.text = m.top.message
    end if
end sub
