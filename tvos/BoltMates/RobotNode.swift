import SpriteKit

/// A robot seen from above: two treads that roll on their own, and a body that turns, breathes
/// and blinks. Its number and module stay upright.
final class RobotNode: PieceNode {
    /// Narrow enough to roll through an open door without touching its posts.
    private static let size: CGFloat = 0.82
    private static let frameTime = 0.045
    /// How long it takes for a robot to be destroyed.
    static let deathTime: TimeInterval = 1.3

    private(set) var isDead = false
    private(set) var isCelebrating = false
    /// How long the robots celebrate before it is time to choose what to do next.
    static let winTime: TimeInterval = 1.7
    private let body: SKSpriteNode
    private let number: Int

    private let side: CGFloat
    private let scaler = SKNode()
    /// Shrinks and shades the whole robot down at tunnel level.
    private let depth = SKNode()
    private var isBelow = false
    static let elevatorTime: TimeInterval = 0.5
    private static let belowSize: CGFloat = 0.68
    private let turner = SKNode()
    private let ring: SKShapeNode
    private let treads: [SKSpriteNode]
    private var phases = [0, 0]
    private let badge = SKSpriteNode()
    private var heading: CGFloat?

    init(number: Int, side: CGFloat) {
        self.side = side
        self.number = number
        body = Art.sprite("robot-\(number + 1)", size: side)
        ring = SKShapeNode(circleOfRadius: side * 0.46)
        treads = [Art.sprite("tread-0", size: side), Art.sprite("tread-0", size: side)]
        super.init()
        addChild(depth)
        depth.addChild(scaler)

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
        guard !isDead else { return }
        let scale: CGFloat = robot.carried ? 0.55 : robot.small ? 0.65 : 1
        scaler.setScale(Self.size * scale)
        // Further away, and in the shade, down at tunnel level.
        if robot.below != isBelow {
            isBelow = robot.below
            depth.run(.group([
                .scale(to: isBelow ? Self.belowSize : 1, duration: Self.elevatorTime),
                .fadeAlpha(to: isBelow ? 0.7 : 1, duration: Self.elevatorTime),
            ]), withKey: "depth")
        }
        // A carried robot sits on top of its carrier.
        scaler.position.y = robot.carried ? side * 0.35 : 0
        ring.isHidden = !active
        badge.isHidden = robot.module == "none"
        if robot.module != "none" { badge.texture = Art.texture("module-\(robot.module)") }
        turn(to: robot.dir)
    }

    /// How long a radar points out whoever it has seen, before that robot is destroyed.
    static let spotTime: TimeInterval = 0.7

    /// The end of a robot, once it has rolled into what kills it: "fire", "laser", "radar" or "fall".
    func die(_ cause: String, after delay: TimeInterval) {
        guard !isDead else { return }
        isDead = true
        run(.sequence([.wait(forDuration: delay), .run { [weak self] in
            guard let self else { return }
            self.ring.isHidden = true
            self.badge.isHidden = true
            self.body.removeAllActions()
            self.body.texture = Art.texture("robot-\(self.number + 1)-blink")
            switch cause {
            case "fire": self.burn()
            case "laser", "radar": self.burst()
            default: self.fall()
            }
        }]))
    }

    /// Spinning away into the dark, with dust around the edge of the hole.
    private func fall() {
        let time = Self.deathTime
        let spin = SKAction.rotate(byAngle: 9, duration: time)
        spin.timingMode = .easeIn
        turner.run(spin)
        scaler.run(.group([.scale(to: 0.04, duration: time), .fadeOut(withDuration: time)]))
        for n in 0..<8 {
            let angle = CGFloat(n) * 0.785
            let way = CGVector(dx: cos(angle), dy: sin(angle))
            let dust = circle(side * 0.09, Palette.dust)
            dust.position = CGPoint(x: way.dx * side * 0.35, y: way.dy * side * 0.35)
            dust.run(.group([
                .moveBy(x: way.dx * side * 0.35, y: way.dy * side * 0.35, duration: time),
                .fadeOut(withDuration: time), .scale(to: 0.1, duration: time),
            ]))
        }
    }

    /// Trembling, blackened and finally ash, with flames on top and smoke rising.
    private func burn() {
        let time = Self.deathTime
        turner.run(.repeat(.sequence([.rotate(byAngle: 0.12, duration: 0.04), .rotate(byAngle: -0.12, duration: 0.04)]), count: 8))
        scaler.run(.sequence([
            .wait(forDuration: time * 0.45),
            .group([.scale(to: 0.3, duration: time * 0.55), .fadeOut(withDuration: time * 0.55)]),
        ]))

        let soot = circle(side * 0.3, Palette.soot)
        soot.zPosition = 0.6
        soot.alpha = 0
        soot.run(.fadeAlpha(to: 0.85, duration: time * 0.6))

        let flames = Art.sprite("fire-0", size: side * 1.1)
        flames.zPosition = 0.7
        flames.run(.repeatForever(.animate(with: (0..<12).map { Art.texture("fire-\($0)") }, timePerFrame: 0.05)))
        flames.run(.sequence([
            .wait(forDuration: time * 0.45),
            .group([.scale(to: 0.1, duration: time * 0.55), .fadeOut(withDuration: time * 0.55)]),
        ]))
        addChild(flames)

        for n in 0..<6 {
            let smoke = circle(side * 0.12, Palette.smoke)
            smoke.zPosition = 0.8
            smoke.alpha = 0
            smoke.run(.sequence([
                .wait(forDuration: Double(n) * 0.09),
                .fadeIn(withDuration: 0),
                .group([
                    .moveBy(x: CGFloat(sin(Double(n) * 2.3)) * side * 0.3, y: side * 0.8, duration: 0.7),
                    .scale(to: 2, duration: 0.7), .fadeOut(withDuration: 0.7),
                ]),
            ]))
        }
    }

    /// Zapped: it flashes, then bursts into its parts over a scorch mark.
    private func burst() {
        let flash = circle(side * 0.4, Palette.laserCore)
        flash.zPosition = 0.9
        flash.run(.sequence([
            .repeat(.sequence([.fadeAlpha(to: 0.8, duration: 0.06), .fadeAlpha(to: 0, duration: 0.06)]), count: 4),
            .removeFromParent(),
        ]))
        run(.sequence([.wait(forDuration: Self.deathTime * 0.35), .run { [weak self] in self?.scatter() }]))
    }

    private func scatter() {
        let time = Self.deathTime * 0.65
        scaler.isHidden = true
        let scorch = circle(side * 0.32, Palette.soot)
        scorch.alpha = 0.6
        scorch.zPosition = -0.1

        func fling(_ part: SKNode, angle: CGFloat, distance: CGFloat) {
            part.run(.group([
                .moveBy(x: cos(angle) * distance, y: sin(angle) * distance, duration: time),
                .rotate(byAngle: angle > 3 ? -7 : 7, duration: time),
                .fadeOut(withDuration: time),
            ]))
        }
        for (n, angle) in [CGFloat(0.3), 3.5].enumerated() {
            // The tread is drawn off centre, so it gets a parent to spin around.
            let part = SKNode()
            let tread = Art.sprite("tread-0", size: side * 0.8)
            tread.position.x = side * 0.25
            part.addChild(tread)
            addChild(part)
            fling(part, angle: angle, distance: side * 0.8)
        }
        for n in 0..<10 {
            let color = n % 2 == 0 ? Palette.text : Palette.robots[number]
            let bit = SKSpriteNode(color: color, size: CGSize(width: side * 0.08, height: side * 0.08))
            bit.zPosition = 0.9
            addChild(bit)
            fling(bit, angle: CGFloat(n) * 2.4, distance: side * (0.5 + CGFloat(n % 3) * 0.3))
        }
    }

    private func circle(_ radius: CGFloat, _ color: UIColor) -> SKShapeNode {
        let node = SKShapeNode(circleOfRadius: radius)
        node.fillColor = color
        node.strokeColor = .clear
        addChild(node)
        return node
    }

    /// Trembles while the floor under it is about to give way. `strength` is in points.
    func shake(_ strength: Double) {
        scaler.position.x = CGFloat(sin(CACurrentMediaTime() * 45) * strength * 0.035)
    }

    /// Two hops with a spin, and then up and away through the exit.
    func celebrate(after delay: TimeInterval) {
        guard !isCelebrating else { return }
        isCelebrating = true
        let up = SKAction.scale(to: 1.3, duration: 0.22)
        up.timingMode = .easeOut
        let down = SKAction.scale(to: 1, duration: 0.22)
        down.timingMode = .easeIn
        run(.sequence([
            .wait(forDuration: delay),
            .group([.sequence([up, down, up, down]), .rotate(byAngle: .pi * 2, duration: 0.88)]),
            .wait(forDuration: 0.08),
            .group([.scale(to: 0.05, duration: 0.4), .fadeOut(withDuration: 0.4)]),
        ]))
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
