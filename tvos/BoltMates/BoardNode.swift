import SpriteKit

/// Draws a `GameView` inside a given size, centred on the node's position.
final class BoardNode: SKNode {
    private let tileLayer = SKNode()
    private let beamLayer = SKNode()
    private var robotNodes: [SKNode] = []
    private var boxNodes: [SKNode] = []
    private var shownLevel = -1
    private var side: CGFloat = 0
    private var view: GameView?

    override init() {
        super.init()
        addChild(tileLayer)
        beamLayer.zPosition = 1
        addChild(beamLayer)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    /// `active` holds the robots that the players currently steer.
    func show(_ view: GameView, active: [Int], fitting size: CGSize) {
        let isNewLevel = view.index != shownLevel
        shownLevel = view.index
        self.view = view
        side = floor(min(size.width / CGFloat(view.width), size.height / CGFloat(view.height)))

        if isNewLevel {
            (robotNodes + boxNodes).forEach { $0.removeFromParent() }
            robotNodes = view.robots.indices.map { _ in addPiece(z: 3) }
            boxNodes = view.boxes.indices.map { _ in addPiece(z: 2) }
        }

        drawTiles(view)
        drawBeams(view, active: active)

        for (i, box) in view.boxes.enumerated() {
            if box.cell {
                let tile = view.tiles[box.y * view.width + box.x]
                drawCell(seated: tile.kind == .socket, in: boxNodes[i])
            } else if isNewLevel {
                drawBox(in: boxNodes[i])
            }
            move(boxNodes[i], to: box.position, snap: isNewLevel, slides: true)
        }
        for (i, robot) in view.robots.enumerated() {
            drawRobot(robot, number: i, active: active.contains(i), in: robotNodes[i])
            robotNodes[i].zPosition = robot.carried ? 4 : 3
            move(robotNodes[i], to: robot.position, snap: isNewLevel)
        }
    }

    private func addPiece(z: CGFloat) -> SKNode {
        let node = SKNode()
        node.zPosition = z
        addChild(node)
        return node
    }

    /// Centre of a grid square. The grid counts y downwards, SpriteKit upwards.
    private func point(_ p: GridPoint) -> CGPoint {
        guard let view else { return .zero }
        return CGPoint(
            x: (CGFloat(p.x) + 0.5 - CGFloat(view.width) / 2) * side,
            y: (CGFloat(view.height) / 2 - CGFloat(p.y) - 0.5) * side
        )
    }

    /// `slides`: a piston sends a box many tiles in a straight line, which should be seen.
    private func move(_ node: SKNode, to p: GridPoint, snap: Bool, slides: Bool = false) {
        let target = point(p)
        node.removeAllActions()
        // Undo and restart can jump far; snap instead of sliding through walls.
        let dx = abs(target.x - node.position.x)
        let dy = abs(target.y - node.position.y)
        let straight = min(dx, dy) < 1
        if snap || (!(slides && straight) && hypot(dx, dy) > side * 1.5) {
            node.position = target
        } else {
            node.run(.move(to: target, duration: 0.09 * Double(max(1, max(dx, dy) / side))))
        }
    }

    private func drawTiles(_ view: GameView) {
        tileLayer.removeAllChildren()
        for (i, tile) in view.tiles.enumerated() where tile.kind != .void {
            let node = SKNode()
            node.position = point(GridPoint(x: i % view.width, y: i / view.width))
            tileLayer.addChild(node)
            let s = side
            switch tile.kind {
            case .void:
                break
            case .wall:
                node.addChild(square(s, Palette.wall))
                node.addChild(bar(s, s * 0.18, Palette.wallTop, y: s * 0.41))
            case .tube:
                node.addChild(square(s, Palette.tube))
                let x = i % view.width
                let flat = [x - 1, x + 1].contains { n in
                    let kind = view.tiles[i - x + n].kind
                    return kind == .tube || kind == .socket
                }
                for edge in [CGFloat(-0.36), 0.36] {
                    if flat {
                        node.addChild(bar(s, s * 0.12, Palette.tubeRail, y: s * edge))
                    } else {
                        let rail = bar(s * 0.12, s, Palette.tubeRail, y: 0)
                        rail.position.x = s * edge
                        node.addChild(rail)
                    }
                }
            case .pit:
                node.addChild(square(s, Palette.pit))
                node.addChild(bar(s, s * 0.14, Palette.pitEdge, y: s * 0.43))
            case .floor, .exit, .socket, .hurdle, .bench, .button, .door:
                node.addChild(square(s, Palette.floorEdge))
                node.addChild(square(s - 2, Palette.floor))
            }

            let id = tile.id ?? ""
            let active = tile.active ?? false
            switch tile.kind {
            case .hurdle:
                // A low striped bar across the way through.
                let across = view.tiles[i - 1].kind != .wall
                for k in 0..<6 {
                    let color = k % 2 == 0 ? Palette.lift : Palette.ink
                    let offset = s * (CGFloat(k) - 2.5) / 6
                    if across {
                        node.addChild(bar(s * 0.28, s / 6, color, y: offset))
                    } else {
                        let stripe = bar(s / 6, s * 0.28, color, y: 0)
                        stripe.position.x = offset
                        node.addChild(stripe)
                    }
                }
            case .bench:
                node.addChild(square(s * 0.84, Palette.bench))
                if let badge = badge(for: tile.module ?? "none", size: s * 0.6) {
                    node.addChild(badge)
                }
            case .exit:
                node.addChild(square(s * 0.8, active ? Palette.exit : Palette.exitClosed))
                node.addChild(label("▲", size: s * 0.4, color: active ? Palette.exitArrow : Palette.exitClosedArrow))
            case .socket:
                let frame = SKShapeNode(rectOf: CGSize(width: s * 0.8, height: s * 0.8))
                frame.strokeColor = Palette.cell
                frame.lineWidth = s * 0.07
                node.addChild(frame)
                node.addChild(label("+", size: s * 0.5, color: Palette.cell))
            case .button:
                let circle = SKShapeNode(circleOfRadius: s * (active ? 0.3 : 0.36))
                circle.fillColor = Palette.door(id)
                circle.strokeColor = .clear
                node.addChild(circle)
                node.addChild(label(id.uppercased(), size: s * 0.34, color: Palette.ink))
            case .door where active:
                let frame = CGRect(x: -s * 0.42, y: -s * 0.42, width: s * 0.84, height: s * 0.84)
                let dashed = CGPath(rect: frame, transform: nil)
                    .copy(dashingWithPhase: 0, lengths: [s * 0.12, s * 0.1])
                let outline = SKShapeNode(path: dashed)
                outline.strokeColor = Palette.door(id)
                outline.lineWidth = s * 0.06
                node.addChild(outline)
            case .door:
                node.addChild(square(s * 0.92, Palette.door(id)))
                node.addChild(label(id.uppercased(), size: s * 0.5, color: Palette.ink))
            default:
                break
            }
        }
    }

    private func drawBeams(_ view: GameView, active: [Int]) {
        beamLayer.removeAllChildren()
        for (i, robot) in view.robots.enumerated() where active.contains(i) {
            guard let distance = robot.magnetDistance else { continue }
            let delta = robot.dir.delta
            let path = CGMutablePath()
            path.move(to: point(robot.position))
            path.addLine(to: point(GridPoint(x: robot.x + delta.x * distance, y: robot.y + delta.y * distance)))
            let beam = SKShapeNode(path: path.copy(dashingWithPhase: 0, lengths: [side * 0.15, side * 0.12]))
            beam.strokeColor = Palette.magnet.withAlphaComponent(0.75)
            beam.lineWidth = side * 0.08
            beamLayer.addChild(beam)
        }
    }

    private func drawBox(in node: SKNode) {
        node.removeAllChildren()
        let b = side * 0.8
        node.addChild(square(b, Palette.box))
        let path = CGMutablePath()
        path.addRect(CGRect(x: -b * 0.45, y: -b * 0.45, width: b * 0.9, height: b * 0.9))
        path.move(to: CGPoint(x: -b * 0.4, y: b * 0.4))
        path.addLine(to: CGPoint(x: b * 0.4, y: -b * 0.4))
        let lines = SKShapeNode(path: path)
        lines.strokeColor = Palette.boxEdge
        lines.lineWidth = side * 0.07
        node.addChild(lines)
    }

    /// A battery: dim while loose, lit once it sits in a socket.
    private func drawCell(seated: Bool, in node: SKNode) {
        node.removeAllChildren()
        let s = side
        node.addChild(bar(s * 0.2, s * 0.1, Palette.cellCap, y: s * 0.33))
        node.addChild(bar(s * 0.5, s * 0.66, seated ? Palette.cell : Palette.looseCell, y: -s * 0.03))
        let bolt = label("⚡", size: s * 0.36, color: Palette.ink)
        bolt.position.y = -s * 0.03
        node.addChild(bolt)
    }

    private func badge(for module: String, size: CGFloat) -> SKLabelNode? {
        switch module {
        case "magnet": return label("U", size: size, color: Palette.magnet)
        case "piston": return label("»", size: size, color: Palette.piston)
        case "lift": return label("⇧", size: size, color: Palette.lift)
        default: return nil
        }
    }

    private func drawRobot(_ robot: Robot, number: Int, active: Bool, in container: SKNode) {
        container.removeAllChildren()
        let s = side
        // A carried robot is small and sits on top of its carrier.
        let node = SKNode()
        node.setScale(robot.carried ? 0.5 : 1)
        node.position.y = robot.carried ? s * 0.28 : 0
        container.addChild(node)
        if active {
            let ring = SKShapeNode(circleOfRadius: s * 0.47)
            ring.strokeColor = .white
            ring.lineWidth = s * 0.05
            ring.run(.repeatForever(.sequence([.scale(to: 1.04, duration: 0.7), .scale(to: 0.97, duration: 0.7)])))
            node.addChild(ring)
        }
        let body = SKShapeNode(rectOf: CGSize(width: s * 0.66, height: s * 0.66), cornerRadius: s * 0.16)
        body.fillColor = Palette.robots[number]
        body.strokeColor = .clear
        node.addChild(body)

        let dx = CGFloat(robot.dir.delta.x)
        let dy = CGFloat(-robot.dir.delta.y)
        for eye in [CGFloat(-1), 1] {
            let dot = SKShapeNode(circleOfRadius: s * 0.07)
            dot.fillColor = Palette.ink
            dot.strokeColor = .clear
            dot.position = CGPoint(
                x: dx * s * 0.14 - dy * eye * s * 0.13,
                y: dy * s * 0.14 + dx * eye * s * 0.13
            )
            node.addChild(dot)
        }
        let digit = label(String(number + 1), size: s * 0.22, color: Palette.ink)
        digit.position = CGPoint(x: -dx * s * 0.16, y: -dy * s * 0.16)
        node.addChild(digit)

        if let module = badge(for: robot.module, size: s * 0.38) {
            module.position = CGPoint(x: s * 0.3, y: s * 0.3)
            node.addChild(module)
        }
    }

    private func square(_ size: CGFloat, _ color: UIColor) -> SKSpriteNode {
        SKSpriteNode(color: color, size: CGSize(width: size, height: size))
    }

    private func bar(_ width: CGFloat, _ height: CGFloat, _ color: UIColor, y: CGFloat) -> SKSpriteNode {
        let node = SKSpriteNode(color: color, size: CGSize(width: width, height: height))
        node.position.y = y
        return node
    }

    private func label(_ text: String, size: CGFloat, color: UIColor) -> SKLabelNode {
        let node = SKLabelNode(fontNamed: Fonts.bold)
        node.text = text
        node.fontSize = size
        node.fontColor = color
        node.verticalAlignmentMode = .center
        node.horizontalAlignmentMode = .center
        return node
    }
}
