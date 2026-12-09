import SwiftUI
import WebKit

private final class PreviewBridge: NSObject, WKScriptMessageHandler {
    weak var host: OwnerWindowController?
    init(_ host: OwnerWindowController) { self.host = host }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        host?.previewAction(message)
    }
}

/// The owner and each practice preview keep an independent browsing context.
struct OwnerWindows: UIViewControllerRepresentable {
    let url: URL
    @Environment(\.dismiss) private var dismiss
    func makeUIViewController(context: Context) -> OwnerWindowController {
        OwnerWindowController(url: url, finish: { dismiss() })
    }
    func updateUIViewController(_ controller: OwnerWindowController, context: Context) {}
}

final class OwnerWindowController: UIViewController, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    private let initial: URL
    private let finish: () -> Void
    private let container = UIView()
    private let menu = UIButton(type: .system)
    private var pages: [WKWebView] = []
    private weak var current: WKWebView?
    private var observers: [ObjectIdentifier: NSKeyValueObservation] = [:]
    private var transfers: [ObjectIdentifier: URL] = [:]

    init(url: URL, finish: @escaping () -> Void) {
        initial = url
        self.finish = finish
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("Unsupported initializer") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let done = UIButton(type: .system)
        done.setTitle("Done", for: .normal)
        done.addAction(UIAction { [weak self] _ in self?.finish() }, for: .touchUpInside)
        menu.showsMenuAsPrimaryAction = true
        menu.accessibilityLabel = "Observatory windows"
        let bar = UIStackView(arrangedSubviews: [done, UIView(), menu])
        bar.isLayoutMarginsRelativeArrangement = true
        bar.directionalLayoutMargins = .init(top: 0, leading: 16, bottom: 0, trailing: 16)
        let stack = UIStackView(arrangedSubviews: [bar, container])
        stack.axis = .vertical
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            stack.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bar.heightAnchor.constraint(equalToConstant: 44)
        ])
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(PreviewBridge(self), name: "observatoryPreview")
        newPage(configuration).load(URLRequest(url: initial))
    }

    private func newPage(_ configuration: WKWebViewConfiguration) -> WKWebView {
        let page = WKWebView(frame: container.bounds, configuration: configuration)
        page.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        page.uiDelegate = self
        page.navigationDelegate = self
        page.allowsBackForwardNavigationGestures = true
        pages.append(page)
        container.addSubview(page)
        observers[ObjectIdentifier(page)] = page.observe(\.title, options: [.new]) { [weak self] _, _ in
            self?.updateMenu()
        }
        show(page)
        return page
    }

    private func show(_ page: WKWebView) {
        current = page
        pages.forEach { $0.isHidden = $0 !== page }
        updateMenu()
    }

    private func closePage(_ page: WKWebView) {
        guard page !== pages.first else { return }
        observers.removeValue(forKey: ObjectIdentifier(page))
        pages.removeAll { $0 === page }
        page.removeFromSuperview()
        if let owner = pages.first { show(owner) }
    }

    private func updateMenu() {
        menu.setTitle("Windows (\(pages.count)) ▾", for: .normal)
        let windows = pages.enumerated().map { index, page in
            UIAction(title: index == 0 ? "Owner workspace" : page.title ?? "Preview \(index)",
                     state: page === current ? .on : .off) { [weak self, weak page] _ in
                if let page { self?.show(page) }
            }
        }
        var actions = [UIAction(title: "Reload window") { [weak self] _ in self?.current?.reload() }]
        if current !== pages.first {
            actions.append(UIAction(title: "Close this preview") { [weak self] _ in
                if let page = self?.current { self?.closePage(page) }
            })
        }
        menu.menu = UIMenu(children: [UIMenu(options: .displayInline, children: windows),
                                       UIMenu(options: .displayInline, children: actions)])
    }

    private func inWorkspace(_ url: URL) -> Bool {
        url.scheme == "https" && url.host == "maxstiefel.github.io" && url.port == nil && (url.path == "/aiw" || url.path.hasPrefix("/aiw/"))
    }

    fileprivate func previewAction(_ message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let view = message.webView,
              let origin = message.frameInfo.request.url, inWorkspace(origin),
              let body = message.body as? [String: Any] else { return }
        if view === pages.first, ["/aiw", "/aiw/", "/aiw/index.html"].contains(origin.path),
           let target = body["open"] as? String, let url = URL(string: target), inWorkspace(url),
           url.path == "/aiw/preview-window.html", url.user == nil, url.password == nil {
            let configuration = WKWebViewConfiguration()
            configuration.websiteDataStore = .nonPersistent()
            configuration.userContentController.add(PreviewBridge(self), name: "observatoryPreview")
            newPage(configuration).load(URLRequest(url: url))
        } else if (body["close"] as? Bool) == true, origin.path == "/aiw/preview-window.html" {
            closePage(view)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = action.request.url,
              inWorkspace(url) || url.scheme == "blob" || url.scheme == "about" else { return nil }
        return newPage(configuration)
    }
    func webViewDidClose(_ webView: WKWebView) { closePage(webView) }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload { decisionHandler(.download); return }
        if inWorkspace(url) || ["about", "blob", "data"].contains(url.scheme ?? "") {
            decisionHandler(.allow)
        } else {
            if action.navigationType == .linkActivated && ["https", "http", "mailto"].contains(url.scheme ?? "") {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
            let name = (suggestedFilename as NSString).lastPathComponent
            let file = folder.appendingPathComponent(["", ".", ".."].contains(name) ? "Download" : name)
            transfers[ObjectIdentifier(download)] = file
            completionHandler(file)
        } catch { completionHandler(nil) }
    }
    func downloadDidFinish(_ download: WKDownload) {
        guard let file = transfers.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = menu
        sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
        present(sheet, animated: true)
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let file = transfers.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let sheet = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        sheet.addAction(UIAlertAction(title: "Continue", style: .default) { _ in completionHandler(true) })
        present(sheet, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let sheet = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        sheet.addTextField { $0.text = defaultText }
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        sheet.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(sheet.textFields?.first?.text) })
        present(sheet, animated: true)
    }
}
