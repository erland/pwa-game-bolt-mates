import GameController
import QuartzCore

/// Turns game controllers and the Siri Remote into `InputAction`s.
///
/// The first gamepad is player 1 and the second player 2. A Siri Remote takes the next free
/// place, so one gamepad plus the remote is enough for two players.
final class ControllerInput {
    var onAction: (InputAction) -> Void = { _ in }
    /// Called when controllers come and go.
    var onChange: () -> Void = {}
    /// Called when a held direction has been let go.
    var onRelease: () -> Void = {}

    private let repeater = Repeater()
    private var held: [String: Bool] = [:]
    /// How many times a direction has been pressed; for the timing display.
    private(set) var presses = 0
    /// Which kind of control last pressed a direction, and how long it had just been let go.
    private(set) var source = "-"
    private(set) var gap: TimeInterval?
    private var releasedAt: [String: TimeInterval] = [:]
    /// Where each player's stick points.
    private var sticks: [Int: Direction] = [:]
    private var observers: [NSObjectProtocol] = []

    private(set) var hasGamepad = false
    /// Two players need a controller each; the Siri Remote counts as one.
    private(set) var canPlayTwo = false

    func start() {
        repeater.onRelease = { [weak self] in self?.onRelease() }
        let center = NotificationCenter.default
        for name in [Notification.Name.GCControllerDidConnect, .GCControllerDidDisconnect] {
            observers.append(center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.configure()
            })
        }
        configure()
    }

    deinit {
        observers.forEach(NotificationCenter.default.removeObserver)
    }

    func releaseAll() {
        repeater.releaseAll()
        held.removeAll()
        sticks.removeAll()
        releasedAt.removeAll()
    }

    /// Called every frame, to repeat held directions.
    func update(_ elapsed: TimeInterval) {
        repeater.update(elapsed)
    }

    private func configure() {
        releaseAll()
        let controllers = GCController.controllers()
        let gamepads = controllers.filter { $0.extendedGamepad != nil }
        let remotes = controllers.filter { $0.extendedGamepad == nil && $0.microGamepad != nil }
        hasGamepad = !gamepads.isEmpty
        canPlayTwo = gamepads.count + remotes.count >= 2

        for (number, controller) in gamepads.prefix(2).enumerated() {
            controller.playerIndex = number == 0 ? .index1 : .index2
            bind(controller.extendedGamepad!, player: number)
        }
        for controller in remotes {
            bindRemote(controller, player: min(gamepads.count, 1))
        }
        onChange()
    }

    private func bind(_ pad: GCExtendedGamepad, player: Int) {
        let update = { [weak self, weak pad] in
            guard let self, let pad else { return }
            let stick = Self.direction(
                x: pad.leftThumbstick.xAxis.value, y: pad.leftThumbstick.yAxis.value,
                held: self.sticks[player]
            )
            self.sticks[player] = stick
            let buttons: [(Direction, GCControllerButtonInput)] = [
                (.up, pad.dpad.up), (.down, pad.dpad.down), (.left, pad.dpad.left), (.right, pad.dpad.right),
            ]
            for (direction, button) in buttons {
                self.setDirection(
                    direction, held: button.isPressed || stick == direction, player: player,
                    from: button.isPressed ? "styrkors" : "spak"
                )
            }
        }
        pad.dpad.valueChangedHandler = { _, _, _ in update() }
        pad.leftThumbstick.valueChangedHandler = { _, _, _ in update() }

        onPress(pad.buttonA) { [weak self] in self?.onAction(.use(player: player)) }
        onPress(pad.buttonB) { [weak self] in self?.onAction(.back) }
        for button in [pad.buttonX, pad.buttonY, pad.leftShoulder, pad.rightShoulder] {
            onPress(button) { [weak self] in self?.onAction(.switchRobot) }
        }
        if let view = pad.buttonOptions {
            onPress(view) { [weak self] in self?.onAction(.restart) }
        }
        onPress(pad.buttonMenu) { [weak self] in self?.onAction(.menu) }
    }

    /// Siri Remote: click an edge to walk, click the middle for "Använd", Play/Pause switches
    /// robot and Back opens the menu. Merely touching the surface does nothing.
    private func bindRemote(_ controller: GCController, player: Int) {
        guard let remote = controller.microGamepad else { return }
        remote.reportsAbsoluteDpadValues = true
        remote.allowsRotation = false

        let profile = controller.physicalInputProfile
        if let ring = profile.dpads[GCInputDirectionalCardinalDpad] {
            // Second generation and later: the clickpad ring is its own set of buttons.
            let buttons: [(Direction, GCControllerButtonInput)] = [
                (.up, ring.up), (.down, ring.down), (.left, ring.left), (.right, ring.right),
            ]
            for (direction, button) in buttons {
                button.pressedChangedHandler = { [weak self] _, _, pressed in
                    self?.setDirection(direction, held: pressed, player: player, from: "fjärr")
                }
            }
            let middle = profile.buttons[GCInputDirectionalCenterButton] ?? remote.buttonA
            onPress(middle) { [weak self] in self?.onAction(.use(player: player)) }
        } else {
            // First generation: one click for the whole surface, so look at where the finger is.
            var walking: Direction?
            remote.buttonA.pressedChangedHandler = { [weak self, weak remote] _, _, pressed in
                guard let self, let remote else { return }
                if pressed {
                    walking = Self.direction(x: remote.dpad.xAxis.value, y: remote.dpad.yAxis.value)
                    if let walking {
                        self.setDirection(walking, held: true, player: player, from: "fjärr")
                    } else {
                        self.onAction(.use(player: player))
                    }
                } else if let direction = walking {
                    walking = nil
                    self.setDirection(direction, held: false, player: player, from: "fjärr")
                }
            }
        }

        onPress(remote.buttonX) { [weak self] in self?.onAction(.switchRobot) }
        onPress(remote.buttonMenu) { [weak self] in self?.onAction(.menu) }
    }

    private func onPress(_ button: GCControllerButtonInput, _ fire: @escaping () -> Void) {
        button.pressedChangedHandler = { _, _, pressed in
            if pressed { fire() }
        }
    }

    private func setDirection(_ direction: Direction, held isHeld: Bool, player: Int, from control: String) {
        let id = "\(player):\(direction.rawValue)"
        guard (held[id] ?? false) != isHeld else { return }
        held[id] = isHeld
        if isHeld {
            presses += 1
            source = control
            let since = releasedAt[id].map { CACurrentMediaTime() - $0 }
            gap = since.flatMap { $0 < 0.5 ? $0 : nil }
            repeater.press(id) { [weak self] first in
                self?.onAction(.direction(player: player, direction, first: first))
            }
        } else {
            releasedAt[id] = CACurrentMediaTime()
            repeater.release(id)
        }
    }

    /// Nil near the centre. In GameController, positive y is up. A direction once taken is kept
    /// until the stick is clearly elsewhere, so that a trembling thumb does not start the repeat over.
    private static func direction(x: Float, y: Float, held: Direction? = nil) -> Direction? {
        let size = max(abs(x), abs(y))
        guard size >= (held == nil ? 0.5 : 0.35) else { return nil }
        if let held {
            let along: Float
            switch held {
            case .left: along = -x
            case .right: along = x
            case .up: along = y
            case .down: along = -y
            }
            if along * 1.3 >= size { return held }
        }
        if abs(x) > abs(y) { return x > 0 ? .right : .left }
        return y > 0 ? .up : .down
    }
}
