import SpriteKit

/// A door seen from above. In a passage, two leaves slide into the posts at its ends.
class DoorNode: SKNode {
    func setOpen(_ open: Bool) {}
}

final class SlidingDoorNode: DoorNode {
    private let side: CGFloat
    private let leaves: [SKSpriteNode]
    private let tag: SKSpriteNode
    /// How the first leaf moves when the door opens; the second one moves the other way.
    private let slide: CGVector
    private var isOpen: Bool

    /// `upright`: walls above and below, so the passage runs sideways.
    init(id: String, upright: Bool, side: CGFloat, open: Bool) {
        self.side = side
        let way = upright ? "v" : "h"
        leaves = [Art.sprite("door-\(id)-leaf-\(way)", size: side), Art.sprite("door-\(id)-leaf2-\(way)", size: side)]
        tag = Art.sprite("door-\(id)-tag", size: side)
        slide = upright ? CGVector(dx: 0, dy: side * 0.38) : CGVector(dx: side * 0.38, dy: 0)
        isOpen = open
        super.init()

        addChild(Art.sprite("door-\(id)-track-\(way)", size: side))
        let crop = SKCropNode()
        crop.maskNode = SKSpriteNode(color: .white, size: CGSize(width: side, height: side))
        crop.zPosition = 0.1
        leaves.forEach(crop.addChild)
        addChild(crop)
        let posts = Art.sprite("door-\(id)-post-\(way)", size: side)
        posts.zPosition = 0.2
        addChild(posts)
        tag.zPosition = 0.3
        addChild(tag)

        for (leaf, position) in zip(leaves, positions) { leaf.position = position }
        tag.alpha = open ? 0 : 1
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    private var positions: [CGPoint] {
        let open: CGFloat = isOpen ? 1 : 0
        return [CGPoint(x: slide.dx * open, y: slide.dy * open), CGPoint(x: -slide.dx * open, y: -slide.dy * open)]
    }

    override func setOpen(_ open: Bool) {
        guard open != isOpen else { return }
        isOpen = open
        for (leaf, position) in zip(leaves, positions) {
            leaf.run(.move(to: position, duration: 0.22), withKey: "slide")
        }
        tag.run(.fadeAlpha(to: open ? 0 : 1, duration: 0.22), withKey: "fade")
    }
}

/// Reachable from several sides: a block that sinks into the floor.
final class SinkingDoorNode: DoorNode {
    private let block: SKSpriteNode
    private var isOpen: Bool

    init(id: String, side: CGFloat, open: Bool) {
        block = Art.sprite("door-\(id)-block", size: side)
        isOpen = open
        super.init()
        addChild(Art.sprite("door-\(id)-sunk", size: side))
        block.zPosition = 0.1
        block.alpha = open ? 0 : 1
        block.setScale(open ? 0.55 : 1)
        addChild(block)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override func setOpen(_ open: Bool) {
        guard open != isOpen else { return }
        isOpen = open
        block.run(.group([
            .fadeAlpha(to: open ? 0 : 1, duration: 0.22),
            .scale(to: open ? 0.55 : 1, duration: 0.22),
        ]), withKey: "sink")
    }
}

/// A platform that sinks into its shaft, down to tunnel level.
final class ElevatorNode: DoorNode {
    private let platform: SKSpriteNode
    private let shaft: SKSpriteNode
    private var isDown: Bool

    init(id: String, side: CGFloat, down: Bool) {
        shaft = Art.sprite("elevator-\(id)-down", size: side)
        platform = Art.sprite("elevator-\(id)", size: side)
        isDown = down
        super.init()
        shaft.alpha = down ? 1 : 0
        addChild(shaft)
        platform.zPosition = 0.1
        platform.alpha = down ? 0 : 1
        platform.setScale(down ? 0.72 : 1)
        addChild(platform)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    /// For an elevator, open means down.
    override func setOpen(_ down: Bool) {
        guard down != isDown else { return }
        isDown = down
        let time = RobotNode.elevatorTime
        shaft.run(.fadeAlpha(to: down ? 1 : 0, duration: down ? time * 0.4 : time), withKey: "fade")
        platform.run(.group([
            .fadeAlpha(to: down ? 0 : 1, duration: time),
            .scale(to: down ? 0.72 : 1, duration: time),
        ]), withKey: "sink")
    }
}
