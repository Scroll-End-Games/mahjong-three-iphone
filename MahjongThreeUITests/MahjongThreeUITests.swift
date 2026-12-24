// Plays the game on the iPhone that exists only on GitHub's Mac (design v2.14, section 10.5), through the real
// screen, tap by tap as a finger does, and takes the pictures the owner looks at. It knows of the game only what
// a screen reader is told: the name of each tile and button, where it lies, and whether a tile is covered.
// This program is never part of the app. make-ios.mjs holds its words against the game's own (texts.js, tiles.js).
import XCTest

final class MahjongThreeUITests: XCTestCase {
  private enum Words {
    static let play = "Play"
    static let nextStage = "Next stage"
    static let tryAgain = "Try again"
    static let undo = "Undo"
    static let menu = "Menu"
    static let privacy = "Privacy"
    static let darkLook = "Dark look"
    static let stage = "Stage"
  }

  private static let pictures: Set<String> = ["leaf", "sun", "moon", "drop", "flower", "fish", "bird", "mountain", "wave", "key", "bell", "anchor", "mushroom", "clover"]

  // A button on the screen: its name, its place, and whether it can be used (a covered tile cannot).
  private struct Button {
    let name: String
    let frame: CGRect
    let open: Bool

    func lies(at other: Button) -> Bool {
      name == other.name && abs(frame.midX - other.frame.midX) < 2 && abs(frame.midY - other.frame.midY) < 2
    }
  }

  @MainActor
  func testAStageIsPlayedAndTheGameIsKept() throws {
    continueAfterFailure = false
    let app = XCUIApplication()
    app.launch()
    waitFor(Words.play, in: app)
    pause(1)
    photograph("1-how-to-play")
    try press(Words.play, in: app)
    pause(2)
    photograph("2-stage-1")
    try nothingLiesUnderTheEdges(of: app)

    try playToTheEnd(in: app)
    pause(2)
    photograph("4-stage-cleared")
    try press(Words.nextStage, in: app)
    waitFor(Words.stage + " 2", in: app)
    pause(2)
    for _ in 1...2 {
      let tiles = try look(at: app)
      let choice = best(of: tiles.board, tray: tiles.tray)
      let next = try XCTUnwrap(choice, "stage 2 shows no free tile")
      tap(next.frame, in: app)
      pause(1)
    }

    try press(Words.menu, in: app)
    pause(1)
    photograph("5-menu")
    // The row Privacy is there from version 1.0.0 on.
    let rows = try buttons(in: app)
    if rows.contains(where: { $0.name == Words.privacy }) {
      try press(Words.privacy, in: app)
      pause(1)
      photograph("6-privacy")
    }
    try press(Words.darkLook, in: app)
    pause(1)
    try press(Words.menu, in: app)
    pause(2)
    photograph("7-dark-look")

    let before = try look(at: app)
    app.terminate()
    app.launch()
    waitFor(Words.stage + " 2", in: app)
    pause(3)
    photograph("8-opened-again")
    let after = try look(at: app)
    XCTAssertEqual(after.board.map(\.name).sorted(), before.board.map(\.name).sorted(), "the board is not the one that was left")
    XCTAssertEqual(after.tray.map(\.name).sorted(), before.tray.map(\.name).sorted(), "the tray is not the one that was left")
    XCTAssertEqual(before.tray.count, 2, "two tiles were taken in stage 2")
    // And each at its place: a page that measured its board before it knew the room of the clock and the home bar
    // showed the right tiles beside their places (seen in run 3, 24 December 2026).
    for tile in before.board + before.tray {
      XCTAssertTrue((after.board + after.tray).contains { $0.lies(at: tile) }, "\(tile.name) does not lie where it lay, at \(tile.frame)")
    }
  }

  // Takes one free tile after the other until the stage is cleared. A full tray is tried again, as a player would.
  @MainActor
  private func playToTheEnd(in app: XCUIApplication) throws {
    var taken = 0
    var last: Button?
    var stuck: [Button] = [] // tapped, and still lying there: passed over until another tile has moved
    for _ in 1...300 {
      let seen = try buttons(in: app)
      if seen.contains(where: { $0.name == Words.nextStage }) { return }
      if seen.contains(where: { $0.name == Words.tryAgain }) {
        photograph("tray-full-after-\(taken)")
        try press(Words.tryAgain, in: app)
        pause(2)
        last = nil
        stuck = []
        continue
      }
      let tiles = try sort(seen)
      if let last {
        if tiles.board.contains(where: { $0.lies(at: last) }) { stuck.append(last) } else { stuck = []; taken += 1 }
        if taken == 10, stuck.isEmpty { photograph("3-in-play") }
      }
      last = best(of: tiles.board.filter { tile in !stuck.contains { $0.lies(at: tile) } }, tray: tiles.tray)
      if let last { tap(last.frame, in: app) }
      pause(0.8)
    }
    XCTFail("stage 1 was not cleared in 300 looks at the screen")
  }

  // The free tile to take next: one that completes three the same with what is free and in the tray, or else
  // the one that lies over the most covered tiles. Played so, stage 1 is won in 999 deals of 1000.
  private func best(of board: [Button], tray: [Button]) -> Button? {
    let free = board.filter(\.open)
    let covered = board.filter { !$0.open }
    func worth(_ tile: Button) -> Int {
      let have = tray.filter { $0.name == tile.name }.count
      let near = free.filter { $0.name == tile.name }.count
      let under = covered.filter {
        abs($0.frame.midX - tile.frame.midX) < 0.7 * tile.frame.width && abs($0.frame.midY - tile.frame.midY) < 0.7 * tile.frame.height
      }.count
      return (have + near >= 3 ? 100 + 10 * have : 3 * have) + 2 * under
    }
    return free.max { worth($0) < worth($1) }
  }

  // The tiles on the screen now: those on the board, and those in the tray, which lies right over the helpers.
  @MainActor
  private func look(at app: XCUIApplication) throws -> (board: [Button], tray: [Button]) {
    let seen = try buttons(in: app)
    return try sort(seen)
  }

  private func sort(_ seen: [Button]) throws -> (board: [Button], tray: [Button]) {
    let helper = try XCTUnwrap(seen.first { $0.name.hasPrefix(Words.undo) }, "the helpers are not on the screen")
    let tiles = seen.filter { Self.pictures.contains($0.name) }
    let line = helper.frame.minY - 80
    return (tiles.filter { $0.frame.midY < line }, tiles.filter { $0.frame.midY >= line })
  }

  // Every button and switch of the page, read in one go.
  @MainActor
  private func buttons(in app: XCUIApplication) throws -> [Button] {
    var found: [Button] = []
    let page = try app.webViews.firstMatch.snapshot()
    var rest: [XCUIElementSnapshot] = [page]
    while let one = rest.popLast() {
      if [.button, .switch, .toggle, .checkBox].contains(one.elementType) {
        found.append(Button(name: one.label, frame: one.frame, open: one.isEnabled))
      }
      rest.append(contentsOf: one.children)
    }
    return found
  }

  // Nothing to tap lies behind the clock or the home bar. A phone with a home bar is more than twice as high as
  // wide; its clock takes 44 points or more and its home bar 34, an older phone's clock 20.
  @MainActor
  private func nothingLiesUnderTheEdges(of app: XCUIApplication) throws {
    let screen = app.frame
    let homeBar = screen.height > 2 * screen.width
    let highest: CGFloat = homeBar ? 44 : 20
    let lowest = screen.height - (homeBar ? 34 : 0)
    for button in try buttons(in: app) where button.frame.width > 0 {
      XCTAssertGreaterThanOrEqual(button.frame.minY, highest, "\"\(button.name)\" lies behind the clock")
      XCTAssertLessThanOrEqual(button.frame.maxY, lowest + 0.5, "\"\(button.name)\" lies behind the home bar")
    }
  }

  @MainActor
  private func press(_ name: String, in app: XCUIApplication) throws {
    let seen = try buttons(in: app)
    let button = try XCTUnwrap(seen.first { $0.name == name }, "there is no \"\(name)\" on the screen")
    tap(button.frame, in: app)
  }

  // A touch of the screen in the middle of a place.
  @MainActor
  private func tap(_ frame: CGRect, in app: XCUIApplication) {
    app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: frame.midX, dy: frame.midY)).tap()
  }

  @MainActor
  private func waitFor(_ words: String, in app: XCUIApplication) {
    let there = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", words)).firstMatch
    let came = there.waitForExistence(timeout: 90)
    XCTAssertTrue(came, "\"\(words)\" did not come on the screen")
  }

  @MainActor
  private func photograph(_ name: String) {
    let picture = XCTAttachment(data: XCUIScreen.main.screenshot().pngRepresentation, uniformTypeIdentifier: "public.png")
    picture.name = name
    picture.lifetime = .keepAlways
    add(picture)
  }

  private func pause(_ seconds: TimeInterval) {
    Thread.sleep(forTimeInterval: seconds)
  }
}
