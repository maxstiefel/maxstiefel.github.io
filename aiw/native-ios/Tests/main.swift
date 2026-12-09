import Foundation

let key = String(repeating: "A", count: 43)
let base = "https://maxstiefel.github.io/aiw/"
let room = UUID().uuidString.lowercased()
let locator = String(repeating: "a", count: 32)
let roomLink = base + "academic-room.html#room=" + room + "&key=" + key
    + "&locator=" + locator + "&gateway=https%3A%2F%2Fsample-connection.trycloudflare.com"
let climateLink = base + "?access=climatecheck#key=" + key
precondition(Invitation.fromLink(" " + climateLink + "\n")?.kind == .climateCheck)
precondition(Invitation.fromKey(key, owner: false)?.address.absoluteString == climateLink)
precondition(Invitation.fromKey(key, owner: true)?.kind == .owner)
precondition(Invitation.fromKey("small", owner: true) == nil)
precondition(Invitation.fromLink(roomLink)?.id == room)
precondition(Invitation.fromLink(base + "#key=" + key) == nil)
precondition(Invitation.fromLink(roomLink + "&access=author") == nil)
precondition(Invitation.fromLink(roomLink + "&key=" + key) == nil)
precondition(Invitation.fromLink(roomLink.replacingOccurrences(of: locator, with: "bad")) == nil)
precondition(Invitation.fromLink(roomLink.replacingOccurrences(of: "trycloudflare.com", with: "example.org")) == nil)
precondition(Invitation.fromLink(climateLink.replacingOccurrences(of: "https://", with: "http://")) == nil)
precondition(Invitation.fromLink(climateLink.replacingOccurrences(of: "maxstiefel.github.io", with: "example.org")) == nil)
precondition(Invitation.fromLink(climateLink.replacingOccurrences(of: "maxstiefel.github.io", with: "guest@maxstiefel.github.io")) == nil)
print("Passed scoped invitation checks")
