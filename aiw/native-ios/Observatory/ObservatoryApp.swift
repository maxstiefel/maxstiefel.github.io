import SafariServices
import Security
import SwiftUI

private enum SavedAccess {
    enum StorageError: Error { case keychain(OSStatus) }

    static func query(_ account: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "org.maxstiefel.aiw.observatory",
         kSecAttrAccount as String: account]
    }

    static func read(_ account: String) throws -> Data? {
        var request = query(account)
        request[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data else { throw StorageError.keychain(status) }
        return data
    }

    static func store(_ data: Data, in account: String) throws {
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        let item = query(account)
        var status = SecItemUpdate(item as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(item.merging(attributes) { _, next in next } as CFDictionary, nil)
        }
        if status != errSecSuccess { throw StorageError.keychain(status) }
    }

    static func load() throws -> [Invitation] {
        if let saved = try read("invitations") {
            return try JSONDecoder().decode([Invitation].self, from: saved)
        }
        // Preserve the owner's explicitly saved key from the first native build.
        guard let data = try read("owner"), let key = String(data: data, encoding: .utf8),
              let invitation = Invitation.fromKey(key, owner: true) else { return [] }
        try save([invitation])
        return [invitation]
    }

    static func save(_ rooms: [Invitation]) throws {
        try store(JSONEncoder().encode(rooms), in: "invitations")
        let status = SecItemDelete(query("owner") as CFDictionary)
        if status != errSecSuccess && status != errSecItemNotFound { throw StorageError.keychain(status) }
    }
}

private struct Browser: UIViewControllerRepresentable {
    let url: URL
    @Environment(\.dismiss) private var dismiss

    init(url: URL) { self.url = url }
    final class Coordinator: NSObject, SFSafariViewControllerDelegate {
        let close: () -> Void
        init(close: @escaping () -> Void) { self.close = close }
        func safariViewControllerDidFinish(_ controller: SFSafariViewController) { close() }
    }
    func makeCoordinator() -> Coordinator { Coordinator { dismiss() } }
    func makeUIViewController(context: Context) -> SFSafariViewController {
        let controller = SFSafariViewController(url: url)
        controller.delegate = context.coordinator
        controller.preferredControlTintColor = UIColor(red: 0.09, green: 0.29, blue: 0.25, alpha: 1)
        return controller
    }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}

private enum AccessMethod: String, CaseIterable, Identifiable {
    case invitation = "Invitation link", climate = "ClimateCheck key", owner = "Owner key"
    var id: Self { self }
}

private struct AddWorkspace: View {
    @Environment(\.dismiss) private var dismiss
    @State private var method = AccessMethod.invitation
    @State private var secret = ""
    @State private var name = ""
    @State private var message = ""
    let accept: (Invitation) throws -> Void

    private func submit() {
        let result: Invitation?
        switch method {
        case .invitation: result = Invitation.fromLink(secret)
        case .climate: result = Invitation.fromKey(secret, owner: false)
        case .owner: result = Invitation.fromKey(secret, owner: true)
        }
        guard var item = result else {
            message = method == .invitation
                ? "Paste the complete ClimateCheck or review invitation your colleague sent you."
                : "Enter the 43-character access key for this workspace."
            return
        }
        let title = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if !title.isEmpty { item.title = String(title.prefix(100)) }
        do { try accept(item); dismiss() }
        catch { message = "The iPhone could not save this workspace. Unlock the device and try again." }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Open with", selection: $method) {
                        ForEach(AccessMethod.allCases) { Text($0.rawValue).tag($0) }
                    }
                    SecureField(method == .invitation ? "Invitation link" : "Access key", text: $secret)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.asciiCapable)
                        .privacySensitive()
                    PasteButton(payloadType: String.self) { strings in
                        if let first = strings.first { secret = first; message = "" }
                    }
                } header: { Text("Access") } footer: {
                    Text(method == .invitation ? "Use the full link from your invitation, including the part after #." : "Use the access key supplied for this workspace.")
                }
                Section("Name on this device") {
                    TextField("Optional name, such as Flood review", text: $name)
                }
                if !message.isEmpty { Text(message).foregroundStyle(.red).accessibilityLabel(message) }
            }
            .navigationTitle("Add workspace")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", action: submit).disabled(secret.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
            .onChange(of: method) { _ in secret = ""; message = "" }
        }
    }
}

private struct ObservatoryHome: View {
    @State private var rooms: [Invitation] = []
    @State private var page: Invitation?
    @State private var adding = false
    @State private var loaded = false
    @State private var storageAvailable = false
    @State private var message = ""
    private let green = Color(red: 0.10, green: 0.33, blue: 0.27)

    private func load() {
        do { rooms = try SavedAccess.load(); message = ""; storageAvailable = true }
        catch { message = "Unlock this device, then reload your saved workspaces."; storageAvailable = false }
    }

    private func save(_ next: [Invitation]) throws {
        try SavedAccess.save(next)
        rooms = next
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if rooms.isEmpty {
                        Label("Add the invitation for your model or article to begin.", systemImage: "envelope.open")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(rooms) { room in
                        Button {
                            page = room
                        } label: {
                            HStack(spacing: 14) {
                                Image(systemName: room.kind == .review ? "text.bubble" : room.kind == .owner ? "lock" : "globe.americas")
                                    .frame(width: 24)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(room.title).foregroundStyle(.primary)
                                    if room.title != room.kind.name { Text(room.kind.name).font(.caption).foregroundStyle(.secondary) }
                                }
                                Spacer()
                                Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                            }
                            .padding(.vertical, 5)
                        }
                        .swipeActions {
                            Button("Forget", role: .destructive) {
                                do { try save(rooms.filter { $0.id != room.id }) }
                                catch { message = "The saved workspace could not be removed. Try again." }
                            }
                        }
                    }
                } header: { Text("My workspaces") }
                if !message.isEmpty {
                    Section { Text(message).foregroundStyle(.red); Button("Reload", action: load) }
                }
                Section {
                    Button { adding = true } label: { Label("Add workspace", systemImage: "plus.circle.fill") }
                        .disabled(!storageAvailable)
                } footer: {
                    Text("Invitations are saved in the Keychain on this device. Swipe a workspace to forget it.")
                }
            }
            .navigationTitle("Observatory")
        }
        .tint(green)
        .onAppear {
            guard !loaded else { return }
            loaded = true
            load()
        }
        .sheet(isPresented: $adding) {
            AddWorkspace { item in
                var next = rooms.filter { $0.id != item.id }
                next.append(item)
                try save(next)
            }
        }
        .fullScreenCover(item: $page) { room in
            if room.kind == .owner { OwnerWindows(url: room.address).ignoresSafeArea() }
            else { Browser(url: room.address).ignoresSafeArea() } }
    }
}

@main
struct ObservatoryApp: App {
    var body: some Scene { WindowGroup { ObservatoryHome() } }
}
