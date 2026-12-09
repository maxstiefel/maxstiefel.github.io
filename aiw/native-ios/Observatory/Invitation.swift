import Foundation

enum WorkspaceKind: String, Codable {
    case climateCheck, review, owner

    var name: String {
        switch self {
        case .climateCheck: return "ClimateCheck workspace"
        case .review: return "Review room"
        case .owner: return "Owner workspace"
        }
    }
}

struct Invitation: Codable, Identifiable {
    let id: String
    let kind: WorkspaceKind
    var title: String
    let address: URL

    private static let host = "maxstiefel.github.io"
    private static let mainPage = "https://maxstiefel.github.io/aiw/"

    static func isKey(_ value: String) -> Bool {
        value.count == 43 && value.range(of: #"^[A-Za-z0-9_-]{43}$"#, options: .regularExpression) != nil
    }

    static func fromKey(_ text: String, owner: Bool) -> Invitation? {
        let key = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard isKey(key) else { return nil }
        let kind: WorkspaceKind = owner ? .owner : .climateCheck
        var parts = URLComponents(string: mainPage)!
        if !owner { parts.queryItems = [URLQueryItem(name: "access", value: "climatecheck")] }
        parts.fragment = "key=" + key
        guard let url = parts.url else { return nil }
        return Invitation(id: kind.rawValue, kind: kind, title: kind.name, address: url)
    }

    static func fromLink(_ text: String) -> Invitation? {
        let cleaned = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard cleaned.count <= 3000, let url = URLComponents(string: cleaned),
              url.scheme?.lowercased() == "https", url.host?.lowercased() == host,
              url.user == nil, url.password == nil, url.port == nil,
              let fragment = url.percentEncodedFragment,
              let items = URLComponents(string: "?" + fragment)?.queryItems else { return nil }
        var params: [String: String] = [:]
        for item in items {
            guard params[item.name] == nil, let value = item.value else { return nil }
            params[item.name] = value
        }
        guard let key = params["key"], isKey(key) else { return nil }
        if ["/aiw", "/aiw/", "/aiw/index.html"].contains(url.percentEncodedPath) {
            guard url.queryItems == [URLQueryItem(name: "access", value: "climatecheck")],
                  params.count == 1 else { return nil }
            return fromKey(key, owner: false)
        }
        guard url.percentEncodedPath == "/aiw/academic-room.html", url.query == nil,
              Set(params.keys) == Set(["room", "key", "locator", "gateway"]),
              let room = params["room"], let uuid = UUID(uuidString: room),
              let locator = params["locator"], locator.count == 32,
              locator.range(of: #"^[a-f0-9]{32}$"#, options: .regularExpression) != nil,
              let gateway = params["gateway"],
              gateway.range(of: #"^https://[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com$"#, options: .regularExpression) != nil,
              let address = url.url else { return nil }
        return Invitation(id: uuid.uuidString.lowercased(), kind: .review, title: "Review room", address: address)
    }
}
