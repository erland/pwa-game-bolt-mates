import SpriteKit

/// Draws a `GameView` inside a given size, centred on the node's position.
final class BoardNode: SKNode {
    private let tileLayer = SKNode()
    private let beamLayer = SKNode()
    private let laserLayer = SKNode()
    private let comingLayer = SKNode()
    private var shownLasers = ""
    /// Tile indices that were on fire last time.
    private var fires: Set<Int> = []
    /// Time per square for what moves next.
    var pace = Repeater.step
    private let lightLayer = SKNode()
    private var lightNodes: [Int: SKSpriteNode] = [:]
    /// What the cameras see.
    private let sightLayer = SKNode()
    private var shownSight = ""
    /// The radar beams going round.
    private let radarLayer = SKNode()
    private var radarBeams: [SKNode] = []
    /// What a radar shows once it has seen someone.
    private let alarmLayer = SKNode()
    /// The angle each camera was drawn at, so that it can be seen turning.
    private var lenses: [Int: CGFloat] = [:]
    private var tileNodes: [Int: (key: String, node: SKNode)] = [:]
    private var doorNodes: [Int: DoorNode] = [:]
    private var robotNodes: [RobotNode] = []
    private var boxNodes: [Int: PieceNode] = [:]
    private var shownLevel = -1
    private var side: CGFloat = 0
    private var view: GameView?
    private var warning: SKNode?

    override init() {
        super.init()
        addChild(tileLayer)
        beamLayer.zPosition = 1
        addChild(beamLayer)
        laserLayer.zPosition = 1.2
        addChild(laserLayer)
        comingLayer.zPosition = 1.1
        addChild(comingLayer)
        lightLayer.zPosition = 0.8
        addChild(lightLayer)
        sightLayer.zPosition = 0.9
        addChild(sightLayer)
        radarLayer.zPosition = 0.95
        addChild(radarLayer)
        alarmLayer.zPosition = 4
        addChild(alarmLayer)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    /// `active` holds the robots that the players currently steer.
    func show(_ view: GameView, active: [Int], fitting size: CGSize) {
        let isNewLevel = view.index != shownLevel
        shownLevel = view.index
        self.view = view
        side = floor(min(size.width / CGFloat(view.width), size.height / CGFloat(view.height)))

        // A restart after a destroyed robot begins with whole ones.
        let revive = view.lost == nil && !view.solved && robotNodes.contains { $0.isDead || $0.isCelebrating }
        if isNewLevel || revive {
            warn(at: nil, progress: 0)
            tileLayer.removeAllChildren()
            tileNodes = [:]
            doorNodes = [:]
            lightLayer.removeAllChildren()
            lightNodes = [:]
            shownLasers = ""
            sightLayer.removeAllChildren()
            shownSight = ""
            radarLayer.removeAllChildren()
            radarBeams = []
            alarmLayer.removeAllChildren()
            lenses = [:]
            (robotNodes + Array(boxNodes.values)).forEach { $0.removeFromParent() }
            robotNodes = view.robots.indices.map { RobotNode(number: $0, side: side) }
            robotNodes.forEach(addChild)
            boxNodes = [:]
            fires = []
        }
        // A box that is gone went into the fire that has just gone out.
        let burning = Set(view.tiles.indices.filter { view.tiles[$0].kind == .fire })
        let doused = fires.subtracting(burning).first
        fires = burning
        let present = Set(view.boxes.map(\.id))
        for (id, node) in boxNodes where !present.contains(id) {
            boxNodes[id] = nil
            guard let doused else {
                node.removeFromParent()
                continue
            }
            burn(node, into: GridPoint(x: doused % view.width, y: doused / view.width))
        }
        // A restart brings back a box that had burnt up.
        for box in view.boxes where boxNodes[box.id] == nil {
            let node = PieceNode()
            node.zPosition = 2
            addChild(node)
            boxNodes[box.id] = node
        }

        drawTiles(view)
        drawLight(view)
        drawSight(view)
        drawRadar(view)
        drawBeams(view, active: active)
        drawLasers(view)

        for box in view.boxes {
            guard let node = boxNodes[box.id] else { continue }
            draw(box, seated: view.tiles[box.y * view.width + box.x].kind == .socket, in: node)
            move(node, to: box.position)
        }
        for (i, robot) in view.robots.enumerated() {
            let node = robotNodes[i]
            node.show(robot, active: active.contains(i))
            node.zPosition = robot.carried ? 4 : 3
            let from = node.position
            let duration = move(node, to: robot.position)
            if let lost = view.lost, view.destroyed.contains(i) {
                let spot = lost == "radar" ? RobotNode.spotTime : 0
                if lost == "radar", !node.isDead { pointOut(robot.position, of: view, after: duration) }
                node.die(lost, after: duration + spot)
                continue
            }
            if view.solved, !node.isCelebrating {
                // The last step rolls in first.
                let arrive = max(duration, 0.25)
                node.celebrate(after: arrive)
                cheer(at: point(robot.position), color: Palette.cheer[i], after: arrive)
            }
            // Treads stand still on a belt and in a teleport.
            if duration > 0, !robot.carried, !node.isWarping, node.pace <= Repeater.hold {
                node.roll(for: duration)
                puff(at: from)
            }
        }
    }

    /// A blinking laser that is about to light up flashes; its beam is not seen until then.
    /// `progress` is how close it is to lighting up, once that should be shown.
    func warnLasers(_ progress: Double) {
        comingLayer.isHidden = !(progress > 0 && Int(progress * 8) % 2 == 0)
    }

    /// The cracks widen and the edge glows while a floor is about to give way.
    func warn(at cracking: Cracking?, progress: Double) {
        robotNodes.indices.forEach { robotNodes[$0].shake(cracking?.robot == $0 ? progress * Double(side) : 0) }
        guard let cracking else {
            warning?.removeFromParent()
            warning = nil
            return
        }
        if warning == nil {
            let node = SKNode()
            node.zPosition = 1.5
            let cracks = Art.sprite("crack-wide", size: side)
            cracks.name = "cracks"
            node.addChild(cracks)
            let edge = SKShapeNode(rectOf: CGSize(width: side * 0.92, height: side * 0.92))
            edge.name = "edge"
            edge.strokeColor = Palette.warning
            edge.lineWidth = side * 0.08
            node.addChild(edge)
            addChild(node)
            warning = node
        }
        warning?.position = point(GridPoint(x: cracking.x, y: cracking.y))
        let cracks = warning?.childNode(withName: "cracks")
        cracks?.alpha = CGFloat(min(1, 0.25 + progress))
        cracks?.position.x = CGFloat(sin(progress * 90) * progress) * side * 0.03
        warning?.childNode(withName: "edge")?.alpha = CGFloat(progress * (0.6 + 0.4 * sin(progress * 32)))
    }

    /// Centre of a grid square. The grid counts y downwards, SpriteKit upwards.
    private func point(_ p: GridPoint) -> CGPoint {
        guard let view else { return .zero }
        return CGPoint(
            x: (CGFloat(p.x) + 0.5 - CGFloat(view.width) / 2) * side,
            y: (CGFloat(view.height) / 2 - CGFloat(p.y) - 0.5) * side
        )
    }

    /// Sends a piece to its square and returns how long it will take, or 0 if it just appears there.
    @discardableResult
    private func move(_ node: PieceNode, to p: GridPoint) -> TimeInterval {
        let target = point(p)
        guard node.target != target else { return 0 }
        let isNew = node.target == nil
        let from = node.square
        node.target = target
        node.square = p
        if node.isWarping { settle(node) }
        if let from, isPad(from), isPad(p), abs(from.x - p.x) + abs(from.y - p.y) > 1 {
            warp(node, to: target)
            return Self.warpTime
        }
        // Pistons and ice send things many tiles in a straight line, which should be seen.
        // A restart can jump far; snap instead of sliding through walls.
        let dx = abs(target.x - node.position.x)
        let dy = abs(target.y - node.position.y)
        if isNew || (min(dx, dy) >= 1 && hypot(dx, dy) > side * 1.5) {
            node.position = target
            return 0
        }
        // Ice and pistons send things several squares, which keep the ordinary speed.
        node.pace = max(dx, dy) > side * 1.25 ? Repeater.step : pace
        return node.pace * Double(max(dx, dy) / side)
    }

    /// Rolls every piece towards its square at one speed, so that a step that follows another
    /// carries on without a stop.
    /// True if a robot moved more than a little.
    @discardableResult
    func advance(_ elapsed: TimeInterval) -> Bool {
        var moving = false
        for node in robotNodes + Array(boxNodes.values) where !node.isWarping {
            let limit = side * CGFloat(elapsed / node.pace)
            guard let target = node.target else { continue }
            if node is RobotNode, max(abs(target.x - node.position.x), abs(target.y - node.position.y)) > limit / 2 {
                moving = true
            }
            node.position.x += max(-limit, min(limit, target.x - node.position.x))
            node.position.y += max(-limit, min(limit, target.y - node.position.y))
        }
        return moving
    }

    private static let dot = SKTexture(image: UIGraphicsImageRenderer(size: CGSize(width: 64, height: 64)).image { context in
        context.cgContext.setFillColor(UIColor.white.cgColor)
        context.cgContext.fillEllipse(in: CGRect(x: 0, y: 0, width: 64, height: 64))
    })

    /// The robots that are still on their way to where they are.
    func rolling(_ view: GameView) -> [Int] {
        robotNodes.indices.filter { i in
            let node = robotNodes[i]
            guard let target = node.target, !view.robots[i].carried, !node.isWarping else { return false }
            return node.position != target
        }
    }

    /// One ring that spreads from each robot the radars have reached standing still, and fades.
    func echo(_ robots: [Int]) {
        for i in robots where robotNodes.indices.contains(i) {
            let ring = SKShapeNode(circleOfRadius: side * 0.35)
            ring.strokeColor = Palette.radarArm
            ring.lineWidth = side * 0.06
            ring.position = robotNodes[i].position
            ring.zPosition = 5
            ring.alpha = 0.8
            addChild(ring)
            ring.run(.sequence([
                .group([.scale(to: 0.75 / 0.35, duration: 0.5), .fadeOut(withDuration: 0.5)]),
                .removeFromParent(),
            ]))
        }
    }

    /// Puts everything where it is going at once, as when a level is started over.
    func settle() {
        for node in robotNodes + Array(boxNodes.values) {
            if let target = node.target { node.position = target }
        }
    }

    /// The direction was let go before it repeated: finish the step at the ordinary speed.
    func hurry() {
        for node in robotNodes + Array(boxNodes.values) where node.pace == Repeater.hold {
            node.pace = Repeater.step
        }
    }

    private static let warpTime: TimeInterval = 0.44

    private func isPad(_ p: GridPoint) -> Bool {
        guard let view else { return false }
        return view.tiles[p.y * view.width + p.x].kind == .teleport
    }

    /// Spins away to nothing on one pad and grows back on the other.
    private func warp(_ node: PieceNode, to target: CGPoint) {
        let half = Self.warpTime / 2
        node.isWarping = true
        ring(at: node.position)
        node.run(.sequence([
            .group([.scale(to: 0.05, duration: half), .rotate(byAngle: -.pi * 2, duration: half),
                    .fadeOut(withDuration: half)]),
            .run { [weak self, weak node] in
                node?.position = target
                self?.ring(at: target)
            },
            .group([.scale(to: 1, duration: half), .rotate(byAngle: -.pi * 2, duration: half),
                    .fadeIn(withDuration: half)]),
            .run { [weak self, weak node] in
                if let node { self?.settle(node) }
            },
        ]), withKey: "warp")
    }

    private func settle(_ node: PieceNode) {
        node.removeAction(forKey: "warp")
        node.isWarping = false
        node.setScale(1)
        node.zRotation = 0
        node.alpha = 1
        if let target = node.target { node.position = target }
    }

    private func ring(at position: CGPoint) {
        let ring = SKShapeNode(circleOfRadius: side * 0.55)
        ring.strokeColor = Palette.warp
        ring.lineWidth = side * 0.08
        ring.position = position
        ring.zPosition = 3.5
        ring.setScale(0.3)
        addChild(ring)
        ring.run(.sequence([.group([.scale(to: 1.1, duration: 0.3), .fadeOut(withDuration: 0.3)]), .removeFromParent()]))
    }

    /// A crate slides into the fire and shrinks away.
    private func burn(_ node: PieceNode, into p: GridPoint) {
        ring(at: point(p))
        node.run(.sequence([
            .move(to: point(p), duration: 0.18),
            .group([.scale(to: 0.05, duration: 0.26), .fadeOut(withDuration: 0.26)]),
            .removeFromParent(),
        ]))
    }

    /// Rings and sparks in a robot's colour, around its exit.
    private func cheer(at center: CGPoint, color: UIColor, after delay: TimeInterval) {
        for ring in 0..<3 {
            let node = SKShapeNode(circleOfRadius: side * 0.3)
            node.strokeColor = color
            node.lineWidth = side * 0.09
            node.position = center
            node.zPosition = 5
            node.alpha = 0
            addChild(node)
            node.run(.sequence([
                .wait(forDuration: delay + Double(ring) * 0.35),
                .fadeIn(withDuration: 0),
                .group([.scale(to: 4, duration: 0.7), .fadeOut(withDuration: 0.7)]),
                .removeFromParent(),
            ]))
        }
        for n in 0..<14 {
            let spark = SKSpriteNode(texture: Self.dot, size: CGSize(width: side * 0.12, height: side * 0.12))
            spark.color = n % 2 == 1 ? color : Palette.confetti
            spark.colorBlendFactor = 1
            spark.position = center
            spark.zPosition = 5
            spark.alpha = 0
            addChild(spark)
            let angle = CGFloat(n) / 14 * .pi * 2
            let reach = side * (1 + CGFloat(n % 3) * 0.45)
            let fly = SKAction.moveBy(x: cos(angle) * reach, y: sin(angle) * reach - side * 0.6, duration: 1.4)
            fly.timingMode = .easeOut
            spark.run(.sequence([
                .wait(forDuration: delay), .fadeIn(withDuration: 0),
                .group([fly, .sequence([.wait(forDuration: 0.7), .fadeOut(withDuration: 0.7)])]),
                .removeFromParent(),
            ]))
        }
    }

    /// Dust behind a robot that starts to roll.
    private func puff(at start: CGPoint) {
        for x in [CGFloat(-0.2), 0.2] {
            // One shared picture; a shape node of its own for every puff is slow.
            let dust = SKSpriteNode(texture: Self.dot, size: CGSize(width: side * 0.14, height: side * 0.14))
            dust.color = Palette.dust.withAlphaComponent(1)
            dust.colorBlendFactor = 1
            dust.alpha = Palette.dust.cgColor.alpha
            dust.position = CGPoint(x: start.x + x * side, y: start.y - side * 0.3)
            dust.zPosition = 2.5
            addChild(dust)
            dust.run(.sequence([
                .group([.fadeOut(withDuration: 0.35), .scale(to: 1.8, duration: 0.35),
                        .moveBy(x: x * side * 0.7, y: side * 0.1, duration: 0.35)]),
                .removeFromParent(),
            ]))
        }
    }

    // MARK: - Tiles

    /// Walls and the space outside the level both count as solid.
    private func kind(_ view: GameView, _ x: Int, _ y: Int) -> Tile.Kind {
        guard x >= 0, y >= 0, x < view.width, y < view.height else { return .void }
        return view.tiles[y * view.width + x].kind
    }

    /// Only tiles that have changed are redrawn, so that fire and teleports keep moving smoothly.
    private func drawTiles(_ view: GameView) {
        for (i, tile) in view.tiles.enumerated() where tile.kind != .void {
            let (x, y) = (i % view.width, i / view.width)
            let above = kind(view, x, y - 1)
            // Doors and elevators animate, so they are kept and told what to do.
            let isDoor = tile.kind == .door || tile.kind == .elevator
            let key = "\(tile.kind)|\(tile.frozen ?? false)|\(isDoor ? false : tile.active ?? false)|\(tile.module ?? "")|\(tile.kind == .camera ? tile.dir?.rawValue ?? "" : "")|\(tile.kind == .pit && above == .pit)"
            if tileNodes[i]?.key != key {
                tileNodes[i]?.node.removeFromParent()
                let node = SKNode()
                node.position = point(GridPoint(x: x, y: y))
                draw(tile, x: x, y: y, of: view, in: node)
                tileLayer.addChild(node)
                tileNodes[i] = (key, node)
            }
            if isDoor { doorNodes[i]?.setOpen(tile.active ?? false) }
        }
    }

    private func draw(_ tile: Tile, x: Int, y: Int, of view: GameView, in node: SKNode) {
        let s = side
        if tile.kind == .wall {
            drawWall(x: x, y: y, of: view, in: node)
            return
        }
        if tile.kind == .pit {
            node.addChild(square(s, Palette.pit))
            // The far edge of the drop is visible where the floor ends above.
            if kind(view, x, y - 1) != .pit {
                node.addChild(bar(s, s * 0.22, Palette.pitEdge, x: 0, y: s * 0.39))
            }
            return
        }

        if tile.kind == .hidden {
            let lit = tile.active ?? false
            node.addChild(Art.sprite(lit ? "hidden-lit" : "hidden", size: s))
            return
        }
        if tile.kind == .ice, tile.bridge == true {
            node.addChild(square(s, Palette.pit))
            add(frost("ice-bridge", new: tile.frozen == true), to: node, z: 0.1)
            return
        }
        node.addChild(Art.sprite((x * 7 + y * 3) % 5 == 0 ? "floor-2" : "floor-1", size: s))
        // Walls cast a short shadow onto the floor.
        if kind(view, x, y - 1) == .wall { add(bar(s, s * 0.1, Palette.shadow, x: 0, y: s * 0.45), to: node, z: 0.05) }
        if kind(view, x - 1, y) == .wall { add(bar(s * 0.1, s, Palette.shadow, x: -s * 0.45, y: 0), to: node, z: 0.05) }

        let id = tile.id ?? ""
        let active = tile.active ?? false
        let wallsBeside = kind(view, x - 1, y) == .wall && kind(view, x + 1, y) == .wall
        switch tile.kind {
        case .void, .wall, .pit, .floor, .hidden:
            break
        case .fire:
            add(fire(x: x, y: y), to: node, z: 0.1)
        case .ice:
            add(frost("ice", new: tile.frozen == true), to: node, z: 0.1)
        case .belt:
            add(belt(tile), to: node, z: 0.1)
        case .camera:
            let camera = Art.sprite(active ? "camera-alert" : "camera", size: s)
            let index = y * view.width + x
            if let delta = tile.dir?.delta {
                let aim = atan2(CGFloat(-delta.y), CGFloat(delta.x))
                camera.zRotation = lenses[index] ?? aim
                camera.run(.rotate(toAngle: aim, duration: 0.3, shortestUnitArc: true))
                lenses[index] = aim
            }
            add(camera, to: node, z: 0.1)
        case .radar:
            add(Art.sprite("radar", size: s), to: node, z: 0.1)
        case .receiver:
            add(Art.sprite("receiver-\(id)\(active ? "-lit" : "")", size: s), to: node, z: 0.1)
        case .crack:
            add(Art.sprite("crack", size: s), to: node, z: 0.1)
        case .vent:
            add(passage(x: x, y: y, flat: liesFlat(view, x, y)), to: node, z: 0.1)
        case .shrinker:
            add(Art.sprite("shrinker", size: s), to: node, z: 0.1)
        case .teleport:
            add(Art.sprite("teleport", size: s), to: node, z: 0.1)
            let swirl = Art.sprite("teleport-swirl", size: s)
            swirl.run(.repeatForever(.rotate(byAngle: -.pi * 2, duration: 3.1)))
            add(swirl, to: node, z: 0.2)
        case .sensor:
            add(Art.sprite("sensor-\((tile.robot ?? 0) + 1)", size: s), to: node, z: 0.1)
        case .emitter:
            let emitter = Art.sprite(tile.blinking == true ? "emitter-blink" : "emitter", size: s)
            if let delta = tile.dir?.delta { emitter.zRotation = atan2(CGFloat(-delta.y), CGFloat(delta.x)) }
            add(emitter, to: node, z: 0.1)
        case .exit:
            add(Art.sprite("exit-\((tile.robot ?? 0) + 1)-\(active ? "on" : "off")", size: s), to: node, z: 0.1)
            if active { add(glow(s * 1.2, Palette.cellGlow, alpha: 0.35), to: node, z: 0.2) }
        case .hurdle:
            // Turned a quarter when the way through runs up and down.
            let hurdle = Art.sprite("hurdle", size: s)
            if wallsBeside { hurdle.zRotation = -.pi / 2 }
            add(hurdle, to: node, z: 0.1)
        case .bench:
            add(Art.sprite("bench", size: s), to: node, z: 0.1)
            if let module = tile.module, module != "none" {
                add(Art.sprite("module-\(module)", size: s * 0.56), to: node, z: 0.2)
            }
        case .tube:
            let flat = [x - 1, x + 1].contains { [.tube, .socket].contains(kind(view, $0, y)) }
            add(Art.sprite(flat ? "tube-h" : "tube-v", size: s), to: node, z: 0.1)
        case .socket:
            add(Art.sprite("socket", size: s), to: node, z: 0.1)
        case .button:
            add(Art.sprite("button-\(id)\(active ? "-down" : "")", size: s), to: node, z: 0.1)
        case .elevator:
            let elevator = ElevatorNode(id: id, side: s, down: active)
            add(elevator, to: node, z: 0.1)
            doorNodes[y * view.width + x] = elevator
        case .tunnel:
            add(tunnel(flat: [x - 1, x + 1].contains { [.tunnel, .elevator].contains(kind(view, $0, y)) }), to: node, z: 0.1)
        case .door:
            let upright = kind(view, x, y - 1) == .wall && kind(view, x, y + 1) == .wall
            let door: DoorNode = upright || wallsBeside
                ? SlidingDoorNode(id: id, upright: upright, side: s, open: active)
                : SinkingDoorNode(id: id, side: s, open: active)
            add(door, to: node, z: 0.1)
            doorNodes[y * view.width + x] = door
        }
    }

    /// Stone slabs, with a light rim wherever the wall meets something other than wall.
    private func drawWall(x: Int, y: Int, of view: GameView, in node: SKNode) {
        let s = side
        // The stone pattern covers two tiles each way. Texture coordinates start bottom left.
        let part = CGRect(x: CGFloat(x % 2) * 0.5, y: CGFloat(1 - y % 2) * 0.5, width: 0.5, height: 0.5)
        node.addChild(SKSpriteNode(texture: SKTexture(rect: part, in: Art.texture("wall")), size: CGSize(width: s, height: s)))

        // The sides of a narrow passage are wall too.
        func solid(_ dx: Int, _ dy: Int) -> Bool {
            let other = kind(view, x + dx, y + dy)
            if other == .vent { return (dy != 0) == liesFlat(view, x + dx, y + dy) }
            return other == .wall || other == .void
        }
        let t = s * 0.1
        let edge = (s - t) / 2
        for (dx, dy) in [(0, -1), (0, 1), (-1, 0), (1, 0)] where !solid(dx, dy) {
            add(bar(dx == 0 ? s : t, dy == 0 ? s : t, Palette.rim, x: CGFloat(dx) * edge, y: CGFloat(-dy) * edge), to: node, z: 0.1)
        }
        // Fill in the notch where the rim turns a corner.
        for (dx, dy) in [(-1, -1), (1, -1), (-1, 1), (1, 1)] where !solid(dx, dy) && solid(dx, 0) && solid(0, dy) {
            add(bar(t, t, Palette.rim, x: CGFloat(dx) * edge, y: CGFloat(-dy) * edge), to: node, z: 0.1)
        }
    }

    /// A narrow passage runs sideways unless it has walls on its left and right.
    private func liesFlat(_ view: GameView, _ x: Int, _ y: Int) -> Bool {
        !(kind(view, x - 1, y) == .wall && kind(view, x + 1, y) == .wall)
    }

    /// Stone narrows the floor to a gap that only a small robot gets through.
    private func passage(x: Int, y: Int, flat: Bool) -> SKNode {
        let s = side
        let node = SKNode()
        node.addChild(square(s, Palette.passageShade))
        for top in [true, false] {
            // Texture coordinates start bottom left: a quarter of a tile of the stone pattern.
            let part = CGRect(
                x: CGFloat(x % 2) * 0.5, y: CGFloat(1 - y % 2) * 0.5 + (top ? 0.375 : 0), width: 0.5, height: 0.125
            )
            let way: CGFloat = top ? 1 : -1
            let stone = SKSpriteNode(
                texture: SKTexture(rect: part, in: Art.texture("wall")), size: CGSize(width: s, height: s / 4)
            )
            stone.position.y = way * s * 0.375
            add(stone, to: node, z: 0.01)
            // Rims along the gap and at both ends.
            add(bar(s, s * 0.1, Palette.rim, x: 0, y: way * s * 0.3), to: node, z: 0.02)
            for end in [CGFloat(-0.45), 0.45] {
                add(bar(s * 0.1, s / 4, Palette.rim, x: end * s, y: way * s * 0.375), to: node, z: 0.02)
            }
        }
        add(bar(s, s * 0.07, Palette.shadow, x: 0, y: s * 0.215), to: node, z: 0.03)
        if !flat { node.zRotation = -.pi / 2 }
        return node
    }

    /// A channel under the wall, open at the top so that whoever is in it can be seen.
    private func tunnel(flat: Bool) -> SKNode {
        let s = side
        let node = SKNode()
        node.addChild(square(s, Palette.tunnelStone))
        add(bar(s, s * 0.8, Palette.pit, x: 0, y: 0), to: node, z: 0.01)
        // Grating across it.
        for at in [CGFloat(-0.33), 0, 0.33] {
            add(bar(s * 0.06, s * 0.8, Palette.grating, x: at * s, y: 0), to: node, z: 0.02)
        }
        if !flat { node.zRotation = -.pi / 2 }
        return node
    }

    /// Flickering flames on scorched floor, with sparks flying off.
    private func fire(x: Int, y: Int) -> SKNode {
        let s = side
        let node = SKNode()
        let first = (x * 5 + y * 3) % 12
        let flames = Art.sprite("fire-\(first)", size: s)
        flames.run(.repeatForever(.animate(
            with: (0..<12).map { Art.texture("fire-\((first + $0) % 12)") }, timePerFrame: 0.07
        )))
        node.addChild(flames)

        let light = glow(s * 1.7, Palette.fireGlow, alpha: 0.35)
        light.run(.repeatForever(.sequence([
            .fadeAlpha(to: 0.5, duration: 0.11), .fadeAlpha(to: 0.28, duration: 0.17),
            .fadeAlpha(to: 0.42, duration: 0.09), .fadeAlpha(to: 0.3, duration: 0.13),
        ])))
        add(light, to: node, z: 0.1)

        for i in 0..<5 {
            let spark = SKShapeNode(circleOfRadius: s * 0.035)
            spark.fillColor = Palette.spark
            spark.strokeColor = .clear
            spark.alpha = 0
            let life = 0.62 + Double(i) * 0.09
            let angle = CGFloat(i) * 2.4 + CGFloat(x)
            let start = CGPoint(x: cos(angle) * s * 0.15, y: sin(angle) * s * 0.15)
            spark.run(.sequence([
                .wait(forDuration: Double(i) * 0.17),
                .repeatForever(.sequence([
                    .group([.move(to: start, duration: 0), .fadeAlpha(to: 1, duration: 0), .scale(to: 1, duration: 0)]),
                    .group([
                        .move(to: CGPoint(x: start.x * 4, y: start.y * 4), duration: life),
                        .fadeOut(withDuration: life), .scale(to: 0.4, duration: life),
                    ]),
                ])),
            ]))
            add(spark, to: node, z: 0.2)
        }
        return node
    }

    // MARK: - Beams, crates and cells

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

    /// A red beam with a hot core.
    private func drawLasers(_ view: GameView) {
        // Only when the light has changed; most steps leave it as it was.
        let mark = { (b: Beam) in "\(b.x),\(b.y),\(b.horizontal),\(b.half?.rawValue ?? "")" }
        let next = "\(view.index) \(side) \(view.beams.map(mark))"
        guard next != shownLasers else { return }
        shownLasers = next
        comingLayer.removeAllChildren()
        for (i, tile) in view.tiles.enumerated() where tile.kind == .emitter && tile.blinking == true {
            guard let delta = tile.dir?.delta else { continue }
            let flash = SKShapeNode(circleOfRadius: side * 0.22)
            flash.fillColor = Palette.laser
            flash.strokeColor = .clear
            flash.position = point(GridPoint(x: i % view.width, y: i / view.width))
            flash.position.x += CGFloat(delta.x) * side * 0.3
            flash.position.y -= CGFloat(delta.y) * side * 0.3
            comingLayer.addChild(flash)
        }
        warnLasers(0)
        laserLayer.removeAllChildren()
        for beam in view.beams {
            for (width, color, z) in [(0.16, Palette.laser, 0.0), (0.05, Palette.laserCore, 0.1)] {
                let node = light(beam, width: width, color: color)
                node.zPosition = z
                node.run(.repeatForever(.sequence([.fadeAlpha(to: 0.7, duration: 0.2), .fadeAlpha(to: 1, duration: 0.2)])))
                laserLayer.addChild(node)
            }
        }
    }

    /// An 80 degree wedge for each radar, drawn pointing straight right, with a brighter leading edge,
    /// and cut off where the radar's reach ends. What it covers is what is watched.
    private func drawRadar(_ view: GameView) {
        guard view.radarTime > 0, radarBeams.isEmpty else { return }
        let reach = side * 5.25
        let half = CGFloat.pi * 2 / 9
        radarBeams = view.radars.map { post in
            let crop = SKCropNode()
            crop.position = self.point(post)
            // No further than the reach, and never out over the ring of stone around the level.
            let column = CGFloat(post.x), row = CGFloat(post.y)
            let left = min(3.5, column - 0.5), right = min(3.5, CGFloat(view.width) - 1.5 - column)
            let up = min(3.5, row - 0.5), down = min(3.5, CGFloat(view.height) - 1.5 - row)
            let mask = SKSpriteNode(color: .white, size: CGSize(width: (left + right) * side, height: (up + down) * side))
            mask.position = CGPoint(x: (right - left) * side / 2, y: (up - down) * side / 2)
            crop.maskNode = mask
            let beam = SKNode()
            let path = CGMutablePath()
            path.move(to: .zero)
            path.addArc(center: .zero, radius: reach, startAngle: -half, endAngle: half, clockwise: false)
            path.closeSubpath()
            let wedge = SKShapeNode(path: path)
            wedge.name = "wedge"
            wedge.fillColor = Palette.radar.withAlphaComponent(0.34)
            wedge.strokeColor = .clear
            let edge = SKSpriteNode(color: Palette.radarArm, size: CGSize(width: reach, height: side * 0.07))
            edge.name = "edge"
            edge.anchorPoint = CGPoint(x: 0, y: 0.5)
            edge.zRotation = -half
            edge.alpha = 0.9
            beam.addChild(wedge)
            beam.addChild(edge)
            crop.addChild(beam)
            radarLayer.addChild(crop)
            return beam
        }
    }

    /// The radars have turned; nothing else on the board has moved.
    func turnRadars(_ view: GameView) {
        self.view = view
        drawRadar(view)
    }

    /// Glides the beams on, `progress` of the way to the next turn of ten degrees.
    func sweep(_ progress: Double) {
        guard let view else { return }
        // Degrees clockwise from straight up, which SpriteKit counts the other way from the right.
        let glide = view.lost == nil ? CGFloat(progress) - 0.5 : 0
        let middle = CGFloat(view.sweep) * 10 + 40 + glide * 10
        let angle = (90 - middle) * .pi / 180
        radarBeams.forEach { $0.zRotation = angle }
    }

    /// The beams turn red and blink, and a line goes from the nearest radar to the robot it has
    /// seen, with a ring closing on it.
    private func pointOut(_ target: GridPoint, of view: GameView, after delay: TimeInterval) {
        for beam in radarBeams {
            (beam.childNode(withName: "wedge") as? SKShapeNode)?.fillColor = Palette.alarm.withAlphaComponent(0.55)
            (beam.childNode(withName: "edge") as? SKSpriteNode)?.color = Palette.alarm
            beam.run(.repeatForever(.sequence([.fadeAlpha(to: 0.55, duration: 0.11), .fadeAlpha(to: 1, duration: 0.11)])))
        }
        let far = { (p: GridPoint) in hypot(Double(p.x - target.x), Double(p.y - target.y)) }
        guard let post = view.radars.min(by: { far($0) < far($1) }) else { return }
        let from = point(post)
        let to = point(target)
        let path = CGMutablePath()
        path.move(to: from)
        path.addLine(to: to)
        let beam = SKShapeNode(path: path)
        beam.strokeColor = Palette.alarm
        beam.lineWidth = side * 0.1
        let ring = SKShapeNode(circleOfRadius: side * 0.5)
        ring.strokeColor = Palette.alarm
        ring.lineWidth = side * 0.1
        ring.position = to
        ring.setScale(2.4)
        for node in [beam, ring] {
            node.alpha = 0
            alarmLayer.addChild(node)
            node.run(.sequence([
                .wait(forDuration: delay), .fadeIn(withDuration: 0),
                .wait(forDuration: RobotNode.spotTime), .fadeOut(withDuration: 0.28), .removeFromParent(),
            ]))
        }
        ring.run(.sequence([.wait(forDuration: delay), .scale(to: 1, duration: RobotNode.spotTime / 2)]))
    }

    /// What the cameras see, red when that is a robot: a cone from each lens, cut short in each lane
    /// where something is in the way.
    private func drawSight(_ view: GameView) {
        let next = "\(view.index) \(side) \(view.alarm) \(view.cones.map { "\($0.x),\($0.y),\($0.dir),\($0.lanes)" })"
        guard next != shownSight else { return }
        shownSight = next
        sightLayer.removeAllChildren()
        let color = view.alarm ? Palette.alarm : Palette.watched
        let period = view.alarm ? 0.18 : 0.8
        // The outline, in squares ahead of the camera and to its right.
        let outline: [(CGFloat, CGFloat)] = [(0.4, 0.25), (1.6, 1.5), (4.5, 1.5), (4.5, -1.5), (1.6, -1.5), (0.4, -0.25)]
        for cone in view.cones {
            let lens = point(GridPoint(x: cone.x, y: cone.y))
            let ahead = cone.dir.delta
            // Rows count downwards in the level and upwards on screen.
            func at(_ d: CGFloat, _ right: CGFloat) -> CGPoint {
                CGPoint(
                    x: lens.x + (CGFloat(ahead.x) * d - CGFloat(ahead.y) * right) * side,
                    y: lens.y - (CGFloat(ahead.y) * d + CGFloat(ahead.x) * right) * side
                )
            }
            let mask = SKNode()
            for (i, clear) in cone.lanes.enumerated() where clear > 0 {
                let a = at(0.5, CGFloat(i) - 1.5), b = at(CGFloat(clear) + 0.5, CGFloat(i) - 0.5)
                let lane = SKSpriteNode(color: .white, size: CGSize(width: abs(a.x - b.x), height: abs(a.y - b.y)))
                lane.position = CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
                mask.addChild(lane)
            }
            guard !mask.children.isEmpty else { continue }
            let path = CGMutablePath()
            path.addLines(between: outline.map { at($0.0, $0.1) })
            path.closeSubpath()
            let shape = SKShapeNode(path: path)
            shape.fillColor = color
            shape.strokeColor = .clear
            shape.alpha = view.alarm ? 0.4 : 0.24
            shape.run(.repeatForever(.sequence([
                .fadeAlpha(by: 0.08, duration: period), .fadeAlpha(by: -0.08, duration: period),
            ])))
            let crop = SKCropNode()
            crop.maskNode = mask
            crop.addChild(shape)
            sightLayer.addChild(crop)
        }
    }

    /// One square of light, or half of it where a mirror turns it.
    private func light(_ beam: Beam, width: CGFloat, color: UIColor) -> SKSpriteNode {
        let thick = side * width
        let length = beam.half == nil ? side : side / 2
        let size = beam.horizontal ? CGSize(width: length, height: thick) : CGSize(width: thick, height: length)
        let node = SKSpriteNode(color: color, size: size)
        node.position = point(GridPoint(x: beam.x, y: beam.y))
        if let delta = beam.half?.delta {
            node.position.x += CGFloat(delta.x) * side / 4
            node.position.y -= CGFloat(delta.y) * side / 4
        }
        return node
    }

    /// Warm light on the squares that lanterns reach, fading in and out.
    private func drawLight(_ view: GameView) {
        let lit = Set(view.light.map { $0.y * view.width + $0.x })
        for (i, node) in lightNodes where !lit.contains(i) {
            node.run(.sequence([.fadeOut(withDuration: 0.25), .removeFromParent()]))
            lightNodes[i] = nil
        }
        for i in lit where lightNodes[i] == nil {
            let node = square(side, Palette.lanternLight)
            node.position = point(GridPoint(x: i % view.width, y: i / view.width))
            node.alpha = 0
            node.run(.fadeAlpha(to: 0.22, duration: 0.25))
            lightLayer.addChild(node)
            lightNodes[i] = node
        }
    }

    /// Ice; what the ice beam has just made spreads in with a white flash.
    private func frost(_ name: String, new: Bool) -> SKNode {
        let ice = Art.sprite(name, size: side)
        guard new else { return ice }
        ice.alpha = 0
        ice.run(.fadeIn(withDuration: 0.35))
        let flash = square(side, .white)
        flash.alpha = 0.6
        flash.zPosition = 0.1
        flash.run(.sequence([.fadeOut(withDuration: 0.35), .removeFromParent()]))
        ice.addChild(flash)
        return ice
    }

    /// Chevrons rolling the way the belt goes, while it runs.
    private func belt(_ tile: Tile) -> SKNode {
        let node = Art.sprite("belt-0", size: side)
        if let delta = tile.dir?.delta { node.zRotation = atan2(CGFloat(-delta.y), CGFloat(delta.x)) }
        if tile.active == true {
            // Four frames move the pattern half a square, matching a square for every tick.
            node.run(.repeatForever(.animate(with: (0..<4).map { Art.texture("belt-\($0)") }, timePerFrame: 0.0875)))
        }
        return node
    }

    private func draw(_ box: Box, seated: Bool, in node: PieceNode) {
        if let mirror = box.mirror {
            drawMirror(leaning: mirror == "/" ? 0 : -.pi / 2, in: node)
            return
        }
        let name = box.cell ? (seated ? "cell-lit" : "cell") : box.glass ? "glass" : "crate"
        guard node.name != name else { return }
        node.name = name
        node.removeAllChildren()
        if box.cell && seated {
            let light = glow(side * 1.4, Palette.cellGlow, alpha: 0.5)
            light.zPosition = -0.1
            light.run(.repeatForever(.sequence([.fadeAlpha(to: 0.3, duration: 0.8), .fadeAlpha(to: 0.6, duration: 0.8)])))
            node.addChild(light)
        }
        node.addChild(Art.sprite(name, size: side * (box.cell ? 0.9 : 0.92)))
    }

    /// The mirror swings round to its new lean.
    private func drawMirror(leaning angle: CGFloat, in node: PieceNode) {
        if node.name != "mirror" {
            node.name = "mirror"
            node.removeAllChildren()
            let mirror = Art.sprite("mirror", size: side * 0.92)
            mirror.zRotation = angle
            node.addChild(mirror)
        }
        node.children.first?.run(.rotate(toAngle: angle, duration: 0.2, shortestUnitArc: true), withKey: "turn")
    }

    // MARK: - Shapes

    private func add(_ child: SKNode, to node: SKNode, z: CGFloat) {
        child.zPosition = z
        node.addChild(child)
    }

    private func glow(_ size: CGFloat, _ color: UIColor, alpha: CGFloat) -> SKSpriteNode {
        let node = Art.sprite("glow", size: size)
        node.color = color
        node.colorBlendFactor = 1
        node.alpha = alpha
        return node
    }

    private func square(_ size: CGFloat, _ color: UIColor) -> SKSpriteNode {
        SKSpriteNode(color: color, size: CGSize(width: size, height: size))
    }

    private func bar(_ width: CGFloat, _ height: CGFloat, _ color: UIColor, x: CGFloat, y: CGFloat) -> SKSpriteNode {
        let node = SKSpriteNode(color: color, size: CGSize(width: width, height: height))
        node.position = CGPoint(x: x, y: y)
        return node
    }
}
