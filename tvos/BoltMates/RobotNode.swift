import SpriteKit

/// A robot seen from above: two treads that roll on their own, and a body that turns, breathes
/// and blinks. Its number and module stay upright.
final class RobotNode: PieceNode {
    /// Narrow enough to roll through an open door without touching its posts.
    private static let size: CGFloat = 0.82
    private static let frameTime = 0.045

    private let side: CGFloat
    private let scaler = SKNode()
    private let turner = SKNode()
    private let ring: SKShapeNode
    private let treads: [SKSpriteNode]
    private var phases = [0, 0]
    private let badge = SKSpriteNode()
    private var heading: CGFloat?

    init(number: Int, side: CGFloat) {
        self.side = side
        ring = SKShapeNode(circleOfRadius: side * 0.46)
        treads = [Art.sprite("tread-0", size: side), Art.sprite("tread-0", size: side)]
        super.init()
        addChild(scaler)

        let shadow = SKShapeNode(circleOfRadius: side * 0.38)
        shadow.fillColor = Palette.shadow
        shadow.strokeColor = .clear
        shadow.position = CGPoint(x: side * 0.04, y: -side * 0.07)
        scaler.addChild(shadow)

        ring.strokeColor = Palette.ring
        ring.lineWidth = side * 0.05
        ring.zPosition = 0.1
        ring.run(.repeatForever(.sequence([.scale(to: 1.03, duration: 0.7), .scale(to: 0.98, duration: 0.7)])))
        scaler.addChild(ring)

        turner.zPosition = 0.2
        scaler.addChild(turner)
        // The drawing faces down, with the tread on the left; the other one sits to the right.
        treads[1].position.x = side * 0.633
        treads.forEach(turner.addChild)

        let body = Art.sprite("robot-\(number + 1)", size: side)
        body.zPosition = 0.1
        turner.addChild(body)
        // Now and then they blink, not both at once.
        body.run(.sequence([
            .wait(forDuration: 1 + Double(number) * 1.7),
            .repeatForever(.sequence([
                .setTexture(Art.texture("robot-\(number + 1)-blink")),
                .wait(forDuration: 0.13),
                .setTexture(Art.texture("robot-\(number + 1)")),
                .wait(forDuration: 3.27),
            ])),
        ]))
        body.run(.repeatForever(.sequence([
            .scaleX(to: 0.985, y: 1.015, duration: 1.3),
            .scaleX(to: 1.015, y: 0.985, duration: 1.3),
        ])))

        let digit = SKLabelNode(fontNamed: Fonts.bold)
        digit.text = String(number + 1)
        digit.fontSize = side * 0.18
        digit.fontColor = Palette.ink
        digit.verticalAlignmentMode = .center
        digit.horizontalAlignmentMode = .center
        digit.zPosition = 0.4
        scaler.addChild(digit)

        badge.size = CGSize(width: side * 0.38, height: side * 0.38)
        badge.position = CGPoint(x: side * 0.29, y: side * 0.27)
        badge.zPosition = 0.5
        scaler.addChild(badge)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    func show(_ robot: Robot, active: Bool) {
        let scale: CGFloat = robot.carried ? 0.55 : robot.small ? 0.65 : 1
        scaler.setScale(Self.size * scale)
        // A carried robot sits on top of its carrier.
        scaler.position.y = robot.carried ? side * 0.35 : 0
        ring.isHidden = !active
        badge.isHidden = robot.module == "none"
        if robot.module != "none" { badge.texture = Art.texture("module-\(robot.module)") }
        turn(to: robot.dir)
    }

    /// Trembles while the floor under it is about to give way. `strength` is in points.
    func shake(_ strength: Double) {
        scaler.position.x = CGFloat(sin(CACurrentMediaTime() * 45) * strength * 0.035)
    }

    /// Both treads roll forwards.
    func roll(for duration: TimeInterval) {
        animate(tread: 0, forwards: 1, duration: duration)
        animate(tread: 1, forwards: 1, duration: duration)
    }

    private func turn(to direction: Direction) {
        let angle: CGFloat
        switch direction {
        case .down: angle = 0
        case .right: angle = .pi / 2
        case .up: angle = .pi
        case .left: angle = -.pi / 2
        }
        guard let previous = heading else {
            heading = angle
            turner.zRotation = angle
            return
        }
        guard previous != angle else { return }
        heading = angle
        // The shortest way round, counter-clockwise being positive.
        let delta = atan2(sin(angle - previous), cos(angle - previous))
        let duration = 0.17 * Double(abs(delta) / (.pi / 2))
        turner.run(.rotate(toAngle: angle, duration: duration, shortestUnitArc: true), withKey: "turn")
        // Turning on the spot drives the treads against each other.
        animate(tread: 0, forwards: delta > 0 ? -1 : 1, duration: duration)
        animate(tread: 1, forwards: delta > 0 ? 1 : -1, duration: duration)
    }

    private func animate(tread: Int, forwards: Int, duration: TimeInterval) {
        let steps = max(1, Int((duration / Self.frameTime).rounded()))
        let frames = (1...steps).map { step in
            Art.texture("tread-\(((phases[tread] + forwards * step) % 4 + 4) % 4)")
        }
        phases[tread] = ((phases[tread] + forwards * steps) % 4 + 4) % 4
        treads[tread].run(.animate(with: frames, timePerFrame: Self.frameTime), withKey: "roll")
    }
}
