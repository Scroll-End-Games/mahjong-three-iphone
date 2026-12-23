// Mahjong Three for iPhone (design v2.14, section 10.5): the game's own files, unchanged, shown in Apple's own
// web view from the app itself, at the address mahjongthree://game/. Nothing is fetched from anywhere: the app
// answers every request from its own files and lets the page go nowhere else. It asks for no permission.
// What it adds to the page: the whole screen, with the room the clock and the home bar need told to the page,
// the clock's signs in a colour that shows on the look, and the silent switch and the player's own music respected.
import AVFoundation
import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
  func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    // Silent when the phone is, and beside the player's own music, never instead of it.
    try? AVAudioSession.sharedInstance().setCategory(.ambient)
    return true
  }

  func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
    let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
    configuration.delegateClass = SceneDelegate.self
    return configuration
  }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let scene = scene as? UIWindowScene else { return }
    let window = UIWindow(windowScene: scene)
    window.rootViewController = GameViewController()
    window.makeKeyAndVisible()
    self.window = window
  }
}

final class GameViewController: UIViewController, WKNavigationDelegate {
  private static let home = URL(string: "mahjongthree://game/")!

  private var web: WKWebView!
  private var lookWatch: NSKeyValueObservation?
  private var overDark = false
  private var opened = false

  override func viewDidLoad() {
    super.viewDidLoad()
    let settings = WKWebViewConfiguration()
    settings.setURLSchemeHandler(GameFiles(), forURLScheme: "mahjongthree")
    // The page's sound beside the player's own music too, where the page itself can say so (iOS 16.4 on).
    settings.userContentController.addUserScript(WKUserScript(
      source: "if (navigator.audioSession) navigator.audioSession.type = 'ambient';",
      injectionTime: .atDocumentStart, forMainFrameOnly: true))

    web = WKWebView(frame: .zero, configuration: settings)
    web.navigationDelegate = self
    web.allowsLinkPreview = false
    web.allowsBackForwardNavigationGestures = false
    // The page never scrolls or zooms as a whole; what scrolls inside it (the menu) does so by itself.
    web.scrollView.isScrollEnabled = false
    web.scrollView.bounces = false
    web.scrollView.contentInsetAdjustmentBehavior = .never
    web.isOpaque = false

    // The page fills the screen, so that its dimming does too, and keeps its own things below the clock and
    // above the home bar: the web view tells it how much room they take (env(safe-area-inset-top) and the others).
    web.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(web)
    NSLayoutConstraint.activate([
      web.topAnchor.constraint(equalTo: view.topAnchor),
      web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
    ])

    // Until the page shows, the light look's colour, also on a phone in dark mode: the game starts light.
    if let ground = UIColor(named: "Ground") { paint(ground) }
    // The page tells the colour of its look (its theme-color), also when the player turns the switch Dark look.
    lookWatch = web.observe(\.themeColor) { [weak self] _, _ in
      MainActor.assumeIsolated { self?.followLook() }
    }
  }

  // The page opens once it is on the screen, when the room of the clock and the home bar is known: it measures
  // its board as it opens.
  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    if view.window != nil { open() }
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    open()
  }

  private func open() {
    guard !opened else { return }
    opened = true
    web.load(URLRequest(url: Self.home))
  }

  // That room changed while the page was open (a call shown in the bar at the top of an older phone): the page
  // measures its board anew, as when a window changes its size, once the new room has reached it.
  override func viewSafeAreaInsetsDidChange() {
    super.viewSafeAreaInsetsDidChange()
    guard opened else { return }
    Task { [weak self] in
      try? await Task.sleep(nanoseconds: 200_000_000)
      _ = try? await self?.web.evaluateJavaScript("window.dispatchEvent(new Event('resize')); true")
    }
  }

  private func followLook() {
    guard let colour = web.themeColor else { return }
    paint(colour)
  }

  // What shows before the page has drawn in one colour with it, and the clock's signs dark over a light colour
  // and light over a dark one.
  private func paint(_ ground: UIColor) {
    view.backgroundColor = ground
    web.backgroundColor = ground
    web.scrollView.backgroundColor = ground
    var red: CGFloat = 1
    var green: CGFloat = 1
    var blue: CGFloat = 1
    ground.getRed(&red, green: &green, blue: &blue, alpha: nil)
    overDark = 0.299 * red + 0.587 * green + 0.114 * blue < 0.5
    setNeedsStatusBarAppearanceUpdate()
  }

  override var preferredStatusBarStyle: UIStatusBarStyle { overDark ? .lightContent : .darkContent }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    webView.scrollView.pinchGestureRecognizer?.isEnabled = false
  }

  // The page stays on the game's own address: any other address opens nothing.
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
    decisionHandler(action.request.url?.scheme == "mahjongthree" ? .allow : .cancel)
  }

  // The phone took the web view's memory back while the app was away: the game opens again, as kept.
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    webView.load(URLRequest(url: Self.home))
  }
}

// The game's files from the app's own folder "game", or "not found": never anything from elsewhere.
final class GameFiles: NSObject, WKURLSchemeHandler {
  private static let types = [
    "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
    "png": "image/png", "webmanifest": "application/manifest+json", "json": "application/json",
  ]

  func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
    guard let url = task.request.url else {
      task.didFailWithError(URLError(.badURL))
      return
    }
    let path = url.path.isEmpty || url.path == "/" ? "index.html" : String(url.path.dropFirst())
    var data: Data?
    let type = Self.types[(path as NSString).pathExtension]
    if url.host == "game", type != nil, !path.contains(".."), let folder = Bundle.main.resourceURL {
      data = try? Data(contentsOf: folder.appendingPathComponent("game").appendingPathComponent(path))
    }
    let headers = ["Content-Type": type ?? "text/plain", "Cache-Control": "no-store", "Content-Length": String(data?.count ?? 0)]
    let answer = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: headers)!
    task.didReceive(answer)
    task.didReceive(data ?? Data())
    task.didFinish()
  }

  func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
