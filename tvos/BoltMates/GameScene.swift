import SpriteKit

/// The whole game: the current level, the menus and what each input does.
final class GameScene: SKScene {
    /// Told whether Back should leave the app, which is only right on the title screen.
    var onTitleScreen: (Bool) -> Void = { _ in }

    private let core = GameCore()
    private let input = ControllerInput()
    private let board = BoardNode()
    private let status = StatusNode()
    private let sounds = Sounds()
    #if DEBUG
    private var timing: TimingNode?
    private var countedPresses = 0
    #endif
    private let titleLabel = SKLabelNode(fontNamed: Fonts.bold)
    private let hintLabel = SKLabelNode(fontNamed: Fonts.regular)
    private var menu: MenuNode?
    /// Draws the open menu again when controllers come and go, if its content depends on them.
    private var redrawMenu: (() -> Void)?
    private var game: GameView!
    private var active = 0
    /// The robot standing on a cracked floor, and for how long it has stood there.
    private var crack: (at: Cracking?, time: TimeInterval) = (nil, 0)
    private var lastUpdate: TimeInterval = 0
    /// How long the blinking lasers have been as they are.
    private var blinked: TimeInterval = 0
    /// How long since the belts last moved.
    private var rolled: TimeInterval = 0
    /// How long the radars have watched the same quarter.
    private var swept: TimeInterval = 0
    /// How long a robot has been destroyed for.
    private var deadFor: TimeInterval = 0
    /// How long the level has been solved for.
    private var wonFor: TimeInterval = 0

    // Launch arguments such as `-level 1 -players 2` override the stored values.
    private var wantsTwo = UserDefaults.standard.integer(forKey: "players") == 2
    /// The choice only takes effect while there are controllers enough for it.
    private var isCoop: Bool { wantsTwo && input.canPlayTwo }

    override func didMove(to view: SKView) {
        backgroundColor = Palette.background
        anchorPoint = CGPoint(x: 0.5, y: 0.5)

        titleLabel.fontSize = 52
        titleLabel.fontColor = Palette.text
        titleLabel.position.y = 440
        hintLabel.fontSize = 32
        hintLabel.fontColor = Palette.dimText
        hintLabel.position.y = -480
        status.position.y = -405
        board.position.y = 15
        hintLabel.numberOfLines = 0
        hintLabel.preferredMaxLayoutWidth = 1600
        addChild(board)
        addChild(status)
        addChild(titleLabel)
        addChild(hintLabel)

        core.loadTips(UserDefaults.standard.string(forKey: "tips") ?? "")
        game = core.load(level: UserDefaults.standard.integer(forKey: "level"))
        refresh()
        // `-level` and `-screen end` go straight there, for screenshots and testing.
        let arguments = UserDefaults.standard.volatileDomain(forName: UserDefaults.argumentDomain)
        if arguments["screen"] as? String == "end" {
            showEndScreen()
        } else if arguments["level"] != nil {
            load(level: game.index)
        } else {
            showTitleScreen()
        }

        input.onAction = { [weak self] in self?.handle($0) }
        input.onChange = { [weak self] in
            self?.refresh()
            self?.redrawMenu?()
        }
        input.onRelease = { [weak self] in self?.board.hurry() }
        input.start()
        #if DEBUG
        // Launch argument: -timing YES
        if UserDefaults.standard.bool(forKey: "timing") {
            let node = TimingNode()
            node.position = CGPoint(x: -size.width / 2 + 60, y: size.height / 2 - 60)
            addChild(node)
            timing = node
        }
        #endif
    }

    /// The core has no clock, so the countdown of a cracked floor runs here. It waits in menus.
    override func update(_ currentTime: TimeInterval) {
        let elapsed = min(currentTime - lastUpdate, 0.1)
        #if DEBUG
        timing?.frame(currentTime - lastUpdate)
        #endif
        lastUpdate = currentTime
        guard game != nil else { return }
        // Held directions step first, so that the next roll starts in the same frame.
        input.update(elapsed)
        let moving = board.advance(elapsed)
        #if DEBUG
        timing?.motion(moving)
        timing?.press(input.presses - countedPresses, from: input.source, after: input.gap)
        countedPresses = input.presses
        #endif
        mourn(elapsed)
        celebrate(elapsed)
        pulse(elapsed)
        scan(elapsed)
        convey(elapsed)
        if game.cracking != crack.at {
            crack = (game.cracking, 0)
            sounds.stop("spricka")
        }
        guard let at = game.cracking else {
            board.warn(at: nil, progress: 0)
            return
        }
        // The creaking waits in menus, like the countdown it belongs to.
        if menu != nil {
            sounds.stop("spricka")
        } else {
            if !sounds.isPlaying("spricka"), crack.time < game.crackTime - 0.1 {
                sounds.play("spricka", from: crack.time)
            }
            crack.time += elapsed
        }
        guard crack.time >= game.crackTime else {
            board.warn(at: at, progress: crack.time / game.crackTime)
            return
        }
        game = core.collapse()
        sounds.stop("spricka")
        sounds.play(game.sounds)
        refresh()
    }

    /// Runs the blinking lasers, which wait in menus.
    private func pulse(_ elapsed: TimeInterval) {
        guard game.blinkTime > 0, menu == nil, game.lost == nil, !game.solved else { return }
        blinked += elapsed
        if blinked >= game.blinkTime {
            blinked = 0
            game = core.blink()
            sounds.play(game.sounds)
            refresh()
        }
        let left = game.blinkTime - blinked
        board.warnLasers(game.lit ? 0 : max(0, 1 - left / game.blinkWarn))
    }

    /// Turns the radars, which wait in menus too.
    private func scan(_ elapsed: TimeInterval) {
        guard game.radarTime > 0 else { return }
        let running = menu == nil && game.lost == nil && !game.solved
        if running {
            swept += elapsed
            if swept >= game.radarTime {
                swept -= game.radarTime
                game = core.sweep(rolling: board.rolling(game))
                sounds.play(game.sounds)
                // Ten times a second, so only what the radars show is drawn again.
                board.turnRadars(game)
                board.echo(game.echoes)
                if game.lost != nil { refresh() }
            }
        }
        board.sweep(swept / game.radarTime)
    }

    /// Runs the conveyor belts, which wait in menus too.
    private func convey(_ elapsed: TimeInterval) {
        // A belt that has just started moves after a full interval.
        guard game.beltTime > 0 else {
            rolled = 0
            return
        }
        guard menu == nil, game.lost == nil, !game.solved else { return }
        rolled += elapsed
        guard rolled >= game.beltTime else { return }
        // What is left over counts towards the next tick, so that the things roll without a stop.
        rolled -= game.beltTime
        board.pace = game.beltTime
        game = core.tick()
        sounds.play(game.sounds)
        refresh()
        board.pace = Repeater.step
    }

    private func restartLevel() {
        sounds.stopAll()
        game = core.restart()
        board.settle()
        blinked = 0
        rolled = 0
    }

    /// Shows the lost screen once the robot's end has played out.
    private func mourn(_ elapsed: TimeInterval) {
        guard let lost = game.lost else {
            deadFor = 0
            return
        }
        guard menu == nil else { return }
        deadFor += elapsed
        let spot = lost == "radar" ? RobotNode.spotTime : 0
        if deadFor >= RobotNode.deathTime + spot { showLostMenu(lost) }
    }

    /// Stops held directions from repeating, for instance when the app goes to the background.
    func releaseInput() {
        input.releaseAll()
    }

    private func load(level: Int) {
        sounds.stopAll()
        game = core.load(level: level)
        blinked = 0
        rolled = 0
        swept = 0
        UserDefaults.standard.set(game.index, forKey: "level")
        UserDefaults.standard.set(true, forKey: "started")
        active = 0
        closeMenu()
        refresh()
    }

    private func refresh() {
        guard game != nil else { return }
        // Setting a label draws it anew, even with the same text.
        let title = "\(game.index + 1). \(game.name)"
        if titleLabel.text != title { titleLabel.text = title }
        // A tip for a new player takes the place of the level's hint while it shows.
        let tip = core.tip(active: active, coop: isCoop, device: device)
        let seen = tip.seen.joined(separator: ",")
        if UserDefaults.standard.string(forKey: "tips") != seen { UserDefaults.standard.set(seen, forKey: "tips") }
        let hint = tip.text ?? game.hint
        if hintLabel.text != hint {
            hintLabel.fontColor = tip.text == nil ? Palette.dimText : Palette.confetti
            hintLabel.text = hint
        }
        board.show(game, active: isCoop ? [0, 1] : [active], fitting: CGSize(width: 1720, height: 720))
        status.show(game.robots, active: isCoop ? nil : active)
    }

    private func handle(_ action: InputAction) {
        if let menu {
            handleInMenu(menu, action)
            return
        }
        // Solo, every device steers the active robot. With two players, each steers their own.
        let robot = { (player: Int) in self.isCoop ? player : self.active }
        switch action {
        case let .direction(player, direction, first):
            #if DEBUG
            let started = CACurrentMediaTime()
            defer { timing?.step(CACurrentMediaTime() - started) }
            #endif
            // Rolls until the repeat takes over, so that holding carries on without a stop.
            if first { board.pace = Repeater.hold }
            game = core.steer(robot: robot(player), direction)
            sounds.play(game.sounds)
        case let .use(player):
            game = core.use(robot: robot(player))
            sounds.play(game.sounds)
        case .switchRobot:
            if !isCoop {
                active = 1 - active
                core.switched()
            }
        case .back:
            return
        case .restart:
            restartLevel()
        case .menu:
            showPauseMenu()
            return
        }
        refresh()
        board.pace = Repeater.step
    }

    /// Asks what to do next once the robots have celebrated.
    private func celebrate(_ elapsed: TimeInterval) {
        guard game.solved else {
            wonFor = 0
            return
        }
        guard menu == nil else { return }
        wonFor += elapsed
        if wonFor >= RobotNode.winTime { showWinMenu() }
    }

    private func showLostMenu(_ cause: String) {
        let again: () -> Void = { [weak self] in
            guard let self else { return }
            self.restartLevel()
            self.closeMenu()
            self.refresh()
        }
        open(MenuNode(
            title: cause == "fire" ? "Roboten brann upp!" : cause == "laser" ? "Lasern träffade!"
                : cause == "radar" ? "Radarn upptäckte er!" : "Golvet gav vika!",
            items: [MenuNode.Item(title: "Börja om", choose: again)],
            footer: "", size: size, back: again
        ))
    }

    private func handleInMenu(_ menu: MenuNode, _ action: InputAction) {
        switch action {
        case let .direction(_, direction, _):
            menu.moveFocus(direction)
        case .use:
            menu.choose()
        case .menu, .back:
            menu.back?()
        case .switchRobot, .restart:
            break
        }
    }

    private func playersItem(redraw: @escaping () -> Void) -> MenuNode.Item {
        MenuNode.Item(title: "Spelare: \(wantsTwo ? 2 : 1)") { [weak self] in
            guard let self else { return }
            self.wantsTwo.toggle()
            UserDefaults.standard.set(self.wantsTwo ? 2 : 1, forKey: "players")
            self.refresh()
            redraw()
        }
    }

    private func soundItem(redraw: @escaping () -> Void) -> MenuNode.Item {
        MenuNode.Item(title: "Ljud: \(sounds.enabled ? "på" : "av")") { [weak self] in
            self?.sounds.enabled.toggle()
            redraw()
        }
    }

    private func showTitleScreen(focus: Int = 0) {
        let level = game.index
        var items: [MenuNode.Item] = []
        if UserDefaults.standard.bool(forKey: "started") {
            items.append(MenuNode.Item(title: "Fortsätt: bana \(level + 1)") { [weak self] in self?.load(level: level) })
            items.append(MenuNode.Item(title: "Nytt spel") { [weak self] in self?.load(level: 0) })
        } else {
            items.append(MenuNode.Item(title: "Spela") { [weak self] in self?.load(level: 0) })
        }
        items.append(MenuNode.Item(title: "Välj bana") { [weak self] in
            self?.showLevelSelect(fromTitle: true)
        })
        if input.canPlayTwo {
            let playersIndex = items.count
            items.append(playersItem { [weak self] in self?.showTitleScreen(focus: playersIndex) })
        }
        let soundIndex = items.count
        items.append(soundItem { [weak self] in self?.showTitleScreen(focus: soundIndex) })
        let helpIndex = items.count
        items.append(helpItem { [weak self] in self?.showTitleScreen(focus: helpIndex) })
        open(MenuNode(
            title: "Bolt Mates", items: items, focus: focus, footer: controlsHelp, size: size,
            full: true, text: "Två små robotar. En nedstängd fabrik."
        ), isTitle: true)
        redrawMenu = { [weak self] in self?.showTitleScreen(focus: self?.menu?.focus ?? 0) }
    }

    private func showLevelSelect(fromTitle: Bool) {
        let back: () -> Void = { [weak self] in
            if fromTitle { self?.showTitleScreen() } else { self?.showPauseMenu() }
        }
        var items = core.levelNames.enumerated().map { i, name in
            MenuNode.Item(title: "Bana \(i + 1): \(name)") { [weak self] in self?.load(level: i) }
        }
        items.append(MenuNode.Item(title: "Tillbaka", choose: back))
        open(MenuNode(
            title: "Välj bana", items: items, focus: min(game.index, items.count - 1),
            footer: "", size: size, back: back
        ))
    }

    private func showPauseMenu(focus: Int = 0) {
        let resume: () -> Void = { [weak self] in self?.closeMenu() }
        var items = [
            MenuNode.Item(title: "Fortsätt", choose: resume),
            MenuNode.Item(title: "Börja om") { [weak self] in
                guard let self else { return }
                self.restartLevel()
                self.closeMenu()
                self.refresh()
            },
            MenuNode.Item(title: "Välj bana") { [weak self] in self?.showLevelSelect(fromTitle: false) },
        ]
        let helpIndex = items.count
        items.append(helpItem { [weak self] in self?.showPauseMenu(focus: helpIndex) })
        if input.canPlayTwo {
            let playersIndex = items.count
            items.append(playersItem { [weak self] in self?.showPauseMenu(focus: playersIndex) })
        }
        let soundIndex = items.count
        items.append(soundItem { [weak self] in self?.showPauseMenu(focus: soundIndex) })
        items.append(MenuNode.Item(title: "Till startskärmen") { [weak self] in self?.showTitleScreen() })
        open(MenuNode(title: "Paus", items: items, focus: focus, footer: controlsHelp, size: size, back: resume))
        redrawMenu = { [weak self] in self?.showPauseMenu(focus: self?.menu?.focus ?? 0) }
    }

    private func showWinMenu() {
        let next = game.index + 1
        let level = game.index
        guard next < core.levelNames.count else {
            showEndScreen()
            return
        }
        open(MenuNode(
            title: "Utgången nådd!",
            items: [
                MenuNode.Item(title: "Nästa bana") { [weak self] in self?.load(level: next) },
                MenuNode.Item(title: "Spela banan igen") { [weak self] in self?.load(level: level) },
            ],
            footer: "",
            size: size
        ))
    }

    /// After the last level. The next visit to the title screen starts from the beginning.
    private func showEndScreen() {
        UserDefaults.standard.set(false, forKey: "started")
        UserDefaults.standard.set(0, forKey: "level")
        game = core.load(level: 0)
        refresh()
        open(MenuNode(
            title: "Fabriken är igång!",
            items: [
                MenuNode.Item(title: "Till startskärmen") { [weak self] in self?.showTitleScreen() },
                MenuNode.Item(title: "Välj bana") { [weak self] in self?.showLevelSelect(fromTitle: true) },
            ],
            footer: "",
            size: size,
            full: true,
            text: "Ni klarade alla \(core.levelNames.count) banorna. Tack för att ni spelade – fler banor kommer."
        ))
    }

    private var device: String { input.hasGamepad ? "gamepad" : "remote" }

    private func helpItem(back: @escaping () -> Void) -> MenuNode.Item {
        MenuNode.Item(title: "Så spelar man") { [weak self] in self?.showHelp(back: back) }
    }

    private func showHelp(back: @escaping () -> Void) {
        open(MenuNode(
            title: "Så spelar man",
            items: [
                MenuNode.Item(title: "Tillbaka", choose: back),
                MenuNode.Item(title: "Visa tipsen igen") { [weak self] in
                    self?.core.loadTips("")
                    self?.refresh()
                    back()
                },
            ],
            footer: "", size: size, lines: core.help(device: device), back: back
        ))
        redrawMenu = { [weak self] in self?.showHelp(back: back) }
    }

    private var controlsHelp: String {
        input.hasGamepad
            ? "A: Använd    X/Y: Byt robot    View: Börja om"
            : "Mitten: Använd    Spela/Paus: Byt robot    Bakåt: Meny"
    }

    private func open(_ node: MenuNode, isTitle: Bool = false) {
        closeMenu()
        onTitleScreen(isTitle)
        input.releaseAll() // a held direction must not keep walking through the menu
        node.zPosition = 10
        menu = node
        addChild(node)
    }

    private func closeMenu() {
        onTitleScreen(false)
        menu?.removeFromParent()
        menu = nil
        redrawMenu = nil
    }
}
